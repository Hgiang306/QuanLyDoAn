"""Student/supervisor conversations and groups using the existing Post storage."""

import time
import uuid
import re
import asyncio
import inspect
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from functools import wraps

from gatco.response import json, text as text_response
from sqlalchemy import Integer, String, cast, text, or_
from sqlalchemy.exc import SQLAlchemyError
from redis.exceptions import RedisError

from application.database import db
from application.models import Employee, Post, Project, ProjectEmployee
from application.server import app
from application.controllers.helpers.access_control import require_login, session_user
from application.controllers.api_registration import (
    _get_lecturer_approved_students, _is_lecturer_emp, _is_student_emp,
)


THREAD_CATEGORY = 'DATN_CHAT_THREAD'
MESSAGE_CATEGORY = 'DATN_CHAT_MESSAGE'
PAGE_SIZE = 50
MAX_TEXT = 4096
MAX_GROUP_MEMBERS = 50
MAX_ATTACHMENTS = 5


class ChatError(ValueError):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def _uuid(value):
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        raise ChatError('Mã định danh không hợp lệ.')


def _number(value):
    try:
        number = int(value)
    except (TypeError, ValueError):
        raise ChatError('Vị trí tin nhắn không hợp lệ.')
    if isinstance(value, bool) or str(number) != str(value) or not 0 <= number <= 2147483647:
        raise ChatError('Vị trí tin nhắn không hợp lệ.')
    return number


def _body(request):
    try:
        body = request.json
    except ValueError:
        raise ChatError('Dữ liệu gửi lên không hợp lệ.')
    if not isinstance(body, dict):
        raise ChatError('Dữ liệu gửi lên phải là một đối tượng JSON.')
    return body


def _contacts(user, employee, student_ids=None):
    """Use the same approved-registration and direct-assignment rules as DATN."""
    tenant = employee.tenant_id
    projects = db.session.query(Project).filter(
        Project.deleted == False, Project.tenant_id == tenant,
    ).all()
    projects_by_id = {str(p.id): p for p in projects}
    contacts = {}
    if user['role'] == 'lecturer':
        students_query = db.session.query(Employee).filter(Employee.deleted == False, Employee.tenant_id == tenant)
        if student_ids is not None:
            students_query = students_query.filter(Employee.id.in_(student_ids))
        students = [e for e in students_query.all() if _is_student_emp(e)]
        managed = _get_lecturer_approved_students(str(employee.id), students, projects_by_id)
        for sid, item in managed.items():
            # Ignore stale links to a project that was deleted or moved to another tenant.
            if item.get('project_id') and item['project_id'] not in projects_by_id:
                continue
            contacts[sid] = (item['student'], item.get('project_name') or '')
    else:
        tags = employee.tags if isinstance(employee.tags, dict) else {}
        reg = tags.get('registration') if isinstance(tags.get('registration'), dict) else {}
        candidates = {}
        if reg.get('status') == 'approved' and reg.get('lecturer_id'):
            pid = str(reg.get('project_id') or '')
            if not pid or pid in projects_by_id:
                candidates[str(reg['lecturer_id'])] = reg.get('project_name') or ''
        project_ids = {pe.project_id for pe in db.session.query(ProjectEmployee).filter(
            ProjectEmployee.employee_id == employee.id,
        ).all() if (pe.role_code or '').lower() == 'student' or 'sinh viên' in (pe.role_name or '').lower()}
        my_projects = {p.id: p for p in projects if p.id in project_ids and p.status != 4}
        for project in my_projects.values():
            if project.author_id:
                candidates[str(project.author_id)] = project.name
        if my_projects:
            assigned = db.session.query(ProjectEmployee).filter(ProjectEmployee.project_id.in_(list(my_projects))).all()
            for pe in assigned:
                if (pe.role_code or '').lower() == 'lecturer' or 'hướng dẫn' in (pe.role_name or '').lower():
                    candidates[str(pe.employee_id)] = my_projects[pe.project_id].name
        if candidates:
            for lecturer in db.session.query(Employee).filter(
                Employee.id.in_(list(candidates)), Employee.deleted == False, Employee.tenant_id == tenant,
            ).all():
                if _is_lecturer_emp(lecturer):
                    contacts[str(lecturer.id)] = (lecturer, candidates[str(lecturer.id)])
    return contacts


def _thread_id(tenant, first_id, second_id):
    pair = sorted((str(first_id), str(second_id)))
    return uuid.uuid5(uuid.NAMESPACE_URL, 'datn-chat:%s:%s:%s' % (tenant, pair[0], pair[1]))


def _thread_query(tenant, thread_id):
    return db.session.query(Post).filter(
        Post.id == thread_id, Post.tenant_id == tenant,
        Post.category_name == THREAD_CATEGORY, Post.deleted == False,
    )


def _group_supervisors(user, employee, contacts):
    if user['role'] == 'lecturer':
        return {str(employee.id): (employee, contacts)}
    supervisors = {}
    for sid, (lecturer, _) in contacts.items():
        students = _contacts({'role': 'lecturer'}, lecturer)
        if str(employee.id) in students:
            supervisors[sid] = (lecturer, students)
    return supervisors


def _group_members(thread, employee, cache, only_current=False):
    tags = thread.tags or {}
    uid = str(employee.id)
    if tags.get('kind') != 'group' or uid not in tags.get('member_ids', []):
        return {}
    sid = tags.get('supervisor_id')
    student_ids = [uid] if only_current else tags['member_ids']
    cache_key = (sid, tuple(sorted(student_ids)))
    if cache_key not in cache:
        lecturer = db.session.query(Employee).filter(
            Employee.id == _uuid(sid), Employee.tenant_id == employee.tenant_id,
            Employee.deleted == False,
        ).first()
        cache[cache_key] = ((lecturer, _contacts({'role': 'lecturer'}, lecturer, student_ids=student_ids))
                      if lecturer and _is_lecturer_emp(lecturer) else (None, {}))
    lecturer, students = cache[cache_key]
    if not lecturer or (uid != sid and uid not in students):
        return {}
    allowed = dict(students)
    allowed[sid] = (lecturer, '')
    return {mid: allowed[mid][0] for mid in tags['member_ids'] if mid in allowed}


def _group_data(thread, employee, members):
    tags = thread.tags
    uid = str(employee.id)
    unread = tags.get('last_sequence', 0) - tags.get('sent_counts', {}).get(uid, 0) - tags.get('read_counts', {}).get(uid, 0)
    return {
        'id': 'group:' + str(thread.id), 'name': thread.title, 'is_group': True, 'is_ai': False,
        'employee_no': '', 'project_name': '%s thành viên' % len(members),
        'members': [{'id': mid, 'name': member.name or ''} for mid, member in members.items()],
        'can_manage_members': uid in (tags.get('supervisor_id'), str(thread.author_employee_id)),
        'last_message': thread.content or '', 'last_message_at': tags.get('last_message_at', 0),
        'unread_count': max(0, unread),
    }


def _messages(tenant, thread_id):
    return db.session.query(Post).filter(
        Post.tenant_id == tenant, Post.category_name == MESSAGE_CATEGORY,
        Post.code == thread_id.hex, Post.deleted == False,
    )


def _personal_data(thread, employee):
    tags = thread.tags if thread else {}
    state = tags.get('user_states', {}).get(str(employee.id), {})
    sequence = tags.get('last_sequence', 0)
    cleared = sequence <= state.get('deleted_through', 0)
    last_content = '' if cleared or thread is None else thread.content or ''
    last_at = 0 if cleared else tags.get('last_message_at', 0)
    if thread and tags.get('message_revision'):
        latest = _messages(employee.tenant_id, thread.id).filter(
            cast(Post.tags['sequence'].astext, Integer) > state.get('deleted_through', 0),
            ~Post.tags.contains({'hidden_by': [str(employee.id)]}),
        ).order_by(cast(Post.tags['sequence'].astext, Integer).desc()).first()
        last_content, last_at = (latest.content or '', latest.created_at) if latest else ('', 0)
        if latest and not last_content and latest.tags.get('attachments'):
            last_content = 'Đã gửi ảnh' if all(a['kind'] == 'image' for a in latest.tags['attachments']) else 'Đã gửi tệp'
    return {
        'archived': bool(state.get('archived') and sequence <= state.get('archived_through', 0)),
        'deleted_through': state.get('deleted_through', 0), 'last_sequence': sequence,
        'created_at': thread.created_at if thread else None,
        'last_message': last_content, 'last_message_at': last_at,
    }


def _visible_messages(employee, thread_id, thread):
    return _messages(employee.tenant_id, thread_id).filter(
        cast(Post.tags['sequence'].astext, Integer) > _personal_data(thread, employee)['deleted_through'],
        ~Post.tags.contains({'hidden_by': [str(employee.id)]}),
    )


def _received_through(employee, thread, through):
    query = _messages(employee.tenant_id, thread.id).filter(cast(Post.tags['sequence'].astext, Integer) <= through)
    own = query.filter(Post.author_employee_id == employee.id).order_by(
        cast(Post.tags['sequence'].astext, Integer).desc(),
    ).first()
    return through - (own.tags['sender_count'] if own else 0)


def _message_data(post, peer_id=None, employee=None):
    result = {
        'id': str(post.id), 'sequence': post.tags['sequence'],
        'sender_id': str(post.author_employee_id) if post.author_employee_id else 'ai', 'sender_name': post.author_name,
        'content': post.content, 'created_at': post.created_at,
    }
    result['attachments'] = [dict(item, url='/api/v1/datn/chat/contacts/%s/attachments/%s' % (peer_id, item['id']))
                             for item in post.tags.get('attachments', [])] if peer_id else []
    result.update(recalled=bool(post.tags.get('recalled')), pinned=bool(post.tags.get('pinned')),
                  starred=bool(employee and str(employee.id) in post.tags.get('starred_by', [])))
    if result['recalled']:
        result.update(content='Tin nhắn đã được thu hồi', attachments=[])
    reply_id = post.tags.get('reply_to_id')
    if reply_id and employee and not result['recalled']:
        thread_id = uuid.UUID(post.code)
        thread = _thread_query(employee.tenant_id, thread_id).first()
        source = _visible_messages(employee, thread_id, thread).filter(Post.id == _uuid(reply_id)).first()
        if not source or source.tags.get('recalled'):
            result['reply_to'] = {'id': reply_id, 'sender_name': '', 'content': 'Tin nhắn không còn khả dụng', 'unavailable': True}
        else:
            excerpt = source.content or ' · '.join(item['name'] for item in source.tags.get('attachments', []))
            result['reply_to'] = {'id': reply_id, 'sender_name': source.author_name, 'content': excerpt[:500]}
    if post.author_employee_id is None and not result['recalled']:
        result.update(route=post.tags.get('route'), suggestions=post.tags.get('suggestions', []),
                      provider=post.tags.get('provider', 'knowledge'))
    return result


def _chat_context(request, peer_id=None, file_access=False):
    error = require_login(request)
    if error is not None:
        return error
    user = session_user(request)
    if user.get('role') not in ('student', 'lecturer'):
        raise ChatError('Chat chỉ dành cho sinh viên và giảng viên hướng dẫn.', 403)
    employee = db.session.query(Employee).filter(
        Employee.id == _uuid(user.get('employee_id') or user['id']), Employee.deleted == False,
    ).populate_existing().first()
    tenant = str(user.get('current_tenant_id') or user.get('tenant_id') or '')
    if employee is None or employee.tenant_id != tenant:
        raise ChatError('Không tìm thấy tài khoản trong đơn vị hiện tại.', 403)
    contacts = {} if file_access else _contacts(user, employee)
    thread_id = None
    if peer_id is not None:
        request['chat_peer_id'] = peer_id
        if peer_id.startswith('group:'):
            thread_id = _uuid(peer_id[6:])
            thread = _thread_query(tenant, thread_id).populate_existing().first()
            if thread is None or not _group_members(thread, employee, {}, only_current=file_access):
                raise ChatError('Bạn không có quyền truy cập nhóm này.', 403)
        else:
            peer_id = 'ai' if peer_id == 'ai' else str(_uuid(peer_id))
            if file_access and peer_id != 'ai':
                contacts = _contacts(user, employee, student_ids=[peer_id] if user['role'] == 'lecturer' else None)
            if peer_id != 'ai' and peer_id not in contacts:
                raise ChatError('Bạn chỉ được chat với sinh viên hoặc GVHD được phân công.', 403)
            thread_id = _thread_id(tenant, employee.id, peer_id)
    return employee, contacts, thread_id


def chat_endpoint(fn=None, *, file_access=False):
    if fn is None:
        return lambda handler: chat_endpoint(handler, file_access=file_access)
    @wraps(fn)
    async def wrapped(request, **kwargs):
        try:
            context = _chat_context(request, kwargs.get('peer_id'), file_access)
            if not isinstance(context, tuple):
                return context
            employee, contacts, thread_id = context
            response = fn(request, employee, contacts, thread_id, **{k: v for k, v in kwargs.items() if k != 'peer_id'})
            if inspect.isawaitable(response):
                response = await response
            response.headers['Cache-Control'] = 'no-store'
            return response
        except ChatError as error:
            return json({'error_code': 'CHAT_INVALID_REQUEST', 'error_message': str(error)}, status=error.status)
        except SQLAlchemyError:
            app.logger.exception('Chat database request failed')
            return json({'error_code': 'CHAT_UNAVAILABLE', 'error_message': 'Không thể kết nối chat. Vui lòng thử lại.'}, status=503)
        finally:
            # Release advisory locks and the read transaction on every response.
            db.session.rollback()
    return wrapped


@app.route('/api/v1/datn/chat/contacts', methods=['GET'])
@chat_endpoint
def chat_contacts(request, employee, contacts, thread_id):
    ids = {_thread_id(employee.tenant_id, employee.id, sid): sid for sid in contacts}
    ids[_thread_id(employee.tenant_id, employee.id, 'ai')] = 'ai'
    threads = {}
    if ids:
        threads = {str(p.id): p for p in db.session.query(Post).filter(
            Post.id.in_(list(ids)), Post.tenant_id == employee.tenant_id,
            Post.category_name == THREAD_CATEGORY, Post.deleted == False,
        ).all()}
    objects = []
    uid = str(employee.id)
    for tid, sid in ids.items():
        contact, project_name = contacts[sid] if sid != 'ai' else (
            None, 'AI Groq • Hỗ trợ học tập và ĐATN' if app.config.get('GROQ_API_KEY') else 'Hướng dẫn theo tài liệu ĐATN',
        )
        thread = threads.get(str(tid))
        tags = thread.tags if thread else {}
        sent = tags.get('sent_counts', {})
        unread = max(0, sent.get(sid, 0) + (sent.get('ai', 0) if sid != 'ai' else 0) - tags.get('read_counts', {}).get(uid, 0))
        objects.append({
            'id': sid, 'name': (contact.name or '') if contact else 'Trợ lý AI ĐATN',
            'employee_no': (contact.employee_no or '') if contact else '', 'is_ai': sid == 'ai',
            'project_name': project_name, 'last_message': thread.content if thread else '',
            'last_message_at': tags.get('last_message_at', 0), 'unread_count': unread,
        })
        objects[-1].update(_personal_data(thread, employee))
    groups = db.session.query(Post).filter(
        Post.tenant_id == employee.tenant_id, Post.category_name == THREAD_CATEGORY, Post.deleted == False,
        Post.tags.contains({'kind': 'group', 'member_ids': [uid]}),
    ).all()
    cache = {}
    for group in groups:
        members = _group_members(group, employee, cache)
        if members:
            objects.append(dict(_group_data(group, employee, members), **_personal_data(group, employee)))
    objects.sort(key=lambda item: (not item['is_ai'], -item['last_message_at'], item['name'].casefold(), item['id']))
    return json({'objects': objects, 'user_id': uid, 'unread_count': sum(c['unread_count'] for c in objects)})


@app.route('/api/v1/datn/chat/contacts/<peer_id>/info', methods=['GET'])
@chat_endpoint
def chat_info(request, employee, contacts, thread_id):
    thread = _thread_query(employee.tenant_id, thread_id).first()
    personal = _personal_data(thread, employee)
    if thread and thread.tags.get('kind') == 'group':
        contact = _group_data(thread, employee, _group_members(thread, employee, {}))
    else:
        peer = next((item for sid, item in contacts.items()
                     if _thread_id(employee.tenant_id, employee.id, sid) == thread_id), (None, ''))
        contact = {'name': peer[0].name if peer[0] else 'Trợ lý AI ĐATN', 'project_name': peer[1],
                   'employee_no': peer[0].employee_no if peer[0] else '', 'is_ai': peer[0] is None}
    return json({'object': dict(contact, **personal),
                 'message_count': _visible_messages(employee, thread_id, thread).count()})


@app.route('/api/v1/datn/chat/contacts/<peer_id>/state', methods=['POST'])
@chat_endpoint
def chat_state(request, employee, contacts, thread_id):
    body = _body(request)
    action = body.get('action')
    if action not in ('archive', 'restore', 'delete'):
        raise ChatError('Thao tác hội thoại không hợp lệ.')
    thread = _lock_thread(employee.tenant_id, thread_id)
    if thread is None:
        raise ChatError('Hội thoại chưa có tin nhắn.', 400)
    tags = dict(thread.tags)
    uid = str(employee.id)
    states = dict(tags.get('user_states') or {})
    state = dict(states.get(uid) or {})
    if action == 'delete':
        through = _number(body.get('through'))
        if through > tags.get('last_sequence', 0):
            raise ChatError('Vị trí xóa vượt quá lịch sử hội thoại.')
        state['deleted_through'] = max(state.get('deleted_through', 0), through)
        state['archived'] = False
        counts = dict(tags.get('read_counts') or {})
        counts[uid] = max(counts.get(uid, 0), _received_through(employee, thread, through))
        tags['read_counts'] = counts
    else:
        state['archived'] = action == 'archive'
        state['archived_through'] = tags.get('last_sequence', 0)
    states[uid] = state
    thread.tags = dict(tags, user_states=states)
    db.session.commit()
    return json({'object': _personal_data(thread, employee)})


@app.route('/api/v1/datn/chat/contacts/<peer_id>/export', methods=['GET'])
@chat_endpoint
def chat_export(request, employee, contacts, thread_id):
    thread = _thread_query(employee.tenant_id, thread_id).first()
    now = datetime.now(timezone(timedelta(hours=7)))
    lines = ['LỊCH SỬ TRAO ĐỔI ĐATN', 'Xuất lúc %s (giờ Việt Nam)' % now.strftime('%H:%M %d/%m/%Y'), '']
    rows = _visible_messages(employee, thread_id, thread).order_by(cast(Post.tags['sequence'].astext, Integer).asc())
    for row in rows.yield_per(200):
        stamp = datetime.fromtimestamp(row.created_at, now.tzinfo).strftime('%H:%M:%S %d/%m/%Y')
        lines.extend(['[%s] %s' % (stamp, row.author_name or ''), _message_data(row)['content'] or '', ''])
        for attachment in _message_data(row, request['chat_peer_id'])['attachments']:
            lines.append('Tệp: %s · %s' % (attachment['name'], attachment['url']))
    return text_response('\ufeff' + '\n'.join(lines), headers={
        'Content-Disposition': 'attachment; filename="datn-chat-%s.txt"' % thread_id.hex,
    })


@app.route('/api/v1/datn/chat/groups/candidates', methods=['GET'])
@chat_endpoint
def chat_group_candidates(request, employee, contacts, thread_id):
    supervisors = _group_supervisors(session_user(request), employee, contacts)
    candidates = {}
    for sid, (_, students) in supervisors.items():
        for mid, (student, _) in students.items():
            if mid == str(employee.id):
                continue
            item = candidates.setdefault(mid, {'id': mid, 'name': student.name or '',
                                               'employee_no': student.employee_no or '', 'supervisor_ids': []})
            item['supervisor_ids'].append(sid)
    return json({
        'supervisors': [{'id': sid, 'name': lecturer.name or ''} for sid, (lecturer, _) in supervisors.items()],
        'objects': sorted(candidates.values(), key=lambda item: (item['name'].casefold(), item['id'])),
        'max_members': MAX_GROUP_MEMBERS,
    })


@app.route('/api/v1/datn/chat/groups', methods=['POST'])
@chat_endpoint
def chat_group_create(request, employee, contacts, thread_id):
    body = _body(request)
    name = body.get('name')
    if not isinstance(name, str) or not name.strip() or len(name) > 100 or '\x00' in name:
        raise ChatError('Tên nhóm phải có từ 1 đến 100 ký tự và không chứa ký tự NUL.')
    selected = body.get('member_ids')
    if not isinstance(selected, list) or not 1 <= len(selected) <= MAX_GROUP_MEMBERS - 1:
        raise ChatError('Vui lòng chọn thành viên cho nhóm, tối đa 50 người kể cả bạn và GVHD.')
    selected = {str(_uuid(mid)) for mid in selected}
    sid = str(_uuid(body.get('supervisor_id')))
    supervisors = _group_supervisors(session_user(request), employee, contacts)
    if sid not in supervisors:
        raise ChatError('Bạn chỉ được tạo nhóm trong quan hệ hướng dẫn hiện tại.', 403)
    lecturer, students = supervisors[sid]
    if not selected <= set(students):
        raise ChatError('Thành viên phải là sinh viên đang được GVHD của nhóm hướng dẫn.', 403)
    uid = str(employee.id)
    mids = selected | {uid, sid}
    if not 3 <= len(mids) <= MAX_GROUP_MEMBERS:
        raise ChatError('Nhóm cần từ 3 đến 50 thành viên kể cả bạn và GVHD.')
    client_id = _uuid(body.get('client_id'))
    tid = uuid.uuid5(_thread_id(employee.tenant_id, uid, 'groups'), str(client_id))
    thread = _lock_thread(employee.tenant_id, tid)
    if thread:
        if thread.title != name.strip() or set(thread.tags['member_ids']) != mids or thread.tags['supervisor_id'] != sid:
            raise ChatError('Mã tạo nhóm đã được dùng cho dữ liệu khác.', 409)
    else:
        thread = Post(id=tid, title=name.strip(), category_name=THREAD_CATEGORY, tenant_id=employee.tenant_id,
                      author_employee_id=employee.id, content='',
                      tags={'kind': 'group', 'supervisor_id': sid, 'member_ids': sorted(mids),
                            'last_sequence': 0, 'last_message_at': int(time.time())})
        db.session.add(thread)
        db.session.commit()
    members = {mid: students[mid][0] for mid in mids if mid in students}
    members[sid] = lecturer
    return json({'object': _group_data(thread, employee, members)}, status=201)


@app.route('/api/v1/datn/chat/contacts/<peer_id>/messages', methods=['GET'])
@chat_endpoint
def chat_history(request, employee, contacts, thread_id):
    after = _number(request.args.get('after')) if 'after' in request.args else None
    before = _number(request.args.get('before')) if 'before' in request.args else None
    if after is not None and before is not None:
        raise ChatError('Chỉ dùng một vị trí trước hoặc sau.')
    sequence = cast(Post.tags['sequence'].astext, Integer)
    thread = _thread_query(employee.tenant_id, thread_id).first()
    query = _visible_messages(employee, thread_id, thread)
    if after is not None:
        query = query.filter(sequence > after).order_by(sequence.asc())
    else:
        if before is not None:
            query = query.filter(sequence < before)
        query = query.order_by(sequence.desc())
    rows = query.limit(PAGE_SIZE + 1).all()
    has_more = len(rows) > PAGE_SIZE
    rows = rows[:PAGE_SIZE]
    if after is None:
        rows.reverse()
    return json({'objects': [_message_data(p, request['chat_peer_id'], employee) for p in rows], 'has_more': has_more,
                 'message_revision': thread.tags.get('message_revision', 0) if thread else 0,
                 'deleted_through': _personal_data(thread, employee)['deleted_through']})


@app.route('/api/v1/datn/chat/contacts/<peer_id>/messages/actions', methods=['POST'])
@chat_endpoint
def chat_message_actions(request, employee, contacts, thread_id):
    body = _body(request)
    action, ids = body.get('action'), body.get('message_ids')
    if action not in ('pin', 'unpin', 'star', 'unstar', 'hide', 'recall'):
        raise ChatError('Thao tác tin nhắn không hợp lệ.')
    if not isinstance(ids, list) or not 1 <= len(ids) <= 50:
        raise ChatError('Chọn từ 1 đến 50 tin nhắn.')
    ids = list({_uuid(value) for value in ids})
    thread = _lock_thread(employee.tenant_id, thread_id)
    if not thread:
        raise ChatError('Không tìm thấy hội thoại.', 404)
    rows = _visible_messages(employee, thread_id, thread).filter(Post.id.in_(ids)).populate_existing().all()
    if len(rows) != len(ids):
        raise ChatError('Tin nhắn không còn trong lịch sử bạn được phép xem.', 404)
    if action == 'recall' and any(row.author_employee_id != employee.id for row in rows):
        raise ChatError('Chỉ thu hồi được tin nhắn do chính bạn gửi.', 403)
    if action in ('pin', 'star') and any(row.tags.get('recalled') for row in rows):
        raise ChatError('Không ghim hoặc đánh dấu tin đã thu hồi.')
    uid = str(employee.id)
    for row in rows:
        tags = dict(row.tags)
        if action in ('pin', 'unpin'):
            tags['pinned'] = action == 'pin'
        elif action in ('star', 'unstar', 'hide'):
            key = 'hidden_by' if action == 'hide' else 'starred_by'
            values = set(tags.get(key, []))
            if action == 'unstar':
                values.discard(uid)
            else:
                values.add(uid)
            tags[key] = sorted(values)
        elif action == 'recall':
            tags.update(recalled=True, recalled_at=tags.get('recalled_at') or int(time.time()),
                        pinned=False, attachments=[], starred_by=[], suggestions=[], route=None)
            row.content = 'Tin nhắn đã được thu hồi'
            if tags['sequence'] == thread.tags.get('last_sequence'):
                thread.content = row.content
        row.tags = tags
    thread.tags = dict(thread.tags, message_revision=thread.tags.get('message_revision', 0) + 1)
    db.session.commit()
    return json({'ok': True})


@app.route('/api/v1/datn/chat/contacts/<peer_id>/marked', methods=['GET'])
@chat_endpoint
def chat_marked_messages(request, employee, contacts, thread_id):
    kind = request.args.get('kind')
    if kind not in ('pinned', 'starred'):
        raise ChatError('Loại danh sách không hợp lệ.')
    thread = _thread_query(employee.tenant_id, thread_id).first()
    query = _visible_messages(employee, thread_id, thread).filter(
        ~Post.tags.contains({'recalled': True}),
        Post.tags.contains({'pinned': True} if kind == 'pinned' else {'starred_by': [str(employee.id)]}))
    return _chat_filtered_page(request, query, employee)


@app.route('/api/v1/datn/chat/contacts/<peer_id>/members/candidates', methods=['GET'])
@chat_endpoint
def chat_member_candidates(request, employee, contacts, thread_id):
    thread = _thread_query(employee.tenant_id, thread_id).first()
    members, students = _member_management(thread, employee)
    return json({'objects': [{'id': mid, 'name': student.name or '', 'employee_no': student.employee_no or ''}
                             for mid, (student, _) in students.items() if mid not in members],
                 'max_members': MAX_GROUP_MEMBERS, 'current_count': len(members)})


def _member_management(thread, employee):
    if not thread or thread.tags.get('kind') != 'group':
        raise ChatError('Chức năng này chỉ dành cho nhóm.')
    if str(employee.id) not in (thread.tags['supervisor_id'], str(thread.author_employee_id)):
        raise ChatError('Chỉ người tạo nhóm hoặc GVHD của nhóm được thêm thành viên.', 403)
    supervisor = db.session.query(Employee).filter(Employee.id == _uuid(thread.tags['supervisor_id']),
                                                   Employee.tenant_id == employee.tenant_id, Employee.deleted == False).first()
    if not supervisor or not _is_lecturer_emp(supervisor):
        raise ChatError('Quan hệ hướng dẫn của nhóm không còn hợp lệ.', 403)
    return set(thread.tags['member_ids']), _contacts({'role': 'lecturer'}, supervisor)


@app.route('/api/v1/datn/chat/contacts/<peer_id>/members', methods=['POST'])
@chat_endpoint
def chat_add_members(request, employee, contacts, thread_id):
    selected = _body(request).get('member_ids')
    if not isinstance(selected, list) or not 1 <= len(selected) <= MAX_GROUP_MEMBERS:
        raise ChatError('Chọn ít nhất một thành viên, nhóm tối đa 50 người.')
    selected = {str(_uuid(mid)) for mid in selected}
    thread = _lock_thread(employee.tenant_id, thread_id)
    members, students = _member_management(thread, employee)
    if not selected <= set(students):
        raise ChatError('Chỉ thêm sinh viên đang được GVHD của nhóm hướng dẫn.', 403)
    added = selected - members
    if len(members | selected) > MAX_GROUP_MEMBERS:
        raise ChatError('Nhóm có tối đa 50 thành viên.')
    tags = dict(thread.tags)
    counts = dict(tags.get('read_counts') or {})
    for mid in added:
        counts[mid] = tags.get('last_sequence', 0)
    if added:
        events = list(tags.get('membership_events') or [])
        events.append({'added_ids': sorted(added), 'by_id': str(employee.id), 'at': int(time.time())})
        thread.tags = dict(tags, member_ids=sorted(members | selected), read_counts=counts, membership_events=events)
        db.session.commit()
    return json({'object': _group_data(thread, employee, _group_members(thread, employee, {})), 'added_count': len(added)})


@app.route('/api/v1/datn/chat/contacts/<peer_id>/search', methods=['GET'])
@chat_endpoint
def chat_search(request, employee, contacts, thread_id):
    query = str(request.args.get('q') or '').strip()
    if not 1 <= len(query) <= 200:
        raise ChatError('Từ khóa tìm kiếm có từ 1 đến 200 ký tự.')
    thread = _thread_query(employee.tenant_id, thread_id).first()
    pattern = '%' + query.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_') + '%'
    rows = _visible_messages(employee, thread_id, thread).filter(or_(
        Post.content.ilike(pattern, escape='\\'), cast(Post.tags['attachments'], String).ilike(pattern, escape='\\')))
    rows = rows.filter(~Post.tags.contains({'recalled': True}))
    return _chat_filtered_page(request, rows)


def _chat_filtered_page(request, query, employee=None):
    sequence = cast(Post.tags['sequence'].astext, Integer)
    if 'before' in request.args:
        query = query.filter(sequence < _number(request.args.get('before')))
    rows = query.order_by(sequence.desc()).limit(21).all()
    return json({'objects': [_message_data(p, request['chat_peer_id'], employee) for p in rows[:20]],
                 'has_more': len(rows) > 20, 'next_before': rows[19].tags['sequence'] if len(rows) > 20 else None})


@app.route('/api/v1/datn/chat/contacts/<peer_id>/media', methods=['GET'])
@chat_endpoint
def chat_media(request, employee, contacts, thread_id):
    thread = _thread_query(employee.tenant_id, thread_id).first()
    return _chat_filtered_page(request, _visible_messages(employee, thread_id, thread).filter(
        Post.tags['attachments'].astext.isnot(None), Post.tags['attachments'].astext != '[]'))


def _lock_thread(tenant, thread_id):
    # Serialize creation, sequence allocation and read acknowledgements across workers.
    db.session.execute(text('SELECT pg_advisory_xact_lock(:key)'), {'key': thread_id.int % (2 ** 63)})
    # Group authorization loaded this row before the lock; discard that stale snapshot.
    return _thread_query(tenant, thread_id).populate_existing().first()


@asynccontextmanager
async def _ai_turn(thread_id):
    from application.database import redisdb

    lock = redisdb.lock('datn:chat:ai-turn:' + thread_id.hex, timeout=60, thread_local=False)
    acquired = False
    deadline = time.monotonic() + 40
    try:
        while not acquired:
            acquired = lock.acquire(blocking=False)
            if not acquired:
                if time.monotonic() >= deadline:
                    raise ChatError('Trợ lý đang xử lý câu hỏi trước. Vui lòng gửi lại sau.', 429)
                await asyncio.sleep(0.05)
        yield lock
    except RedisError:
        raise ChatError('Chưa điều phối được trợ lý. Vui lòng thử lại.', 503) from None
    finally:
        if acquired:
            try:
                lock.release()
            except RedisError:
                app.logger.warning('Could not release AI turn lease; it will expire automatically')


@app.route('/api/v1/datn/chat/contacts/<peer_id>/messages', methods=['POST'])
@chat_endpoint
async def chat_send(request, employee, contacts, thread_id):
    from .chat_assistant import reply_question, AssistantUnavailable

    content = _body(request).get('content')
    is_ai = request['chat_peer_id'] == 'ai' or (isinstance(content, str) and re.match(r'^/ai(?:\s+|$)', content.strip(), re.IGNORECASE))
    if not is_ai:
        return _send_chat(request, employee, contacts, thread_id)
    # Release the initial authorization read before waiting for another AI turn.
    db.session.rollback()
    async with _ai_turn(thread_id) as lease:
        request.pop('_password_change_required', None)
        context = _chat_context(request, request['chat_peer_id'])
        if not isinstance(context, tuple):
            return context
        prepared = _send_chat(request, *context, prepare_ai=True)
        if not isinstance(prepared, tuple):
            return prepared  # An already committed client_id; do not call Groq again.
        db.session.rollback()
        try:
            answer = await reply_question(prepared)
        except AssistantUnavailable as error:
            raise ChatError(str(error), error.status)
        except RuntimeError:
            raise ChatError('Chưa đọc được cấu hình ĐATN. Vui lòng thử lại sau.', 503)
        # Membership, password state and reply targets may change during the wait.
        request.pop('_password_change_required', None)
        context = _chat_context(request, request['chat_peer_id'])
        if not isinstance(context, tuple):
            return context
        if not lease.owned():
            raise ChatError('Lượt xử lý AI đã hết hạn. Vui lòng gửi lại.', 503)
        return _send_chat(request, *context, answer=answer)


def _send_chat(request, employee, contacts, thread_id, answer=None, prepare_ai=False):
    body = _body(request)
    content = body.get('content')
    attachment_ids = body.get('attachment_ids', [])
    if not isinstance(attachment_ids, list) or len(attachment_ids) > MAX_ATTACHMENTS:
        raise ChatError('Mỗi tin nhắn được gửi tối đa 5 tệp.')
    attachment_ids = [str(_uuid(value)) for value in attachment_ids]
    if len(set(attachment_ids)) != len(attachment_ids):
        raise ChatError('Danh sách tệp bị lặp.')
    if not isinstance(content, str) or (not content.strip() and not attachment_ids) or len(content) > MAX_TEXT or '\x00' in content:
        raise ChatError('Nhập nội dung hoặc chọn tệp; nội dung tối đa 4.096 ký tự, không chứa NUL.')
    is_ai = thread_id == _thread_id(employee.tenant_id, employee.id, 'ai')
    command = re.match(r'^/ai(?:\s+|$)', content.strip(), re.IGNORECASE)
    inline_ai = not is_ai and command is not None
    question = content.strip()[command.end():].strip() if command else content.strip()
    if (is_ai or inline_ai) and not question:
        raise ChatError('Nhập câu hỏi sau /ai để hỏi trợ lý.')
    if (is_ai or inline_ai) and attachment_ids:
        raise ChatError('Trợ lý hiện chỉ nhận văn bản. Gửi tệp thành tin nhắn riêng trước khi hỏi AI.')
    client_id = _uuid(body.get('client_id'))
    uid = str(employee.id)
    reply_id = str(_uuid(body['reply_to_id'])) if body.get('reply_to_id') is not None else None
    message_id = uuid.uuid5(thread_id, '%s:%s' % (uid, client_id))
    thread = _lock_thread(employee.tenant_id, thread_id)
    existing = _messages(employee.tenant_id, thread_id).filter(Post.id == message_id).first()
    if existing:
        if existing.content != content.strip() or [a['id'] for a in existing.tags.get('attachments', [])] != attachment_ids or existing.tags.get('reply_to_id') != reply_id:
            raise ChatError('Mã gửi tin đã được sử dụng cho nội dung khác.', 409)
        return json({'object': _message_data(existing, request['chat_peer_id'], employee), 'duplicate': True})
    if reply_id:
        source = _visible_messages(employee, thread_id, thread).filter(Post.id == _uuid(reply_id)).first()
        if not source or source.tags.get('recalled'):
            raise ChatError('Tin nhắn được trả lời không còn khả dụng. Hãy hủy trả lời hoặc chọn tin khác.', 400)
    if prepare_ai:
        from .chat_assistant import prepare_reply_question

        page, term_id = body.get('page', ''), body.get('term_id', '')
        if not isinstance(page, str) or len(page) > 128 or not isinstance(term_id, str) or len(term_id) > 128:
            raise ChatError('Ngữ cảnh câu hỏi không hợp lệ.')
        history = [] if inline_ai else _visible_messages(employee, thread_id, thread).order_by(
            cast(Post.tags['sequence'].astext, Integer).desc(),
        ).limit(12).all()[::-1]
        previous = next((post for post in reversed(history) if post.author_employee_id is None), None)
        try:
            return prepare_reply_question(
                question, employee, session_user(request)['role'], contacts,
                history=[{'role': 'assistant' if post.author_employee_id is None else 'user',
                          'content': (post.content or '')[:3000]} for index, post in enumerate(history)
                         if (post.author_employee_id is None and post.tags.get('provider') == 'groq')
                         or (post.author_employee_id is not None and index + 1 < len(history)
                             and history[index + 1].author_employee_id is None
                             and history[index + 1].tags.get('provider') == 'groq')],
                previous_id=(previous.tags.get('knowledge_id') if previous else None),
                page=page, term_id=term_id, shared=inline_ai,
            )
        except RuntimeError:
            raise ChatError('Chưa đọc được cấu hình ĐATN. Vui lòng thử lại sau.', 503)
    attachments = []
    for aid in attachment_ids:
        upload = db.session.query(Post).filter(Post.id == _uuid(aid), Post.category_name == 'DATN_CHAT_UPLOAD',
                                               Post.tenant_id == employee.tenant_id, Post.code == thread_id.hex,
                                               Post.author_employee_id == employee.id, Post.deleted == False).first()
        if not upload or (upload.tags or {}).get('message_id'):
            raise ChatError('Tệp không thuộc hội thoại, đã gửi hoặc không còn sử dụng được.', 403)
        attachments.append({key: upload.tags[key] for key in ('id', 'name', 'size', 'mime', 'kind')})
        upload.tags = dict(upload.tags, message_id=str(message_id))
    if thread is None:
        thread = Post(id=thread_id, category_name=THREAD_CATEGORY, tenant_id=employee.tenant_id,
                      author_employee_id=employee.id, tags={})
        db.session.add(thread)
    tags = dict(thread.tags or {})
    sequence = tags.get('last_sequence', 0) + 1
    counts = dict(tags.get('sent_counts') or {})
    counts[uid] = counts.get(uid, 0) + 1
    message = Post(
        id=message_id, category_name=MESSAGE_CATEGORY, code=thread_id.hex,
        tenant_id=employee.tenant_id, author_employee_id=employee.id, author_name=employee.name,
        content=content.strip(), tags={'sequence': sequence, 'sender_count': counts[uid], 'attachments': attachments, 'reply_to_id': reply_id},
    )
    thread.content = content.strip() or ('Đã gửi ảnh' if all(a['kind'] == 'image' for a in attachments) else 'Đã gửi tệp')
    thread.tags = dict(tags, last_sequence=sequence, sent_counts=counts, last_message_at=int(time.time()))
    db.session.add(message)
    if answer is not None:
        counts['ai'] = counts.get('ai', 0) + 1
        db.session.add(Post(
            id=uuid.uuid5(message_id, 'assistant'), category_name=MESSAGE_CATEGORY, code=thread_id.hex,
            tenant_id=employee.tenant_id, author_name='Trợ lý AI ĐATN', content=answer['content'],
            tags={'sequence': sequence + 1, 'sender_count': counts['ai'],
                  'knowledge_id': answer['knowledge_id'], 'route': answer['route'], 'suggestions': answer['suggestions'],
                  'provider': answer['provider'], 'inline_ai': inline_ai,
                  'reply_to_id': str(message_id) if inline_ai else None},
        ))
        thread.content = answer['content']
        thread.tags = dict(thread.tags, last_sequence=sequence + 1, sent_counts=counts)
    db.session.commit()
    return json({'object': _message_data(message, request['chat_peer_id'], employee), 'duplicate': False}, status=201)


@app.route('/api/v1/datn/chat/contacts/<peer_id>/read', methods=['POST'])
@chat_endpoint
def chat_read(request, employee, contacts, thread_id):
    through = _number(_body(request).get('through'))
    thread = _lock_thread(employee.tenant_id, thread_id)
    if thread is None:
        return json({'ok': True})
    tags = dict(thread.tags or {})
    if through > tags.get('last_sequence', 0):
        raise ChatError('Vị trí đã đọc vượt quá lịch sử hội thoại.')
    counts = dict(tags.get('read_counts') or {})
    uid = str(employee.id)
    counts[uid] = max(counts.get(uid, 0), _received_through(employee, thread, through))
    thread.tags = dict(tags, read_counts=counts)
    db.session.commit()
    return json({'ok': True})
