import os
import re
import io
import csv
import base64
import zipfile
import unicodedata
from decimal import Decimal, InvalidOperation
import xml.etree.ElementTree as ET
from gatco.response import raw as raw_response
from application.models.model_category import *
from application.models.model_manage import *
from application.models.models import *
# from gatco_apimanager.views.sqlalchemy.helpers import to_dict
from gatco_restapi.helpers import to_dict
from application.extensions import apimanager, auth
from application.controllers.helpers.access_control import require_login, session_user, accessible_project_ids
# from application.controllers.helpers.helper_common import (current_user, default_uuid, current_uid, postprocess_gen_stt)
from application.controllers.helpers.helper_common import (deny_request,data_validation,
        gen_name_for_search,add_tenant_id,postprocess_gen_stt,
        cookie_current_uid,filter_tenant_id,cookie_tenant_id)
# from application.controllers.api_manager import gen_nottification
# import gitlab
from slugify import slugify
# from application.controllers.log import post_to_log
from gatco.response import json, text, html
from application.server import app
import time
from math import floor
from application.database import redisdb, db
import json as json_lib
from gatco.response import json, text, html
from datetime import datetime, timezone, timedelta
from sqlalchemy.orm.attributes import flag_modified
from application.controllers.mail_helper import (
    EMAIL_REGEX, generate_random_password, generate_salt, hash_password,
    send_account_activation_email
)
from application.controllers.api_activity_log import (preprocess_activity_log, record_activity_log)


def auth_func(request=None, **kw):
    return require_login(request)


def auth_func_admin(request=None, **kw):
    pass

### generate nottification (NotifyUser-notify_user) 
async def gen_nottification(request=None, result=None, data=None, Model=None, instance_id=None, **kw):
    print("gen_nottification==================================================================")


### generate employee change history (NotifyUser-notify_user) 
async def gen_employee_change_history(request=None, result=None, data=None, Model=None, instance_id=None, **kw):
    print("gen_employee_change_history====================================================")
    login_user_id = cookie_current_uid(request)

    # input_data = {}   
    list_keys = ["employee_id","employee_name","employee_no","report_to_employee_id",
            "report_to_employee_no","report_to_employee_name","department_id","department_no",
            "department_name","location_id","location_name","position","change_at","tenant_id"]
    if request.method == 'PUT' or request.method == 'POST':
        employee_change_history = EmployeeChangeHistory()
        employee_change_history.employee_id = result["id"]
        employee_change_history.employee_name = result["name"]
        employee_change_history.employee_no = result["employee_no"]
        employee_change_history.report_to_employee_id = result["report_to_employee_id"]
        if result["report_to_employee"] is not None:
            employee_change_history.report_to_employee_no = result["report_to_employee"]["employee_no"]
            employee_change_history.report_to_employee_name = result["report_to_employee"]["name"]
        employee_change_history.department_id = result["department_id"]            
        if result["department"] is not None:        
            employee_change_history.department_no = result["department"]["department_no"]           
            employee_change_history.department_name = result["department"]["name"]             
        employee_change_history.location_id = result["location_id"]  
        if result["location"] is not None:              
            employee_change_history.location_name = result["location"]["name"]              
        employee_change_history.position = result["position"]            
        employee_change_history.change_at = floor(time.time())            
        employee_change_history.tenant_id = result["tenant_id"]           
   
        db.session.add(employee_change_history)
        db.session.flush()
        db.session.commit()

def filter_employee_access(request=None, search_params=None, Model=None, instance_id=None, **kw):
    user = session_user(request)
    if user.get('role') == 'admin':
        return None
    uid = str(user.get('employee_id') or user.get('id') or '')
    if user.get('role') == 'lecturer':
        project_ids = accessible_project_ids(user)
        ids = {str(eid) for (eid,) in db.session.query(ProjectEmployee.employee_id).filter(ProjectEmployee.project_id.in_(project_ids)).all()}
        ids.add(uid)
        filters = {'id': {'$in': list(ids)}}
        allowed = instance_id is None or str(instance_id) in ids
    else:
        filters = {'$or': [{'id': {'$eq': uid}}, {'nick_name': {'$eq': 'lecturer'}}, {'description': {'$likeI': '%giảng viên%'}}]}
        emp = db.session.query(Employee).filter(Employee.id == instance_id).first() if instance_id else None
        allowed = instance_id is None or str(instance_id) == uid or (emp and ((emp.nick_name or '').lower() == 'lecturer' or 'giảng viên' in (emp.description or '').lower()))
    if not allowed:
        return json({'error_code': 'FORBIDDEN', 'error_message': 'Bạn không có quyền xem hồ sơ này.'}, status=403)
    if search_params is not None:
        search_params.setdefault('filters', {}).setdefault('$and', []).append(filters)


def filter_projects_employees(request=None, search_params=None, Model=None, **kw):
    project_id = request.args.get('project_id',None)
    if project_id is None:
        return None
    if not "filters" in search_params:
        search_params["filters"] = {}
    if not "$and" in search_params["filters"]:
        search_params["filters"]["$and"] = []

    employee_ids = (id for id, in db.session.query(
        ProjectEmployee.employee_id).filter(ProjectEmployee.project_id == project_id).all())

    search_params["filters"]["$and"].append({"id": {"$in": employee_ids}})
    

def preprocess_create_employee(request=None, data=None, Model=None, **kw):
    """Validate email, generate random 8-char password (like enocloud), hash & mark expired for first-login change."""
    if not isinstance(data, dict):
        return None

    email = (data.get("email") or "").strip().lower()
    if not email or not EMAIL_REGEX.match(email):
        return json({
            "error_code": "PARAM_ERROR",
            "error_message": "Email hợp lệ là bắt buộc để gửi thông tin kích hoạt tài khoản và mật khẩu ngẫu nhiên."
        }, status=400)

    data["email"] = email

    existing = db.session.query(Employee).filter(Employee.email == email).first()
    if existing is not None:
        return json({
            "error_code": "EMAIL_EXISTS",
            "error_message": "Email đã tồn tại trong hệ thống, vui lòng chọn email khác."
        }, status=400)

    raw_password = data.pop("password", None)
    is_auto_password = not (raw_password is not None and str(raw_password).strip() != "")
    if is_auto_password:
        plain_password = generate_random_password(8)
        passwd_expired_date = floor(time.time())
        must_change = True
    else:
        plain_password = str(raw_password).strip()
        passwd_expired_date = floor(time.time()) + 180 * 86400
        must_change = False

    salt = generate_salt()
    pw_hash = hash_password(plain_password, salt)

    tags = data.get("tags")
    if not isinstance(tags, dict):
        tags = {}
    if "avatar_url" in data and not _is_safe_image_value(data.get("avatar_url")):
        return json({"error_code": "PARAM_ERROR", "error_message": "Định dạng ảnh đại diện không hợp lệ."}, status=400)
    prof = tags.get("profile")
    if isinstance(prof, dict) and "student_card_photo" in prof:
        if not _is_safe_image_value(prof.get("student_card_photo")):
            return json({"error_code": "PARAM_ERROR", "error_message": "Định dạng ảnh thẻ không hợp lệ."}, status=400)
    tags["auth"] = {
        "password_hash": pw_hash,
        "salt": salt,
        "passwd_expired_date": passwd_expired_date,
        "must_change_password": must_change,
        "created_at": floor(time.time())
    }
    data["tags"] = tags

    if request is not None:
        request["_new_emp_mail_ctx"] = {
            "plain_password": plain_password,
            "is_auto_password": is_auto_password,
            "email": email
        }


def _strip_auth_from_obj(obj):
    if isinstance(obj, dict) and isinstance(obj.get("tags"), dict) and "auth" in obj["tags"]:
        safe_tags = dict(obj["tags"])
        auth_info = safe_tags.get("auth")
        if isinstance(auth_info, dict):
            safe_tags["auth"] = {
                "must_change_password": bool(auth_info.get("must_change_password")),
                "passwd_expired_date": auth_info.get("passwd_expired_date")
            }
        obj["tags"] = safe_tags


def _strip_private_hr_for_student(request, obj):
    """Strip sensitive HR/CCCD fields from other employees when caller is a student."""
    if not isinstance(obj, dict) or request is None:
        return
    sess = _get_session_user(request)
    if sess.get("role") != "student":
        return
    self_ids = {str(sess.get("id") or ""), str(sess.get("employee_id") or "")} - {""}
    if str(obj.get("id") or "") in self_ids:
        return
    for private_key in ("id_identifier", "address", "gender", "dob", "marital_status_id"):
        if private_key in obj:
            obj[private_key] = None
    if isinstance(obj.get("tags"), dict):
        safe_tags = dict(obj["tags"])
        safe_tags.pop("profile", None)
        obj["tags"] = safe_tags


def postprocess_strip_auth_single(request=None, result=None, **kw):
    _strip_auth_from_obj(result)
    _strip_private_hr_for_student(request, result)


def postprocess_strip_auth_many(request=None, result=None, **kw):
    if isinstance(result, dict) and isinstance(result.get("objects"), list):
        for obj in result["objects"]:
            _strip_auth_from_obj(obj)
            _strip_private_hr_for_student(request, obj)


async def postprocess_send_activation_email(request=None, result=None, **kw):
    """Send random password activation email after new employee is committed (mirrors enocloud)."""
    ctx = request.get("_new_emp_mail_ctx") if (request is not None and hasattr(request, "get")) else None
    if ctx is None and request is not None:
        try:
            ctx = request["_new_emp_mail_ctx"]
        except Exception:
            ctx = None

    if ctx and isinstance(result, dict) and ctx.get("is_auto_password"):
        email = result.get("email") or ctx.get("email")
        name = result.get("name") or "Thành viên"
        emp_no = result.get("employee_no") or ""
        nick = (result.get("nick_name") or "").lower()
        if "admin" in nick:
            role_label = "Quản trị hệ thống"
        elif "lecturer" in nick or "gv" in nick:
            role_label = "Giảng viên hướng dẫn"
        else:
            role_label = "Sinh viên thực hiện"

        host = getattr(request, "host", None) or "localhost:9035"
        scheme = getattr(request, "scheme", None) or "http"
        login_url = f"{scheme}://{host}/v3/login.html"

        ok, err = send_account_activation_email(
            name=name,
            email=email,
            role_label=role_label,
            employee_no=emp_no,
            plain_password=ctx["plain_password"],
            login_url=login_url,
            is_reset=False
        )
        result["email_sent"] = ok
        if not ok:
            result["email_error"] = err

    _strip_auth_from_obj(result)


SAFE_IMAGE_RE = re.compile(
    r'^(data:image/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+|/(?!/)|https?://)',
    re.IGNORECASE
)


def _get_session_user(request):
    if request is None:
        return {}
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


def _is_safe_image_value(val):
    if val is None or val == "":
        return True
    if not isinstance(val, str):
        return False
    return bool(SAFE_IMAGE_RE.match(val.strip()))


def require_admin_employee_op(request=None, **kw):
    """Backend authorization guard: only Admin may create or delete accounts."""
    sess_user = _get_session_user(request)
    if not sess_user or sess_user.get("role") != "admin":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Chỉ Quản trị viên mới có quyền thêm hoặc xóa tài khoản thành viên."
        }, status=403)
    return None


def preprocess_update_employee(request=None, data=None, instance_id=None, Model=None, **kw):
    """Enforce profile edit authorization, validate image URLs, and preserve tags.auth & tags.registration."""
    if not isinstance(data, dict) or not instance_id:
        return None

    sess_user = _get_session_user(request)
    sess_role = sess_user.get("role")
    sess_uid = sess_user.get("employee_id") or sess_user.get("id")
    if sess_user and sess_role and sess_role != "admin":
        if not sess_uid or str(sess_uid) != str(instance_id):
            return json({
                "error_code": "FORBIDDEN",
                "error_message": "Bạn chỉ có quyền chỉnh sửa hồ sơ của chính mình."
            }, status=403)
        # Prevent privilege escalation or email hijacking on self-edit
        for restricted_key in ("nick_name", "email", "deleted", "tenant_id"):
            data.pop(restricted_key, None)

    if "email" in data:
        raw_email = data.get("email")
        new_email = str(raw_email or "").strip().lower()
        if not new_email:
            emp_existing = db.session.query(Employee).filter(Employee.id == instance_id).first()
            if emp_existing and emp_existing.employee_no:
                data["email"] = None
            else:
                return json({
                    "error_code": "PARAM_ERROR",
                    "error_message": "Địa chỉ Email là bắt buộc khi chưa có MSSV/Mã GV."
                }, status=400)
        else:
            if not EMAIL_REGEX.match(new_email):
                return json({
                    "error_code": "PARAM_ERROR",
                    "error_message": "Địa chỉ Email không hợp lệ."
                }, status=400)
            dup = db.session.query(Employee).filter(
                Employee.email == new_email,
                Employee.id != instance_id
            ).first()
            if dup is not None:
                return json({
                    "error_code": "EMAIL_EXISTS",
                    "error_message": "Email này đã được sử dụng bởi tài khoản khác."
                }, status=400)
            data["email"] = new_email

    if "avatar_url" in data and not _is_safe_image_value(data.get("avatar_url")):
        return json({
            "error_code": "PARAM_ERROR",
            "error_message": "Định dạng ảnh đại diện không hợp lệ."
        }, status=400)

    if "tags" in data and not isinstance(data["tags"], dict):
        return json({"error_code": "PARAM_ERROR", "error_message": "Thông tin bổ sung phải là đối tượng hợp lệ."}, status=400)
    if "tags" in data and isinstance(data["tags"], dict):
        prof = data["tags"].get("profile")
        if isinstance(prof, dict) and "student_card_photo" in prof:
            if not _is_safe_image_value(prof.get("student_card_photo")):
                return json({
                    "error_code": "PARAM_ERROR",
                    "error_message": "Định dạng ảnh thẻ không hợp lệ."
                }, status=400)

        emp = db.session.query(Employee).filter(Employee.id == instance_id).with_for_update().populate_existing().first()
        if emp and isinstance(emp.tags, dict):
            merged = dict(emp.tags)
            existing_prof = emp.tags.get("profile") if isinstance(emp.tags.get("profile"), dict) else {}
            for k, v in data["tags"].items():
                if k in ("auth", "registration"):
                    continue
                if k in ("datn_term_id", "employment_status") and sess_role != "admin":
                    continue
                if k == "profile" and isinstance(v, dict) and sess_role != "admin":
                    # Non-admin users cannot alter Admin-controlled academic standing / GPA / credits
                    safe_prof = dict(v)
                    for admin_only_prof_key in ("current_gpa", "accumulated_credit", "academic_status", "faculty_id", "department_id", "major_id"):
                        if admin_only_prof_key in existing_prof:
                            safe_prof[admin_only_prof_key] = existing_prof[admin_only_prof_key]
                        else:
                            safe_prof.pop(admin_only_prof_key, None)
                    merged[k] = safe_prof
                    continue
                merged[k] = v
            data["tags"] = merged


### Employee
apimanager.create_api(collection_name='employee', model=Employee,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    max_results_per_page=2000,
    preprocess=dict(GET_SINGLE=[auth_func,filter_employee_access], GET_MANY=[auth_func,filter_tenant_id,filter_projects_employees,filter_employee_access],
            POST=[auth_func, require_admin_employee_op, preprocess_create_employee, gen_name_for_search,add_tenant_id,gen_nottification,preprocess_activity_log],
            PUT_SINGLE=[auth_func, preprocess_update_employee, gen_name_for_search,add_tenant_id,gen_nottification,preprocess_activity_log], PUT_MANY=[deny_request],
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func, require_admin_employee_op, gen_nottification,preprocess_activity_log]),
    postprocess=dict(GET_SINGLE=[postprocess_strip_auth_single], GET_MANY=[postprocess_gen_stt, postprocess_strip_auth_many], POST=[gen_employee_change_history, postprocess_send_activation_email],
            PUT_SINGLE=[gen_employee_change_history, postprocess_strip_auth_single],  DELETE_SINGLE=[], DELETE_MANY=[]),)


## Remove api _selectize
# apimanager.create_api(collection_name='employee_selectize', model=Employee,
#     methods=['GET', 'POST', 'DELETE', 'PUT'],
#     url_prefix='/api/v1',
#     preprocess=dict(GET_SINGLE=[deny_request], 
#     GET_MANY=[auth_func,filter_tenant_id,filter_projects_employees], POST=[deny_request], 
#     PUT_SINGLE=[deny_request], PUT_MANY=[deny_request], 
#     DELETE_MANY=[deny_request], DELETE_SINGLE=[deny_request]),
#     postprocess=dict(GET_MANY=[]),
#     include_columns=["id", "employee_no", "name", "name_for_search","email","nick_name"],
#     )


### EmployeeChangeHistory
apimanager.create_api(collection_name='employee_change_history', model=EmployeeChangeHistory,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func], POST=[auth_func,gen_nottification],
            PUT_SINGLE=[auth_func,gen_nottification], PUT_MANY=[deny_request],
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[],
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)


# ==================== BULK IMPORT (XLSX / XLS / CSV) & TEMPLATE DOWNLOAD ====================

def _normalize_header_key(text):
    if not text:
        return ""
    s = unicodedata.normalize("NFD", str(text).strip().lower())
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    s = s.replace("đ", "d")
    s = re.sub(r'[^a-z0-9]+', '_', s).strip('_')
    return s


def _col_letters_to_index(col_ref):
    letters = "".join(ch for ch in col_ref if ch.isalpha()).upper()
    idx = 0
    for ch in letters:
        idx = idx * 26 + (ord(ch) - ord('A') + 1)
    return max(0, idx - 1)


def _excel_serial_to_iso(val):
    try:
        num = float(val)
        if 1000 <= num <= 70000:
            base = datetime(1899, 12, 30)
            return (base + timedelta(days=int(num))).strftime("%Y-%m-%d")
    except Exception:
        pass
    return ""


def _parse_dob_to_iso(raw_val):
    if raw_val is None:
        return ""
    s = str(raw_val).strip()
    if not s:
        return ""
    if re.match(r'^\d{4}-\d{1,2}-\d{1,2}$', s):
        parts = s.split("-")
        return f"{int(parts[0]):04d}-{int(parts[1]):02d}-{int(parts[2]):02d}"
    m = re.match(r'^(\d{1,2})[/\-\.](\d{1,2})[/\-\.](\d{4})$', s)
    if m:
        d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if 1 <= mo <= 12 and 1 <= d <= 31:
            return f"{y:04d}-{mo:02d}-{d:02d}"
    serial_iso = _excel_serial_to_iso(s)
    if serial_iso:
        return serial_iso
    return ""


def _parse_date_iso_or_raw(raw_val):
    if raw_val is None:
        return ""
    s = str(raw_val).strip()
    if not s:
        return ""
    iso = _parse_dob_to_iso(s)
    return iso if iso else s


def _parse_gender_val(raw_val):
    if raw_val is None:
        return None
    s = _normalize_header_key(raw_val)
    if s in ("1", "nam", "male", "m"):
        return 1
    if s in ("2", "nu", "female", "f"):
        return 2
    if s in ("3", "khac", "other"):
        return 3
    return None


def _normalize_excel_num_text(raw_val):
    """Convert Excel numeric/scientific strings (e.g. '1.771020014E9' or '123.0') cleanly to exact integer/decimal text."""
    if raw_val is None:
        return ""
    s = str(raw_val).strip()
    if not s:
        return ""
    if re.match(r'^[+-]?\d+(\.\d+)?[eE][+-]?\d+$', s):
        try:
            d = Decimal(s)
            if d == d.to_integral_value():
                return str(int(d))
            return format(d.normalize(), 'f')
        except (InvalidOperation, ValueError):
            return s
    if s.endswith(".0") and s[:-2].isdigit():
        return s[:-2]
    return s


def _parse_xlsx_bytes(raw_bytes):
    """Parse first worksheet of an .xlsx file using Python stdlib zipfile + ElementTree."""
    rows = []
    with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
        shared_strings = []
        if "xl/sharedStrings.xml" in zf.namelist():
            root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in root.iter():
                if si.tag.endswith("}si") or si.tag == "si":
                    texts = [t.text or "" for t in si.iter() if t.tag.endswith("}t") or t.tag == "t"]
                    shared_strings.append("".join(texts))

        sheet_name = None
        for name in ("xl/worksheets/sheet1.xml",):
            if name in zf.namelist():
                sheet_name = name
                break
        if not sheet_name:
            for name in sorted(zf.namelist()):
                if name.startswith("xl/worksheets/sheet") and name.endswith(".xml"):
                    sheet_name = name
                    break
        if not sheet_name:
            return []

        sheet_root = ET.fromstring(zf.read(sheet_name))
        for row_el in sheet_root.iter():
            if not (row_el.tag.endswith("}row") or row_el.tag == "row"):
                continue
            row_cells = {}
            max_col = -1
            for c_el in row_el:
                if not (c_el.tag.endswith("}c") or c_el.tag == "c"):
                    continue
                ref = c_el.attrib.get("r", "")
                col_idx = _col_letters_to_index(ref) if ref else (max_col + 1)
                c_type = c_el.attrib.get("t", "")
                val = ""
                if c_type == "inlineStr":
                    val = "".join(t.text or "" for t in c_el.iter() if t.tag.endswith("}t") or t.tag == "t")
                else:
                    v_el = None
                    for child in c_el:
                        if child.tag.endswith("}v") or child.tag == "v":
                            v_el = child
                            break
                    if v_el is not None and v_el.text is not None:
                        if c_type == "s":
                            try:
                                val = shared_strings[int(v_el.text)]
                            except Exception:
                                val = v_el.text
                        elif c_type in ("str", "b", "e"):
                            val = v_el.text
                        else:
                            val = _normalize_excel_num_text(v_el.text)
                row_cells[col_idx] = str(val).strip()
                if col_idx > max_col:
                    max_col = col_idx
            if max_col >= 0:
                row_list = [row_cells.get(i, "") for i in range(max_col + 1)]
                if any(cell != "" for cell in row_list):
                    rows.append(row_list)
    return rows


def _parse_xls_bytes(raw_bytes):
    import xlrd
    wb = xlrd.open_workbook(file_contents=raw_bytes)
    sh = wb.sheet_by_index(0)
    rows = []
    for r in range(sh.nrows):
        row_list = []
        for c in range(sh.ncols):
            v = sh.cell_value(r, c)
            if isinstance(v, float) and v.is_integer():
                row_list.append(str(int(v)))
            else:
                row_list.append(str(v).strip())
        if any(cell != "" for cell in row_list):
            rows.append(row_list)
    return rows


def _parse_csv_bytes(raw_bytes):
    text_data = None
    for enc in ("utf-8-sig", "utf-8", "cp1258", "latin-1"):
        try:
            text_data = raw_bytes.decode(enc)
            break
        except Exception:
            continue
    if text_data is None:
        return []
    sample = text_data[:2048]
    delimiter = ";" if sample.count(";") > sample.count(",") else ","
    reader = csv.reader(io.StringIO(text_data), delimiter=delimiter)
    rows = []
    for row in reader:
        cleaned = [str(c).strip() for c in row]
        if any(cell != "" for cell in cleaned):
            rows.append(cleaned)
    return rows


HEADER_FIELD_ALIASES = {
    "stt": ("stt", "tt", "so_thu_tu"),
    "name": (
        "ho_va_ten_hssv", "ho_va_ten", "ho_ten", "ho_ten_hssv", "ten_hssv",
        "ten_sv", "ten_gv", "ten", "name", "full_name", "fullname", "sinh_vien", "giang_vien"
    ),
    "employee_no": (
        "mssv", "ma_sv", "ma_so_sinh_vien", "ma_sinh_vien", "ma_gv",
        "ma_giang_vien", "ma_so", "code", "employee_no", "id_sv"
    ),
    "student_email": ("email_sinh_vien", "email_sv", "student_email"),
    "email": ("email", "e_mail", "mail", "email_tai_khoan", "email_nhan_mat_khau", "email_ca_nhan"),
    "phone": ("so_dien_thoai_chinh", "so_dien_thoai", "sdt", "dien_thoai", "phone", "mobile", "mobile_phone_number"),
    "work_location": ("lop_khoa", "lop", "bo_mon_khoa", "bo_mon", "khoa", "don_vi", "work_location", "class", "department"),
    "gender": ("gioi_tinh", "gioi_tinh_nam_nu", "gender", "sex"),
    "dob": ("ngay_sinh", "ngay_sinh_dd_mm_yyyy", "dob", "date_of_birth", "birth_date"),
    "nationality": ("quoc_tich", "nationality"),
    "ethnicity": ("dan_toc", "ethnicity", "ethnic"),
    "religion": ("ton_giao", "religion"),
    "cccd_issue_date": ("ngay_cap_cccd", "ngay_cap", "cccd_issue_date"),
    "cccd_issue_place": ("noi_cap_cccd", "noi_cap", "cccd_issue_place"),
    "id_identifier": ("so_cccd", "cccd", "cmnd", "so_cccd_cmnd", "id_identifier"),
    "birthplace": ("noi_sinh", "que_quan", "hometown", "que", "birthplace"),
    "perm_province": ("tinh_thanh_pho", "tinh_tp_thuong_tru", "tinh_thuong_tru", "tinh", "thanh_pho", "perm_province"),
    "perm_ward": ("phuong_xa", "xa_phuong_thuong_tru", "phuong_xa_thuong_tru", "xa_phuong", "perm_ward"),
    "perm_street": ("so_nha_duong_pho_thon_xom", "so_nha_thon_xom_thuong_tru", "so_nha_duong_pho", "so_nha_thon_xom", "so_nha", "thon_xom", "perm_street"),
    "address": ("dia_chi_lien_he", "dia_chi_thuong_tru", "dia_chi", "address"),
    "training_system": ("he_dao_tao", "training_system"),
    "major": ("chuyen_nganh", "nganh", "major"),
    "academic_year": ("khoa_hoc", "nien_khoa", "academic_year"),
    "cohort": ("khoa_tuyen_sinh", "khoa_ts", "cohort"),
    "position": ("hoc_ham_hoc_vi", "hoc_vi", "chuc_danh", "position"),
    "expertise": ("chuyen_mon", "huong_nghien_cuu", "expertise")
}


def _map_header_columns(header_row):
    col_map = {}
    for idx, raw_col in enumerate(header_row):
        norm = _normalize_header_key(raw_col)
        if not norm:
            continue
        for field, aliases in HEADER_FIELD_ALIASES.items():
            if field in col_map:
                continue
            if norm in aliases or any(norm.startswith(a + "_") for a in aliases):
                col_map[field] = idx
                break
    return col_map


def _detect_header_and_data_start(rows):
    """Detect main header row (and optional 2nd merged sub-header row like VNeID address)."""
    header_idx = 0
    for idx in range(min(10, len(rows))):
        cand_map = _map_header_columns(rows[idx])
        if "name" in cand_map:
            header_idx = idx
            break

    top_row = list(rows[header_idx])
    data_start_idx = header_idx + 1

    if header_idx + 1 < len(rows):
        sub_row = list(rows[header_idx + 1])
        first_norm = _normalize_header_key(sub_row[0] if sub_row else "")
        sub_map = _map_header_columns(sub_row)
        has_addr_sub = any(k in sub_map for k in ("perm_province", "perm_ward", "perm_street"))
        is_sample_or_num = ("vi_du" in first_norm or "mau" in first_norm or first_norm.isdigit())
        if not is_sample_or_num and (has_addr_sub or (first_norm == "" and "name" not in sub_map and len(sub_map) > 0)):
            max_len = max(len(top_row), len(sub_row))
            merged = []
            for i in range(max_len):
                sub_val = sub_row[i].strip() if i < len(sub_row) else ""
                top_val = top_row[i].strip() if i < len(top_row) else ""
                merged.append(sub_val if sub_val else top_val)
            top_row = merged
            data_start_idx = header_idx + 2

    return top_row, data_start_idx


_ACADEMIC_TITLE_MAP = (
    ("pgs_ts_", "PGS.TS."),
    ("gs_ts_", "GS.TS."),
    ("pgs_", "PGS."),
    ("gs_", "GS."),
    ("ts_", "TS."),
    ("ths_", "ThS."),
    ("cn_", "CN."),
    ("ks_", "KS.")
)


def _extract_academic_title(raw_name):
    """Extract academic degree prefix (TS., ThS., PGS.TS., ...) and stripped normalized name key."""
    norm = _normalize_header_key(raw_name)
    for prefix, label in _ACADEMIC_TITLE_MAP:
        if norm.startswith(prefix):
            return label, norm[len(prefix):]
    return "", norm


def _extract_gvhd_summary_rows(rows):
    """
    Parse multi-block / side-by-side GVHD summary sheets (e.g. blocks headed by
    'GVHD chính', 'GVHD1', 'GVHD2' alongside 'Đợt 1', 'Đợt 2', 'Tổng', ignoring 'Ngành' blocks & 'Tổng' rows).
    Returns list of candidate dicts if such GVHD block headers exist, else None.
    """
    gvhd_hdr_keys = {
        "gvhd_chinh", "gvhd1", "gvhd_1", "gvhd2", "gvhd_2",
        "gvhd", "giang_vien_huong_dan", "giang_vien_hd", "giang_vien"
    }
    stop_keys = {"nganh", "bo_mon", "khoa", "tong", "tong_cong", "total"}

    has_gvhd_block = False
    for row in rows:
        for cell in row:
            if _normalize_header_key(cell) in gvhd_hdr_keys:
                has_gvhd_block = True
                break
        if has_gvhd_block:
            break
    if not has_gvhd_block:
        return None

    active_blocks = {}  # col_idx -> {"role_tag", "dot1_col", "dot2_col", "tong_col"}
    items = []

    for r_idx, row in enumerate(rows, start=1):
        for c_idx, raw_val in enumerate(row):
            val = str(raw_val or "").strip()
            norm = _normalize_header_key(val)

            if norm in gvhd_hdr_keys:
                role_tag = "GVHD 2" if "2" in norm else "GVHD chính"
                dot1_col = None
                dot2_col = None
                tong_col = None
                for offset in range(1, 5):
                    nc = c_idx + offset
                    if nc >= len(row):
                        break
                    nnorm = _normalize_header_key(row[nc])
                    if nnorm in ("dot_1", "dot1") and dot1_col is None:
                        dot1_col = nc
                    elif nnorm in ("dot_2", "dot2") and dot2_col is None:
                        dot2_col = nc
                    elif nnorm in ("tong", "tong_cong", "total") and tong_col is None:
                        tong_col = nc
                active_blocks[c_idx] = {
                    "role_tag": role_tag,
                    "dot1_col": dot1_col,
                    "dot2_col": dot2_col,
                    "tong_col": tong_col
                }
            elif norm in stop_keys:
                active_blocks.pop(c_idx, None)
            elif c_idx in active_blocks:
                if not val or val.isdigit() or "vi_du" in norm or norm in ("mau", "sample"):
                    continue
                if "thong_ke" in norm or "sheet" in norm:
                    active_blocks.pop(c_idx, None)
                    continue
                blk = active_blocks[c_idx]
                dot1 = str(row[blk["dot1_col"]]).strip() if (blk["dot1_col"] is not None and blk["dot1_col"] < len(row)) else ""
                dot2 = str(row[blk["dot2_col"]]).strip() if (blk["dot2_col"] is not None and blk["dot2_col"] < len(row)) else ""
                tong = str(row[blk["tong_col"]]).strip() if (blk["tong_col"] is not None and blk["tong_col"] < len(row)) else ""
                items.append({
                    "row": r_idx,
                    "name": val,
                    "role_tag": blk["role_tag"],
                    "dot1": dot1,
                    "dot2": dot2,
                    "tong": tong
                })

    return items


@app.route('/api/v1/employee/import_template', methods=['GET'])
async def download_employee_import_template(request):
    """Download a ready-to-fill Excel (.xlsx) template for bulk importing Students or Lecturers."""
    import xlsxwriter

    role = str(request.args.get("role") or "student").strip().lower()
    is_lec = role == "lecturer"

    output = io.BytesIO()
    wb = xlsxwriter.Workbook(output, {'in_memory': True})
    ws = wb.add_worksheet("GiangVienHD" if is_lec else "SinhVienDATN")

    header_fmt = wb.add_format({
        'bold': True, 'font_color': '#FFFFFF', 'bg_color': '#FF5722',
        'border': 1, 'align': 'center', 'valign': 'vcenter'
    })
    cell_fmt = wb.add_format({'border': 1, 'valign': 'vcenter'})

    if is_lec:
        headers = [
            "Họ và tên *", "Mã GV", "Email *", "Số điện thoại", "Bộ môn / Khoa",
            "Giới tính (Nam/Nữ)", "Ngày sinh (DD/MM/YYYY)", "Quê quán",
            "Số CCCD", "Học hàm / Học vị", "Chuyên môn"
        ]
        sample = [
            "TS. Nguyễn Văn A", "GV00101", "nguyenvana@example.com", "0912345678",
            "Khoa CNTT", "Nam", "15/08/1985", "Hà Nội", "001085012345", "TS.", "AI, Hệ thống thông tin"
        ]
    else:
        headers = [
            "STT", "Lớp", "Mã sinh viên *", "Họ và tên HSSV *", "Ngày sinh (dd/mm/yyyy)",
            "Giới tính", "Dân tộc", "Tôn giáo", "Số CCCD", "Ngày cấp CCCD",
            "Nơi sinh", "Tỉnh/ Thành phố", "Phường/Xã", "Số nhà, đường phố, thôn xóm",
            "Số điện thoại", "Email", "Email sinh viên", "Chuyên ngành", "Khóa học"
        ]
        sample = [
            "1", "CNTT 17 - 09", "1771020999", "Nguyễn Thị B", "20/05/2005",
            "Nữ", "Kinh", "Không", "031305012345", "12/12/2022",
            "Tỉnh Hải Phòng", "Thành phố Hải Phòng", "Phường Lê Chân", "Số 10 đường Trần Phú",
            "0987654321", "nguyenthib@gmail.com", "1771020999@dnu.edu.vn", "Công nghệ phần mềm", "2023-2027"
        ]

    ws.set_row(0, 26)
    for col_idx, h_text in enumerate(headers):
        ws.write(0, col_idx, h_text, header_fmt)
        ws.set_column(col_idx, col_idx, max(16, len(h_text) + 4))
    for col_idx, s_val in enumerate(sample):
        ws.write(1, col_idx, s_val, cell_fmt)

    wb.close()
    xlsx_bytes = output.getvalue()
    filename = "mau_import_giang_vien.xlsx" if is_lec else "mau_import_sinh_vien.xlsx"
    return raw_response(
        xlsx_bytes,
        status=200,
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'}
    )


@app.route('/api/v1/employee/import', methods=['POST'])
async def bulk_import_employees(request):
    """Bulk import Lecturers or Students from uploaded Excel (.xlsx / .xls) or CSV file."""
    sess_user = _get_session_user(request)
    if not sess_user or sess_user.get("role") != "admin":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Chỉ Quản trị viên mới có quyền import danh sách tài khoản."
        }, status=403)

    data = None
    try:
        data = request.json
    except Exception:
        pass
    if not data and hasattr(request, 'body') and request.body:
        try:
            data = json_lib.loads(request.body.decode('utf-8'))
        except Exception:
            data = {}
    if not isinstance(data, dict):
        data = {}

    role = str(data.get("role") or "student").strip().lower()
    if role not in ("student", "lecturer"):
        role = "student"
    send_email_flag = bool(data.get("send_email", False))
    import_term_id = str(data.get("term_id") or "").strip()
    file_name = str(data.get("file_name") or "").strip().lower()
    file_b64 = str(data.get("file_base64") or "").strip()

    if not file_b64:
        return json({"error_code": "PARAM_ERROR", "error_message": "Vui lòng chọn tệp danh sách (.xlsx, .xls hoặc .csv)."}, status=400)

    if "," in file_b64 and file_b64.startswith("data:"):
        file_b64 = file_b64.split(",", 1)[1]

    try:
        raw_bytes = base64.b64decode(file_b64)
    except Exception:
        return json({"error_code": "PARAM_ERROR", "error_message": "Không thể giải mã nội dung tệp tải lên."}, status=400)

    try:
        if file_name.endswith(".xlsx"):
            rows = _parse_xlsx_bytes(raw_bytes)
        elif file_name.endswith(".xls"):
            rows = _parse_xls_bytes(raw_bytes)
        elif file_name.endswith(".csv"):
            rows = _parse_csv_bytes(raw_bytes)
        else:
            try:
                rows = _parse_xlsx_bytes(raw_bytes)
            except Exception:
                rows = _parse_csv_bytes(raw_bytes)
    except Exception as e:
        return json({"error_code": "PARSE_ERROR", "error_message": f"Không đọc được tệp Excel/CSV: {e}"}, status=400)

    if len(rows) < 2:
        return json({"error_code": "EMPTY_FILE", "error_message": "Tệp không có dữ liệu (cần ít nhất 1 dòng tiêu đề và 1 dòng dữ liệu)."}, status=400)

    is_lec = role == "lecturer"
    summary_lec_items = None
    if is_lec:
        merged_header, data_start_idx = _detect_header_and_data_start(rows)
        col_map = _map_header_columns(merged_header)
        has_std_lec_cols = ("name" in col_map) and any(
            k in col_map for k in ("email", "employee_no", "phone", "work_location", "position", "expertise", "dob", "id_identifier")
        )
        if not has_std_lec_cols:
            summary_lec_items = _extract_gvhd_summary_rows(rows)
            if not summary_lec_items:
                return json({
                    "error_code": "INVALID_HEADERS",
                    "error_message": "Không tìm thấy cột 'Họ và tên' / 'GVHD chính' / 'GVHD1' / 'GVHD2' hợp lệ trong tệp."
                }, status=400)
    else:
        merged_header, data_start_idx = _detect_header_and_data_start(rows)
        col_map = _map_header_columns(merged_header)
        if "name" not in col_map or ("email" not in col_map and "employee_no" not in col_map and "student_email" not in col_map):
            return json({
                "error_code": "INVALID_HEADERS",
                "error_message": "Không tìm thấy cột 'Họ và tên' và cột 'Mã sinh viên' hoặc 'Email'. Vui lòng kiểm tra lại tiêu đề cột."
            }, status=400)

    all_existing_emps = db.session.query(Employee).filter(Employee.deleted == False).all()
    existing_emails = {
        str(e.email).strip().lower()
        for e in all_existing_emps
        if e.email
    }
    existing_emp_nos = {
        str(e.employee_no).strip().lower()
        for e in all_existing_emps
        if e.employee_no
    }
    existing_cccds = {
        str(e.id_identifier).strip()
        for e in all_existing_emps
        if e.id_identifier
    }

    existing_lec_by_norm = {}
    existing_lec_by_stripped = {}
    max_gv_seq = 0
    for e in all_existing_emps:
        nick = (e.nick_name or "").lower()
        desc_l = (e.description or "").lower()
        if "lecturer" in nick or "gv" in nick or "giảng viên" in desc_l:
            if e.name:
                existing_lec_by_norm[_normalize_header_key(e.name)] = e
                _, st_key = _extract_academic_title(e.name)
                if st_key:
                    existing_lec_by_stripped[st_key] = e
        if e.employee_no:
            m = re.match(r'^GV(\d{1,4})$', str(e.employee_no).strip(), re.IGNORECASE)
            if m:
                max_gv_seq = max(max_gv_seq, int(m.group(1)))

    created_items = []
    updated_items = []
    mail_queue = []
    errors = []
    seen_emails = set()
    seen_emp_nos = set()
    seen_cccds = set()
    seen_lec_keys = set()
    default_pw_count = 0
    now_ts = floor(time.time())
    role_desc = "Giảng viên hướng dẫn" if is_lec else "Sinh viên thực hiện ĐATN"
    role_label = "Giảng viên hướng dẫn" if is_lec else "Sinh viên thực hiện"

    def _next_gv_code():
        nonlocal max_gv_seq
        while True:
            max_gv_seq += 1
            cand = f"GV{max_gv_seq:03d}"
            if cand.lower() not in existing_emp_nos and cand.lower() not in seen_emp_nos:
                return cand

    if summary_lec_items is not None:
        for item in summary_lec_items:
            r_idx = item["row"]
            name = item["name"]
            deg, stripped_key = _extract_academic_title(name)
            norm_key = _normalize_header_key(name)
            dedup_key = stripped_key or norm_key
            if not dedup_key or dedup_key in seen_lec_keys:
                continue
            seen_lec_keys.add(dedup_key)

            stat_parts = []
            if item.get("role_tag"):
                stat_parts.append(item["role_tag"])
            if item.get("dot1") or item.get("dot2") or item.get("tong"):
                stat_parts.append(f"Đợt 1: {item.get('dot1') or 0} • Đợt 2: {item.get('dot2') or 0} • Tổng: {item.get('tong') or 0}")
            about_note = " | ".join(stat_parts)

            matched = existing_lec_by_norm.get(norm_key) or existing_lec_by_stripped.get(dedup_key)
            if matched:
                changed = False
                if not matched.employee_no:
                    new_code = _next_gv_code()
                    matched.employee_no = new_code
                    seen_emp_nos.add(new_code.lower())
                    changed = True
                if deg and not matched.position:
                    matched.position = deg[:32]
                    changed = True
                if about_note and not matched.about_me:
                    matched.about_me = about_note
                    changed = True
                if changed:
                    updated_items.append({"row": r_idx, "name": matched.name, "employee_no": matched.employee_no or ""})
                continue

            new_code = _next_gv_code()
            seen_emp_nos.add(new_code.lower())
            salt = generate_salt()
            pw_hash = hash_password("123456", salt)
            default_pw_count += 1

            emp = Employee(
                name=name,
                name_for_search=slugify(name),
                employee_no=new_code,
                nick_name="lecturer",
                description=role_desc,
                position=(deg[:32] if deg else None),
                about_me=(about_note or None),
                tenant_id="default",
                tags={
                    "profile": {},
                    "auth": {
                        "password_hash": pw_hash,
                        "salt": salt,
                        "passwd_expired_date": now_ts,
                        "must_change_password": True,
                        "created_at": now_ts
                    }
                }
            )
            db.session.add(emp)
            created_items.append({"row": r_idx, "name": name, "email": "", "employee_no": new_code})

        if created_items or updated_items:
            db.session.commit()

        return json({
            "error_code": 0,
            "created_count": len(created_items),
            "updated_count": len(updated_items),
            "skipped_count": len(errors),
            "email_sent_count": 0,
            "default_pw_count": default_pw_count,
            "created": created_items,
            "updated": updated_items,
            "errors": errors
        })

    def _cell(row_vals, key):
        idx = col_map.get(key)
        if idx is None or idx >= len(row_vals):
            return ""
        return str(row_vals[idx]).strip()

    for r_idx, row_vals in enumerate(rows[data_start_idx:], start=data_start_idx + 1):
        stt_raw = _cell(row_vals, "stt") or (str(row_vals[0]).strip() if row_vals else "")
        stt_norm = _normalize_header_key(stt_raw)
        if "vi_du" in stt_norm or stt_norm in ("mau", "sample", "example", "tong", "tong_cong", "total"):
            continue

        name = _cell(row_vals, "name")
        emp_no = _normalize_excel_num_text(_cell(row_vals, "employee_no"))
        student_email = _cell(row_vals, "student_email").lower()
        email = _cell(row_vals, "email").lower() or student_email
        cccd = _normalize_excel_num_text(_cell(row_vals, "id_identifier"))

        if not name and not emp_no and not email:
            continue
        if not name:
            errors.append({"row": r_idx, "name": "", "email": email or emp_no, "reason": "Thiếu Họ và tên"})
            continue

        if email and not EMAIL_REGEX.match(email):
            errors.append({"row": r_idx, "name": name, "email": email, "reason": "Email không đúng định dạng"})
            continue
        if not email and not emp_no:
            if is_lec:
                emp_no = _next_gv_code()
            else:
                errors.append({"row": r_idx, "name": name, "email": "", "reason": "Thiếu cả Email lẫn MSSV"})
                continue
        if email and (email in existing_emails or email in seen_emails):
            errors.append({"row": r_idx, "name": name, "email": email, "reason": "Email đã tồn tại"})
            continue
        if emp_no and (emp_no.lower() in existing_emp_nos or emp_no.lower() in seen_emp_nos):
            errors.append({"row": r_idx, "name": name, "email": email or emp_no, "reason": f"Mã '{emp_no}' đã tồn tại"})
            continue
        if cccd and (cccd in existing_cccds or cccd in seen_cccds):
            errors.append({"row": r_idx, "name": name, "email": email or emp_no, "reason": f"Số CCCD '{cccd}' đã tồn tại"})
            continue

        if email:
            seen_emails.add(email)
        if emp_no:
            seen_emp_nos.add(emp_no.lower())
        if cccd:
            seen_cccds.add(cccd)

        if email:
            plain_pw = generate_random_password(8)
        else:
            plain_pw = "123456"
            default_pw_count += 1

        salt = generate_salt()
        pw_hash = hash_password(plain_pw, salt)

        birthplace = _cell(row_vals, "birthplace")
        perm_province = _cell(row_vals, "perm_province")
        perm_ward = _cell(row_vals, "perm_ward")
        perm_street = _cell(row_vals, "perm_street")
        address_parts = [p for p in (perm_street, perm_ward, perm_province) if p]
        composed_perm_addr = ", ".join(address_parts)
        address = _cell(row_vals, "address") or composed_perm_addr or birthplace

        dob_iso = _parse_dob_to_iso(_cell(row_vals, "dob"))
        cccd_issue_date = _parse_date_iso_or_raw(_cell(row_vals, "cccd_issue_date"))
        cccd_issue_place = _cell(row_vals, "cccd_issue_place")
        nationality = _cell(row_vals, "nationality")
        ethnicity = _cell(row_vals, "ethnicity")
        religion = _cell(row_vals, "religion")
        training_system = _cell(row_vals, "training_system")
        major = _cell(row_vals, "major")
        academic_year = _cell(row_vals, "academic_year")
        cohort = _cell(row_vals, "cohort")

        profile_meta = {}
        if birthplace:
            profile_meta["birthplace"] = birthplace
            profile_meta["hometown"] = birthplace
        elif perm_province:
            profile_meta["hometown"] = perm_province
        if perm_province:
            profile_meta["perm_province"] = perm_province
        if perm_ward:
            profile_meta["perm_ward"] = perm_ward
        if perm_street:
            profile_meta["perm_street"] = perm_street
        if dob_iso:
            profile_meta["dob"] = dob_iso
        if nationality:
            profile_meta["nationality"] = nationality
        if ethnicity:
            profile_meta["ethnicity"] = ethnicity
        if religion:
            profile_meta["religion"] = religion
        if cccd_issue_date:
            profile_meta["cccd_issue_date"] = cccd_issue_date
        if cccd_issue_place:
            profile_meta["cccd_issue_place"] = cccd_issue_place
        if not is_lec:
            if student_email:
                profile_meta["student_email"] = student_email
            if training_system:
                profile_meta["training_system"] = training_system
            if major:
                profile_meta["major"] = major
            if academic_year:
                profile_meta["academic_year"] = academic_year
            if cohort:
                profile_meta["cohort"] = cohort

        emp_tags = {
            "profile": profile_meta,
            "auth": {
                "password_hash": pw_hash,
                "salt": salt,
                "passwd_expired_date": now_ts,
                "must_change_password": True,
                "created_at": now_ts
            }
        }
        if not is_lec and import_term_id:
            emp_tags["datn_term_id"] = import_term_id

        emp = Employee(
            name=name,
            name_for_search=slugify(name),
            employee_no=emp_no or None,
            nick_name=role,
            description=role_desc,
            email=email or None,
            mobile_phone_number=_cell(row_vals, "phone") or None,
            work_location=_cell(row_vals, "work_location") or None,
            gender=_parse_gender_val(_cell(row_vals, "gender")),
            id_identifier=cccd or None,
            address=address or None,
            position=(_cell(row_vals, "position") or None) if is_lec else None,
            expertise=(_cell(row_vals, "expertise") or None) if is_lec else None,
            tenant_id="default",
            tags=emp_tags
        )
        db.session.add(emp)
        created_items.append({"row": r_idx, "name": name, "email": email or "", "employee_no": emp_no or ""})
        if email:
            mail_queue.append((name, email, emp_no or "", plain_pw))

    if created_items:
        db.session.commit()

    email_sent_count = 0
    if send_email_flag and mail_queue:
        host = getattr(request, "host", None) or "localhost:9035"
        scheme = getattr(request, "scheme", None) or "http"
        login_url = f"{scheme}://{host}/v3/login.html"
        for (m_name, m_email, m_no, m_pw) in mail_queue:
            ok, _ = send_account_activation_email(
                name=m_name,
                email=m_email,
                role_label=role_label,
                employee_no=m_no,
                plain_password=m_pw,
                login_url=login_url,
                is_reset=False
            )
            if ok:
                email_sent_count += 1

    if created_items:
        record_activity_log(
            request=request,
            action='IMPORT',
            subject='Employee',
            summary=f"Import {len(created_items)} tài khoản/hồ sơ ({len(errors)} bỏ qua)",
            content={'created_count': len(created_items), 'skipped_count': len(errors)},
        )

    return json({
        "error_code": 0,
        "created_count": len(created_items),
        "skipped_count": len(errors),
        "email_sent_count": email_sent_count,
        "default_pw_count": default_pw_count,
        "created": created_items,
        "errors": errors
    })


@app.route('/api/v1/employee/bulk_delete', methods=['POST'])
async def bulk_delete_employees(request):
    """Bulk delete selected or role-scoped members (Admin only), preserving admins & self."""
    sess_user = _get_session_user(request)
    if not sess_user or sess_user.get("role") != "admin":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Chỉ Quản trị viên mới có quyền xóa hàng loạt tài khoản."
        }, status=403)

    data = None
    try:
        data = request.json
    except Exception:
        pass
    if not data and hasattr(request, 'body') and request.body:
        try:
            data = json_lib.loads(request.body.decode('utf-8'))
        except Exception:
            data = {}
    if not isinstance(data, dict):
        data = {}

    delete_all = bool(data.get("delete_all", False))
    role_filter = str(data.get("role") or "").strip().lower()
    raw_ids = data.get("ids") or []
    if not isinstance(raw_ids, list):
        raw_ids = []

    self_ids = {
        str(sess_user.get("id") or ""),
        str(sess_user.get("employee_id") or "")
    } - {""}

    if delete_all and not raw_ids:
        cand_emps = db.session.query(Employee).filter(Employee.deleted == False).all()
        target_ids = []
        for e in cand_emps:
            eid = str(e.id)
            nick = (e.nick_name or "").lower()
            desc_l = (e.description or "").lower()
            if eid in self_ids or nick == "admin":
                continue
            is_lec = ("lecturer" in nick or "gv" in nick or "giảng viên" in desc_l)
            if role_filter == "lecturer" and not is_lec:
                continue
            if role_filter == "student" and is_lec:
                continue
            target_ids.append(eid)
    else:
        wanted = set(str(i).strip() for i in raw_ids if i) - self_ids
        if not wanted:
            return json({"error_code": 0, "deleted_count": 0})
        cand_emps = db.session.query(Employee).filter(Employee.id.in_(list(wanted))).all()
        target_ids = [
            str(e.id) for e in cand_emps
            if (e.nick_name or "").lower() != "admin"
        ]

    if not target_ids:
        return json({"error_code": 0, "deleted_count": 0})

    target_set = set(target_ids)
    # Clear student registration references if any deleted account was their lecturer
    remaining_emps = db.session.query(Employee).filter(Employee.deleted == False).all()
    for emp in remaining_emps:
        if str(emp.id) in target_set:
            continue
        if isinstance(emp.tags, dict) and isinstance(emp.tags.get("registration"), dict):
            reg_lid = str(emp.tags["registration"].get("lecturer_id") or "")
            if reg_lid in target_set:
                new_tags = dict(emp.tags)
                new_tags.pop("registration", None)
                emp.tags = new_tags
                flag_modified(emp, "tags")

    deleted_count = 0
    chunk_size = 500
    for idx in range(0, len(target_ids), chunk_size):
        chunk = target_ids[idx:idx + chunk_size]
        db.session.query(ProjectEmployee).filter(ProjectEmployee.employee_id.in_(chunk)).delete(synchronize_session=False)
        db.session.query(GroupProjectEmployee).filter(GroupProjectEmployee.employee_id.in_(chunk)).delete(synchronize_session=False)
        db.session.query(EmployeeWorkExperience).filter(EmployeeWorkExperience.employee_id.in_(chunk)).delete(synchronize_session=False)
        db.session.query(EmployeeEducation).filter(EmployeeEducation.employee_id.in_(chunk)).delete(synchronize_session=False)
        db.session.query(EmployeeDependent).filter(EmployeeDependent.employee_id.in_(chunk)).delete(synchronize_session=False)
        db.session.query(TaskCommentLike).filter(TaskCommentLike.employee_id.in_(chunk)).delete(synchronize_session=False)
        db.session.query(Project).filter(Project.author_id.in_(chunk)).update({Project.author_id: None}, synchronize_session=False)
        deleted_count += db.session.query(Employee).filter(Employee.id.in_(chunk)).delete(synchronize_session=False)

    db.session.commit()
    if deleted_count:
        record_activity_log(
            request=request,
            action='DELETE',
            subject='Employee',
            summary=f"Xóa hàng loạt {deleted_count} thành viên",
            content={'deleted_count': int(deleted_count), 'role_filter': role_filter, 'ids': target_ids[:30]},
        )
    return json({"error_code": 0, "deleted_count": int(deleted_count)})
