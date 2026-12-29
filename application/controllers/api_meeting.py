# -*- coding: utf-8 -*-
"""PostgreSQL-backed Recurring & Single Meeting Schedule API for DATN Tracker.

Stores meeting sessions (GVHD / Admin progress review meetings) in the existing
`post` table using category_name='DATN_MEETING' and tags['kind']='datn_meeting'.
Supports single meetings, recurring meetings every N weeks (1, 2, 3, 4... weeks),
updating single/series sessions, cancelling/deleting, and surfacing bell notifications
for involved students and lecturers.
"""

import re
import time
import uuid as _uuid
from datetime import datetime as _dt, timedelta as _td
from math import floor
from gatco.response import json
from sqlalchemy.orm.attributes import flag_modified

from application.server import app
from application.database import db
from application.models import Post, Employee, Project, ProjectEmployee
from application.controllers.api_auth import (
    load_system_settings,
    ensure_terms_seeded,
    find_term_by_id,
)
from application.controllers.api_weekly_report import (
    _wr_session_user,
    _wr_read_body,
    _safe_uuid,
)
from application.controllers.api_activity_log import record_activity_log

MEETING_CATEGORY = "DATN_MEETING"
VALID_MEETING_STATUSES = ("scheduled", "completed", "cancelled")
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


def _is_meeting_post(po):
    if not po:
        return False
    tags = po.tags if isinstance(po.tags, dict) else {}
    return str(tags.get("kind") or "").lower() == "datn_meeting" or (po.category_name or "") == MEETING_CATEGORY


def _parse_iso_date(val):
    s = str(val or "").strip()[:10]
    if not _DATE_RE.match(s):
        return None
    try:
        return _dt.strptime(s, "%Y-%m-%d").date()
    except Exception:
        return None


def _normalize_hhmm(val, default="09:00"):
    s = str(val or "").strip()
    if _TIME_RE.match(s):
        return s
    return default


def _resolve_meeting_person_and_project(proj_id_str, sess_user):
    """Resolve (project_code, project_name, lecturer_id, lecturer_name, creator_id, creator_name)."""
    pcode = ""
    pname = ""
    lec_id = ""
    lec_name = ""

    p_uuid = _safe_uuid(proj_id_str)
    if p_uuid:
        proj = db.session.query(Project).filter(Project.id == p_uuid, Project.deleted == False).first()
        if proj:
            pcode = str(proj.code or "")
            pname = str(proj.name or "")
            pes = db.session.query(ProjectEmployee).filter(ProjectEmployee.project_id == proj.id).all()
            for pe in pes:
                rc = str(pe.role_code or "").lower()
                rn = str(pe.role_name or "").lower()
                if rc == "lecturer" or "hướng dẫn" in rn:
                    emp = db.session.query(Employee).filter(Employee.id == pe.employee_id, Employee.deleted == False).first()
                    if emp:
                        lec_id = str(emp.id)
                        lec_name = str(emp.name or "")
                        break
            if not lec_id and proj.author_id:
                emp = db.session.query(Employee).filter(Employee.id == proj.author_id, Employee.deleted == False).first()
                if emp:
                    lec_id = str(emp.id)
                    lec_name = str(emp.name or "")
            if not lec_name and proj.manager:
                lec_name = str(proj.manager)

    sess_uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")
    sess_role = str(sess_user.get("role") or "admin").lower()
    sess_name = str(
        sess_user.get("full_name")
        or sess_user.get("name")
        or sess_user.get("display_name")
        or ("Giảng viên hướng dẫn" if sess_role == "lecturer" else "Quản trị viên")
    )
    if sess_uid:
        uid_uuid = _safe_uuid(sess_uid)
        if uid_uuid:
            emp = db.session.query(Employee).filter(Employee.id == uid_uuid, Employee.deleted == False).first()
            if emp and emp.name:
                sess_name = str(emp.name)

    if not lec_id and sess_role == "lecturer":
        lec_id = sess_uid
        lec_name = sess_name
    elif not lec_id and not lec_name:
        lec_id = sess_uid
        lec_name = sess_name

    return pcode, pname, lec_id, lec_name, sess_uid, sess_name


def _serialize_meeting(po):
    tags = po.tags if isinstance(po.tags, dict) else {}
    raw_rsvps = tags.get("rsvps") if isinstance(tags.get("rsvps"), dict) else {}
    rsvp_list = []
    attending_cnt = 0
    busy_cnt = 0
    for sid_k, rv in raw_rsvps.items():
        if not isinstance(rv, dict):
            continue
        st = str(rv.get("status") or "attending").lower()
        if st == "busy":
            busy_cnt += 1
        else:
            st = "attending"
            attending_cnt += 1
        rsvp_list.append({
            "student_id": str(rv.get("student_id") or sid_k),
            "student_name": str(rv.get("student_name") or "Sinh viên"),
            "student_code": str(rv.get("student_code") or ""),
            "project_id": str(rv.get("project_id") or ""),
            "project_code": str(rv.get("project_code") or ""),
            "status": st,
            "reason": str(rv.get("reason") or ""),
            "responded_at": int(rv.get("responded_at") or 0),
        })
    rsvp_list.sort(key=lambda x: -(x.get("responded_at") or 0))

    raw_min = tags.get("minutes") if isinstance(tags.get("minutes"), dict) else {}
    minutes_obj = {
        "summary": str(raw_min.get("summary") or ""),
        "action_items": str(raw_min.get("action_items") or ""),
        "recorded_by": str(raw_min.get("recorded_by") or ""),
        "recorded_at": int(raw_min.get("recorded_at") or 0),
    }

    return {
        "id": str(po.id),
        "series_id": str(tags.get("series_id") or ""),
        "title": str(tags.get("title") or po.title or "Họp tiến độ đồ án"),
        "meeting_date": str(tags.get("meeting_date") or ""),
        "start_time": str(tags.get("start_time") or "09:00"),
        "end_time": str(tags.get("end_time") or "10:00"),
        "repeat_every_weeks": int(tags.get("repeat_every_weeks") or 0),
        "occurrence_index": int(tags.get("occurrence_index") or 1),
        "occurrence_total": int(tags.get("occurrence_total") or 1),
        "term_id": str(tags.get("term_id") or ""),
        "term_label": str(tags.get("term_label") or ""),
        "scope_type": str(tags.get("scope_type") or "all_guided"),
        "project_id": str(tags.get("project_id") or ""),
        "project_code": str(tags.get("project_code") or ""),
        "project_name": str(tags.get("project_name") or ""),
        "lecturer_id": str(tags.get("lecturer_id") or ""),
        "lecturer_name": str(tags.get("lecturer_name") or po.author_name or "GVHD"),
        "location": str(tags.get("location") or ""),
        "notes": str(tags.get("notes") or po.content or ""),
        "status": str(tags.get("status") or "scheduled"),
        "rsvp_list": rsvp_list,
        "rsvp_summary": {"attending": attending_cnt, "busy": busy_cnt},
        "minutes": minutes_obj,
        "has_minutes": bool(minutes_obj["summary"] or minutes_obj["action_items"]),
        "created_by_id": str(tags.get("created_by_id") or ""),
        "created_by_name": str(tags.get("created_by_name") or po.author_name or ""),
        "created_at": int(tags.get("created_at_ts") or po.created_at or 0),
        "updated_at": int(tags.get("updated_at_ts") or po.updated_at or 0),
    }


def _student_context(stu_uid):
    """Return (proj_id_str, gvhd_id_str, term_id_str) for a student employee."""
    stu_uuid = _safe_uuid(stu_uid)
    if not stu_uuid:
        return "", "", ""
    stu = db.session.query(Employee).filter(Employee.id == stu_uuid, Employee.deleted == False).first()
    if not stu:
        return "", "", ""

    tags = stu.tags if isinstance(stu.tags, dict) else {}
    reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
    pid = ""
    lid = ""
    tid = ""
    if reg and reg.get("status") == "approved":
        pid = str(reg.get("project_id") or "")
        lid = str(reg.get("lecturer_id") or "")
        tid = str(reg.get("term_id") or "")

    if not pid:
        pe = db.session.query(ProjectEmployee).filter(ProjectEmployee.employee_id == stu.id).first()
        if pe and pe.project_id:
            pid = str(pe.project_id)

    if pid and not lid:
        p_uuid = _safe_uuid(pid)
        if p_uuid:
            pes = db.session.query(ProjectEmployee).filter(ProjectEmployee.project_id == p_uuid).all()
            for pe in pes:
                rc = str(pe.role_code or "").lower()
                rn = str(pe.role_name or "").lower()
                if rc == "lecturer" or "hướng dẫn" in rn:
                    lid = str(pe.employee_id)
                    break
            if not lid:
                proj = db.session.query(Project).filter(Project.id == p_uuid, Project.deleted == False).first()
                if proj and proj.author_id:
                    lid = str(proj.author_id)

    return pid, lid, tid


def _lecturer_project_ids(lec_uid):
    lec_uuid = _safe_uuid(lec_uid)
    if not lec_uuid:
        return set()
    pids = set()
    pes = db.session.query(ProjectEmployee).filter(ProjectEmployee.employee_id == lec_uuid).all()
    for pe in pes:
        rc = str(pe.role_code or "").lower()
        rn = str(pe.role_name or "").lower()
        if (rc == "lecturer" or "hướng dẫn" in rn) and pe.project_id:
            pids.add(str(pe.project_id))
    projs = db.session.query(Project).filter(Project.deleted == False, Project.author_id == lec_uuid).all()
    for p in projs:
        pids.add(str(p.id))
    return pids


def meeting_visible_to_user(item, sess_role, sess_uid, stu_ctx=None, lec_proj_ids=None):
    role = str(sess_role or "admin").lower()
    uid = str(sess_uid or "")
    if role == "admin":
        return True
    if role == "lecturer":
        if uid and (item.get("lecturer_id") == uid or item.get("created_by_id") == uid):
            return True
        if item.get("project_id") and lec_proj_ids and item.get("project_id") in lec_proj_ids:
            return True
        return False
    stu_pid, stu_lid, _ = stu_ctx or ("", "", "")
    scope_type = item.get("scope_type") or "all_guided"
    if scope_type == "project":
        return bool(stu_pid and item.get("project_id") == stu_pid)
    if stu_lid and item.get("lecturer_id") == stu_lid:
        return True
    return False


@app.route("/api/v1/datn/meetings", methods=["GET", "POST"])
async def datn_meetings_endpoint(request):
    sess_user = _wr_session_user(request)
    role = str(sess_user.get("role") or "admin").lower()
    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")

    if request.method == "GET":
        req_term_id = str(request.args.get("term_id") or "").strip()
        req_pid = str(request.args.get("project_id") or "").strip()

        rows = (
            db.session.query(Post)
            .filter(Post.deleted == False, Post.category_name == MEETING_CATEGORY)
            .order_by(Post.created_at.desc())
            .limit(1000)
            .all()
        )
        stu_ctx = _student_context(uid) if role == "student" else None
        lec_pids = _lecturer_project_ids(uid) if role == "lecturer" else None

        items = []
        for po in rows:
            if not _is_meeting_post(po):
                continue
            item = _serialize_meeting(po)
            if not meeting_visible_to_user(item, role, uid, stu_ctx=stu_ctx, lec_proj_ids=lec_pids):
                continue
            if req_term_id and item["term_id"] and item["term_id"] != req_term_id:
                continue
            if req_pid and item["scope_type"] == "project" and item["project_id"] != req_pid:
                continue
            items.append(item)

        items.sort(key=lambda x: (x.get("meeting_date") or "", x.get("start_time") or "", x.get("occurrence_index") or 1))
        return json({"error_code": 0, "objects": items, "total": len(items)})

    if role == "student":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Sinh viên không có quyền tạo lịch họp đồ án."
        }, status=403)

    body = _wr_read_body(request)
    title = str(body.get("title") or "").strip()
    if not title:
        return json({"error_code": "PARAM_ERROR", "error_message": "Vui lòng nhập tiêu đề buổi họp."}, status=400)

    start_date_obj = _parse_iso_date(body.get("start_date") or body.get("meeting_date"))
    if not start_date_obj:
        return json({"error_code": "PARAM_ERROR", "error_message": "Ngày bắt đầu không hợp lệ (YYYY-MM-DD)."}, status=400)

    start_time = _normalize_hhmm(body.get("start_time"), "09:00")
    end_time = _normalize_hhmm(body.get("end_time"), "10:00")
    if end_time <= start_time:
        return json({"error_code": "PARAM_ERROR", "error_message": "Giờ kết thúc phải sau giờ bắt đầu."}, status=400)

    try:
        repeat_every_weeks = max(0, min(12, int(body.get("repeat_every_weeks") or 0)))
    except Exception:
        repeat_every_weeks = 0

    try:
        repeat_count = max(1, min(24, int(body.get("repeat_count") or 1)))
    except Exception:
        repeat_count = 1

    until_term_end = bool(body.get("until_term_end"))
    term_id = str(body.get("term_id") or "").strip()
    settings = ensure_terms_seeded(load_system_settings())
    term_obj = find_term_by_id(settings, term_id) if term_id else None
    term_label = ""
    until_date_obj = _parse_iso_date(body.get("until_date"))

    if term_obj:
        term_label = " • ".join([x for x in [str(term_obj.get("cohort") or "").strip(), str(term_obj.get("batch") or "").strip()] if x])
        if until_term_end and not until_date_obj and term_obj.get("end_date"):
            until_date_obj = _parse_iso_date(term_obj.get("end_date"))

    scope_type = str(body.get("scope_type") or "all_guided").strip().lower()
    if scope_type not in ("all_guided", "project"):
        scope_type = "all_guided"
    project_id = str(body.get("project_id") or "").strip() if scope_type == "project" else ""
    if scope_type == "project" and not project_id:
        return json({"error_code": "PARAM_ERROR", "error_message": "Vui lòng chọn đồ án áp dụng."}, status=400)

    pcode, pname, lec_id, lec_name, creator_id, creator_name = _resolve_meeting_person_and_project(project_id, sess_user)
    if body.get("lecturer_id") and role == "admin":
        lec_id = str(body.get("lecturer_id"))
        lec_uuid = _safe_uuid(lec_id)
        if lec_uuid:
            lemp = db.session.query(Employee).filter(Employee.id == lec_uuid, Employee.deleted == False).first()
            if lemp and lemp.name:
                lec_name = str(lemp.name)

    location = str(body.get("location") or "").strip()
    notes = str(body.get("notes") or "").strip()

    dates = []
    if repeat_every_weeks <= 0:
        dates = [start_date_obj]
    elif until_term_end and until_date_obj and until_date_obj >= start_date_obj:
        cur = start_date_obj
        while cur <= until_date_obj and len(dates) < 24:
            dates.append(cur)
            cur = cur + _td(days=7 * repeat_every_weeks)
        if not dates:
            dates = [start_date_obj]
    else:
        for i in range(repeat_count):
            d_i = start_date_obj + _td(days=7 * repeat_every_weeks * i)
            if until_date_obj and d_i > until_date_obj and len(dates) > 0:
                break
            dates.append(d_i)

    series_id = str(_uuid.uuid4()) if len(dates) > 1 else ""
    now_ts = floor(time.time())
    created_posts = []
    occ_total = len(dates)

    for idx, d_obj in enumerate(dates, start=1):
        d_iso = d_obj.strftime("%Y-%m-%d")
        tags = {
            "kind": "datn_meeting",
            "series_id": series_id,
            "title": title,
            "meeting_date": d_iso,
            "start_time": start_time,
            "end_time": end_time,
            "repeat_every_weeks": repeat_every_weeks,
            "occurrence_index": idx,
            "occurrence_total": occ_total,
            "term_id": term_id,
            "term_label": term_label,
            "scope_type": scope_type,
            "project_id": project_id,
            "project_code": pcode,
            "project_name": pname,
            "lecturer_id": lec_id,
            "lecturer_name": lec_name,
            "location": location,
            "notes": notes,
            "status": "scheduled",
            "created_by_id": creator_id,
            "created_by_name": creator_name,
            "created_at_ts": now_ts,
            "updated_at_ts": now_ts,
        }
        code_sfx = str(_uuid.uuid4())[:6].upper()
        po = Post(
            code=f"MTG-{d_obj.strftime('%m%d')}-{code_sfx}",
            title=title if occ_total == 1 else f"{title} ({idx}/{occ_total})",
            content=notes or f"Lịch họp tiến độ {start_time}–{end_time}",
            description=(location or notes or "")[:200],
            category_name=MEETING_CATEGORY,
            author_name=creator_name or lec_name or "GVHD",
            author_employee_id=_safe_uuid(creator_id or lec_id),
            publish_at=now_ts,
            is_feature=False,
            tags=tags,
            tenant_id="default",
        )
        db.session.add(po)
        created_posts.append(po)

    db.session.commit()

    repeat_note = f" (lặp cách {repeat_every_weeks} tuần, {occ_total} buổi)" if occ_total > 1 else ""
    record_activity_log(
        request=request,
        action="CREATE",
        subject="Meeting",
        record_id=str(created_posts[0].id) if created_posts else "",
        project_id=project_id or None,
        summary=f"{creator_name} tạo lịch họp \"{title}\"{repeat_note} từ {dates[0].strftime('%d/%m/%Y')}",
        content_changed={
            "title": title,
            "start_date": dates[0].strftime("%Y-%m-%d"),
            "start_time": start_time,
            "end_time": end_time,
            "repeat_every_weeks": repeat_every_weeks,
            "count": occ_total,
            "scope_type": scope_type,
            "project_code": pcode,
        },
    )

    try:
        import threading
        from application.controllers.api_auth import project_matches_term
        from application.controllers.api_weekly_report import _lookup_project_role_emails
        from application.controllers.mail_helper import send_meeting_scheduled_email, get_smtp_config

        _, _, smtp_acct, smtp_pw = get_smtp_config()
        if smtp_acct and smtp_pw:
            target_pids = []
            if scope_type == "project" and project_id:
                target_pids = [project_id]
            else:
                projs_q = db.session.query(Project).filter(Project.deleted == False).all()
                for prj in projs_q:
                    if prj.status in (0, 4):
                        continue
                    if term_obj and not project_matches_term(prj, term_obj):
                        continue
                    if lec_id:
                        pes_p = db.session.query(ProjectEmployee).filter(ProjectEmployee.project_id == prj.id).all()
                        is_lec_proj = any(
                            (str(pe.employee_id) == lec_id and (str(pe.role_code or "").lower() == "lecturer" or "hướng dẫn" in str(pe.role_name or "").lower()))
                            for pe in pes_p
                        ) or (prj.author_id and str(prj.author_id) == lec_id)
                        if not is_lec_proj:
                            continue
                    target_pids.append(str(prj.id))

            recips = []
            seen_emails = set()
            for tpid in target_pids:
                for s_name, s_email in _lookup_project_role_emails(tpid, "student"):
                    if s_email not in seen_emails:
                        seen_emails.add(s_email)
                        recips.append((s_name, s_email))

            if recips:
                dates_iso_list = [d.strftime("%Y-%m-%d") for d in dates]

                def _send_mtg_mail(targets):
                    for s_name, s_email in targets:
                        try:
                            send_meeting_scheduled_email(
                                recipient_name=s_name or "Sinh viên",
                                recipient_email=s_email,
                                creator_name=creator_name or lec_name or "GVHD",
                                title=title,
                                dates_list=dates_iso_list,
                                start_time=start_time,
                                end_time=end_time,
                                repeat_every_weeks=repeat_every_weeks,
                                location=location,
                                notes=notes,
                                project_code=pcode,
                            )
                        except Exception:
                            pass

                threading.Thread(target=_send_mtg_mail, args=(recips,), daemon=True).start()
    except Exception:
        pass

    return json({
        "error_code": 0,
        "message": f"Đã tạo {occ_total} buổi họp thành công!",
        "count": occ_total,
        "objects": [_serialize_meeting(p) for p in created_posts],
    })


@app.route("/api/v1/datn/meetings/<meeting_id>", methods=["PUT", "DELETE"])
async def datn_meeting_detail_endpoint(request, meeting_id):
    sess_user = _wr_session_user(request)
    role = str(sess_user.get("role") or "admin").lower()
    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")

    if role == "student":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Sinh viên không có quyền chỉnh sửa hoặc xóa lịch họp."
        }, status=403)

    m_uuid = _safe_uuid(meeting_id)
    po = db.session.query(Post).filter(Post.id == m_uuid, Post.deleted == False).first() if m_uuid else None
    if not po or not _is_meeting_post(po):
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy buổi họp."}, status=404)

    tags = dict(po.tags) if isinstance(po.tags, dict) else {}
    if role == "lecturer" and uid:
        if tags.get("lecturer_id") != uid and tags.get("created_by_id") != uid:
            return json({
                "error_code": "FORBIDDEN",
                "error_message": "Bạn chỉ có thể sửa hoặc hủy lịch họp do mình tạo/phụ trách."
            }, status=403)

    now_ts = floor(time.time())

    if request.method == "DELETE":
        scope = str(request.args.get("scope") or "single").strip().lower()
        series_id = str(tags.get("series_id") or "").strip()
        deleted_count = 0

        if scope == "series" and series_id:
            all_rows = db.session.query(Post).filter(Post.deleted == False, Post.category_name == MEETING_CATEGORY).all()
            for row in all_rows:
                rt = row.tags if isinstance(row.tags, dict) else {}
                if str(rt.get("series_id") or "") == series_id:
                    row.deleted = True
                    row.deleted_at = now_ts
                    row.updated_at = now_ts
                    deleted_count += 1
        else:
            po.deleted = True
            po.deleted_at = now_ts
            po.updated_at = now_ts
            deleted_count = 1

        db.session.commit()
        record_activity_log(
            request=request,
            action="DELETE",
            subject="Meeting",
            record_id=str(po.id),
            project_id=tags.get("project_id") or None,
            summary=f"Xóa {deleted_count} buổi họp \"{tags.get('title') or po.title}\"",
        )
        return json({
            "error_code": 0,
            "message": f"Đã xóa {deleted_count} buổi họp.",
            "deleted_count": deleted_count,
        })

    body = _wr_read_body(request)
    apply_series = bool(body.get("apply_to_series")) and bool(tags.get("series_id"))

    new_title = str(body.get("title") if body.get("title") is not None else tags.get("title") or po.title).strip()
    if not new_title:
        return json({"error_code": "PARAM_ERROR", "error_message": "Tiêu đề buổi họp không được trống."}, status=400)

    new_date_obj = _parse_iso_date(body.get("meeting_date") or body.get("start_date") or tags.get("meeting_date"))
    if not new_date_obj:
        return json({"error_code": "PARAM_ERROR", "error_message": "Ngày họp không hợp lệ (YYYY-MM-DD)."}, status=400)

    new_start = _normalize_hhmm(body.get("start_time"), tags.get("start_time") or "09:00")
    new_end = _normalize_hhmm(body.get("end_time"), tags.get("end_time") or "10:00")
    if new_end <= new_start:
        return json({"error_code": "PARAM_ERROR", "error_message": "Giờ kết thúc phải sau giờ bắt đầu."}, status=400)

    new_location = str(body.get("location") if body.get("location") is not None else tags.get("location") or "").strip()
    new_notes = str(body.get("notes") if body.get("notes") is not None else tags.get("notes") or "").strip()
    new_status = str(body.get("status") or tags.get("status") or "scheduled").strip().lower()
    if new_status not in VALID_MEETING_STATUSES:
        new_status = "scheduled"

    target_rows = [po]
    if apply_series:
        sid = str(tags.get("series_id") or "")
        all_rows = db.session.query(Post).filter(Post.deleted == False, Post.category_name == MEETING_CATEGORY).all()
        target_rows = [r for r in all_rows if isinstance(r.tags, dict) and str(r.tags.get("series_id") or "") == sid] or [po]

    for row in target_rows:
        rt = dict(row.tags) if isinstance(row.tags, dict) else {}
        rt["title"] = new_title
        rt["start_time"] = new_start
        rt["end_time"] = new_end
        rt["location"] = new_location
        rt["notes"] = new_notes
        rt["status"] = new_status
        rt["updated_at_ts"] = now_ts
        if str(row.id) == str(po.id):
            rt["meeting_date"] = new_date_obj.strftime("%Y-%m-%d")
        row.title = new_title
        row.content = new_notes or f"Lịch họp tiến độ {new_start}–{new_end}"
        row.description = (new_location or new_notes or "")[:200]
        row.updated_at = now_ts
        row.tags = rt
        flag_modified(row, "tags")

    db.session.commit()
    return json({
        "error_code": 0,
        "message": f"Đã cập nhật {len(target_rows)} buổi họp.",
        "data": _serialize_meeting(po),
        "updated_count": len(target_rows),
    })


@app.route("/api/v1/datn/meetings/<meeting_id>/rsvp", methods=["POST"])
async def datn_meeting_rsvp_endpoint(request, meeting_id):
    sess_user = _wr_session_user(request)
    role = str(sess_user.get("role") or "admin").lower()
    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")

    m_uuid = _safe_uuid(meeting_id)
    po = db.session.query(Post).filter(Post.id == m_uuid, Post.deleted == False).first() if m_uuid else None
    if not po or not _is_meeting_post(po):
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy buổi họp."}, status=404)

    serialized = _serialize_meeting(po)
    if role == "student" and uid:
        stu_ctx = _student_context(uid)
        if not meeting_visible_to_user(serialized, role, uid, stu_ctx=stu_ctx):
            return json({"error_code": "FORBIDDEN", "error_message": "Bạn không nằm trong danh sách tham gia buổi họp này."}, status=403)

    body = _wr_read_body(request)
    rsvp_status = str(body.get("status") or "attending").strip().lower()
    if rsvp_status not in ("attending", "busy"):
        return json({"error_code": "PARAM_ERROR", "error_message": "Trạng thái xác nhận không hợp lệ."}, status=400)

    reason = str(body.get("reason") or "").strip()
    if rsvp_status == "busy" and not reason:
        return json({"error_code": "PARAM_ERROR", "error_message": "Vui lòng nhập lý do khi báo bận / xin đổi lịch."}, status=400)

    stu_id = str(body.get("student_id") or uid or "student_guest")
    stu_name = str(
        sess_user.get("full_name")
        or sess_user.get("name")
        or sess_user.get("display_name")
        or body.get("student_name")
        or "Sinh viên"
    )
    stu_code = str(sess_user.get("employee_no") or "")
    proj_id = ""
    proj_code = serialized.get("project_code") or ""

    emp_uuid = _safe_uuid(stu_id)
    if emp_uuid:
        emp = db.session.query(Employee).filter(Employee.id == emp_uuid, Employee.deleted == False).first()
        if emp:
            stu_name = str(emp.name or stu_name)
            stu_code = str(emp.employee_no or stu_code)
            pid_c, _, _ = _student_context(str(emp.id))
            proj_id = pid_c
            if pid_c and not proj_code:
                p_obj = db.session.query(Project).filter(Project.id == _safe_uuid(pid_c)).first()
                if p_obj and p_obj.code:
                    proj_code = str(p_obj.code)

    now_ts = floor(time.time())
    tags = dict(po.tags) if isinstance(po.tags, dict) else {}
    rsvps = dict(tags.get("rsvps")) if isinstance(tags.get("rsvps"), dict) else {}
    rsvps[stu_id] = {
        "student_id": stu_id,
        "student_name": stu_name,
        "student_code": stu_code,
        "project_id": proj_id,
        "project_code": proj_code,
        "status": rsvp_status,
        "reason": reason if rsvp_status == "busy" else "",
        "responded_at": now_ts,
    }
    tags["rsvps"] = rsvps
    tags["updated_at_ts"] = now_ts
    po.tags = tags
    po.updated_at = now_ts
    flag_modified(po, "tags")
    db.session.commit()

    lbl = "xác nhận tham gia" if rsvp_status == "attending" else f"báo bận ({reason})"
    record_activity_log(
        request=request,
        action="UPDATE",
        subject="Meeting",
        record_id=str(po.id),
        project_id=proj_id or tags.get("project_id") or None,
        summary=f"{stu_name} {lbl} buổi họp \"{tags.get('title') or po.title}\"",
    )

    return json({
        "error_code": 0,
        "message": "Đã xác nhận tham gia buổi họp!" if rsvp_status == "attending" else "Đã gửi báo bận tới GVHD!",
        "data": _serialize_meeting(po),
    })


@app.route("/api/v1/datn/meetings/<meeting_id>/minutes", methods=["POST"])
async def datn_meeting_minutes_endpoint(request, meeting_id):
    sess_user = _wr_session_user(request)
    role = str(sess_user.get("role") or "admin").lower()
    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")

    if role == "student":
        return json({"error_code": "FORBIDDEN", "error_message": "Sinh viên không có quyền ghi biên bản họp."}, status=403)

    m_uuid = _safe_uuid(meeting_id)
    po = db.session.query(Post).filter(Post.id == m_uuid, Post.deleted == False).first() if m_uuid else None
    if not po or not _is_meeting_post(po):
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy buổi họp."}, status=404)

    tags = dict(po.tags) if isinstance(po.tags, dict) else {}
    if role == "lecturer" and uid:
        if tags.get("lecturer_id") != uid and tags.get("created_by_id") != uid:
            return json({"error_code": "FORBIDDEN", "error_message": "Bạn chỉ có thể ghi biên bản cho buổi họp của mình."}, status=403)

    body = _wr_read_body(request)
    summary = str(body.get("summary") or "").strip()
    action_items = str(body.get("action_items") or "").strip()
    mark_completed = bool(body.get("mark_completed", False))

    if not summary and not action_items:
        return json({"error_code": "PARAM_ERROR", "error_message": "Vui lòng nhập nội dung biên bản hoặc việc cần làm cho buổi sau."}, status=400)

    recorder_name = str(
        sess_user.get("full_name")
        or sess_user.get("name")
        or sess_user.get("display_name")
        or tags.get("lecturer_name")
        or "GVHD"
    )
    uid_uuid = _safe_uuid(uid)
    if uid_uuid:
        emp = db.session.query(Employee).filter(Employee.id == uid_uuid, Employee.deleted == False).first()
        if emp and emp.name:
            recorder_name = str(emp.name)

    now_ts = floor(time.time())
    tags["minutes"] = {
        "summary": summary,
        "action_items": action_items,
        "recorded_by": recorder_name,
        "recorded_at": now_ts,
    }
    if mark_completed:
        tags["status"] = "completed"
    tags["updated_at_ts"] = now_ts
    po.tags = tags
    po.updated_at = now_ts
    flag_modified(po, "tags")
    db.session.commit()

    record_activity_log(
        request=request,
        action="UPDATE",
        subject="MeetingMinutes",
        record_id=str(po.id),
        project_id=tags.get("project_id") or None,
        summary=f"{recorder_name} đã lưu biên bản họp \"{tags.get('title') or po.title}\"",
        content_changed={"summary": summary[:300], "action_items": action_items[:300], "mark_completed": mark_completed},
    )

    return json({
        "error_code": 0,
        "message": "Đã lưu biên bản & việc cần làm cho buổi sau!",
        "data": _serialize_meeting(po),
    })

