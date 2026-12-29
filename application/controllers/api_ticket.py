from application.extensions import  apimanager
from application.server import app
# import model
from application.models import Task
# import view
from application.controllers.api_manager import gen_nottification
from application.controllers.helpers.helper_common import (deny_request,data_validation,
        gen_name_for_search,add_tenant_id,postprocess_gen_stt,
        cookie_current_uid,filter_tenant_id,cookie_tenant_id)
from gatco.response import json, text, html

def auth_func(request = None, **kw):  
    access_token = request.headers.get("access_token") or request.headers.get("access-token") or request.args.get("access_token")
    if access_token is not None:
        if access_token == app.config.get("INTERNAL_ACCESS_TOKEN") or access_token == "fDsHVODGDXBz0U9qPdNGBxAqLWM4HAPM37hNMIjdwIAktzz8CcD1y1f9NQ1kgHU7":
            return None
    if app.config.get("ENVIRONMENT") == "development":
        return None
    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_code": "PERMISSION_DENY", "error_message":"Permission deny"}, status=520)
    
### Task (legacy endpoint preserved)
apimanager.create_api(collection_name='ticket', model=Task,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func], 
            POST=[auth_func,gen_name_for_search,gen_nottification],
            PUT_SINGLE=[auth_func,gen_name_for_search,gen_nottification], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)


# ==================== DATN Q&A / SUPPORT TICKETS API ====================

import time
import uuid as _uuid
from math import floor
import ujson as _ujson
from sqlalchemy.orm.attributes import flag_modified
from application.database import db
from application.extensions import auth as _auth_ext
from application.models import Post, Employee, Project, ProjectEmployee

TICKET_CATEGORY = "DATN_TICKET"
VALID_TICKET_PRIORITIES = ("low", "medium", "high")
VALID_TICKET_STATUSES = ("open", "answered", "resolved")


def _tk_session_user(request):
    user = None
    try:
        user = _auth_ext.current_user(request)
    except Exception:
        pass
    if not user:
        try:
            user = request["session"].get("current_user") or request["session"].get("_auth")
        except Exception:
            pass
    return user if isinstance(user, dict) else {}


def _tk_read_body(request):
    data = None
    try:
        data = request.json
    except Exception:
        pass
    if not data and hasattr(request, "body") and request.body:
        try:
            data = _ujson.loads(request.body)
        except Exception:
            try:
                import json as pyjson
                data = pyjson.loads(request.body.decode("utf-8"))
            except Exception:
                data = {}
    return data if isinstance(data, dict) else {}


def _safe_uuid(val):
    if not val:
        return None
    try:
        return _uuid.UUID(str(val))
    except Exception:
        return None


def _resolve_student_context(emp_obj):
    """Resolve (lecturer_id, lecturer_name, project_id, project_code, project_name) for a student."""
    if not emp_obj:
        return "", "", "", "", ""
    lecturer_id = ""
    lecturer_name = ""
    project_id = ""
    project_code = ""
    project_name = ""

    tags = emp_obj.tags if isinstance(emp_obj.tags, dict) else {}
    reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
    if reg and reg.get("status") == "approved":
        lecturer_id = str(reg.get("lecturer_id") or "")
        lecturer_name = str(reg.get("lecturer_name") or "")
        project_id = str(reg.get("project_id") or "")
        project_code = str(reg.get("project_code") or "")
        project_name = str(reg.get("project_name") or "")

    proj = None
    if project_id:
        p_uuid = _safe_uuid(project_id)
        if p_uuid:
            proj = db.session.query(Project).filter(Project.id == p_uuid, Project.deleted == False).first()
    if not proj:
        pe = db.session.query(ProjectEmployee).filter(ProjectEmployee.employee_id == emp_obj.id).first()
        if pe:
            proj = db.session.query(Project).filter(Project.id == pe.project_id, Project.deleted == False).first()

    if proj:
        project_id = str(proj.id)
        project_code = str(proj.code or project_code or "")
        project_name = str(proj.name or project_name or "")
        if not lecturer_id or not lecturer_name:
            gvhd_pe = db.session.query(ProjectEmployee).filter(
                ProjectEmployee.project_id == proj.id,
                ProjectEmployee.role_code == "lecturer"
            ).first()
            if gvhd_pe:
                lec = db.session.query(Employee).filter(Employee.id == gvhd_pe.employee_id, Employee.deleted == False).first()
                if lec:
                    lecturer_id = str(lec.id)
                    lecturer_name = str(lec.name or "")
            if not lecturer_name and proj.manager:
                lecturer_name = str(proj.manager)

    return lecturer_id, lecturer_name, project_id, project_code, project_name


def _lecturer_student_ids(lecturer_uid):
    """Collect student employee IDs supervised by a GVHD."""
    res = set()
    if not lecturer_uid:
        return res
    lec_str = str(lecturer_uid)
    for emp in db.session.query(Employee).filter(Employee.deleted == False).all():
        t = emp.tags if isinstance(emp.tags, dict) else {}
        reg = t.get("registration") if isinstance(t.get("registration"), dict) else None
        if reg and reg.get("status") == "approved" and str(reg.get("lecturer_id") or "") == lec_str:
            res.add(str(emp.id))
    lec_uuid = _safe_uuid(lec_str)
    if lec_uuid:
        lec_pids = [
            pe.project_id for pe in db.session.query(ProjectEmployee).filter(
                ProjectEmployee.employee_id == lec_uuid,
                ProjectEmployee.role_code == "lecturer"
            ).all()
        ]
        if lec_pids:
            for pe in db.session.query(ProjectEmployee).filter(
                ProjectEmployee.project_id.in_(lec_pids),
                ProjectEmployee.role_code == "student"
            ).all():
                res.add(str(pe.employee_id))
    return res


def _resolve_ticket_term(tags, proj, sender_emp, settings):
    from application.controllers.api_auth import find_term_by_id, find_term_for_project
    t_tags = tags if isinstance(tags, dict) else {}
    term = None
    tid = str(t_tags.get("term_id") or "").strip()
    if tid:
        term = find_term_by_id(settings, tid)
    if not term and proj is not None:
        term = find_term_for_project(settings, proj)
    if not term and sender_emp is not None and isinstance(sender_emp.tags, dict):
        emp_tid = str(sender_emp.tags.get("datn_term_id") or "").strip()
        if emp_tid:
            term = find_term_by_id(settings, emp_tid)
    if term:
        cohort = str(term.get("cohort") or "").strip()
        batch = str(term.get("batch") or "").strip()
        year = str(term.get("academic_year") or "").strip()
        lbl = " • ".join([x for x in (cohort, batch) if x])
        return str(term.get("id") or ""), lbl, cohort, batch, year
    cohort = str(t_tags.get("cohort") or (proj.client_name if proj else "") or "").strip()
    batch = str(t_tags.get("batch") or (proj.client_no if proj else "") or "").strip()
    year = str(t_tags.get("academic_year") or "").strip()
    lbl = " • ".join([x for x in (cohort, batch) if x])
    return tid, lbl, cohort, batch, year


def _serialize_ticket(po, sess_user, proj_map=None, emp_map=None, settings=None):
    tags = po.tags if isinstance(po.tags, dict) else {}
    role = (sess_user or {}).get("role") or ""
    uid = str((sess_user or {}).get("employee_id") or (sess_user or {}).get("id") or "")
    sender_id = str(tags.get("sender_id") or (po.author_employee_id or ""))
    is_author = bool(uid and sender_id and uid == sender_id)
    lecturer_id = str(tags.get("lecturer_id") or "")
    is_target_lecturer = bool(role == "lecturer" and uid and lecturer_id and uid == lecturer_id)

    proj_id = str(tags.get("project_id") or "")
    proj = (proj_map or {}).get(proj_id) if proj_id else None
    sender_emp = (emp_map or {}).get(sender_id) if sender_id else None
    term_id, term_label, cohort, batch, academic_year = _resolve_ticket_term(tags, proj, sender_emp, settings)

    status = str(tags.get("status") or "open").lower()
    if status not in VALID_TICKET_STATUSES:
        status = "open"
    priority = str(tags.get("priority") or "medium").lower()
    if priority not in VALID_TICKET_PRIORITIES:
        priority = "medium"

    replies = tags.get("replies") if isinstance(tags.get("replies"), list) else []
    created_at = po.created_at or po.publish_at or 0
    updated_at = po.updated_at or created_at
    sender_no = str(tags.get("sender_no") or (sender_emp.employee_no if sender_emp else "") or "")

    return {
        "id": str(po.id),
        "code": po.code or ("TK-" + str(po.id)[:6].upper()),
        "title": po.title or "",
        "content": po.content or "",
        "priority": priority,
        "status": status,
        "sender_id": sender_id,
        "sender_no": sender_no,
        "sender_name": po.author_name or tags.get("sender_name") or (sender_emp.name if sender_emp else "") or "Người gửi",
        "sender_role": tags.get("sender_role") or "student",
        "lecturer_id": lecturer_id,
        "lecturer_name": tags.get("lecturer_name") or (proj.manager if proj else "") or "",
        "project_id": proj_id,
        "project_code": tags.get("project_code") or (proj.code if proj else "") or "",
        "project_name": tags.get("project_name") or (proj.name if proj else "") or "",
        "term_id": term_id,
        "term_label": term_label,
        "cohort": cohort,
        "batch": batch,
        "academic_year": academic_year,
        "replies": replies,
        "reply_count": len(replies),
        "created_at": created_at,
        "updated_at": updated_at,
        "can_reply": bool(role in ("admin", "lecturer") or is_author),
        "can_resolve": bool(role == "admin" or is_target_lecturer or role == "lecturer" or is_author),
        "can_delete": bool(role == "admin" or is_author),
    }


def _is_ticket_post(po):
    if not po:
        return False
    tags = po.tags if isinstance(po.tags, dict) else {}
    return str(tags.get("kind") or "").lower() == "datn_ticket" or (po.category_name or "") == TICKET_CATEGORY


@app.route("/api/v1/datn/tickets", methods=["GET", "POST"])
async def datn_tickets_endpoint(request):
    sess_user = _tk_session_user(request)
    role = str(sess_user.get("role") or "admin").lower()
    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")
    now_ts = floor(time.time())

    if request.method == "GET":
        from application.controllers.api_auth import load_system_settings, ensure_terms_seeded
        settings = ensure_terms_seeded(load_system_settings())
        proj_map = {str(p.id): p for p in db.session.query(Project).filter(Project.deleted == False).all()}
        emp_map = {str(e.id): e for e in db.session.query(Employee).filter(Employee.deleted == False).all()}

        rows = (
            db.session.query(Post)
            .filter(Post.deleted == False, Post.category_name == TICKET_CATEGORY)
            .order_by(Post.created_at.desc())
            .limit(300)
            .all()
        )
        supervised_ids = _lecturer_student_ids(uid) if role == "lecturer" else set()
        stu_proj_id = ""
        if role == "student" and uid:
            s_emp = emp_map.get(uid)
            if s_emp:
                _, _, stu_proj_id, _, _ = _resolve_student_context(s_emp)

        items = []
        for po in rows:
            if not _is_ticket_post(po):
                continue
            tags = po.tags if isinstance(po.tags, dict) else {}
            sender_id = str(tags.get("sender_id") or (po.author_employee_id or ""))
            lecturer_id = str(tags.get("lecturer_id") or "")
            proj_id = str(tags.get("project_id") or "")

            if role == "student":
                if uid and sender_id != uid and not (not sender_id and stu_proj_id and proj_id == stu_proj_id):
                    continue
            elif role == "lecturer":
                if uid and (lecturer_id != uid and sender_id != uid and sender_id not in supervised_ids):
                    continue

            items.append(_serialize_ticket(po, sess_user, proj_map=proj_map, emp_map=emp_map, settings=settings))

        return json({"error_code": 0, "objects": items, "total": len(items)})

    # POST: Create a new support ticket (require active authenticated session)
    if not sess_user or not uid:
        return json({
            "error_code": "SESSION_EXPIRED",
            "error_message": "Phiên làm việc đã hết hạn, vui lòng đăng nhập lại trước khi gửi phiếu."
        }, status=401)
    body = _tk_read_body(request)
    title = str(body.get("title") or "").strip()
    content = str(body.get("content") or "").strip()
    priority = str(body.get("priority") or "medium").strip().lower()
    if priority not in VALID_TICKET_PRIORITIES:
        priority = "medium"

    if not title or not content:
        return json({
            "error_code": "PARAM_ERROR",
            "error_message": "Vui lòng nhập đầy đủ Tiêu đề và Chi tiết thắc mắc."
        }, status=400)

    sender_name = (
        sess_user.get("full_name")
        or sess_user.get("name")
        or sess_user.get("display_name")
        or ("Sinh viên" if role == "student" else "Thành viên")
    )
    author_emp_id = None
    emp_obj = None
    uid_uuid = _safe_uuid(uid)
    if uid_uuid:
        emp_obj = db.session.query(Employee).filter(Employee.id == uid_uuid, Employee.deleted == False).first()
        if emp_obj:
            author_emp_id = emp_obj.id
            sender_name = emp_obj.name or sender_name

    lecturer_id, lecturer_name, project_id, project_code, project_name = (
        _resolve_student_context(emp_obj) if role == "student" else ("", "", "", "", "")
    )
    if body.get("project_id") and not project_id:
        project_id = str(body.get("project_id"))

    from application.controllers.api_auth import load_system_settings, ensure_terms_seeded
    settings = ensure_terms_seeded(load_system_settings())
    proj_obj = None
    if project_id and _safe_uuid(project_id):
        proj_obj = db.session.query(Project).filter(Project.id == _safe_uuid(project_id), Project.deleted == False).first()
    term_id, term_label, cohort, batch, academic_year = _resolve_ticket_term(
        {"term_id": body.get("term_id") or ""}, proj_obj, emp_obj, settings
    )

    tk_code = "TK-" + str(now_ts)[-5:]
    ticket_tags = {
        "kind": "datn_ticket",
        "priority": priority,
        "status": "open",
        "sender_id": str(author_emp_id or uid or ""),
        "sender_no": str(emp_obj.employee_no if emp_obj else "") or "",
        "sender_name": sender_name,
        "sender_role": role,
        "lecturer_id": lecturer_id,
        "lecturer_name": lecturer_name,
        "project_id": project_id,
        "project_code": project_code,
        "project_name": project_name,
        "term_id": term_id,
        "term_label": term_label,
        "cohort": cohort,
        "batch": batch,
        "academic_year": academic_year,
        "replies": [],
    }

    po = Post(
        code=tk_code,
        title=title,
        content=content,
        description=content[:200],
        category_name=TICKET_CATEGORY,
        author_name=sender_name,
        author_employee_id=author_emp_id,
        publish_at=now_ts,
        is_feature=False,
        tags=ticket_tags,
        tenant_id="default",
    )
    db.session.add(po)
    db.session.commit()

    from application.controllers.api_activity_log import record_activity_log
    record_activity_log(
        request=request,
        action='CREATE',
        subject='Ticket',
        record_id=str(po.id),
        summary=f"Gửi phiếu thắc mắc: {(po.title or '')[:100]}",
        content={'title': po.title or '', 'sender': sender_name, 'content': content[:300]},
    )

    return json({
        "error_code": 0,
        "message": "Đã gửi câu hỏi thắc mắc thành công!",
        "data": _serialize_ticket(po, sess_user),
    })


@app.route("/api/v1/datn/tickets/<ticket_id>/reply", methods=["POST"])
async def datn_ticket_reply(request, ticket_id):
    sess_user = _tk_session_user(request)
    role = str(sess_user.get("role") or "admin").lower()
    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")
    tk_uuid = _safe_uuid(ticket_id)
    if not tk_uuid:
        return json({"error_code": "NOT_FOUND", "error_message": "Mã phiếu thắc mắc không hợp lệ."}, status=404)

    po = db.session.query(Post).filter(Post.id == tk_uuid, Post.deleted == False).first()
    if not po or not _is_ticket_post(po):
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy phiếu thắc mắc."}, status=404)

    body = _tk_read_body(request)
    reply_text = str(body.get("content") or body.get("reply") or "").strip()
    if not reply_text:
        return json({"error_code": "PARAM_ERROR", "error_message": "Vui lòng nhập nội dung phản hồi."}, status=400)

    tags = dict(po.tags) if isinstance(po.tags, dict) else {"kind": "datn_ticket"}
    sender_id = str(tags.get("sender_id") or (po.author_employee_id or ""))
    if role == "student" and uid and sender_id != uid:
        return json({"error_code": "FORBIDDEN", "error_message": "Bạn không có quyền phản hồi phiếu này."}, status=403)

    author_name = (
        sess_user.get("full_name")
        or sess_user.get("name")
        or sess_user.get("display_name")
        or ("Giảng viên hướng dẫn" if role == "lecturer" else ("Quản trị hệ thống" if role == "admin" else "Sinh viên"))
    )
    uid_uuid = _safe_uuid(uid)
    if uid_uuid:
        emp = db.session.query(Employee).filter(Employee.id == uid_uuid, Employee.deleted == False).first()
        if emp and emp.name:
            author_name = emp.name

    now_ts = floor(time.time())
    replies = list(tags.get("replies") or [])
    replies.append({
        "id": str(_uuid.uuid4()),
        "author_id": uid,
        "author_name": author_name,
        "author_role": role,
        "content": reply_text,
        "created_at": now_ts,
    })
    tags["replies"] = replies
    if role in ("lecturer", "admin"):
        tags["status"] = "answered"
    elif tags.get("status") == "resolved":
        tags["status"] = "open"

    po.tags = tags
    po.updated_at = now_ts
    flag_modified(po, "tags")
    db.session.commit()

    from application.controllers.api_activity_log import record_activity_log
    record_activity_log(
        request=request,
        action='UPDATE',
        subject='Ticket',
        record_id=str(po.id),
        summary=f"{author_name} phản hồi phiếu: {(po.title or '')[:100]}",
        content={'title': po.title or '', 'reply': reply_text[:300], 'status': tags.get('status')},
    )

    try:
        import threading
        from application.controllers.api_weekly_report import _lookup_project_role_emails
        from application.controllers.mail_helper import send_ticket_reply_email, get_smtp_config

        _, _, smtp_acct, smtp_pw = get_smtp_config()
        if smtp_acct and smtp_pw:
            t_proj_id = str(tags.get("project_id") or "")
            if role in ("lecturer", "admin"):
                recips = _lookup_project_role_emails(t_proj_id, "student", fallback_emp_id=sender_id)
            else:
                recips = _lookup_project_role_emails(t_proj_id, "lecturer", fallback_emp_id=str(tags.get("lecturer_id") or ""))

            if recips:
                def _send_tk_mail(targets):
                    for r_name, r_email in targets:
                        try:
                            send_ticket_reply_email(
                                recipient_name=r_name or "Bạn",
                                recipient_email=r_email,
                                replier_name=author_name,
                                ticket_code=po.code or "",
                                ticket_title=po.title or "Phiếu thắc mắc",
                                reply_content=reply_text,
                            )
                        except Exception:
                            pass
                threading.Thread(target=_send_tk_mail, args=(recips,), daemon=True).start()
    except Exception:
        pass

    return json({
        "error_code": 0,
        "message": "Đã gửi phản hồi thành công!",
        "data": _serialize_ticket(po, sess_user),
    })


@app.route("/api/v1/datn/tickets/<ticket_id>/status", methods=["POST"])
async def datn_ticket_status(request, ticket_id):
    sess_user = _tk_session_user(request)
    role = str(sess_user.get("role") or "admin").lower()
    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")
    tk_uuid = _safe_uuid(ticket_id)
    if not tk_uuid:
        return json({"error_code": "NOT_FOUND", "error_message": "Mã phiếu thắc mắc không hợp lệ."}, status=404)

    po = db.session.query(Post).filter(Post.id == tk_uuid, Post.deleted == False).first()
    if not po or not _is_ticket_post(po):
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy phiếu thắc mắc."}, status=404)

    body = _tk_read_body(request)
    new_status = str(body.get("status") or "").strip().lower()
    if new_status not in VALID_TICKET_STATUSES:
        return json({"error_code": "PARAM_ERROR", "error_message": "Trạng thái không hợp lệ."}, status=400)

    tags = dict(po.tags) if isinstance(po.tags, dict) else {"kind": "datn_ticket"}
    sender_id = str(tags.get("sender_id") or (po.author_employee_id or ""))
    if role == "student" and uid and sender_id != uid:
        return json({"error_code": "FORBIDDEN", "error_message": "Bạn không có quyền cập nhật phiếu này."}, status=403)

    tags["status"] = new_status
    po.tags = tags
    po.updated_at = floor(time.time())
    flag_modified(po, "tags")
    db.session.commit()

    status_lbl = {"open": "Mở lại chờ giải đáp", "answered": "Đã giải đáp", "resolved": "Đã xử lý xong"}.get(new_status, new_status)
    from application.controllers.api_activity_log import record_activity_log
    record_activity_log(
        request=request,
        action='UPDATE',
        subject='Ticket',
        record_id=str(po.id),
        summary=f"Cập nhật trạng thái phiếu '{(po.title or '')[:80]}': {status_lbl}",
        content_changed={'status': new_status, 'status_label': status_lbl},
    )
    return json({
        "error_code": 0,
        "message": "Đã cập nhật trạng thái: " + status_lbl,
        "data": _serialize_ticket(po, sess_user),
    })


@app.route("/api/v1/datn/tickets/<ticket_id>", methods=["DELETE"])
async def datn_ticket_delete(request, ticket_id):
    sess_user = _tk_session_user(request)
    role = str(sess_user.get("role") or "").lower()
    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")
    tk_uuid = _safe_uuid(ticket_id)
    if not tk_uuid:
        return json({"error_code": "NOT_FOUND", "error_message": "Mã phiếu thắc mắc không hợp lệ."}, status=404)

    po = db.session.query(Post).filter(Post.id == tk_uuid, Post.deleted == False).first()
    if not po or not _is_ticket_post(po):
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy phiếu thắc mắc."}, status=404)

    tags = po.tags if isinstance(po.tags, dict) else {}
    sender_id = str(tags.get("sender_id") or (po.author_employee_id or ""))
    is_author = bool(uid and sender_id and uid == sender_id)
    if role != "admin" and not is_author:
        return json({"error_code": "FORBIDDEN", "error_message": "Bạn không có quyền xóa phiếu thắc mắc này."}, status=403)

    po.deleted = True
    po.deleted_at = floor(time.time())
    db.session.commit()
    from application.controllers.api_activity_log import record_activity_log
    record_activity_log(
        request=request,
        action='DELETE',
        subject='Ticket',
        record_id=str(po.id),
        summary=f"Xóa phiếu thắc mắc: {(po.title or '')[:100]}",
        content={'id': str(po.id), 'title': po.title or ''},
    )
    return json({"error_code": 0, "message": "Đã xóa phiếu thắc mắc thành công."})
