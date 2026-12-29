# -*- coding: utf-8 -*-
"""
DATN Activity Log Controller & Hooks (inspired by enocloud/repo/application/controllers/log_api.py)
Provides:
  1. `record_activity_log(...)` helper for custom @app.route actions (auth, registration, weekly reports, pinboard, tickets, terms, imports)
  2. `preprocess_activity_log(...)` preprocessor for gatco_apimanager CRUD endpoints (Project, Employee, Task)
  3. Admin endpoints:
     - GET  /api/v1/datn/activity-logs          (paginated, filtered, searchable, stats, Excel export via ?excel=1)
     - GET  /api/v1/datn/activity-logs/<log_id> (single log detail)
     - POST /api/v1/datn/activity-logs/delete
     - POST /api/v1/datn/activity-logs/delete-all
"""

import io
import os
import re
import time
import uuid
import traceback
import datetime
from math import floor, ceil
from datetime import timezone, timedelta
from html import unescape as html_unescape

import ujson
from gatco.response import json, raw as raw_response
from gatco_restapi.helpers import to_dict
from sqlalchemy import or_, cast, Text

from application.server import app
from application.database import db
from application.extensions import auth
from application.models.model_category import ActivityLog
from application.models import Employee

VN_TZ = timezone(timedelta(hours=7))

_SKIP_LOG_KEYS = {
    'password', 'salt', 'token', 'otp', 'name_for_search',
    'created_at', 'updated_at', 'deleted', 'deleted_at'
}

_TABLE_READY = False


def ensure_activity_log_table():
    global _TABLE_READY
    if _TABLE_READY:
        return True
    try:
        ActivityLog.__table__.create(bind=db.engine, checkfirst=True)
        _TABLE_READY = True
        return True
    except Exception:
        return False


def _sanitize_value(val, depth=0):
    if depth > 4:
        return str(val)
    if val is None or isinstance(val, (bool, int, float)):
        return val
    if isinstance(val, uuid.UUID):
        return str(val)
    if isinstance(val, str):
        return val.replace('<', '&lt;').replace('>', '&gt;')
    if isinstance(val, dict):
        out = {}
        for k, v in val.items():
            ks = str(k)
            if ks in _SKIP_LOG_KEYS or ks in ('auth', 'password_hash'):
                continue
            out[ks] = _sanitize_value(v, depth + 1)
        return out
    if isinstance(val, (list, tuple)):
        return [_sanitize_value(x, depth + 1) for x in list(val)[:50]]
    return str(val)


def _scalar_and_safe_snapshot(source):
    if not isinstance(source, dict):
        return {}
    out = {}
    for k, v in source.items():
        if k in _SKIP_LOG_KEYS or k in ('auth', 'password_hash'):
            continue
        if isinstance(v, (str, int, float, bool)) or v is None:
            out[k] = _sanitize_value(v)
        elif isinstance(v, uuid.UUID):
            out[k] = str(v)
        elif k in ('tags', 'profile', 'roles') and isinstance(v, (dict, list)):
            out[k] = _sanitize_value(v)
    return out


def _get_session_actor(request=None, explicit_user=None):
    if isinstance(explicit_user, dict):
        return (
            str(explicit_user.get('employee_id') or explicit_user.get('id') or ''),
            str(explicit_user.get('name') or explicit_user.get('display_name') or explicit_user.get('email') or 'Hệ thống'),
            str(explicit_user.get('role') or ''),
        )
    if explicit_user is not None and hasattr(explicit_user, 'id'):
        return (
            str(getattr(explicit_user, 'id', '') or ''),
            str(getattr(explicit_user, 'name', None) or getattr(explicit_user, 'email', None) or 'Hệ thống'),
            str(getattr(explicit_user, 'nick_name', None) or ''),
        )
    if not request:
        return '', 'Hệ thống', ''
    u = None
    try:
        u = auth.current_user(request)
    except Exception:
        pass
    if not u:
        try:
            u = request['session'].get('current_user') or request['session'].get('_auth')
        except Exception:
            pass
    if isinstance(u, dict):
        return (
            str(u.get('employee_id') or u.get('id') or ''),
            str(u.get('name') or u.get('display_name') or u.get('email') or 'Người dùng'),
            str(u.get('role') or ''),
        )
    return '', 'Hệ thống', ''


def _get_client_ip(request):
    if not request:
        return ''
    try:
        headers = getattr(request, 'headers', {}) or {}
        fwd = headers.get('x-forwarded-for') or headers.get('X-Forwarded-For')
        if fwd:
            return str(fwd).split(',')[0].strip()[:64]
        if getattr(request, 'ip', None):
            return str(request.ip)[:64]
    except Exception:
        pass
    return ''


def _read_request_json(request):
    if not request:
        return {}
    try:
        if isinstance(request.json, dict):
            return request.json
    except Exception:
        pass
    try:
        if hasattr(request, 'body') and request.body:
            raw = ujson.loads(request.body)
            return raw if isinstance(raw, dict) else {}
    except Exception:
        pass
    return {}


def _auto_summary(action, subject, snap, changed):
    merged = {}
    if isinstance(snap, dict):
        merged.update(snap)
    if isinstance(changed, dict):
        merged.update(changed)
    label = (
        merged.get('code')
        or merged.get('employee_no')
        or merged.get('title')
        or merged.get('name')
        or ''
    )
    name_extra = merged.get('name') or merged.get('title') or ''
    if label and name_extra and label != name_extra:
        desc = f"{label} - {name_extra}"
    else:
        desc = str(label or name_extra or '')
    action_vi = {
        'CREATE': 'Tạo mới',
        'UPDATE': 'Cập nhật',
        'DELETE': 'Xóa',
        'APPROVE': 'Phê duyệt',
        'REJECT': 'Từ chối',
        'SUBMIT': 'Nộp báo cáo',
        'EVALUATE': 'Đánh giá',
        'LOGIN': 'Đăng nhập',
        'IMPORT': 'Import dữ liệu',
    }.get(action, action)
    subj_vi = {
        'Project': 'Đề tài ĐATN',
        'Employee': 'Thành viên / SV',
        'Task': 'Công việc',
        'WeeklyReport': 'Báo cáo tuần',
        'Registration': 'Đăng ký ĐATN',
        'Announcement': 'Bảng tin thông báo',
        'Ticket': 'Phiếu thắc mắc',
        'Term': 'Đợt đồ án',
        'Settings': 'Cấu hình hệ thống',
        'Auth': 'Tài khoản',
    }.get(subject, subject or 'Hệ thống')
    return f"{action_vi} {subj_vi}" + (f": {desc[:140]}" if desc else "")


def record_activity_log(
    request=None,
    user=None,
    action='UPDATE',
    subject='System',
    record_id=None,
    project_id=None,
    summary=None,
    content=None,
    content_changed=None,
):
    """Write a non-blocking ActivityLog row safely."""
    if not ensure_activity_log_table():
        return None
    try:
        uid, uname, urole = _get_session_actor(request, user)
        if not urole and uid:
            try:
                emp = db.session.query(Employee).filter(Employee.id == uid).first()
                if emp:
                    nick = (emp.nick_name or '').lower()
                    desc = (emp.description or '').lower()
                    if nick == 'admin' or 'quản trị' in desc:
                        urole = 'admin'
                    elif nick == 'lecturer' or 'giảng viên' in desc:
                        urole = 'lecturer'
                    else:
                        urole = 'student'
                    if not uname or uname == 'Người dùng':
                        uname = emp.name or uname
            except Exception:
                pass

        safe_content = _sanitize_value(content) if content is not None else None
        safe_changed = _sanitize_value(content_changed) if content_changed is not None else None
        rec_str = str(record_id) if record_id not in (None, '', 'None') else None
        proj_str = str(project_id) if project_id not in (None, '', 'None') else None
        sum_text = summary or _auto_summary(str(action or '').upper(), subject, safe_content, safe_changed)

        log_row = ActivityLog(
            user_id=uid or None,
            user_name=uname or 'Hệ thống',
            user_role=urole or '',
            record_id=rec_str,
            project_id=proj_str,
            action=str(action or 'UPDATE').upper(),
            subject=str(subject or 'System'),
            summary=sum_text,
            content=safe_content,
            content_changed=safe_changed,
            ip_address=_get_client_ip(request),
            action_time=floor(time.time()),
        )
        db.session.add(log_row)
        db.session.commit()
        return str(log_row.id)
    except Exception:
        try:
            db.session.rollback()
        except Exception:
            pass
        print('record_activity_log ERROR:', traceback.format_exc())
        return None


def _default_uuid_str():
    return str(uuid.uuid4())


def preprocess_activity_log(request=None, Model=None, instance_id=None, data=None, **kw):
    """gatco_apimanager preprocessor matching enocloud's old-snapshot vs new-data pattern."""
    try:
        if not ensure_activity_log_table():
            return
        uid, uname, urole = _get_session_actor(request)
        if not uid:
            return

        method = getattr(request, 'method', '') if request else ''
        if method == 'POST' and isinstance(data, dict) and data.get('id') is None:
            data['id'] = _default_uuid_str()

        old_snap = None
        if Model is not None and instance_id is not None:
            item = db.session.query(Model).filter(Model.id == instance_id).first()
            if item is not None:
                try:
                    old_snap = _scalar_and_safe_snapshot(to_dict(item))
                except Exception:
                    old_snap = {'id': str(instance_id)}

        new_snap = _scalar_and_safe_snapshot(data) if isinstance(data, dict) else None
        subject = Model.__name__ if Model is not None else 'System'
        action = {'POST': 'CREATE', 'PUT': 'UPDATE', 'PATCH': 'UPDATE', 'DELETE': 'DELETE'}.get(method, method or 'UPDATE')

        rec_id = instance_id if instance_id is not None else (new_snap or {}).get('id')
        proj_id = None
        merged = {**(old_snap or {}), **(new_snap or {})}
        if subject == 'Project' and rec_id:
            proj_id = str(rec_id)
        elif merged.get('project_id'):
            proj_id = str(merged.get('project_id'))

        record_activity_log(
            request=request,
            action=action,
            subject=subject,
            record_id=rec_id,
            project_id=proj_id,
            summary=_auto_summary(action, subject, old_snap, new_snap),
            content=old_snap if old_snap is not None else new_snap,
            content_changed=new_snap,
        )
    except Exception:
        try:
            db.session.rollback()
        except Exception:
            pass
        print('preprocess_activity_log ERROR:', traceback.format_exc())


def _clean_and_format_log_details(content):
    if not content:
        return ''

    def _clean_val(val):
        if val is None:
            return ''
        if not isinstance(val, str):
            val = str(val)
        val = html_unescape(html_unescape(val))
        val = val.replace('&nbsp;', ' ').replace('\xa0', ' ')
        val = re.sub(r'<[^>]+>', ' ', val)
        val = re.sub(r'[ \t\r\f\v]+', ' ', val)
        return ' '.join([ln.strip() for ln in val.split('\n') if ln.strip()]).strip()

    if isinstance(content, str):
        try:
            content = ujson.loads(content)
        except Exception:
            return _clean_val(content)

    if isinstance(content, dict):
        lines = []
        skip_keys = {'password', 'salt', 'id', 'user_id', 'created_at', 'updated_at', 'deleted', 'deleted_at'}
        priority_keys = ['name', 'title', 'code', 'employee_no', 'status', 'evalStatus', 'email', 'description', 'evalFeedback']
        for k in priority_keys:
            if k in content and content[k] is not None and str(content[k]).strip() != '':
                vs = _clean_val(content[k])
                if vs:
                    lines.append(f"{k}: {vs}")
        for k, v in content.items():
            if k not in priority_keys and k not in skip_keys and v is not None and str(v).strip() != '':
                vs = _clean_val(v)
                if vs:
                    lines.append(f"{k}: {vs}")
        return '\n'.join(lines) if lines else ujson.dumps(content, ensure_ascii=False)
    return str(content)


def _serialize_log(row):
    ts = row.action_time or row.created_at or 0
    ts_str = ''
    if ts:
        try:
            ts_str = datetime.datetime.fromtimestamp(int(ts), tz=VN_TZ).strftime('%H:%M:%S - %d/%m/%Y')
        except Exception:
            ts_str = ''
    return {
        'id': str(row.id),
        'user_id': row.user_id or '',
        'user_name': row.user_name or 'Hệ thống',
        'user_role': row.user_role or '',
        'record_id': row.record_id or '',
        'project_id': row.project_id or '',
        'action': row.action or '',
        'subject': row.subject or '',
        'summary': row.summary or '',
        'content': row.content,
        'content_changed': row.content_changed,
        'ip_address': row.ip_address or '',
        'action_time': int(ts or 0),
        'action_time_str': ts_str,
    }


def _parse_date_arg(raw_val, end_of_day=False):
    s = str(raw_val or '').strip()
    if not s:
        return None
    if re.match(r'^\d+$', s):
        val = int(s)
        return val + 86399 if (end_of_day and val > 0) else val
    for fmt in ('%Y-%m-%d', '%d/%m/%Y'):
        try:
            dt = datetime.datetime.strptime(s[:10], fmt)
            if end_of_day:
                dt = dt.replace(hour=23, minute=59, second=59)
            return int(dt.replace(tzinfo=VN_TZ).timestamp())
        except Exception:
            continue
    return None


def _require_admin(request):
    _, _, urole = _get_session_actor(request)
    return (urole or '').lower() == 'admin'


def _export_logs_excel(rows):
    import xlsxwriter

    output = io.BytesIO()
    wb = xlsxwriter.Workbook(output, {'in_memory': True})
    ws = wb.add_worksheet('ACTIVITY LOGS')

    title_fmt = wb.add_format({'font_name': 'Calibri', 'font_size': 15, 'bold': True, 'font_color': '#1F4E79'})
    sub_fmt = wb.add_format({'font_name': 'Calibri', 'font_size': 10.5, 'italic': True, 'font_color': '#595959'})
    head_fmt = wb.add_format({
        'font_name': 'Calibri', 'font_size': 11, 'bold': True,
        'font_color': '#FFFFFF', 'bg_color': '#1F4E79',
        'align': 'center', 'valign': 'vcenter', 'border': 1
    })
    center_fmt = wb.add_format({'align': 'center', 'valign': 'vcenter', 'border': 1, 'text_wrap': True})
    left_fmt = wb.add_format({'align': 'left', 'valign': 'vcenter', 'border': 1, 'text_wrap': True})
    dt_fmt = wb.add_format({'num_format': 'dd/mm/yyyy hh:mm:ss', 'align': 'center', 'valign': 'vcenter', 'border': 1})

    ws.write(0, 0, 'ĐATN ACTIVITY LOG REPORT', title_fmt)
    ws.write(1, 0, f"Xuất lúc: {datetime.datetime.now(VN_TZ).strftime('%H:%M:%S %d/%m/%Y')} (GMT+7)", sub_fmt)

    headers = [
        'STT', 'Thời gian', 'Người thực hiện', 'Vai trò',
        'Hành động', 'Module', 'Mã bản ghi', 'Mô tả', 'Dữ liệu chi tiết'
    ]
    for c_idx, h in enumerate(headers):
        ws.write(3, c_idx, h, head_fmt)
    ws.set_row(3, 24)

    def _clean_xl(v):
        if v is None:
            return ''
        s = re.sub(r'[\x00-\x08\x0b-\x0c\x0e-\x1f]', '', str(v))
        return s[:32000]

    for idx, row in enumerate(rows, 1):
        r_idx = 3 + idx
        ts = row.action_time or row.created_at or 0
        dt_val = ''
        if ts:
            try:
                dt_val = datetime.datetime.fromtimestamp(int(ts), tz=VN_TZ).replace(tzinfo=None)
            except Exception:
                dt_val = str(ts)
        detail_src = row.content_changed if row.content_changed else row.content
        detail_txt = _clean_and_format_log_details(detail_src)

        ws.write(r_idx, 0, idx, center_fmt)
        if isinstance(dt_val, datetime.datetime):
            ws.write_datetime(r_idx, 1, dt_val, dt_fmt)
        else:
            ws.write(r_idx, 1, _clean_xl(dt_val), center_fmt)
        ws.write(r_idx, 2, _clean_xl(row.user_name or ''), left_fmt)
        ws.write(r_idx, 3, _clean_xl(row.user_role or ''), center_fmt)
        ws.write(r_idx, 4, _clean_xl(row.action or ''), center_fmt)
        ws.write(r_idx, 5, _clean_xl(row.subject or ''), center_fmt)
        ws.write(r_idx, 6, _clean_xl(row.record_id or ''), left_fmt)
        ws.write(r_idx, 7, _clean_xl(row.summary or ''), left_fmt)
        ws.write(r_idx, 8, _clean_xl(detail_txt), left_fmt)

    widths = [7, 21, 24, 12, 14, 16, 36, 40, 56]
    for col_idx, w in enumerate(widths):
        ws.set_column(col_idx, col_idx, w)

    wb.close()
    filename = f"activitylog-{int(time.time())}.xlsx"
    return output.getvalue(), filename


@app.route('/api/v1/datn/activity-logs', methods=['GET'])
async def datn_list_activity_logs(request):
    if not _require_admin(request):
        return json({'error_code': 'FORBIDDEN', 'error_message': 'Chỉ Quản trị viên mới có quyền xem Nhật ký hoạt động.'}, status=403)
    ensure_activity_log_table()

    args = request.args or {}
    q_kw = str(args.get('q') or '').strip()
    subject_f = str(args.get('subject') or '').strip()
    action_f = str(args.get('action') or '').strip().upper()
    role_f = str(args.get('user_role') or '').strip().lower()
    from_ts = _parse_date_arg(args.get('from_date'), end_of_day=False)
    to_ts = _parse_date_arg(args.get('to_date'), end_of_day=True)
    export_xl = str(args.get('excel') or '').strip() in ('1', 'true', 'yes')

    try:
        page = max(1, int(args.get('page') or 1))
    except Exception:
        page = 1
    try:
        page_size = min(100, max(5, int(args.get('page_size') or 20)))
    except Exception:
        page_size = 20

    query = db.session.query(ActivityLog).filter(ActivityLog.deleted == False)
    if subject_f:
        query = query.filter(ActivityLog.subject == subject_f)
    if action_f:
        query = query.filter(ActivityLog.action == action_f)
    if role_f:
        query = query.filter(ActivityLog.user_role == role_f)
    if from_ts is not None:
        query = query.filter(ActivityLog.action_time >= from_ts)
    if to_ts is not None:
        query = query.filter(ActivityLog.action_time <= to_ts)
    if q_kw:
        like_pat = f"%{q_kw}%"
        query = query.filter(or_(
            ActivityLog.user_name.ilike(like_pat),
            ActivityLog.summary.ilike(like_pat),
            ActivityLog.subject.ilike(like_pat),
            ActivityLog.record_id.ilike(like_pat),
            cast(ActivityLog.content, Text).ilike(like_pat),
            cast(ActivityLog.content_changed, Text).ilike(like_pat),
        ))

    query = query.order_by(ActivityLog.action_time.desc(), ActivityLog.created_at.desc())

    if export_xl:
        rows_xl = query.limit(5000).all()
        xl_bytes, filename = _export_logs_excel(rows_xl)
        return raw_response(
            xl_bytes,
            headers={
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': f'attachment; filename="{filename}"',
            },
        )

    total = query.count()
    total_pages = max(1, ceil(total / float(page_size))) if total else 1
    if page > total_pages:
        page = total_pages
    rows = query.offset((page - 1) * page_size).limit(page_size).all()

    now_vn = datetime.datetime.now(VN_TZ)
    start_today_ts = int(now_vn.replace(hour=0, minute=0, second=0, microsecond=0).timestamp())
    base_all = db.session.query(ActivityLog).filter(ActivityLog.deleted == False)
    stats = {
        'total': base_all.count(),
        'today': base_all.filter(ActivityLog.action_time >= start_today_ts).count(),
        'create': base_all.filter(ActivityLog.action.in_(['CREATE', 'SUBMIT', 'IMPORT'])).count(),
        'update': base_all.filter(ActivityLog.action.in_(['UPDATE', 'APPROVE', 'EVALUATE'])).count(),
        'delete': base_all.filter(ActivityLog.action.in_(['DELETE', 'REJECT'])).count(),
    }

    subjects = [r[0] for r in db.session.query(ActivityLog.subject).filter(ActivityLog.deleted == False).distinct().all() if r[0]]
    actions = [r[0] for r in db.session.query(ActivityLog.action).filter(ActivityLog.deleted == False).distinct().all() if r[0]]

    return json({
        'error_code': 0,
        'page': page,
        'page_size': page_size,
        'num_results': total,
        'total_pages': total_pages,
        'stats': stats,
        'subjects': sorted(subjects),
        'actions': sorted(actions),
        'objects': [_serialize_log(r) for r in rows],
    })


@app.route('/api/v1/datn/activity-logs/<log_id>', methods=['GET'])
async def datn_get_activity_log_detail(request, log_id):
    if not _require_admin(request):
        return json({'error_code': 'FORBIDDEN', 'error_message': 'Không có quyền truy cập.'}, status=403)
    ensure_activity_log_table()
    row = db.session.query(ActivityLog).filter(ActivityLog.id == log_id, ActivityLog.deleted == False).first()
    if not row:
        return json({'error_code': 'NOT_FOUND', 'error_message': 'Không tìm thấy bản ghi nhật ký.'}, status=404)
    return json({'error_code': 0, 'object': _serialize_log(row)})


@app.route('/api/v1/datn/activity-logs/delete', methods=['POST'])
async def datn_delete_activity_logs(request):
    if not _require_admin(request):
        return json({'error_code': 'FORBIDDEN', 'error_message': 'Không có quyền xóa nhật ký.'}, status=403)
    ensure_activity_log_table()
    body = _read_request_json(request)
    ids = body.get('ids') if isinstance(body, dict) else None
    if not isinstance(ids, list) or not ids:
        return json({'error_code': 'PARAM_ERROR', 'error_message': 'Danh sách ID không hợp lệ.'}, status=400)
    clean_ids = [str(x).strip() for x in ids if str(x or '').strip()]
    deleted_cnt = 0
    if clean_ids:
        deleted_cnt = db.session.query(ActivityLog).filter(
            ActivityLog.id.in_(clean_ids)
        ).delete(synchronize_session=False)
        db.session.commit()
    return json({'error_code': 0, 'deleted_count': deleted_cnt, 'message': f'Đã xóa {deleted_cnt} dòng nhật ký.'})


@app.route('/api/v1/datn/activity-logs/delete-all', methods=['POST'])
async def datn_delete_all_activity_logs(request):
    if not _require_admin(request):
        return json({'error_code': 'FORBIDDEN', 'error_message': 'Không có quyền xóa nhật ký.'}, status=403)
    ensure_activity_log_table()
    deleted_cnt = db.session.query(ActivityLog).delete(synchronize_session=False)
    db.session.commit()
    return json({'error_code': 0, 'deleted_count': deleted_cnt, 'message': f'Đã xóa toàn bộ {deleted_cnt} dòng nhật ký hoạt động.'})
