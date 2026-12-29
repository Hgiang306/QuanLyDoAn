"""Optional Authenticator enrollment and second-factor checks for local accounts."""
import base64
import hashlib
import io
import json as jsonlib
import os
import re
import secrets
import time
import uuid
from functools import wraps
from urllib.parse import urlsplit

import pyotp
import qrcode
from cryptography.fernet import Fernet, InvalidToken
from gatco.response import json
from sqlalchemy.orm.attributes import flag_modified

from application.database import db
from application.extensions import auth
from application.models import Employee
from application.server import app
from application.controllers.helpers.access_control import require_login, session_user
from application.controllers.mail_helper import verify_password


def _response(data, status=200):
    return json(data, status=status, headers={'Cache-Control': 'no-store', 'Pragma': 'no-cache'})


def _error(message, status=400):
    return _response({'error_code': 'MFA_ERROR', 'error_message': message}, status)


def credential_transaction(handler):
    @wraps(handler)
    async def wrapped(*args, **kwargs):
        try:
            return await handler(*args, **kwargs)
        except InvalidToken:
            return _error('Chưa đọc được khóa bảo mật hai lớp. Liên hệ quản trị hệ thống.', 503)
        finally:
            db.session.rollback()
    return wrapped


def _cipher():
    key = os.environ.get('DATN_MFA_ENCRYPTION_KEY')
    if not key:
        raise InvalidToken()
    try:
        return Fernet(key.encode('ascii'))
    except (ValueError, UnicodeError):
        raise InvalidToken()


def _locked_employee(employee_id):
    return db.session.query(Employee).filter(Employee.id == employee_id, Employee.deleted == False).with_for_update().populate_existing().first()


def _metadata(employee):
    return dict((employee.tags or {}).get('auth') or {})


def _save(employee, metadata):
    employee.tags = dict(employee.tags or {}, auth=metadata)
    flag_modified(employee, 'tags')
    db.session.commit()


def _password_ok(employee, metadata, password):
    if not isinstance(password, str) or not password:
        return False
    if metadata.get('password_hash') and metadata.get('salt'):
        return verify_password(password.strip(), metadata['password_hash'], metadata['salt'])
    legacy = getattr(employee, 'pass_word', None)
    return bool(legacy) and secrets.compare_digest(password.strip(), str(legacy))


def _blocked(metadata):
    return int(metadata.get('mfa_guard', {}).get('until') or 0) > time.time()


def _failure(employee, metadata):
    now = int(time.time())
    guard = dict(metadata.get('mfa_guard') or {})
    if now - int(guard.get('since') or 0) >= 300:
        guard = {'since': now, 'count': 0}
    guard['count'] = guard.get('count', 0) + 1
    if guard['count'] >= 5:
        guard['until'] = now + 300
    metadata['mfa_guard'] = guard
    _save(employee, metadata)
    return _error('Sai mật khẩu hoặc mã xác nhận. Sau 5 lần sai, thử lại sau 5 phút.', 401)


def _fingerprint(employee, metadata):
    value = str(metadata.get('password_hash') or getattr(employee, 'pass_word', None) or '') + ':' + str(metadata.get('salt') or '')
    return hashlib.sha256(value.encode()).hexdigest()


def _setup_key(request):
    sid = request['session'].sid
    prefix = app.session_interface.prefix
    if sid.startswith(prefix):
        sid = sid[len(prefix):]
    return 'mfa-setup:' + hashlib.sha256(sid.encode()).hexdigest()


def _discard_setup(request):
    app.session_interface.redis_db.delete(_setup_key(request))


def _use_factor(mfa, code):
    code = str(code or '').strip()
    if re.fullmatch(r'[0-9]{6}', code):
        secret = _cipher().decrypt(mfa['secret'].encode()).decode('ascii')
        totp = pyotp.TOTP(secret)
        counter = int(time.time()) // 30
        for candidate in (counter, counter - 1, counter + 1):
            if candidate > int(mfa.get('last_counter', -1)) and totp.verify(code, for_time=candidate * 30):
                mfa['last_counter'] = candidate
                return True
        return False
    normalized = code.replace('-', '').replace(' ', '').lower()
    if not re.fullmatch(r'[a-f0-9]{24}', normalized):
        return False
    digest = hashlib.sha256(normalized.encode()).hexdigest()
    codes = list(mfa.get('recovery_hashes') or [])
    for index, value in enumerate(codes):
        if secrets.compare_digest(digest, value):
            codes.pop(index)
            mfa['recovery_hashes'] = codes
            return True
    return False


def _new_recovery_codes(mfa):
    values = [secrets.token_hex(12) for _ in range(10)]
    mfa['recovery_hashes'] = [hashlib.sha256(value.encode()).hexdigest() for value in values]
    return ['-'.join(value[i:i + 6] for i in range(0, 24, 6)) for value in values]


def _login_key(request):
    return _setup_key(request).replace('mfa-setup:', 'mfa-login:', 1)


def discard_login_challenge(request):
    request['session'].pop('mfa_pending', None)
    return app.session_interface.redis_db.delete(_login_key(request))


def get_login_challenge(request):
    value = app.session_interface.redis_db.get(_login_key(request))
    return jsonlib.loads(value) if value else None


def _login_fingerprint(employee, metadata):
    values = [_fingerprint(employee, metadata), employee.email, employee.nick_name,
              employee.name, metadata.get('mfa_generation', 0),
              metadata.get('must_change_password'), metadata.get('passwd_expired_date')]
    return hashlib.sha256(jsonlib.dumps(values, ensure_ascii=True).encode()).hexdigest()


def verify_login_challenge(request, code):
    challenge = get_login_challenge(request)
    expired = lambda: _response({'error_code': 'MFA_EXPIRED', 'login_expired': True,
                                'error_message': 'Phiên xác thực đã hết hạn. Vui lòng đăng nhập lại.'}, 409)
    if not challenge:
        return None, expired()
    employee = _locked_employee(challenge['account']['employee_id'])
    metadata = _metadata(employee) if employee else {}
    mfa = dict(metadata.get('mfa') or {})
    if (not employee or not mfa or challenge.get('expires', 0) <= time.time()
            or challenge.get('fingerprint') != _login_fingerprint(employee, metadata)
            or get_login_challenge(request) != challenge):
        discard_login_challenge(request)
        return None, expired()
    if _blocked(metadata):
        return None, _error('Đã nhập sai quá nhiều lần. Vui lòng thử lại sau 5 phút.', 429)
    if not isinstance(code, str) or not code.strip():
        return None, _error('Nhập mã Authenticator hoặc mã dự phòng.')
    if not _use_factor(mfa, code):
        return None, _failure(employee, metadata)
    # Consume while holding the employee row lock, before committing the factor.
    if not discard_login_challenge(request):
        return None, expired()
    metadata.update(mfa=mfa, mfa_guard={})
    _save(employee, metadata)
    return challenge['account'], None


def check_login_factor(request, employee_id, password, code, account):
    """No authenticated identity is created until both credentials pass."""
    _discard_setup(request)
    discard_login_challenge(request)
    try:
        auth.logout_user(request)
    except Exception:
        pass
    request['session'].clear()
    employee = _locked_employee(employee_id)
    if not employee:
        return _error('Tài khoản không còn hoạt động.', 401)
    metadata = _metadata(employee)
    if not _password_ok(employee, metadata, password):
        return _error('Tài khoản hoặc mật khẩu không chính xác.', 401)
    mfa = dict(metadata.get('mfa') or {})
    if not mfa:
        db.session.commit()
        return None
    if _blocked(metadata):
        return _error('Đã nhập sai quá nhiều lần. Vui lòng thử lại sau 5 phút.', 429)
    if not code:
        rotate_login_session(request)
        request['session']['mfa_pending'] = True
        challenge = {'account': {key: value for key, value in account.items() if key != 'password'},
                     'fingerprint': _login_fingerprint(employee, metadata), 'expires': int(time.time()) + 300}
        app.session_interface.redis_db.setex(_login_key(request), 300, jsonlib.dumps(challenge))
        return _response({'error_code': 0, 'mfa_required': True, 'expires_in': 300,
                          'message': 'Nhập mã Authenticator hoặc mã dự phòng.'})
    if not _use_factor(mfa, code):
        return _failure(employee, metadata)
    metadata.update(mfa=mfa, mfa_guard={})
    _save(employee, metadata)
    return None


def rotate_login_session(request):
    interface = app.session_interface
    session = request['session']
    old = session.sid
    interface.redis_db.delete(old if old.startswith(interface.prefix) else interface.prefix + old)
    session.clear()
    session.sid = uuid.uuid4().hex + uuid.uuid4().hex


@app.route('/api/v1/auth/mfa', methods=['GET', 'POST'])
@credential_transaction
async def account_mfa(request):
    error = require_login(request)
    if error is not None:
        return error
    user = session_user(request)
    employee = _locked_employee(user.get('employee_id') or user['id'])
    if not employee:
        return _error('Không tìm thấy tài khoản.', 404)
    metadata = _metadata(employee)
    mfa = dict(metadata.get('mfa') or {})
    if request.method == 'GET':
        return _response({'enabled': bool(mfa), 'recovery_remaining': len(mfa.get('recovery_hashes') or [])})
    origin = request.headers.get('origin')
    if (origin and urlsplit(origin).netloc != request.host) or request.headers.get('content-type', '').split(';')[0] != 'application/json':
        return _error('Yêu cầu không hợp lệ.', 403)
    try:
        data = request.json
    except ValueError:
        data = None
    if not isinstance(data, dict) or data.get('action') not in ('start', 'enable', 'disable', 'regenerate'):
        return _error('Thao tác bảo mật không hợp lệ.')
    action = data['action']
    if _blocked(metadata):
        return _error('Đã nhập sai quá nhiều lần. Vui lòng thử lại sau 5 phút.', 429)
    if not _password_ok(employee, metadata, data.get('password')):
        return _failure(employee, metadata)
    if action in ('start', 'enable') and mfa:
        return _error('Tài khoản đã bật bảo mật hai lớp.', 409)
    if action == 'start':
        secret = pyotp.random_base32()
        encrypted = _cipher().encrypt(secret.encode()).decode('ascii')
        setup = {'secret': encrypted, 'expires': int(time.time()) + 600,
                 'user_id': str(employee.id), 'fingerprint': _fingerprint(employee, metadata),
                 'generation': metadata.get('mfa_generation', 0)}
        # Keep this separate from the session blob: background GETs can save an older session snapshot.
        app.session_interface.redis_db.setex(_setup_key(request), 600, jsonlib.dumps(setup))
        uri = pyotp.TOTP(secret).provisioning_uri(name=employee.email or employee.employee_no or str(employee.id), issuer_name='DATN')
        output = io.BytesIO()
        qrcode.make(uri).save(output, format='PNG')
        return _response({'qr': 'data:image/png;base64,' + base64.b64encode(output.getvalue()).decode(),
                          'secret': secret, 'expires_in': 600})
    codes = None
    if action == 'enable':
        raw_setup = app.session_interface.redis_db.get(_setup_key(request))
        setup = jsonlib.loads(raw_setup) if raw_setup else {}
        if (setup.get('expires', 0) < time.time() or setup.get('user_id') != str(employee.id)
                or setup.get('fingerprint') != _fingerprint(employee, metadata)
                or setup.get('generation') != metadata.get('mfa_generation', 0)):
            _discard_setup(request)
            return _error('Phiên thiết lập đã hết hạn hoặc mật khẩu đã đổi. Hãy tạo QR mới.', 409)
        mfa = {'secret': setup['secret'], 'last_counter': -1, 'enabled_at': int(time.time())}
        if not re.fullmatch(r'[0-9]{6}', str(data.get('code') or '')) or not _use_factor(mfa, data['code']):
            return _failure(employee, metadata)
        codes = _new_recovery_codes(mfa)
        metadata['mfa'] = mfa
    else:
        if not mfa:
            return _error('Tài khoản chưa bật bảo mật hai lớp.', 409)
        if not _use_factor(mfa, data.get('code')):
            return _failure(employee, metadata)
        if action == 'disable':
            metadata.pop('mfa', None)
        else:
            codes = _new_recovery_codes(mfa)
            metadata['mfa'] = mfa
    metadata.update(mfa_guard={}, mfa_generation=metadata.get('mfa_generation', 0) + 1)
    _save(employee, metadata)
    _discard_setup(request)
    from application.controllers.api_activity_log import record_activity_log
    record_activity_log(request=request, user=user, action='UPDATE', subject='AccountSecurity',
                        record_id=str(employee.id), summary='Bảo mật hai lớp: ' + action,
                        content={'action': action})
    return _response({'enabled': action != 'disable', 'recovery_codes': codes,
                      'recovery_remaining': len((metadata.get('mfa') or {}).get('recovery_hashes') or [])})
