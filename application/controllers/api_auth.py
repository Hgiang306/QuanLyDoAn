# -*- coding: utf-8 -*-
"""
Authentication Controller for QuanLyDoAn (DATN Tracker)
Provides standalone login, logout, me, and session management.
Completely independent of external SSO services.
"""

import time
import os
import secrets
import asyncio
from functools import partial
from application.common.file_storage import atomic_json_write, serialize_file_updates
import uuid
from math import floor
from urllib.parse import urlsplit
from sqlalchemy import func
from sqlalchemy.orm.attributes import flag_modified
from gatco.response import json
from application.server import app
from application.extensions import auth
from application.database import db
from application.models.models import Employee
from application.controllers.api_mfa import (
    credential_transaction, check_login_factor, rotate_login_session,
    get_login_challenge, verify_login_challenge, discard_login_challenge,
)
from application.controllers.mail_helper import (
    generate_random_password, generate_salt, hash_password,
    verify_password, check_password_policy,
    send_account_activation_email, send_password_changed_email
)

# System Administrator accounts (GVHD & Sinh viên accounts are authenticated from PostgreSQL employee table)
DEFAULT_ACCOUNTS = {
    "admin@mydev.local": {
        "id": "6e878437-d972-42ca-a8b8-b324badec1d5",
        "employee_id": "6e878437-d972-42ca-a8b8-b324badec1d5",
        "email": "admin@mydev.local",
        "user_name": "admin@mydev.local",
        "name": "Quản trị viên Hệ thống",
        "display_name": "Quản trị viên Hệ thống",
        "role": "admin",
        "role_label": "Quản trị hệ thống",
        "roles": ["admin"],
        "avatar_initials": "AD",
        "tenant_id": "default",
        "current_tenant_id": "default",
    },
    "hgiang3625@gmail.com": {
        "id": "57642cc1-8328-42eb-8135-f2d2b4b6a544",
        "employee_id": "57642cc1-8328-42eb-8135-f2d2b4b6a544",
        "email": "hgiang3625@gmail.com",
        "user_name": "hgiang3625@gmail.com",
        "name": "Hương Giang",
        "display_name": "Hương Giang",
        "role": "admin",
        "role_label": "Quản trị hệ thống",
        "roles": ["admin"],
        "avatar_initials": "HG",
        "tenant_id": "default",
        "current_tenant_id": "default",
    }
}


def make_initials(name):
    if not name:
        return "U"
    parts = name.strip().split()
    if len(parts) >= 2:
        return (parts[0][0] + parts[-1][0]).upper()
    return name[:2].upper()


@app.route('/api/v1/auth/login', methods=['POST'])
@credential_transaction
async def auth_login(request):
    data = None
    try:
        data = request.json
    except Exception:
        pass

    if not data and hasattr(request, 'body') and request.body:
        try:
            import ujson
            data = ujson.loads(request.body)
        except Exception:
            try:
                import json as pyjson
                data = pyjson.loads(request.body.decode('utf-8'))
            except Exception:
                pass

    if not isinstance(data, dict):
        data = {}

    email = str(data.get('email') or data.get('user_name') or '').strip().lower()
    password = str(data.get('password') or '').strip()

    if not email or not password:
        return json({
            "error_code": 400,
            "error_message": "Vui lòng nhập tài khoản và mật khẩu."
        }, status=400)

    matched_account = None

    # Bootstrap administrators into the existing Employee credential store.
    if email in DEFAULT_ACCOUNTS:
        acc = DEFAULT_ACCOUNTS[email]
        emp = db.session.query(Employee).filter(func.lower(Employee.email) == email, Employee.deleted == False).first()
        tags = dict(emp.tags) if emp and isinstance(emp.tags, dict) else {}
        auth_meta = tags.get("auth") if isinstance(tags.get("auth"), dict) else {}
        password_ok = False
        if auth_meta.get("password_hash") and auth_meta.get("salt"):
            password_ok = verify_password(password, auth_meta["password_hash"], auth_meta["salt"])
        else:
            initial_password = os.environ.get("DATN_ADMIN_INITIAL_PASSWORD") or ""
            if initial_password and secrets.compare_digest(password, initial_password):
                if emp is None:
                    emp = Employee(id=acc["employee_id"], email=email, name=acc["name"], nick_name="admin", tenant_id="default")
                    db.session.add(emp)
                salt = generate_salt()
                auth_meta = {"password_hash": hash_password(password, salt), "salt": salt,
                             "must_change_password": True, "passwd_expired_date": floor(time.time())}
                tags["auth"] = auth_meta
                emp.tags = tags
                flag_modified(emp, "tags")
                db.session.commit()
                password_ok = True
        if password_ok:
            matched_account = dict(acc)
            matched_account["id"] = str(emp.id)
            matched_account["employee_id"] = str(emp.id)
            expired = auth_meta.get("passwd_expired_date")
            matched_account["require_change_passwd"] = bool(auth_meta.get("must_change_password") or (expired is not None and int(expired) <= floor(time.time())))

    # 2. Check in PostgreSQL Employee database table
    if not matched_account and email not in DEFAULT_ACCOUNTS:
        try:
            emp = db.session.query(Employee).filter(
                ((func.lower(Employee.email) == email) | (func.lower(Employee.employee_no) == email)), Employee.deleted == False
            ).first()

            if emp:
                tags = emp.tags if isinstance(emp.tags, dict) else {}
                auth_meta = tags.get("auth") if isinstance(tags.get("auth"), dict) else None

                password_ok = False
                require_change = False

                if auth_meta and auth_meta.get("password_hash") and auth_meta.get("salt"):
                    password_ok = verify_password(password, auth_meta.get("password_hash"), auth_meta.get("salt"))
                    exp_ts = auth_meta.get("passwd_expired_date")
                    must_chg = bool(auth_meta.get("must_change_password"))
                    if must_chg or (exp_ts is not None and int(exp_ts) <= floor(time.time())):
                        require_change = True
                else:
                    # Legacy employee without hashed password
                    legacy_pw = getattr(emp, "pass_word", None)
                    password_ok = bool(legacy_pw) and secrets.compare_digest(password, str(legacy_pw))

                if password_ok:
                    nick = (emp.nick_name or "").lower()
                    if "admin" in nick:
                        role = "admin"
                        role_label = "Quản trị hệ thống"
                    elif "gv" in nick or "lecturer" in nick or "giảng viên" in nick:
                        role = "lecturer"
                        role_label = "Giảng viên hướng dẫn"
                    else:
                        role = "student"
                        role_label = "Sinh viên thực hiện"

                    matched_account = {
                        "id": str(emp.id),
                        "email": emp.email or email,
                        "user_name": emp.email or email,
                        "name": emp.name or "Người dùng",
                        "display_name": emp.name or "Người dùng",
                        "role": role,
                        "role_label": role_label,
                        "roles": [role],
                        "avatar_initials": make_initials(emp.name),
                        "employee_id": str(emp.id),
                        "employee_no": emp.employee_no or "",
                        "require_change_passwd": require_change,
                        "tenant_id": "default",
                        "current_tenant_id": "default"
                    }
        except Exception as e:
            print("DB lookup error in auth_login:", e)

    if not matched_account:
        return json({
            "error_code": 401,
            "error_message": "Tài khoản hoặc mật khẩu không chính xác!"
        }, status=401)

    # Clean sensitive fields before returning
    factor_response = check_login_factor(request, matched_account['employee_id'], password, data.get('otp'), matched_account)
    if factor_response is not None:
        return factor_response
    return _finish_login(request, matched_account)


def _finish_login(request, matched_account):
    rotate_login_session(request)
    matched_account.pop("password", None)

    # Clear any previous session before setting the new user
    try:
        auth.logout_user(request)
    except Exception:
        pass

    # Store user in Gatco session
    try:
        request['session']['current_user'] = matched_account
        request['session']['current_tenant_id'] = matched_account.get('tenant_id', 'default')
        request['session']['_auth'] = matched_account
    except Exception as e:
        print("Session set error:", e)

    try:
        auth.login_user(request, matched_account)
    except Exception as e:
        print("Auth login_user error:", e)

    from application.controllers.api_activity_log import record_activity_log
    record_activity_log(
        request=request,
        user=matched_account,
        action='LOGIN',
        subject='Auth',
        record_id=str(matched_account.get('id') or ''),
        summary=f"{matched_account.get('name') or matched_account.get('email') or 'Người dùng'} đăng nhập hệ thống",
        content={'email': matched_account.get('email') or '', 'role': matched_account.get('role') or ''},
    )

    return json({
        "error_code": 0,
        "message": "Đăng nhập thành công",
        "user": matched_account
    }, headers={'Cache-Control': 'no-store'})


@app.route('/api/v1/auth/login/otp', methods=['GET', 'POST'])
@credential_transaction
async def auth_login_otp(request):
    if request.method == 'GET':
        pending = get_login_challenge(request)
        remaining = int((pending or {}).get('expires', 0) - time.time())
        return json({'pending': remaining > 0, 'expires_in': max(0, remaining)},
                    headers={'Cache-Control': 'no-store'})
    origin = request.headers.get('origin')
    if (origin and urlsplit(origin).netloc != request.host) or request.headers.get('content-type', '').split(';')[0] != 'application/json':
        return json({'error_message': 'Yêu cầu không hợp lệ.'}, status=403)
    try:
        data = request.json
    except ValueError:
        data = None
    if not isinstance(data, dict):
        return json({'error_message': 'Yêu cầu không hợp lệ.'}, status=400)
    if data.get('cancel') is True:
        discard_login_challenge(request)
        return json({'cancelled': True}, headers={'Cache-Control': 'no-store'})
    account, error = verify_login_challenge(request, data.get('otp'))
    if error is not None:
        return error
    return _finish_login(request, account)


@app.route('/api/v1/auth/change_password', methods=['POST'])
@credential_transaction
async def auth_change_password(request):
    """Change current logged-in user's password (mirrors enocloud first-login & voluntary password change)."""
    user = None
    try:
        user = auth.current_user(request)
    except Exception:
        pass
    if not user:
        user = request['session'].get('current_user') or request['session'].get('_auth')

    data = None
    try:
        data = request.json
    except Exception:
        pass
    if not data and hasattr(request, 'body') and request.body:
        try:
            import ujson as _ujson
            data = _ujson.loads(request.body)
        except Exception:
            try:
                import json as pyjson
                data = pyjson.loads(request.body.decode('utf-8'))
            except Exception:
                data = {}
    if not isinstance(data, dict):
        data = {}

    if not user:
        return json({"error_code": 401, "error_message": "Phiên làm việc đã hết hạn, vui lòng đăng nhập lại."}, status=401)

    old_password = str(data.get("old_password") or "")
    new_password = str(data.get("new_password") or "")
    confirm_password = str(data.get("confirm_password") or "")

    if not old_password or not new_password or not confirm_password:
        return json({"error_code": 400, "error_message": "Vui lòng điền đầy đủ mật khẩu hiện tại, mật khẩu mới và xác nhận mật khẩu."}, status=400)

    if new_password != confirm_password:
        return json({"error_code": 400, "error_message": "Mật khẩu xác nhận không khớp với mật khẩu mới."}, status=400)

    if new_password == old_password:
        return json({"error_code": 400, "error_message": "Mật khẩu mới phải khác mật khẩu hiện tại."}, status=400)

    ok_policy, policy_msg = check_password_policy(new_password, min_len=8)
    if not ok_policy:
        return json({"error_code": 400, "error_message": policy_msg}, status=400)

    user_email = str(user.get("email") or "").strip().lower()
    user_emp_id = user.get("employee_id") or user.get("id")

    # Handle PostgreSQL Employee account
    emp = None
    if user_emp_id:
        try:
            emp = db.session.query(Employee).filter(Employee.id == user_emp_id).with_for_update().populate_existing().first()
        except Exception:
            emp = None
    if not emp and user_email:
        emp = db.session.query(Employee).filter(func.lower(Employee.email) == user_email).with_for_update().populate_existing().first()

    if not emp:
        return json({"error_code": 404, "error_message": "Không tìm thấy thông tin tài khoản trong cơ sở dữ liệu."}, status=404)

    tags = dict(emp.tags) if isinstance(emp.tags, dict) else {}
    auth_meta = dict(tags.get("auth")) if isinstance(tags.get("auth"), dict) else {}

    if auth_meta.get("password_hash") and auth_meta.get("salt"):
        if not verify_password(old_password, auth_meta.get("password_hash"), auth_meta.get("salt")):
            return json({"error_code": 400, "error_message": "Mật khẩu hiện tại không chính xác!"}, status=400)
    else:
        legacy_pw = getattr(emp, "pass_word", None)
        if not legacy_pw or not secrets.compare_digest(old_password, str(legacy_pw)):
            return json({"error_code": 400, "error_message": "Mật khẩu hiện tại không chính xác!"}, status=400)

    new_salt = generate_salt()
    new_hash = hash_password(new_password, new_salt)
    expired_ts = floor(time.time()) + 180 * 86400  # 6 months, same as enocloud

    auth_meta["password_hash"] = new_hash
    auth_meta["salt"] = new_salt
    auth_meta["passwd_expired_date"] = expired_ts
    auth_meta["must_change_password"] = False
    auth_meta["updated_at"] = floor(time.time())
    tags["auth"] = auth_meta

    emp.tags = tags
    flag_modified(emp, "tags")
    db.session.commit()

    from application.controllers.api_activity_log import record_activity_log
    record_activity_log(
        request=request,
        user=user,
        action='UPDATE',
        subject='Auth',
        record_id=str(emp.id),
        summary=f"{emp.name or 'Thành viên'} đổi mật khẩu tài khoản",
        content={'employee_id': str(emp.id), 'email': emp.email or ''},
    )

    # Refresh session user
    updated_user = dict(user)
    updated_user["require_change_passwd"] = False
    try:
        request['session']['current_user'] = updated_user
        request['session']['_auth'] = updated_user
        auth.logout_user(request)
        auth.login_user(request, updated_user)
    except Exception:
        pass

    # Send confirmation email
    email_sent = False
    if emp.email:
        email_sent, _ = await asyncio.get_event_loop().run_in_executor(None, partial(send_password_changed_email, emp.name or "Thành viên", emp.email))

    return json({
        "error_code": 0,
        "message": "Đổi mật khẩu thành công!",
        "email_sent": email_sent,
        "user": updated_user
    })


@app.route('/api/v1/auth/admin_reset_password', methods=['POST'])
@credential_transaction
async def admin_reset_password(request):
    """Admin resets a member's password to a new random 8-char password & emails it (mirrors enocloud)."""
    sess_user = _get_req_admin_user(request)
    if not sess_user or not sess_user.get("id"):
        return json({"error_code": "UNAUTHORIZED", "error_message": "Vui lòng đăng nhập lại."}, status=401)
    if sess_user.get("role") != "admin":
        return json({"error_code": "FORBIDDEN", "error_message": "Chỉ Quản trị viên mới có quyền cấp lại mật khẩu."}, status=403)

    data = None
    try:
        data = request.json
    except Exception:
        pass
    if not data and hasattr(request, 'body') and request.body:
        try:
            import ujson as _ujson
            data = _ujson.loads(request.body)
        except Exception:
            data = {}
    if not isinstance(data, dict):
        data = {}

    emp_id = data.get("employee_id")
    if not emp_id:
        return json({"error_code": 400, "error_message": "Thiếu ID thành viên."}, status=400)

    emp = db.session.query(Employee).filter(Employee.id == emp_id).with_for_update().populate_existing().first()
    if not emp:
        return json({"error_code": 404, "error_message": "Không tìm thấy thành viên."}, status=404)

    if not emp.email:
        return json({"error_code": 400, "error_message": "Thành viên chưa có địa chỉ email để gửi mật khẩu."}, status=400)

    plain_password = generate_random_password(8)
    new_salt = generate_salt()
    new_hash = hash_password(plain_password, new_salt)

    tags = dict(emp.tags) if isinstance(emp.tags, dict) else {}
    tags["auth"] = dict(tags.get("auth") or {}, **{
        "password_hash": new_hash,
        "salt": new_salt,
        "passwd_expired_date": floor(time.time()),
        "must_change_password": True,
        "updated_at": floor(time.time())
    })
    emp.tags = tags
    flag_modified(emp, "tags")
    db.session.commit()

    from application.controllers.api_activity_log import record_activity_log
    record_activity_log(
        request=request,
        action='UPDATE',
        subject='Auth',
        record_id=str(emp.id),
        summary=f"Admin đặt lại mật khẩu cho {emp.name or emp.email}",
        content_changed={'employee_id': str(emp.id), 'name': emp.name or '', 'email': emp.email or ''},
    )

    nick = (emp.nick_name or "").lower()
    role_label = "Giảng viên hướng dẫn" if ("lecturer" in nick or "gv" in nick) else "Sinh viên thực hiện"
    host = getattr(request, "host", None) or "localhost:9035"
    scheme = getattr(request, "scheme", None) or "http"
    login_url = f"{scheme}://{host}/v3/login.html"

    ok, err = await asyncio.get_event_loop().run_in_executor(None, partial(send_account_activation_email,
        name=emp.name or "Thành viên",
        email=emp.email,
        role_label=role_label,
        employee_no=emp.employee_no or "",
        plain_password=plain_password,
        login_url=login_url,
        is_reset=True
    ))
    if not ok:
        return json({
            "error_code": 500,
            "error_message": f"Đã tạo mật khẩu mới nhưng gửi email thất bại: {err}"
        }, status=500)

    return json({
        "error_code": 0,
        "message": f"Đã cấp mật khẩu ngẫu nhiên mới và gửi tới email {emp.email}!"
    })


@app.route('/api/v1/auth/logout', methods=['GET', 'POST'])
async def auth_logout(request):
    discard_login_challenge(request)
    try:
        auth.logout_user(request)
    except Exception:
        pass

    try:
        if 'current_user' in request['session']:
            del request['session']['current_user']
        if '_auth' in request['session']:
            del request['session']['_auth']
        request['session'].clear()
    except Exception:
        pass

    return json({
        "error_code": 0,
        "message": "Đăng xuất thành công"
    })


@app.route('/api/v1/auth/me', methods=['GET'])
async def auth_me(request):
    user = None
    try:
        user = auth.current_user(request)
    except Exception:
        pass

    if not user:
        user = request['session'].get('current_user') or request['session'].get('_auth')

    if not user:
        return json({
            "error_code": 401,
            "error_message": "Chưa đăng nhập"
        }, status=401)

    return json({
        "error_code": 0,
        "user": user
    })


import os
import ujson
from datetime import datetime, timedelta

SETTINGS_FILE = os.path.join(os.path.dirname(__file__), 'system_settings.json')
DEFAULT_SETTINGS = {
    "max_topics_per_gvhd": 5,
    "max_students_per_topic": 2,
    "max_students_per_gvhd": 8,
    "lock_weekly_after_deadline": True,
    "term_name": "",
    "term_start_date": "",
    "term_end_date": "",
    "terms": []
}


def infer_academic_year(start_iso):
    """Infer school year like '2026-2027' from YYYY-MM-DD date (Aug-Dec -> Y-(Y+1), Jan-Jul -> (Y-1)-Y)."""
    if not start_iso:
        now = datetime.now()
        return f"{now.year}-{now.year + 1}" if now.month >= 8 else f"{now.year - 1}-{now.year}"
    try:
        dt = datetime.strptime(str(start_iso).strip()[:10], "%Y-%m-%d").date()
        return f"{dt.year}-{dt.year + 1}" if dt.month >= 8 else f"{dt.year - 1}-{dt.year}"
    except Exception:
        now = datetime.now()
        return f"{now.year}-{now.year + 1}" if now.month >= 8 else f"{now.year - 1}-{now.year}"


def _norm_cohort_str(raw):
    s = str(raw or "").strip().upper()
    if not s:
        return ""
    if s.isdigit():
        return "K" + s
    return s


def _ts_to_iso_vn(ts_val):
    if not ts_val:
        return ""
    try:
        num = float(ts_val)
        if num > 1000000000000:
            num = num / 1000.0
        from datetime import timezone
        return datetime.fromtimestamp(num, tz=timezone(timedelta(hours=7))).strftime("%Y-%m-%d")
    except Exception:
        return ""


def _get_project_academic_year(proj):
    ay = str(getattr(proj, "product_name", None) or "").strip()
    if ay:
        return ay
    iso = _ts_to_iso_vn(getattr(proj, "start_date", None))
    return infer_academic_year(iso)


def ensure_terms_seeded(settings):
    """If settings['terms'] is empty, auto-seed distinct (academic_year, cohort, batch) terms from existing Projects."""
    terms = settings.get("terms")
    if isinstance(terms, list) and len(terms) > 0:
        return settings

    from application.models import Project
    projs = db.session.query(Project).filter(Project.deleted == False).all()
    seen = {}
    fallback_start = str(settings.get("term_start_date") or "").strip()
    fallback_end = str(settings.get("term_end_date") or "").strip()

    for p in projs:
        cohort = _norm_cohort_str(p.client_name)
        batch = str(p.client_no or "").strip()
        if not cohort and not batch:
            continue
        s_iso = _ts_to_iso_vn(p.start_date) or fallback_start
        e_iso = _ts_to_iso_vn(p.end_date) or fallback_end
        if s_iso and not e_iso:
            try:
                e_iso = (datetime.strptime(s_iso, "%Y-%m-%d").date() + timedelta(days=83)).isoformat()
            except Exception:
                e_iso = ""
        ay = str(p.product_name or "").strip() or infer_academic_year(s_iso)
        key = (ay.lower(), cohort.lower(), batch.lower())
        if key not in seen:
            seen[key] = {
                "id": "term_" + uuid.uuid4().hex[:10],
                "academic_year": ay,
                "cohort": cohort or "K17",
                "batch": batch or "Đợt 1",
                "start_date": s_iso,
                "end_date": e_iso
            }

    seeded = list(seen.values())
    if not seeded and fallback_start:
        seeded.append({
            "id": "term_" + uuid.uuid4().hex[:10],
            "academic_year": infer_academic_year(fallback_start),
            "cohort": _norm_cohort_str(settings.get("term_name") or "K17").replace("ĐATN", "").strip() or "K17",
            "batch": "Đợt 1",
            "start_date": fallback_start,
            "end_date": fallback_end
        })

    if seeded:
        seeded.sort(key=lambda t: (t.get("academic_year") or "", t.get("cohort") or "", t.get("batch") or ""))
        settings["terms"] = seeded
        save_system_settings(settings)
    return settings


@serialize_file_updates(SETTINGS_FILE)
def upsert_term_in_settings(academic_year, cohort, batch, start_iso, end_iso):
    """Ensure a (academic_year, cohort, batch) term exists in settings['terms'] without altering other terms."""
    settings = ensure_terms_seeded(load_system_settings())
    terms = list(settings.get("terms") or [])
    ay = str(academic_year or "").strip() or infer_academic_year(start_iso)
    coh = _norm_cohort_str(cohort)
    bat = str(batch or "").strip()
    if not coh or not bat:
        return None
    s_iso = str(start_iso or "").strip()[:10]
    e_iso = str(end_iso or "").strip()[:10]
    if s_iso and not e_iso:
        try:
            e_iso = (datetime.strptime(s_iso, "%Y-%m-%d").date() + timedelta(days=83)).isoformat()
        except Exception:
            e_iso = ""

    for t in terms:
        if (str(t.get("academic_year") or "").strip().lower() == ay.lower() and
                _norm_cohort_str(t.get("cohort")) == coh and
                str(t.get("batch") or "").strip().lower() == bat.lower()):
            if s_iso:
                t["start_date"] = s_iso
            if e_iso:
                t["end_date"] = e_iso
            settings["terms"] = terms
            save_system_settings(settings)
            return t

    new_term = {
        "id": "term_" + uuid.uuid4().hex[:10],
        "academic_year": ay,
        "cohort": coh,
        "batch": bat,
        "start_date": s_iso,
        "end_date": e_iso,
        "max_topics_per_gvhd": max(1, int(settings.get("max_topics_per_gvhd", 5) or 5)),
        "max_students_per_topic": max(1, int(settings.get("max_students_per_topic", 2) or 2)),
        "max_students_per_gvhd": max(1, int(settings.get("max_students_per_gvhd", 8) or 8))
    }
    terms.append(new_term)
    settings["terms"] = terms
    save_system_settings(settings)
    from application.controllers.api_activity_log import record_activity_log
    record_activity_log(
        request=None,
        action='CREATE',
        subject='Term',
        record_id=new_term['id'],
        summary=f"Tạo đợt ĐATN mới: {coh} • {bat} ({ay})",
        content=new_term,
    )
    return new_term


def get_term_default_limits(term, settings):
    """Return (max_topics_per_gvhd, max_students_per_topic, max_students_per_gvhd) for a term, falling back to global settings."""
    s = settings or {}
    t = term if isinstance(term, dict) else {}
    mt = max(1, int(t.get("max_topics_per_gvhd") or s.get("max_topics_per_gvhd", 5) or 5))
    mst = max(1, int(t.get("max_students_per_topic") or s.get("max_students_per_topic", 2) or 2))
    msg = max(1, int(t.get("max_students_per_gvhd") or s.get("max_students_per_gvhd", 8) or 8))
    return mt, mst, msg


def find_term_by_id(settings, term_id):
    """Return term dict matching term_id from settings['terms'], or None."""
    if not term_id:
        return None
    s = ensure_terms_seeded(settings or load_system_settings())
    for t in (s.get("terms") or []):
        if str(t.get("id") or "") == str(term_id):
            return t
    return None


def project_matches_term(proj, term):
    """Return True if Project belongs to the given term (matching academic_year, cohort, batch)."""
    if not proj or not isinstance(term, dict):
        return False
    p_key = (
        _get_project_academic_year(proj).lower(),
        _norm_cohort_str(proj.client_name).lower(),
        str(proj.client_no or "").strip().lower()
    )
    t_key = (
        str(term.get("academic_year") or "").strip().lower(),
        _norm_cohort_str(term.get("cohort")).lower(),
        str(term.get("batch") or "").strip().lower()
    )
    return p_key == t_key


def find_term_for_project(settings, proj):
    """Find matching term dict for a Project, or None."""
    if not proj:
        return None
    s = ensure_terms_seeded(settings or load_system_settings())
    for t in (s.get("terms") or []):
        if project_matches_term(proj, t):
            return t
    return None


def compute_term_weeks(start_iso, end_iso):
    """Compute sequential 7-day weeks from term_start_date to term_end_date."""
    if not start_iso or not end_iso:
        return []
    try:
        start_dt = datetime.strptime(str(start_iso).strip(), "%Y-%m-%d").date()
        end_dt = datetime.strptime(str(end_iso).strip(), "%Y-%m-%d").date()
    except Exception:
        return []
    if end_dt < start_dt:
        return []

    weeks = []
    cur = start_dt
    idx = 1
    while cur <= end_dt and idx <= 52:
        w_end = min(cur + timedelta(days=6), end_dt)
        weeks.append({
            "week": idx,
            "start_date": cur.isoformat(),
            "end_date": w_end.isoformat(),
            "label": f"{cur.strftime('%d/%m/%Y')} - {w_end.strftime('%d/%m/%Y')}",
            "short_label": f"{cur.strftime('%d/%m')} - {w_end.strftime('%d/%m')}"
        })
        cur = cur + timedelta(days=7)
        idx += 1
    return weeks


def load_system_settings():
    if os.path.exists(SETTINGS_FILE):
        try:
            with open(SETTINGS_FILE, 'r', encoding='utf-8') as f:
                data = ujson.load(f)
                res = dict(DEFAULT_SETTINGS)
                res.update(data)
                return res
        except (ValueError, OSError) as exc:
            raise RuntimeError("Không đọc được thiết lập; dữ liệu hiện có được giữ nguyên.") from exc
    return dict(DEFAULT_SETTINGS)

def save_system_settings(settings):
    atomic_json_write(SETTINGS_FILE, settings)

@app.route('/api/v1/system_settings', methods=['GET', 'POST', 'PUT'])
@serialize_file_updates(SETTINGS_FILE)
async def system_settings_endpoint(request):
    if request.method in ['POST', 'PUT']:
        from application.controllers.helpers.access_control import require_admin
        error = require_admin(request)
        if error is not None:
            return error
        sess_user = None
        try:
            sess_user = auth.current_user(request)
        except Exception:
            pass
        if not sess_user:
            try:
                sess_user = request['session'].get('current_user') or request['session'].get('_auth')
            except Exception:
                pass
        if isinstance(sess_user, dict) and sess_user.get("role") and sess_user.get("role") != "admin":
            return json({
                "error_code": "FORBIDDEN",
                "error_message": "Chỉ Quản trị viên mới có quyền thay đổi quy định và thời gian đợt ĐATN."
            }, status=403)

        data = None
        try:
            data = request.json
        except Exception:
            pass
        if not data and hasattr(request, 'body') and request.body:
            try:
                data = ujson.loads(request.body)
            except Exception as e1:
                try:
                    import json as pyjson
                    data = pyjson.loads(request.body.decode('utf-8'))
                except Exception as e2:
                    print("JSON decode error:", e1, e2)
        if isinstance(data, dict):
            current = ensure_terms_seeded(load_system_settings())
            target_term_id = str(data.get('term_id') or '').strip()

            if target_term_id:
                terms = list(current.get('terms') or [])
                t_idx = next((i for i, t in enumerate(terms) if str(t.get('id') or '') == target_term_id), None)
                if t_idx is None:
                    return json({
                        "error_code": "NOT_FOUND",
                        "error_message": "Không tìm thấy đợt ĐATN cần lưu thiết lập."
                    }, status=404)
                t_obj = dict(terms[t_idx])
                if 'max_topics_per_gvhd' in data:
                    t_obj['max_topics_per_gvhd'] = max(1, int(data['max_topics_per_gvhd']))
                if 'max_students_per_topic' in data:
                    t_obj['max_students_per_topic'] = max(1, int(data['max_students_per_topic']))
                if 'max_students_per_gvhd' in data:
                    t_obj['max_students_per_gvhd'] = max(1, int(data['max_students_per_gvhd']))
                if 'lock_weekly_after_deadline' in data:
                    lock_val = bool(data['lock_weekly_after_deadline'])
                    t_obj['lock_weekly_after_deadline'] = lock_val
                    current['lock_weekly_after_deadline'] = lock_val
                terms[t_idx] = t_obj
                current['terms'] = terms
                save_system_settings(current)
                from application.controllers.api_activity_log import record_activity_log
                record_activity_log(
                    request=request,
                    action='UPDATE',
                    subject='Settings',
                    record_id=target_term_id,
                    summary=f"Cập nhật quy định chỉ tiêu đợt {t_obj.get('cohort', '')} • {t_obj.get('batch', '')}",
                    content_changed={'term_id': target_term_id, 'max_topics_per_gvhd': t_obj.get('max_topics_per_gvhd'), 'max_students_per_topic': t_obj.get('max_students_per_topic'), 'max_students_per_gvhd': t_obj.get('max_students_per_gvhd'), 'lock_weekly_after_deadline': t_obj.get('lock_weekly_after_deadline')},
                )
                enriched = _enrich_terms_with_counts(terms, current)
                saved_term = next((x for x in enriched if str(x.get('id')) == target_term_id), t_obj)
                weeks = compute_term_weeks(saved_term.get('start_date'), saved_term.get('end_date'))
                return json({"error_code": 0, "settings": current, "term": saved_term, "terms": enriched, "weeks": weeks})

            if 'max_topics_per_gvhd' in data:
                current['max_topics_per_gvhd'] = max(1, int(data['max_topics_per_gvhd']))
            if 'max_students_per_topic' in data:
                current['max_students_per_topic'] = max(1, int(data['max_students_per_topic']))
            if 'max_students_per_gvhd' in data:
                current['max_students_per_gvhd'] = max(1, int(data['max_students_per_gvhd']))
            if 'lock_weekly_after_deadline' in data:
                current['lock_weekly_after_deadline'] = bool(data['lock_weekly_after_deadline'])
            if 'term_name' in data:
                current['term_name'] = str(data.get('term_name') or '').strip()

            new_start = str(data.get('term_start_date') if 'term_start_date' in data else current.get('term_start_date') or '').strip()
            new_end = str(data.get('term_end_date') if 'term_end_date' in data else current.get('term_end_date') or '').strip()

            if new_start or new_end:
                if not new_start or not new_end:
                    return json({
                        "error_code": "PARAM_ERROR",
                        "error_message": "Vui lòng nhập đầy đủ cả Ngày bắt đầu và Ngày kết thúc đợt ĐATN."
                    }, status=400)
                try:
                    s_dt = datetime.strptime(new_start, "%Y-%m-%d").date()
                    e_dt = datetime.strptime(new_end, "%Y-%m-%d").date()
                except Exception:
                    return json({
                        "error_code": "PARAM_ERROR",
                        "error_message": "Định dạng ngày không hợp lệ (cần YYYY-MM-DD)."
                    }, status=400)
                if e_dt < s_dt:
                    return json({
                        "error_code": "PARAM_ERROR",
                        "error_message": "Ngày kết thúc đợt ĐATN phải sau hoặc bằng Ngày bắt đầu."
                    }, status=400)
                if (e_dt - s_dt).days > 365:
                    return json({
                        "error_code": "PARAM_ERROR",
                        "error_message": "Thời lượng đợt ĐATN không được vượt quá 52 tuần (1 năm)."
                    }, status=400)

            if 'term_start_date' in data:
                current['term_start_date'] = new_start
            if 'term_end_date' in data:
                current['term_end_date'] = new_end

            save_system_settings(current)
            from application.controllers.api_activity_log import record_activity_log
            record_activity_log(
                request=request,
                action='UPDATE',
                subject='Settings',
                summary="Cập nhật Thiết lập Quy định ĐATN chung",
                content_changed={k: v for k, v in data.items() if k in ('max_topics_per_gvhd', 'max_students_per_topic', 'max_students_per_gvhd', 'lock_weekly_after_deadline', 'term_name', 'term_start_date', 'term_end_date')},
            )
            weeks = compute_term_weeks(current.get('term_start_date'), current.get('term_end_date'))
            return json({"error_code": 0, "settings": current, "weeks": weeks})

    current = ensure_terms_seeded(load_system_settings())
    weeks = compute_term_weeks(current.get('term_start_date'), current.get('term_end_date'))
    return json({"error_code": 0, "settings": current, "weeks": weeks})


def _get_req_admin_user(request):
    sess_user = None
    try:
        sess_user = auth.current_user(request)
    except Exception:
        pass
    if not sess_user:
        try:
            sess_user = request['session'].get('current_user') or request['session'].get('_auth')
        except Exception:
            pass
    return sess_user if isinstance(sess_user, dict) else {}


def _read_req_dict(request):
    data = None
    try:
        data = request.json
    except Exception:
        pass
    if not data and hasattr(request, 'body') and request.body:
        try:
            data = ujson.loads(request.body)
        except Exception:
            try:
                import json as pyjson
                data = pyjson.loads(request.body.decode('utf-8'))
            except Exception:
                data = {}
    return data if isinstance(data, dict) else {}


def _enrich_terms_with_counts(terms, settings=None):
    from application.models import Project
    sett = settings or load_system_settings()
    projs = db.session.query(Project).filter(Project.deleted == False).all()
    counts = {}
    for p in projs:
        key = (
            _get_project_academic_year(p).lower(),
            _norm_cohort_str(p.client_name).lower(),
            str(p.client_no or "").strip().lower()
        )
        counts[key] = counts.get(key, 0) + 1

    enriched = []
    for t in (terms or []):
        item = dict(t)
        ay = str(item.get("academic_year") or "").strip()
        coh = _norm_cohort_str(item.get("cohort"))
        bat = str(item.get("batch") or "").strip()
        mt, mst, msg = get_term_default_limits(item, sett)
        item["academic_year"] = ay
        item["cohort"] = coh
        item["batch"] = bat
        item["max_topics_per_gvhd"] = mt
        item["max_students_per_topic"] = mst
        item["max_students_per_gvhd"] = msg
        item["weeks"] = compute_term_weeks(item.get("start_date"), item.get("end_date"))
        item["week_count"] = len(item["weeks"])
        item["project_count"] = counts.get((ay.lower(), coh.lower(), bat.lower()), 0)
        enriched.append(item)

    enriched.sort(key=lambda x: (x.get("academic_year") or "", x.get("cohort") or "", x.get("batch") or ""), reverse=False)
    enriched.sort(key=lambda x: x.get("academic_year") or "", reverse=True)
    return enriched


@app.route('/api/v1/datn/terms', methods=['GET', 'POST'])
@serialize_file_updates(SETTINGS_FILE)
async def datn_terms_collection(request):
    """List all independent ĐATN terms (by academic_year, cohort, batch) or create a new term without affecting old terms."""
    settings = ensure_terms_seeded(load_system_settings())

    if request.method == 'GET':
        return json({
            "error_code": 0,
            "terms": _enrich_terms_with_counts(settings.get("terms") or [])
        })

    sess_user = _get_req_admin_user(request)
    if sess_user.get("role") != "admin":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Chỉ Quản trị viên mới có quyền tạo đợt ĐATN mới."
        }, status=403)

    data = _read_req_dict(request)
    academic_year = str(data.get("academic_year") or "").strip()
    cohort = _norm_cohort_str(data.get("cohort") or "")
    batch = str(data.get("batch") or "").strip()
    start_date = str(data.get("start_date") or "").strip()[:10]
    end_date = str(data.get("end_date") or "").strip()[:10]

    if not cohort or not batch:
        return json({
            "error_code": "PARAM_ERROR",
            "error_message": "Vui lòng nhập đầy đủ Khóa học và Tên đợt thực hiện."
        }, status=400)
    if not start_date:
        return json({
            "error_code": "PARAM_ERROR",
            "error_message": "Vui lòng chọn Ngày bắt đầu cho đợt ĐATN mới."
        }, status=400)

    try:
        s_dt = datetime.strptime(start_date, "%Y-%m-%d").date()
        if not end_date:
            e_dt = s_dt + timedelta(days=83)
            end_date = e_dt.isoformat()
        else:
            e_dt = datetime.strptime(end_date, "%Y-%m-%d").date()
    except Exception:
        return json({
            "error_code": "PARAM_ERROR",
            "error_message": "Định dạng ngày không hợp lệ."
        }, status=400)

    if e_dt < s_dt:
        return json({
            "error_code": "PARAM_ERROR",
            "error_message": "Ngày kết thúc phải sau hoặc bằng Ngày bắt đầu."
        }, status=400)
    if (e_dt - s_dt).days > 365:
        return json({
            "error_code": "PARAM_ERROR",
            "error_message": "Thời lượng đợt ĐATN không được vượt quá 52 tuần."
        }, status=400)

    if not academic_year:
        academic_year = infer_academic_year(start_date)

    terms = list(settings.get("terms") or [])
    for existing in terms:
        if (str(existing.get("academic_year") or "").strip().lower() == academic_year.lower() and
                _norm_cohort_str(existing.get("cohort")) == cohort and
                str(existing.get("batch") or "").strip().lower() == batch.lower()):
            return json({
                "error_code": "DUPLICATE_TERM",
                "error_message": f"Đợt {batch} của {cohort} ({academic_year}) đã tồn tại."
            }, status=400)

    new_term = {
        "id": "term_" + uuid.uuid4().hex[:10],
        "academic_year": academic_year,
        "cohort": cohort,
        "batch": batch,
        "start_date": start_date,
        "end_date": end_date,
        "max_topics_per_gvhd": max(1, int(data.get("max_topics_per_gvhd") or settings.get("max_topics_per_gvhd", 5) or 5)),
        "max_students_per_topic": max(1, int(data.get("max_students_per_topic") or settings.get("max_students_per_topic", 2) or 2)),
        "max_students_per_gvhd": max(1, int(data.get("max_students_per_gvhd") or settings.get("max_students_per_gvhd", 8) or 8))
    }
    terms.append(new_term)
    settings["terms"] = terms
    save_system_settings(settings)
    from application.controllers.api_activity_log import record_activity_log
    record_activity_log(
        request=request,
        action='CREATE',
        subject='Term',
        record_id=new_term['id'],
        summary=f"Tạo đợt ĐATN mới: {cohort} • {batch} ({academic_year})",
        content=new_term,
    )

    enriched = _enrich_terms_with_counts(terms)
    created_enriched = next((t for t in enriched if t["id"] == new_term["id"]), new_term)
    return json({
        "error_code": 0,
        "term": created_enriched,
        "terms": enriched,
        "message": f"Đã tạo đợt mới {cohort} • {batch} • Năm học {academic_year} (không ảnh hưởng các đợt cũ)."
    })


@app.route('/api/v1/datn/terms/<term_id>', methods=['PUT', 'DELETE'])
@serialize_file_updates(SETTINGS_FILE)
async def datn_term_single(request, term_id):
    """Edit or delete a single independent ĐATN term (Admin only)."""
    sess_user = _get_req_admin_user(request)
    if sess_user.get("role") != "admin":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Chỉ Quản trị viên mới có quyền chỉnh sửa hoặc xóa đợt ĐATN."
        }, status=403)

    settings = ensure_terms_seeded(load_system_settings())
    terms = list(settings.get("terms") or [])
    idx = next((i for i, t in enumerate(terms) if str(t.get("id")) == str(term_id)), None)
    if idx is None:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy đợt ĐATN cần xử lý."}, status=404)

    if request.method == 'DELETE':
        del_term = dict(terms.pop(idx))
        settings["terms"] = terms
        save_system_settings(settings)
        from application.controllers.api_activity_log import record_activity_log
        record_activity_log(
            request=request,
            action='DELETE',
            subject='Term',
            record_id=str(term_id),
            summary=f"Xóa đợt ĐATN: {del_term.get('cohort', '')} • {del_term.get('batch', '')}",
            content=del_term,
        )
        return json({
            "error_code": 0,
            "terms": _enrich_terms_with_counts(terms),
            "message": "Đã xóa cấu hình đợt ĐATN (dữ liệu đề tài cũ vẫn được giữ nguyên)."
        })

    data = _read_req_dict(request)
    old_term = dict(terms[idx])
    academic_year = str(data.get("academic_year") if "academic_year" in data else old_term.get("academic_year") or "").strip()
    cohort = _norm_cohort_str(data.get("cohort") if "cohort" in data else old_term.get("cohort") or "")
    batch = str(data.get("batch") if "batch" in data else old_term.get("batch") or "").strip()
    start_date = str(data.get("start_date") if "start_date" in data else old_term.get("start_date") or "").strip()[:10]
    end_date = str(data.get("end_date") if "end_date" in data else old_term.get("end_date") or "").strip()[:10]
    apply_to_term_projects = bool(data.get("apply_to_term_projects", False))

    if not cohort or not batch or not start_date:
        return json({"error_code": "PARAM_ERROR", "error_message": "Thiếu thông tin Khóa, Đợt hoặc Ngày bắt đầu."}, status=400)
    try:
        s_dt = datetime.strptime(start_date, "%Y-%m-%d").date()
        e_dt = datetime.strptime(end_date, "%Y-%m-%d").date() if end_date else (s_dt + timedelta(days=83))
        end_date = e_dt.isoformat()
    except Exception:
        return json({"error_code": "PARAM_ERROR", "error_message": "Định dạng ngày không hợp lệ."}, status=400)
    if e_dt < s_dt or (e_dt - s_dt).days > 365:
        return json({"error_code": "PARAM_ERROR", "error_message": "Khoảng thời gian đợt không hợp lệ."}, status=400)
    if not academic_year:
        academic_year = infer_academic_year(start_date)

    for j, other in enumerate(terms):
        if j == idx:
            continue
        if (str(other.get("academic_year") or "").strip().lower() == academic_year.lower() and
                _norm_cohort_str(other.get("cohort")) == cohort and
                str(other.get("batch") or "").strip().lower() == batch.lower()):
            return json({"error_code": "DUPLICATE_TERM", "error_message": f"Đợt {batch} của {cohort} ({academic_year}) đã tồn tại."}, status=400)

    old_mt, old_mst, old_msg = get_term_default_limits(old_term, settings)
    terms[idx] = {
        "id": old_term["id"],
        "academic_year": academic_year,
        "cohort": cohort,
        "batch": batch,
        "start_date": start_date,
        "end_date": end_date,
        "max_topics_per_gvhd": max(1, int(data["max_topics_per_gvhd"])) if "max_topics_per_gvhd" in data else old_mt,
        "max_students_per_topic": max(1, int(data["max_students_per_topic"])) if "max_students_per_topic" in data else old_mst,
        "max_students_per_gvhd": max(1, int(data["max_students_per_gvhd"])) if "max_students_per_gvhd" in data else old_msg
    }
    settings["terms"] = terms
    save_system_settings(settings)
    from application.controllers.api_activity_log import record_activity_log
    record_activity_log(
        request=request,
        action='UPDATE',
        subject='Term',
        record_id=str(term_id),
        summary=f"Cập nhật đợt ĐATN: {cohort} • {batch} ({academic_year})",
        content=old_term,
        content_changed=terms[idx],
    )

    updated_proj_count = 0
    if apply_to_term_projects:
        from application.models import Project
        from datetime import timezone
        tz_vn = timezone(timedelta(hours=7))
        new_start_ts = int(datetime(s_dt.year, s_dt.month, s_dt.day, 0, 0, 0, tzinfo=tz_vn).timestamp())
        new_end_ts = int(datetime(e_dt.year, e_dt.month, e_dt.day, 0, 0, 0, tzinfo=tz_vn).timestamp())
        old_key = (
            str(old_term.get("academic_year") or "").strip().lower(),
            _norm_cohort_str(old_term.get("cohort")).lower(),
            str(old_term.get("batch") or "").strip().lower()
        )
        projs = db.session.query(Project).filter(Project.deleted == False).all()
        for p in projs:
            p_key = (
                _get_project_academic_year(p).lower(),
                _norm_cohort_str(p.client_name).lower(),
                str(p.client_no or "").strip().lower()
            )
            if p_key == old_key:
                p.product_name = academic_year
                p.client_name = cohort
                p.client_no = batch
                p.start_date = new_start_ts
                p.end_date = new_end_ts
                updated_proj_count += 1
        if updated_proj_count:
            db.session.commit()

    return json({
        "error_code": 0,
        "term": terms[idx],
        "terms": _enrich_terms_with_counts(terms),
        "updated_project_count": updated_proj_count,
        "message": f"Đã cập nhật đợt {cohort} • {batch} ({academic_year})" + (f" và đồng bộ {updated_proj_count} đề tài của đợt này." if updated_proj_count else ".")
    })


