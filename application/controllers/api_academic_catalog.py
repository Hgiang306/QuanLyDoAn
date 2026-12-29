# -*- coding: utf-8 -*-
"""
Academic Catalog Controller: Khoa (Faculty) -> Bộ môn (Department) -> Ngành (Major)
and ĐATN Eligibility Rules (GPA / Accumulated Credits / Academic Status).
"""

import json as py_json
import os
import time
import uuid
from math import floor
from application.common.file_storage import locked_file, atomic_json_write, serialize_file_updates

from gatco.response import json
from application.server import app
from application.database import db
from application.extensions import auth
from application.models import Employee

CATALOG_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "academic_catalog.json")

DEFAULT_ELIGIBILITY = {
    "min_gpa": 2.0,
    "min_credits": 100,
    "enforce_eligibility": False,
}


def _default_catalog_seed():
    now_ts = floor(time.time())
    fac_cntt = "fac_cntt"
    dep_cnpm = "dep_cnpm"
    dep_httt = "dep_httt_ai"
    dep_mmt = "dep_mmt_attt"

    return {
        "faculties": [
            {
                "id": fac_cntt,
                "code": "CNTT",
                "name": "Khoa Công nghệ Thông tin",
                "dean": "",
                "description": "Đào tạo khối ngành Công nghệ thông tin, Khoa học máy tính và An toàn thông tin.",
                "created_at": now_ts,
            }
        ],
        "departments": [
            {
                "id": dep_cnpm,
                "faculty_id": fac_cntt,
                "code": "CNPM",
                "name": "Bộ môn Công nghệ phần mềm",
                "head": "",
                "description": "Phụ trách định hướng phát triển ứng dụng, kiến trúc và kiểm thử phần mềm.",
                "created_at": now_ts,
            },
            {
                "id": dep_httt,
                "faculty_id": fac_cntt,
                "code": "HTTT-AI",
                "name": "Bộ môn Hệ thống thông tin & AI",
                "head": "",
                "description": "Phụ trách dữ liệu lớn, trí tuệ nhân tạo và hệ thống thông tin doanh nghiệp.",
                "created_at": now_ts,
            },
            {
                "id": dep_mmt,
                "faculty_id": fac_cntt,
                "code": "MMT-ATTT",
                "name": "Bộ môn Mạng máy tính & ATTT",
                "head": "",
                "description": "Phụ trách hạ tầng mạng, điện toán đám mây và an toàn thông tin.",
                "created_at": now_ts,
            },
        ],
        "majors": [
            {
                "id": "maj_cntt",
                "faculty_id": fac_cntt,
                "department_id": dep_cnpm,
                "code": "7480201",
                "name": "Công nghệ thông tin",
                "degree": "Đại học",
                "description": "",
                "created_at": now_ts,
            },
            {
                "id": "maj_ktpm",
                "faculty_id": fac_cntt,
                "department_id": dep_cnpm,
                "code": "7480103",
                "name": "Kỹ thuật phần mềm",
                "degree": "Đại học",
                "description": "",
                "created_at": now_ts,
            },
            {
                "id": "maj_khmt",
                "faculty_id": fac_cntt,
                "department_id": dep_httt,
                "code": "7480101",
                "name": "Khoa học máy tính",
                "degree": "Đại học",
                "description": "",
                "created_at": now_ts,
            },
            {
                "id": "maj_httt",
                "faculty_id": fac_cntt,
                "department_id": dep_httt,
                "code": "7480104",
                "name": "Hệ thống thông tin",
                "degree": "Đại học",
                "description": "",
                "created_at": now_ts,
            },
            {
                "id": "maj_attt",
                "faculty_id": fac_cntt,
                "department_id": dep_mmt,
                "code": "7480202",
                "name": "An toàn thông tin",
                "degree": "Đại học",
                "description": "",
                "created_at": now_ts,
            },
        ],
        "eligibility": dict(DEFAULT_ELIGIBILITY),
    }


def _normalize_catalog(data):
    if not isinstance(data, dict):
        data = _default_catalog_seed()
    facs = data.get("faculties") if isinstance(data.get("faculties"), list) else []
    deps = data.get("departments") if isinstance(data.get("departments"), list) else []
    majs = data.get("majors") if isinstance(data.get("majors"), list) else []
    elig = data.get("eligibility") if isinstance(data.get("eligibility"), dict) else {}
    norm_elig = {
        "min_gpa": float(elig.get("min_gpa", DEFAULT_ELIGIBILITY["min_gpa"])),
        "min_credits": int(elig.get("min_credits", DEFAULT_ELIGIBILITY["min_credits"])),
        "enforce_eligibility": bool(elig.get("enforce_eligibility", DEFAULT_ELIGIBILITY["enforce_eligibility"])),
    }
    return {
        "faculties": facs,
        "departments": deps,
        "majors": majs,
        "eligibility": norm_elig,
    }


def load_academic_catalog():
    with locked_file(CATALOG_FILE):
        if not os.path.exists(CATALOG_FILE):
            seeded = _default_catalog_seed()
            _write_catalog_unlocked(seeded)
            return seeded
        try:
            with open(CATALOG_FILE, "r", encoding="utf-8") as f:
                raw = py_json.load(f)
            return _normalize_catalog(raw)
        except (ValueError, OSError) as exc:
            raise RuntimeError("Không đọc được danh mục; dữ liệu hiện có được giữ nguyên.") from exc


def _write_catalog_unlocked(data):
    atomic_json_write(CATALOG_FILE, data)


def save_academic_catalog(data):
    norm = _normalize_catalog(data)
    with locked_file(CATALOG_FILE):
        _write_catalog_unlocked(norm)
    return norm


def _read_json_body(request):
    try:
        body = request.json
        if isinstance(body, dict):
            return body
    except Exception:
        pass
    try:
        if hasattr(request, "body") and request.body:
            parsed = py_json.loads(request.body.decode("utf-8"))
            if isinstance(parsed, dict):
                return parsed
    except Exception:
        pass
    return {}


def _get_session_user(request):
    user = None
    try:
        user = auth.current_user(request)
    except Exception:
        pass
    if not user:
        try:
            user = request["session"].get("current_user") or request["session"].get("_auth")
        except Exception:
            pass
    return user if isinstance(user, dict) else {}


def _require_admin(request):
    sess = _get_session_user(request)
    if not sess or sess.get("role") != "admin":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Chỉ Quản trị viên mới có quyền chỉnh sửa Cơ cấu Khoa - Bộ môn - Ngành."
        }, status=403)
    return None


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


def _enrich_catalog_with_counts(catalog):
    """Attach department_count, major_count, lecturer_count, student_count onto catalog items."""
    facs = [dict(x) for x in catalog.get("faculties", [])]
    deps = [dict(x) for x in catalog.get("departments", [])]
    majs = [dict(x) for x in catalog.get("majors", [])]

    fac_by_id = {f["id"]: f for f in facs}
    dep_by_id = {d["id"]: d for d in deps}

    dep_count_by_fac = {}
    for d in deps:
        fid = d.get("faculty_id") or ""
        dep_count_by_fac[fid] = dep_count_by_fac.get(fid, 0) + 1
        d["faculty_name"] = fac_by_id.get(fid, {}).get("name", "")

    maj_count_by_dep = {}
    maj_count_by_fac = {}
    for m in majs:
        did = m.get("department_id") or ""
        fid = m.get("faculty_id") or dep_by_id.get(did, {}).get("faculty_id") or ""
        m["faculty_id"] = fid
        m["department_name"] = dep_by_id.get(did, {}).get("name", "")
        m["faculty_name"] = fac_by_id.get(fid, {}).get("name", "")
        maj_count_by_dep[did] = maj_count_by_dep.get(did, 0) + 1
        maj_count_by_fac[fid] = maj_count_by_fac.get(fid, 0) + 1

    lec_by_fac, lec_by_dep = {}, {}
    stu_by_fac, stu_by_dep, stu_by_maj = {}, {}, {}

    try:
        emps = db.session.query(Employee).filter(Employee.deleted == False).all()
        for e in emps:
            tags = e.tags if isinstance(e.tags, dict) else {}
            prof = tags.get("profile") if isinstance(tags.get("profile"), dict) else {}
            fid = str(prof.get("faculty_id") or "")
            did = str(prof.get("department_id") or "")
            mid = str(prof.get("major_id") or "")
            if not fid and did and did in dep_by_id:
                fid = dep_by_id[did].get("faculty_id") or ""
            if _is_lecturer_emp(e):
                if fid:
                    lec_by_fac[fid] = lec_by_fac.get(fid, 0) + 1
                if did:
                    lec_by_dep[did] = lec_by_dep.get(did, 0) + 1
            elif _is_student_emp(e):
                if fid:
                    stu_by_fac[fid] = stu_by_fac.get(fid, 0) + 1
                if did:
                    stu_by_dep[did] = stu_by_dep.get(did, 0) + 1
                if mid:
                    stu_by_maj[mid] = stu_by_maj.get(mid, 0) + 1
    except Exception:
        pass

    for f in facs:
        fid = f["id"]
        f["department_count"] = dep_count_by_fac.get(fid, 0)
        f["major_count"] = maj_count_by_fac.get(fid, 0)
        f["lecturer_count"] = lec_by_fac.get(fid, 0)
        f["student_count"] = stu_by_fac.get(fid, 0)

    for d in deps:
        did = d["id"]
        d["major_count"] = maj_count_by_dep.get(did, 0)
        d["lecturer_count"] = lec_by_dep.get(did, 0)
        d["student_count"] = stu_by_dep.get(did, 0)

    for m in majs:
        mid = m["id"]
        m["student_count"] = stu_by_maj.get(mid, 0)

    return {
        "faculties": facs,
        "departments": deps,
        "majors": majs,
        "eligibility": catalog.get("eligibility") or dict(DEFAULT_ELIGIBILITY),
        "summary": {
            "total_faculties": len(facs),
            "total_departments": len(deps),
            "total_majors": len(majs),
        },
    }


@app.route("/api/v1/catalog/overview", methods=["GET"])
async def catalog_overview(request):
    cat = load_academic_catalog()
    enriched = _enrich_catalog_with_counts(cat)
    return json({"error_code": 0, **enriched})


# ==================== FACULTIES (KHOA) ====================

@app.route("/api/v1/catalog/faculties", methods=["POST"])
@serialize_file_updates(CATALOG_FILE)
async def create_faculty(request):
    err = _require_admin(request)
    if err:
        return err
    body = _read_json_body(request)
    code = str(body.get("code") or "").strip().upper()
    name = str(body.get("name") or "").strip()
    if not code or not name:
        return json({"error_code": "PARAM_ERROR", "error_message": "Vui lòng nhập đầy đủ Mã khoa và Tên khoa."}, status=400)

    cat = load_academic_catalog()
    if any(str(f.get("code") or "").strip().upper() == code for f in cat["faculties"]):
        return json({"error_code": "DUPLICATE_CODE", "error_message": f"Mã khoa \"{code}\" đã tồn tại."}, status=400)

    item = {
        "id": "fac_" + uuid.uuid4().hex[:10],
        "code": code,
        "name": name,
        "dean": str(body.get("dean") or "").strip(),
        "description": str(body.get("description") or "").strip(),
        "created_at": floor(time.time()),
    }
    cat["faculties"].append(item)
    save_academic_catalog(cat)
    return json({"error_code": 0, "object": item, "message": f"Đã thêm {name} thành công!"})


@app.route("/api/v1/catalog/faculties/<fid>", methods=["PUT"])
@serialize_file_updates(CATALOG_FILE)
async def update_faculty(request, fid):
    err = _require_admin(request)
    if err:
        return err
    body = _read_json_body(request)
    cat = load_academic_catalog()
    target = next((f for f in cat["faculties"] if f["id"] == fid), None)
    if not target:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy Khoa."}, status=404)

    code = str(body.get("code", target.get("code")) or "").strip().upper()
    name = str(body.get("name", target.get("name")) or "").strip()
    if not code or not name:
        return json({"error_code": "PARAM_ERROR", "error_message": "Mã khoa và Tên khoa không được để trống."}, status=400)
    if any(f["id"] != fid and str(f.get("code") or "").strip().upper() == code for f in cat["faculties"]):
        return json({"error_code": "DUPLICATE_CODE", "error_message": f"Mã khoa \"{code}\" đã tồn tại."}, status=400)

    target["code"] = code
    target["name"] = name
    target["dean"] = str(body.get("dean", target.get("dean", "")) or "").strip()
    target["description"] = str(body.get("description", target.get("description", "")) or "").strip()
    save_academic_catalog(cat)
    return json({"error_code": 0, "object": target, "message": f"Đã cập nhật {name}!"})


@app.route("/api/v1/catalog/faculties/<fid>", methods=["DELETE"])
@serialize_file_updates(CATALOG_FILE)
async def delete_faculty(request, fid):
    err = _require_admin(request)
    if err:
        return err
    cat = load_academic_catalog()
    target = next((f for f in cat["faculties"] if f["id"] == fid), None)
    if not target:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy Khoa."}, status=404)
    has_deps = any(d.get("faculty_id") == fid for d in cat["departments"])
    if has_deps:
        return json({
            "error_code": "HAS_CHILDREN",
            "error_message": "Không thể xóa Khoa đang còn Bộ môn trực thuộc. Vui lòng xóa hoặc chuyển Bộ môn trước."
        }, status=400)
    cat["faculties"] = [f for f in cat["faculties"] if f["id"] != fid]
    save_academic_catalog(cat)
    return json({"error_code": 0, "message": f"Đã xóa {target.get('name', 'Khoa')}!"})


# ==================== DEPARTMENTS (BỘ MÔN) ====================

@app.route("/api/v1/catalog/departments", methods=["POST"])
@serialize_file_updates(CATALOG_FILE)
async def create_department(request):
    err = _require_admin(request)
    if err:
        return err
    body = _read_json_body(request)
    faculty_id = str(body.get("faculty_id") or "").strip()
    code = str(body.get("code") or "").strip().upper()
    name = str(body.get("name") or "").strip()
    if not faculty_id or not code or not name:
        return json({"error_code": "PARAM_ERROR", "error_message": "Vui lòng chọn Khoa và nhập Mã bộ môn, Tên bộ môn."}, status=400)

    cat = load_academic_catalog()
    if not any(f["id"] == faculty_id for f in cat["faculties"]):
        return json({"error_code": "NOT_FOUND", "error_message": "Khoa trực thuộc không tồn tại."}, status=404)
    if any(str(d.get("code") or "").strip().upper() == code for d in cat["departments"]):
        return json({"error_code": "DUPLICATE_CODE", "error_message": f"Mã bộ môn \"{code}\" đã tồn tại."}, status=400)

    item = {
        "id": "dep_" + uuid.uuid4().hex[:10],
        "faculty_id": faculty_id,
        "code": code,
        "name": name,
        "head": str(body.get("head") or "").strip(),
        "description": str(body.get("description") or "").strip(),
        "created_at": floor(time.time()),
    }
    cat["departments"].append(item)
    save_academic_catalog(cat)
    return json({"error_code": 0, "object": item, "message": f"Đã thêm {name} thành công!"})


@app.route("/api/v1/catalog/departments/<did>", methods=["PUT"])
@serialize_file_updates(CATALOG_FILE)
async def update_department(request, did):
    err = _require_admin(request)
    if err:
        return err
    body = _read_json_body(request)
    cat = load_academic_catalog()
    target = next((d for d in cat["departments"] if d["id"] == did), None)
    if not target:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy Bộ môn."}, status=404)

    faculty_id = str(body.get("faculty_id", target.get("faculty_id")) or "").strip()
    code = str(body.get("code", target.get("code")) or "").strip().upper()
    name = str(body.get("name", target.get("name")) or "").strip()
    if not faculty_id or not code or not name:
        return json({"error_code": "PARAM_ERROR", "error_message": "Khoa trực thuộc, Mã bộ môn và Tên bộ môn không được để trống."}, status=400)
    if not any(f["id"] == faculty_id for f in cat["faculties"]):
        return json({"error_code": "NOT_FOUND", "error_message": "Khoa trực thuộc không tồn tại."}, status=404)
    if any(d["id"] != did and str(d.get("code") or "").strip().upper() == code for d in cat["departments"]):
        return json({"error_code": "DUPLICATE_CODE", "error_message": f"Mã bộ môn \"{code}\" đã tồn tại."}, status=400)

    target["faculty_id"] = faculty_id
    target["code"] = code
    target["name"] = name
    target["head"] = str(body.get("head", target.get("head", "")) or "").strip()
    target["description"] = str(body.get("description", target.get("description", "")) or "").strip()
    # Keep majors in sync with department's faculty_id
    for m in cat["majors"]:
        if m.get("department_id") == did:
            m["faculty_id"] = faculty_id
    save_academic_catalog(cat)
    return json({"error_code": 0, "object": target, "message": f"Đã cập nhật {name}!"})


@app.route("/api/v1/catalog/departments/<did>", methods=["DELETE"])
@serialize_file_updates(CATALOG_FILE)
async def delete_department(request, did):
    err = _require_admin(request)
    if err:
        return err
    cat = load_academic_catalog()
    target = next((d for d in cat["departments"] if d["id"] == did), None)
    if not target:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy Bộ môn."}, status=404)
    has_majors = any(m.get("department_id") == did for m in cat["majors"])
    if has_majors:
        return json({
            "error_code": "HAS_CHILDREN",
            "error_message": "Không thể xóa Bộ môn đang còn Ngành đào tạo trực thuộc. Vui lòng xóa hoặc chuyển Ngành trước."
        }, status=400)
    cat["departments"] = [d for d in cat["departments"] if d["id"] != did]
    save_academic_catalog(cat)
    return json({"error_code": 0, "message": f"Đã xóa {target.get('name', 'Bộ môn')}!"})


# ==================== MAJORS (NGÀNH ĐÀO TẠO) ====================

@app.route("/api/v1/catalog/majors", methods=["POST"])
@serialize_file_updates(CATALOG_FILE)
async def create_major(request):
    err = _require_admin(request)
    if err:
        return err
    body = _read_json_body(request)
    department_id = str(body.get("department_id") or "").strip()
    code = str(body.get("code") or "").strip().upper()
    name = str(body.get("name") or "").strip()
    degree = str(body.get("degree") or "Đại học").strip()
    if not department_id or not code or not name:
        return json({"error_code": "PARAM_ERROR", "error_message": "Vui lòng chọn Bộ môn và nhập Mã ngành, Tên ngành."}, status=400)

    cat = load_academic_catalog()
    dep = next((d for d in cat["departments"] if d["id"] == department_id), None)
    if not dep:
        return json({"error_code": "NOT_FOUND", "error_message": "Bộ môn trực thuộc không tồn tại."}, status=404)
    if any(str(m.get("code") or "").strip().upper() == code for m in cat["majors"]):
        return json({"error_code": "DUPLICATE_CODE", "error_message": f"Mã ngành \"{code}\" đã tồn tại."}, status=400)

    item = {
        "id": "maj_" + uuid.uuid4().hex[:10],
        "faculty_id": dep.get("faculty_id") or "",
        "department_id": department_id,
        "code": code,
        "name": name,
        "degree": degree or "Đại học",
        "description": str(body.get("description") or "").strip(),
        "created_at": floor(time.time()),
    }
    cat["majors"].append(item)
    save_academic_catalog(cat)
    return json({"error_code": 0, "object": item, "message": f"Đã thêm ngành {name} thành công!"})


@app.route("/api/v1/catalog/majors/<mid>", methods=["PUT"])
@serialize_file_updates(CATALOG_FILE)
async def update_major(request, mid):
    err = _require_admin(request)
    if err:
        return err
    body = _read_json_body(request)
    cat = load_academic_catalog()
    target = next((m for m in cat["majors"] if m["id"] == mid), None)
    if not target:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy Ngành đào tạo."}, status=404)

    department_id = str(body.get("department_id", target.get("department_id")) or "").strip()
    code = str(body.get("code", target.get("code")) or "").strip().upper()
    name = str(body.get("name", target.get("name")) or "").strip()
    degree = str(body.get("degree", target.get("degree", "Đại học")) or "Đại học").strip()
    if not department_id or not code or not name:
        return json({"error_code": "PARAM_ERROR", "error_message": "Bộ môn, Mã ngành và Tên ngành không được để trống."}, status=400)
    dep = next((d for d in cat["departments"] if d["id"] == department_id), None)
    if not dep:
        return json({"error_code": "NOT_FOUND", "error_message": "Bộ môn trực thuộc không tồn tại."}, status=404)
    if any(m["id"] != mid and str(m.get("code") or "").strip().upper() == code for m in cat["majors"]):
        return json({"error_code": "DUPLICATE_CODE", "error_message": f"Mã ngành \"{code}\" đã tồn tại."}, status=400)

    target["faculty_id"] = dep.get("faculty_id") or ""
    target["department_id"] = department_id
    target["code"] = code
    target["name"] = name
    target["degree"] = degree or "Đại học"
    target["description"] = str(body.get("description", target.get("description", "")) or "").strip()
    save_academic_catalog(cat)
    return json({"error_code": 0, "object": target, "message": f"Đã cập nhật ngành {name}!"})


@app.route("/api/v1/catalog/majors/<mid>", methods=["DELETE"])
@serialize_file_updates(CATALOG_FILE)
async def delete_major(request, mid):
    err = _require_admin(request)
    if err:
        return err
    cat = load_academic_catalog()
    target = next((m for m in cat["majors"] if m["id"] == mid), None)
    if not target:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy Ngành đào tạo."}, status=404)
    cat["majors"] = [m for m in cat["majors"] if m["id"] != mid]
    save_academic_catalog(cat)
    return json({"error_code": 0, "message": f"Đã xóa ngành {target.get('name', '')}!"})


# ==================== ELIGIBILITY RULES (ĐIỀU KIỆN LÀM ĐATN) ====================

@app.route("/api/v1/catalog/eligibility", methods=["PUT"])
@serialize_file_updates(CATALOG_FILE)
async def update_eligibility_rules(request):
    err = _require_admin(request)
    if err:
        return err
    body = _read_json_body(request)
    try:
        min_gpa = round(float(body.get("min_gpa", 2.0)), 2)
        min_credits = int(body.get("min_credits", 100))
    except (TypeError, ValueError):
        return json({"error_code": "PARAM_ERROR", "error_message": "GPA và Số tín chỉ phải là số hợp lệ."}, status=400)

    if min_gpa < 0 or min_gpa > 4.0:
        return json({"error_code": "PARAM_ERROR", "error_message": "GPA tối thiểu phải nằm trong khoảng 0.0 – 4.0."}, status=400)
    if min_credits < 0 or min_credits > 300:
        return json({"error_code": "PARAM_ERROR", "error_message": "Số tín chỉ tối thiểu phải nằm trong khoảng 0 – 300."}, status=400)

    enforce = bool(body.get("enforce_eligibility", False))
    cat = load_academic_catalog()
    cat["eligibility"] = {
        "min_gpa": min_gpa,
        "min_credits": min_credits,
        "enforce_eligibility": enforce,
    }
    saved = save_academic_catalog(cat)
    return json({
        "error_code": 0,
        "eligibility": saved["eligibility"],
        "message": "Đã lưu quy định điều kiện xét làm ĐATN!"
    })

