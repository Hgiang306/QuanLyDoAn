# -*- coding: utf-8 -*-
"""
Student <-> Lecturer / Topic Registration & Approval Controller
Supports:
  1. Student chooses a Topic -> automatically targets that topic's GVHD (pending GVHD approval)
  2. Student chooses a GVHD directly -> pending GVHD approval
  3. GVHD approves / rejects pending student requests (enforcing Admin quotas)
  4. GVHD views ONLY their own managed students & pending requests, and can remove students from guidance
"""

import threading
import time
import ujson
from functools import wraps
from sqlalchemy import text
from math import floor
from sqlalchemy.orm.attributes import flag_modified
from gatco.response import json
from application.server import app
from application.database import db
from application.extensions import auth
from application.models import Employee, Project, ProjectEmployee
from application.models.models import Post
from application.controllers.api_auth import (
    load_system_settings,
    ensure_terms_seeded,
    find_term_by_id,
    find_term_for_project,
    get_term_default_limits,
    project_matches_term,
)
from application.controllers.api_academic_catalog import load_academic_catalog
from application.controllers.mail_helper import (
    EMAIL_REGEX,
    send_registration_request_email,
    send_registration_review_email,
)


def serialize_registration(fn):
    """Serialize quota changes across workers; release the lock on rejected requests too."""
    @wraps(fn)
    async def wrapped(*args, **kwargs):
        try:
            db.session.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": 62130241})
            return await fn(*args, **kwargs)
        finally:
            db.session.rollback()
    return wrapped


def _read_json_body(request):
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


def _get_session_user(request):
    user = None
    try:
        user = auth.current_user(request)
    except Exception:
        pass
    if not user:
        try:
            user = request['session'].get('current_user') or request['session'].get('_auth')
        except Exception:
            pass
    return user if isinstance(user, dict) else {}


def _is_lecturer_emp(emp):
    nick = (emp.nick_name or "").lower()
    desc = (emp.description or "").lower()
    return nick == "lecturer" or "giảng viên" in desc


def _is_student_emp(emp):
    nick = (emp.nick_name or "").lower()
    desc = (emp.description or "").lower()
    if nick in ("admin", "lecturer") or "giảng viên" in desc or "quản trị" in desc:
        return False
    return True


def _get_project_gvhd(proj):
    """Return (lecturer_id_str, lecturer_name) for a Project, or (None, None) if open."""
    pe_rows = db.session.query(ProjectEmployee).filter(
        ProjectEmployee.project_id == proj.id
    ).all()
    for pe in pe_rows:
        rc = (pe.role_code or "").lower()
        rn = (pe.role_name or "").lower()
        if rc == "lecturer" or "hướng dẫn" in rn:
            emp = db.session.query(Employee).filter(Employee.id == pe.employee_id).first()
            if emp:
                return str(emp.id), emp.name
    if proj.author_id:
        emp = db.session.query(Employee).filter(Employee.id == proj.author_id).first()
        if emp and _is_lecturer_emp(emp):
            return str(emp.id), emp.name
    return None, None


def _get_lecturer_quotas(lec, settings, term=None):
    """Return (max_topics, max_students, has_custom_quota) scoped to a term (or global fallback)."""
    default_topics, _, default_students = get_term_default_limits(term, settings)
    if not lec:
        return default_topics, default_students, False
    tags = lec.tags if isinstance(lec.tags, dict) else {}
    quota = None
    if isinstance(term, dict) and term.get("id"):
        term_quotas = tags.get("term_quotas") if isinstance(tags.get("term_quotas"), dict) else {}
        q_term = term_quotas.get(str(term.get("id")))
        if isinstance(q_term, dict):
            quota = q_term
    else:
        q_global = tags.get("quota")
        if isinstance(q_global, dict):
            quota = q_global

    if not quota:
        return default_topics, default_students, False
    has_custom = False
    mt = default_topics
    ms = default_students
    if quota.get("max_topics") is not None:
        try:
            mt = max(1, int(quota["max_topics"]))
            has_custom = True
        except Exception:
            mt = default_topics
    if quota.get("max_students") is not None:
        try:
            ms = max(1, int(quota["max_students"]))
            has_custom = True
        except Exception:
            ms = default_students
    return mt, ms, has_custom


def _get_lecturer_project_ids(lecturer_id_str, allowed_proj_ids=None):
    """All non-deleted, non-rejected Project IDs assigned to this lecturer (optionally scoped to allowed_proj_ids)."""
    proj_ids = set()
    pe_rows = db.session.query(ProjectEmployee).filter(
        ProjectEmployee.employee_id == lecturer_id_str
    ).all()
    for pe in pe_rows:
        rc = (pe.role_code or "").lower()
        rn = (pe.role_name or "").lower()
        if rc == "lecturer" or "hướng dẫn" in rn:
            proj_ids.add(str(pe.project_id))

    authored = db.session.query(Project).filter(
        Project.author_id == lecturer_id_str,
        Project.deleted == False
    ).all()
    for p in authored:
        if p.status != 4:
            proj_ids.add(str(p.id))

    # Exclude deleted or rejected projects
    valid_ids = set()
    if proj_ids:
        projs = db.session.query(Project).filter(
            Project.id.in_(list(proj_ids)),
            Project.deleted == False
        ).all()
        for p in projs:
            if p.status != 4:
                pid_str = str(p.id)
                if allowed_proj_ids is None or pid_str in allowed_proj_ids:
                    valid_ids.add(pid_str)
    return valid_ids


def _get_lecturer_approved_students(lecturer_id_str, all_students, projects_by_id, allowed_proj_ids=None, term=None,
                                   project_ids=None, project_memberships=None):
    """
    Return dict { student_id_str: { student_obj, project_id, project_name, project_code, source } }
    combining approved registrations AND direct projects_employees assignments on this lecturer's projects.
    When allowed_proj_ids is provided, counts only students belonging to that term's projects/registrations.
    """
    managed = {}
    my_proj_ids = (project_ids if project_ids is not None else
                   _get_lecturer_project_ids(lecturer_id_str, allowed_proj_ids=allowed_proj_ids))
    term_id_str = str(term.get("id")) if isinstance(term, dict) and term.get("id") else None

    # 1. From approved registrations in student.tags["registration"]
    for stu in all_students:
        tags = stu.tags if isinstance(stu.tags, dict) else {}
        reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
        if reg and reg.get("status") == "approved" and str(reg.get("lecturer_id")) == str(lecturer_id_str):
            pid = reg.get("project_id")
            if allowed_proj_ids is not None:
                if pid:
                    if str(pid) not in allowed_proj_ids:
                        continue
                elif term_id_str:
                    stu_tid = str(reg.get("term_id") or tags.get("datn_term_id") or "")
                    if stu_tid != term_id_str:
                        continue
            proj = projects_by_id.get(str(pid)) if pid else None
            managed[str(stu.id)] = {
                "student": stu,
                "project_id": str(pid) if pid else None,
                "project_name": (proj.name if proj else reg.get("project_name")) or None,
                "project_code": (proj.code if proj else None),
                "source": "registration"
            }

    # 2. From direct projects_employees links on this lecturer's projects
    if my_proj_ids:
        pe_students = ([pe for pid in my_proj_ids for pe in project_memberships.get(pid, [])]
                       if project_memberships is not None else db.session.query(ProjectEmployee).filter(
                           ProjectEmployee.project_id.in_(list(my_proj_ids))
                       ).all())
        stu_by_id = {str(s.id): s for s in all_students}
        for pe in pe_students:
            rc = (pe.role_code or "").lower()
            rn = (pe.role_name or "").lower()
            if rc == "student" or "sinh viên" in rn:
                sid = str(pe.employee_id)
                stu = stu_by_id.get(sid)
                if stu:
                    proj = projects_by_id.get(str(pe.project_id))
                    if sid not in managed or not managed[sid].get("project_id"):
                        managed[sid] = {
                            "student": stu,
                            "project_id": str(pe.project_id),
                            "project_name": proj.name if proj else None,
                            "project_code": proj.code if proj else None,
                            "source": "project"
                        }

    return managed


def _get_topic_max_students(proj, settings, term=None):
    """Return max students allowed for a topic: 1 for individual, term/Admin quota for group."""
    if proj and str(getattr(proj, "client_type", "") or "").lower() == "individual":
        return 1
    _, max_sv_topic, _ = get_term_default_limits(term, settings)
    return max_sv_topic


def _count_project_students(project_id_str, all_students):
    """Count distinct approved students currently in a project."""
    sids = set()
    pe_rows = db.session.query(ProjectEmployee).filter(
        ProjectEmployee.project_id == project_id_str
    ).all()
    for pe in pe_rows:
        rc = (pe.role_code or "").lower()
        rn = (pe.role_name or "").lower()
        if rc == "student" or "sinh viên" in rn:
            sids.add(str(pe.employee_id))
    for stu in all_students:
        tags = stu.tags if isinstance(stu.tags, dict) else {}
        reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
        if reg and reg.get("status") == "approved" and str(reg.get("project_id")) == str(project_id_str):
            sids.add(str(stu.id))
    return len(sids)


def _resolve_student_term(stu, settings, projects_by_id=None, pe_by_student=None):
    """Resolve the ĐATN term dict assigned to a student (explicit datn_term_id, registration, or project membership)."""
    if not stu:
        return None
    tags = stu.tags if isinstance(stu.tags, dict) else {}
    explicit_tid = str(tags.get("datn_term_id") or "").strip()
    if explicit_tid:
        t = find_term_by_id(settings, explicit_tid)
        if t:
            return t

    reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
    if reg:
        reg_tid = str(reg.get("term_id") or "").strip()
        if reg_tid:
            t = find_term_by_id(settings, reg_tid)
            if t:
                return t
        rpid = reg.get("project_id")
        if rpid and projects_by_id:
            proj = projects_by_id.get(str(rpid))
            if proj and proj.status != 4:
                t = find_term_for_project(settings, proj)
                if t:
                    return t

    if pe_by_student and projects_by_id:
        for pid in pe_by_student.get(str(stu.id), []):
            proj = projects_by_id.get(str(pid))
            if proj and proj.status != 4:
                t = find_term_for_project(settings, proj)
                if t:
                    return t
    return None


def _term_short_label(term):
    if not isinstance(term, dict):
        return ""
    parts = [str(term.get("cohort") or "").strip(), str(term.get("batch") or "").strip()]
    lbl = " • ".join([p for p in parts if p])
    if not lbl:
        lbl = str(term.get("academic_year") or "").strip()
    return lbl


def _find_project_term(proj, settings):
    if not proj:
        return None
    terms = settings.get("terms") if isinstance(settings, dict) else []
    if not isinstance(terms, list):
        return None
    for t in terms:
        if project_matches_term(proj, t):
            return t
    return None


@app.route('/api/v1/datn/overview', methods=['GET'])
async def datn_registration_overview(request):
    """Return scoped overview of lecturers, student registration status, pending approvals, and managed students."""
    from application.controllers.helpers.access_control import require_login
    error = require_login(request)
    if error is not None:
        return error
    settings = ensure_terms_seeded(load_system_settings())
    sess_user = _get_session_user(request)
    sess_role = sess_user.get("role")
    sess_uid = sess_user.get("employee_id") or sess_user.get("id")
    req_term_id = (request.args.get("term_id") or "").strip()
    active_term = find_term_by_id(settings, req_term_id) if req_term_id else None

    if sess_role == "lecturer":
        req_lecturer_id = sess_uid
        req_student_id = None
    elif sess_role == "student":
        req_lecturer_id = None
        req_student_id = sess_uid
    else:
        req_lecturer_id = request.args.get("lecturer_id") or sess_uid
        req_student_id = request.args.get("student_id") or sess_uid

    all_emps = db.session.query(Employee).filter(Employee.deleted == False).all()
    lecturers = [e for e in all_emps if _is_lecturer_emp(e)]
    students = [e for e in all_emps if _is_student_emp(e)]

    all_projs = db.session.query(Project).filter(Project.deleted == False).all()
    projects_by_id = {str(p.id): p for p in all_projs}

    pe_by_student = {}
    all_pe = db.session.query(ProjectEmployee).all()
    for pe in all_pe:
        rc = (pe.role_code or "").lower()
        rn = (pe.role_name or "").lower()
        if rc == "student" or "sinh viên" in rn:
            sid = str(pe.employee_id)
            pe_by_student.setdefault(sid, []).append(str(pe.project_id))

    student_terms = {}
    for stu in students:
        st_term = _resolve_student_term(stu, settings, projects_by_id, pe_by_student)
        if st_term and st_term.get("id"):
            student_terms[str(stu.id)] = st_term["id"]

    my_term = None
    if req_student_id:
        stu_self = next((s for s in students if str(s.id) == str(req_student_id)), None)
        if stu_self:
            my_term = _resolve_student_term(stu_self, settings, projects_by_id, pe_by_student)

    # For student callers, automatically scope lecturer quotas & topics to the student's assigned term
    if sess_role == "student" and not active_term and my_term:
        active_term = my_term

    allowed_proj_ids = None
    if active_term:
        allowed_proj_ids = {
            str(p.id) for p in all_projs
            if p.status != 4 and project_matches_term(p, active_term)
        }

    # Reuse the three loaded tables instead of querying per lecturer and topic.
    project_ids_by_lecturer = {}
    project_memberships = {}
    student_ids_by_project = {}
    for pe in all_pe:
        pid, eid = str(pe.project_id), str(pe.employee_id)
        project_memberships.setdefault(pid, []).append(pe)
        rc, rn = (pe.role_code or "").lower(), (pe.role_name or "").lower()
        if rc == "lecturer" or "hướng dẫn" in rn:
            project_ids_by_lecturer.setdefault(eid, set()).add(pid)
        if rc == "student" or "sinh viên" in rn:
            student_ids_by_project.setdefault(pid, set()).add(eid)
    for proj in all_projs:
        if proj.author_id:
            project_ids_by_lecturer.setdefault(str(proj.author_id), set()).add(str(proj.id))
    for lid, ids in project_ids_by_lecturer.items():
        project_ids_by_lecturer[lid] = {
            pid for pid in ids if pid in projects_by_id and projects_by_id[pid].status != 4
            and (allowed_proj_ids is None or pid in allowed_proj_ids)
        }
    for stu in students:
        tags = stu.tags if isinstance(stu.tags, dict) else {}
        reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else {}
        if reg.get("status") == "approved":
            student_ids_by_project.setdefault(str(reg.get("project_id")), set()).add(str(stu.id))

    # Build lecturers summary (for Students to choose GVHD & Admin overview; hidden from GVHD at API level)
    lecturers_summary = []
    visible_lecturers = [] if sess_role == "lecturer" else lecturers
    active_term_id_str = str(active_term.get("id")) if isinstance(active_term, dict) and active_term.get("id") else None
    for lec in visible_lecturers:
        lid = str(lec.id)
        managed_map = _get_lecturer_approved_students(
            lid, students, projects_by_id,
            allowed_proj_ids=allowed_proj_ids,
            term=active_term, project_ids=project_ids_by_lecturer.get(lid, set()),
            project_memberships=project_memberships
        )
        proj_ids = project_ids_by_lecturer.get(lid, set())
        pending_cnt = 0
        for stu in students:
            tags = stu.tags if isinstance(stu.tags, dict) else {}
            reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
            if reg and reg.get("status") == "pending" and str(reg.get("lecturer_id")) == lid:
                if allowed_proj_ids is not None:
                    rpid = reg.get("project_id")
                    if rpid:
                        if str(rpid) not in allowed_proj_ids:
                            continue
                    elif active_term_id_str:
                        stu_tid = str(reg.get("term_id") or tags.get("datn_term_id") or "")
                        if stu_tid != active_term_id_str:
                            continue
                pending_cnt += 1

        lec_topics = []
        for pid in proj_ids:
            p = projects_by_id.get(pid)
            if p and p.status not in (0, 4):
                lec_topics.append({
                    "id": str(p.id),
                    "code": p.code or "",
                    "name": p.name or "",
                    "student_count": len(student_ids_by_project.get(str(p.id), set()))
                })

        lec_tags = lec.tags if isinstance(lec.tags, dict) else {}
        lec_profile = lec_tags.get("profile") if isinstance(lec_tags.get("profile"), dict) else {}
        lec_emp_status = str(lec_tags.get("employment_status") or "ACTIVE").upper()
        is_student_caller = (sess_user.get("role") == "student")
        if is_student_caller and lec_emp_status == "INACTIVE":
            continue
        lec_max_topics, lec_max_students, lec_has_custom = _get_lecturer_quotas(lec, settings, term=active_term)
        lec_entry = {
            "id": lid,
            "name": lec.name,
            "employee_no": lec.employee_no or "",
            "email": lec.email or "",
            "phone": lec.mobile_phone_number or "",
            "mobile_phone_number": lec.mobile_phone_number or "",
            "work_location": lec.work_location or "",
            "description": lec.description or "Giảng viên hướng dẫn",
            "avatar_url": lec.avatar_url or "",
            "expertise": lec.expertise or "",
            "position": lec.position or "",
            "about_me": lec.about_me or "",
            "employment_status": lec_emp_status,
            "faculty_id": lec_profile.get("faculty_id") or "",
            "department_id": lec_profile.get("department_id") or "",
            "academic_rank": lec_profile.get("academic_rank") or "",
            "academic_degree": lec_profile.get("academic_degree") or "",
            "student_count": len(managed_map),
            "pending_count": pending_cnt,
            "topic_count": len(proj_ids),
            "max_topics": lec_max_topics,
            "max_students": lec_max_students,
            "has_custom_quota": lec_has_custom,
            "topics": lec_topics
        }
        if not is_student_caller:
            lec_entry["address"] = lec.address or lec_profile.get("hometown") or ""
            lec_entry["gender"] = lec.gender
            lec_entry["id_identifier"] = lec.id_identifier or ""
            lec_entry["profile"] = lec_profile
        lecturers_summary.append(lec_entry)

    # Build lecturer-scoped view (ONLY this lecturer's managed students & pending requests for the selected term)
    my_students = []
    my_pending_requests = []
    if req_lecturer_id:
        lid = str(req_lecturer_id)
        managed_map = _get_lecturer_approved_students(
            lid, students, projects_by_id,
            allowed_proj_ids=allowed_proj_ids,
            term=active_term, project_ids=project_ids_by_lecturer.get(lid, set()),
            project_memberships=project_memberships
        )
        for sid, info in managed_map.items():
            stu = info["student"]
            s_tags = stu.tags if isinstance(stu.tags, dict) else {}
            s_prof = s_tags.get("profile") if isinstance(s_tags.get("profile"), dict) else {}
            my_students.append({
                "id": str(stu.id),
                "name": stu.name,
                "employee_no": stu.employee_no or "",
                "email": stu.email or "",
                "mobile_phone_number": stu.mobile_phone_number or "",
                "work_location": stu.work_location or "",
                "description": stu.description or "Sinh viên thực hiện ĐATN",
                "address": stu.address or s_prof.get("hometown") or "",
                "gender": stu.gender,
                "id_identifier": stu.id_identifier or "",
                "avatar_url": stu.avatar_url or "",
                "expertise": stu.expertise or "",
                "position": stu.position or "",
                "about_me": stu.about_me or "",
                "profile": s_prof,
                "project_id": info.get("project_id"),
                "project_name": info.get("project_name"),
                "project_code": info.get("project_code"),
                "source": info.get("source")
            })

        for stu in students:
            tags = stu.tags if isinstance(stu.tags, dict) else {}
            reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
            if reg and reg.get("status") == "pending" and str(reg.get("lecturer_id")) == lid:
                pid = reg.get("project_id")
                proj = projects_by_id.get(str(pid)) if pid else None
                if allowed_proj_ids is not None:
                    if pid:
                        if str(pid) not in allowed_proj_ids:
                            continue
                    elif active_term_id_str:
                        stu_tid = str(reg.get("term_id") or tags.get("datn_term_id") or "")
                        if not stu_tid:
                            stu_t = _resolve_student_term(stu, settings, projects_by_id=projects_by_id)
                            stu_tid = str(stu_t.get("id")) if isinstance(stu_t, dict) and stu_t.get("id") else ""
                        if stu_tid != active_term_id_str:
                            continue
                s_prof = tags.get("profile") if isinstance(tags.get("profile"), dict) else {}
                req_term = _find_project_term(proj, settings) if proj else _resolve_student_term(stu, settings, projects_by_id=projects_by_id)
                my_pending_requests.append({
                    "student_id": str(stu.id),
                    "id": str(stu.id),
                    "name": stu.name,
                    "student_name": stu.name,
                    "employee_no": stu.employee_no or "",
                    "student_no": stu.employee_no or "",
                    "email": stu.email or "",
                    "student_email": stu.email or "",
                    "mobile_phone_number": stu.mobile_phone_number or "",
                    "student_phone": stu.mobile_phone_number or "",
                    "work_location": stu.work_location or "",
                    "student_location": stu.work_location or "",
                    "address": stu.address or s_prof.get("hometown") or "",
                    "gender": stu.gender,
                    "id_identifier": stu.id_identifier or "",
                    "avatar_url": stu.avatar_url or "",
                    "expertise": stu.expertise or "",
                    "position": stu.position or "",
                    "about_me": stu.about_me or "",
                    "profile": s_prof,
                    "type": reg.get("type") or ("topic" if pid else "lecturer"),
                    "project_id": str(pid) if pid else None,
                    "project_name": (proj.name if proj else reg.get("project_name")) or None,
                    "project_code": (proj.code if proj else reg.get("project_code")) or None,
                    "term_label": _term_short_label(req_term),
                    "requested_at": reg.get("requested_at")
                })

    # Build student's own registration state
    my_registration = None
    if req_student_id:
        stu_obj = next((s for s in students if str(s.id) == str(req_student_id)), None)
        if stu_obj:
            tags = stu_obj.tags if isinstance(stu_obj.tags, dict) else {}
            reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
            if reg:
                my_registration = dict(reg)
            else:
                # Check if student was directly assigned to a project by Admin
                pe_row = db.session.query(ProjectEmployee).filter(
                    ProjectEmployee.employee_id == stu_obj.id
                ).first()
                if pe_row:
                    proj = projects_by_id.get(str(pe_row.project_id))
                    if proj and proj.status != 4:
                        lec_id, lec_name = _get_project_gvhd(proj)
                        my_registration = {
                            "type": "topic",
                            "lecturer_id": lec_id,
                            "lecturer_name": lec_name or proj.manager or "Chưa chỉ định",
                            "project_id": str(proj.id),
                            "project_name": proj.name,
                            "status": "approved"
                        }

    my_quota = None
    if req_lecturer_id:
        lec_self = next((l for l in lecturers if str(l.id) == str(req_lecturer_id)), None)
        mt, ms, has_custom = _get_lecturer_quotas(lec_self, settings, term=active_term)
        my_quota = {
            "max_topics": mt,
            "max_students": ms,
            "has_custom_quota": has_custom,
            "term_id": active_term.get("id") if active_term else None
        }

    active_term_out = None
    if active_term:
        t_mt, t_mst, t_msg = get_term_default_limits(active_term, settings)
        active_term_out = dict(active_term)
        active_term_out["max_topics_per_gvhd"] = t_mt
        active_term_out["max_students_per_topic"] = t_mst
        active_term_out["max_students_per_gvhd"] = t_msg

    catalog_data = load_academic_catalog()

    return json({
        "error_code": 0,
        "settings": settings,
        "catalog": catalog_data,
        "terms": settings.get("terms") or [],
        "student_terms": student_terms,
        "my_term": my_term,
        "active_term": active_term_out,
        "lecturers": lecturers_summary,
        "my_students": my_students,
        "my_pending_requests": my_pending_requests,
        "my_registration": my_registration,
        "my_quota": my_quota
    })


@app.route('/api/v1/datn/registration/request', methods=['POST'])
@serialize_registration
async def datn_registration_request(request):
    """Student submits a registration request to follow a GVHD directly OR join a Topic (and its GVHD)."""
    body = _read_json_body(request)
    sess_user = _get_session_user(request)
    settings = ensure_terms_seeded(load_system_settings())
    sess_role = sess_user.get("role")
    sess_uid = sess_user.get("employee_id") or sess_user.get("id")

    if sess_role == "lecturer":
        return json({"error_code": "FORBIDDEN", "error_message": "Giảng viên không thể gửi yêu cầu đăng ký sinh viên."}, status=403)

    student_id = sess_uid if sess_role == "student" else (body.get("student_id") or sess_uid)
    project_id = body.get("project_id") or None
    lecturer_id = body.get("lecturer_id") or None

    if not student_id:
        return json({"error_code": "AUTH_REQUIRED", "error_message": "Không xác định được tài khoản sinh viên."}, status=401)

    stu = db.session.query(Employee).filter(Employee.id == student_id, Employee.deleted == False).first()
    if not stu:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy hồ sơ sinh viên trong hệ thống."}, status=404)

    tags = dict(stu.tags) if isinstance(stu.tags, dict) else {}
    existing_reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
    if existing_reg:
        st = existing_reg.get("status")
        if st == "approved":
            return json({
                "error_code": "ALREADY_APPROVED",
                "error_message": f"Bạn đã được GVHD {existing_reg.get('lecturer_name', '')} duyệt hướng dẫn trong đợt này rồi."
            }, status=400)
        if st == "pending":
            return json({
                "error_code": "ALREADY_PENDING",
                "error_message": f"Bạn đang có yêu cầu chờ GVHD {existing_reg.get('lecturer_name', '')} duyệt. Vui lòng hủy yêu cầu cũ trước nếu muốn đổi."
            }, status=400)

    all_emps = db.session.query(Employee).filter(Employee.deleted == False).all()
    all_students = [e for e in all_emps if _is_student_emp(e)]
    all_projs = db.session.query(Project).filter(Project.deleted == False).all()
    projects_by_id = {str(p.id): p for p in all_projs}

    target_proj = None
    target_lec = None
    reg_type = "lecturer"

    stu_term = find_term_by_id(settings, tags.get("datn_term_id")) if tags.get("datn_term_id") else None

    # Academic status & optional GPA/credits eligibility check
    stu_prof = tags.get("profile") if isinstance(tags.get("profile"), dict) else {}
    stu_acad_status = str(stu_prof.get("academic_status") or "STUDYING").upper()
    if stu_acad_status in ("ON_LEAVE", "SUSPENDED"):
        status_vn = "Bảo lưu" if stu_acad_status == "ON_LEAVE" else "Đình chỉ"
        return json({
            "error_code": "ACADEMIC_STATUS_BLOCKED",
            "error_message": f"Sinh viên đang ở trạng thái học vụ \"{status_vn}\", chưa đủ điều kiện đăng ký ĐATN."
        }, status=400)

    elig_rules = (load_academic_catalog() or {}).get("eligibility") or {}
    if elig_rules.get("enforce_eligibility"):
        min_gpa = float(elig_rules.get("min_gpa", 2.0))
        min_credits = int(elig_rules.get("min_credits", 100))
        raw_gpa = stu_prof.get("current_gpa")
        raw_cred = stu_prof.get("accumulated_credit")
        try:
            cur_gpa = float(raw_gpa) if raw_gpa not in (None, "") else None
        except (TypeError, ValueError):
            cur_gpa = None
        try:
            cur_cred = int(float(raw_cred)) if raw_cred not in (None, "") else None
        except (TypeError, ValueError):
            cur_cred = None

        if cur_gpa is None or cur_cred is None:
            return json({
                "error_code": "ELIGIBILITY_MISSING",
                "error_message": f"Hồ sơ chưa cập nhật GPA / Tín chỉ tích lũy (yêu cầu tối thiểu GPA ≥ {min_gpa} và ≥ {min_credits} tín chỉ). Vui lòng liên hệ Quản trị viên."
            }, status=400)
        if cur_gpa < min_gpa or cur_cred < min_credits:
            return json({
                "error_code": "ELIGIBILITY_FAILED",
                "error_message": f"Chưa đủ điều kiện làm ĐATN: hiện có GPA {cur_gpa:.2f} / {cur_cred} tín chỉ (yêu cầu GPA ≥ {min_gpa:.2f} và ≥ {min_credits} tín chỉ)."
            }, status=400)

    if project_id:
        reg_type = "topic"
        target_proj = projects_by_id.get(str(project_id))
        if not target_proj or target_proj.status in (0, 4):
            return json({"error_code": "INVALID_PROJECT", "error_message": "Đề tài không tồn tại hoặc chưa được công bố."}, status=400)

        lec_id, lec_name = _get_project_gvhd(target_proj)
        if not lec_id:
            return json({"error_code": "NO_LECTURER", "error_message": "Đề tài này hiện chưa có Giảng viên hướng dẫn phụ trách."}, status=400)

        target_lec = db.session.query(Employee).filter(Employee.id == lec_id, Employee.deleted == False).first()
        if not target_lec:
            return json({"error_code": "NO_LECTURER", "error_message": "Không tìm thấy Giảng viên hướng dẫn của đề tài này."}, status=400)

        # Check max students per topic (1 for individual, term/Admin quota for group)
        proj_term = find_term_for_project(settings, target_proj)
        if stu_term and proj_term and str(stu_term.get("id")) != str(proj_term.get("id")):
            return json({
                "error_code": "TERM_MISMATCH",
                "error_message": "Đề tài này thuộc đợt khác, không thuộc đợt ĐATN bạn được phân công."
            }, status=400)
        cur_topic_sv = _count_project_students(str(target_proj.id), all_students)
        max_sv_topic = _get_topic_max_students(target_proj, settings, term=proj_term)
        if cur_topic_sv >= max_sv_topic:
            return json({
                "error_code": "TOPIC_FULL",
                "error_message": f"Đề tài này đã đủ số lượng sinh viên tối đa ({cur_topic_sv}/{max_sv_topic} SV)."
            }, status=400)
    else:
        proj_term = stu_term
        if not lecturer_id:
            return json({"error_code": "PARAM_ERROR", "error_message": "Vui lòng chọn Giảng viên hướng dẫn hoặc Đề tài."}, status=400)
        target_lec = db.session.query(Employee).filter(Employee.id == lecturer_id, Employee.deleted == False).first()
        if not target_lec or not _is_lecturer_emp(target_lec):
            return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy Giảng viên hướng dẫn."}, status=404)

    # Check if lecturer is currently locked / inactive
    lec_tags_chk = target_lec.tags if isinstance(target_lec.tags, dict) else {}
    if str(lec_tags_chk.get("employment_status") or "ACTIVE").upper() == "INACTIVE":
        return json({
            "error_code": "LECTURER_INACTIVE",
            "error_message": f"GVHD {target_lec.name} hiện đang tạm ngưng nhận sinh viên hướng dẫn."
        }, status=400)

    # Check max students per GVHD (scoped to project's/student's term when applicable)
    effective_term = proj_term or stu_term
    allowed_term_projs = None
    if effective_term:
        allowed_term_projs = {
            str(p.id) for p in all_projs
            if p.status != 4 and project_matches_term(p, effective_term)
        }
    managed_map = _get_lecturer_approved_students(
        str(target_lec.id), all_students, projects_by_id,
        allowed_proj_ids=allowed_term_projs,
        term=effective_term
    )
    _, max_sv_gvhd, _ = _get_lecturer_quotas(target_lec, settings, term=effective_term)
    if len(managed_map) >= max_sv_gvhd:
        return json({
            "error_code": "LECTURER_FULL",
            "error_message": f"GVHD {target_lec.name} đã đủ chỉ tiêu sinh viên ({len(managed_map)}/{max_sv_gvhd} SV)."
        }, status=400)

    reg_obj = {
        "type": reg_type,
        "lecturer_id": str(target_lec.id),
        "lecturer_name": target_lec.name,
        "project_id": str(target_proj.id) if target_proj else None,
        "project_name": target_proj.name if target_proj else None,
        "term_id": effective_term.get("id") if effective_term else None,
        "status": "pending",
        "requested_at": floor(time.time()),
        "reviewed_at": None,
        "reject_reason": None
    }
    tags["registration"] = reg_obj
    stu.tags = tags
    flag_modified(stu, "tags")
    db.session.commit()

    from application.controllers.api_activity_log import record_activity_log
    record_activity_log(
        request=request,
        action='CREATE',
        subject='Registration',
        record_id=str(stu.id),
        project_id=str(target_proj.id) if target_proj else None,
        summary=f"{stu.name} đăng ký " + (f"đề tài {target_proj.code} - {target_proj.name}" if target_proj else f"GVHD {target_lec.name}"),
        content=reg_obj,
    )

    prof = tags.get("profile") if isinstance(tags.get("profile"), dict) else {}
    lec_email = (target_lec.email or "").strip()
    email_queued = False
    if lec_email and EMAIL_REGEX.match(lec_email):
        email_kwargs = {
            "lecturer_name": target_lec.name,
            "lecturer_email": lec_email,
            "student_name": stu.name,
            "student_code": stu.employee_no or "",
            "student_class": stu.work_location or prof.get("class_name") or "",
            "student_email": (stu.email or prof.get("student_email") or stu.other_email or "").strip(),
            "student_phone": (
                stu.mobile_phone_number
                or stu.work_phone_number
                or prof.get("student_phone")
                or ""
            ).strip(),
            "project_name": target_proj.name if target_proj else "",
        }
        threading.Thread(
            target=send_registration_request_email,
            kwargs=email_kwargs,
            daemon=True,
        ).start()
        email_queued = True

    msg = (
        f"Đã gửi yêu cầu đăng ký đề tài \"{target_proj.name}\" tới GVHD {target_lec.name}. Vui lòng chờ GVHD phê duyệt!"
        if target_proj else
        f"Đã gửi yêu cầu đăng ký theo hướng dẫn của GVHD {target_lec.name}. Vui lòng chờ GVHD phê duyệt!"
    )
    if email_queued:
        msg += f" Hệ thống đã gửi email thông báo tới {target_lec.name}."
    return json({
        "error_code": 0,
        "message": msg,
        "registration": reg_obj,
        "email_queued": email_queued,
    })


@app.route('/api/v1/datn/registration/cancel', methods=['POST'])
async def datn_registration_cancel(request):
    """Student cancels their own pending registration request."""
    body = _read_json_body(request)
    sess_user = _get_session_user(request)
    sess_role = sess_user.get("role")
    sess_uid = sess_user.get("employee_id") or sess_user.get("id")
    if sess_role == "lecturer":
        return json({"error_code": "FORBIDDEN", "error_message": "Không có quyền hủy đăng ký của sinh viên."}, status=403)
    student_id = sess_uid if sess_role == "student" else (body.get("student_id") or sess_uid)

    stu = db.session.query(Employee).filter(Employee.id == student_id, Employee.deleted == False).first()
    if not stu:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy sinh viên."}, status=404)

    tags = dict(stu.tags) if isinstance(stu.tags, dict) else {}
    reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
    if reg and reg.get("status") == "approved":
        return json({"error_code": "ALREADY_APPROVED", "error_message": "Yêu cầu đã được GVHD duyệt, không thể tự hủy."}, status=400)

    tags.pop("registration", None)
    stu.tags = tags
    flag_modified(stu, "tags")
    db.session.commit()
    return json({"error_code": 0, "message": "Đã hủy yêu cầu đăng ký thành công!"})


@app.route('/api/v1/datn/registration/review', methods=['POST'])
@serialize_registration
async def datn_registration_review(request):
    """GVHD approves or rejects a student's pending registration request."""
    body = _read_json_body(request)
    sess_user = _get_session_user(request)
    settings = ensure_terms_seeded(load_system_settings())
    sess_role = sess_user.get("role")
    sess_uid = sess_user.get("employee_id") or sess_user.get("id")

    if sess_role == "student":
        return json({"error_code": "FORBIDDEN", "error_message": "Sinh viên không có quyền duyệt yêu cầu đăng ký."}, status=403)

    student_id = body.get("student_id")
    action = str(body.get("action") or "").lower()
    reason = str(body.get("reason") or "").strip()
    lecturer_id = sess_uid if sess_role == "lecturer" else (body.get("lecturer_id") or sess_uid)

    if not student_id or action not in ("approve", "reject"):
        return json({"error_code": "PARAM_ERROR", "error_message": "Thiếu thông tin sinh viên hoặc hành động duyệt."}, status=400)

    stu = db.session.query(Employee).filter(Employee.id == student_id, Employee.deleted == False).first()
    if not stu:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy sinh viên."}, status=404)

    tags = dict(stu.tags) if isinstance(stu.tags, dict) else {}
    reg = dict(tags.get("registration")) if isinstance(tags.get("registration"), dict) else None
    if not reg or reg.get("status") != "pending":
        return json({"error_code": "NOT_PENDING", "error_message": "Sinh viên này không có yêu cầu nào đang chờ duyệt."}, status=400)

    target_lec_id = str(reg.get("lecturer_id"))
    if sess_user.get("role") != "admin" and lecturer_id and str(lecturer_id) != target_lec_id:
        return json({"error_code": "FORBIDDEN", "error_message": "Bạn không có quyền duyệt yêu cầu dành cho GVHD khác."}, status=403)

    if action == "approve":
        all_emps = db.session.query(Employee).filter(Employee.deleted == False).all()
        all_students = [e for e in all_emps if _is_student_emp(e)]
        all_projs = db.session.query(Project).filter(Project.deleted == False).all()
        projects_by_id = {str(p.id): p for p in all_projs}

        pid = reg.get("project_id")
        target_proj_obj = projects_by_id.get(str(pid)) if pid else None
        proj_term = (
            find_term_for_project(settings, target_proj_obj)
            if target_proj_obj
            else find_term_by_id(settings, reg.get("term_id") or tags.get("datn_term_id"))
        )
        allowed_term_projs = None
        if proj_term:
            allowed_term_projs = {
                str(p.id) for p in all_projs
                if p.status != 4 and project_matches_term(p, proj_term)
            }

        target_lec_obj = next((e for e in all_emps if str(e.id) == target_lec_id), None)
        managed_map = _get_lecturer_approved_students(
            target_lec_id, all_students, projects_by_id,
            allowed_proj_ids=allowed_term_projs,
            term=proj_term
        )
        _, max_sv_gvhd, _ = _get_lecturer_quotas(target_lec_obj, settings, term=proj_term)
        if str(stu.id) not in managed_map and len(managed_map) >= max_sv_gvhd:
            return json({
                "error_code": "LECTURER_FULL",
                "error_message": f"Bạn đã đạt chỉ tiêu tối đa {len(managed_map)}/{max_sv_gvhd} sinh viên theo quy định của Admin."
            }, status=400)

        if pid:
            cur_topic_sv = _count_project_students(str(pid), all_students)
            max_sv_topic = _get_topic_max_students(target_proj_obj, settings, term=proj_term)
            if cur_topic_sv >= max_sv_topic:
                return json({
                    "error_code": "TOPIC_FULL",
                    "error_message": f"Đề tài đã đủ số lượng sinh viên tối đa ({cur_topic_sv}/{max_sv_topic} SV)."
                }, status=400)

            # Link student to project in projects_employees if not already linked
            exists_pe = db.session.query(ProjectEmployee).filter(
                ProjectEmployee.project_id == pid,
                ProjectEmployee.employee_id == stu.id
            ).first()
            if not exists_pe:
                pe = ProjectEmployee(
                    project_id=pid,
                    employee_id=stu.id,
                    role_name="Sinh viên thực hiện",
                    role_code="student",
                    tenant_id="default"
                )
                db.session.add(pe)

        reg["status"] = "approved"
        reg["reviewed_at"] = floor(time.time())
        if proj_term and proj_term.get("id"):
            reg["term_id"] = proj_term["id"]
            if not tags.get("datn_term_id"):
                tags["datn_term_id"] = proj_term["id"]
        tags["registration"] = reg
        stu.tags = tags
        flag_modified(stu, "tags")
        db.session.commit()

        prof = tags.get("profile") if isinstance(tags.get("profile"), dict) else {}
        stu_email = (stu.email or prof.get("student_email") or stu.other_email or "").strip()
        email_queued = False
        if stu_email and EMAIL_REGEX.match(stu_email):
            threading.Thread(
                target=send_registration_review_email,
                kwargs={
                    "student_name": stu.name,
                    "student_email": stu_email,
                    "lecturer_name": reg.get("lecturer_name") or "Giảng viên hướng dẫn",
                    "approved": True,
                    "project_name": reg.get("project_name") or "",
                },
                daemon=True,
            ).start()
            email_queued = True

        rev_pname = (reg.get("project_name") or "").strip()
        rev_pcode = (reg.get("project_code") or "").strip()
        rev_topic_lbl = f"{rev_pcode} — {rev_pname}" if (rev_pcode and rev_pname) else rev_pname
        from application.controllers.api_activity_log import record_activity_log
        record_activity_log(
            request=request,
            action='APPROVE',
            subject='Registration',
            record_id=str(stu.id),
            project_id=str(reg.get("project_id") or "") or None,
            summary=f"Duyệt sinh viên {stu.name}" + (f" vào đề tài {rev_topic_lbl}" if rev_topic_lbl else " vào danh sách hướng dẫn"),
            content={'student_id': str(stu.id), 'student_name': stu.name, 'status': 'pending'},
            content_changed={'student_id': str(stu.id), 'student_name': stu.name, 'status': 'approved', 'project_name': rev_pname, 'lecturer_name': reg.get('lecturer_name') or ''},
        )
        approve_msg = (
            f"Đã duyệt sinh viên {stu.name} tham gia đề tài \"{rev_topic_lbl}\"!"
            if rev_topic_lbl else
            f"Đã duyệt và tiếp nhận sinh viên {stu.name} vào danh sách hướng dẫn!"
        )
        return json({
            "error_code": 0,
            "message": approve_msg,
            "email_queued": email_queued,
        })

    else:
        reg["status"] = "rejected"
        reg["reviewed_at"] = floor(time.time())
        reg["reject_reason"] = reason or "GVHD chưa thể tiếp nhận trong đợt này"
        tags["registration"] = reg
        stu.tags = tags
        flag_modified(stu, "tags")
        db.session.commit()

        from application.controllers.api_activity_log import record_activity_log
        record_activity_log(
            request=request,
            action='REJECT',
            subject='Registration',
            record_id=str(stu.id),
            project_id=str(reg.get("project_id") or "") or None,
            summary=f"Từ chối đăng ký ĐATN của {stu.name}: {reg['reject_reason']}",
            content={'student_id': str(stu.id), 'student_name': stu.name, 'status': 'pending'},
            content_changed={'student_id': str(stu.id), 'student_name': stu.name, 'status': 'rejected', 'reject_reason': reg['reject_reason']},
        )

        prof = tags.get("profile") if isinstance(tags.get("profile"), dict) else {}
        stu_email = (stu.email or prof.get("student_email") or stu.other_email or "").strip()
        email_queued = False
        if stu_email and EMAIL_REGEX.match(stu_email):
            threading.Thread(
                target=send_registration_review_email,
                kwargs={
                    "student_name": stu.name,
                    "student_email": stu_email,
                    "lecturer_name": reg.get("lecturer_name") or "Giảng viên hướng dẫn",
                    "approved": False,
                    "project_name": reg.get("project_name") or "",
                    "reject_reason": reg.get("reject_reason") or "",
                },
                daemon=True,
            ).start()
            email_queued = True

        rev_pname = (reg.get("project_name") or "").strip()
        rev_pcode = (reg.get("project_code") or "").strip()
        rev_topic_lbl = f"{rev_pcode} — {rev_pname}" if (rev_pcode and rev_pname) else rev_pname
        reject_msg = (
            f"Đã từ chối yêu cầu tham gia đề tài \"{rev_topic_lbl}\" của sinh viên {stu.name}."
            if rev_topic_lbl else
            f"Đã từ chối yêu cầu đăng ký hướng dẫn của sinh viên {stu.name}."
        )
        return json({
            "error_code": 0,
            "message": reject_msg,
            "email_queued": email_queued,
        })


@app.route('/api/v1/datn/registration/remove', methods=['POST'])
@serialize_registration
async def datn_registration_remove(request):
    """GVHD removes a student from their own managed list & topics (does NOT delete student account)."""
    body = _read_json_body(request)
    sess_user = _get_session_user(request)
    sess_role = sess_user.get("role")
    sess_uid = sess_user.get("employee_id") or sess_user.get("id")
    if sess_role == "student":
        return json({"error_code": "FORBIDDEN", "error_message": "Sinh viên không có quyền gỡ khỏi danh sách hướng dẫn."}, status=403)
    student_id = body.get("student_id")
    lecturer_id = sess_uid if sess_role == "lecturer" else (body.get("lecturer_id") or sess_uid)

    if not student_id:
        return json({"error_code": "PARAM_ERROR", "error_message": "Thiếu ID sinh viên."}, status=400)

    stu = db.session.query(Employee).filter(Employee.id == student_id, Employee.deleted == False).first()
    if not stu:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy sinh viên."}, status=404)

    tags = dict(stu.tags) if isinstance(stu.tags, dict) else {}
    reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
    if reg and (not lecturer_id or str(reg.get("lecturer_id")) == str(lecturer_id) or sess_user.get("role") == "admin"):
        tags.pop("registration", None)
        stu.tags = tags
        flag_modified(stu, "tags")

    if lecturer_id:
        my_proj_ids = _get_lecturer_project_ids(str(lecturer_id))
        if my_proj_ids:
            db.session.query(ProjectEmployee).filter(
                ProjectEmployee.employee_id == stu.id,
                ProjectEmployee.project_id.in_(list(my_proj_ids))
            ).delete(synchronize_session=False)

    db.session.commit()
    from application.controllers.api_activity_log import record_activity_log
    record_activity_log(
        request=request,
        action='DELETE',
        subject='Registration',
        record_id=str(stu.id),
        summary=f"Gỡ sinh viên {stu.name} khỏi danh sách hướng dẫn",
        content={'student_id': str(stu.id), 'student_name': stu.name, 'lecturer_id': str(lecturer_id or '')},
    )
    return json({"error_code": 0, "message": f"Đã gỡ sinh viên {stu.name} khỏi danh sách hướng dẫn của bạn."})


@app.route('/api/v1/datn/notifications', methods=['GET'])
async def datn_notifications(request):
    """Return role- and term-scoped live notifications (pending registrations, weekly reports, tickets, topics, pinboard)."""
    sess_user = _get_session_user(request)
    sess_role = sess_user.get("role") or ""
    sess_uid = sess_user.get("employee_id") or sess_user.get("id") or ""
    req_term_id = (request.args.get("term_id") or "").strip()

    settings = ensure_terms_seeded(load_system_settings())
    active_term = find_term_by_id(settings, req_term_id) if (req_term_id and sess_role != "student") else None
    active_term_id_str = str(active_term.get("id")) if isinstance(active_term, dict) and active_term.get("id") else None

    all_emps = db.session.query(Employee).filter(Employee.deleted == False).all()
    all_students = [e for e in all_emps if _is_student_emp(e)]
    students_by_id = {str(s.id): s for s in all_students}
    all_projs = db.session.query(Project).filter(Project.deleted == False).all()
    projects_by_id = {str(p.id): p for p in all_projs}

    allowed_proj_ids = None
    if active_term:
        allowed_proj_ids = {
            str(p.id) for p in all_projs
            if p.status != 4 and project_matches_term(p, active_term)
        }

    def _student_matches_active_term(stu, pid_hint=None):
        if not active_term:
            return True
        if pid_hint:
            p_obj = projects_by_id.get(str(pid_hint))
            if p_obj:
                return project_matches_term(p_obj, active_term)
        if not stu:
            return False
        s_tags = stu.tags if isinstance(stu.tags, dict) else {}
        s_reg = s_tags.get("registration") if isinstance(s_tags.get("registration"), dict) else None
        stu_tid = str((s_reg.get("term_id") if s_reg else None) or s_tags.get("datn_term_id") or "")
        if not stu_tid:
            resolved_t = _resolve_student_term(stu, settings, projects_by_id=projects_by_id)
            stu_tid = str(resolved_t.get("id")) if isinstance(resolved_t, dict) and resolved_t.get("id") else ""
        return bool(active_term_id_str and stu_tid == active_term_id_str)

    def _proj_term_lbl(pid_val, stu_obj=None):
        p_obj = projects_by_id.get(str(pid_val)) if pid_val else None
        if p_obj:
            t_obj = _find_project_term(p_obj, settings)
            if t_obj:
                return _term_short_label(t_obj)
            parts = [str(p_obj.client_name or "").strip(), str(p_obj.client_no or "").strip()]
            return " • ".join([x for x in parts if x])
        if stu_obj:
            resolved_t = _resolve_student_term(stu_obj, settings, projects_by_id=projects_by_id)
            if resolved_t:
                return _term_short_label(resolved_t)
        return ""

    items = []
    pending_reg_count = 0
    pending_proj_count = 0
    student_approved = False

    if sess_role == "lecturer" and sess_uid:
        lid = str(sess_uid)
        for stu in all_students:
            tags = stu.tags if isinstance(stu.tags, dict) else {}
            reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
            if reg and reg.get("status") == "pending" and str(reg.get("lecturer_id")) == lid:
                pid = reg.get("project_id")
                if not _student_matches_active_term(stu, pid):
                    continue
                pending_reg_count += 1
                proj = projects_by_id.get(str(pid)) if pid else None
                pname = (proj.name if proj else reg.get("project_name")) or ""
                pcode = (proj.code if proj else reg.get("project_code")) or ""
                topic_lbl = f"{pcode} — {pname}" if (pcode and pname) else pname
                t_lbl = _proj_term_lbl(pid, stu)
                stu_code = f" ({stu.employee_no})" if stu.employee_no else ""
                if pname:
                    msg_txt = f"{stu.name}{stu_code} xin tham gia đề tài \"{(pcode + ' - ' if pcode else '')}{pname}\""
                else:
                    msg_txt = f"{stu.name}{stu_code} gửi yêu cầu đăng ký theo bạn hướng dẫn"
                items.append({
                    "id": f"reg_pending_{stu.id}_{reg.get('requested_at') or 0}",
                    "type": "pending_registration",
                    "actionable": True,
                    "student_id": str(stu.id),
                    "student_name": stu.name or "",
                    "student_no": stu.employee_no or "",
                    "project_id": str(pid) if pid else None,
                    "project_name": pname,
                    "project_code": pcode,
                    "topic_label": topic_lbl,
                    "term_label": t_lbl,
                    "title": "Sinh viên đăng ký ĐATN chờ duyệt",
                    "message": msg_txt,
                    "route": "#projects" if pid else "#students",
                    "created_at": reg.get("requested_at") or 0
                })

    elif sess_role == "student" and sess_uid:
        stu_obj = next((s for s in all_students if str(s.id) == str(sess_uid)), None)
        if stu_obj:
            tags = stu_obj.tags if isinstance(stu_obj.tags, dict) else {}
            reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
            if reg:
                st = reg.get("status")
                lec_name = reg.get("lecturer_name") or "GVHD"
                pname = reg.get("project_name") or ""
                t_lbl = _proj_term_lbl(reg.get("project_id"), stu_obj)
                if st == "approved":
                    student_approved = True
                    msg_txt = (
                        f"GVHD {lec_name} đã duyệt bạn tham gia đề tài \"{pname}\"."
                        if pname else f"GVHD {lec_name} đã duyệt yêu cầu hướng dẫn ĐATN của bạn."
                    )
                    items.append({
                        "id": f"reg_approved_{stu_obj.id}_{reg.get('reviewed_at') or 0}",
                        "type": "registration_approved",
                        "actionable": False,
                        "term_label": t_lbl,
                        "title": "Đăng ký ĐATN đã được duyệt",
                        "message": msg_txt,
                        "route": "#projects",
                        "created_at": reg.get("reviewed_at") or 0
                    })
                elif st == "rejected":
                    reason = reg.get("reject_reason") or ""
                    items.append({
                        "id": f"reg_rejected_{stu_obj.id}_{reg.get('reviewed_at') or 0}",
                        "type": "registration_rejected",
                        "actionable": False,
                        "term_label": t_lbl,
                        "title": "Yêu cầu đăng ký ĐATN bị từ chối",
                        "message": f"GVHD {lec_name} chưa tiếp nhận" + (f": {reason}" if reason else "."),
                        "route": "#lecturers",
                        "created_at": reg.get("reviewed_at") or 0
                    })
            else:
                pe_row = db.session.query(ProjectEmployee).filter(ProjectEmployee.employee_id == stu_obj.id).first()
                if pe_row:
                    proj = projects_by_id.get(str(pe_row.project_id))
                    if proj and proj.status != 4:
                        student_approved = True

    elif sess_role == "admin":
        for p in all_projs:
            if p.status == 0:
                if active_term and not project_matches_term(p, active_term):
                    continue
                pending_proj_count += 1
                items.append({
                    "id": f"proj_pending_{p.id}",
                    "type": "pending_project",
                    "actionable": True,
                    "project_id": str(p.id),
                    "term_label": _proj_term_lbl(p.id),
                    "title": "Đề tài mới chờ Admin duyệt",
                    "message": f"{p.manager or 'GVHD'} đề xuất đề tài \"{(p.code + ' - ' if p.code else '')}{p.name}\"",
                    "route": "#projects",
                    "created_at": p.created_at or 0
                })
        for stu in all_students:
            tags = stu.tags if isinstance(stu.tags, dict) else {}
            reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
            if reg and reg.get("status") == "pending":
                pid = reg.get("project_id")
                if not _student_matches_active_term(stu, pid):
                    continue
                pending_reg_count += 1
                pname = reg.get("project_name") or ""
                items.append({
                    "id": f"admin_reg_pending_{stu.id}_{reg.get('requested_at') or 0}",
                    "type": "pending_registration_info",
                    "actionable": False,
                    "term_label": _proj_term_lbl(pid, stu),
                    "title": "Sinh viên đang chờ GVHD duyệt",
                    "message": f"{stu.name} ({stu.employee_no or 'SV'}) đăng ký " + (f"đề tài \"{pname}\" • " if pname else "") + f"GVHD: {reg.get('lecturer_name') or 'N/A'}",
                    "route": "#students",
                    "created_at": reg.get("requested_at") or 0
                })

    # Include Weekly Reports & Support Tickets notifications (role- and term-scoped)
    from application.controllers.api_weekly_report import WEEKLY_REPORT_CATEGORY
    from application.controllers.api_ticket import TICKET_CATEGORY, _lecturer_student_ids as _tk_lec_stu_ids

    now_ts_notif = floor(time.time())
    pending_weekly_count = 0

    lec_supervised_ids = set()
    lec_proj_ids = set()
    if sess_role == "lecturer" and sess_uid:
        lid_str = str(sess_uid)
        lec_supervised_ids = _tk_lec_stu_ids(lid_str)
        for p in all_projs:
            g_id, _ = _get_project_gvhd(p)
            if g_id and str(g_id) == lid_str:
                lec_proj_ids.add(str(p.id))

    stu_my_proj_id = ""
    if sess_role == "student" and sess_uid:
        sid_str = str(sess_uid)
        stu_self = next((s for s in all_students if str(s.id) == sid_str), None)
        if stu_self:
            st_tags = stu_self.tags if isinstance(stu_self.tags, dict) else {}
            st_reg = st_tags.get("registration") if isinstance(st_tags.get("registration"), dict) else None
            if st_reg and st_reg.get("status") == "approved" and st_reg.get("project_id"):
                stu_my_proj_id = str(st_reg.get("project_id"))
            if not stu_my_proj_id:
                pe_me = db.session.query(ProjectEmployee).filter(ProjectEmployee.employee_id == stu_self.id).first()
                if pe_me and pe_me.project_id:
                    stu_my_proj_id = str(pe_me.project_id)

    weekly_posts = (
        db.session.query(Post)
        .filter(Post.deleted == False, Post.category_name == WEEKLY_REPORT_CATEGORY)
        .order_by(Post.updated_at.desc())
        .limit(100)
        .all()
    )
    eval_label_map = {
        "passed": "✓ Đạt yêu cầu",
        "excellent": "★ Xuất sắc",
        "needs_work": "⚠ Cần bổ sung / Sửa lại",
    }
    admin_wr_added = 0
    for wpo in weekly_posts:
        wt = wpo.tags if isinstance(wpo.tags, dict) else {}
        wk_num = int(wt.get("week") or 1)
        wpid = str(wt.get("project_id") or "")
        w_stu_id = str(wt.get("student_id") or (wpo.author_employee_id or ""))
        w_stu_name = str(wt.get("student_name") or wpo.author_name or "Sinh viên")
        w_lec_id = str(wt.get("lecturer_id") or "")
        w_lec_name = str(wt.get("lecturer_name") or "")
        w_pcode = str(wt.get("project_code") or "")
        w_pname = str(wt.get("project_name") or "")
        w_eval = str(wt.get("evalStatus") or "pending").lower()
        w_fb = str(wt.get("evalFeedback") or "").strip()
        w_sub_at = int(wt.get("submitted_at") or wpo.publish_at or wpo.created_at or 0)
        w_eval_at = int(wt.get("evaluated_at") or 0)
        has_sub = bool(
            str(wt.get("goal") or "").strip()
            or str(wt.get("result") or "").strip()
            or str(wt.get("issues") or "").strip()
            or str(wt.get("github") or "").strip()
            or str(wt.get("docs") or "").strip()
            or str(wt.get("video") or "").strip()
        )
        proj_tag = (f"{w_pcode} - {w_pname}" if (w_pcode and w_pname) else (w_pname or w_pcode))
        w_stu_obj = students_by_id.get(w_stu_id)
        w_in_term = True
        if active_term:
            if wpid and wpid != "default":
                w_in_term = (allowed_proj_ids is not None and wpid in allowed_proj_ids)
            else:
                w_in_term = _student_matches_active_term(w_stu_obj, wpid)
        w_term_lbl = _proj_term_lbl(wpid, w_stu_obj)

        w_revs = wt.get("revisions") if isinstance(wt.get("revisions"), list) else []
        rev_cnt = len(w_revs)
        latest_rev = w_revs[-1] if w_revs else {}
        prev_rev = w_revs[-2] if rev_cnt >= 2 else {}
        is_after_nw = bool(latest_rev.get("afterNeedsWork")) or (
            rev_cnt >= 2 and str(prev_rev.get("evalStatus") or "").lower() == "needs_work"
        )
        is_updated_rev = rev_cnt >= 2

        if sess_role == "lecturer" and sess_uid:
            if not w_in_term:
                continue
            lid_str = str(sess_uid)
            belongs_to_lec = (
                (w_lec_id and w_lec_id == lid_str)
                or (w_stu_id and w_stu_id in lec_supervised_ids)
                or (wpid and wpid in lec_proj_ids)
            )
            if belongs_to_lec and has_sub and w_eval == "pending":
                pending_weekly_count += 1
                if is_after_nw:
                    n_type = "weekly_resubmitted"
                    n_title = f"Báo cáo Tuần {wk_num} đã nộp lại sau yêu cầu sửa"
                    n_msg = f"{w_stu_name} đã chỉnh sửa & nộp lại Tuần {wk_num} (Lần {rev_cnt})" + (f" • {proj_tag}" if proj_tag else "")
                elif is_updated_rev:
                    n_type = "weekly_resubmitted"
                    n_title = f"Báo cáo Tuần {wk_num} có cập nhật mới (Lần {rev_cnt})"
                    n_msg = f"{w_stu_name} vừa cập nhật báo cáo Tuần {wk_num} (Lần {rev_cnt})" + (f" • {proj_tag}" if proj_tag else "")
                else:
                    n_type = "weekly_submitted"
                    n_title = f"Báo cáo Tuần {wk_num} mới chờ duyệt"
                    n_msg = f"{w_stu_name} đã nộp báo cáo Tuần {wk_num}" + (f" • {proj_tag}" if proj_tag else "")
                items.append({
                    "id": f"weekly_sub_{wpo.id}_{w_sub_at}",
                    "type": n_type,
                    "actionable": True,
                    "project_id": wpid,
                    "week": wk_num,
                    "term_label": w_term_lbl,
                    "title": n_title,
                    "message": n_msg,
                    "route": "#review",
                    "created_at": w_sub_at or now_ts_notif
                })
        elif sess_role == "admin":
            if not w_in_term:
                continue
            if has_sub and w_eval == "pending":
                pending_weekly_count += 1
                if admin_wr_added < 10:
                    admin_wr_added += 1
                    if is_after_nw:
                        a_type = "weekly_resubmitted"
                        a_title = f"SV nộp lại báo cáo Tuần {wk_num} (Lần {rev_cnt})"
                        a_msg = f"{w_stu_name} đã sửa & nộp lại Tuần {wk_num}" + (f" ({proj_tag})" if proj_tag else "") + (f" • GVHD: {w_lec_name}" if w_lec_name else "")
                    elif is_updated_rev:
                        a_type = "weekly_resubmitted"
                        a_title = f"SV cập nhật báo cáo Tuần {wk_num} (Lần {rev_cnt})"
                        a_msg = f"{w_stu_name} đã cập nhật Tuần {wk_num}" + (f" ({proj_tag})" if proj_tag else "") + (f" • GVHD: {w_lec_name}" if w_lec_name else "")
                    else:
                        a_type = "weekly_submitted"
                        a_title = f"SV nộp báo cáo Tuần {wk_num}"
                        a_msg = f"{w_stu_name} đã nộp báo cáo Tuần {wk_num}" + (f" ({proj_tag})" if proj_tag else "") + (f" • GVHD: {w_lec_name}" if w_lec_name else "")
                    items.append({
                        "id": f"admin_weekly_sub_{wpo.id}_{w_sub_at}",
                        "type": a_type,
                        "actionable": False,
                        "project_id": wpid,
                        "week": wk_num,
                        "term_label": w_term_lbl,
                        "title": a_title,
                        "message": a_msg,
                        "route": "#review",
                        "created_at": w_sub_at or now_ts_notif
                    })
        elif sess_role == "student" and sess_uid:
            sid_str = str(sess_uid)
            belongs_to_stu = (w_stu_id == sid_str) or (stu_my_proj_id and wpid == stu_my_proj_id)
            if belongs_to_stu and (w_eval in ("passed", "excellent", "needs_work") or w_fb):
                st_lbl = eval_label_map.get(w_eval, "Đã nhận xét")
                fb_snip = (w_fb[:90] + "...") if len(w_fb) > 90 else w_fb
                ev_lec = str(wt.get("evalLecturer") or w_lec_name or "GVHD")
                items.append({
                    "id": f"weekly_eval_{wpo.id}_{w_eval_at or wpo.updated_at or 0}",
                    "type": "weekly_needs_work" if w_eval == "needs_work" else "weekly_evaluated",
                    "actionable": bool(w_eval == "needs_work"),
                    "project_id": wpid,
                    "week": wk_num,
                    "term_label": w_term_lbl,
                    "title": f"GVHD đã đánh giá Báo cáo Tuần {wk_num}",
                    "message": f"{ev_lec}: {st_lbl}" + (f" — {fb_snip}" if fb_snip else ""),
                    "route": "#weekly",
                    "created_at": w_eval_at or wpo.updated_at or now_ts_notif
                })
            w_ext_until = int(wt.get("extended_until") or 0)
            w_ext_at = int(wt.get("extended_at") or 0)
            if belongs_to_stu and w_ext_until > now_ts_notif:
                from datetime import datetime as _ext_dt, timezone as _ext_tz, timedelta as _ext_td
                ext_vn = _ext_dt.fromtimestamp(w_ext_until, _ext_tz(_ext_td(hours=7))).strftime("%H:%M %d/%m/%Y")
                ext_by = str(wt.get("extended_by_name") or w_lec_name or "GVHD")
                ext_reason = str(wt.get("extension_reason") or "").strip()
                items.append({
                    "id": f"weekly_ext_{wpo.id}_{w_ext_at or w_ext_until}",
                    "type": "weekly_extended",
                    "actionable": True,
                    "project_id": wpid,
                    "week": wk_num,
                    "term_label": w_term_lbl,
                    "title": f"Đã mở gia hạn nộp Báo cáo Tuần {wk_num}",
                    "message": f"{ext_by} gia hạn đến {ext_vn}" + (f" ({ext_reason})" if ext_reason else ""),
                    "route": "#weekly",
                    "created_at": w_ext_at or wpo.updated_at or now_ts_notif
                })

    ticket_posts = (
        db.session.query(Post)
        .filter(Post.deleted == False, Post.category_name == TICKET_CATEGORY)
        .order_by(Post.updated_at.desc())
        .limit(50)
        .all()
    )
    admin_tk_added = 0
    for tpo in ticket_posts:
        tt = tpo.tags if isinstance(tpo.tags, dict) else {}
        t_status = str(tt.get("status") or "open").lower()
        t_sender_id = str(tt.get("sender_id") or (tpo.author_employee_id or ""))
        t_sender_name = str(tpo.author_name or tt.get("sender_name") or "Sinh viên")
        t_lec_id = str(tt.get("lecturer_id") or "")
        t_pid = str(tt.get("project_id") or "")
        t_replies = tt.get("replies") if isinstance(tt.get("replies"), list) else []
        t_stu_obj = students_by_id.get(t_sender_id)
        t_in_term = _student_matches_active_term(t_stu_obj, t_pid or None) if active_term else True
        t_term_lbl = _proj_term_lbl(t_pid or None, t_stu_obj)

        if sess_role == "lecturer" and sess_uid:
            if not t_in_term:
                continue
            lid_str = str(sess_uid)
            belongs_to_lec = (t_lec_id == lid_str) or (t_sender_id in lec_supervised_ids)
            if belongs_to_lec and t_status == "open" and t_sender_id != lid_str:
                items.append({
                    "id": f"ticket_open_{tpo.id}_{tpo.updated_at or tpo.created_at or 0}",
                    "type": "ticket_open",
                    "actionable": True,
                    "term_label": t_term_lbl,
                    "title": "Phiếu thắc mắc mới từ sinh viên",
                    "message": f"{t_sender_name}: \"{tpo.title or 'Câu hỏi mới'}\"",
                    "route": "#tickets",
                    "created_at": tpo.updated_at or tpo.created_at or now_ts_notif
                })
        elif sess_role == "admin":
            if not t_in_term:
                continue
            if t_status == "open" and admin_tk_added < 6:
                admin_tk_added += 1
                items.append({
                    "id": f"admin_ticket_open_{tpo.id}_{tpo.updated_at or tpo.created_at or 0}",
                    "type": "ticket_open",
                    "actionable": False,
                    "term_label": t_term_lbl,
                    "title": "Phiếu thắc mắc mới chờ giải đáp",
                    "message": f"{t_sender_name}: \"{tpo.title or 'Câu hỏi mới'}\"",
                    "route": "#tickets",
                    "created_at": tpo.updated_at or tpo.created_at or now_ts_notif
                })
        elif sess_role == "student" and sess_uid:
            sid_str = str(sess_uid)
            belongs_ticket = (t_sender_id == sid_str) or (not t_sender_id and stu_my_proj_id and t_pid == stu_my_proj_id)
            if belongs_ticket and t_replies:
                staff_replies = [r for r in t_replies if str(r.get("author_role") or "") in ("lecturer", "admin")]
                if staff_replies:
                    last_rp = staff_replies[-1]
                    rp_txt = str(last_rp.get("content") or "").strip()
                    rp_snip = (rp_txt[:85] + "...") if len(rp_txt) > 85 else rp_txt
                    rp_role_lbl = "Quản trị viên" if str(last_rp.get("author_role") or "") == "admin" else "GVHD"
                    rp_author = last_rp.get("author_name") or rp_role_lbl
                    items.append({
                        "id": f"ticket_replied_{tpo.id}_{last_rp.get('created_at') or 0}",
                        "type": "ticket_replied",
                        "actionable": False,
                        "term_label": t_term_lbl,
                        "title": f"{rp_role_lbl} đã phản hồi phiếu thắc mắc",
                        "message": f"{rp_author} trả lời \"{tpo.title or ''}\": {rp_snip}",
                        "route": "#tickets",
                        "created_at": int(last_rp.get("created_at") or tpo.updated_at or now_ts_notif)
                    })

    # Include recent Pinboard announcements respecting target audience, cohort/batch, active_term and publish schedule
    from application.controllers.api_pinboard import announcement_visible_for_user, _get_student_scope_info
    stu_scope_notif = _get_student_scope_info(sess_uid) if sess_role == "student" else None
    from sqlalchemy import or_
    posts = (
        db.session.query(Post)
        .filter(
            Post.deleted == False,
            or_(
                Post.category_name.is_(None),
                Post.category_name.notin_(("DATN_TICKET", "DATN_WEEKLY_REPORT", "DATN_MEETING", "DATN_REMINDER", "DATN_DEFENSE_RECORD", "DATN_DEFENSE_GRADE", "DATN_COUNCIL", "DATN_MILESTONE", "DATN_CHAT_THREAD", "DATN_CHAT_MESSAGE", "DATN_CHAT_UPLOAD")),
            ),
        )
        .order_by(Post.created_at.desc())
        .limit(100)
        .all()
    )
    added_posts = 0
    pinboard_count = 0
    for po in posts:
        if not announcement_visible_for_user(po, sess_user, now_ts_notif, stu_scope_notif):
            continue
        po_tags = po.tags if isinstance(po.tags, dict) else {}
        post_cohort = str(po_tags.get("cohort") or "").strip().upper()
        post_batch = str(po_tags.get("batch") or "").strip().lower()
        post_year = str(po_tags.get("academic_year") or "").strip().lower()
        if active_term:
            if not (post_cohort or post_batch or post_year):
                continue
            act_c = str(active_term.get("cohort") or "").strip().upper()
            act_b = str(active_term.get("batch") or "").strip().lower()
            act_y = str(active_term.get("academic_year") or "").strip().lower()
            if act_c and post_cohort != act_c:
                continue
            if act_b and post_batch != act_b:
                continue
            if act_y and post_year != act_y:
                continue
        pinboard_count += 1
        if added_posts < 8:
            added_posts += 1
            snippet = (po.description or po.content or "").strip()
            if len(snippet) > 110:
                snippet = snippet[:107] + "..."
            target_lbl = po_tags.get("target_label") or ""
            msg_text = (f"[{target_lbl}] " if target_lbl and sess_role == "admin" else "") + (snippet or "Xem chi tiết trên Bảng tin thông báo")
            post_term_lbl = " • ".join([x for x in [po_tags.get("cohort") or "", po_tags.get("batch") or ""] if x])
            items.append({
                "id": f"post_{po.id}",
                "type": "post",
                "actionable": False,
                "term_label": post_term_lbl,
                "title": po.title or "Thông báo mới",
                "message": msg_text,
                "route": "#pinboard",
                "created_at": po.publish_at or po.created_at or 0
            })

    # Include upcoming GVHD/Admin scheduled progress meetings
    try:
        from datetime import datetime as _mtg_dt
        from application.controllers.api_meeting import (
            MEETING_CATEGORY,
            _is_meeting_post,
            _serialize_meeting,
            _student_context,
            _lecturer_project_ids,
            meeting_visible_to_user,
        )
        today_iso_mtg = _mtg_dt.now().strftime("%Y-%m-%d")
        mtg_rows = (
            db.session.query(Post)
            .filter(Post.deleted == False, Post.category_name == MEETING_CATEGORY)
            .order_by(Post.updated_at.desc())
            .limit(200)
            .all()
        )
        stu_ctx_m = _student_context(sess_uid) if sess_role == "student" else None
        lec_pids_m = _lecturer_project_ids(sess_uid) if sess_role == "lecturer" else None
        upcoming_mtgs = []
        for mpo in mtg_rows:
            if not _is_meeting_post(mpo):
                continue
            m_item = _serialize_meeting(mpo)
            if active_term_id_str and m_item.get("term_id") and m_item.get("term_id") != active_term_id_str:
                continue
            if not meeting_visible_to_user(m_item, sess_role, sess_uid, stu_ctx=stu_ctx_m, lec_proj_ids=lec_pids_m):
                continue

            d_parts = (m_item.get("meeting_date") or "").split("-")
            d_disp = f"{d_parts[2]}/{d_parts[1]}/{d_parts[0]}" if len(d_parts) == 3 else (m_item.get("meeting_date") or "")

            # Notify Lecturer/Admin if any student marked busy
            if sess_role in ("lecturer", "admin"):
                for rv in (m_item.get("rsvp_list") or []):
                    if rv.get("status") == "busy":
                        items.append({
                            "id": f"mtg_busy_{m_item['id']}_{rv.get('student_id')}_{rv.get('responded_at') or 0}",
                            "type": "meeting_rsvp_busy",
                            "actionable": True,
                            "term_label": m_item.get("term_label") or "",
                            "title": f"SV báo bận lịch họp {d_disp}",
                            "message": f"{rv.get('student_name')} báo bận buổi \"{m_item['title']}\": {rv.get('reason')}",
                            "route": "#calendar",
                            "created_at": rv.get("responded_at") or m_item.get("updated_at") or now_ts_notif,
                        })

            # Notify Student when meeting minutes are recorded
            if sess_role == "student" and m_item.get("has_minutes"):
                mins = m_item.get("minutes") or {}
                txt_min = (mins.get("action_items") or mins.get("summary") or "").strip()
                if len(txt_min) > 95:
                    txt_min = txt_min[:92] + "..."
                items.append({
                    "id": f"mtg_min_{m_item['id']}_{mins.get('recorded_at') or 0}",
                    "type": "meeting_minutes",
                    "actionable": False,
                    "term_label": m_item.get("term_label") or "",
                    "title": f"Đã có biên bản họp ({d_disp})",
                    "message": f"{m_item['title']}: {txt_min}",
                    "route": "#calendar",
                    "created_at": mins.get("recorded_at") or m_item.get("updated_at") or now_ts_notif,
                })

            if m_item.get("status") != "scheduled":
                continue
            if (m_item.get("meeting_date") or "") < today_iso_mtg:
                continue
            upcoming_mtgs.append(m_item)
        upcoming_mtgs.sort(key=lambda x: (x.get("meeting_date") or "", x.get("start_time") or ""))
        for m_item in upcoming_mtgs[:6]:
            d_parts = (m_item.get("meeting_date") or "").split("-")
            d_disp = f"{d_parts[2]}/{d_parts[1]}/{d_parts[0]}" if len(d_parts) == 3 else (m_item.get("meeting_date") or "")
            loc_txt = f" • {m_item['location']}" if m_item.get("location") else ""
            proj_txt = f" ({m_item['project_code']})" if m_item.get("project_code") else ""
            items.append({
                "id": f"meeting_{m_item['id']}",
                "type": "meeting_scheduled",
                "actionable": False,
                "term_label": m_item.get("term_label") or "",
                "title": f"Lịch họp: {m_item['title']}{proj_txt}",
                "message": f"{d_disp} ({m_item.get('start_time')}–{m_item.get('end_time')}) • GVHD: {m_item.get('lecturer_name')}{loc_txt}",
                "route": "#calendar",
                "created_at": m_item.get("updated_at") or m_item.get("created_at") or now_ts_notif,
            })
    except Exception:
        pass

    # Include progress reminders sent to current student
    if sess_role == "student" and sess_uid:
        try:
            from application.controllers.api_weekly_report import REMINDER_CATEGORY, _is_reminder_post, _serialize_reminder
            rem_rows = (
                db.session.query(Post)
                .filter(Post.deleted == False, Post.category_name == REMINDER_CATEGORY)
                .order_by(Post.created_at.desc())
                .limit(50)
                .all()
            )
            sid_str = str(sess_uid)
            for rpo in rem_rows:
                if not _is_reminder_post(rpo):
                    continue
                rem = _serialize_reminder(rpo)
                target_sids = [str(x) for x in (rem.get("student_ids") or [])]
                if sid_str not in target_sids and not (stu_my_proj_id and rem.get("project_id") == stu_my_proj_id):
                    continue
                ov_w = rem.get("overdue_weeks") or []
                nw_w = rem.get("needs_work_weeks") or []
                wk_parts = []
                if ov_w:
                    wk_parts.append("Quá hạn T" + ", T".join(str(x) for x in ov_w))
                if nw_w:
                    wk_parts.append("Cần sửa T" + ", T".join(str(x) for x in nw_w))
                gate_codes = rem.get("overdue_gates") or []
                if gate_codes:
                    wk_parts.append("Trễ mốc " + ", ".join(gate_codes))
                wk_lbl = " • ".join(wk_parts)
                msg_body = rem.get("message") or wk_lbl or "Vui lòng cập nhật báo cáo tiến độ."
                if wk_lbl and rem.get("message"):
                    msg_body = f"[{wk_lbl}] {rem['message']}"
                items.append({
                    "id": f"reminder_{rem['id']}",
                    "type": "progress_reminder",
                    "actionable": True,
                    "project_id": rem.get("project_id") or "",
                    "term_label": rem.get("term_label") or "",
                    "title": f"Nhắc nhở tiến độ từ {rem.get('sender_name') or 'GVHD'}",
                    "message": msg_body,
                    "route": "#milestones" if gate_codes and not (ov_w or nw_w) else "#weekly",
                    "created_at": rem.get("created_at") or now_ts_notif,
                })
        except Exception:
            pass

    pending_defense_count = 0
    try:
        from application.controllers.api_defense import DEFENSE_RECORD_CATEGORY, _is_defense_post
        def_rows = (
            db.session.query(Post)
            .filter(Post.deleted == False, Post.category_name == DEFENSE_RECORD_CATEGORY)
            .order_by(Post.updated_at.desc())
            .limit(100)
            .all()
        )
        admin_def_added = 0
        for dpo in def_rows:
            if not _is_defense_post(dpo):
                continue
            dt = dpo.tags if isinstance(dpo.tags, dict) else {}
            dpid = str(dt.get("project_id") or "")
            d_proj = projects_by_id.get(dpid)
            if not d_proj or d_proj.status in (0, 4):
                continue
            d_in_term = project_matches_term(d_proj, active_term) if active_term else True
            d_el = str(dt.get("eligibility") or "pending").lower()
            d_sub_name = str(dt.get("submitted_by_name") or dpo.author_name or "Sinh viên")
            d_code = str(dt.get("project_code") or d_proj.code or "ĐATN")
            d_term_lbl = _proj_term_lbl(dpid)

            if sess_role == "lecturer" and sess_uid:
                if not d_in_term:
                    continue
                lid_str = str(sess_uid)
                d_lec_ids = [str(x) for x in (dt.get("lecturer_ids") or [])]
                if (lid_str in d_lec_ids or dpid in lec_proj_ids) and d_el == "pending":
                    pending_defense_count += 1
                    items.append({
                        "id": f"defense_pending_{dpo.id}_{dt.get('submitted_at') or dpo.updated_at or 0}",
                        "type": "defense_pending",
                        "actionable": True,
                        "project_id": dpid,
                        "term_label": d_term_lbl,
                        "title": f"Hồ sơ bảo vệ cuối kỳ chờ xét duyệt ({d_code})",
                        "message": f"{d_sub_name} đã nộp hồ sơ bảo vệ cuối kỳ.",
                        "route": "#defense",
                        "created_at": int(dt.get("submitted_at") or dpo.updated_at or now_ts_notif),
                    })
            elif sess_role == "admin":
                if not d_in_term:
                    continue
                if d_el == "pending":
                    pending_defense_count += 1
                    if admin_def_added < 8:
                        admin_def_added += 1
                        items.append({
                            "id": f"admin_defense_pending_{dpo.id}_{dt.get('submitted_at') or dpo.updated_at or 0}",
                            "type": "defense_pending",
                            "actionable": False,
                            "project_id": dpid,
                            "term_label": d_term_lbl,
                            "title": f"Hồ sơ cuối kỳ mới ({d_code})",
                            "message": f"{d_sub_name} đã nộp hồ sơ bảo vệ chờ GVHD xét duyệt.",
                            "route": "#defense",
                            "created_at": int(dt.get("submitted_at") or dpo.updated_at or now_ts_notif),
                        })
            elif sess_role == "student" and sess_uid:
                d_stu_ids = [str(x) for x in (dt.get("student_ids") or [])]
                if (str(sess_uid) in d_stu_ids or (stu_my_proj_id and dpid == stu_my_proj_id)) and d_el in ("eligible", "needs_revision", "not_eligible"):
                    el_lbl_map = {
                        "eligible": "Đủ điều kiện bảo vệ",
                        "needs_revision": "Yêu cầu bổ sung hồ sơ",
                        "not_eligible": "Chưa đủ điều kiện bảo vệ",
                    }
                    items.append({
                        "id": f"defense_el_{dpo.id}_{dt.get('eligibility_at') or dpo.updated_at or 0}",
                        "type": "defense_eligibility",
                        "actionable": bool(d_el == "needs_revision"),
                        "project_id": dpid,
                        "term_label": d_term_lbl,
                        "title": f"Kết quả xét điều kiện bảo vệ ({d_code})",
                        "message": f"{dt.get('eligibility_by_name') or 'GVHD'}: {el_lbl_map.get(d_el, d_el)}" + (f" — {dt.get('eligibility_note')}" if dt.get("eligibility_note") else ""),
                        "route": "#defense",
                        "created_at": int(dt.get("eligibility_at") or dpo.updated_at or now_ts_notif),
                    })
    except Exception:
        pass

    # Sort: actionable items first, then newest timestamp
    items.sort(key=lambda x: (0 if x.get("actionable") else 1, -(x.get("created_at") or 0)))

    return json({
        "error_code": 0,
        "pending_reg_count": pending_reg_count,
        "pending_proj_count": pending_proj_count,
        "pending_weekly_count": pending_weekly_count,
        "pending_defense_count": pending_defense_count,
        "pinboard_count": pinboard_count,
        "student_approved": student_approved,
        "notifications": items
    })


@app.route('/api/v1/datn/lecturer-quotas', methods=['POST'])
@serialize_registration
async def datn_save_lecturer_quotas(request):
    """Admin configures custom max_topics & max_students per GVHD (or resets to global defaults)."""
    sess_user = _get_session_user(request)
    if sess_user.get("role") != "admin":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Chỉ Quản trị viên mới có quyền thiết lập chỉ tiêu riêng cho từng GVHD."
        }, status=403)

    body = _read_json_body(request)
    items = body.get("quotas")
    if not isinstance(items, list):
        if body.get("lecturer_id"):
            items = [body]
        else:
            return json({
                "error_code": "PARAM_ERROR",
                "error_message": "Thiếu danh sách chỉ tiêu giảng viên cần cập nhật."
            }, status=400)

    settings = ensure_terms_seeded(load_system_settings())
    target_term_id = str(body.get("term_id") or "").strip()
    target_term = find_term_by_id(settings, target_term_id) if target_term_id else None
    if target_term_id and not target_term:
        return json({
            "error_code": "NOT_FOUND",
            "error_message": "Không tìm thấy đợt ĐATN cần cập nhật chỉ tiêu GVHD."
        }, status=404)

    default_topics, _, default_students = get_term_default_limits(target_term, settings)

    updated_ids = []
    for item in items:
        if not isinstance(item, dict):
            continue
        lid = str(item.get("lecturer_id") or "").strip()
        if not lid:
            continue
        emp = db.session.query(Employee).filter(Employee.id == lid, Employee.deleted == False).first()
        if not emp or not _is_lecturer_emp(emp):
            continue

        tags = dict(emp.tags) if isinstance(emp.tags, dict) else {}
        if target_term:
            term_quotas = dict(tags.get("term_quotas")) if isinstance(tags.get("term_quotas"), dict) else {}
            if item.get("reset"):
                if target_term_id in term_quotas:
                    term_quotas.pop(target_term_id, None)
                    tags["term_quotas"] = term_quotas
                    emp.tags = tags
                    flag_modified(emp, "tags")
                    updated_ids.append(lid)
                continue
            try:
                mt = max(1, int(item.get("max_topics", default_topics)))
            except Exception:
                mt = default_topics
            try:
                ms = max(1, int(item.get("max_students", default_students)))
            except Exception:
                ms = default_students
            term_quotas[target_term_id] = {
                "max_topics": mt,
                "max_students": ms
            }
            tags["term_quotas"] = term_quotas
            emp.tags = tags
            flag_modified(emp, "tags")
            updated_ids.append(lid)
            continue

        if item.get("reset"):
            if "quota" in tags:
                tags.pop("quota", None)
                emp.tags = tags
                flag_modified(emp, "tags")
                updated_ids.append(lid)
            continue

        try:
            mt = max(1, int(item.get("max_topics", default_topics)))
        except Exception:
            mt = default_topics
        try:
            ms = max(1, int(item.get("max_students", default_students)))
        except Exception:
            ms = default_students

        tags["quota"] = {
            "max_topics": mt,
            "max_students": ms
        }
        emp.tags = tags
        flag_modified(emp, "tags")
        updated_ids.append(lid)

    db.session.commit()
    term_label = f" ({target_term.get('cohort', '')} • {target_term.get('batch', '')})" if target_term else ""
    from application.controllers.api_activity_log import record_activity_log
    record_activity_log(
        request=request,
        action='UPDATE',
        subject='Settings',
        summary=f"Cập nhật chỉ tiêu hướng dẫn cho {len(updated_ids)} giảng viên{term_label}",
        content_changed={'term_id': target_term_id or None, 'updated_count': len(updated_ids), 'lecturer_ids': updated_ids},
    )
    return json({
        "error_code": 0,
        "term_id": target_term_id or None,
        "updated_count": len(updated_ids),
        "updated_ids": updated_ids,
        "message": f"Đã cập nhật chỉ tiêu riêng cho {len(updated_ids)} giảng viên{term_label}."
    })


@app.route('/api/v1/datn/lecturer/status', methods=['POST'])
async def datn_lecturer_toggle_status(request):
    """Admin locks or unlocks a lecturer (ACTIVE <-> INACTIVE) for ĐATN guidance."""
    sess_user = _get_session_user(request)
    if not sess_user or sess_user.get("role") != "admin":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Chỉ Quản trị viên mới có quyền khóa/mở trạng thái công tác của giảng viên."
        }, status=403)

    body = _read_json_body(request)
    lecturer_id = body.get("lecturer_id") or body.get("employee_id")
    status_val = str(body.get("employment_status") or "").strip().upper()
    if not lecturer_id or status_val not in ("ACTIVE", "INACTIVE"):
        return json({
            "error_code": "PARAM_ERROR",
            "error_message": "Thiếu ID giảng viên hoặc trạng thái không hợp lệ (ACTIVE / INACTIVE)."
        }, status=400)

    lec = db.session.query(Employee).filter(Employee.id == lecturer_id, Employee.deleted == False).first()
    if not lec or not _is_lecturer_emp(lec):
        return json({
            "error_code": "NOT_FOUND",
            "error_message": "Không tìm thấy hồ sơ Giảng viên."
        }, status=404)

    tags = dict(lec.tags) if isinstance(lec.tags, dict) else {}
    tags["employment_status"] = status_val
    lec.tags = tags
    flag_modified(lec, "tags")
    db.session.commit()

    msg = (
        f"Đã khóa trạng thái nhận sinh viên của GVHD {lec.name}."
        if status_val == "INACTIVE" else
        f"Đã mở lại trạng thái công tác cho GVHD {lec.name}."
    )
    return json({
        "error_code": 0,
        "lecturer_id": str(lec.id),
        "employment_status": status_val,
        "message": msg
    })
