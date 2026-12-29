# -*- coding: utf-8 -*-
"""PostgreSQL-backed 12-Week Progress Reports API for DATN Tracker.

Stores each (project_id, week) report in the existing `post` table with
category_name='DATN_WEEKLY_REPORT' and tags['kind']='datn_weekly_report',
so reports persist across browsers/devices and automatically trigger live
bell notifications for GVHD, Admin, and Students.
"""

import io
import os
import re
import time
import uuid as _uuid
import ipaddress
from urllib.parse import urlsplit
from datetime import datetime as _dt, timedelta as _td, timezone as _tz
from math import floor
from functools import wraps
import ujson as _ujson
from gatco.response import json, raw as raw_response
from sqlalchemy.orm.attributes import flag_modified
from sqlalchemy import text

from application.server import app
from application.database import db
from application.extensions import auth as _auth_ext
from application.models import Post, Employee, Project, ProjectEmployee
from application.controllers.api_activity_log import record_activity_log
from application.controllers.helpers.access_control import (
    require_login, require_project_access, accessible_project_ids,
)

WEEKLY_REPORT_CATEGORY = "DATN_WEEKLY_REPORT"
VALID_EVAL_STATUSES = ("pending", "passed", "needs_work", "excellent")
_VN_TZ = _tz(_td(hours=7))


def _weekly_transaction(fn):
    @wraps(fn)
    async def wrapped(*args, **kwargs):
        try:
            return await fn(*args, **kwargs)
        finally:
            db.session.rollback()
    return wrapped


def _is_weekly_lock_enabled(settings, term=None):
    if isinstance(term, dict) and "lock_weekly_after_deadline" in term and term.get("lock_weekly_after_deadline") is not None:
        return bool(term.get("lock_weekly_after_deadline"))
    if isinstance(settings, dict) and "lock_weekly_after_deadline" in settings and settings.get("lock_weekly_after_deadline") is not None:
        return bool(settings.get("lock_weekly_after_deadline"))
    return True


def _resolve_week_deadline_info(proj, week, settings=None):
    """Compute GMT+7 start (00:00:00) and deadline (23:59:59) timestamps and lock status for (project, week)."""
    from application.controllers.api_auth import load_system_settings, find_term_for_project, compute_term_weeks
    sett = settings or load_system_settings()
    term = find_term_for_project(sett, proj) if proj else None
    lock_enabled = _is_weekly_lock_enabled(sett, term)
    start_iso = (term.get("start_date") if term else "") or sett.get("term_start_date") or ""
    end_iso = (term.get("end_date") if term else "") or sett.get("term_end_date") or ""
    if not start_iso and proj and getattr(proj, "start_date", None):
        try:
            start_iso = _dt.fromtimestamp(int(proj.start_date), _VN_TZ).date().isoformat()
            if not end_iso:
                end_iso = (_dt.strptime(start_iso, "%Y-%m-%d").date() + _td(days=83)).isoformat()
        except Exception:
            start_iso = ""
    weeks = compute_term_weeks(start_iso, end_iso)
    wk = next((w for w in weeks if int(w.get("week") or 0) == int(week)), None)
    start_ts = 0
    deadline_ts = 0
    wk_start_iso = ""
    wk_end_iso = ""
    if wk:
        wk_start_iso = str(wk.get("start_date") or "")
        wk_end_iso = str(wk.get("end_date") or "")
        if wk_start_iso:
            try:
                sd = _dt.strptime(wk_start_iso, "%Y-%m-%d").date()
                start_ts = int(_dt(sd.year, sd.month, sd.day, 0, 0, 0, tzinfo=_VN_TZ).timestamp())
            except Exception:
                start_ts = 0
        if wk_end_iso:
            try:
                d = _dt.strptime(wk_end_iso, "%Y-%m-%d").date()
                deadline_ts = int(_dt(d.year, d.month, d.day, 23, 59, 59, tzinfo=_VN_TZ).timestamp())
            except Exception:
                deadline_ts = 0
    return {
        "start_date": wk_start_iso,
        "end_date": wk_end_iso,
        "start_ts": start_ts,
        "deadline_ts": deadline_ts,
        "lock_enabled": lock_enabled,
        "term_id": str(term.get("id") or "") if term else "",
    }


def _extract_extension_info(tags):
    if not isinstance(tags, dict):
        return None
    ext_until = int(tags.get("extended_until") or 0)
    ext_hist = tags.get("extension_history") if isinstance(tags.get("extension_history"), list) else []
    if ext_until <= 0 and not ext_hist:
        return None
    return {
        "extended_until": ext_until,
        "extended_until_iso": str(tags.get("extended_until_iso") or ""),
        "reason": str(tags.get("extension_reason") or ""),
        "extended_by_id": str(tags.get("extended_by_id") or ""),
        "extended_by_name": str(tags.get("extended_by_name") or ""),
        "extended_at": int(tags.get("extended_at") or 0),
        "extended_at_iso": str(tags.get("extended_at_iso") or ""),
        "history": ext_hist,
    }


def _parse_extended_until(raw_val):
    """Parse int unix timestamp, YYYY-MM-DD (=> 23:59:59+07:00), or ISO datetime in GMT+7."""
    if raw_val is None or raw_val == "":
        return 0, ""
    if isinstance(raw_val, (int, float)) and not isinstance(raw_val, bool):
        ts = int(raw_val)
        if ts > 0:
            return ts, _dt.fromtimestamp(ts, _VN_TZ).isoformat()
        return 0, ""
    s = str(raw_val).strip()
    if s.isdigit():
        ts = int(s)
        if ts > 0:
            return ts, _dt.fromtimestamp(ts, _VN_TZ).isoformat()
        return 0, ""
    if re.match(r"^\d{4}-\d{2}-\d{2}$", s):
        try:
            d = _dt.strptime(s, "%Y-%m-%d").date()
            dt_vn = _dt(d.year, d.month, d.day, 23, 59, 59, tzinfo=_VN_TZ)
            return int(dt_vn.timestamp()), dt_vn.isoformat()
        except Exception:
            return 0, ""
    try:
        dt_parsed = _dt.fromisoformat(s.replace("Z", "+00:00"))
        if dt_parsed.tzinfo is None:
            dt_parsed = dt_parsed.replace(tzinfo=_VN_TZ)
        else:
            dt_parsed = dt_parsed.astimezone(_VN_TZ)
        return int(dt_parsed.timestamp()), dt_parsed.isoformat()
    except Exception:
        return 0, ""


def _wr_session_user(request):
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


def _wr_read_body(request):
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


def _iso_now():
    return _dt.now(_tz.utc).isoformat()


def _resolve_project_people(proj, fallback_emp=None):
    """Resolve (project_code, project_name, lecturer_id, lecturer_name, student_id, student_name)."""
    pcode = ""
    pname = ""
    lec_id = ""
    lec_name = ""
    stu_id = ""
    stu_name = ""

    if proj:
        pcode = str(proj.code or "")
        pname = str(proj.name or "")
        pes = db.session.query(ProjectEmployee).filter(ProjectEmployee.project_id == proj.id).all()
        emp_ids = [pe.employee_id for pe in pes if pe.employee_id]
        emp_map = {}
        if emp_ids:
            for e in db.session.query(Employee).filter(Employee.id.in_(emp_ids), Employee.deleted == False).all():
                emp_map[str(e.id)] = e
        for pe in pes:
            e = emp_map.get(str(pe.employee_id))
            if not e:
                continue
            rc = str(pe.role_code or "").lower()
            nick = str(e.nick_name or "").lower()
            desc = str(e.description or "").lower()
            is_lec = (rc == "lecturer") or (nick == "lecturer") or ("giảng viên" in desc)
            if is_lec and not lec_id:
                lec_id = str(e.id)
                lec_name = str(e.name or "")
            elif not is_lec and not stu_id:
                stu_id = str(e.id)
                stu_name = str(e.name or "")
        if not lec_name and proj.manager:
            lec_name = str(proj.manager)

    if fallback_emp:
        tags = fallback_emp.tags if isinstance(fallback_emp.tags, dict) else {}
        reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
        nick = str(fallback_emp.nick_name or "").lower()
        desc = str(fallback_emp.description or "").lower()
        is_emp_stu = (nick != "lecturer" and nick != "admin" and "giảng viên" not in desc and "quản trị" not in desc)
        if is_emp_stu:
            if not stu_id:
                stu_id = str(fallback_emp.id)
                stu_name = str(fallback_emp.name or "")
            if reg and reg.get("status") == "approved":
                if not lec_id and reg.get("lecturer_id"):
                    lec_id = str(reg.get("lecturer_id"))
                if not lec_name and reg.get("lecturer_name"):
                    lec_name = str(reg.get("lecturer_name"))
                if not pcode and reg.get("project_code"):
                    pcode = str(reg.get("project_code"))
                if not pname and reg.get("project_name"):
                    pname = str(reg.get("project_name"))

    return pcode, pname, lec_id, lec_name, stu_id, stu_name


def _is_weekly_post(po):
    if not po:
        return False
    tags = po.tags if isinstance(po.tags, dict) else {}
    return str(tags.get("kind") or "").lower() == "datn_weekly_report" or (po.category_name or "") == WEEKLY_REPORT_CATEGORY


def _is_valid_evidence_url(value):
    if not isinstance(value, str):
        return False
    value = value.strip()
    if (not value or len(value) > 2048 or not re.match(r"^https?://", value, re.I)
            or re.search(r"[\\\s\x00-\x1f\x7f]", value)
            or re.search(r"%(?![0-9a-f]{2})", value, re.I)):
        return False
    try:
        parts = urlsplit(value)
        host = parts.hostname
        if not host or "@" in parts.netloc or parts.netloc.endswith(":"):
            return False
        # Accessing port also rejects malformed/out-of-range ports.
        if parts.port is not None and not 1 <= parts.port <= 65535:
            return False
        if ":" in host:
            ipaddress.IPv6Address(host)
        else:
            host = host.encode("idna").decode("ascii")
            if len(host) > 253 or any(
                not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", label, re.I)
                for label in host.split(".")
            ):
                return False
        return True
    except (ValueError, UnicodeError):
        return False


def _weekly_evidence_error(data):
    found = False
    for field, label in (("github", "Mã nguồn"), ("docs", "Tài liệu"), ("video", "Video")):
        value = data.get(field)
        if value is None or (isinstance(value, str) and not value.strip()):
            continue
        if not _is_valid_evidence_url(value):
            return {"error_code": "INVALID_EVIDENCE_URL", "field": field,
                    "error_message": f"Link {label} không hợp lệ. Nhập URL HTTP/HTTPS đầy đủ, tối đa 2.048 ký tự, không chứa khoảng trắng hoặc thông tin đăng nhập."}
        found = True
    if not found:
        return {"error_code": "EVIDENCE_REQUIRED", "field": "github",
                "error_message": "Báo cáo tuần cần ít nhất một link minh chứng hợp lệ: Mã nguồn (Git), Tài liệu hoặc Video demo."}
    return None


def _has_report_body(d):
    if not isinstance(d, dict):
        return False
    return bool(
        str(d.get("goal") or "").strip()
        or str(d.get("result") or "").strip()
        or str(d.get("issues") or "").strip()
        or str(d.get("github") or "").strip()
        or str(d.get("docs") or "").strip()
        or str(d.get("video") or "").strip()
    )


def _snapshot_from_fields(version, goal, result, issues, github, docs, submitted_at_iso, submitted_ts,
                          eval_status="pending", eval_feedback="", eval_lecturer="", evaluated_at="",
                          after_needs_work=False, video=""):
    return {
        "version": int(version),
        "goal": str(goal or "").strip(),
        "result": str(result or "").strip(),
        "issues": str(issues or "").strip(),
        "github": str(github or "").strip(),
        "docs": str(docs or "").strip(),
        "video": str(video or "").strip(),
        "submittedAt": str(submitted_at_iso or ""),
        "submitted_at": int(submitted_ts or 0),
        "evalStatus": str(eval_status or "pending"),
        "evalFeedback": str(eval_feedback or ""),
        "evalLecturer": str(eval_lecturer or ""),
        "evaluatedAt": str(evaluated_at or ""),
        "afterNeedsWork": bool(after_needs_work),
    }


def _same_report_body(snap, goal, result, issues, github, docs, video=""):
    if not isinstance(snap, dict):
        return False
    return (
        str(snap.get("goal") or "").strip() == str(goal or "").strip()
        and str(snap.get("result") or "").strip() == str(result or "").strip()
        and str(snap.get("issues") or "").strip() == str(issues or "").strip()
        and str(snap.get("github") or "").strip() == str(github or "").strip()
        and str(snap.get("docs") or "").strip() == str(docs or "").strip()
        and str(snap.get("video") or "").strip() == str(video or "").strip()
    )


def _serialize_weekly_report(po):
    tags = po.tags if isinstance(po.tags, dict) else {}
    week = int(tags.get("week") or 1)
    eval_status = str(tags.get("evalStatus") or "pending").lower()
    if eval_status not in VALID_EVAL_STATUSES:
        eval_status = "pending"
    revisions = tags.get("revisions") if isinstance(tags.get("revisions"), list) else []
    if not revisions and _has_report_body(tags):
        revisions = [_snapshot_from_fields(
            1,
            tags.get("goal"),
            tags.get("result"),
            tags.get("issues"),
            tags.get("github"),
            tags.get("docs"),
            tags.get("updatedAt") or "",
            tags.get("submitted_at") or po.publish_at or po.created_at or 0,
            eval_status=eval_status,
            eval_feedback=tags.get("evalFeedback") or "",
            eval_lecturer=tags.get("evalLecturer") or "",
            evaluated_at=tags.get("evaluatedAt") or "",
            video=tags.get("video") or "",
        )]
    return {
        "id": str(po.id),
        "project_id": str(tags.get("project_id") or ""),
        "project_code": str(tags.get("project_code") or ""),
        "project_name": str(tags.get("project_name") or ""),
        "week": week,
        "student_id": str(tags.get("student_id") or (po.author_employee_id or "")),
        "student_name": str(tags.get("student_name") or po.author_name or "Sinh viên"),
        "lecturer_id": str(tags.get("lecturer_id") or ""),
        "lecturer_name": str(tags.get("lecturer_name") or ""),
        "goal": str(tags.get("goal") or ""),
        "result": str(tags.get("result") or ""),
        "issues": str(tags.get("issues") or ""),
        "github": str(tags.get("github") or ""),
        "docs": str(tags.get("docs") or ""),
        "video": str(tags.get("video") or ""),
        "updatedAt": str(tags.get("updatedAt") or ""),
        "submitted_at": int(tags.get("submitted_at") or po.publish_at or po.created_at or 0),
        "evalStatus": eval_status,
        "evalLecturer": str(tags.get("evalLecturer") or ""),
        "evalFeedback": str(tags.get("evalFeedback") or ""),
        "evaluatedAt": str(tags.get("evaluatedAt") or ""),
        "evaluated_at": int(tags.get("evaluated_at") or 0),
        "revisions": revisions,
        "revision_count": len(revisions),
        "extension": _extract_extension_info(tags),
        "submitted_under_extension": bool(tags.get("submitted_under_extension")),
    }


def _find_weekly_post(project_id, week):
    pid_str = str(project_id or "").strip()
    wk_int = int(week)
    # These lookups are used by submit/evaluate/extend, including first creation.
    lock_id = _uuid.uuid5(_uuid.NAMESPACE_URL, f"datn-weekly:{pid_str}:{wk_int}").int % (2 ** 63)
    db.session.execute(text('SELECT pg_advisory_xact_lock(:key)'), {'key': lock_id})
    return (
        db.session.query(Post)
        .filter(Post.deleted == False, Post.category_name == WEEKLY_REPORT_CATEGORY,
                Post.tags['project_id'].astext == pid_str, Post.tags['week'].astext == str(wk_int))
        .order_by(Post.updated_at.desc())
        .populate_existing().first()
    )


@app.route("/api/v1/datn/weekly-reports", methods=["GET", "POST"])
@_weekly_transaction
async def datn_weekly_reports_endpoint(request):
    error = require_login(request)
    if error is not None:
        return error
    sess_user = _wr_session_user(request)
    role = str(sess_user.get("role") or "").lower()
    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")
    now_ts = floor(time.time())

    if request.method == "GET":
        req_pid = str(request.args.get("project_id") or "").strip()
        query = (
            db.session.query(Post)
            .filter(Post.deleted == False, Post.category_name == WEEKLY_REPORT_CATEGORY)
        )
        allowed_ids = accessible_project_ids(sess_user)
        if allowed_ids is not None:
            query = query.filter(Post.tags['project_id'].astext.in_(allowed_ids))
        if req_pid:
            query = query.filter(Post.tags['project_id'].astext == req_pid)
        rows = query.order_by(Post.updated_at.desc()).all()
        items = []
        extensions = {}
        for po in rows:
            if not _is_weekly_post(po):
                continue
            po_tags = po.tags if isinstance(po.tags, dict) else {}
            pid_s = str(po_tags.get("project_id") or "")
            wk_s = str(int(po_tags.get("week") or 1))
            if req_pid and pid_s != req_pid:
                continue
            ext_info = _extract_extension_info(po_tags)
            if ext_info and pid_s:
                extensions.setdefault(pid_s, {})[wk_s] = ext_info
            if not _has_report_body(po_tags):
                continue
            items.append(_serialize_weekly_report(po))
        items.sort(key=lambda x: (x["project_id"], x["week"]))
        from application.controllers.api_auth import load_system_settings
        sett = load_system_settings()
        term_locks = {
            str(t.get("id") or ""): _is_weekly_lock_enabled(sett, t)
            for t in (sett.get("terms") or [])
            if isinstance(t, dict) and t.get("id")
        }
        from application.controllers.api_milestone import progress_alerts
        milestone_states = progress_alerts(allowed_ids, req_pid, sett)
        return json({
            "error_code": 0,
            "objects": items,
            "total": len(items),
            "extensions": extensions,
            "milestones": milestone_states,
            "lock_weekly_after_deadline": _is_weekly_lock_enabled(sett),
            "term_locks": term_locks,
            "server_now": now_ts,
        })

    # POST: Student or Admin saves/submits a weekly report
    body = _wr_read_body(request)
    project_id = str(body.get("project_id") or "").strip()
    try:
        week = int(body.get("week") or 0)
    except Exception:
        week = 0

    if week < 1 or week > 24:
        return json({"error_code": "PARAM_ERROR", "error_message": "Số tuần báo cáo không hợp lệ."}, status=400)

    goal = str(body.get("goal") or "").strip()
    result = str(body.get("result") or "").strip()
    issues = str(body.get("issues") or "").strip()
    github = str(body.get("github") or "").strip()
    docs = str(body.get("docs") or "").strip()
    video = str(body.get("video") or "").strip()

    emp_obj = None
    uid_uuid = _safe_uuid(uid)
    if uid_uuid:
        emp_obj = db.session.query(Employee).filter(Employee.id == uid_uuid, Employee.deleted == False).first()

    # Resolve project for student if project_id missing or 'default'
    if (not project_id or project_id == "default") and emp_obj:
        tags = emp_obj.tags if isinstance(emp_obj.tags, dict) else {}
        reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
        if reg and reg.get("status") == "approved" and reg.get("project_id"):
            project_id = str(reg.get("project_id"))
        else:
            pe = db.session.query(ProjectEmployee).filter(ProjectEmployee.employee_id == emp_obj.id).first()
            if pe and pe.project_id:
                project_id = str(pe.project_id)

    if not project_id:
        project_id = "default"

    error = require_project_access(request, project_id)
    if error is not None:
        return error

    proj = None
    p_uuid = _safe_uuid(project_id)
    if p_uuid:
        proj = db.session.query(Project).filter(Project.id == p_uuid, Project.deleted == False).first()

    pcode, pname, lec_id, lec_name, stu_id, stu_name = _resolve_project_people(proj, emp_obj)
    if not stu_name:
        stu_name = (
            sess_user.get("full_name")
            or sess_user.get("name")
            or sess_user.get("display_name")
            or "Sinh viên"
        )
    if not stu_id and role == "student":
        stu_id = uid

    iso_now = _iso_now()
    po = _find_weekly_post(project_id, week)

    # Server-side portal opening & deadline lock checks for Students
    existing_tags = dict(po.tags) if (po and isinstance(po.tags, dict)) else {}
    ext_until = int(existing_tags.get("extended_until") or 0)
    dl_info = _resolve_week_deadline_info(proj, week)
    start_ts = int(dl_info.get("start_ts") or 0)
    deadline_ts = int(dl_info.get("deadline_ts") or 0)
    lock_enabled = bool(dl_info.get("lock_enabled", True))
    submitted_under_extension = False
    if role == "student" and start_ts > 0 and now_ts < start_ts:
        open_str = _dt.fromtimestamp(start_ts, _VN_TZ).strftime("%H:%M %d/%m/%Y")
        return json({
            "error_code": "WEEK_NOT_OPEN",
            "error_message": f"Tuần {week} chưa tới hạn mở cổng nộp. Cổng nộp sẽ mở vào {open_str}.",
            "start_ts": start_ts,
            "server_now": now_ts,
        }, status=403)
    if role == "student" and lock_enabled and deadline_ts > 0 and now_ts > deadline_ts:
        if ext_until <= 0 or now_ts > ext_until:
            dl_str = _dt.fromtimestamp(deadline_ts, _VN_TZ).strftime("%H:%M %d/%m/%Y")
            err_msg = f"Cổng nộp Báo cáo Tuần {week} đã khóa tự động sau hạn ({dl_str})."
            if ext_until > 0:
                ext_str = _dt.fromtimestamp(ext_until, _VN_TZ).strftime("%H:%M %d/%m/%Y")
                err_msg = f"Thời gian gia hạn Tuần {week} (đến {ext_str}) đã hết."
            err_msg += " Vui lòng liên hệ GVHD hoặc Quản trị viên để được gia hạn có lưu vết."
            return json({
                "error_code": "DEADLINE_LOCKED",
                "error_message": err_msg,
                "deadline_ts": deadline_ts,
                "extended_until": ext_until,
                "server_now": now_ts,
            }, status=403)
        submitted_under_extension = True

    if po and str(existing_tags.get("evalStatus") or "pending").lower() in ("passed", "excellent"):
        return json({"error_code": "REPORT_LOCKED", "error_message": "Báo cáo đã được duyệt. Giảng viên cần yêu cầu sửa lại trước khi cập nhật."}, status=409)
    evidence_error = _weekly_evidence_error(body)
    if evidence_error:
        return json(evidence_error, status=400)

    old_wr_snap = None
    is_resubmission = False
    if po:
        tags = dict(po.tags) if isinstance(po.tags, dict) else {}
        prev_eval = str(tags.get("evalStatus") or "pending").lower()
        is_resubmission = (prev_eval == "needs_work")
        had_body = _has_report_body(tags)
        old_wr_snap = {
            "week": week,
            "goal": tags.get("goal") or "",
            "result": tags.get("result") or "",
            "issues": tags.get("issues") or "",
            "github": tags.get("github") or "",
            "docs": tags.get("docs") or "",
            "evalStatus": prev_eval,
        } if had_body else None
        revisions = [dict(r) for r in (tags.get("revisions") or []) if isinstance(r, dict)]
        if not revisions and _has_report_body(tags):
            revisions.append(_snapshot_from_fields(
                1,
                tags.get("goal"),
                tags.get("result"),
                tags.get("issues"),
                tags.get("github"),
                tags.get("docs"),
                tags.get("updatedAt") or "",
                tags.get("submitted_at") or po.publish_at or po.created_at or 0,
                eval_status=prev_eval,
                eval_feedback=tags.get("evalFeedback") or "",
                eval_lecturer=tags.get("evalLecturer") or "",
                evaluated_at=tags.get("evaluatedAt") or "",
                video=tags.get("video") or "",
            ))

        body_changed = not revisions or not _same_report_body(revisions[-1], goal, result, issues, github, docs, video)
        if body_changed or prev_eval == "needs_work":
            next_ver = (int(revisions[-1].get("version") or len(revisions)) + 1) if revisions else 1
            revisions.append(_snapshot_from_fields(
                next_ver, goal, result, issues, github, docs,
                iso_now, now_ts,
                eval_status="pending" if (prev_eval == "needs_work" or next_ver == 1) else prev_eval,
                after_needs_work=(prev_eval == "needs_work"),
                video=video,
            ))
        elif revisions:
            revisions[-1]["submittedAt"] = iso_now
            revisions[-1]["submitted_at"] = now_ts

        # If GVHD previously asked for revision, re-submission moves back to pending so GVHD is notified
        next_eval = "pending" if prev_eval == "needs_work" else prev_eval
        tags.update({
            "kind": "datn_weekly_report",
            "project_id": project_id,
            "project_code": pcode or tags.get("project_code") or "",
            "project_name": pname or tags.get("project_name") or "",
            "week": week,
            "student_id": stu_id or tags.get("student_id") or "",
            "student_name": stu_name or tags.get("student_name") or "Sinh viên",
            "lecturer_id": lec_id or tags.get("lecturer_id") or "",
            "lecturer_name": lec_name or tags.get("lecturer_name") or "",
            "goal": goal,
            "result": result,
            "issues": issues,
            "github": github,
            "docs": docs,
            "video": video,
            "updatedAt": iso_now,
            "submitted_at": now_ts,
            "evalStatus": next_eval,
            "revisions": revisions,
            "submitted_under_extension": submitted_under_extension,
        })
        if deadline_ts:
            tags["original_deadline_ts"] = deadline_ts
        po.title = f"Báo cáo Tuần {week} - {pcode or pname or 'ĐATN'}"
        po.content = result or goal or issues or github or docs or video
        po.description = (result or goal or "")[:200]
        po.author_name = tags["student_name"]
        po.publish_at = now_ts
        po.updated_at = now_ts
        po.tags = tags
        flag_modified(po, "tags")
    else:
        revisions = [
            _snapshot_from_fields(
                1, goal, result, issues, github, docs,
                iso_now, now_ts, eval_status="pending", video=video,
            )
        ]
        tags = {
            "kind": "datn_weekly_report",
            "project_id": project_id,
            "project_code": pcode,
            "project_name": pname,
            "week": week,
            "student_id": stu_id,
            "student_name": stu_name,
            "lecturer_id": lec_id,
            "lecturer_name": lec_name,
            "goal": goal,
            "result": result,
            "issues": issues,
            "github": github,
            "docs": docs,
            "video": video,
            "updatedAt": iso_now,
            "submitted_at": now_ts,
            "evalStatus": "pending",
            "evalLecturer": "",
            "evalFeedback": "",
            "evaluatedAt": "",
            "evaluated_at": 0,
            "revisions": revisions,
            "submitted_under_extension": submitted_under_extension,
            "original_deadline_ts": deadline_ts,
        }
        po = Post(
            code=f"WK{week}-{str(project_id)[:6].upper()}",
            title=f"Báo cáo Tuần {week} - {pcode or pname or 'ĐATN'}",
            content=result or goal or issues or github or docs,
            description=(result or goal or "")[:200],
            category_name=WEEKLY_REPORT_CATEGORY,
            author_name=stu_name,
            author_employee_id=_safe_uuid(stu_id),
            publish_at=now_ts,
            is_feature=False,
            tags=tags,
            tenant_id="default",
        )
        db.session.add(po)

    db.session.commit()

    new_wr_snap = {
        "week": week,
        "project_code": pcode or tags.get("project_code") or "",
        "student_name": tags.get("student_name") or stu_name,
        "goal": goal,
        "result": result,
        "issues": issues,
        "github": github,
        "docs": docs,
        "evalStatus": tags.get("evalStatus") or "pending",
    }
    wr_summary = (
        f"{tags.get('student_name') or stu_name} {'nộp lại' if is_resubmission else ('cập nhật' if old_wr_snap else 'nộp mới')} Báo cáo Tuần {week}"
        + (f" ({pcode})" if pcode else "")
    )
    record_activity_log(
        request=request,
        action='SUBMIT',
        subject='WeeklyReport',
        record_id=str(po.id),
        project_id=project_id,
        summary=wr_summary,
        content=old_wr_snap if old_wr_snap is not None else new_wr_snap,
        content_changed=new_wr_snap,
    )

    try:
        import threading
        from application.controllers.mail_helper import send_weekly_report_submitted_email, get_smtp_config
        _, _, smtp_acct, smtp_pw = get_smtp_config()
        if smtp_acct and smtp_pw:
            target_lec_id = tags.get("lecturer_id") or lec_id
            lec_emails = _lookup_project_role_emails(project_id, "lecturer", fallback_emp_id=target_lec_id)
            if lec_emails:
                def _send_sub_mail(recips):
                    for r_name, r_email in recips:
                        try:
                            send_weekly_report_submitted_email(
                                lecturer_name=r_name or tags.get("lecturer_name") or "Thầy/Cô",
                                lecturer_email=r_email,
                                student_name=tags.get("student_name") or stu_name,
                                week=week,
                                project_code=pcode or tags.get("project_code") or "",
                                project_name=pname or tags.get("project_name") or "",
                                goal=goal,
                                result=result,
                                is_resubmission=is_resubmission,
                            )
                        except Exception:
                            pass
                threading.Thread(target=_send_sub_mail, args=(lec_emails,), daemon=True).start()
    except Exception:
        pass

    return json({
        "error_code": 0,
        "message": f"Đã gửi & lưu báo cáo Tuần {week} thành công!",
        "data": _serialize_weekly_report(po),
    })


def _lookup_project_role_emails(project_id, target_role="student", fallback_emp_id=""):
    """Resolve list of unique (name, email) for student or lecturer members of a project."""
    seen = set()
    results = []

    def _add_emp(emp):
        if not emp or getattr(emp, "deleted", False):
            return
        em = str(getattr(emp, "email", None) or getattr(emp, "other_email", None) or "").strip().lower()
        if not em or "@" not in em or em in seen:
            return
        seen.add(em)
        results.append((str(emp.name or ""), em))

    p_uuid = _safe_uuid(project_id)
    if p_uuid:
        pes = db.session.query(ProjectEmployee).filter(ProjectEmployee.project_id == p_uuid).all()
        emp_ids = [pe.employee_id for pe in pes if pe.employee_id]
        emp_map = {}
        if emp_ids:
            for e in db.session.query(Employee).filter(Employee.id.in_(emp_ids), Employee.deleted == False).all():
                emp_map[str(e.id)] = e
        for pe in pes:
            e = emp_map.get(str(pe.employee_id))
            if not e:
                continue
            rc = str(pe.role_code or "").lower()
            rn = str(pe.role_name or "").lower()
            nick = str(e.nick_name or "").lower()
            desc = str(e.description or "").lower()
            is_lec = (rc == "lecturer") or ("hướng dẫn" in rn) or (nick == "lecturer") or ("giảng viên" in desc)
            if (target_role == "lecturer" and is_lec) or (target_role == "student" and not is_lec):
                _add_emp(e)

    if not results and fallback_emp_id:
        fb_uuid = _safe_uuid(fallback_emp_id)
        if fb_uuid:
            _add_emp(db.session.query(Employee).filter(Employee.id == fb_uuid, Employee.deleted == False).first())

    return results


@app.route("/api/v1/datn/weekly-reports/evaluate", methods=["POST"])
@_weekly_transaction
async def datn_weekly_report_evaluate(request):
    error = require_login(request)
    if error is not None:
        return error
    sess_user = _wr_session_user(request)
    role = str(sess_user.get("role") or "").lower()
    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")
    if role == "student":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Sinh viên không có quyền đánh giá hoặc phê duyệt báo cáo tuần."
        }, status=403)

    body = _wr_read_body(request)
    project_id = str(body.get("project_id") or "").strip() or "default"
    error = require_project_access(request, project_id)
    if error is not None:
        return error
    try:
        week = int(body.get("week") or 0)
    except Exception:
        week = 0
    if week < 1 or week > 24:
        return json({"error_code": "PARAM_ERROR", "error_message": "Số tuần báo cáo không hợp lệ."}, status=400)

    eval_status = str(body.get("evalStatus") or body.get("eval_status") or "pending").strip().lower()
    if eval_status not in VALID_EVAL_STATUSES:
        eval_status = "pending"
    eval_feedback = str(body.get("evalFeedback") or body.get("eval_feedback") or "").strip()
    if eval_status == "needs_work" and not eval_feedback:
        return json({"error_code": "PARAM_ERROR", "error_message": "Vui lòng nhập nhận xét khi yêu cầu sửa báo cáo."}, status=400)
    submitted = _find_weekly_post(project_id, week)
    if submitted is None or not _has_report_body(submitted.tags):
        return json({"error_code": "NO_SUBMISSION", "error_message": "Sinh viên chưa nộp báo cáo tuần này."}, status=409)
    if eval_status in ("passed", "excellent"):
        evidence_error = _weekly_evidence_error(submitted.tags)
        if evidence_error:
            return json(evidence_error, status=400)
    eval_lecturer = str(body.get("evalLecturer") or body.get("eval_lecturer") or "").strip()

    if not eval_lecturer:
        eval_lecturer = (
            sess_user.get("full_name")
            or sess_user.get("name")
            or sess_user.get("display_name")
            or "Giảng viên hướng dẫn"
        )
        uid_uuid = _safe_uuid(uid)
        if uid_uuid:
            emp = db.session.query(Employee).filter(Employee.id == uid_uuid, Employee.deleted == False).first()
            if emp and emp.name:
                eval_lecturer = emp.name

    now_ts = floor(time.time())
    iso_now = _iso_now()
    proj = None
    p_uuid = _safe_uuid(project_id)
    if p_uuid:
        proj = db.session.query(Project).filter(Project.id == p_uuid, Project.deleted == False).first()
    pcode, pname, lec_id, lec_name, stu_id, stu_name = _resolve_project_people(proj, None)

    po = _find_weekly_post(project_id, week)
    old_eval_snap = None
    if po:
        tags = dict(po.tags) if isinstance(po.tags, dict) else {}
        old_eval_snap = {
            "week": week,
            "evalStatus": tags.get("evalStatus") or "pending",
            "evalFeedback": tags.get("evalFeedback") or "",
            "evalLecturer": tags.get("evalLecturer") or "",
        }
        revisions = [dict(r) for r in (tags.get("revisions") or []) if isinstance(r, dict)]
        if not revisions and _has_report_body(tags):
            revisions.append(_snapshot_from_fields(
                1,
                tags.get("goal"),
                tags.get("result"),
                tags.get("issues"),
                tags.get("github"),
                tags.get("docs"),
                tags.get("updatedAt") or "",
                tags.get("submitted_at") or po.publish_at or po.created_at or 0,
            ))
        if revisions:
            revisions[-1]["evalStatus"] = eval_status
            revisions[-1]["evalLecturer"] = eval_lecturer
            revisions[-1]["evalFeedback"] = eval_feedback
            revisions[-1]["evaluatedAt"] = iso_now
        tags.update({
            "kind": "datn_weekly_report",
            "project_id": project_id,
            "project_code": pcode or tags.get("project_code") or "",
            "project_name": pname or tags.get("project_name") or "",
            "week": week,
            "student_id": stu_id or tags.get("student_id") or "",
            "student_name": stu_name or tags.get("student_name") or "Sinh viên",
            "lecturer_id": lec_id or tags.get("lecturer_id") or (uid if role == "lecturer" else ""),
            "lecturer_name": lec_name or tags.get("lecturer_name") or eval_lecturer,
            "evalStatus": eval_status,
            "evalLecturer": eval_lecturer,
            "evalFeedback": eval_feedback,
            "evaluatedAt": iso_now,
            "evaluated_at": now_ts,
            "revisions": revisions,
        })
        po.updated_at = now_ts
        po.tags = tags
        flag_modified(po, "tags")
    else:
        tags = {
            "kind": "datn_weekly_report",
            "project_id": project_id,
            "project_code": pcode,
            "project_name": pname,
            "week": week,
            "student_id": stu_id,
            "student_name": stu_name or "Sinh viên",
            "lecturer_id": lec_id or (uid if role == "lecturer" else ""),
            "lecturer_name": lec_name or eval_lecturer,
            "goal": str(body.get("goal") or "").strip(),
            "result": str(body.get("result") or "").strip(),
            "issues": str(body.get("issues") or "").strip(),
            "github": str(body.get("github") or "").strip(),
            "docs": str(body.get("docs") or "").strip(),
            "updatedAt": str(body.get("updatedAt") or ""),
            "submitted_at": 0,
            "evalStatus": eval_status,
            "evalLecturer": eval_lecturer,
            "evalFeedback": eval_feedback,
            "evaluatedAt": iso_now,
            "evaluated_at": now_ts,
        }
        po = Post(
            code=f"WK{week}-{str(project_id)[:6].upper()}",
            title=f"Báo cáo Tuần {week} - {pcode or pname or 'ĐATN'}",
            content=eval_feedback or f"Đánh giá tuần {week}",
            description=(eval_feedback or "")[:200],
            category_name=WEEKLY_REPORT_CATEGORY,
            author_name=stu_name or "Sinh viên",
            author_employee_id=_safe_uuid(stu_id),
            publish_at=now_ts,
            is_feature=False,
            tags=tags,
            tenant_id="default",
        )
        db.session.add(po)

    db.session.commit()

    eval_lbl_map = {"passed": "Đạt yêu cầu", "excellent": "Xuất sắc", "needs_work": "Yêu cầu báo cáo lại", "pending": "Chờ duyệt"}
    record_activity_log(
        request=request,
        action='EVALUATE',
        subject='WeeklyReport',
        record_id=str(po.id),
        project_id=project_id,
        summary=f"{eval_lecturer} đánh giá Tuần {week}: {eval_lbl_map.get(eval_status, eval_status)}" + (f" ({pcode})" if pcode else ""),
        content=old_eval_snap if old_eval_snap is not None else {"week": week, "evalStatus": "pending"},
        content_changed={
            "week": week,
            "project_code": pcode or tags.get("project_code") or "",
            "student_name": tags.get("student_name") or stu_name,
            "evalStatus": eval_status,
            "evalLecturer": eval_lecturer,
            "evalFeedback": eval_feedback,
        },
    )

    try:
        if eval_status in ("passed", "excellent", "needs_work") or eval_feedback:
            import threading
            from application.controllers.mail_helper import send_weekly_report_evaluated_email, get_smtp_config
            _, _, smtp_acct, smtp_pw = get_smtp_config()
            if smtp_acct and smtp_pw:
                target_stu_id = tags.get("student_id") or stu_id
                stu_emails = _lookup_project_role_emails(project_id, "student", fallback_emp_id=target_stu_id)
                if stu_emails:
                    def _send_eval_mail(recips):
                        for s_name, s_email in recips:
                            try:
                                send_weekly_report_evaluated_email(
                                    student_name=s_name or tags.get("student_name") or "Sinh viên",
                                    student_email=s_email,
                                    lecturer_name=eval_lecturer,
                                    week=week,
                                    eval_status=eval_status,
                                    eval_feedback=eval_feedback,
                                    project_code=pcode or tags.get("project_code") or "",
                                    project_name=pname or tags.get("project_name") or "",
                                )
                            except Exception:
                                pass
                    threading.Thread(target=_send_eval_mail, args=(stu_emails,), daemon=True).start()
    except Exception:
        pass

    return json({
        "error_code": 0,
        "message": f"Đã lưu đánh giá & phê duyệt Tuần {week} thành công!",
        "data": _serialize_weekly_report(po),
    })


@app.route("/api/v1/datn/weekly-reports/extend", methods=["POST"])
@_weekly_transaction
async def datn_weekly_reports_extend_endpoint(request):
    error = require_login(request)
    if error is not None:
        return error
    sess_user = _wr_session_user(request)
    role = str(sess_user.get("role") or "").lower()
    if role not in ("lecturer", "admin"):
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Chỉ Giảng viên hướng dẫn hoặc Quản trị viên mới có quyền gia hạn nộp báo cáo tuần."
        }, status=403)

    body = _wr_read_body(request)
    project_id = str(body.get("project_id") or "").strip()
    try:
        week = int(body.get("week") or 0)
    except Exception:
        week = 0

    if not project_id or project_id == "default":
        return json({"error_code": "PARAM_ERROR", "error_message": "Thiếu mã đề tài cần gia hạn."}, status=400)
    if week < 1 or week > 24:
        return json({"error_code": "PARAM_ERROR", "error_message": "Số tuần báo cáo không hợp lệ."}, status=400)

    error = require_project_access(request, project_id)
    if error is not None:
        return error

    revoke = bool(body.get("revoke"))
    reason = str(body.get("reason") or "").strip()
    now_ts = floor(time.time())
    iso_now = _iso_now()
    ext_ts = 0
    ext_iso = ""

    if not revoke:
        if not reason:
            return json({
                "error_code": "PARAM_ERROR",
                "error_message": "Vui lòng nhập lý do gia hạn để hệ thống lưu vết kiểm toán."
            }, status=400)
        ext_ts, ext_iso = _parse_extended_until(body.get("extended_until"))
        if ext_ts <= 0:
            return json({
                "error_code": "PARAM_ERROR",
                "error_message": "Thời hạn gia hạn không hợp lệ. Vui lòng chọn ngày/giờ hợp lệ."
            }, status=400)
        if ext_ts <= now_ts:
            return json({
                "error_code": "PARAM_ERROR",
                "error_message": "Thời hạn gia hạn phải lớn hơn thời điểm hiện tại."
            }, status=400)

    proj = None
    p_uuid = _safe_uuid(project_id)
    if p_uuid:
        proj = db.session.query(Project).filter(Project.id == p_uuid, Project.deleted == False).first()
    if not proj:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy đề tài."}, status=404)

    pcode, pname, lec_id, lec_name, stu_id, stu_name = _resolve_project_people(proj)
    dl_info = _resolve_week_deadline_info(proj, week)
    deadline_ts = int(dl_info.get("deadline_ts") or 0)

    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")
    actor_name = str(
        sess_user.get("full_name")
        or sess_user.get("name")
        or sess_user.get("display_name")
        or lec_name
        or "Giảng viên"
    ).strip()

    po = _find_weekly_post(project_id, week)
    old_ext_snap = None
    if po:
        tags = dict(po.tags) if isinstance(po.tags, dict) else {}
        if tags.get("extended_until") or tags.get("extension_reason"):
            old_ext_snap = {
                "extended_until": int(tags.get("extended_until") or 0),
                "extended_until_iso": tags.get("extended_until_iso") or "",
                "reason": tags.get("extension_reason") or "",
                "extended_by_name": tags.get("extended_by_name") or "",
            }
    else:
        tags = {
            "kind": "datn_weekly_report",
            "project_id": project_id,
            "project_code": pcode,
            "project_name": pname,
            "week": week,
            "student_id": stu_id,
            "student_name": stu_name or "Sinh viên",
            "lecturer_id": lec_id,
            "lecturer_name": lec_name,
            "goal": "",
            "result": "",
            "issues": "",
            "github": "",
            "docs": "",
            "video": "",
            "updatedAt": "",
            "submitted_at": 0,
            "evalStatus": "pending",
            "evalLecturer": "",
            "evalFeedback": "",
            "evaluatedAt": "",
            "evaluated_at": 0,
            "revisions": [],
        }

    ext_history = [dict(x) for x in (tags.get("extension_history") or []) if isinstance(x, dict)]
    ext_history.append({
        "action": "revoke" if revoke else "grant",
        "extended_until": 0 if revoke else ext_ts,
        "extended_until_iso": "" if revoke else ext_iso,
        "reason": reason or ("Hủy gia hạn" if revoke else ""),
        "by_id": uid,
        "by_name": actor_name,
        "by_role": role,
        "at": now_ts,
        "at_iso": iso_now,
        "original_deadline_ts": deadline_ts,
    })

    tags.update({
        "extended_until": 0 if revoke else ext_ts,
        "extended_until_iso": "" if revoke else ext_iso,
        "extension_reason": reason if not revoke else (reason or "Đã thu hồi gia hạn"),
        "extended_by_id": uid,
        "extended_by_name": actor_name,
        "extended_at": now_ts,
        "extended_at_iso": iso_now,
        "extension_history": ext_history,
        "original_deadline_ts": deadline_ts,
    })

    if po:
        po.tags = tags
        po.updated_at = now_ts
        flag_modified(po, "tags")
    else:
        po = Post(
            code=f"WK{week}-{str(project_id)[:6].upper()}",
            title=f"Báo cáo Tuần {week} - {pcode or pname or 'ĐATN'}",
            content="",
            description="",
            category_name=WEEKLY_REPORT_CATEGORY,
            author_name=stu_name or "Sinh viên",
            author_employee_id=_safe_uuid(stu_id),
            publish_at=0,
            is_feature=False,
            tags=tags,
            tenant_id="default",
        )
        po.updated_at = now_ts
        db.session.add(po)

    db.session.commit()

    ext_info = _extract_extension_info(tags)
    ext_disp = _dt.fromtimestamp(ext_ts, _VN_TZ).strftime("%H:%M %d/%m/%Y") if ext_ts > 0 else ""
    new_ext_snap = {
        "action": "revoke" if revoke else "grant",
        "week": week,
        "project_code": pcode,
        "student_name": stu_name or tags.get("student_name") or "",
        "extended_until": 0 if revoke else ext_ts,
        "extended_until_display": ext_disp,
        "reason": reason or ("Thu hồi gia hạn" if revoke else ""),
        "extended_by_name": actor_name,
    }
    act_summary = (
        f"{actor_name} đã thu hồi gia hạn nộp Báo cáo Tuần {week} ({pcode or pname})"
        if revoke else
        f"{actor_name} gia hạn nộp Báo cáo Tuần {week} ({pcode or pname}) đến {ext_disp} — Lý do: {reason}"
    )
    record_activity_log(
        request=request,
        action="UPDATE",
        subject="WeeklyReportExtension",
        record_id=str(po.id),
        project_id=project_id,
        summary=act_summary,
        content=old_ext_snap,
        content_changed=new_ext_snap,
    )

    msg = (
        f"Đã thu hồi gia hạn Tuần {week}."
        if revoke else
        f"Đã gia hạn nộp Báo cáo Tuần {week} đến {ext_disp} và lưu vết lịch sử!"
    )
    return json({
        "error_code": 0,
        "message": msg,
        "project_id": project_id,
        "week": week,
        "extension": ext_info,
    })


def _ascii_slug(text, fallback="all"):
    try:
        import unidecode
        raw = unidecode.unidecode(str(text or ""))
    except Exception:
        raw = str(text or "")
    cleaned = re.sub(r"[^A-Za-z0-9]+", "_", raw).strip("_")
    return cleaned[:40] or fallback


def _build_progress_excel(rows, term_label, filter_label, exporter_name):
    import xlsxwriter

    output = io.BytesIO()
    wb = xlsxwriter.Workbook(output, {"in_memory": True})

    # Formats
    title_fmt = wb.add_format({"font_name": "Calibri", "font_size": 15, "bold": True, "font_color": "#0F3D6E"})
    sub_fmt = wb.add_format({"font_name": "Calibri", "font_size": 10.5, "italic": True, "font_color": "#475569"})
    head_fmt = wb.add_format({
        "font_name": "Calibri", "font_size": 10.5, "bold": True,
        "font_color": "#FFFFFF", "bg_color": "#1E4E79",
        "align": "center", "valign": "vcenter", "border": 1, "text_wrap": True,
    })
    cell_c = wb.add_format({"font_name": "Calibri", "font_size": 10.5, "align": "center", "valign": "vcenter", "border": 1})
    cell_l = wb.add_format({"font_name": "Calibri", "font_size": 10.5, "align": "left", "valign": "vcenter", "border": 1, "text_wrap": True})
    pct_fmt = wb.add_format({"font_name": "Calibri", "font_size": 10.5, "bold": True, "num_format": "0%", "align": "center", "valign": "vcenter", "border": 1})
    sum_lbl_fmt = wb.add_format({"font_name": "Calibri", "font_size": 10.5, "bold": True, "bg_color": "#EFF6FF", "font_color": "#1E3A8A", "align": "center", "valign": "vcenter", "border": 1})
    sum_num_fmt = wb.add_format({"font_name": "Calibri", "font_size": 10.5, "bold": True, "bg_color": "#EFF6FF", "font_color": "#1E3A8A", "align": "center", "valign": "vcenter", "border": 1})
    sum_pct_fmt = wb.add_format({"font_name": "Calibri", "font_size": 10.5, "bold": True, "bg_color": "#EFF6FF", "font_color": "#1E3A8A", "num_format": "0%", "align": "center", "valign": "vcenter", "border": 1})

    st_done_fmt = wb.add_format({"font_name": "Calibri", "font_size": 10, "bold": True, "bg_color": "#ECFDF5", "font_color": "#065F46", "align": "center", "valign": "vcenter", "border": 1})
    st_pend_fmt = wb.add_format({"font_name": "Calibri", "font_size": 10, "bold": True, "bg_color": "#EFF6FF", "font_color": "#1D4ED8", "align": "center", "valign": "vcenter", "border": 1})
    st_nw_fmt = wb.add_format({"font_name": "Calibri", "font_size": 10, "bold": True, "bg_color": "#FFFBEB", "font_color": "#B45309", "align": "center", "valign": "vcenter", "border": 1})
    st_late_fmt = wb.add_format({"font_name": "Calibri", "font_size": 10, "bold": True, "bg_color": "#FEF2F2", "font_color": "#B91C1C", "align": "center", "valign": "vcenter", "border": 1})
    st_todo_fmt = wb.add_format({"font_name": "Calibri", "font_size": 10, "font_color": "#64748B", "align": "center", "valign": "vcenter", "border": 1})

    now_str = _dt.now(_VN_TZ).strftime("%H:%M %d/%m/%Y")

    # ==================== SHEET 1: TONG HOP TIEN DO ====================
    ws1 = wb.add_worksheet("Tiến độ Đề tài")
    ws1.write(0, 0, "BÁO CÁO TIẾN ĐỘ ĐỒ ÁN TỐT NGHIỆP", title_fmt)
    ws1.write(1, 0, f"Đợt: {term_label}  |  Bộ lọc: {filter_label}  |  Người xuất: {exporter_name}  |  Thời gian: {now_str} (GMT+7)", sub_fmt)

    h1 = [
        "STT", "Mã đề tài", "Tên đề tài", "Khóa / Đợt", "Sinh viên (MSSV)",
        "Lớp", "GVHD", "Đã nộp (tuần)", "Đạt / Xuất sắc", "Chờ duyệt",
        "Cần sửa", "Quá hạn chưa nộp", "Nộp muộn", "Tiến độ đạt (%)", "Trạng thái"
    ]
    widths1 = [6, 13, 38, 16, 28, 15, 22, 13, 14, 11, 10, 16, 11, 15, 22]
    for ci, htxt in enumerate(h1):
        ws1.write(3, ci, htxt, head_fmt)
        ws1.set_column(ci, ci, widths1[ci])
    ws1.set_row(3, 28)
    ws1.freeze_panes(4, 3)

    if rows:
        for idx, r in enumerate(rows, start=1):
            ri = 3 + idx
            ws1.set_row(ri, 22)
            ws1.write(ri, 0, idx, cell_c)
            ws1.write(ri, 1, r["code"], cell_c)
            ws1.write(ri, 2, r["name"], cell_l)
            ws1.write(ri, 3, r["term_label"], cell_c)
            ws1.write(ri, 4, r["students"], cell_l)
            ws1.write(ri, 5, r["classes"], cell_c)
            ws1.write(ri, 6, r["lecturer"], cell_l)
            ws1.write(ri, 7, r["sub_cnt"], cell_c)
            ws1.write(ri, 8, r["approved_cnt"], cell_c)
            ws1.write(ri, 9, r["pending_cnt"], cell_c)
            ws1.write(ri, 10, r["needs_work_cnt"], cell_c)
            ws1.write(ri, 11, r["missing_overdue_cnt"], cell_c)
            ws1.write(ri, 12, r["late_cnt"], cell_c)
            ws1.write(ri, 13, r["pct"] / 100.0, pct_fmt)

            st_fmt = st_todo_fmt
            if r["status_key"] == "done":
                st_fmt = st_done_fmt
            elif r["status_key"] == "pending":
                st_fmt = st_pend_fmt
            elif r["status_key"] == "needs_work":
                st_fmt = st_nw_fmt
            elif r["status_key"] == "overdue":
                st_fmt = st_late_fmt
            ws1.write(ri, 14, r["status_text"], st_fmt)

        sum_row = 4 + len(rows)
        ws1.set_row(sum_row, 24)
        ws1.merge_range(sum_row, 0, sum_row, 6, f"TỔNG CỘNG / TRUNG BÌNH ({len(rows)} đề tài)", sum_lbl_fmt)
        first_r = 5
        last_r = 4 + len(rows)
        for col_idx, col_let in [(7, "H"), (8, "I"), (9, "J"), (10, "K"), (11, "L"), (12, "M")]:
            ws1.write_formula(sum_row, col_idx, f"=SUM({col_let}{first_r}:{col_let}{last_r})", sum_num_fmt)
        ws1.write_formula(sum_row, 13, f"=AVERAGE(N{first_r}:N{last_r})", sum_pct_fmt)
        ws1.write(sum_row, 14, "", sum_lbl_fmt)
        ws1.autofilter(3, 0, 3 + len(rows), len(h1) - 1)
    else:
        ws1.merge_range(4, 0, 4, len(h1) - 1, "Không có đồ án nào phù hợp bộ lọc hiện tại.", cell_c)

    # ==================== SHEET 2: CHI TIET 12 TUAN ====================
    ws2 = wb.add_worksheet("Chi tiết 12 Tuần")
    ws2.write(0, 0, "MA TRẬN THEO DÕI 12 TUẦN BÁO CÁO ĐATN", title_fmt)
    ws2.write(1, 0, f"Đợt: {term_label}  |  Xuất lúc: {now_str} (GMT+7)", sub_fmt)

    h2 = ["STT", "Mã đề tài", "Sinh viên", "GVHD"] + [f"Tuần {w}" for w in range(1, 13)] + ["Tổng đạt"]
    widths2 = [6, 13, 26, 22] + [13] * 12 + [12]
    for ci, htxt in enumerate(h2):
        ws2.write(3, ci, htxt, head_fmt)
        ws2.set_column(ci, ci, widths2[ci])
    ws2.set_row(3, 26)
    ws2.freeze_panes(4, 4)

    for idx, r in enumerate(rows, start=1):
        ri = 3 + idx
        ws2.set_row(ri, 22)
        ws2.write(ri, 0, idx, cell_c)
        ws2.write(ri, 1, r["code"], cell_c)
        ws2.write(ri, 2, r["students"], cell_l)
        ws2.write(ri, 3, r["lecturer"], cell_l)
        for w_idx, w_cell in enumerate(r["week_cells"], start=4):
            w_st = w_cell["status"]
            w_fmt = st_todo_fmt
            if w_st in ("passed", "excellent"):
                w_fmt = st_done_fmt
            elif w_st == "pending":
                w_fmt = st_pend_fmt
            elif w_st == "needs_work":
                w_fmt = st_nw_fmt
            elif w_st == "overdue":
                w_fmt = st_late_fmt
            ws2.write(ri, w_idx, w_cell["label"], w_fmt)
        ws2.write(ri, 16, f"{r['approved_cnt']}/{r['total_weeks']}", cell_c)

    if rows:
        ws2.autofilter(3, 0, 3 + len(rows), len(h2) - 1)

    wb.close()
    output.seek(0)
    return output.getvalue()


def _collect_progress_rows(sess_user, req_term_id="", req_proj_id="", status_filter="all", traffic_filter="", review_mode=False):
    from application.controllers.api_auth import (
        load_system_settings,
        ensure_terms_seeded,
        find_term_by_id,
        find_term_for_project,
        compute_term_weeks,
        project_matches_term,
    )

    role = str((sess_user or {}).get("role") or "admin").lower()
    uid = str((sess_user or {}).get("employee_id") or (sess_user or {}).get("id") or "")

    settings = ensure_terms_seeded(load_system_settings())
    active_term = find_term_by_id(settings, req_term_id) if req_term_id else None
    colors = {v for v in (traffic_filter or status_filter).split(",") if v in ("red", "yellow", "green", "gray")}
    review_mode = review_mode or bool(colors)

    project_query = db.session.query(Project).filter(Project.deleted == False)
    allowed_ids = accessible_project_ids(sess_user)
    if allowed_ids is not None:
        project_query = project_query.filter(Project.id.in_(allowed_ids))
    all_projs = project_query.all()
    all_emps = db.session.query(Employee).filter(Employee.deleted == False).all()
    emp_map = {str(e.id): e for e in all_emps}

    all_pes = db.session.query(ProjectEmployee).all()
    pes_by_proj = {}
    for pe in all_pes:
        if pe.project_id:
            pes_by_proj.setdefault(str(pe.project_id), []).append(pe)

    wr_posts = (
        db.session.query(Post)
        .filter(Post.deleted == False, Post.category_name == WEEKLY_REPORT_CATEGORY)
        .order_by(Post.updated_at.desc())
        .all()
    )
    reports_by_proj = {}
    for po in wr_posts:
        if not _is_weekly_post(po):
            continue
        item = _serialize_weekly_report(po)
        pid = item.get("project_id") or ""
        wk = int(item.get("week") or 0)
        if pid and wk >= 1:
            reports_by_proj.setdefault(pid, {}).setdefault(wk, item)

    lec_name_self = ""
    if role == "lecturer" and uid:
        e_self = emp_map.get(uid)
        lec_name_self = (e_self.name if e_self else (sess_user.get("name") or sess_user.get("display_name") or "")).strip().lower()

    now_ts = int(_dt.now(_VN_TZ).timestamp())
    from application.controllers.api_milestone import progress_alerts
    gate_states = progress_alerts([str(p.id) for p in all_projs], settings=settings) if review_mode else {}

    rows = []
    for p in all_projs:
        if not review_mode and p.status in (0, 4):
            continue
        pid = str(p.id)
        if req_proj_id and req_proj_id != "__all__" and pid != req_proj_id:
            continue
        if active_term and not project_matches_term(p, active_term):
            continue

        pes = pes_by_proj.get(pid, [])
        stu_labels = []
        stu_ids = []
        stu_emails = []
        class_labels = []
        lec_ids = []
        lec_names = []

        for pe in pes:
            emp = emp_map.get(str(pe.employee_id))
            if not emp:
                continue
            rc = str(pe.role_code or "").lower()
            rn = str(pe.role_name or "").lower()
            nick = str(emp.nick_name or "").lower()
            desc = str(emp.description or "").lower()
            is_lec = (rc == "lecturer") or ("hướng dẫn" in rn) or (nick == "lecturer") or ("giảng viên" in desc)
            if is_lec:
                lec_ids.append(str(emp.id))
                if emp.name:
                    lec_names.append(emp.name)
            else:
                stu_ids.append(str(emp.id))
                lbl = emp.name or "Sinh viên"
                if emp.employee_no:
                    lbl += f" ({emp.employee_no})"
                stu_labels.append(lbl)
                em = (emp.email or emp.other_email or "").strip()
                if em:
                    stu_emails.append(em)
                if emp.work_location and emp.work_location not in class_labels:
                    class_labels.append(emp.work_location)

        if role == "lecturer" and uid:
            is_mine = (uid in lec_ids) or (p.author_id and str(p.author_id) == uid) or (
                lec_name_self and p.manager and lec_name_self in str(p.manager).lower()
            )
            if not is_mine:
                continue

        proj_reports = reports_by_proj.get(pid, {})
        is_explicit_proj = bool(req_proj_id and req_proj_id != "__all__")
        if not is_explicit_proj and not stu_labels and not proj_reports and p.status not in (2, 3):
            continue

        proj_term = active_term or find_term_for_project(settings, p)
        term_weeks = []
        if isinstance(proj_term, dict):
            term_weeks = proj_term.get("weeks") or compute_term_weeks(proj_term.get("start_date"), proj_term.get("end_date")) or []
        week_end_map = {}
        for wk in term_weeks:
            if isinstance(wk, dict) and wk.get("week") and wk.get("end_date"):
                week_end_map[int(wk["week"])] = str(wk["end_date"])[:10]
        total_weeks = max(12, len(term_weeks) if term_weeks else 12)
        if total_weeks > 12:
            total_weeks = 12

        sub_cnt = 0
        approved_cnt = 0
        pending_cnt = 0
        needs_work_cnt = 0
        missing_evidence_cnt = 0
        missing_overdue_cnt = 0
        late_cnt = 0
        missing_overdue_weeks = []
        needs_work_weeks = []
        late_weeks = []
        week_cells = []

        for w in range(1, 13):
            rep = proj_reports.get(w)
            end_iso = week_end_map.get(w, "")
            deadline_ts = 0
            if end_iso:
                try:
                    deadline_ts = int(_dt.strptime(end_iso, "%Y-%m-%d").replace(hour=23, minute=59, second=59, tzinfo=_VN_TZ).timestamp())
                except Exception:
                    deadline_ts = 0

            extension = (rep or {}).get("extension") or {}
            deadline_ts = max(deadline_ts, int(extension.get("extended_until") or 0))

            if not review_mode and p.status in (2, 3) and (not rep or not _has_report_body(rep)):
                approved_cnt += 1
                week_cells.append({"status": "passed", "label": "Hoàn thành"})
                continue

            if rep and _has_report_body(rep):
                sub_cnt += 1
                if _weekly_evidence_error(rep):
                    missing_evidence_cnt += 1
                ev = str(rep.get("evalStatus") or "pending").lower()
                sub_ts = int(rep.get("submitted_at") or 0)
                if deadline_ts and sub_ts and sub_ts > deadline_ts:
                    late_cnt += 1
                    late_weeks.append(w)

                if ev == "excellent":
                    approved_cnt += 1
                    week_cells.append({"status": "excellent", "label": "Xuất sắc"})
                elif ev == "passed":
                    approved_cnt += 1
                    week_cells.append({"status": "passed", "label": "Đạt"})
                elif ev == "needs_work":
                    needs_work_cnt += 1
                    needs_work_weeks.append(w)
                    week_cells.append({"status": "needs_work", "label": "Cần sửa"})
                else:
                    pending_cnt += 1
                    week_cells.append({"status": "pending", "label": "Chờ duyệt"})
            else:
                if deadline_ts and now_ts > deadline_ts:
                    missing_overdue_cnt += 1
                    missing_overdue_weeks.append(w)
                    week_cells.append({"status": "overdue", "label": "Quá hạn"})
                else:
                    week_cells.append({"status": "todo", "label": "Chưa nộp"})

        pct = min(100, round((approved_cnt / float(total_weeks)) * 100))
        gates = gate_states.get(pid, [])
        overdue_gates = [g["code"] for g in gates if g.get("deadline_ts", 0) > 0
                         and now_ts > g["deadline_ts"] and g.get("status") in ("not_submitted", "needs_revision")]
        pending_gates = any(g.get("status") in ("pending", "needs_revision") for g in gates)
        traffic_light = "gray"
        if missing_overdue_cnt or overdue_gates:
            traffic_light = "red"
        elif late_cnt or needs_work_cnt or missing_evidence_cnt or pending_gates:
            traffic_light = "yellow"
        elif sub_cnt:
            traffic_light = "green"
        if review_mode and not stu_labels and not sub_cnt:
            continue
        if colors and traffic_light not in colors:
            continue

        if status_filter == "pending" and pending_cnt == 0:
            continue
        elif status_filter == "submitted" and sub_cnt == 0:
            continue
        elif status_filter == "late" and late_cnt == 0 and missing_overdue_cnt == 0 and not overdue_gates:
            continue

        if pending_cnt > 0:
            st_key, st_text = "pending", f"{pending_cnt} chờ duyệt"
        elif needs_work_cnt > 0:
            st_key, st_text = "needs_work", f"{needs_work_cnt} cần sửa"
        elif missing_overdue_cnt > 0 and approved_cnt < total_weeks:
            st_key, st_text = "overdue", f"Trễ {missing_overdue_cnt} tuần"
        elif approved_cnt >= total_weeks or p.status in (2, 3):
            st_key, st_text = "done", "Hoàn thành"
        elif approved_cnt > 0:
            st_key, st_text = "done", f"Đã duyệt ({approved_cnt}/{total_weeks})"
        else:
            st_key, st_text = "todo", "Chưa nộp"

        term_lbl = " • ".join([x for x in [str(p.client_name or "").strip(), str(p.client_no or "").strip()] if x]) or "—"
        rows.append({
            "project_id": pid,
            "code": str(p.code or "ĐATN"),
            "name": str(p.name or "Đề tài ĐATN"),
            "term_id": str(proj_term.get("id") or "") if isinstance(proj_term, dict) else "",
            "term_label": term_lbl,
            "student_ids": stu_ids,
            "student_emails": stu_emails,
            "students": ", ".join(stu_labels) if stu_labels else "Chưa gán SV",
            "classes": ", ".join(class_labels) if class_labels else "—",
            "lecturer_ids": lec_ids,
            "lecturer": ", ".join(lec_names) if lec_names else (str(p.manager or "Chưa chỉ định")),
            "sub_cnt": sub_cnt,
            "approved_cnt": approved_cnt,
            "pending_cnt": pending_cnt,
            "needs_work_cnt": needs_work_cnt,
            "missing_overdue_cnt": missing_overdue_cnt,
            "late_cnt": late_cnt,
            "traffic_light": traffic_light,
            "overdue_gates": overdue_gates,
            "missing_overdue_weeks": missing_overdue_weeks,
            "needs_work_weeks": needs_work_weeks,
            "late_weeks": late_weeks,
            "overdue_total": len(missing_overdue_weeks) + len(needs_work_weeks),
            "total_weeks": total_weeks,
            "pct": pct,
            "status_key": st_key,
            "status_text": st_text,
            "week_cells": week_cells,
        })

    return rows, active_term


def _pick_pdf_fonts():
    candidates = [
        (
            "/mnt/c/Windows/Fonts/arial.ttf",
            "/mnt/c/Windows/Fonts/arialbd.ttf",
            "/mnt/c/Windows/Fonts/ariali.ttf",
        ),
        (
            "/usr/share/fonts/truetype/ubuntu/Ubuntu-R.ttf",
            "/usr/share/fonts/truetype/ubuntu/Ubuntu-B.ttf",
            "/usr/share/fonts/truetype/ubuntu/Ubuntu-RI.ttf",
        ),
        (
            "/mnt/c/Windows/Fonts/tahoma.ttf",
            "/mnt/c/Windows/Fonts/tahomabd.ttf",
            "/mnt/c/Windows/Fonts/tahoma.ttf",
        ),
    ]
    for reg, bold, italic in candidates:
        if os.path.isfile(reg):
            return reg, (bold if os.path.isfile(bold) else reg), (italic if os.path.isfile(italic) else reg)
    return None, None, None


def _build_progress_pdf(rows, term_label, filter_label, exporter_name):
    from fpdf import FPDF
    from fpdf.fonts import FontFace

    reg_font, bold_font, italic_font = _pick_pdf_fonts()
    now_str = _dt.now(_VN_TZ).strftime("%H:%M %d/%m/%Y")

    class ProgressPDF(FPDF):
        def footer(self):
            self.set_y(-10)
            self.set_font("VNFont", "I", 8)
            self.set_text_color(100, 116, 139)
            self.cell(140, 5, "Hệ thống Quản lý & Theo dõi Đồ án Tốt nghiệp (ĐATN)", align="L")
            self.cell(0, 5, f"Trang {self.page_no()}/{{nb}}", align="R")

    pdf = ProgressPDF(orientation="L", unit="mm", format="A4")
    pdf.set_margins(10, 10, 10)
    pdf.set_auto_page_break(auto=True, margin=13)
    if reg_font:
        pdf.add_font("VNFont", "", reg_font)
        pdf.add_font("VNFont", "B", bold_font)
        pdf.add_font("VNFont", "I", italic_font)
    else:
        raise RuntimeError("Không tìm thấy font Unicode (TTF) để tạo báo cáo PDF.")

    pdf.alias_nb_pages()
    pdf.add_page()

    # Title Banner
    pdf.set_fill_color(30, 78, 121)
    pdf.rect(10, 10, 277, 17, style="F")
    pdf.set_xy(14, 12)
    pdf.set_font("VNFont", "B", 14)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(269, 6.5, "BÁO CÁO TIẾN ĐỘ ĐỒ ÁN TỐT NGHIỆP", ln=1)
    pdf.set_x(14)
    pdf.set_font("VNFont", "", 9)
    pdf.set_text_color(226, 232, 240)
    pdf.cell(
        269,
        5,
        f"Đợt: {term_label}   |   Bộ lọc: {filter_label}   |   Người xuất: {exporter_name}   |   Thời gian: {now_str} (GMT+7)",
        ln=1,
    )

    total_projects = len(rows)
    total_goal_weeks = total_projects * 12
    total_sub = sum(int(r.get("sub_cnt") or 0) for r in rows)
    total_approved = sum(int(r.get("approved_cnt") or 0) for r in rows)
    total_pending = sum(int(r.get("pending_cnt") or 0) for r in rows)
    total_needs_work = sum(int(r.get("needs_work_cnt") or 0) for r in rows)
    total_missing = sum(int(r.get("missing_overdue_cnt") or 0) for r in rows)
    avg_pct = round(sum(int(r.get("pct") or 0) for r in rows) / float(total_projects)) if total_projects else 0

    # 5 KPI Cards
    y_kpi = 30
    kpis = [
        ("ĐỀ TÀI THEO DÕI", str(total_projects), "Có SV / Đã hoàn thành", (37, 99, 235)),
        ("TỔNG MỤC TUẦN", str(total_goal_weeks), f"Đã nộp: {total_sub} tuần", (15, 23, 42)),
        ("ĐÃ DUYỆT (ĐẠT/XS)", f"{total_approved} ({avg_pct}%)", "Tính theo 12 tuần/ĐT", (22, 163, 74)),
        ("CHỜ DUYỆT / SỬA", f"{total_pending} / {total_needs_work}", "Cần GVHD phản hồi", (217, 119, 6)),
        ("QUÁ HẠN CHƯA NỘP", str(total_missing), "Tuần đã qua hạn nộp", (220, 38, 38)),
    ]
    card_w = 53.0
    gap = 3.0
    for idx, (k_title, k_val, k_sub, rgb) in enumerate(kpis):
        x = 10 + idx * (card_w + gap)
        pdf.set_fill_color(248, 250, 252)
        pdf.set_draw_color(203, 213, 225)
        pdf.rect(x, y_kpi, card_w, 18, style="FD")
        pdf.set_fill_color(*rgb)
        pdf.rect(x, y_kpi, 1.5, 18, style="F")
        pdf.set_xy(x + 3.5, y_kpi + 2)
        pdf.set_font("VNFont", "B", 7.5)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(card_w - 5, 4, k_title, ln=1)
        pdf.set_x(x + 3.5)
        pdf.set_font("VNFont", "B", 12)
        pdf.set_text_color(*rgb)
        pdf.cell(card_w - 5, 6, k_val, ln=1)
        pdf.set_x(x + 3.5)
        pdf.set_font("VNFont", "", 7.5)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(card_w - 5, 4, k_sub, ln=1)

    # 6 Milestone Summary Strip
    y_ms = 51
    milestones = [
        ("GĐ 1 (T1-2)", "Khảo sát & Đề cương", 0, 2),
        ("GĐ 2 (T3-4)", "Kiến trúc & DB", 2, 4),
        ("GĐ 3 (T5-6)", "Backend API", 4, 6),
        ("GĐ 4 (T7-8)", "Frontend UI", 6, 8),
        ("GĐ 5 (T9-10)", "Kiểm thử", 8, 10),
        ("GĐ 6 (T11-12)", "Khóa luận & BV", 10, 12),
    ]
    ms_w = (277.0 - 5 * 2.5) / 6.0
    for idx, (m_short, m_name, w_start, w_end) in enumerate(milestones):
        x = 10 + idx * (ms_w + 2.5)
        done_m = 0
        tot_m = total_projects * (w_end - w_start)
        for r in rows:
            cells = r.get("week_cells") or []
            for wc in cells[w_start:w_end]:
                if (wc or {}).get("status") in ("passed", "excellent"):
                    done_m += 1
        pct_m = round((done_m / float(tot_m)) * 100) if tot_m else 0
        pdf.set_fill_color(255, 255, 255)
        pdf.set_draw_color(226, 232, 240)
        pdf.rect(x, y_ms, ms_w, 13, style="FD")
        pdf.set_xy(x + 2.5, y_ms + 1.5)
        pdf.set_font("VNFont", "B", 7.5)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(ms_w - 14, 4, m_short)
        pdf.set_text_color(22, 163, 74) if pct_m == 100 else pdf.set_text_color(37, 99, 235)
        pdf.cell(9, 4, f"{pct_m}%", align="R", ln=1)
        pdf.set_x(x + 2.5)
        pdf.set_font("VNFont", "", 7)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(ms_w - 5, 4, f"{m_name} ({done_m}/{tot_m})", ln=1)

    pdf.set_xy(10, 68)
    pdf.set_font("VNFont", "B", 10)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(0, 6, f"Chi tiết Tiến độ Đề tài ({total_projects} đề tài)", ln=1)

    if not rows:
        pdf.set_font("VNFont", "I", 9.5)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(0, 10, "Không có đồ án nào phù hợp bộ lọc hiện tại.", border=1, align="C", ln=1)
    else:
        headings_style = FontFace(emphasis="BOLD", color=(255, 255, 255), fill_color=(30, 78, 121), size_pt=8.5)
        pdf.set_font("VNFont", "", 8)
        pdf.set_text_color(15, 23, 42)
        pdf.set_draw_color(203, 213, 225)
        col_widths = (10, 22, 68, 50, 38, 16, 16, 17, 16, 24)
        with pdf.table(
            col_widths=col_widths,
            text_align=("CENTER", "CENTER", "LEFT", "LEFT", "LEFT", "CENTER", "CENTER", "CENTER", "CENTER", "CENTER"),
            headings_style=headings_style,
            cell_fill_color=(248, 250, 252),
            cell_fill_mode="ROWS",
            line_height=4.8,
            padding=(1.8, 2.0, 1.8, 2.0),
            repeat_headings=1,
            borders_layout="ALL",
        ) as table:
            hdr = table.row()
            for htxt in [
                "STT", "Mã ĐT", "Tên đề tài", "Sinh viên (MSSV)", "GVHD",
                "Đã nộp", "Đạt/XS", "Chờ/Sửa", "Quá hạn", "Tiến độ",
            ]:
                hdr.cell(htxt)
            for idx, r in enumerate(rows, start=1):
                tr = table.row()
                tr.cell(str(idx))
                tr.cell(str(r.get("code") or ""))
                tr.cell(str(r.get("name") or ""))
                tr.cell(str(r.get("students") or ""))
                tr.cell(str(r.get("lecturer") or ""))
                tr.cell(f"{r.get('sub_cnt', 0)}/{r.get('total_weeks', 12)}")
                tr.cell(f"{r.get('approved_cnt', 0)}/{r.get('total_weeks', 12)}")
                tr.cell(f"{r.get('pending_cnt', 0)}/{r.get('needs_work_cnt', 0)}")
                tr.cell(str(r.get("missing_overdue_cnt", 0)))
                tr.cell(f"{r.get('pct', 0)}% ({r.get('status_text', '')})")

    raw_out = pdf.output()
    return bytes(raw_out)


def _prepare_progress_export_context(request):
    error = require_login(request)
    if error is not None:
        return None, error
    sess_user = _wr_session_user(request)
    role = str(sess_user.get("role") or "").lower()
    if role == "student":
        return None, json({
            "error_code": "FORBIDDEN",
            "error_message": "Sinh viên không có quyền xuất báo cáo tổng hợp."
        }, status=403)

    req_term_id = str(request.args.get("term_id") or "").strip()
    req_proj_id = str(request.args.get("project_id") or "").strip()
    status_filter = str(request.args.get("status_filter") or "all").strip().lower()
    traffic_filter = str(request.args.get("traffic_filter") or "").strip().lower()

    export_rows, active_term = _collect_progress_rows(
        sess_user, req_term_id=req_term_id, req_proj_id=req_proj_id, status_filter=status_filter,
        traffic_filter=traffic_filter, review_mode=request.args.get("review") == "1",
    )
    export_rows.sort(key=lambda x: (-x["pct"], -x["sub_cnt"], x["code"]))

    term_label = (
        " • ".join([x for x in [str(active_term.get("cohort") or "").strip(), str(active_term.get("batch") or "").strip()] if x])
        if active_term else "Tất cả các đợt"
    )
    filter_label_map = {
        "all": "Tất cả",
        "pending": "Chờ duyệt",
        "submitted": "Đã nộp",
        "late": "Nộp muộn / Quá hạn",
        "red": "Đỏ • Quá hạn tuần / mốc",
        "yellow": "Vàng • Nộp muộn / Cần xử lý",
        "green": "Xanh • Đủ minh chứng",
        "gray": "Chưa nộp",
    }
    filter_label = filter_label_map.get(status_filter, "Tất cả")
    if traffic_filter:
        color_labels = [filter_label_map[v] for v in traffic_filter.split(",")
                        if v in ("red", "yellow", "green", "gray")]
        if color_labels:
            filter_label = " / ".join(color_labels)
            if status_filter in ("pending", "submitted", "late"):
                filter_label += " • " + filter_label_map[status_filter]
    exporter_name = str(sess_user.get("name") or sess_user.get("display_name") or "Quản trị viên")
    slug = _ascii_slug(term_label, "all")

    return {
        "rows": export_rows,
        "term_label": term_label,
        "filter_label": filter_label,
        "exporter_name": exporter_name,
        "slug": slug,
    }, None


@app.route("/api/v1/datn/export-progress", methods=["GET"])
async def datn_export_progress_excel(request):
    ctx, err_resp = _prepare_progress_export_context(request)
    if err_resp is not None:
        return err_resp

    xl_bytes = _build_progress_excel(ctx["rows"], ctx["term_label"], ctx["filter_label"], ctx["exporter_name"])
    fname = f"Tien_do_DATN_{ctx['slug']}_{_dt.now(_VN_TZ).strftime('%Y%m%d_%H%M')}.xlsx"

    return raw_response(
        xl_bytes,
        headers={
            "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition": f'attachment; filename="{fname}"',
        },
    )


@app.route("/api/v1/datn/export-progress-pdf", methods=["GET"])
async def datn_export_progress_pdf(request):
    ctx, err_resp = _prepare_progress_export_context(request)
    if err_resp is not None:
        return err_resp

    pdf_bytes = _build_progress_pdf(ctx["rows"], ctx["term_label"], ctx["filter_label"], ctx["exporter_name"])
    fname = f"Bao_cao_Tien_do_DATN_{ctx['slug']}_{_dt.now(_VN_TZ).strftime('%Y%m%d_%H%M')}.pdf"

    return raw_response(
        pdf_bytes,
        headers={
            "Content-Type": "application/pdf",
            "Content-Disposition": f'attachment; filename="{fname}"',
        },
    )


# ==================== OVERDUE WARNINGS & PROGRESS REMINDERS ====================

REMINDER_CATEGORY = "DATN_REMINDER"


def _is_reminder_post(po):
    if not po:
        return False
    tags = po.tags if isinstance(po.tags, dict) else {}
    return str(tags.get("kind") or "").lower() == "datn_reminder" or (po.category_name or "") == REMINDER_CATEGORY


def _serialize_reminder(po):
    tags = po.tags if isinstance(po.tags, dict) else {}
    return {
        "id": str(po.id),
        "project_id": str(tags.get("project_id") or ""),
        "project_code": str(tags.get("project_code") or ""),
        "project_name": str(tags.get("project_name") or ""),
        "student_ids": list(tags.get("student_ids") or []),
        "student_names": str(tags.get("student_names") or ""),
        "lecturer_id": str(tags.get("lecturer_id") or ""),
        "lecturer_name": str(tags.get("lecturer_name") or ""),
        "sender_id": str(tags.get("sender_id") or ""),
        "sender_name": str(tags.get("sender_name") or po.author_name or "GVHD"),
        "sender_role": str(tags.get("sender_role") or "lecturer"),
        "term_id": str(tags.get("term_id") or ""),
        "term_label": str(tags.get("term_label") or ""),
        "overdue_weeks": list(tags.get("overdue_weeks") or []),
        "overdue_gates": list(tags.get("overdue_gates") or []),
        "needs_work_weeks": list(tags.get("needs_work_weeks") or []),
        "message": str(tags.get("message") or po.content or ""),
        "send_email": bool(tags.get("send_email")),
        "created_at": int(tags.get("created_at_ts") or po.created_at or 0),
    }


@app.route("/api/v1/datn/overdue-students", methods=["GET"])
async def datn_overdue_students(request):
    error = require_login(request)
    if error is not None:
        return error
    sess_user = _wr_session_user(request)
    role = str(sess_user.get("role") or "").lower()
    if role == "student":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Sinh viên không có quyền xem danh sách cảnh báo toàn đợt."
        }, status=403)

    req_term_id = str(request.args.get("term_id") or "").strip()
    try:
        min_overdue = max(1, int(request.args.get("min_overdue") or 1))
    except Exception:
        min_overdue = 1

    rows, active_term = _collect_progress_rows(sess_user, req_term_id=req_term_id)

    rem_posts = (
        db.session.query(Post)
        .filter(Post.deleted == False, Post.category_name == REMINDER_CATEGORY)
        .order_by(Post.created_at.desc())
        .limit(500)
        .all()
    )
    last_rem_by_proj = {}
    for rpo in rem_posts:
        if not _is_reminder_post(rpo):
            continue
        rem = _serialize_reminder(rpo)
        pid = rem.get("project_id") or ""
        if pid and pid not in last_rem_by_proj:
            last_rem_by_proj[pid] = {
                "last_reminded_at": rem.get("created_at") or 0,
                "last_reminded_by": rem.get("sender_name") or "",
            }

    flagged = []
    for r in rows:
        ov_total = int(r.get("overdue_total") or 0)
        if ov_total < min_overdue:
            continue
        if not r.get("student_ids") and r.get("students") == "Chưa gán SV":
            continue
        last_info = last_rem_by_proj.get(r["project_id"], {})
        flagged.append({
            "project_id": r["project_id"],
            "code": r["code"],
            "name": r["name"],
            "term_id": r["term_id"],
            "term_label": r["term_label"],
            "student_ids": r["student_ids"],
            "student_emails": r["student_emails"],
            "students": r["students"],
            "classes": r["classes"],
            "lecturer": r["lecturer"],
            "pct": r["pct"],
            "sub_cnt": r["sub_cnt"],
            "approved_cnt": r["approved_cnt"],
            "total_weeks": r["total_weeks"],
            "missing_overdue_weeks": r["missing_overdue_weeks"],
            "needs_work_weeks": r["needs_work_weeks"],
            "overdue_total": ov_total,
            "last_reminded_at": last_info.get("last_reminded_at") or 0,
            "last_reminded_by": last_info.get("last_reminded_by") or "",
        })

    flagged.sort(key=lambda x: (-x["overdue_total"], -len(x["missing_overdue_weeks"]), x["code"]))
    term_label = (
        " • ".join([x for x in [str(active_term.get("cohort") or "").strip(), str(active_term.get("batch") or "").strip()] if x])
        if active_term else "Tất cả các đợt"
    )
    return json({
        "error_code": 0,
        "objects": flagged,
        "total": len(flagged),
        "term_label": term_label,
    })


@app.route("/api/v1/datn/reminders", methods=["GET", "POST"])
async def datn_reminders_endpoint(request):
    import threading
    from application.controllers.mail_helper import send_progress_reminder_email, get_smtp_config

    error = require_login(request)
    if error is not None:
        return error
    sess_user = _wr_session_user(request)
    role = str(sess_user.get("role") or "").lower()
    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")

    if request.method == "GET":
        rows = (
            db.session.query(Post)
            .filter(Post.deleted == False, Post.category_name == REMINDER_CATEGORY)
            .order_by(Post.created_at.desc())
            .limit(200)
            .all()
        )
        items = []
        for po in rows:
            if not _is_reminder_post(po):
                continue
            rem = _serialize_reminder(po)
            if role == "student" and uid and uid not in [str(x) for x in rem["student_ids"]]:
                continue
            elif role == "lecturer" and uid:
                if rem["sender_id"] != uid and rem["lecturer_id"] != uid:
                    continue
            items.append(rem)
        return json({"error_code": 0, "objects": items, "total": len(items)})

    if role == "student":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Sinh viên không có quyền gửi nhắc nhở tiến độ."
        }, status=403)

    body = _wr_read_body(request)
    raw_items = body.get("items")
    if not isinstance(raw_items, list) or len(raw_items) == 0:
        if body.get("project_id"):
            raw_items = [body]
        else:
            return json({"error_code": "PARAM_ERROR", "error_message": "Vui lòng chọn ít nhất 1 sinh viên/đồ án để nhắc nhở."}, status=400)

    custom_message = str(body.get("message") or "").strip()
    send_email_flag = bool(body.get("send_email", False))
    req_term_id = str(body.get("term_id") or "").strip()

    sender_name = str(
        sess_user.get("full_name")
        or sess_user.get("name")
        or sess_user.get("display_name")
        or ("Giảng viên hướng dẫn" if role == "lecturer" else "Quản trị viên Hệ thống")
    )
    uid_uuid = _safe_uuid(uid)
    if uid_uuid:
        s_emp = db.session.query(Employee).filter(Employee.id == uid_uuid, Employee.deleted == False).first()
        if s_emp and s_emp.name:
            sender_name = str(s_emp.name)

    prog_rows, _ = _collect_progress_rows(sess_user, req_term_id=req_term_id)
    row_by_pid = {r["project_id"]: r for r in prog_rows}
    from application.controllers.api_milestone import progress_alerts
    gate_states = progress_alerts(list(row_by_pid))

    _, _, smtp_acct, smtp_pw = get_smtp_config()
    smtp_ready = bool(smtp_acct and smtp_pw)

    now_ts = floor(time.time())
    created_rems = []
    email_jobs = []

    for it in raw_items:
        if not isinstance(it, dict):
            continue
        pid = str(it.get("project_id") or "").strip()
        if not pid or pid not in row_by_pid:
            continue
        pr = row_by_pid[pid]
        ov_weeks = it.get("overdue_weeks") if isinstance(it.get("overdue_weeks"), list) else pr["missing_overdue_weeks"]
        nw_weeks = it.get("needs_work_weeks") if isinstance(it.get("needs_work_weeks"), list) else pr["needs_work_weeks"]
        # Compute from current authorized records, not client-supplied gate labels.
        overdue_gates = [g['code'] for g in gate_states.get(pid, [])
                         if g['status'] in ('not_submitted', 'needs_revision')
                         and g['deadline_ts'] > 0 and now_ts > g['deadline_ts']]

        default_msg = custom_message
        if not default_msg:
            parts = []
            if ov_weeks:
                parts.append("chưa nộp Tuần " + ", ".join(str(x) for x in ov_weeks))
            if nw_weeks:
                parts.append("cần sửa Tuần " + ", ".join(str(x) for x in nw_weeks))
            if overdue_gates:
                parts.append("trễ mốc " + ", ".join(overdue_gates))
            default_msg = "Vui lòng hoàn thành báo cáo/tài liệu cần bổ sung (" + "; ".join(parts) + ")." if parts else "Vui lòng cập nhật báo cáo tiến độ sớm."

        tags = {
            "kind": "datn_reminder",
            "project_id": pid,
            "project_code": pr["code"],
            "project_name": pr["name"],
            "student_ids": pr["student_ids"],
            "student_names": pr["students"],
            "lecturer_id": pr["lecturer_ids"][0] if pr["lecturer_ids"] else "",
            "lecturer_name": pr["lecturer"],
            "sender_id": uid,
            "sender_name": sender_name,
            "sender_role": role,
            "term_id": pr["term_id"] or req_term_id,
            "term_label": pr["term_label"],
            "overdue_weeks": [int(x) for x in ov_weeks if str(x).isdigit()],
            "needs_work_weeks": [int(x) for x in nw_weeks if str(x).isdigit()],
            "overdue_gates": overdue_gates,
            "message": default_msg,
            "send_email": bool(send_email_flag and smtp_ready),
            "created_at_ts": now_ts,
        }
        sfx = str(_uuid.uuid4())[:6].upper()
        po = Post(
            code=f"REM-{str(pid)[:6].upper()}-{sfx}",
            title=f"Nhắc tiến độ {pr['code']} - {pr['students']}",
            content=default_msg,
            description=default_msg[:200],
            category_name=REMINDER_CATEGORY,
            author_name=sender_name,
            author_employee_id=_safe_uuid(uid),
            publish_at=now_ts,
            is_feature=False,
            tags=tags,
            tenant_id="default",
        )
        db.session.add(po)
        created_rems.append(po)

        if send_email_flag and smtp_ready:
            for em in (pr.get("student_emails") or []):
                email_jobs.append({
                    "student_name": pr["students"],
                    "student_email": em,
                    "sender_name": sender_name,
                    "project_code": pr["code"],
                    "project_name": pr["name"],
                    "overdue_weeks": tags["overdue_weeks"],
                    "needs_work_weeks": tags["needs_work_weeks"],
                    "overdue_gates": overdue_gates,
                    "custom_message": default_msg,
                })

    if not created_rems:
        return json({"error_code": "PARAM_ERROR", "error_message": "Không có sinh viên hợp lệ để gửi nhắc nhở."}, status=400)

    db.session.commit()

    if email_jobs:
        def _send_batch(jobs):
            for jb in jobs:
                try:
                    send_progress_reminder_email(**jb)
                except Exception:
                    pass
        threading.Thread(target=_send_batch, args=(email_jobs,), daemon=True).start()

    record_activity_log(
        request=request,
        action="CREATE",
        subject="ProgressReminder",
        record_id=str(created_rems[0].id),
        summary=f"{sender_name} gửi nhắc nhở tiến độ tới {len(created_rems)} đề tài",
        content_changed={"count": len(created_rems), "send_email": bool(send_email_flag and smtp_ready)},
    )

    msg = f"Đã gửi nhắc nhở qua chuông thông báo cho {len(created_rems)} đồ án/sinh viên!"
    if send_email_flag:
        if smtp_ready and email_jobs:
            msg += f" Đã xếp hàng gửi {len(email_jobs)} email."
        elif not smtp_ready:
            msg += " (Email chưa gửi được vì chưa cấu hình EMAIL_PASSWORD SMTP)."

    return json({
        "error_code": 0,
        "message": msg,
        "count": len(created_rems),
        "email_queued": len(email_jobs),
        "objects": [_serialize_reminder(p) for p in created_rems],
    })



