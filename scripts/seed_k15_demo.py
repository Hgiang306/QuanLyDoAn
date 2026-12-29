# -*- coding: utf-8 -*-
"""Idempotent Demo Data Seeder STRICTLY scoped to K15 • đợt 1 (term_ad0b455fdc).

NEVER touches K17 • Đợt 1 (term_892c59d2a7).
Seeds 6 complete student thesis lifecycles in K15 • đợt 1 covering:
  - Green / Yellow (extension & needs_work revisions) / Red (overdue + reminder) weekly reports
  - Defense Tab 1 (pending, needs_revision, eligible)
  - Defense Tab 2 (assigned reviewers, 2 Councils synced to calendar)
  - Defense Tab 3 (published/locked score, QA discrepancy >= 2.0, pending HD grade)
  - Meetings (RSVP + minutes) and Ticket
"""

import os
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm.attributes import flag_modified

REPO_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if REPO_DIR not in sys.path:
    sys.path.insert(0, REPO_DIR)

from application.database import db
from application.models import Employee, Post, Project, ProjectEmployee
from application.controllers.api_auth import compute_term_weeks, ensure_terms_seeded, load_system_settings
from application.controllers.api_defense import _normalize_defense_config, _recompute_defense_scores
from application.controllers.mail_helper import generate_salt, hash_password

TARGET_TERM_ID = "term_ad0b455fdc"  # K15 • đợt 1
FORBIDDEN_TERM_ID = "term_892c59d2a7"  # K17 • Đợt 1 — must NEVER be touched
DEMO_PW = "K15Demo@2026"
VN_TZ = timezone(timedelta(hours=7))


def _ensure_student(stu_no, name, email, term_id):
    emp = db.session.query(Employee).filter(
        Employee.employee_no == stu_no,
        Employee.deleted == False,
    ).first()
    now_ts = int(time.time())
    if not emp:
        salt = generate_salt()
        emp = Employee(
            id=str(uuid.uuid4()),
            employee_no=stu_no,
            name=name,
            name_for_search=name.lower(),
            email=email,
            nick_name="student",
            work_location="CNTT K15",
            tags={
                "auth": {
                    "password_hash": hash_password(DEMO_PW, salt),
                    "salt": salt,
                    "must_change_password": False,
                    "passwd_expired_date": now_ts + 86400 * 180,
                },
                "datn_term_id": term_id,
                "profile": {
                    "student_email": email,
                    "current_gpa": 3.25,
                    "accumulated_credit": 132,
                    "academic_status": "STUDYING",
                },
            },
            tenant_id="default",
        )
        db.session.add(emp)
        db.session.flush()
    return emp


def _get_lecturers():
    preferred_names = [
        "TS. Vũ Hải Cảnh",
        "TS. Trần Thanh Phong",
        "TS. Trần Quý Nam",
        "TS. Trần Đăng Công",
    ]
    found = {}
    all_lecs = db.session.query(Employee).filter(Employee.deleted == False).all()
    for e in all_lecs:
        if e.name in preferred_names:
            found[e.name] = e
    fallback = [
        e for e in all_lecs
        if any(k in (e.nick_name or "").lower() for k in ("gv", "lecturer", "giảng"))
    ]
    for idx, pname in enumerate(preferred_names):
        if pname not in found and idx < len(fallback):
            found[pname] = fallback[idx]
    return found


def _upsert_project(code, name, desc, gvhd_emp, stu_emp, status, term):
    assert str(term.get("id")) != FORBIDDEN_TERM_ID
    sd = datetime.strptime(term["start_date"], "%Y-%m-%d").date()
    ed = datetime.strptime(term["end_date"], "%Y-%m-%d").date()
    term_start_ts = int(datetime(sd.year, sd.month, sd.day, 0, 0, 0, tzinfo=VN_TZ).timestamp())
    term_end_ts = int(datetime(ed.year, ed.month, ed.day, 23, 59, 59, tzinfo=VN_TZ).timestamp())
    proj = db.session.query(Project).filter(Project.code == code, Project.deleted == False).first()
    if not proj:
        proj = Project(
            id=str(uuid.uuid4()),
            code=code,
            name=name,
            name_for_search=name.lower(),
            description=desc,
            author_id=gvhd_emp.id,
            manager=gvhd_emp.name,
            client_name=term["cohort"],
            client_no=term["batch"],
            product_name=term["academic_year"],
            start_date=term_start_ts,
            end_date=term_end_ts,
            status=status,
            tenant_id="default",
        )
        db.session.add(proj)
        db.session.flush()
    else:
        proj.name = name
        proj.description = desc
        proj.author_id = gvhd_emp.id
        proj.manager = gvhd_emp.name
        proj.client_name = term["cohort"]
        proj.client_no = term["batch"]
        proj.product_name = term["academic_year"]
        proj.start_date = term_start_ts
        proj.end_date = term_end_ts
        proj.status = status

    # Ensure ProjectEmployee links
    existing_links = db.session.query(ProjectEmployee).filter(ProjectEmployee.project_id == proj.id).all()
    link_map = {(str(pe.employee_id), pe.role_code): pe for pe in existing_links}
    if (str(gvhd_emp.id), "lecturer") not in link_map:
        db.session.add(ProjectEmployee(
            project_id=proj.id,
            employee_id=gvhd_emp.id,
            role_code="lecturer",
            role_name="Giảng viên hướng dẫn",
        ))
    if (str(stu_emp.id), "student") not in link_map:
        db.session.add(ProjectEmployee(
            project_id=proj.id,
            employee_id=stu_emp.id,
            role_code="student",
            role_name="Sinh viên thực hiện",
        ))

    stu_tags = dict(stu_emp.tags or {})
    stu_tags["datn_term_id"] = TARGET_TERM_ID
    stu_tags["registration"] = {
        "status": "approved",
        "project_id": str(proj.id),
        "project_code": proj.code,
        "project_name": proj.name,
        "lecturer_id": str(gvhd_emp.id),
        "lecturer_name": gvhd_emp.name,
    }
    stu_emp.tags = stu_tags
    flag_modified(stu_emp, "tags")
    db.session.flush()
    return proj


def _upsert_weekly(proj, stu_emp, gvhd_emp, week_num, week_info, mode="green"):
    pid = str(proj.id)
    po = db.session.query(Post).filter(
        Post.deleted == False,
        Post.category_name == "DATN_WEEKLY_REPORT",
        Post.tags["project_id"].astext == pid,
        Post.tags["week"].astext == str(week_num),
    ).first()

    end_dt = datetime.strptime(week_info["end_date"], "%Y-%m-%d").date()
    on_time_ts = int(datetime(end_dt.year, end_dt.month, end_dt.day, 19, 30, 0, tzinfo=VN_TZ).timestamp())
    late_ts = on_time_ts + 86400 * 2
    sub_ts = late_ts if mode in ("yellow_ext", "yellow_revise") else on_time_ts
    sub_iso = datetime.fromtimestamp(sub_ts, VN_TZ).isoformat()

    eval_status = "passed"
    if mode == "green" and week_num in (6, 12):
        eval_status = "excellent"
    elif mode == "yellow_pending":
        eval_status = "pending"

    github_url = f"https://github.com/k15-demo/{proj.code.lower()}"
    docs_url = f"https://drive.google.com/file/d/k15_{proj.code.lower()}_w{week_num}"
    video_url = "" if mode == "yellow_ext" else f"https://youtu.be/demo_{proj.code.lower()}_w{week_num}"

    rev1 = {
        "version": 1,
        "goal": f"Hoàn thành mục tiêu kỹ thuật Tuần {week_num} đề tài {proj.code}",
        "result": f"Đã cài đặt module và chạy kiểm thử chức năng Tuần {week_num}.",
        "issues": "Không có vướng mắc lớn.",
        "github": github_url,
        "docs": docs_url,
        "video": video_url,
        "submittedAt": sub_iso,
        "submitted_at": sub_ts,
        "evalStatus": "needs_work" if mode == "yellow_revise" else eval_status,
        "evalFeedback": "Cần bổ sung biểu đồ sequence chi tiết." if mode == "yellow_revise" else "Đạt tiến độ tuần.",
        "evalLecturer": gvhd_emp.name,
        "evaluatedAt": sub_iso,
        "afterNeedsWork": False,
    }
    revs = [rev1]
    if mode == "yellow_revise":
        rev2 = dict(rev1, version=2, result=rev1["result"] + " Đã bổ sung sơ đồ Sequence & test.", evalStatus="passed", afterNeedsWork=True, evalFeedback="Đã bổ sung đầy đủ.")
        revs.append(rev2)

    tags = {
        "kind": "datn_weekly_report",
        "project_id": pid,
        "project_code": proj.code,
        "project_name": proj.name,
        "week": week_num,
        "student_id": str(stu_emp.id),
        "student_name": stu_emp.name,
        "lecturer_id": str(gvhd_emp.id),
        "lecturer_name": gvhd_emp.name,
        "goal": revs[-1]["goal"],
        "result": revs[-1]["result"],
        "issues": revs[-1]["issues"],
        "github": github_url,
        "docs": docs_url,
        "video": video_url,
        "updatedAt": sub_iso,
        "submitted_at": sub_ts,
        "evalStatus": revs[-1]["evalStatus"],
        "evalLecturer": gvhd_emp.name,
        "evalFeedback": revs[-1]["evalFeedback"],
        "evaluatedAt": sub_iso,
        "evaluated_at": sub_ts,
        "revisions": revs,
        "submitted_under_extension": bool(mode == "yellow_ext"),
    }
    if mode == "yellow_ext":
        dl_orig = int(datetime(end_dt.year, end_dt.month, end_dt.day, 23, 59, 59, tzinfo=VN_TZ).timestamp())
        tags["extended_until"] = late_ts + 3600
        tags["extended_until_iso"] = datetime.fromtimestamp(late_ts + 3600, VN_TZ).isoformat()
        tags["extension_reason"] = "Sinh viên ốm có xác nhận, gia hạn nộp Tuần " + str(week_num)
        tags["extended_by_id"] = str(gvhd_emp.id)
        tags["extended_by_name"] = gvhd_emp.name
        tags["extended_at"] = dl_orig + 3600
        tags["original_deadline_ts"] = dl_orig
        tags["extension_history"] = [{
            "action": "extend",
            "extended_until": tags["extended_until"],
            "reason": tags["extension_reason"],
            "by_name": gvhd_emp.name,
            "at": tags["extended_at"],
        }]

    if not po:
        po = Post(
            id=str(uuid.uuid4()),
            code=f"WR-{proj.code}-W{week_num}",
            title=f"Báo cáo Tuần {week_num} - {proj.code}",
            content=revs[-1]["result"],
            category_name="DATN_WEEKLY_REPORT",
            author_name=stu_emp.name,
            author_employee_id=stu_emp.id,
            publish_at=sub_ts,
            tags=tags,
            tenant_id="default",
        )
        db.session.add(po)
    else:
        po.tags = tags
        flag_modified(po, "tags")


def _upsert_council(code, name, term, def_date, start_time, room, chair, sec, members, slot_entries):
    po = db.session.query(Post).filter(
        Post.deleted == False,
        Post.category_name == "DATN_COUNCIL",
        Post.code == code,
    ).first()
    tags = {
        "kind": "datn_council",
        "name": name,
        "term_id": term["id"],
        "term_label": f"{term['cohort']} • {term['batch']}",
        "defense_date": def_date,
        "start_time": start_time,
        "slot_minutes": 30,
        "room": room,
        "chair_id": str(chair.id),
        "chair_name": chair.name,
        "secretary_id": str(sec.id),
        "secretary_name": sec.name,
        "member_ids": [str(m.id) for m in members],
        "member_names": [m.name for m in members],
        "notes": "Hội đồng bảo vệ khóa K15 đợt 1 (dữ liệu thực nghiệm & demo)",
        "slots": slot_entries,
    }
    now_ts = int(time.time())
    if not po:
        po = Post(
            id=str(uuid.uuid4()),
            code=code,
            title=name,
            content=f"Phòng {room} • Ngày {def_date}",
            category_name="DATN_COUNCIL",
            author_name="Quản trị hệ thống",
            publish_at=now_ts,
            tags=tags,
            tenant_id="default",
        )
        db.session.add(po)
        db.session.flush()
    else:
        po.title = name
        po.tags = tags
        flag_modified(po, "tags")
    return po


def _upsert_defense_record(proj, stu_emp, gvhd_emp, reviewer_emp, council_po, slot_info, spec, def_cfg):
    pid = str(proj.id)
    po = db.session.query(Post).filter(
        Post.deleted == False,
        Post.category_name == "DATN_DEFENSE_RECORD",
        Post.tags["project_id"].astext == pid,
    ).first()
    now_ts = int(time.time())
    tags = {
        "kind": "datn_defense_record",
        "project_id": pid,
        "project_code": proj.code,
        "project_name": proj.name,
        "report_url": f"https://drive.google.com/file/d/k15_{proj.code.lower()}_thesis.pdf",
        "slide_url": "" if spec["eligibility"] == "needs_revision" else f"https://drive.google.com/file/d/k15_{proj.code.lower()}_slide.pdf",
        "source_url": f"https://github.com/k15-demo/{proj.code.lower()}",
        "demo_url": f"https://youtu.be/k15_demo_{proj.code.lower()}",
        "student_note": "Em đã hoàn thiện hồ sơ cuối kỳ nộp Hội đồng K15.",
        "submitted_at": now_ts - 86400 * 5,
        "submitted_by_id": str(stu_emp.id),
        "submitted_by_name": stu_emp.name,
        "eligibility": spec["eligibility"],
        "eligibility_note": spec["eligibility_note"],
        "eligibility_by_id": str(gvhd_emp.id) if spec["eligibility"] != "pending" else "",
        "eligibility_by_name": gvhd_emp.name if spec["eligibility"] != "pending" else "",
        "eligibility_at": (now_ts - 86400 * 3) if spec["eligibility"] != "pending" else 0,
        "reviewer_id": str(reviewer_emp.id) if reviewer_emp else "",
        "reviewer_name": reviewer_emp.name if reviewer_emp else "",
        "reviewer_assigned_at": (now_ts - 86400 * 2) if reviewer_emp else 0,
        "council_id": str(council_po.id) if council_po else "",
        "council_name": council_po.title if council_po else "",
        "defense_date": slot_info.get("defense_date", "") if slot_info else "",
        "defense_start": slot_info.get("start_time", "") if slot_info else "",
        "defense_end": slot_info.get("end_time", "") if slot_info else "",
        "defense_room": slot_info.get("room", "") if slot_info else "",
        "defense_order": slot_info.get("order", 0) if slot_info else 0,
        "scores_published": bool(spec.get("published")),
        "scores_locked": bool(spec.get("locked")),
    }

    for slot_key, score_val in spec.get("scores", {}).items():
        if score_val is None:
            continue
        tags[f"score_{slot_key}"] = score_val
        tags[f"rubric_{slot_key}"] = {
            "clo1": round(min(10.0, score_val + 0.2), 2),
            "clo2": score_val,
            "clo3": round(max(0.0, score_val - 0.1), 2),
            "clo4": score_val,
        }
        tags[f"comment_{slot_key}"] = spec.get("comments", {}).get(slot_key, "Đạt chuẩn đầu ra CLO1–CLO4.")
        tags[f"{slot_key}_graded_at"] = now_ts - 3600
        tags[f"{slot_key}_graded_by"] = gvhd_emp.name if slot_key == "gvhd" else (reviewer_emp.name if slot_key == "pb" and reviewer_emp else "Hội đồng K15")

    _recompute_defense_scores(tags, def_cfg)

    if not po:
        po = Post(
            id=str(uuid.uuid4()),
            code=f"DEF-{proj.code}",
            title=f"Hồ sơ bảo vệ {proj.code}",
            content=proj.name,
            category_name="DATN_DEFENSE_RECORD",
            author_name=stu_emp.name,
            author_employee_id=stu_emp.id,
            publish_at=now_ts,
            tags=tags,
            tenant_id="default",
        )
        db.session.add(po)
    else:
        po.tags = tags
        flag_modified(po, "tags")


def seed():
    settings = ensure_terms_seeded(load_system_settings())
    terms = settings.get("terms") or []
    k15_term = next((t for t in terms if t.get("id") == TARGET_TERM_ID), None)
    if not k15_term:
        raise RuntimeError(f"Không tìm thấy đợt {TARGET_TERM_ID} (K15 • đợt 1) trong system_settings!")
    assert k15_term["id"] != FORBIDDEN_TERM_ID

    weeks = compute_term_weeks(k15_term["start_date"], k15_term["end_date"])
    lecs = _get_lecturers()
    canh = lecs["TS. Vũ Hải Cảnh"]
    phong = lecs["TS. Trần Thanh Phong"]
    nam = lecs["TS. Trần Quý Nam"]
    cong = lecs["TS. Trần Đăng Công"]
    def_cfg = _normalize_defense_config(settings.get("defense_config"))

    specs = [
        {
            "code": "DATN-K15-01",
            "name": "Hệ thống chấm công nhận diện khuôn mặt Edge AI",
            "desc": "Nhận diện khuôn mặt thời gian thực trên thiết bị biên cho doanh nghiệp vừa và nhỏ.",
            "status": 3,
            "gvhd": canh,
            "pb": phong,
            "stu_no": "K15SV001",
            "stu_name": "Nguyễn Minh Anh",
            "stu_email": "anh.nm.k15@dainam.local",
            "weekly_mode": "green_all",
            "eligibility": "eligible",
            "eligibility_note": "Hoàn thành 12/12 tuần xuất sắc, đủ điều kiện bảo vệ.",
            "council": 1,
            "scores": {"gvhd": 9.0, "pb": 8.8, "hd": 9.2},
            "comments": {
                "gvhd": "Hệ thống chạy ổn định trên thiết bị biên, báo cáo rõ ràng.",
                "pb": "Thực nghiệm đầy đủ, giải quyết tốt bài toán nhận diện.",
                "hd": "Trả lời phản biện tốt, sản phẩm đạt chất lượng xuất sắc.",
            },
            "published": True,
            "locked": True,
        },
        {
            "code": "DATN-K15-02",
            "name": "Ứng dụng trí tuệ nhân tạo tại biên điểm danh nhân sự qua camera",
            "desc": "Xây dựng ứng dụng Edge AI điểm danh nhân sự qua camera IP thời gian thực.",
            "status": 1,
            "gvhd": nam,
            "pb": canh,
            "stu_no": "K15SV002",
            "stu_name": "Trần Hoàng Nam",
            "stu_email": "nam.th.k15@dainam.local",
            "weekly_mode": "yellow_ext",
            "eligibility": "eligible",
            "eligibility_note": "Đủ điều kiện bảo vệ (đã bổ sung minh chứng sau gia hạn).",
            "council": 1,
            "scores": {"gvhd": 8.75, "pb": 9.0, "hd": 6.0},  # spread = 3.0 >= 2.0 -> QA Discrepancy Alert!
            "comments": {
                "gvhd": "Sinh viên chăm chỉ, giao diện trực quan.",
                "pb": "Đánh giá tốt phần xử lý ảnh trên camera.",
                "hd": "Hội đồng phát hiện phần trình bày chưa làm rõ sai số và hiệu năng xử lý nhiều luồng.",
            },
            "published": False,
            "locked": False,
        },
        {
            "code": "DATN-K15-03",
            "name": "Phát triển trợ lý ảo hỏi đáp học vụ bằng xử lý ngôn ngữ tự nhiên (NLP)",
            "desc": "Chatbot tư vấn quy chế đào tạo đại học áp dụng kỹ thuật NLP và tìm kiếm ngữ nghĩa.",
            "status": 1,
            "gvhd": cong,
            "pb": nam,
            "stu_no": "K15SV003",
            "stu_name": "Lê Thu Hà",
            "stu_email": "ha.lt.k15@dainam.local",
            "weekly_mode": "yellow_revise",
            "eligibility": "eligible",
            "eligibility_note": "Đã hoàn thiện sau góp ý Tuần 4, đủ ĐK bảo vệ.",
            "council": 2,
            "scores": {"gvhd": 8.0, "pb": 8.2},
            "comments": {
                "gvhd": "Chatbot trả lời đúng câu hỏi quy chế thường gặp.",
                "pb": "Đề xuất mở rộng thêm đánh giá độ trễ trên tập câu hỏi mới.",
            },
            "published": False,
            "locked": False,
        },
        {
            "code": "DATN-K15-04",
            "name": "Xây dựng hệ thống phát hiện xâm nhập mạng IoT sử dụng học sâu",
            "desc": "Áp dụng Deep Learning phân tích lưu lượng và phát hiện tấn công mạng Internet vạn vật.",
            "status": 1,
            "gvhd": phong,
            "pb": None,
            "stu_no": "K15SV004",
            "stu_name": "Phạm Quốc Bảo",
            "stu_email": "bao.pq.k15@dainam.local",
            "weekly_mode": "red_overdue",
            "eligibility": "pending",
            "eligibility_note": "",
            "council": None,
            "scores": {},
            "published": False,
            "locked": False,
        },
        {
            "code": "DATN-K15-05",
            "name": "Website quản lý chuỗi cung ứng nông sản sạch ứng dụng Blockchain",
            "desc": "Lưu vết nguồn gốc nông sản minh bạch bằng hợp đồng thông minh chuỗi khối.",
            "status": 1,
            "gvhd": canh,
            "pb": None,
            "stu_no": "K15SV005",
            "stu_name": "Hoàng Gia Huy",
            "stu_email": "huy.hg.k15@dainam.local",
            "weekly_mode": "green_all",
            "eligibility": "needs_revision",
            "eligibility_note": "Vui lòng bổ sung tệp Slide thuyết trình bản chốt trước khi xếp Hội đồng.",
            "council": None,
            "scores": {},
            "published": False,
            "locked": False,
        },
        {
            "code": "DATN-K15-06",
            "name": "Hệ thống nhận diện cảm xúc khuôn mặt bằng mạng học sâu CNN",
            "desc": "Phân loại biểu cảm khuôn mặt thời gian thực hỗ trợ đánh giá mức độ tập trung lớp học.",
            "status": 1,
            "gvhd": nam,
            "pb": cong,
            "stu_no": "K15SV006",
            "stu_name": "Đỗ Ngọc Linh",
            "stu_email": "linh.dn.k15@dainam.local",
            "weekly_mode": "green_all",
            "eligibility": "eligible",
            "eligibility_note": "Đủ điều kiện bảo vệ — sẵn sàng xếp vào Hội đồng.",
            "council": None,
            "scores": {},
            "published": False,
            "locked": False,
        },
    ]

    seeded = []
    for sp in specs:
        stu = _ensure_student(sp["stu_no"], sp["stu_name"], sp["stu_email"], TARGET_TERM_ID)
        proj = _upsert_project(sp["code"], sp["name"], sp["desc"], sp["gvhd"], stu, sp["status"], k15_term)
        seeded.append((sp, stu, proj))

        # Seed weekly reports in K15 weeks
        wmode = sp["weekly_mode"]
        for wk in weeks:
            wnum = int(wk["week"])
            if wmode == "red_overdue" and wnum > 4:
                continue
            row_mode = "green"
            if wmode == "yellow_ext" and wnum == 3:
                row_mode = "yellow_ext"
            elif wmode == "yellow_revise" and wnum == 4:
                row_mode = "yellow_revise"
            _upsert_weekly(proj, stu, sp["gvhd"], wnum, wk, mode=row_mode)

    # Create 2 Defense Councils for K15 • đợt 1
    c1_slots = [
        {
            "order": 1,
            "project_id": str(seeded[0][2].id),
            "project_code": seeded[0][2].code,
            "project_name": seeded[0][2].name,
            "students_text": seeded[0][1].name,
            "lecturer_text": seeded[0][0]["gvhd"].name,
            "start_time": "08:00",
            "end_time": "08:30",
        },
        {
            "order": 2,
            "project_id": str(seeded[1][2].id),
            "project_code": seeded[1][2].code,
            "project_name": seeded[1][2].name,
            "students_text": seeded[1][1].name,
            "lecturer_text": seeded[1][0]["gvhd"].name,
            "start_time": "08:30",
            "end_time": "09:00",
        },
    ]
    c1_po = _upsert_council(
        "HD-K15-01", "Hội đồng Bảo vệ K15 — Tiểu ban 1 (AI & Edge)", k15_term,
        "2026-08-20", "08:00", "P.301 - Giảng đường A", phong, cong, [phong, cong, canh], c1_slots
    )

    c2_slots = [
        {
            "order": 1,
            "project_id": str(seeded[2][2].id),
            "project_code": seeded[2][2].code,
            "project_name": seeded[2][2].name,
            "students_text": seeded[2][1].name,
            "lecturer_text": seeded[2][0]["gvhd"].name,
            "start_time": "14:00",
            "end_time": "14:30",
        },
    ]
    c2_po = _upsert_council(
        "HD-K15-02", "Hội đồng Bảo vệ K15 — Tiểu ban 2 (NLP & Hệ thống)", k15_term,
        "2026-08-21", "14:00", "P.302 - Giảng đường A", nam, phong, [nam, phong, cong], c2_slots
    )

    # Upsert Defense Records
    for sp, stu, proj in seeded:
        c_po = None
        s_info = None
        if sp["council"] == 1:
            c_po = c1_po
            match_s = next((x for x in c1_slots if x["project_id"] == str(proj.id)), None)
            if match_s:
                s_info = dict(match_s, defense_date="2026-08-20", room="P.301 - Giảng đường A")
        elif sp["council"] == 2:
            c_po = c2_po
            match_s = next((x for x in c2_slots if x["project_id"] == str(proj.id)), None)
            if match_s:
                s_info = dict(match_s, defense_date="2026-08-21", room="P.302 - Giảng đường A")
        _upsert_defense_record(proj, stu, sp["gvhd"], sp["pb"], c_po, s_info, sp, def_cfg)

    # Seed 1 Reminder for overdue student DATN-K15-04
    rem_code = "REM-K15-04"
    if not db.session.query(Post).filter(Post.deleted == False, Post.code == rem_code).first():
        sp4, stu4, p4 = seeded[3]
        now_ts = int(time.time())
        db.session.add(Post(
            id=str(uuid.uuid4()),
            code=rem_code,
            title=f"Nhắc tiến độ {p4.code} - {stu4.name}",
            content="Sinh viên đang trễ báo cáo các tuần 5–12. Vui lòng hoàn thành ngay.",
            category_name="DATN_REMINDER",
            author_name=phong.name,
            author_employee_id=phong.id,
            publish_at=now_ts - 86400,
            tags={
                "kind": "datn_reminder",
                "project_id": str(p4.id),
                "project_code": p4.code,
                "project_name": p4.name,
                "student_ids": [str(stu4.id)],
                "student_names": stu4.name,
                "lecturer_id": str(phong.id),
                "lecturer_name": phong.name,
                "term_id": TARGET_TERM_ID,
                "term_label": f"{k15_term['cohort']} • {k15_term['batch']}",
                "overdue_weeks": [5, 6, 7, 8, 9, 10, 11, 12],
                "needs_work_weeks": [],
                "message": "Vui lòng nộp bù các báo cáo tuần bị trễ và minh chứng mã nguồn.",
                "send_email": False,
                "created_at_ts": now_ts - 86400,
            },
            tenant_id="default",
        ))

    # Seed 2 Meetings (RSVP + minutes) in K15 • đợt 1
    mtg1_code = "MTG-K15-01"
    if not db.session.query(Post).filter(Post.deleted == False, Post.code == mtg1_code).first():
        sp1, stu1, p1 = seeded[0]
        now_ts = int(time.time())
        db.session.add(Post(
            id=str(uuid.uuid4()),
            code=mtg1_code,
            title="Họp rà soát giữa kỳ K15 (Edge AI)",
            content="Kiểm tra demo nhận diện khuôn mặt và tài liệu chương 2.",
            category_name="DATN_MEETING",
            author_name=canh.name,
            author_employee_id=canh.id,
            publish_at=now_ts - 86400 * 10,
            tags={
                "kind": "datn_meeting",
                "title": "Họp rà soát giữa kỳ K15 (Edge AI)",
                "meeting_date": "2026-07-10",
                "start_time": "14:00",
                "end_time": "15:00",
                "term_id": TARGET_TERM_ID,
                "term_label": f"{k15_term['cohort']} • {k15_term['batch']}",
                "scope_type": "project",
                "project_id": str(p1.id),
                "project_code": p1.code,
                "project_name": p1.name,
                "lecturer_id": str(canh.id),
                "lecturer_name": canh.name,
                "location": "Phòng Lab AIoT - Tầng 4",
                "status": "completed",
                "rsvp": {str(stu1.id): {"status": "attending", "reason": "", "updated_at": now_ts - 86400 * 11, "student_name": stu1.name}},
                "minutes_summary": "Đã hoàn thành 60% backend và mô hình nhận diện đạt 28 FPS trên thiết bị biên.",
                "minutes_action_items": "Tối ưu benchmark độ trễ và quay video demo 90 giây.",
            },
            tenant_id="default",
        ))

    # Seed 1 Ticket from K15 student
    tk_code = "TK-K1501"
    if not db.session.query(Post).filter(Post.deleted == False, Post.code == tk_code).first():
        sp3, stu3, p3 = seeded[2]
        now_ts = int(time.time())
        db.session.add(Post(
            id=str(uuid.uuid4()),
            code=tk_code,
            title="Xin hướng dẫn định dạng file nộp Hồ sơ bảo vệ K15",
            content="Thầy cho em hỏi bản PDF khóa luận cuối kỳ cần gộp phụ lục mã nguồn vào cùng 1 tệp hay tách riêng ạ?",
            category_name="DATN_TICKET",
            author_name=stu3.name,
            author_employee_id=stu3.id,
            publish_at=now_ts - 3600 * 12,
            tags={
                "kind": "datn_ticket",
                "priority": "normal",
                "status": "answered",
                "sender_id": str(stu3.id),
                "sender_name": stu3.name,
                "sender_role": "student",
                "lecturer_id": str(cong.id),
                "lecturer_name": cong.name,
                "project_id": str(p3.id),
                "project_code": p3.code,
                "project_name": p3.name,
                "replies": [{
                    "author_id": str(cong.id),
                    "author_name": cong.name,
                    "author_role": "lecturer",
                    "content": "Em xuất toàn bộ quyển 05 chương kèm phụ lục vào 1 file PDF (<25MB) và tải lên Tab Hồ sơ Bảo vệ nhé.",
                    "created_at": now_ts - 3600 * 6,
                }],
            },
            tenant_id="default",
        ))

    db.session.commit()
    print(f"SEED_K15_OK: term={TARGET_TERM_ID} (K15 • đợt 1), projects={len(seeded)}, councils=2, defense_records={len(seeded)}")


if __name__ == "__main__":
    seed()

