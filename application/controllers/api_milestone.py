"""Versioned G1/G2/G3 submissions using existing Post storage."""
import copy
import json as jsonlib
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote

from gatco.response import json, raw
from sqlalchemy.orm.attributes import flag_modified

from application.server import app
from application.database import db
from application.models import Post, Project
from application.controllers.helpers.access_control import require_project_access, require_admin, session_user
from application.controllers.api_defense import (
    serialize_defense_changes, _extract_project_roles, _lecturer_owns_project,
    ALLOWED_UPLOAD_EXTS, MAX_UPLOAD_BYTES,
)
from application.controllers.api_activity_log import record_activity_log

CATEGORY = 'DATN_MILESTONE'
GATES = (('G1', 'Đề cương'), ('G2', 'Kiểm tra giữa kỳ'), ('G3', 'Nộp quyển'))
TZ = timezone(timedelta(hours=7))
UPLOAD_ROOT = Path(__file__).resolve().parents[2] / 'private_uploads' / 'datn_milestones'


def _error(code, message, status=400):
    return json({'error_code': code, 'error_message': message}, status=status)


def _body(request):
    try:
        data = jsonlib.loads(request.form.get('payload')) if request.form and request.form.get('payload') else request.json
    except Exception:
        data = None
    return data if isinstance(data, dict) else {}


def _prepare_file(request, project):
    file = request.files.get('file') if request.files else None
    if file is None:
        return None, None
    if not file.body:
        raise ValueError('Tệp tải lên không được rỗng.')
    if len(file.body) > MAX_UPLOAD_BYTES:
        raise ValueError('Dung lượng tệp tối đa là 25 MB.')
    name = str(file.name or '').replace('\\', '/').split('/')[-1]
    if not name or len(name) > 200 or any(ord(c) < 32 or ord(c) == 127 for c in name):
        raise ValueError('Tên tệp không hợp lệ hoặc dài quá 200 ký tự.')
    if Path(name).suffix.lower() not in ALLOWED_UPLOAD_EXTS:
        raise ValueError('Hỗ trợ PDF, Word (.doc/.docx), PowerPoint (.ppt/.pptx) và ZIP/RAR.')
    file_id = uuid.uuid4().hex
    metadata = {'id': file_id, 'name': name, 'size': len(file.body),
                'url': '/api/v1/datn/milestones/file/%s/%s' % (project.id, file_id),
                'mime': 'application/octet-stream', 'uploaded_at': int(time.time())}
    return metadata, (UPLOAD_ROOT / str(project.id) / file_id, file.body)


@app.route('/api/v1/datn/milestones/file/<project_id>/<file_id>', methods=['GET'])
@serialize_defense_changes
async def milestone_file(request, project_id=None, file_id=None):
    project, user, error = _context(request, {'project_id': project_id})
    if error is not None:
        return error
    try:
        if uuid.UUID(file_id).hex != file_id:
            raise ValueError()
    except (ValueError, TypeError, AttributeError):
        return _error('PARAM_ERROR', 'Mã tệp không hợp lệ.')
    metadata = None
    for post in _posts(project.id):
        tags = post.tags or {}
        submissions = [tags.get('submission') or {}] + [v.get('submission') or {} for v in tags.get('revisions', [])]
        metadata = next((s['document_file'] for s in submissions
                         if isinstance(s.get('document_file'), dict) and s['document_file'].get('id') == file_id), None)
        if metadata:
            break
    if not metadata:
        return _error('NOT_FOUND', 'Không tìm thấy tệp trong lịch sử mốc.', 404)
    target = UPLOAD_ROOT / str(project.id) / file_id
    try:
        content = target.read_bytes()
    except FileNotFoundError:
        return _error('NOT_FOUND', 'Tệp không còn trên hệ thống lưu trữ.', 404)
    except OSError:
        return _error('FILE_UNAVAILABLE', 'Chưa đọc được tệp. Vui lòng thử lại.', 503)
    return raw(content, headers={'Content-Type': 'application/octet-stream',
                                'Content-Disposition': "attachment; filename=\"document\"; filename*=UTF-8''" + quote(metadata['name'], safe=''),
                                'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
                                'Content-Security-Policy': "default-src 'none'; sandbox"})


def _posts(project_id):
    return db.session.query(Post).filter(Post.deleted == False, Post.category_name == CATEGORY,
                                        Post.tags['project_id'].astext == str(project_id)).all()


def _term(project):
    from application.controllers.api_auth import load_system_settings, find_term_for_project
    return find_term_for_project(load_system_settings(), project)


def _config(term_id):
    return db.session.query(Post).filter(Post.deleted == False, Post.category_name == CATEGORY,
                                        Post.tags['kind'].astext == 'datn_milestone_config',
                                        Post.tags['term_id'].astext == str(term_id)).first()


def _date(value, end=False):
    day = datetime.strptime(str(value), '%Y-%m-%d')
    if day.strftime('%Y-%m-%d') != value:
        raise ValueError('Invalid date')
    day = day.replace(tzinfo=TZ)
    return int((day + timedelta(days=1) - timedelta(seconds=1) if end else day).timestamp())


def _event(user, action, **fields):
    return dict(action=action, at=int(time.time()), by_id=str(user.get('employee_id') or user['id']),
                by_name=str(user.get('name') or ''), **fields)


def milestone_completion(project_id):
    rows = {p.tags.get('gate'): p.tags for p in _posts(project_id)}
    return all((rows.get(code) or {}).get('status') == 'approved' for code, _ in GATES)


def progress_alerts(allowed_ids, project_id='', settings=None):
    """Compact scoped milestone states; load records in bulk, never expose files/reviews."""
    from application.controllers.api_auth import load_system_settings, find_term_for_project

    settings = settings if settings is not None else load_system_settings()
    projects = db.session.query(Project).filter(Project.deleted == False, Project.status != 4)
    if allowed_ids is not None:
        projects = projects.filter(Project.id.in_(allowed_ids))
    if project_id:
        try:
            uuid.UUID(project_id)
        except (ValueError, TypeError):
            return {}
        projects = projects.filter(Project.id == project_id)
    projects = projects.all()
    ids = [str(p.id) for p in projects]
    if not ids:
        return {}
    records = db.session.query(Post).filter(
        Post.deleted == False, Post.category_name == CATEGORY,
        Post.tags['project_id'].astext.in_(ids),
    ).all()
    by_project = {}
    for post in records:
        tags = post.tags or {}
        by_project.setdefault(str(tags.get('project_id')), {})[tags.get('gate')] = tags
    configs = {str(p.tags.get('term_id')): p.tags for p in db.session.query(Post).filter(
        Post.deleted == False, Post.category_name == CATEGORY,
        Post.tags['kind'].astext == 'datn_milestone_config',
    ).all()}
    result = {}
    for project in projects:
        term = find_term_for_project(settings, project)
        config = configs.get(str(term['id'])) if term else None
        gates = []
        if config:
            for code, name in GATES:
                schedule = next((s for s in config.get('gates', []) if s['code'] == code), None)
                if not schedule:
                    continue
                tags = by_project.get(str(project.id), {}).get(code, {})
                gates.append({'code': code, 'name': name, 'status': tags.get('status') or 'not_submitted',
                              'deadline_ts': max(_date(schedule['deadline_date'], True),
                                                 int(tags.get('extended_until') or 0))})
        result[str(project.id)] = gates
    return result


def _context(request, body):
    pid = str(body.get('project_id') or request.args.get('project_id') or '').strip()
    error = require_project_access(request, pid)
    if error is not None:
        return None, None, error
    user = session_user(request)
    project = db.session.query(Project).filter(Project.id == pid, Project.deleted == False).first()
    if user['role'] == 'lecturer':
        uid = str(user.get('employee_id') or user['id'])
        if not _lecturer_owns_project(project, _extract_project_roles(pid), uid):
            return None, None, _error('FORBIDDEN', 'Chỉ GVHD được truy cập mốc của đề tài.', 403)
    return project, user, None


def _serialize(project):
    term = _term(project)
    config_post = _config(term['id']) if term else None
    config = config_post.tags if config_post else {}
    records = {p.tags.get('gate'): p.tags for p in _posts(project.id)}
    now = int(time.time())
    result = []
    previous_passed = True
    for code, name in GATES:
        schedule = next((s for s in config.get('gates', []) if s['code'] == code), {})
        tags = records.get(code) or {}
        start = _date(schedule['start_date']) if schedule else 0
        deadline = max(_date(schedule['deadline_date'], True) if schedule else 0, tags.get('extended_until') or 0)
        status = tags.get('status') or 'not_submitted'
        result.append(dict(code=code, name=name, status=status, revision=int(tags.get('revision') or 0),
                           submission=tags.get('submission'), review=tags.get('review'),
                           revisions=tags.get('revisions') or [], events=tags.get('events') or [],
                           start_ts=start, deadline_ts=deadline,
                           can_submit=bool(schedule and previous_passed and start <= now <= deadline
                                           and status in ('not_submitted', 'pending', 'needs_revision')),
                           previous_passed=previous_passed, schedule=schedule))
        previous_passed = previous_passed and status == 'approved'
    return {'project_id': str(project.id), 'term_id': str(term['id']) if term else '',
            'config_id': str(config_post.id) if config_post else '',
            'configured': bool(config_post), 'config_revision': int(config.get('revision') or 0),
            'gates': result, 'completed': previous_passed}


@app.route('/api/v1/datn/milestones', methods=['GET'])
@serialize_defense_changes
async def milestone_list(request):
    project, user, error = _context(request, {})
    if error is not None:
        return error
    return json({'error_code': 0, 'data': _serialize(project)})


def _serialize_config(term):
    post = _config(term['id'])
    tags = (post.tags or {}) if post else {}
    schedules = {gate['code']: gate for gate in tags.get('gates', [])}
    return {'term_id': str(term['id']), 'configured': bool(post),
            'config_revision': int(tags.get('revision') or 0),
            'gates': [dict(code=code, name=name,
                           start_date=schedules.get(code, {}).get('start_date', ''),
                           deadline_date=schedules.get(code, {}).get('deadline_date', ''))
                      for code, name in GATES]}


@app.route('/api/v1/datn/milestones/config', methods=['GET', 'POST'])
@serialize_defense_changes
async def milestone_config(request):
    error = require_admin(request)
    if error is not None:
        return error
    user = session_user(request)
    body = _body(request) if request.method == 'POST' else {}
    term_id = str(body.get('term_id') or request.args.get('term_id') or '').strip()
    project = None
    if term_id:
        from application.controllers.api_auth import load_system_settings, find_term_by_id
        term = find_term_by_id(load_system_settings(), term_id)
    else:
        project, _, error = _context(request, body)
        if error is not None:
            return error
        term = _term(project)
    if not term:
        return _error('TERM_REQUIRED', 'Chọn đợt ĐATN hợp lệ để cấu hình lịch mốc.')
    if request.method == 'GET':
        return json({'error_code': 0, 'data': _serialize_config(term)})
    gates = body.get('gates')
    try:
        if not isinstance(gates, list) or [g.get('code') for g in gates] != [c for c, _ in GATES]:
            raise ValueError()
        cleaned = []
        previous = 0
        for gate in gates:
            start, end = _date(gate['start_date']), _date(gate['deadline_date'], True)
            if start > end or end < previous:
                raise ValueError()
            cleaned.append({k: gate[k] for k in ('code', 'start_date', 'deadline_date')})
            previous = end
    except (KeyError, TypeError, ValueError):
        return _error('PARAM_ERROR', 'Nhập đủ G1–G3 theo thứ tự, ngày YYYY-MM-DD và hạn tăng dần.')
    po = _config(term['id'])
    tags = copy.deepcopy(po.tags or {}) if po else {}
    if body.get('config_revision') != int(tags.get('revision') or 0):
        return _error('STALE_VERSION', 'Lịch mốc đã thay đổi; tải lại trước khi lưu.', 409)
    if po and not str(body.get('reason') or '').strip():
        return _error('REASON_REQUIRED', 'Cần lý do khi thay đổi lịch mốc.')
    tags.setdefault('events', []).append(_event(user, 'configure', previous=tags.get('gates'), reason=str(body.get('reason') or '')))
    tags.update(kind='datn_milestone_config', term_id=str(term['id']), gates=cleaned,
                revision=int(tags.get('revision') or 0) + 1)
    if not po:
        po = Post(category_name=CATEGORY, title='Lịch mốc ' + str(term['id']), deleted=False, created_at=int(time.time()))
        db.session.add(po)
    po.tags = tags
    flag_modified(po, 'tags')
    db.session.commit()
    record_activity_log(request=request, action='UPDATE', subject='MilestoneConfig', record_id=str(po.id),
                        summary='Cấu hình lịch mốc G1–G3', content_changed={'term_id': term['id']})
    return json({'error_code': 0, 'data': _serialize(project) if project is not None else _serialize_config(term)})


@app.route('/api/v1/datn/milestones/action', methods=['POST'])
@serialize_defense_changes
async def milestone_action(request):
    pending_file = None
    body = _body(request)
    project, user, error = _context(request, body)
    if error is not None:
        return error
    code, action = body.get('gate'), body.get('action')
    if code not in dict(GATES) or action not in ('submit', 'review', 'extend'):
        return _error('PARAM_ERROR', 'Mốc hoặc thao tác không hợp lệ.')
    state = _serialize(project)
    current = next(g for g in state['gates'] if g['code'] == code)
    po = next((p for p in _posts(project.id) if p.tags.get('gate') == code), None)
    tags = copy.deepcopy(po.tags or {}) if po else {}
    if body.get('revision') != current['revision']:
        return _error('STALE_VERSION', 'Nội dung đã đổi; tải lại mốc trước khi thao tác.', 409)
    if action == 'submit':
        if user['role'] != 'student':
            return _error('FORBIDDEN', 'Chỉ sinh viên nộp tài liệu mốc.', 403)
        if not current['can_submit']:
            return _error('GATE_LOCKED', 'Mốc chưa mở, hết hạn, đã duyệt đạt hoặc chưa đạt mốc trước.', 409)
        note = str(body.get('note') or '').strip()
        document = str(body.get('document_url') or '').strip()
        from application.controllers.api_weekly_report import _is_valid_evidence_url
        try:
            document_file, pending_file = _prepare_file(request, project)
        except ValueError as error:
            return _error('PARAM_ERROR', str(error))
        if document_file is None and body.get('keep_file') is True:
            document_file = (current.get('submission') or {}).get('document_file')
        # Reuse the weekly evidence validator: no requests to untrusted URLs.
        if (document and not _is_valid_evidence_url(document)) or not (document or document_file) or len(note) > 10000:
            return _error('PARAM_ERROR', 'Cần chọn tệp hoặc nhập link HTTP/HTTPS hợp lệ; ghi chú nếu có tối đa 10.000 ký tự.')
        if tags.get('submission'):
            tags.setdefault('revisions', []).append({k: copy.deepcopy(tags.get(k)) for k in
                                                    ('revision', 'submission', 'review', 'status')})
        tags.update(revision=current['revision'] + 1, status='pending', review=None,
                    submission=_event(user, 'submit', document_url=document, document_file=document_file, note=note))
    elif action == 'review':
        if user['role'] not in ('admin', 'lecturer'):
            return _error('FORBIDDEN', 'Chỉ GVHD hoặc Admin được duyệt mốc.', 403)
        status, note = body.get('status'), str(body.get('note') or '').strip()
        if current['status'] != 'pending' or status not in ('approved', 'needs_revision'):
            return _error('GATE_LOCKED', 'Chỉ duyệt phiên bản đang chờ.', 409)
        if not note or len(note) > 10000:
            return _error('REASON_REQUIRED', 'Cần nhận xét duyệt hoặc yêu cầu bổ sung.')
        tags.update(status=status, review=_event(user, 'review', status=status, note=note))
    else:
        if user['role'] not in ('admin', 'lecturer'):
            return _error('FORBIDDEN', 'Chỉ GVHD hoặc Admin được gia hạn.', 403)
        reason = str(body.get('note') or '').strip()
        try:
            deadline = _date(body.get('extended_until'), True)
            if not reason or deadline <= max(current['deadline_ts'], int(time.time())):
                raise ValueError()
        except (TypeError, ValueError):
            return _error('PARAM_ERROR', 'Cần lý do và ngày gia hạn sau hạn hiện tại, sau hôm nay.')
        if not state['configured'] or current['status'] == 'approved':
            return _error('GATE_LOCKED', 'Cần cấu hình lịch; mốc đã đạt không cần gia hạn.', 409)
        tags['extended_until'] = deadline
    tags.setdefault('events', []).append(_event(user, action, revision=tags.get('revision') or 0,
                                               note=str(body.get('note') or ''), extended_until=tags.get('extended_until')))
    tags.update(kind='datn_milestone', project_id=str(project.id), gate=code)
    if not po:
        po = Post(category_name=CATEGORY, title=code + ' ' + str(project.code), deleted=False, created_at=int(time.time()))
        db.session.add(po)
    po.tags = tags
    po.updated_at = int(time.time())
    flag_modified(po, 'tags')
    try:
        if pending_file:
            target, content = pending_file
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(content)
        db.session.commit()
    except Exception as error:
        db.session.rollback()
        if pending_file:
            try:
                pending_file[0].unlink(missing_ok=True)
            except OSError:
                app.logger.warning('Could not remove failed milestone upload')
        if isinstance(error, OSError):
            return _error('FILE_UNAVAILABLE', 'Không lưu được tệp. Vui lòng thử lại.', 503)
        raise
    record_activity_log(request=request, action='SUBMIT' if action == 'submit' else 'UPDATE',
                        subject='Milestone', record_id=str(po.id), project_id=str(project.id),
                        summary=code + ': ' + action, content_changed={'gate': code, 'revision': tags.get('revision') or 0})
    return json({'error_code': 0, 'data': _serialize(project)})
