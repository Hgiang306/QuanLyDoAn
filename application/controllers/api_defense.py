# -*- coding: utf-8 -*-
"""Final Defense Dossier & Eligibility API for DATN Tracker (Stage 1).

Stores each project's final thesis submission & defense eligibility decision
in the existing `post` table (`category_name='DATN_DEFENSE_RECORD'`,
`tags['kind']='datn_defense_record'`), with uploaded PDF/DOCX/PPTX files stored
safely on disk under `uploads/datn_defense/<project_id>/`.
"""

import io
import mimetypes
import os
import re
import time
import uuid as _uuid
import copy
import math
import hashlib
import json as _json
from functools import wraps
from sqlalchemy import text
from datetime import datetime as _dt, timedelta as _td, timezone as _tz
from math import floor
from gatco.response import json, raw as raw_response
from sqlalchemy.orm.attributes import flag_modified

from application.server import app
from application.database import db
from application.extensions import auth as _auth_ext
from application.models import Post, Employee, Project, ProjectEmployee
from application.controllers.api_activity_log import record_activity_log


DEFENSE_RECORD_CATEGORY = "DATN_DEFENSE_RECORD"
COUNCIL_CATEGORY = "DATN_COUNCIL"
COUNCIL_GRADE_CATEGORY = "DATN_DEFENSE_GRADE"
VALID_ELIGIBILITY_STATES = ("pending", "eligible", "needs_revision", "not_eligible")
ALLOWED_UPLOAD_EXTS = {".pdf", ".doc", ".docx", ".ppt", ".pptx", ".zip", ".rar"}
MAX_UPLOAD_BYTES = 25 * 1024 * 1024  # 25 MB
DOSSIER_FIELDS = ('report_file', 'report_url', 'slide_file', 'slide_url', 'source_url', 'demo_url',
                  'student_note', 'submitted_at', 'submitted_by_id', 'submitted_by_name',
                  'eligibility', 'eligibility_note', 'eligibility_by_id', 'eligibility_by_name', 'eligibility_at')

DEFAULT_DEFENSE_CONFIG = {
    "weights": {"gvhd": 0.30, "pb": 0.30, "hd": 0.40},
    "discrepancy_threshold": 2.0,
    "rubric_criteria": [
        {"id": "clo1", "clo": "CLO1", "name": "Phân tích bài toán, khảo sát & thiết kế kiến trúc", "weight": 0.25},
        {"id": "clo2", "clo": "CLO2", "name": "Hiện thực hóa sản phẩm, thuật toán & chất lượng mã nguồn", "weight": 0.35},
        {"id": "clo3", "clo": "CLO3", "name": "Kiểm thử, thực nghiệm & đánh giá kết quả", "weight": 0.20},
        {"id": "clo4", "clo": "CLO4", "name": "Quyển khóa luận, slide & trả lời phản biện Hội đồng", "weight": 0.20},
    ],
}

_VN_TZ = _tz(_td(hours=7))

_REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFENSE_UPLOAD_ROOT = os.path.join(_REPO_ROOT, "uploads", "datn_defense")


def serialize_defense_changes(fn):
    """Keep grading, publishing and roster changes atomic across workers."""
    @wraps(fn)
    async def wrapped(*args, **kwargs):
        if args and args[0].method == "GET":
            return await fn(*args, **kwargs)
        try:
            db.session.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": 62130242})
            return await fn(*args, **kwargs)
        finally:
            db.session.rollback()
    return wrapped


def _council_grade_posts(project_id=None):
    query = db.session.query(Post).filter(Post.deleted == False, Post.category_name == COUNCIL_GRADE_CATEGORY)
    if project_id is not None:
        query = query.filter(Post.tags['project_id'].astext == str(project_id))
    return query.order_by(Post.updated_at.asc(), Post.id.asc()).all()


def _council_grade_summary(tags, council, grade_posts):
    members = _council_member_id_set(council)
    cid = str(tags.get("council_id") or "")
    grades = {}
    for post in grade_posts:
        data = post.tags if isinstance(post.tags, dict) else {}
        uid = str(data.get("grader_id") or "")
        if str(data.get("council_id") or "") == cid and uid in members:
            grades[uid] = dict(data, id=str(post.id))
    complete = bool(members) and len(grades) == len(members)
    return members, grades, complete


def _refresh_council_scores(tags, council, grade_posts, config):
    config = tags.get("grading_config") or config
    members, grades, complete = _council_grade_summary(tags, council, grade_posts)
    if complete:
        tags["grading_config_pending_slots"] = [slot for slot in (tags.get("grading_config_pending_slots") or []) if slot != "hd"]
    tags["hd_required_count"] = len(members)
    tags["hd_submitted_count"] = len(grades)
    tags["score_hd"] = round(sum(g["score"] for g in grades.values()) / len(grades), 2) if complete else None
    tags["rubric_hd"] = {
        cr["id"]: round(sum(g["criteria_scores"][cr["id"]] for g in grades.values()) / len(grades), 2)
        for cr in config["rubric_criteria"]
    } if complete else {}
    tags["comment_hd"] = "\n".join(g["grader_name"] + ": " + g["comment"] for g in grades.values() if g.get("comment")) if complete else ""
    scores = [g["score"] for g in grades.values()]
    tags["hd_score_spread"] = round(max(scores) - min(scores), 2) if len(scores) > 1 else 0.0
    tags["hd_has_discrepancy"] = bool(len(scores) > 1 and tags["hd_score_spread"] >= config["discrepancy_threshold"])
    _recompute_defense_scores(tags, config)


def _df_session_user(request):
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


def _df_read_body(request):
    data = None
    try:
        data = request.json
    except Exception:
        pass
    if not data and hasattr(request, "body") and request.body:
        try:
            import ujson as _ujson
            data = _ujson.loads(request.body.decode("utf-8"))
        except Exception:
            data = {}
    return data if isinstance(data, dict) else {}


def _is_defense_post(po):
    if not po:
        return False
    tags = po.tags if isinstance(po.tags, dict) else {}
    return str(tags.get("kind") or "").lower() == "datn_defense_record" or (po.category_name or "") == DEFENSE_RECORD_CATEGORY


def _extract_project_roles(project_id, emp_map=None, pe_rows=None):
    """Return dict with student_ids, students_info, lecturer_ids, lecturers_info for a project."""
    if pe_rows is None:
        pe_rows = db.session.query(ProjectEmployee).filter(ProjectEmployee.project_id == project_id).all()
    if emp_map is None:
        all_emps = db.session.query(Employee).filter(Employee.deleted == False).all()
        emp_map = {str(e.id): e for e in all_emps}

    stu_ids = []
    stu_items = []
    lec_ids = []
    lec_items = []
    for pe in pe_rows:
        emp = emp_map.get(str(pe.employee_id))
        if not emp:
            continue
        rc = str(pe.role_code or "").lower()
        rn = str(pe.role_name or "").lower()
        nick = str(emp.nick_name or "").lower()
        desc = str(emp.description or "").lower()
        is_lec = (rc == "lecturer") or ("hướng dẫn" in rn) or (nick == "lecturer") or ("giảng viên" in desc)
        info = {
            "id": str(emp.id),
            "name": emp.name or "",
            "code": emp.employee_no or "",
            "class_name": emp.work_location or "",
            "email": (emp.email or emp.other_email or "").strip(),
        }
        if is_lec:
            if str(emp.id) not in lec_ids:
                lec_ids.append(str(emp.id))
                lec_items.append(info)
        else:
            if str(emp.id) not in stu_ids:
                stu_ids.append(str(emp.id))
                stu_items.append(info)

    return {
        "student_ids": stu_ids,
        "students": stu_items,
        "lecturer_ids": lec_ids,
        "lecturers": lec_items,
    }


def _lecturer_owns_project(proj, roles_info, uid, user_name=""):
    if not proj:
        return False
    uid_s = str(uid or "").strip()
    if uid_s and uid_s in (roles_info.get("lecturer_ids") or []):
        return True
    if uid_s and proj.author_id and str(proj.author_id) == uid_s:
        return True
    nm = str(user_name or "").strip().lower()
    if nm and proj.manager and nm in str(proj.manager).lower():
        return True
    return False


def _student_owns_project(proj_id, emp_obj, roles_info):
    if not emp_obj:
        return False
    sid = str(emp_obj.id)
    if sid in (roles_info.get("student_ids") or []):
        return True
    tags = emp_obj.tags if isinstance(emp_obj.tags, dict) else {}
    reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
    if reg and reg.get("status") == "approved" and str(reg.get("project_id") or "") == str(proj_id):
        return True
    return False


def _find_defense_post(project_id):
    pid_str = str(project_id or "").strip()
    posts = (
        db.session.query(Post)
        .filter(Post.deleted == False, Post.category_name == DEFENSE_RECORD_CATEGORY)
        .order_by(Post.updated_at.desc())
        .all()
    )
    for po in posts:
        tags = po.tags if isinstance(po.tags, dict) else {}
        if str(tags.get("project_id") or "") == pid_str:
            return po
    return None


def _sanitize_file_meta(meta):
    if not isinstance(meta, dict) or not meta.get("url"):
        return None
    return {
        "name": str(meta.get("name") or "file"),
        "url": str(meta.get("url") or ""),
        "size": int(meta.get("size") or 0),
        "mime": str(meta.get("mime") or "application/octet-stream"),
        "uploaded_at": int(meta.get("uploaded_at") or 0),
    }


def _normalize_defense_config(raw_cfg=None):
    src = raw_cfg if isinstance(raw_cfg, dict) else {}
    raw_w = src.get("weights") if isinstance(src.get("weights"), dict) else {}
    try:
        wg = max(0.0, float(raw_w.get("gvhd", 0.30)))
        wp = max(0.0, float(raw_w.get("pb", 0.30)))
        wh = max(0.0, float(raw_w.get("hd", 0.40)))
    except Exception:
        wg, wp, wh = 0.30, 0.30, 0.40
    total_w = wg + wp + wh
    if total_w <= 0:
        wg, wp, wh = 0.30, 0.30, 0.40
        total_w = 1.0
    weights = {
        "gvhd": round(wg / total_w, 4),
        "pb": round(wp / total_w, 4),
        "hd": round(1.0 - round(wg / total_w, 4) - round(wp / total_w, 4), 4),
    }
    try:
        thresh = max(0.5, min(5.0, float(src.get("discrepancy_threshold", 2.0))))
    except Exception:
        thresh = 2.0

    raw_crit = src.get("rubric_criteria") if isinstance(src.get("rubric_criteria"), list) else []
    criteria = []
    for idx, c in enumerate(raw_crit, start=1):
        if not isinstance(c, dict):
            continue
        name = str(c.get("name") or "").strip()
        if not name:
            continue
        try:
            cw = max(0.01, float(c.get("weight") or 0.25))
        except Exception:
            cw = 0.25
        criteria.append({
            "id": str(c.get("id") or f"clo{idx}").strip() or f"clo{idx}",
            "clo": str(c.get("clo") or f"CLO{idx}").strip() or f"CLO{idx}",
            "name": name,
            "weight": cw,
        })
    if not criteria:
        criteria = [dict(x) for x in DEFAULT_DEFENSE_CONFIG["rubric_criteria"]]
    sum_cw = sum(c["weight"] for c in criteria)
    if sum_cw > 0:
        for c in criteria:
            c["weight"] = round(c["weight"] / sum_cw, 4)

    return {
        "weights": weights,
        "discrepancy_threshold": round(thresh, 2),
        "rubric_criteria": criteria,
    }


def _rubric_version(config):
    if not isinstance(config, dict) or not config.get("rubric_criteria"):
        return ""
    canonical = _json.dumps(config, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return "R-" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()[:12]


def _has_grades(tags):
    return any(tags.get(key) is not None and tags.get(key) != "" for key in ("score_gvhd", "score_pb", "score_hd", "final_score"))


def _rubric_label(record):
    config = record.get("grading_config")
    if not config:
        return "Chưa lưu Rubric gốc" if record.get("grading_config_status") == "legacy_missing" else "Chưa chấm"
    w = config["weights"]
    return f"{_rubric_version(config)} | GVHD {w['gvhd'] * 100:g}% / GVPB {w['pb'] * 100:g}% / HĐ {w['hd'] * 100:g}%"


def _rubric_overview_label(rows):
    versions = {_rubric_version(r.get("grading_config")) for r in rows}
    if len(versions) == 1 and "" not in versions:
        return _rubric_label(rows[0])
    return "Rubric lưu riêng theo từng đề tài; xem phiên bản và trọng số trong chi tiết."


def _calc_rank(score):
    if score is None:
        return ""
    s = float(score)
    if s >= 9.0:
        return "Xuất sắc"
    if s >= 8.0:
        return "Giỏi"
    if s >= 7.0:
        return "Khá"
    if s >= 5.5:
        return "Trung bình"
    if s >= 4.0:
        return "Đạt"
    return "Không đạt"


def _recompute_defense_scores(tags, def_cfg):
    # A captured configuration is authoritative even if a caller passes newer defaults.
    def_cfg = tags.get("grading_config") or def_cfg
    sg = tags.get("score_gvhd")
    sp = tags.get("score_pb")
    sh = tags.get("score_hd")
    entered = [float(x) for x in (sg, sp, sh) if x is not None and x != ""]
    spread = round(max(entered) - min(entered), 2) if len(entered) >= 2 else 0.0
    thresh = float((def_cfg or {}).get("discrepancy_threshold", 2.0))
    tags["score_spread"] = spread
    tags["has_discrepancy"] = bool(len(entered) >= 2 and spread >= thresh)

    if not tags.get("grading_config_pending_slots") and sg is not None and sp is not None and sh is not None and sg != "" and sp != "" and sh != "":
        w = (def_cfg or {}).get("weights") or DEFAULT_DEFENSE_CONFIG["weights"]
        final_val = round(float(sg) * float(w["gvhd"]) + float(sp) * float(w["pb"]) + float(sh) * float(w["hd"]), 2)
        tags["final_score"] = final_val
        tags["grade_letter"] = _calc_rank(final_val)
    else:
        tags["final_score"] = None
        tags["grade_letter"] = ""


def _serialize_council(po):
    tags = (po.tags if (po and isinstance(po.tags, dict)) else {}) or {}
    return {
        "id": str(po.id),
        "name": str(tags.get("name") or po.title or "Hội đồng bảo vệ"),
        "term_id": str(tags.get("term_id") or ""),
        "term_label": str(tags.get("term_label") or ""),
        "defense_date": str(tags.get("defense_date") or ""),
        "start_time": str(tags.get("start_time") or "08:00"),
        "slot_minutes": int(tags.get("slot_minutes") or 30),
        "room": str(tags.get("room") or ""),
        "chair_id": str(tags.get("chair_id") or ""),
        "chair_name": str(tags.get("chair_name") or ""),
        "secretary_id": str(tags.get("secretary_id") or ""),
        "secretary_name": str(tags.get("secretary_name") or ""),
        "member_ids": [str(x) for x in (tags.get("member_ids") or []) if x],
        "member_names": [str(x) for x in (tags.get("member_names") or []) if x],
        "slots": list(tags.get("slots") or []),
        "notes": str(tags.get("notes") or ""),
        "created_at": int(po.created_at or 0),
        "updated_at": int(po.updated_at or 0),
    }


def _council_member_id_set(council_dict):
    if not isinstance(council_dict, dict):
        return set()
    s = set()
    for k in ("chair_id", "secretary_id"):
        v = str(council_dict.get(k) or "").strip()
        if v:
            s.add(v)
    for m in (council_dict.get("member_ids") or []):
        if m:
            s.add(str(m).strip())
    return s


def _serialize_defense_record(po, proj, roles_info, term_label="", viewer_role="admin", viewer_uid="", council_map=None, grade_posts=None):
    tags = (po.tags if (po and isinstance(po.tags, dict)) else {}) or {}
    report_file = _sanitize_file_meta(tags.get("report_file"))
    slide_file = _sanitize_file_meta(tags.get("slide_file"))
    report_url = str(tags.get("report_url") or "").strip()
    slide_url = str(tags.get("slide_url") or "").strip()
    source_url = str(tags.get("source_url") or "").strip()
    demo_url = str(tags.get("demo_url") or "").strip()

    has_submission = bool(
        po and (report_file or slide_file or report_url or slide_url or source_url or demo_url)
    )
    raw_el = str(tags.get("eligibility") or "").strip().lower()
    if not has_submission:
        eligibility = "not_submitted"
    elif raw_el in VALID_ELIGIBILITY_STATES:
        eligibility = raw_el
    else:
        eligibility = "pending"

    stu_items = roles_info.get("students") or []
    lec_items = roles_info.get("lecturers") or []
    stu_labels = [
        (s["name"] + (f" ({s['code']})" if s.get("code") else ""))
        for s in stu_items
    ]
    lec_names = [l["name"] for l in lec_items if l.get("name")]
    lecturer_text = ", ".join(lec_names) if lec_names else str(proj.manager or "Chưa chỉ định")

    rev_id = str(tags.get("reviewer_id") or "")
    cid = str(tags.get("council_id") or "")
    c_obj = (council_map or {}).get(cid) if cid else None
    c_mems = _council_member_id_set(c_obj)
    if grade_posts is None:
        grade_posts = _council_grade_posts(proj.id) if po else []
    members, grades, hd_complete = _council_grade_summary(tags, c_obj, grade_posts)

    uid_s = str(viewer_uid or "").strip()
    my_roles = []
    if viewer_role == "admin":
        my_roles = ["gvhd", "pb"] + (["hd"] if uid_s in c_mems else [])
    elif viewer_role == "lecturer" and uid_s:
        if uid_s in (roles_info.get("lecturer_ids") or []):
            my_roles.append("gvhd")
        if rev_id and uid_s == rev_id:
            my_roles.append("pb")
        if uid_s in c_mems:
            my_roles.append("hd")

    published = bool(tags.get("scores_published"))
    locked = bool(tags.get("scores_locked"))
    is_admin = viewer_role == "admin"

    def _can_view_slot(slot_name):
        if is_admin or published:
            return True
        if viewer_role == "student":
            return False
        return slot_name in my_roles

    can_view_all = is_admin or published
    sg = tags.get("score_gvhd") if _can_view_slot("gvhd") else None
    sp = tags.get("score_pb") if _can_view_slot("pb") else None
    sh = tags.get("score_hd") if can_view_all else None
    member_names = {str(c_obj.get(k + "_id") or ""): str(c_obj.get(k + "_name") or "") for k in ("chair", "secretary")} if c_obj else {}
    if c_obj:
        member_names.update(zip(c_obj.get("member_ids") or [], c_obj.get("member_names") or []))
    hd_members = []
    for member_id in sorted(members):
        grade = grades.get(member_id)
        item = {"grader_id": member_id, "grader_name": member_names.get(member_id) or (grade or {}).get("grader_name") or "Thành viên Hội đồng", "submitted": bool(grade)}
        if grade and (can_view_all or (viewer_role != "student" and uid_s == member_id)):
            item.update({k: grade.get(k) for k in ("score", "criteria_scores", "comment", "graded_at", "rubric_config", "rubric_config_version")})
        hd_members.append(item)
    my_hd_grade = next((g for g in hd_members if g["grader_id"] == uid_s and "score" in g), None)

    return {
        "id": str(po.id) if po else "",
        "project_id": str(proj.id),
        "project_code": str(proj.code or "ĐATN"),
        "project_name": str(proj.name or "Đề tài ĐATN"),
        "project_status": int(proj.status or 0),
        "term_label": term_label or " • ".join([x for x in [str(proj.client_name or "").strip(), str(proj.client_no or "").strip()] if x]) or "—",
        "student_ids": roles_info.get("student_ids") or [],
        "students": stu_items,
        "students_text": ", ".join(stu_labels) if stu_labels else "Chưa gán SV",
        "lecturer_ids": roles_info.get("lecturer_ids") or [],
        "lecturer_text": lecturer_text,
        "my_defense_roles": my_roles,
        "has_submission": has_submission,
        "report_file": report_file,
        "report_url": report_url,
        "slide_file": slide_file,
        "slide_url": slide_url,
        "source_url": source_url,
        "demo_url": demo_url,
        "student_note": str(tags.get("student_note") or ""),
        "submitted_at": int(tags.get("submitted_at") or 0),
        "submitted_by_id": str(tags.get("submitted_by_id") or ""),
        "submitted_by_name": str(tags.get("submitted_by_name") or ""),
        "submission_revision": int(tags.get('submission_revision') or (1 if has_submission else 0)),
        "submission_revisions": copy.deepcopy(tags.get('submission_revisions') or []),
        "eligibility": eligibility,
        "eligibility_note": str(tags.get("eligibility_note") or ""),
        "eligibility_by_id": str(tags.get("eligibility_by_id") or ""),
        "eligibility_by_name": str(tags.get("eligibility_by_name") or ""),
        "eligibility_at": int(tags.get("eligibility_at") or 0),
        "reviewer_id": rev_id,
        "reviewer_name": str(tags.get("reviewer_name") or ""),
        "reviewer_assigned_at": int(tags.get("reviewer_assigned_at") or 0),
        "council_id": cid,
        "council_name": str(tags.get("council_name") or ""),
        "defense_date": str(tags.get("defense_date") or ""),
        "defense_start": str(tags.get("defense_start") or ""),
        "defense_end": str(tags.get("defense_end") or ""),
        "defense_room": str(tags.get("defense_room") or ""),
        "defense_order": int(tags.get("defense_order") or 0),
        "score_gvhd": sg,
        "rubric_gvhd": (tags.get("rubric_gvhd") or {}) if _can_view_slot("gvhd") else {},
        "comment_gvhd": str(tags.get("comment_gvhd") or "") if _can_view_slot("gvhd") else "",
        "gvhd_graded_at": int(tags.get("gvhd_graded_at") or 0) if _can_view_slot("gvhd") else 0,
        "gvhd_entered": tags.get("score_gvhd") is not None and tags.get("score_gvhd") != "",
        "score_pb": sp,
        "rubric_pb": (tags.get("rubric_pb") or {}) if _can_view_slot("pb") else {},
        "comment_pb": str(tags.get("comment_pb") or "") if _can_view_slot("pb") else "",
        "pb_graded_at": int(tags.get("pb_graded_at") or 0) if _can_view_slot("pb") else 0,
        "pb_entered": tags.get("score_pb") is not None and tags.get("score_pb") != "",
        "score_hd": sh,
        "rubric_hd": (tags.get("rubric_hd") or {}) if can_view_all else {},
        "comment_hd": str(tags.get("comment_hd") or "") if can_view_all else "",
        "hd_graded_at": int(tags.get("hd_graded_at") or 0) if can_view_all else 0,
        "hd_entered": tags.get("score_hd") is not None and tags.get("score_hd") != "",
        "hd_members": hd_members,
        "my_hd_grade": my_hd_grade,
        "hd_complete": hd_complete,
        "hd_required_count": len(members),
        "hd_submitted_count": len(grades),
        "hd_score_spread": float(tags.get("hd_score_spread") or 0) if can_view_all else 0,
        "hd_has_discrepancy": bool(tags.get("hd_has_discrepancy")) if can_view_all else False,
        "legacy_hd_grade": (tags.get("legacy_hd_grade") or {"score": tags.get("score_hd")}) if can_view_all and not grades and tags.get("score_hd") is not None and not tags.get("hd_grading_version") else (tags.get("legacy_hd_grade") if can_view_all else None),
        "grading_config": tags.get("grading_config"),
        "grading_config_version": _rubric_version(tags.get("grading_config")),
        "grading_config_captured_at": int(tags.get("grading_config_captured_at") or 0),
        "grading_config_captured_by": str(tags.get("grading_config_captured_by") or ""),
        "grading_config_status": "saved" if tags.get("grading_config") else ("legacy_missing" if _has_grades(tags) else "ungraded"),
        "grading_config_pending_slots": list(tags.get("grading_config_pending_slots") or []),
        "final_score": tags.get("final_score") if can_view_all else None,
        "grade_letter": str(tags.get("grade_letter") or "") if can_view_all else "",
        "score_spread": float(tags.get("score_spread") or 0.0) if can_view_all else 0.0,
        "has_discrepancy": bool(tags.get("has_discrepancy")) if can_view_all else False,
        "scores_published": published,
        "scores_locked": locked,
    }


def _safe_filename(orig_name):
    base = os.path.basename(str(orig_name or "file").strip())
    stem, ext = os.path.splitext(base)
    ext_low = ext.lower()
    clean_stem = re.sub(r"[^A-Za-z0-9._-]+", "_", stem).strip("._-") or "tailieu"
    return clean_stem[:60], ext_low


def _validate_url_or_empty(val):
    s = str(val or "").strip()
    if not s:
        return ""
    if not re.match(r"^https?://", s, flags=re.IGNORECASE):
        s = "https://" + s
    return s


@app.route("/api/v1/datn/defense/upload", methods=["POST"])
async def datn_defense_upload(request):
    sess_user = _df_session_user(request)
    if not sess_user or not sess_user.get("id"):
        return json({"error_code": "UNAUTHORIZED", "error_message": "Vui lòng đăng nhập lại."}, status=401)

    role = str(sess_user.get("role") or "student").lower()
    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")

    project_id = ""
    kind = "report"
    try:
        project_id = str((request.form.get("project_id") if request.form else "") or request.args.get("project_id") or "").strip()
        kind = str((request.form.get("kind") if request.form else "") or request.args.get("kind") or "report").strip().lower()
    except Exception:
        pass

    if not project_id:
        return json({"error_code": "PARAM_ERROR", "error_message": "Thiếu mã đề tài (project_id)."}, status=400)
    if kind not in ("report", "slide"):
        kind = "report"

    proj = db.session.query(Project).filter(Project.id == project_id, Project.deleted == False).first()
    if not proj:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy đề tài."}, status=404)

    roles_info = _extract_project_roles(proj.id)
    if role == "student":
        emp_self = db.session.query(Employee).filter(Employee.id == uid, Employee.deleted == False).first() if uid else None
        if not _student_owns_project(proj.id, emp_self, roles_info):
            return json({"error_code": "FORBIDDEN", "error_message": "Bạn không thuộc đề tài này."}, status=403)
    elif role == "lecturer":
        uname = sess_user.get("name") or sess_user.get("display_name") or ""
        if not _lecturer_owns_project(proj, roles_info, uid, uname):
            return json({"error_code": "FORBIDDEN", "error_message": "Bạn không hướng dẫn đề tài này."}, status=403)

    file_obj = None
    if request.files:
        file_obj = request.files.get("file") or (request.files.getlist("files") or [None])[0]
    if not file_obj or not getattr(file_obj, "body", None):
        return json({"error_code": "PARAM_ERROR", "error_message": "Chưa chọn tệp tin tải lên."}, status=400)

    body_bytes = file_obj.body
    if len(body_bytes) > MAX_UPLOAD_BYTES:
        return json({"error_code": "FILE_TOO_LARGE", "error_message": "Dung lượng tệp tối đa là 25MB."}, status=400)

    orig_name = str(getattr(file_obj, "name", None) or "tailieu.pdf")
    clean_stem, ext_low = _safe_filename(orig_name)
    if ext_low not in ALLOWED_UPLOAD_EXTS:
        return json({
            "error_code": "INVALID_FILE_TYPE",
            "error_message": "Chỉ hỗ trợ tệp định dạng PDF, Word (.doc/.docx), PowerPoint (.ppt/.pptx), hoặc nén (.zip/.rar).",
        }, status=400)

    proj_dir = os.path.join(DEFENSE_UPLOAD_ROOT, str(proj.id))
    os.makedirs(proj_dir, exist_ok=True)
    stored_name = f"{kind}_{_uuid.uuid4().hex[:10]}_{clean_stem}{ext_low}"
    target_path = os.path.join(proj_dir, stored_name)
    with open(target_path, "wb") as fh:
        fh.write(body_bytes)

    mime_type = str(getattr(file_obj, "type", None) or mimetypes.guess_type(orig_name)[0] or "application/octet-stream")
    file_url = f"/api/v1/datn/defense/file/{proj.id}/{stored_name}"

    return json({
        "error_code": 0,
        "message": "Tải tệp lên thành công!",
        "data": {
            "kind": kind,
            "name": os.path.basename(orig_name),
            "url": file_url,
            "size": len(body_bytes),
            "mime": mime_type,
            "uploaded_at": floor(time.time()),
        },
    })


@app.route("/api/v1/datn/defense/file/<project_id>/<filename>", methods=["GET"])
async def datn_defense_download_file(request, project_id=None, filename=None):
    sess_user = _df_session_user(request)
    if not sess_user or not sess_user.get("id"):
        return json({"error_code": "UNAUTHORIZED", "error_message": "Vui lòng đăng nhập để tải tài liệu."}, status=401)

    pid = str(project_id or "").strip()
    fname = os.path.basename(str(filename or "").strip())
    if not pid or not fname or "/" in fname or "\\" in fname or ".." in fname:
        return json({"error_code": "PARAM_ERROR", "error_message": "Đường dẫn tệp không hợp lệ."}, status=400)

    proj = db.session.query(Project).filter(Project.id == pid, Project.deleted == False).first()
    if not proj:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy đề tài."}, status=404)

    role = str(sess_user.get("role") or "student").lower()
    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")
    roles_info = _extract_project_roles(proj.id)
    if role == "student":
        emp_self = db.session.query(Employee).filter(Employee.id == uid, Employee.deleted == False).first() if uid else None
        if not _student_owns_project(proj.id, emp_self, roles_info):
            return json({"error_code": "FORBIDDEN", "error_message": "Không có quyền truy cập tệp của đề tài khác."}, status=403)
    elif role == "lecturer":
        uname = sess_user.get("name") or sess_user.get("display_name") or ""
        po = _find_defense_post(proj.id)
        ptags = (po.tags or {}) if (po and isinstance(po.tags, dict)) else {}
        rev_id = str(ptags.get("reviewer_id") or "")
        cid = str(ptags.get("council_id") or "")
        is_c_mem = False
        if cid:
            c_po = db.session.query(Post).filter(Post.id == cid, Post.deleted == False).first()
            if c_po:
                is_c_mem = uid in _council_member_id_set(_serialize_council(c_po))
        if not _lecturer_owns_project(proj, roles_info, uid, uname) and not (uid and rev_id == uid) and not is_c_mem:
            return json({"error_code": "FORBIDDEN", "error_message": "Bạn không phụ trách đề tài này."}, status=403)

    proj_dir = os.path.abspath(os.path.join(DEFENSE_UPLOAD_ROOT, pid))
    full_path = os.path.abspath(os.path.join(proj_dir, fname))
    if not full_path.startswith(proj_dir + os.sep) or not os.path.isfile(full_path):
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy tệp trên máy chủ."}, status=404)

    with open(full_path, "rb") as fh:
        data = fh.read()
    mime_type = mimetypes.guess_type(fname)[0] or "application/octet-stream"
    disp_mode = "inline" if mime_type == "application/pdf" else "attachment"
    return raw_response(
        data,
        headers={
            "Content-Type": mime_type,
            "Content-Disposition": f'{disp_mode}; filename="{fname}"',
        },
    )


@app.route("/api/v1/datn/defense/records", methods=["GET"])
async def datn_defense_list_records(request):
    from application.controllers.api_auth import (
        load_system_settings,
        ensure_terms_seeded,
        find_term_by_id,
        project_matches_term,
    )

    sess_user = _df_session_user(request)
    if not sess_user or not sess_user.get("id"):
        return json({"error_code": "UNAUTHORIZED", "error_message": "Vui lòng đăng nhập lại."}, status=401)

    role = str(sess_user.get("role") or "admin").lower()
    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")
    uname = str(sess_user.get("name") or sess_user.get("display_name") or "")

    req_term_id = str(request.args.get("term_id") or "").strip()
    req_proj_id = str(request.args.get("project_id") or "").strip()

    settings = ensure_terms_seeded(load_system_settings())
    active_term = find_term_by_id(settings, req_term_id) if req_term_id else None

    all_projs = db.session.query(Project).filter(Project.deleted == False).all()
    all_emps = db.session.query(Employee).filter(Employee.deleted == False).all()
    emp_map = {str(e.id): e for e in all_emps}

    all_pes = db.session.query(ProjectEmployee).all()
    pes_by_proj = {}
    for pe in all_pes:
        if pe.project_id:
            pes_by_proj.setdefault(str(pe.project_id), []).append(pe)

    def_posts = (
        db.session.query(Post)
        .filter(Post.deleted == False, Post.category_name == DEFENSE_RECORD_CATEGORY)
        .order_by(Post.updated_at.desc())
        .all()
    )
    post_by_proj = {}
    for po in def_posts:
        if not _is_defense_post(po):
            continue
        tags = po.tags if isinstance(po.tags, dict) else {}
        pid = str(tags.get("project_id") or "")
        if pid and pid not in post_by_proj:
            post_by_proj[pid] = po

    council_posts = (
        db.session.query(Post)
        .filter(Post.deleted == False, Post.category_name == COUNCIL_CATEGORY)
        .order_by(Post.created_at.desc())
        .all()
    )
    councils = [_serialize_council(c) for c in council_posts]
    council_map = {c["id"]: c for c in councils}
    grades_by_project = {}
    for grade in _council_grade_posts():
        grades_by_project.setdefault(str((grade.tags or {}).get("project_id") or ""), []).append(grade)

    def_cfg = _normalize_defense_config(settings.get("defense_config"))

    emp_self = emp_map.get(uid) if uid else None
    records = []
    for p in all_projs:
        if p.status in (0, 4):
            continue
        pid = str(p.id)
        if req_proj_id and req_proj_id != "__all__" and pid != req_proj_id:
            continue
        if role != "student" and active_term and not project_matches_term(p, active_term):
            continue

        roles_info = _extract_project_roles(p.id, emp_map=emp_map, pe_rows=pes_by_proj.get(pid, []))
        po = post_by_proj.get(pid)
        ptags = (po.tags if (po and isinstance(po.tags, dict)) else {}) or {}

        if role == "student":
            if not _student_owns_project(p.id, emp_self, roles_info):
                continue
        elif role == "lecturer":
            is_gvhd = _lecturer_owns_project(p, roles_info, uid, uname)
            is_pb = bool(uid and str(ptags.get("reviewer_id") or "") == uid)
            cid = str(ptags.get("council_id") or "")
            is_hd = bool(uid and cid and uid in _council_member_id_set(council_map.get(cid)))
            if not (is_gvhd or is_pb or is_hd):
                continue
        else:
            if not roles_info["students"] and not po and p.status not in (2, 3):
                continue

        records.append(_serialize_defense_record(
            po, p, roles_info, viewer_role=role, viewer_uid=uid, council_map=council_map, grade_posts=grades_by_project.get(pid, [])
        ))

    order_rank = {"pending": 0, "needs_revision": 1, "not_submitted": 2, "eligible": 3, "not_eligible": 4}
    records.sort(key=lambda r: (order_rank.get(r["eligibility"], 9), -(r.get("submitted_at") or 0), r.get("project_code") or ""))

    stats = {
        "total": len(records),
        "not_submitted": sum(1 for r in records if r["eligibility"] == "not_submitted"),
        "pending": sum(1 for r in records if r["eligibility"] == "pending"),
        "eligible": sum(1 for r in records if r["eligibility"] == "eligible"),
        "needs_revision": sum(1 for r in records if r["eligibility"] == "needs_revision"),
        "not_eligible": sum(1 for r in records if r["eligibility"] == "not_eligible"),
        "reviewer_assigned": sum(1 for r in records if r.get("reviewer_id")),
        "council_assigned": sum(1 for r in records if r.get("council_id")),
        "graded": sum(1 for r in records if r.get("final_score") is not None),
        "published": sum(1 for r in records if r.get("scores_published")),
    }

    lecturers = []
    for e in all_emps:
        nick = str(e.nick_name or "").lower()
        desc = str(e.description or "").lower()
        if nick == "lecturer" or "giảng viên" in desc:
            lecturers.append({"id": str(e.id), "name": e.name or "", "code": e.employee_no or "", "email": e.email or ""})
    lecturers.sort(key=lambda x: x["name"])

    return json({
        "error_code": 0,
        "role": role,
        "viewer_uid": uid,
        "stats": stats,
        "config": def_cfg,
        "config_version": _rubric_version(def_cfg),
        "councils": councils,
        "lecturers": lecturers,
        "objects": records,
    })


@app.route("/api/v1/datn/defense/submission", methods=["POST"])
@serialize_defense_changes
async def datn_defense_submit(request):
    sess_user = _df_session_user(request)
    if not sess_user or not sess_user.get("id"):
        return json({"error_code": "UNAUTHORIZED", "error_message": "Vui lòng đăng nhập lại."}, status=401)

    role = str(sess_user.get("role") or "student").lower()
    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")
    uname = str(sess_user.get("name") or sess_user.get("display_name") or "Sinh viên")

    body = _df_read_body(request)
    project_id = str(body.get("project_id") or "").strip()
    if not project_id:
        return json({"error_code": "PARAM_ERROR", "error_message": "Thiếu mã đề tài (project_id)."}, status=400)

    proj = db.session.query(Project).filter(Project.id == project_id, Project.deleted == False).first()
    if not proj:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy đề tài."}, status=404)

    roles_info = _extract_project_roles(proj.id)
    if role == "student":
        emp_self = db.session.query(Employee).filter(Employee.id == uid, Employee.deleted == False).first() if uid else None
        if not _student_owns_project(proj.id, emp_self, roles_info):
            return json({"error_code": "FORBIDDEN", "error_message": "Bạn không có quyền nộp hồ sơ cho đề tài này."}, status=403)
    elif role == "lecturer":
        return json({"error_code": "FORBIDDEN", "error_message": "Giảng viên vui lòng sử dụng chức năng xét điều kiện bảo vệ."}, status=403)

    po = _find_defense_post(proj.id)
    existing_tags = (dict(po.tags) if (po and isinstance(po.tags, dict)) else {})
    if role == "student" and str(existing_tags.get("eligibility") or "").lower() == "eligible":
        return json({
            "error_code": "LOCKED",
            "error_message": "Hồ sơ đã được GVHD duyệt Đủ điều kiện bảo vệ. Liên hệ GVHD nếu cần mở lại để cập nhật.",
        }, status=400)

    report_file = _sanitize_file_meta(body.get("report_file"))
    slide_file = _sanitize_file_meta(body.get("slide_file"))
    report_url = _validate_url_or_empty(body.get("report_url"))
    slide_url = _validate_url_or_empty(body.get("slide_url"))
    source_url = _validate_url_or_empty(body.get("source_url"))
    demo_url = _validate_url_or_empty(body.get("demo_url"))
    student_note = str(body.get("student_note") or "").strip()

    if not any([report_file, slide_file, report_url, slide_url, source_url, demo_url]):
        return json({
            "error_code": "PARAM_ERROR",
            "error_message": "Vui lòng tải lên ít nhất 1 tệp (Khóa luận / Slide) hoặc nhập link GitHub / Demo.",
        }, status=400)

    now_ts = floor(time.time())
    term_lbl = " • ".join([x for x in [str(proj.client_name or "").strip(), str(proj.client_no or "").strip()] if x]) or ""

    new_tags = dict(existing_tags)
    has_previous = any(existing_tags.get(k) for k in ('report_file', 'report_url', 'slide_file', 'slide_url', 'source_url', 'demo_url'))
    previous_revision = int(existing_tags.get('submission_revision') or (1 if has_previous else 0))
    if has_previous:
        history = copy.deepcopy(existing_tags.get('submission_revisions') or [])
        history.append(dict({k: copy.deepcopy(existing_tags.get(k)) for k in DOSSIER_FIELDS}, revision=previous_revision))
        new_tags['submission_revisions'] = history
    new_tags['submission_revision'] = previous_revision + 1
    new_tags.update({
        "kind": "datn_defense_record",
        "project_id": str(proj.id),
        "project_code": str(proj.code or "ĐATN"),
        "project_name": str(proj.name or "Đề tài ĐATN"),
        "term_label": term_lbl,
        "student_ids": roles_info.get("student_ids") or [],
        "lecturer_ids": roles_info.get("lecturer_ids") or [],
        "report_file": report_file,
        "report_url": report_url,
        "slide_file": slide_file,
        "slide_url": slide_url,
        "source_url": source_url,
        "demo_url": demo_url,
        "student_note": student_note,
        "submitted_at": now_ts,
        "submitted_by_id": uid,
        "submitted_by_name": uname,
        "eligibility": "pending",
        "eligibility_note": "",
        "eligibility_by_id": "",
        "eligibility_by_name": "",
        "eligibility_at": 0,
    })

    if not po:
        po = Post(
            title=f"Hồ sơ bảo vệ: {proj.code or 'ĐATN'} - {proj.name or ''}"[:240],
            description=student_note[:240] if student_note else f"{uname} nộp hồ sơ cuối kỳ",
            content=student_note or "Hồ sơ bảo vệ cuối kỳ ĐATN",
            category_name=DEFENSE_RECORD_CATEGORY,
            author_employee_id=uid or None,
            author_name=uname,
            created_at=now_ts,
            updated_at=now_ts,
            publish_at=now_ts,
            deleted=False,
            tags=new_tags,
        )
        db.session.add(po)
    else:
        po.title = f"Hồ sơ bảo vệ: {proj.code or 'ĐATN'} - {proj.name or ''}"[:240]
        po.description = student_note[:240] if student_note else po.description
        po.content = student_note or po.content
        po.updated_at = now_ts
        po.tags = new_tags
        flag_modified(po, "tags")

    db.session.commit()

    record_activity_log(
        request=request,
        action="SUBMIT",
        subject="DefenseRecord",
        record_id=str(proj.id),
        project_id=str(proj.id),
        summary=f"{uname} nộp hồ sơ bảo vệ cuối kỳ cho đề tài {proj.code or proj.name}",
        content_changed={
            "project_code": proj.code or "",
            "has_report_file": bool(report_file),
            "has_slide_file": bool(slide_file),
            "has_source_url": bool(source_url),
            "has_demo_url": bool(demo_url),
        },
    )

    try:
        import threading
        from application.controllers.api_weekly_report import _lookup_project_role_emails
        from application.controllers.mail_helper import send_defense_submitted_email, get_smtp_config
        _, _, smtp_acct, smtp_pw = get_smtp_config()
        if smtp_acct and smtp_pw:
            lec_emails = _lookup_project_role_emails(str(proj.id), "lecturer")
            if lec_emails:
                def _send_mail_bg(recips):
                    for l_name, l_email in recips:
                        try:
                            send_defense_submitted_email(
                                lecturer_name=l_name or "Giảng viên",
                                lecturer_email=l_email,
                                student_name=uname,
                                project_code=proj.code or "",
                                project_name=proj.name or "",
                                has_report=bool(report_file or report_url),
                                has_slide=bool(slide_file or slide_url),
                                source_url=source_url,
                                demo_url=demo_url,
                            )
                        except Exception:
                            pass
                threading.Thread(target=_send_mail_bg, args=(lec_emails,), daemon=True).start()
    except Exception:
        pass

    return json({
        "error_code": 0,
        "message": "Đã nộp hồ sơ bảo vệ cuối kỳ thành công! Đang chờ GVHD xét điều kiện.",
        "data": _serialize_defense_record(po, proj, roles_info),
    })


@app.route("/api/v1/datn/defense/eligibility", methods=["POST"])
@serialize_defense_changes
async def datn_defense_set_eligibility(request):
    sess_user = _df_session_user(request)
    if not sess_user or not sess_user.get("id"):
        return json({"error_code": "UNAUTHORIZED", "error_message": "Vui lòng đăng nhập lại."}, status=401)

    role = str(sess_user.get("role") or "student").lower()
    if role == "student":
        return json({"error_code": "FORBIDDEN", "error_message": "Sinh viên không có quyền xét điều kiện bảo vệ."}, status=403)

    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")
    uname = str(sess_user.get("name") or sess_user.get("display_name") or ("Quản trị viên" if role == "admin" else "Giảng viên"))

    body = _df_read_body(request)
    project_id = str(body.get("project_id") or "").strip()
    eligibility = str(body.get("eligibility") or "").strip().lower()
    note = str(body.get("eligibility_note") or "").strip()

    if not project_id or eligibility not in VALID_ELIGIBILITY_STATES:
        return json({"error_code": "PARAM_ERROR", "error_message": "Thiếu đề tài hoặc trạng thái xét duyệt không hợp lệ."}, status=400)
    if eligibility in ("needs_revision", "not_eligible") and not note:
        return json({"error_code": "PARAM_ERROR", "error_message": "Vui lòng nhập nhận xét / lý do khi yêu cầu bổ sung hoặc chưa đủ điều kiện."}, status=400)

    proj = db.session.query(Project).filter(Project.id == project_id, Project.deleted == False).first()
    if not proj:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy đề tài."}, status=404)

    roles_info = _extract_project_roles(proj.id)
    if role == "lecturer" and not _lecturer_owns_project(proj, roles_info, uid, uname):
        return json({"error_code": "FORBIDDEN", "error_message": "Bạn chỉ có thể xét điều kiện cho đề tài mình hướng dẫn."}, status=403)

    po = _find_defense_post(proj.id)
    if not po:
        return json({
            "error_code": "NOT_SUBMITTED",
            "error_message": "Sinh viên chưa nộp hồ sơ bảo vệ cuối kỳ cho đề tài này.",
        }, status=400)

    now_ts = floor(time.time())
    tags = dict(po.tags) if isinstance(po.tags, dict) else {}
    if eligibility == 'eligible':
        from application.controllers.api_milestone import milestone_completion
        if not milestone_completion(proj.id):
            return json({'error_code': 'MILESTONES_INCOMPLETE',
                         'error_message': 'Cần đạt đủ G1 Đề cương, G2 Giữa kỳ và G3 Nộp quyển trước khi xét đủ điều kiện bảo vệ.'}, status=409)
    tags.update({
        "eligibility": eligibility,
        "eligibility_note": note,
        "eligibility_by_id": uid,
        "eligibility_by_name": uname,
        "eligibility_at": now_ts,
    })
    po.tags = tags
    po.updated_at = now_ts
    flag_modified(po, "tags")
    db.session.commit()

    action_map = {
        "eligible": ("APPROVE", "Đủ điều kiện bảo vệ"),
        "needs_revision": ("UPDATE", "Yêu cầu bổ sung hồ sơ bảo vệ"),
        "not_eligible": ("REJECT", "Không đủ điều kiện bảo vệ"),
        "pending": ("UPDATE", "Mở lại trạng thái chờ xét duyệt"),
    }
    act_code, act_label = action_map.get(eligibility, ("UPDATE", eligibility))

    record_activity_log(
        request=request,
        action=act_code,
        subject="DefenseRecord",
        record_id=str(proj.id),
        project_id=str(proj.id),
        summary=f"{uname}: {act_label} — đề tài {proj.code or proj.name}",
        content_changed={"eligibility": eligibility, "note": note, "project_code": proj.code or ""},
    )

    try:
        if eligibility in ("eligible", "needs_revision", "not_eligible"):
            import threading
            from application.controllers.api_weekly_report import _lookup_project_role_emails
            from application.controllers.mail_helper import send_defense_eligibility_email, get_smtp_config
            _, _, smtp_acct, smtp_pw = get_smtp_config()
            if smtp_acct and smtp_pw:
                stu_emails = _lookup_project_role_emails(str(proj.id), "student")
                if stu_emails:
                    def _send_el_bg(recips):
                        for s_name, s_email in recips:
                            try:
                                send_defense_eligibility_email(
                                    student_name=s_name or "Sinh viên",
                                    student_email=s_email,
                                    reviewer_name=uname,
                                    project_code=proj.code or "",
                                    project_name=proj.name or "",
                                    eligibility=eligibility,
                                    note=note,
                                )
                            except Exception:
                                pass
                    threading.Thread(target=_send_el_bg, args=(stu_emails,), daemon=True).start()
    except Exception:
        pass

    return json({
        "error_code": 0,
        "message": f"Đã cập nhật trạng thái: {act_label}.",
        "data": _serialize_defense_record(po, proj, roles_info, viewer_role=role, viewer_uid=uid),
    })


# ==================== STAGE 2 & 3: CONFIG, REVIEWER, COUNCIL, RUBRIC GRADING ====================

@app.route("/api/v1/datn/defense/config", methods=["GET", "POST"])
@serialize_defense_changes
async def datn_defense_config(request):
    from application.controllers.api_auth import load_system_settings, save_system_settings, ensure_terms_seeded

    sess_user = _df_session_user(request)
    if not sess_user or not sess_user.get("id"):
        return json({"error_code": "UNAUTHORIZED", "error_message": "Vui lòng đăng nhập lại."}, status=401)

    settings = ensure_terms_seeded(load_system_settings())
    if request.method == "GET":
        config = _normalize_defense_config(settings.get("defense_config"))
        return json({"error_code": 0, "config": config, "config_version": _rubric_version(config)})

    if str(sess_user.get("role") or "").lower() != "admin":
        return json({"error_code": "FORBIDDEN", "error_message": "Chỉ Quản trị viên mới có quyền cấu hình Rubric & trọng số."}, status=403)

    body = _df_read_body(request)
    cfg = _normalize_defense_config(body)
    settings["defense_config"] = cfg
    save_system_settings(settings)

    record_activity_log(
        request=request,
        action="UPDATE",
        subject="Settings",
        summary="Cập nhật cấu hình Rubric OBE & trọng số chấm điểm ĐATN",
        content_changed=cfg,
    )
    return json({"error_code": 0, "message": "Đã lưu Rubric mới. Bảng điểm đã chấm giữ nguyên phiên bản và điểm đã lưu.", "config": cfg, "config_version": _rubric_version(cfg)})


@app.route("/api/v1/datn/defense/assign-reviewer", methods=["POST"])
@serialize_defense_changes
async def datn_defense_assign_reviewer(request):
    sess_user = _df_session_user(request)
    if not sess_user or not sess_user.get("id"):
        return json({"error_code": "UNAUTHORIZED", "error_message": "Vui lòng đăng nhập lại."}, status=401)
    if str(sess_user.get("role") or "").lower() != "admin":
        return json({"error_code": "FORBIDDEN", "error_message": "Chỉ Quản trị viên mới có quyền phân công GV Phản biện."}, status=403)

    body = _df_read_body(request)
    project_id = str(body.get("project_id") or "").strip()
    reviewer_id = str(body.get("reviewer_id") or "").strip()
    if not project_id:
        return json({"error_code": "PARAM_ERROR", "error_message": "Thiếu mã đề tài."}, status=400)

    proj = db.session.query(Project).filter(Project.id == project_id, Project.deleted == False).first()
    if not proj:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy đề tài."}, status=404)

    roles_info = _extract_project_roles(proj.id)
    po = _find_defense_post(proj.id)
    if not po:
        return json({"error_code": "NOT_SUBMITTED", "error_message": "Đề tài chưa có hồ sơ bảo vệ cuối kỳ."}, status=400)

    tags = dict(po.tags) if isinstance(po.tags, dict) else {}
    reviewer_name = ""
    if reviewer_id:
        if str(tags.get("eligibility") or "").lower() != "eligible":
            return json({"error_code": "NOT_ELIGIBLE", "error_message": "Chỉ phân công GV Phản biện cho đề tài Đủ điều kiện bảo vệ."}, status=400)
        if reviewer_id in (roles_info.get("lecturer_ids") or []):
            return json({"error_code": "CONFLICT_GVHD", "error_message": "Không thể phân công trùng với Giảng viên Hướng dẫn của đề tài này."}, status=400)
        rev_emp = db.session.query(Employee).filter(Employee.id == reviewer_id, Employee.deleted == False).first()
        if not rev_emp:
            return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy Giảng viên Phản biện."}, status=404)
        reviewer_name = rev_emp.name or ""

    now_ts = floor(time.time())
    tags["reviewer_id"] = reviewer_id
    tags["reviewer_name"] = reviewer_name
    tags["reviewer_assigned_at"] = now_ts if reviewer_id else 0
    po.tags = tags
    po.updated_at = now_ts
    flag_modified(po, "tags")
    db.session.commit()

    record_activity_log(
        request=request,
        action="UPDATE",
        subject="DefenseRecord",
        record_id=str(proj.id),
        project_id=str(proj.id),
        summary=f"Phân công GVPB {reviewer_name or '(Bỏ phân công)'} cho đề tài {proj.code or proj.name}",
        content_changed={"project_code": proj.code or "", "reviewer_id": reviewer_id, "reviewer_name": reviewer_name},
    )
    return json({
        "error_code": 0,
        "message": f"Đã phân công GV Phản biện: {reviewer_name}" if reviewer_name else "Đã bỏ phân công GV Phản biện.",
        "data": _serialize_defense_record(po, proj, roles_info),
    })


def _sync_council_slots_to_records(council_po, council_tags, previous_project_ids=None):
    """Apply or clear council/schedule tags on each assigned DATN_DEFENSE_RECORD."""
    slots = council_tags.get("slots") or []
    slot_by_pid = {str(s.get("project_id") or ""): s for s in slots if s.get("project_id")}
    prev_set = set(str(x) for x in (previous_project_ids or []) if x)
    now_ts = floor(time.time())
    cid = str(council_po.id)

    for pid in prev_set - set(slot_by_pid.keys()):
        r_po = _find_defense_post(pid)
        if r_po and isinstance(r_po.tags, dict):
            rt = dict(r_po.tags)
            if str(rt.get("council_id") or "") == cid:
                for k in ("council_id", "council_name", "defense_date", "defense_start", "defense_end", "defense_room"):
                    rt[k] = ""
                rt["defense_order"] = 0
                r_po.tags = rt
                r_po.updated_at = now_ts
                flag_modified(r_po, "tags")

    for pid, sl in slot_by_pid.items():
        r_po = _find_defense_post(pid)
        if r_po:
            rt = dict(r_po.tags) if isinstance(r_po.tags, dict) else {}
            rt.update({
                "council_id": cid,
                "council_name": council_tags.get("name") or "",
                "defense_date": council_tags.get("defense_date") or "",
                "defense_start": sl.get("start_time") or "",
                "defense_end": sl.get("end_time") or "",
                "defense_room": council_tags.get("room") or "",
                "defense_order": int(sl.get("order") or 0),
            })
            r_po.tags = rt
            r_po.updated_at = now_ts
            flag_modified(r_po, "tags")


def _build_council_payload_and_slots(body, settings, current_council_id=""):
    from application.controllers.api_auth import find_term_by_id

    name = str(body.get("name") or "").strip()
    if not name:
        return None, "Vui lòng nhập tên Hội đồng bảo vệ."
    defense_date = str(body.get("defense_date") or "").strip()[:10]
    try:
        d_obj = _dt.strptime(defense_date, "%Y-%m-%d")
    except Exception:
        return None, "Ngày bảo vệ không hợp lệ (YYYY-MM-DD)."

    start_hhmm = str(body.get("start_time") or "08:00").strip()
    m_hm = re.fullmatch(r"([01]?\d|2[0-3]):([0-5]\d)", start_hhmm)
    if not m_hm:
        return None, "Giờ bắt đầu không hợp lệ (HH:MM)."
    start_min = int(m_hm.group(1)) * 60 + int(m_hm.group(2))
    try:
        slot_min = max(10, min(120, int(body.get("slot_minutes") or 30)))
    except Exception:
        slot_min = 30

    term_id = str(body.get("term_id") or "").strip()
    term_obj = find_term_by_id(settings, term_id) if term_id else None
    term_label = (
        " • ".join([x for x in [str(term_obj.get("cohort") or "").strip(), str(term_obj.get("batch") or "").strip()] if x])
        if term_obj else ""
    )

    all_emps = db.session.query(Employee).filter(Employee.deleted == False).all()
    emp_map = {str(e.id): e for e in all_emps}

    chair_id = str(body.get("chair_id") or "").strip()
    secretary_id = str(body.get("secretary_id") or "").strip()
    member_ids = [str(x).strip() for x in (body.get("member_ids") or []) if str(x).strip()]
    roster = set(member_ids + [chair_id, secretary_id])
    if not chair_id or not secretary_id or chair_id == secretary_id:
        return None, "Vui lòng chọn Chủ tịch và Thư ký là hai giảng viên khác nhau."
    if any(uid not in emp_map or str(emp_map[uid].nick_name or "").lower() != "lecturer" for uid in roster):
        return None, "Thành viên Hội đồng phải là giảng viên còn tồn tại trong hệ thống."
    chair_name = (emp_map[chair_id].name if chair_id in emp_map else "")
    secretary_name = (emp_map[secretary_id].name if secretary_id in emp_map else "")
    member_names = [emp_map[m].name for m in member_ids if m in emp_map]

    project_ids = []
    for raw_pid in (body.get("project_ids") or []):
        ps = str(raw_pid or "").strip()
        if ps and ps not in project_ids:
            project_ids.append(ps)

    all_projs = db.session.query(Project).filter(Project.deleted == False).all()
    proj_map = {str(p.id): p for p in all_projs}
    slots = []
    for pid in project_ids:
        pr = proj_map.get(pid)
        if not pr:
            continue
        r_po = _find_defense_post(pid)
        if not r_po or str((r_po.tags or {}).get("eligibility") or "").lower() != "eligible":
            return None, f"Đề tài {pr.code or pid} chưa Đủ điều kiện bảo vệ nên không thể xếp vào Hội đồng."
        if (r_po.tags or {}).get("scores_locked"):
            return None, f"Bảng điểm {pr.code or pid} đã khóa; không thể sửa Hội đồng."
        assigned = str((r_po.tags or {}).get("council_id") or "")
        if assigned and assigned != current_council_id:
            return None, f"Đề tài {pr.code or pid} đã thuộc một Hội đồng khác."
        t0 = start_min + len(slots) * slot_min
        t1 = t0 + slot_min
        if t1 >= 24 * 60:
            return None, "Lịch bảo vệ vượt ngày đã chọn. Vui lòng chọn giờ bắt đầu sớm hơn, giảm thời lượng hoặc chia đề tài sang Hội đồng ngày khác."
        s_str = f"{(t0 // 60) % 24:02d}:{t0 % 60:02d}"
        e_str = f"{(t1 // 60) % 24:02d}:{t1 % 60:02d}"
        roles = _extract_project_roles(pr.id, emp_map=emp_map)
        slots.append({
            "order": len(slots) + 1,
            "project_id": pid,
            "project_code": str(pr.code or "ĐATN"),
            "project_name": str(pr.name or ""),
            "students_text": ", ".join(s["name"] for s in roles["students"] if s.get("name")) or "Chưa gán SV",
            "lecturer_text": ", ".join(l["name"] for l in roles["lecturers"] if l.get("name")) or str(pr.manager or ""),
            "start_time": s_str,
            "end_time": e_str,
        })

    tags = {
        "kind": "datn_council",
        "name": name,
        "term_id": term_id,
        "term_label": term_label,
        "defense_date": d_obj.strftime("%Y-%m-%d"),
        "start_time": f"{start_min // 60:02d}:{start_min % 60:02d}",
        "slot_minutes": slot_min,
        "room": str(body.get("room") or "").strip(),
        "chair_id": chair_id,
        "chair_name": chair_name,
        "secretary_id": secretary_id,
        "secretary_name": secretary_name,
        "member_ids": member_ids,
        "member_names": member_names,
        "notes": str(body.get("notes") or "").strip(),
        "slots": slots,
    }
    return tags, None


@app.route("/api/v1/datn/councils", methods=["GET", "POST"])
@serialize_defense_changes
async def datn_councils_endpoint(request):
    from application.controllers.api_auth import load_system_settings, ensure_terms_seeded

    sess_user = _df_session_user(request)
    if not sess_user or not sess_user.get("id"):
        return json({"error_code": "UNAUTHORIZED", "error_message": "Vui lòng đăng nhập lại."}, status=401)
    role = str(sess_user.get("role") or "admin").lower()
    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")

    if request.method == "GET":
        req_term_id = str(request.args.get("term_id") or "").strip()
        rows = (
            db.session.query(Post)
            .filter(Post.deleted == False, Post.category_name == COUNCIL_CATEGORY)
            .order_by(Post.created_at.desc())
            .all()
        )
        all_projs = db.session.query(Project).filter(Project.deleted == False).all()
        proj_map = {str(p.id): p for p in all_projs}
        emp_self = db.session.query(Employee).filter(Employee.id == uid, Employee.deleted == False).first() if uid else None
        out = []
        for po in rows:
            c = _serialize_council(po)
            if req_term_id and c["term_id"] and c["term_id"] != req_term_id and role != "student":
                continue
            if role == "student":
                visible = False
                for sl in c["slots"]:
                    pr = proj_map.get(str(sl.get("project_id") or ""))
                    if pr and _student_owns_project(pr.id, emp_self, _extract_project_roles(pr.id)):
                        visible = True
                        break
                if not visible:
                    continue
            elif role == "lecturer":
                is_mem = uid and (uid in _council_member_id_set(c))
                if not is_mem:
                    has_mine = False
                    for sl in c["slots"]:
                        pr = proj_map.get(str(sl.get("project_id") or ""))
                        r_po = _find_defense_post(sl.get("project_id"))
                        rev_id = str((r_po.tags or {}).get("reviewer_id") or "") if (r_po and isinstance(r_po.tags, dict)) else ""
                        if pr and (_lecturer_owns_project(pr, _extract_project_roles(pr.id), uid, sess_user.get("name") or "") or (uid and rev_id == uid)):
                            has_mine = True
                            break
                    if not has_mine:
                        continue
            out.append(c)
        return json({"error_code": 0, "objects": out})

    if role != "admin":
        return json({"error_code": "FORBIDDEN", "error_message": "Chỉ Quản trị viên mới có quyền lập Hội đồng bảo vệ."}, status=403)

    body = _df_read_body(request)
    settings = ensure_terms_seeded(load_system_settings())
    tags, err_msg = _build_council_payload_and_slots(body, settings)
    if err_msg:
        return json({"error_code": "PARAM_ERROR", "error_message": err_msg}, status=400)

    now_ts = floor(time.time())
    po = Post(
        title=tags["name"],
        description=f"{tags['defense_date']} • {tags['start_time']} • Phòng {tags['room'] or 'Chưa xếp'}",
        content=tags.get("notes") or tags["name"],
        category_name=COUNCIL_CATEGORY,
        author_employee_id=uid or None,
        author_name=str(sess_user.get("name") or "Quản trị viên"),
        created_at=now_ts,
        updated_at=now_ts,
        publish_at=now_ts,
        deleted=False,
        tags=tags,
    )
    db.session.add(po)
    db.session.flush()
    _sync_council_slots_to_records(po, tags, previous_project_ids=[])
    db.session.commit()

    record_activity_log(
        request=request,
        action="CREATE",
        subject="DefenseCouncil",
        record_id=str(po.id),
        summary=f"Lập Hội đồng {tags['name']} ({len(tags['slots'])} đề tài, ngày {tags['defense_date']})",
        content_changed=tags,
    )
    return json({"error_code": 0, "message": f"Đã tạo {tags['name']} và đồng bộ lên Lịch biểu!", "data": _serialize_council(po)})


@app.route("/api/v1/datn/councils/<council_id>", methods=["PUT", "DELETE"])
@serialize_defense_changes
async def datn_council_detail_endpoint(request, council_id=None):
    from application.controllers.api_auth import load_system_settings, ensure_terms_seeded

    sess_user = _df_session_user(request)
    if not sess_user or not sess_user.get("id"):
        return json({"error_code": "UNAUTHORIZED", "error_message": "Vui lòng đăng nhập lại."}, status=401)
    if str(sess_user.get("role") or "").lower() != "admin":
        return json({"error_code": "FORBIDDEN", "error_message": "Chỉ Quản trị viên mới có quyền chỉnh sửa Hội đồng."}, status=403)

    po = db.session.query(Post).filter(Post.id == council_id, Post.deleted == False, Post.category_name == COUNCIL_CATEGORY).first()
    if not po:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy Hội đồng bảo vệ."}, status=404)

    old_tags = dict(po.tags) if isinstance(po.tags, dict) else {}
    prev_pids = [s.get("project_id") for s in (old_tags.get("slots") or []) if s.get("project_id")]
    council_grades = db.session.query(Post).filter(Post.deleted == False, Post.category_name == COUNCIL_GRADE_CATEGORY, Post.tags['council_id'].astext == str(po.id)).all()
    if any((_find_defense_post(pid).tags or {}).get("scores_locked") for pid in prev_pids if _find_defense_post(pid)):
        return json({"error_code": "SCORES_LOCKED", "error_message": "Hội đồng có bảng điểm đã khóa; không thể thay đổi hoặc xóa."}, status=409)

    if request.method == "DELETE":
        if council_grades:
            return json({"error_code": "COUNCIL_HAS_GRADES", "error_message": "Hội đồng đã có phiếu chấm; không thể xóa làm mất liên kết điểm."}, status=409)
        _sync_council_slots_to_records(po, {"slots": []}, previous_project_ids=prev_pids)
        po.deleted = True
        po.updated_at = floor(time.time())
        db.session.commit()
        record_activity_log(
            request=request,
            action="DELETE",
            subject="DefenseCouncil",
            record_id=str(po.id),
            summary=f"Xóa Hội đồng {old_tags.get('name') or po.title}",
        )
        return json({"error_code": 0, "message": "Đã xóa Hội đồng bảo vệ."})

    body = _df_read_body(request)
    settings = ensure_terms_seeded(load_system_settings())
    new_tags, err_msg = _build_council_payload_and_slots(body, settings, current_council_id=str(po.id))
    if err_msg:
        return json({"error_code": "PARAM_ERROR", "error_message": err_msg}, status=400)
    if council_grades:
        new_pids = {str(s["project_id"]) for s in new_tags["slots"]}
        graded_pids = {str((g.tags or {}).get("project_id") or "") for g in council_grades}
        if _council_member_id_set(new_tags) != _council_member_id_set(old_tags) or not graded_pids.issubset(new_pids):
            return json({"error_code": "COUNCIL_HAS_GRADES", "error_message": "Đã có phiếu chấm; không thể đổi thành viên hoặc gỡ đề tài đã chấm khỏi Hội đồng."}, status=409)

    po.title = new_tags["name"]
    po.description = f"{new_tags['defense_date']} • {new_tags['start_time']} • Phòng {new_tags['room'] or 'Chưa xếp'}"
    po.content = new_tags.get("notes") or new_tags["name"]
    po.updated_at = floor(time.time())
    po.tags = new_tags
    flag_modified(po, "tags")
    _sync_council_slots_to_records(po, new_tags, previous_project_ids=prev_pids)
    db.session.commit()

    record_activity_log(
        request=request,
        action="UPDATE",
        subject="DefenseCouncil",
        record_id=str(po.id),
        summary=f"Cập nhật Hội đồng {new_tags['name']} ({len(new_tags['slots'])} đề tài)",
        content_changed=new_tags,
    )
    return json({"error_code": 0, "message": "Đã cập nhật Hội đồng & Lịch bảo vệ!", "data": _serialize_council(po)})


@app.route("/api/v1/datn/defense/grade", methods=["POST"])
@serialize_defense_changes
async def datn_defense_grade(request):
    from application.controllers.api_auth import load_system_settings, ensure_terms_seeded

    sess_user = _df_session_user(request)
    if not sess_user or not sess_user.get("id"):
        return json({"error_code": "UNAUTHORIZED", "error_message": "Vui lòng đăng nhập lại."}, status=401)
    role = str(sess_user.get("role") or "student").lower()
    if role == "student":
        return json({"error_code": "FORBIDDEN", "error_message": "Sinh viên không có quyền chấm điểm."}, status=403)

    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")
    uname = str(sess_user.get("name") or sess_user.get("display_name") or "Giảng viên")
    body = _df_read_body(request)

    project_id = str(body.get("project_id") or "").strip()
    role_slot = str(body.get("role_slot") or "").strip().lower()
    comment = str(body.get("comment") or "").strip()
    if not project_id or role_slot not in ("gvhd", "pb", "hd"):
        return json({"error_code": "PARAM_ERROR", "error_message": "Thiếu đề tài hoặc vai trò chấm điểm (gvhd / pb / hd)."}, status=400)

    proj = db.session.query(Project).filter(Project.id == project_id, Project.deleted == False).first()
    if not proj:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy đề tài."}, status=404)

    roles_info = _extract_project_roles(proj.id)
    po = _find_defense_post(proj.id)
    if not po:
        return json({"error_code": "NOT_SUBMITTED", "error_message": "Đề tài chưa có hồ sơ bảo vệ cuối kỳ."}, status=400)

    tags = dict(po.tags) if isinstance(po.tags, dict) else {}
    if tags.get("scores_locked") or tags.get("scores_published"):
        return json({"error_code": "SCORES_LOCKED", "error_message": "Bảng điểm của đề tài này đã bị khóa. Admin cần mở khóa trước khi chỉnh sửa."}, status=400)
    if tags.get("eligibility") != "eligible":
        return json({"error_code": "NOT_ELIGIBLE", "error_message": "Đề tài chưa đủ điều kiện bảo vệ."}, status=409)

    council_posts = db.session.query(Post).filter(Post.deleted == False, Post.category_name == COUNCIL_CATEGORY).all()
    council_map = {str(c.id): _serialize_council(c) for c in council_posts}
    cid = str(tags.get("council_id") or "")
    c_obj = council_map.get(cid)
    if role_slot == "hd" and uid not in _council_member_id_set(c_obj):
        return json({"error_code": "FORBIDDEN", "error_message": "Chỉ thành viên Hội đồng được phân công mới được lưu phiếu chấm của chính mình."}, status=403)

    if role == "lecturer":
        if role_slot == "gvhd" and not _lecturer_owns_project(proj, roles_info, uid, uname):
            return json({"error_code": "FORBIDDEN", "error_message": "Bạn không phải GVHD của đề tài này."}, status=403)
        if role_slot == "pb" and str(tags.get("reviewer_id") or "") != uid:
            return json({"error_code": "FORBIDDEN", "error_message": "Bạn không phải GV Phản biện được phân công của đề tài này."}, status=403)
        if role_slot == "hd" and not (uid and uid in _council_member_id_set(c_obj)):
            return json({"error_code": "FORBIDDEN", "error_message": "Bạn không thuộc Hội đồng chấm đề tài này."}, status=403)

    settings = ensure_terms_seeded(load_system_settings())
    def_cfg = copy.deepcopy(tags["grading_config"]) if tags.get("grading_config") else _normalize_defense_config(settings.get("defense_config"))
    if body.get("rubric_version") and str(body["rubric_version"]) != _rubric_version(def_cfg):
        return json({"error_code": "RUBRIC_CHANGED", "error_message": "Rubric đã thay đổi từ khi mở phiếu. Vui lòng mở lại phiếu để chấm theo đúng phiên bản."}, status=409)
    criteria = def_cfg["rubric_criteria"]

    raw_crit_scores = body.get("criteria_scores") if isinstance(body.get("criteria_scores"), dict) else {}
    if role_slot == "hd" and set(raw_crit_scores) != {cr["id"] for cr in criteria}:
        return json({"error_code": "INCOMPLETE_RUBRIC", "error_message": "Vui lòng chấm đầy đủ các tiêu chí Rubric trên phiếu cá nhân."}, status=400)
    clean_crit = {}
    score_val = None
    if raw_crit_scores:
        weighted_sum = 0.0
        used_weight = 0.0
        for cr in criteria:
            cid_key = cr["id"]
            if cid_key in raw_crit_scores and raw_crit_scores[cid_key] is not None and raw_crit_scores[cid_key] != "":
                try:
                    if isinstance(raw_crit_scores[cid_key], bool):
                        raise ValueError("Boolean is not a rubric score")
                    sc = float(raw_crit_scores[cid_key])
                except Exception:
                    return json({"error_code": "PARAM_ERROR", "error_message": f"Điểm tiêu chí {cr['clo']} không hợp lệ."}, status=400)
                if not math.isfinite(sc) or sc < 0.0 or sc > 10.0:
                    return json({"error_code": "PARAM_ERROR", "error_message": f"Điểm {cr['clo']} phải trong khoảng 0 đến 10."}, status=400)
                clean_crit[cid_key] = round(sc, 2)
                weighted_sum += sc * cr["weight"]
                used_weight += cr["weight"]
        if used_weight > 0:
            score_val = round(weighted_sum / used_weight, 2)

    if score_val is None and body.get("score") is not None and body.get("score") != "":
        try:
            if isinstance(body.get("score"), bool):
                raise ValueError("Boolean is not a score")
            score_val = round(float(body.get("score")), 2)
        except Exception:
            return json({"error_code": "PARAM_ERROR", "error_message": "Điểm số không hợp lệ."}, status=400)
        if not math.isfinite(score_val) or score_val < 0.0 or score_val > 10.0:
            return json({"error_code": "PARAM_ERROR", "error_message": "Điểm phải nằm trong khoảng 0 đến 10."}, status=400)

    if score_val is None:
        return json({"error_code": "PARAM_ERROR", "error_message": "Vui lòng nhập điểm theo Rubric hoặc nhập điểm trực tiếp (0–10)."}, status=400)
    if role_slot == "hd" and len(clean_crit) != len(criteria):
        return json({"error_code": "INCOMPLETE_RUBRIC", "error_message": "Vui lòng chấm đầy đủ các tiêu chí Rubric trên phiếu cá nhân."}, status=400)

    now_ts = floor(time.time())
    if not tags.get("grading_config"):
        if _has_grades(tags):
            tags["legacy_grading_snapshot"] = {k: copy.deepcopy(v) for k, v in tags.items() if k.startswith(("score_", "rubric_", "comment_")) or k in ("final_score", "grade_letter")}
            tags["grading_config_pending_slots"] = [slot for slot in ("gvhd", "pb", "hd") if tags.get("score_" + slot) is not None and tags.get("score_" + slot) != ""]
        tags["grading_config"] = copy.deepcopy(def_cfg)
        tags["grading_config_captured_at"] = now_ts
        tags["grading_config_captured_by"] = uid
    tags["grading_config_version"] = _rubric_version(def_cfg)
    grade_posts = _council_grade_posts(proj.id)
    if not tags.get("hd_grading_version") and tags.get("score_hd") is not None:
        tags["legacy_hd_grade"] = {"score": tags.get("score_hd"), "criteria_scores": tags.get("rubric_hd") or {}, "comment": tags.get("comment_hd") or "", "final_score": tags.get("final_score")}
    tags["hd_grading_version"] = 1
    if role_slot == "hd":
        grade_po = next((g for g in grade_posts if str((g.tags or {}).get("council_id") or "") == cid and str((g.tags or {}).get("grader_id") or "") == uid), None)
        if grade_po is None:
            grade_po = Post(category_name=COUNCIL_GRADE_CATEGORY, title="Phiếu chấm Hội đồng", author_employee_id=uid, author_name=uname, tenant_id="default", deleted=False, created_at=now_ts)
            db.session.add(grade_po)
            grade_posts.append(grade_po)
        grade_tags = copy.deepcopy(grade_po.tags or {})
        previous = {k: grade_tags[k] for k in ("score", "criteria_scores", "comment", "graded_at", "rubric_config", "rubric_config_version") if k in grade_tags}
        if previous:
            grade_tags.setdefault("revisions", []).append(previous)
        grade_tags.update({"kind": "datn_defense_grade", "project_id": str(proj.id), "council_id": cid, "grader_id": uid, "grader_name": uname, "score": score_val, "criteria_scores": clean_crit, "comment": comment, "graded_at": now_ts, "rubric_config": copy.deepcopy(def_cfg), "rubric_config_version": _rubric_version(def_cfg)})
        grade_po.tags = grade_tags
        grade_po.updated_at = now_ts
        flag_modified(grade_po, "tags")
    else:
        tags[f"score_{role_slot}"] = score_val
        tags[f"rubric_{role_slot}"] = clean_crit
        tags[f"comment_{role_slot}"] = comment
        tags[f"{role_slot}_graded_at"] = now_ts
        tags[f"{role_slot}_graded_by"] = uname
        tags["grading_config_pending_slots"] = [slot for slot in (tags.get("grading_config_pending_slots") or []) if slot != role_slot]
    tags["hd_graded_at"] = now_ts if role_slot == "hd" else tags.get("hd_graded_at", 0)
    _refresh_council_scores(tags, c_obj, grade_posts, def_cfg)
    po.tags = tags
    po.updated_at = now_ts
    flag_modified(po, "tags")
    db.session.commit()

    role_lbl = {"gvhd": "GVHD", "pb": "GV Phản biện", "hd": "Hội đồng"}[role_slot]
    record_activity_log(
        request=request,
        action="EVALUATE",
        subject="DefenseRecord",
        record_id=str(proj.id),
        project_id=str(proj.id),
        summary=f"{uname} nhập điểm {role_lbl} = {score_val} cho đề tài {proj.code or proj.name}",
        content_changed={"role_slot": role_slot, "score": score_val, "final_score": tags.get("final_score"), "has_discrepancy": tags.get("has_discrepancy")},
    )
    return json({
        "error_code": 0,
        "message": f"Đã lưu điểm {role_lbl} ({score_val}/10).",
        "data": _serialize_defense_record(po, proj, roles_info, viewer_role=role, viewer_uid=uid, council_map=council_map),
    })


@app.route("/api/v1/datn/defense/publish", methods=["POST"])
@serialize_defense_changes
async def datn_defense_publish(request):
    sess_user = _df_session_user(request)
    if not sess_user or not sess_user.get("id"):
        return json({"error_code": "UNAUTHORIZED", "error_message": "Vui lòng đăng nhập lại."}, status=401)
    if str(sess_user.get("role") or "").lower() != "admin":
        return json({"error_code": "FORBIDDEN", "error_message": "Chỉ Quản trị viên mới có quyền Công bố / Khóa bảng điểm."}, status=403)

    body = _df_read_body(request)
    project_ids = [str(x).strip() for x in (body.get("project_ids") or []) if str(x).strip()]
    if not project_ids and body.get("project_id"):
        project_ids = [str(body.get("project_id")).strip()]
    if not project_ids:
        return json({"error_code": "PARAM_ERROR", "error_message": "Chưa chọn đề tài cần công bố / khóa điểm."}, status=400)

    published = bool(body.get("scores_published", True))
    locked = bool(body.get("scores_locked", published))
    if published and not locked:
        return json({"error_code": "PARAM_ERROR", "error_message": "Điểm công bố phải được khóa. Hãy thu hồi công bố trước khi mở khóa."}, status=400)
    if not locked and not str(body.get("reason") or "").strip():
        return json({"error_code": "REASON_REQUIRED", "error_message": "Vui lòng nhập lý do mở khóa bảng điểm."}, status=400)
    now_ts = floor(time.time())
    updated = 0

    for pid in project_ids:
        po = _find_defense_post(pid)
        pr = db.session.query(Project).filter(Project.id == pid, Project.deleted == False).first()
        if not po or not pr:
            return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy hồ sơ bảo vệ đã chọn."}, status=404)
        tags = dict(po.tags) if isinstance(po.tags, dict) else {}
        if published and not (tags.get("scores_locked") and tags.get("scores_published")):
            c_po = db.session.query(Post).filter(Post.id == tags.get("council_id"), Post.deleted == False, Post.category_name == COUNCIL_CATEGORY).first() if tags.get("council_id") else None
            if not tags.get("grading_config"):
                return json({"error_code": "RUBRIC_SNAPSHOT_MISSING", "error_message": "Bảng điểm chưa lưu Rubric gốc. Cần chấm lại theo một phiên bản thống nhất trước khi công bố."}, status=409)
            config = copy.deepcopy(tags["grading_config"])
            _refresh_council_scores(tags, _serialize_council(c_po) if c_po else None, _council_grade_posts(pid), config)
            if not tags.get("hd_required_count") or tags.get("hd_submitted_count") != tags.get("hd_required_count") or tags.get("final_score") is None:
                return json({"error_code": "INCOMPLETE_GRADES", "error_message": f"Đề tài {pr.code or pid} chưa đủ phiếu Hội đồng hoặc điểm GVHD/GVPB."}, status=409)
        tags["scores_published"] = published
        tags["scores_locked"] = locked
        tags["published_at"] = now_ts if published else 0
        po.tags = tags
        po.updated_at = now_ts
        flag_modified(po, "tags")
        if published and tags.get("final_score") is not None and float(tags["final_score"]) >= 4.0:
            pr.status = 3
        updated += 1

    db.session.commit()
    act_txt = "Công bố & Khóa bảng điểm" if (published and locked) else ("Mở khóa điểm" if not locked else "Cập nhật trạng thái bảng điểm")
    record_activity_log(
        request=request,
        action="APPROVE" if published else "UPDATE",
        subject="DefenseRecord",
        summary=f"{act_txt} cho {updated} đề tài ĐATN",
        content_changed={"project_ids": project_ids, "scores_published": published, "scores_locked": locked, "reason": str(body.get("reason") or "").strip()},
    )
    return json({"error_code": 0, "updated_count": updated, "message": f"Đã {act_txt.lower()} cho {updated} đề tài."})


def _collect_defense_export_context(request):
    """Collect term-scoped defense records, council map and metadata for Excel/PDF exports."""
    from application.controllers.api_auth import load_system_settings, ensure_terms_seeded, find_term_by_id, project_matches_term
    from application.controllers.api_weekly_report import _ascii_slug

    sess_user = _df_session_user(request)
    if not sess_user or not sess_user.get("id"):
        return None, json({"error_code": "UNAUTHORIZED", "error_message": "Vui lòng đăng nhập lại."}, status=401)
    role = str(sess_user.get("role") or "admin").lower()
    if role == "student":
        return None, json({"error_code": "FORBIDDEN", "error_message": "Sinh viên không có quyền xuất bảng điểm tổng hợp."}, status=403)

    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")
    uname = str(sess_user.get("name") or sess_user.get("display_name") or "Quản trị viên")
    req_term_id = str(request.args.get("term_id") or "").strip()
    req_project_id = str(request.args.get("project_id") or "").strip()

    settings = ensure_terms_seeded(load_system_settings())
    active_term = find_term_by_id(settings, req_term_id) if req_term_id else None
    def_cfg = _normalize_defense_config(settings.get("defense_config"))

    all_projs = db.session.query(Project).filter(Project.deleted == False).all()
    all_emps = db.session.query(Employee).filter(Employee.deleted == False).all()
    emp_map = {str(e.id): e for e in all_emps}
    all_pes = db.session.query(ProjectEmployee).all()
    pes_by_proj = {}
    for pe in all_pes:
        if pe.project_id:
            pes_by_proj.setdefault(str(pe.project_id), []).append(pe)

    def_posts = db.session.query(Post).filter(Post.deleted == False, Post.category_name == DEFENSE_RECORD_CATEGORY).all()
    post_by_proj = {str((po.tags or {}).get("project_id") or ""): po for po in def_posts if _is_defense_post(po) and isinstance(po.tags, dict)}
    council_posts = db.session.query(Post).filter(Post.deleted == False, Post.category_name == COUNCIL_CATEGORY).all()
    council_map = {str(c.id): _serialize_council(c) for c in council_posts}

    grades_by_project = {}
    for grade in _council_grade_posts():
        grades_by_project.setdefault(str((grade.tags or {}).get("project_id") or ""), []).append(grade)
    rows = []
    for p in all_projs:
        if p.status in (0, 4):
            continue
        if active_term and not project_matches_term(p, active_term):
            continue
        pid = str(p.id)
        if req_project_id and pid != req_project_id:
            continue
        roles_info = _extract_project_roles(p.id, emp_map=emp_map, pe_rows=pes_by_proj.get(pid, []))
        po = post_by_proj.get(pid)
        if not po and not roles_info["students"]:
            continue
        if role == "lecturer":
            pt = (po.tags if (po and isinstance(po.tags, dict)) else {}) or {}
            cid = str(pt.get("council_id") or "")
            if not (
                _lecturer_owns_project(p, roles_info, uid, uname)
                or (uid and str(pt.get("reviewer_id") or "") == uid)
                or (uid and cid and uid in _council_member_id_set(council_map.get(cid)))
            ):
                continue
        rows.append(_serialize_defense_record(po, p, roles_info, viewer_role=role, viewer_uid=uid, council_map=council_map, grade_posts=grades_by_project.get(pid, [])))

    rows.sort(key=lambda r: (r["project_code"], r["students_text"]))
    term_label = (
        " • ".join([x for x in [str(active_term.get("cohort") or "").strip(), str(active_term.get("batch") or "").strip()] if x])
        if active_term else "Tất cả các đợt"
    )
    return {
        "rows": rows,
        "council_map": council_map,
        "term_label": term_label,
        "slug": _ascii_slug(term_label, "all"),
        "def_cfg": def_cfg,
        "exporter_name": uname,
        "role": role,
        "project_id": req_project_id,
    }, None


@app.route("/api/v1/datn/defense/export-scores", methods=["GET"])
async def datn_defense_export_scores(request):
    import xlsxwriter

    ctx, err_resp = _collect_defense_export_context(request)
    if err_resp is not None:
        return err_resp

    rows = ctx["rows"]
    term_label = ctx["term_label"]
    def_cfg = ctx["def_cfg"]
    now_str = _dt.now(_VN_TZ).strftime("%H:%M %d/%m/%Y")

    output = io.BytesIO()
    wb = xlsxwriter.Workbook(output, {"in_memory": True, "strings_to_formulas": False, "strings_to_urls": False})
    title_fmt = wb.add_format({"font_name": "Calibri", "font_size": 15, "bold": True, "font_color": "#0F3D6E"})
    sub_fmt = wb.add_format({"font_name": "Calibri", "font_size": 10.5, "italic": True, "font_color": "#475569"})
    head_fmt = wb.add_format({"font_name": "Calibri", "font_size": 10.5, "bold": True, "font_color": "#FFFFFF", "bg_color": "#1E4E79", "align": "center", "valign": "vcenter", "border": 1, "text_wrap": True})
    cell_c = wb.add_format({"font_name": "Calibri", "font_size": 10.5, "align": "center", "valign": "vcenter", "border": 1})
    cell_l = wb.add_format({"font_name": "Calibri", "font_size": 10.5, "align": "left", "valign": "vcenter", "border": 1, "text_wrap": True})
    num_fmt = wb.add_format({"font_name": "Calibri", "font_size": 10.5, "bold": True, "num_format": "0.00", "align": "center", "valign": "vcenter", "border": 1})
    warn_fmt = wb.add_format({"font_name": "Calibri", "font_size": 10, "bold": True, "bg_color": "#FEF2F2", "font_color": "#B91C1C", "align": "center", "valign": "vcenter", "border": 1})

    ws = wb.add_worksheet("Bảng điểm ĐATN")
    ws.write(0, 0, "BẢNG TỔNG HỢP ĐIỂM BẢO VỆ ĐỒ ÁN TỐT NGHIỆP", title_fmt)
    ws.write(1, 0, f"Đợt: {term_label} | {_rubric_overview_label(rows)} | Xuất lúc: {now_str}", sub_fmt)

    headers = [
        "STT", "Mã ĐT", "Tên đề tài", "Sinh viên (MSSV)", "GVHD", "GV Phản biện",
        "Hội đồng & Lịch", "Điểm GVHD", "Điểm GVPB", "Điểm Hội đồng", "Điểm Tổng kết",
        "Xếp loại", "Lệch điểm", "Trạng thái", "Phiên bản Rubric", "Trọng số GVHD", "Trọng số GVPB", "Trọng số HĐ", "Ghi chú Rubric",
    ]
    widths = [6, 12, 34, 26, 20, 20, 24, 12, 12, 14, 15, 14, 13, 18, 26, 16, 16, 16, 48]
    pct_fmt = wb.add_format({"num_format": "0.00%", "border": 1, "align": "center"})
    for ci, h in enumerate(headers):
        ws.write(3, ci, h, head_fmt)
        ws.set_column(ci, ci, widths[ci])
    ws.set_row(3, 28)

    for idx, r in enumerate(rows, start=1):
        ri = 3 + idx
        ws.set_row(ri, 22)
        ws.write(ri, 0, idx, cell_c)
        ws.write(ri, 1, r["project_code"], cell_c)
        ws.write(ri, 2, r["project_name"], cell_l)
        ws.write(ri, 3, r["students_text"], cell_l)
        ws.write(ri, 4, r["lecturer_text"], cell_l)
        ws.write(ri, 5, r["reviewer_name"] or "—", cell_l)
        hd_txt = f"{r['council_name']} ({r['defense_date']} {r['defense_start']})" if r["council_name"] else "—"
        ws.write(ri, 6, hd_txt, cell_l)
        for ci, val in [(7, r["score_gvhd"]), (8, r["score_pb"]), (9, r["score_hd"]), (10, r["final_score"])]:
            if val is not None and val != "":
                ws.write_number(ri, ci, float(val), num_fmt)
            else:
                ws.write(ri, ci, "—", cell_c)
        ws.write(ri, 11, r["grade_letter"] or "—", cell_c)
        ws.write(ri, 12, f"{r['score_spread']}" if r["has_discrepancy"] else "Bình thường", warn_fmt if r["has_discrepancy"] else cell_c)
        st_lbl = "Đã công bố" if r["scores_published"] else ("Đã khóa" if r["scores_locked"] else "Chờ công bố")
        ws.write(ri, 13, st_lbl, cell_c)
        cfg = r.get("grading_config")
        ws.write(ri, 14, r.get("grading_config_version") or _rubric_label(r), cell_l)
        for column, slot in ((15, "gvhd"), (16, "pb"), (17, "hd")):
            if cfg:
                ws.write_number(ri, column, cfg["weights"][slot], pct_fmt)
            else:
                ws.write(ri, column, "Chưa lưu", cell_c)
        pending = r.get("grading_config_pending_slots") or []
        ws.write(ri, 18, "Cần chấm lại: " + ", ".join(pending) if pending else ("" if cfg else _rubric_label(r)), cell_l)

    sig_r = 5 + len(rows)
    ws.write(sig_r, 1, "THƯ KÝ HỘI ĐỒNG", sub_fmt)
    ws.write(sig_r, 5, "CHỦ TỊCH HỘI ĐỒNG", sub_fmt)
    ws.write(sig_r, 10, "TRƯỞNG KHOA / ĐẠI DIỆN BỘ MÔN", sub_fmt)

    details = wb.add_worksheet("Phieu thanh vien HD")
    details.write_row(0, 0, ["Mã đề tài", "Hội đồng", "Người chấm", "Trạng thái", "Điểm cá nhân", "Mã CLO", "Tiêu chí", "Trọng số", "Điểm CLO", "Nhận xét"], head_fmt)
    details.set_column(0, 1, 18)
    details.set_column(2, 2, 26)
    details.set_column(3, 8, 16)
    details.set_column(6, 6, 45)
    details.set_column(9, 9, 50)
    detail_row = 1
    for r in rows:
        for member in r["hd_members"]:
            cfg = member.get("rubric_config") or r.get("grading_config")
            crit = cfg["rubric_criteria"] if cfg and "score" in member else [None]
            for cr in crit:
                details.write_row(detail_row, 0, [r["project_code"], r["council_name"], member["grader_name"], "Đã chấm" if member["submitted"] else "Chưa chấm", member.get("score", "Điểm kín" if member["submitted"] else "—"), cr["clo"] if cr else "—", cr["name"] if cr else "—", cr["weight"] if cr else "—", (member.get("criteria_scores") or {}).get(cr["id"], "—") if cr else "—", member.get("comment", "")], cell_l)
                detail_row += 1
    details.freeze_panes(1, 0)

    rubric_sheet = wb.add_worksheet("Rubric luu theo de tai")
    rubric_sheet.write_row(0, 0, ["Mã đề tài", "Phiên bản Rubric", "Trọng số GVHD", "Trọng số GVPB", "Trọng số HĐ", "Ngưỡng lệch điểm", "Mã tiêu chí", "CLO", "Tên tiêu chí gốc", "Trọng số tiêu chí", "Thời điểm lưu", "Ghi chú"], head_fmt)
    rubric_sheet.set_column(0, 1, 24)
    rubric_sheet.set_column(2, 7, 18)
    rubric_sheet.set_column(8, 8, 60)
    rubric_sheet.set_column(9, 11, 28)
    rubric_row = 1
    for r in rows:
        cfg = r.get("grading_config")
        captured_at = r.get("grading_config_captured_at")
        captured_label = _dt.fromtimestamp(captured_at, _VN_TZ).strftime("%d/%m/%Y %H:%M:%S") if captured_at else "Chưa lưu thời điểm"
        for cr in (cfg["rubric_criteria"] if cfg else [None]):
            w = cfg["weights"] if cfg else {}
            rubric_sheet.write_row(rubric_row, 0, [r["project_code"], r.get("grading_config_version") or _rubric_label(r), w.get("gvhd", "—"), w.get("pb", "—"), w.get("hd", "—"), cfg["discrepancy_threshold"] if cfg else "—", cr["id"] if cr else "—", cr["clo"] if cr else "—", cr["name"] if cr else "Chưa lưu tiêu chí gốc", cr["weight"] if cr else "—", captured_label, ", ".join(r.get("grading_config_pending_slots") or [])], cell_l)
            if cfg:
                for column, slot in ((2, "gvhd"), (3, "pb"), (4, "hd")):
                    rubric_sheet.write_number(rubric_row, column, w[slot], pct_fmt)
                rubric_sheet.write_number(rubric_row, 9, cr["weight"], pct_fmt)
            rubric_row += 1
    rubric_sheet.freeze_panes(1, 0)

    wb.close()
    output.seek(0)
    fname = f"Bang_diem_DATN_{ctx['slug']}_{_dt.now(_VN_TZ).strftime('%Y%m%d_%H%M')}.xlsx"
    return raw_response(
        output.getvalue(),
        headers={
            "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition": f'attachment; filename="{fname}"',
        },
    )


def _fmt_pdf_score(val, entered=False):
    if val is not None and val != "":
        return f"{float(val):.2f}"
    if entered:
        return "Điểm kín"
    return "—"


def _render_defense_minute_page(pdf, r, council_map, def_cfg, term_label, now_str, exporter_name):
    from fpdf.fonts import FontFace

    saved_cfg = r.get("grading_config")
    # Missing historical metadata must never be replaced by today's defaults.
    def_cfg = saved_cfg or {"weights": {}, "rubric_criteria": [], "discrepancy_threshold": None}
    pdf.add_page(orientation="P")
    criteria = def_cfg["rubric_criteria"]
    if not saved_cfg:
        old_ids = sorted(set((r.get("rubric_gvhd") or {})) | set((r.get("rubric_pb") or {})) | set((r.get("rubric_hd") or {})))
        criteria = [{"id": key, "clo": key, "name": "Chưa lưu tên / trọng số tiêu chí gốc", "weight": None} for key in old_ids]
    c_obj = council_map.get(str(r.get("council_id") or "")) if r.get("council_id") else None

    # Top Institutional Header Banner (190mm usable width)
    pdf.set_fill_color(30, 78, 121)
    pdf.rect(10, 10, 190, 20, style="F")
    pdf.set_xy(14, 12)
    pdf.set_font("VNFont", "B", 13)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(182, 6, "BIÊN BẢN & PHIẾU ĐIỂM BẢO VỆ ĐỒ ÁN TỐT NGHIỆP", ln=1)
    pdf.set_x(14)
    pdf.set_font("VNFont", "", 9)
    pdf.set_text_color(226, 232, 240)
    sched_txt = f"{r['defense_date']} ({r['defense_start']}–{r['defense_end']})" if r.get("defense_date") else "Chưa xếp lịch"
    room_txt = f"Phòng {r['defense_room']}" if r.get("defense_room") else "Chưa xếp phòng"
    pdf.cell(182, 5, f"Đợt: {term_label}   |   Mã ĐT: {r['project_code']}   |   Lịch bảo vệ: {sched_txt} • {room_txt}", ln=1)
    pdf.set_x(14)
    pdf.set_font("VNFont", "", 8)
    pdf.cell(182, 4.5, _rubric_label(r) + f" | Xuất: {now_str}", ln=1)

    # Project & Committee Metadata Box
    pdf.set_y(34)
    pdf.set_font("VNFont", "", 9.5)
    pdf.set_text_color(15, 23, 42)
    pdf.set_draw_color(203, 213, 225)
    chair_txt = (c_obj.get("chair_name") if c_obj else "") or "—"
    sec_txt = (c_obj.get("secretary_name") if c_obj else "") or "—"
    council_lbl = (f"{r.get('council_name') or 'Chưa gán'} (Chủ tịch: {chair_txt} • Thư ký: {sec_txt})" if r.get("council_name") else "Chưa xếp Hội đồng")

    meta_rows = [
        ("Phiên bản Rubric:", r.get("grading_config_version") or _rubric_label(r)),
        ("Tên đề tài:", str(r.get("project_name") or "—")),
        ("Sinh viên thực hiện:", str(r.get("students_text") or "—")),
        ("Giảng viên Hướng dẫn:", f"{r.get('lecturer_text') or '—'}    |    GV Phản biện: {r.get('reviewer_name') or '—'}"),
        ("Hội đồng bảo vệ:", council_lbl),
    ]
    if r.get("grading_config_pending_slots"):
        meta_rows.append(("Cần chấm lại:", ", ".join(r["grading_config_pending_slots"]) + " (điểm cũ chưa lưu Rubric gốc)"))
    with pdf.table(
        col_widths=(42, 148),
        text_align=("LEFT", "LEFT"),
        cell_fill_color=(248, 250, 252),
        cell_fill_mode="NONE",
        line_height=5.2,
        padding=(1.8, 2.5, 1.8, 2.5),
        borders_layout="ALL",
    ) as mtable:
        for lbl, val in meta_rows:
            mr = mtable.row()
            mr.cell(lbl, style=FontFace(emphasis="BOLD", fill_color=(241, 245, 249)))
            mr.cell(val)

    pdf.ln(4)
    pdf.set_font("VNFont", "B", 10.5)
    pdf.set_text_color(15, 61, 110)
    pdf.cell(0, 6, "I. BẢNG ĐIỂM RUBRIC CHUẨN ĐẦU RA (OBE)", ln=1)

    headings_style = FontFace(emphasis="BOLD", color=(255, 255, 255), fill_color=(30, 78, 121))
    pdf.set_font("VNFont", "", 8.8)
    pdf.set_text_color(15, 23, 42)
    rg = r.get("rubric_gvhd") or {}
    rp = r.get("rubric_pb") or {}
    rh = r.get("rubric_hd") or {}

    with pdf.table(
        col_widths=(10, 18, 86, 19, 19, 19, 19),
        text_align=("CENTER", "CENTER", "LEFT", "CENTER", "CENTER", "CENTER", "CENTER"),
        headings_style=headings_style,
        cell_fill_color=(248, 250, 252),
        cell_fill_mode="ROWS",
        line_height=5.0,
        padding=(1.8, 2.0, 1.8, 2.0),
        repeat_headings=1,
        borders_layout="ALL",
    ) as rtable:
        hr = rtable.row()
        for htxt in ["STT", "Mã CLO", "Tiêu chí đánh giá chuẩn đầu ra", "Tỷ trọng", "GVHD", "GVPB", "Hội đồng"]:
            hr.cell(htxt)
        for idx, cr in enumerate(criteria, start=1):
            cid_k = cr["id"]
            rr = rtable.row()
            rr.cell(str(idx))
            rr.cell(str(cr.get("clo") or ""))
            rr.cell(str(cr.get("name") or ""))
            rr.cell(f"{cr['weight'] * 100:g}%" if cr.get("weight") is not None else "Chưa lưu")
            pending = r.get("grading_config_pending_slots") or []
            for slot, rubric in (("gvhd", rg), ("pb", rp), ("hd", rh)):
                hidden = r.get(slot + "_entered") and not rubric and r.get("score_" + slot) is None
                rr.cell("Cần chấm lại" if slot in pending else _fmt_pdf_score(rubric.get(cid_k), hidden))
        tr_tot = rtable.row()
        tr_tot.cell("", style=FontFace(fill_color=(239, 246, 255)))
        tr_tot.cell("TỔNG", style=FontFace(emphasis="BOLD", fill_color=(239, 246, 255)))
        tr_tot.cell("Điểm thành phần (thang 10)", style=FontFace(emphasis="BOLD", fill_color=(239, 246, 255)))
        tr_tot.cell("100%" if saved_cfg else "Chưa lưu", style=FontFace(emphasis="BOLD", fill_color=(239, 246, 255)))
        tr_tot.cell(_fmt_pdf_score(r.get("score_gvhd"), r.get("gvhd_entered")), style=FontFace(emphasis="BOLD", fill_color=(239, 246, 255)))
        tr_tot.cell(_fmt_pdf_score(r.get("score_pb"), r.get("pb_entered")), style=FontFace(emphasis="BOLD", fill_color=(239, 246, 255)))
        tr_tot.cell(_fmt_pdf_score(r.get("score_hd"), r.get("hd_entered")), style=FontFace(emphasis="BOLD", fill_color=(239, 246, 255)))

    pdf.ln(3)
    pdf.set_font("VNFont", "B", 9)
    pdf.cell(0, 5, f"Phiếu Hội đồng: {r.get('hd_submitted_count', 0)}/{r.get('hd_required_count', 0)} thành viên đã chấm", ln=1)
    if r.get("legacy_hd_grade"):
        pdf.set_font("VNFont", "", 8)
        pdf.cell(0, 5, "Điểm chung cũ được giữ trong lịch sử; không thay thế phiếu cá nhân.", ln=1)
    if r.get("hd_members"):
        with pdf.table(col_widths=(76, 45, 35, 34), headings_style=headings_style, line_height=5, padding=1.5) as member_table:
            header = member_table.row()
            for label in ("Thành viên", "Trạng thái", "Điểm cá nhân", "Ghi chú"):
                header.cell(label)
            for member in r["hd_members"]:
                line = member_table.row()
                for value in (member["grader_name"], "Đã chấm" if member["submitted"] else "Chưa chấm", str(member.get("score", "Điểm kín" if member["submitted"] else "—")), "Phiếu riêng"):
                    line.cell(value)
    if r.get("hd_has_discrepancy"):
        pdf.cell(0, 5, f"Cảnh báo: Điểm thành viên lệch {r.get('hd_score_spread', 0)} điểm.", ln=1)

    # Final Score & Rank Summary Box
    pdf.ln(4)
    y_sum = pdf.get_y()
    pdf.set_fill_color(240, 253, 244) if r.get("final_score") is not None else pdf.set_fill_color(248, 250, 252)
    pdf.set_draw_color(187, 247, 208) if r.get("final_score") is not None else pdf.set_draw_color(203, 213, 225)
    pdf.rect(10, y_sum, 190, 15, style="FD")
    pdf.set_xy(14, y_sum + 2.5)
    pdf.set_font("VNFont", "B", 11)
    pdf.set_text_color(22, 101, 52) if r.get("final_score") is not None else pdf.set_text_color(71, 85, 105)
    f_txt = f"{float(r['final_score']):.2f} / 10" if r.get("final_score") is not None else "Chưa đủ 3 đầu điểm / Chưa công bố"
    rk_txt = r.get("grade_letter") or "—"
    st_lbl = "Đã công bố" if r.get("scores_published") else ("Đã khóa" if r.get("scores_locked") else "Chờ công bố")
    pdf.cell(182, 5.5, f"ĐIỂM TỔNG KẾT: {f_txt}     |     XẾP LOẠI: {rk_txt}     |     TRẠNG THÁI: {st_lbl}", ln=1)
    pdf.set_x(14)
    pdf.set_font("VNFont", "", 8.8)
    pdf.set_text_color(71, 85, 105)
    qa_note = (f"Cảnh báo QA: Độ lệch điểm {r.get('score_spread')} điểm (>= ngưỡng {def_cfg['discrepancy_threshold']})" if r.get("has_discrepancy") else f"Độ lệch giữa các vai trò: {r.get('score_spread', 0.0)} điểm (Trong ngưỡng cho phép)") if saved_cfg else "Chưa lưu ngưỡng đánh giá lịch sử; giữ nguyên điểm và kết quả đã ghi nhận."
    pdf.cell(182, 4.5, qa_note, ln=1)

    # Comments Section
    pdf.ln(5)
    pdf.set_font("VNFont", "B", 10.5)
    pdf.set_text_color(15, 61, 110)
    pdf.cell(0, 6, "II. NHẬN XÉT & KẾT LUẬN CỦA HỘI ĐỒNG", ln=1)
    pdf.set_font("VNFont", "", 9)
    pdf.set_text_color(15, 23, 42)
    comments = [
        ("Nhận xét GVHD:", r.get("comment_gvhd") or ("(Điểm kín chưa công bố)" if r.get("gvhd_entered") and r.get("score_gvhd") is None else "Không có nhận xét.")),
        ("Nhận xét GVPB:", r.get("comment_pb") or ("(Điểm kín chưa công bố)" if r.get("pb_entered") and r.get("score_pb") is None else "Không có nhận xét.")),
        ("Kết luận Hội đồng:", r.get("comment_hd") or ("(Điểm kín chưa công bố)" if r.get("hd_entered") and r.get("score_hd") is None else "Không có nhận xét.")),
    ]
    with pdf.table(
        col_widths=(42, 148),
        text_align=("LEFT", "LEFT"),
        line_height=5.0,
        padding=(1.8, 2.5, 1.8, 2.5),
        borders_layout="ALL",
    ) as ctable:
        for lbl, ctxt in comments:
            crw = ctable.row()
            crw.cell(lbl, style=FontFace(emphasis="BOLD", fill_color=(248, 250, 252)))
            crw.cell(str(ctxt))

    # Signature Block
    pdf.ln(8)
    if pdf.get_y() > 245:
        pdf.add_page(orientation="P")
    y_sig = pdf.get_y()
    pdf.set_font("VNFont", "B", 9.5)
    pdf.set_text_color(15, 23, 42)
    pdf.set_xy(10, y_sig)
    pdf.cell(62, 5, "THƯ KÝ HỘI ĐỒNG", align="C")
    pdf.cell(64, 5, "CHỦ TỊCH HỘI ĐỒNG", align="C")
    pdf.cell(64, 5, "TRƯỞNG KHOA / BỘ MÔN", align="C", ln=1)
    pdf.set_font("VNFont", "I", 8.5)
    pdf.set_text_color(100, 116, 139)
    pdf.cell(62, 4.5, "(Ký và ghi rõ họ tên)", align="C")
    pdf.cell(64, 4.5, "(Ký và ghi rõ họ tên)", align="C")
    pdf.cell(64, 4.5, "(Xác nhận bảng điểm)", align="C", ln=1)
    pdf.ln(14)
    pdf.set_font("VNFont", "B", 9)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(62, 5, sec_txt if sec_txt != "—" else "", align="C")
    pdf.cell(64, 5, chair_txt if chair_txt != "—" else "", align="C")
    pdf.cell(64, 5, exporter_name, align="C", ln=1)


def _build_defense_minutes_pdf(rows, council_map, term_label, def_cfg, exporter_name, single_mode=False):
    from fpdf import FPDF
    from fpdf.fonts import FontFace
    from application.controllers.api_weekly_report import _pick_pdf_fonts

    reg_font, bold_font, italic_font = _pick_pdf_fonts()
    if not reg_font:
        raise RuntimeError("Không tìm thấy font Unicode (TTF) để tạo biên bản PDF.")
    now_str = _dt.now(_VN_TZ).strftime("%H:%M %d/%m/%Y")

    class DefensePDF(FPDF):
        def footer(self):
            self.set_y(-10)
            self.set_font("VNFont", "I", 8)
            self.set_text_color(100, 116, 139)
            usable_w = max(80.0, float(self.w) - 20.0)
            self.cell(usable_w * 0.68, 5, "Hệ thống Quản lý & Theo dõi Đồ án Tốt nghiệp (ĐATN) • Phiếu điểm & Biên bản Bảo vệ OBE", align="L")
            self.cell(usable_w * 0.32, 5, f"Trang {self.page_no()}/{{nb}}", align="R")

    pdf = DefensePDF(orientation="P" if single_mode else "L", unit="mm", format="A4")
    pdf.set_margins(10, 10, 10)
    pdf.set_auto_page_break(auto=True, margin=13)
    pdf.add_font("VNFont", "", reg_font)
    pdf.add_font("VNFont", "B", bold_font)
    pdf.add_font("VNFont", "I", italic_font)
    pdf.alias_nb_pages()

    if single_mode:
        _render_defense_minute_page(pdf, rows[0], council_map, def_cfg, term_label, now_str, exporter_name)
        return bytes(pdf.output())

    # Overview Summary Page (Landscape A4)
    pdf.add_page(orientation="L")
    pdf.set_fill_color(30, 78, 121)
    pdf.rect(10, 10, 277, 17, style="F")
    pdf.set_xy(14, 12)
    pdf.set_font("VNFont", "B", 14)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(269, 6.5, "BẢNG TỔNG HỢP BIÊN BẢN & ĐIỂM BẢO VỆ ĐỒ ÁN TỐT NGHIỆP", ln=1)
    pdf.set_x(14)
    pdf.set_font("VNFont", "", 9)
    pdf.set_text_color(226, 232, 240)
    pdf.cell(
        269,
        5,
        f"Đợt: {term_label} | {_rubric_overview_label(rows)} | Người xuất: {exporter_name}",
        ln=1,
    )

    total_recs = len(rows)
    final_vals = [float(r["final_score"]) for r in rows if r.get("final_score") is not None]
    avg_final = f"{(sum(final_vals) / len(final_vals)):.2f}" if final_vals else "—"
    pub_cnt = sum(1 for r in rows if r.get("scores_published"))
    disc_cnt = sum(1 for r in rows if r.get("has_discrepancy"))

    y_kpi = 30
    kpis = [
        ("TỔNG ĐỀ TÀI TRONG BẢNG", str(total_recs), "Đủ điều kiện / Đã có điểm", (37, 99, 235)),
        ("ĐÃ CÓ ĐIỂM TỔNG KẾT", str(len(final_vals)), "Đủ 3 đầu điểm GVHD-PB-HĐ", (22, 163, 74)),
        ("ĐIỂM TRUNG BÌNH CHUNG", avg_final, "Tính trên các ĐT đủ điểm", (79, 70, 229)),
        ("ĐÃ CÔNG BỐ / LỆCH ĐIỂM", f"{pub_cnt} / {disc_cnt}", "Công bố điểm • Cảnh báo QA", (217, 119, 6)),
    ]
    card_w = 66.25
    gap = 4.0
    for idx, (k_title, k_val, k_sub, rgb) in enumerate(kpis):
        x = 10 + idx * (card_w + gap)
        pdf.set_fill_color(248, 250, 252)
        pdf.set_draw_color(203, 213, 225)
        pdf.rect(x, y_kpi, card_w, 17, style="FD")
        pdf.set_fill_color(*rgb)
        pdf.rect(x, y_kpi, 1.5, 17, style="F")
        pdf.set_xy(x + 3.5, y_kpi + 1.8)
        pdf.set_font("VNFont", "B", 7.5)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(card_w - 5, 3.8, k_title, ln=1)
        pdf.set_x(x + 3.5)
        pdf.set_font("VNFont", "B", 11.5)
        pdf.set_text_color(*rgb)
        pdf.cell(card_w - 5, 5.5, k_val, ln=1)
        pdf.set_x(x + 3.5)
        pdf.set_font("VNFont", "", 7.5)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(card_w - 5, 3.8, k_sub, ln=1)

    pdf.set_xy(10, 51)
    if not rows:
        pdf.set_font("VNFont", "I", 10)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(0, 10, "Chưa có đề tài đủ điều kiện bảo vệ hoặc chưa có điểm trong phạm vi đang chọn.", ln=1)
    else:
        headings_style = FontFace(emphasis="BOLD", color=(255, 255, 255), fill_color=(30, 78, 121))
        pdf.set_font("VNFont", "", 8.2)
        pdf.set_text_color(15, 23, 42)
        pdf.set_draw_color(203, 213, 225)
        with pdf.table(
            col_widths=(10, 20, 52, 39, 34, 34, 16, 16, 16, 18, 22),
            text_align=("CENTER", "CENTER", "LEFT", "LEFT", "LEFT", "LEFT", "CENTER", "CENTER", "CENTER", "CENTER", "CENTER"),
            headings_style=headings_style,
            cell_fill_color=(248, 250, 252),
            cell_fill_mode="ROWS",
            line_height=4.7,
            padding=(1.6, 1.8, 1.6, 1.8),
            repeat_headings=1,
            borders_layout="ALL",
        ) as table:
            hdr = table.row()
            for htxt in ["STT", "Mã ĐT", "Tên đề tài", "Sinh viên (MSSV)", "GVHD / GVPB", "Hội đồng & Lịch", "GVHD", "GVPB", "HĐ", "Tổng kết", "Xếp loại"]:
                hdr.cell(htxt)
            for idx, r in enumerate(rows, start=1):
                tr = table.row()
                tr.cell(str(idx))
                tr.cell(str(r.get("project_code") or ""))
                tr.cell(str(r.get("project_name") or ""))
                tr.cell(str(r.get("students_text") or ""))
                tr.cell(f"HD: {r.get('lecturer_text') or '—'}\nPB: {r.get('reviewer_name') or '—'}")
                hd_txt = f"{r['council_name']}\n{r['defense_date']} {r['defense_start']}" if r.get("council_name") else "—"
                tr.cell(hd_txt)
                tr.cell(_fmt_pdf_score(r.get("score_gvhd"), r.get("gvhd_entered")))
                tr.cell(_fmt_pdf_score(r.get("score_pb"), r.get("pb_entered")))
                tr.cell(_fmt_pdf_score(r.get("score_hd"), r.get("hd_entered")))
                f_str = _fmt_pdf_score(r.get("final_score"), False)
                if r.get("has_discrepancy"):
                    f_str += f"\n(Lệch {r['score_spread']})"
                tr.cell(f_str)
                st_s = "Công bố" if r.get("scores_published") else ("Khóa" if r.get("scores_locked") else "Chờ CB")
                tr.cell(f"{r.get('grade_letter') or '—'}\n[{st_s}]")

        pdf.ln(6)
        if pdf.get_y() > 175:
            pdf.add_page(orientation="L")
        pdf.set_font("VNFont", "B", 9.5)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(92, 5, "THƯ KÝ HỘI ĐỒNG", align="C")
        pdf.cell(92, 5, "CHỦ TỊCH HỘI ĐỒNG", align="C")
        pdf.cell(93, 5, "TRƯỞNG KHOA / BỘ MÔN", align="C", ln=1)
        pdf.set_font("VNFont", "I", 8.2)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(92, 4.5, "(Ký và ghi rõ họ tên)", align="C")
        pdf.cell(92, 4.5, "(Ký và ghi rõ họ tên)", align="C")
        pdf.cell(93, 4.5, f"Người lập: {exporter_name}", align="C", ln=1)

    detail_rows = [
        r for r in rows
        if r.get("gvhd_entered") or r.get("pb_entered") or r.get("hd_entered")
    ][:30]
    for r in detail_rows:
        _render_defense_minute_page(pdf, r, council_map, def_cfg, term_label, now_str, exporter_name)

    return bytes(pdf.output())


@app.route("/api/v1/datn/defense/export-pdf", methods=["GET"])
async def datn_defense_export_pdf(request):
    ctx, err_resp = _collect_defense_export_context(request)
    if err_resp is not None:
        return err_resp

    all_rows = ctx["rows"]
    req_pid = ctx["project_id"]
    if req_pid:
        if not all_rows:
            return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy hồ sơ bảo vệ của đề tài này."}, status=404)
        target_rows = all_rows
        single_mode = True
        pcode_slug = re.sub(r"[^A-Za-z0-9_-]+", "_", str(all_rows[0].get("project_code") or "DATN"))
        fname = f"Bien_ban_Bao_ve_{pcode_slug}_{_dt.now(_VN_TZ).strftime('%Y%m%d_%H%M')}.pdf"
    else:
        target_rows = [
            r for r in all_rows
            if r.get("eligibility") == "eligible" or r.get("final_score") is not None or r.get("gvhd_entered") or r.get("pb_entered") or r.get("hd_entered")
        ]
        if not target_rows:
            target_rows = all_rows
        single_mode = False
        fname = f"Bien_ban_Phieu_diem_DATN_{ctx['slug']}_{_dt.now(_VN_TZ).strftime('%Y%m%d_%H%M')}.pdf"

    pdf_bytes = _build_defense_minutes_pdf(
        target_rows,
        ctx["council_map"],
        ctx["term_label"],
        ctx["def_cfg"],
        ctx["exporter_name"],
        single_mode=single_mode,
    )
    return raw_response(
        pdf_bytes,
        headers={
            "Content-Type": "application/pdf",
            "Content-Disposition": f'attachment; filename="{fname}"',
        },
    )
