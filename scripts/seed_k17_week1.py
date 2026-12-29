# -*- coding: utf-8 -*-
"""Seed Week 1 reports (submitted on time with full evidence + passed eval)
for K17 • Đợt 1 projects, leaving 5 students unsubmitted (Red overdue demo).

CRITICAL SAFETY: Inserts rows directly into PostgreSQL `post` table only.
Does NOT call any email / SMTP / notification-mail sender.
"""

import hashlib
import os
import sys
import uuid
from datetime import datetime, timedelta, timezone

REPO_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if REPO_DIR not in sys.path:
    sys.path.insert(0, REPO_DIR)

from application.database import db
from application.models import Employee, Post, Project, ProjectEmployee
from application.controllers.api_auth import (
    ensure_terms_seeded,
    find_term_by_id,
    load_system_settings,
    project_matches_term,
)

K17_TERM_ID = "term_892c59d2a7"
VN_TZ = timezone(timedelta(hours=7))
UNSUBMITTED_TARGET = 5


def seed_k17_week1():
    sett = ensure_terms_seeded(load_system_settings())
    k17 = find_term_by_id(sett, K17_TERM_ID)
    if not k17:
        raise RuntimeError(f"Term {K17_TERM_ID} not found")

    all_projs = db.session.query(Project).filter(Project.deleted == False).all()
    k17_projs = [p for p in all_projs if project_matches_term(p, k17) and p.status not in (0, 4)]
    k17_projs.sort(key=lambda p: str(p.code or p.name or ""))

    emp_map = {str(e.id): e for e in db.session.query(Employee).filter(Employee.deleted == False).all()}
    pes = db.session.query(ProjectEmployee).all()
    stu_by_pid = {}
    lec_by_pid = {}
    for pe in pes:
        if not pe.project_id or not pe.employee_id:
            continue
        pid_s = str(pe.project_id)
        eid_s = str(pe.employee_id)
        if pe.role_code == "student":
            stu_by_pid.setdefault(pid_s, []).append(eid_s)
        elif pe.role_code == "lecturer":
            lec_by_pid.setdefault(pid_s, []).append(eid_s)

    projs_with_stu = [p for p in k17_projs if stu_by_pid.get(str(p.id))]

    # Existing Week 1 (or any weekly report) projects stay untouched
    existing_wrs = db.session.query(Post).filter(
        Post.deleted == False,
        Post.category_name == "DATN_WEEKLY_REPORT",
    ).all()
    has_w1_pids = set()
    for w in existing_wrs:
        tags = w.tags if isinstance(w.tags, dict) else {}
        pid_s = str(tags.get("project_id") or "")
        if pid_s and int(tags.get("week") or 0) == 1:
            has_w1_pids.add(pid_s)

    missing_w1 = [p for p in projs_with_stu if str(p.id) not in has_w1_pids]
    # Keep the first 5 missing-W1 projects unsubmitted (Red overdue demo), seed the rest on time
    skipped_unsubmitted = missing_w1[:UNSUBMITTED_TARGET]
    to_seed = missing_w1[UNSUBMITTED_TARGET:]

    # Week 1 of K17 • Đợt 1: 2026-12-06 .. 2026-12-12 (deadline 2026-12-12 23:59:59+07:00)
    inserted = 0
    for idx, proj in enumerate(to_seed):
        pid_s = str(proj.id)
        code = str(proj.code or "DATN")
        code_slug = code.lower().replace(" ", "-")
        stu_ids = stu_by_pid.get(pid_s, [])
        stu_emp = emp_map.get(stu_ids[0]) if stu_ids else None
        stu_id = str(stu_emp.id) if stu_emp else ""
        stu_name = (stu_emp.name if stu_emp else "") or "Sinh viên"

        lec_ids = lec_by_pid.get(pid_s, [])
        lec_emp = emp_map.get(lec_ids[0]) if lec_ids else None
        lec_id = str(lec_emp.id) if lec_emp else (str(proj.author_id) if proj.author_id else "")
        lec_name = (lec_emp.name if lec_emp else "") or str(proj.manager or "Giảng viên hướng dẫn")

        # Deterministic varied submission timestamp inside 2026-12-10 .. 2026-12-12 08:00..21:45 +07:00
        h_int = int(hashlib.md5(pid_s.encode("utf-8")).hexdigest()[:6], 16)
        day = 10 + (h_int % 3)        # 10, 11, or 12 Dec 2026
        hour = 8 + ((h_int >> 3) % 13)  # 08..20
        minute = (h_int >> 7) % 60
        sub_dt = datetime(2026, 12, day, hour, minute, 0, tzinfo=VN_TZ)
        sub_ts = int(sub_dt.timestamp())
        sub_iso = sub_dt.isoformat()

        eval_dt = datetime(2026, 12, 12, 22, 15 + (idx % 40), 0, tzinfo=VN_TZ)
        eval_ts = int(eval_dt.timestamp())
        eval_iso = eval_dt.isoformat()

        goal = f"Khảo sát quy trình nghiệp vụ, phân tích yêu cầu và hoàn thiện Đề cương chi tiết đề tài {code}."
        result = f"Đã hoàn thành khảo sát tài liệu tham khảo, xác định phạm vi bài toán \"{proj.name}\" và nộp Đề cương chi tiết Tuần 1."
        issues = "Không có vướng mắc."
        github = f"https://github.com/dnu-cntt/{code_slug}"
        docs = f"https://drive.google.com/file/d/decuong_{code_slug}_tuan1"
        video = f"https://youtu.be/demo_{code_slug}_tuan1"
        eval_status = "excellent" if (idx % 10 == 0) else "passed"
        eval_feedback = "Nộp đúng hạn, đề cương rõ ràng, đủ minh chứng tuần 1."

        snapshot = {
            "version": 1,
            "goal": goal,
            "result": result,
            "issues": issues,
            "github": github,
            "docs": docs,
            "video": video,
            "submittedAt": sub_iso,
            "submitted_at": sub_ts,
            "evalStatus": eval_status,
            "evalFeedback": eval_feedback,
            "evalLecturer": lec_name,
            "evaluatedAt": eval_iso,
            "afterNeedsWork": False,
        }

        tags = {
            "kind": "datn_weekly_report",
            "project_id": pid_s,
            "project_code": code,
            "project_name": str(proj.name or ""),
            "week": 1,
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
            "updatedAt": sub_iso,
            "submitted_at": sub_ts,
            "evalStatus": eval_status,
            "evalLecturer": lec_name,
            "evalFeedback": eval_feedback,
            "evaluatedAt": eval_iso,
            "evaluated_at": eval_ts,
            "revisions": [snapshot],
            "submitted_under_extension": False,
        }

        po = Post(
            id=str(uuid.uuid4()),
            code=f"WR-{code}-W1",
            title=f"Báo cáo Tuần 1 - {code}",
            content=result,
            description=result[:200],
            category_name="DATN_WEEKLY_REPORT",
            author_name=stu_name,
            author_employee_id=stu_emp.id if stu_emp else None,
            publish_at=sub_ts,
            is_feature=False,
            tags=tags,
            tenant_id="default",
        )
        db.session.add(po)
        inserted += 1

    db.session.commit()
    print(
        f"SEED_K17_W1_OK: total_with_stu={len(projs_with_stu)}, "
        f"already_had_w1={len(has_w1_pids)}, inserted_w1_ontime={inserted}, "
        f"left_unsubmitted={len(skipped_unsubmitted)} {[p.code for p in skipped_unsubmitted]}"
    )


if __name__ == "__main__":
    seed_k17_week1()

