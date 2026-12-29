from application.models.model_manage import *
# from application.models.model import *
from application.models.models import *
# from gatco_apimanager.views.sqlalchemy.helpers import to_dict
from gatco_restapi.helpers import to_dict
from application.extensions import apimanager, auth
from application.controllers.helpers.access_control import (
    require_login, session_user, accessible_project_ids,
    require_model_project_access, filter_project_records, require_admin,
)
import ujson
# from application.controllers.helpers.helper_common import (current_user, default_uuid, current_uid, postprocess_gen_stt)
from application.controllers.helpers.helper_common import (data_validation,gen_name_for_search,add_tenant_id,
        postprocess_gen_stt,filter_tenant_id,cookie_tenant_id,cookie_current_uid)
from application.controllers.api_manager import (gen_nottification, gen_notify_keys_function)
from application.controllers.api_category import (pogetm_excel_export)
from application.controllers.api_activity_log import (preprocess_activity_log, record_activity_log)
# import gitlab
# from slugify import slugify
# from application.controllers.log import post_to_log
from gatco.response import json, text, html, raw as raw_response
from application.server import app
import io
import base64
from slugify import slugify
from sqlalchemy.orm.attributes import flag_modified
from application.database import db
from application.controllers.api_employee import (
    _parse_xlsx_bytes, _parse_xls_bytes, _parse_csv_bytes,
    _normalize_header_key, _normalize_excel_num_text, _get_session_user
)
from application.controllers.mail_helper import (
    EMAIL_REGEX, generate_random_password, generate_salt, hash_password,
    send_account_activation_email, send_project_approval_email
)
import threading
import requests
import re
import os, shutil
import os.path   
from jinja2 import Template
import json as json_lib
from datetime import datetime, timezone, timedelta
import time
from math import floor

from gatco.response import json, text, html

def auth_func(request=None, **kw):
    return require_login(request)


def filter_project_catalog(request=None, search_params=None, Model=None, **kw):
    user = session_user(request)
    if user.get('role') == 'student':
        own_ids = accessible_project_ids(user)
        search_params.setdefault('filters', {}).setdefault('$and', []).append({
            '$or': [{'status': {'$eq': 1}}, {'id': {'$in': own_ids}}]
        })
    else:
        filter_project_records(request=request, search_params=search_params, Model=Model)


def auth_func_admin(request=None, **kw):
    pass

def current_uid(request=None, **kw):
    pass

def check_role_admin(request=None, **kw):
    return True

async def deny_request(request=None, data=None, Model=None, **kw):
    return json({'error_code': 'DENY_REQUEST', 'error_message': 'request not found'}, status=401)


def filter_is_archive(request=None, search_params=None, Model=None, **kw):
    if not "filters" in search_params:
        search_params["filters"] = {}
    if not "$and" in search_params["filters"]:
        search_params["filters"]["$and"] = []
    # search_params["filters"]["$and"].append({"is_archive": {"neq": True}})
    search_params["filters"]["$and"].append({"$or": [
            { "is_archive": { "$eq": False }, },
            { "is_archive": { "$isnull": None }, },
        ]})    
    print("search_params=========",search_params, type(search_params))


async def project_check_is_archive(request=None,Model=None, instance_id=None, **kw):
    print("project_check_is_archive_instance_id=========================",instance_id)    
    project1 = Project.query.get(instance_id)
    if project1 is None:       
        return json({'error_code': 'PROJECT_NOT_FOUND', 'error_message': 'Project not found'}, status=401)
    if not project1.is_archive:
        return json({'error_code': 'IS_NOT_ARCHIVE', 'error_message': 'is not archive'}, status=401)
    if not project1.archive_time:
        print("ARCHIVE_TIME_IS_NULL============")
        return json({'error_code': 'ARCHIVE_TIME_IS_NULL', 'error_message': 'archive time is null'}, status=401)
    time_now_90d = (floor(time.time())-(90 * 24 * 60 * 60))
    if project1.archive_time > time_now_90d:
        print("ARCHIVE_TIME_90============" +project1.archive_time+" < "+ time_now_90d)
        return json({'error_code': 'ARCHIVE_TIME_90', 'error_message': 'archive time after 90 days'}, status=401)

### generate project nottification (NotifyUser-notify_user) 
async def gen_project_nottification(request=None, result=None, data=None, Model=None, instance_id=None, **kw):
    print("gen_project_nottification====================================================")
    login_user_id = cookie_current_uid(request)
    employee = None
    # if login_user_id is not None:
    #     employee = db.session.query(Employee).filter(Employee.login_user_id==login_user_id).first()
    #     if employee is None: 
    #         print("employee is None")

    table_name = Model.__table__.name

    if not table_name:     
        return None   
    if table_name!="project":
        return None
    
    notify_recipient_ids = []    
    input_data = {}   
    CONSTANT_ROOT = app.config['CONSTANT_ROOT']
    NOTIFY_KEYS_FILE = app.config['NOTIFY_KEYS_FILE']
    if not os.path.exists(CONSTANT_ROOT):
        os.makedirs(CONSTANT_ROOT)
    file_path = os.path.join(CONSTANT_ROOT, NOTIFY_KEYS_FILE)
    if not os.path.exists(file_path):
        gen_notify_keys_function()
    with open(file_path, 'r') as outfile:
        input_data = json_lib.load(outfile)
    METHODS_FILE_NAME = "methods.json"
    methods_file_path = os.path.join(CONSTANT_ROOT, METHODS_FILE_NAME)
    methods = {"POST": "create", "PUT": "edit", "DELETE": "delete"}
    if os.path.exists(methods_file_path):
        with open(methods_file_path, 'r') as outfile:
            methods = json_lib.load(outfile)     
    
    CONSTANT_STATIC_ROOT = app.config['CONSTANT_STATIC_ROOT']    
    STATUS_FILE = "TaskStatus.json"
    status_file = None
    if not os.path.exists(CONSTANT_STATIC_ROOT):
        os.makedirs(CONSTANT_STATIC_ROOT)
    status_file_path = os.path.join(CONSTANT_STATIC_ROOT, STATUS_FILE)
    with open(status_file_path, 'r') as outfile:
        status_file = json_lib.load(outfile)  
    from application.constant.changed_data import TABLE as table_template
    td_elem = '<td style="padding: .4em; border: 1px solid #bfbfbf;">'
            
    if request.method == 'PUT' or request.method == 'POST':
        if 'members' in data and data['members'] is not None:
            for member in data['members']:      
                notify_recipient_ids.append(member["employee_id"])        
        if 'name' in data and data['name'] is not None:
            input_data["name"] = data['name']
    elif request.method == 'DELETE' and instance_id is not None:
        project = Project.query.get(instance_id)
        if project is not None:
            for member in project.members:      
                notify_recipient_ids.append(member.employee_id)
            input_data["name"] = project.name if project.name is not None else ""
            
    notify_recipient_ids = list(set(notify_recipient_ids))
    # prev_data = []
    # curr_data = []
    changed_data = ''
    if request.method == 'PUT':
        notify_no = table_name + "_" + methods["PUT"]
        notify = db.session.query(Notify).filter(Notify.notify_no==notify_no).first()
        if notify is None: 
            return None   
        old_project = Project.query.get(instance_id)
        for item in data:
            if item == 'name':
                new_val = data["name"] 
                if "code" in data:
                    new_val = new_val + " ("+ data["code"] +")"
                old_val = ''
                if old_project is not None and old_project.name is not None:
                    old_val = old_project.name                
                if old_project.code is not None:
                    old_val = old_val + " ("+ old_project.code +")"
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Name', old_val=old_val, new_val=new_val)
            elif item == 'process_time':
                new_val = datetime.fromtimestamp(data["process_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                old_val = ''
                if old_project is not None and old_project.process_time is not None:
                    old_val = datetime.fromtimestamp(old_project.process_time,tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Process time', old_val=old_val, new_val=new_val)
            elif item == 'end_time':
                new_val = datetime.fromtimestamp(data["end_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                old_val = ''
                if old_project is not None and old_project.end_time is not None:
                    old_val = datetime.fromtimestamp(old_project.end_time,tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='End time', old_val=old_val, new_val=new_val)
            elif item == 'assignee_name':
                old_val = ''
                if old_project is not None and old_project.assignee_name is not None:
                    old_val = old_project.assignee_name
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Assignee', old_val=old_val, new_val=data["assignee_name"])
            elif item == 'status':
                new_val = ''
                old_val = ''                
                if status_file is not None:
                    for status_ in status_file:
                        if status_["value"] == data["status"]:
                            new_val = status_["text"]
                        if old_project is not None and old_project.status is not None and old_project.status == status_["value"]:
                            old_val = status_["text"]
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Status', old_val=old_val, new_val=new_val)
            elif item == 'description':
                new_val = data["description"]                
                old_val = ''
                if old_project is not None and old_project.description is not None:
                    old_val = old_project.description
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Description', old_val=old_val, new_val=new_val)
        if table_template:
            temp_changed_data = Template(table_template).render(table_content=changed_data)
            changed_data = temp_changed_data
        # for item in data.items():
        #     if item[0] not in ['created_at', 'updated_at', 'name_for_search'] and type(item[1]) != dict and type(item[1]) != list:
        #         curr_data.append(item)
        input_data["changed_data"] = changed_data
        for employee_id in notify_recipient_ids:  
            if employee_id is None:
                continue          
            notify_user = NotifyUser()
            notify_user.notify_id = str(notify.id)
            notify_user.notify_no = notify.notify_no
            notify_user.notify_type = notify.notify_type
            notify_user.title = notify.title
            notify_user.title_for_search = notify.title_for_search
            notify_user.plan_send_at = notify.plan_send_at
            notify_user.expired_at = notify.expired_at
            notify_user.tenant_id = notify.tenant_id            
            # notify_user.curr_data = curr_data

            employee = Employee.query.get(employee_id)
            if employee is None:
                continue
            notify_user.user_id = str(employee.id) 
            notify_user.user_phone = employee.work_phone_number
            notify_user.user_email = employee.email
            input_data["recipient_name"] = employee.name if employee.name is not None else ''
            input_data["recipient_phone"] = employee.work_phone_number if employee.work_phone_number is not None else ''
            input_data["recipient_email"] = employee.email if employee.email is not None else ''
            
            notify_user.content = Template(notify.content).render(**input_data)
            db.session.add(notify_user)
            db.session.flush()

    elif request.method == 'POST':
        notify_no = table_name + "_" + methods["POST"]
        notify = db.session.query(Notify).filter(Notify.notify_no==notify_no).first()
        if notify is None: 
            return None   
        for item in data:
            if item == 'name':
                new_val = data["name"] 
                if "code" in data:
                    new_val = new_val + " ("+ data["code"] +")"
                old_val = ''
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Name', old_val=old_val, new_val=new_val)
            elif item == 'process_time':
                new_val = datetime.fromtimestamp(data["process_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                old_val = ''
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Process time', old_val=old_val, new_val=new_val)
            elif item == 'end_time':
                new_val = datetime.fromtimestamp(data["end_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                old_val = ''
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='End time', old_val=old_val, new_val=new_val)
            elif item == 'assignee_name':
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Assignee', old_val='', new_val=data["assignee_name"])
            elif item == 'status':
                new_val = ''
                old_val = ''                
                if status_file is not None:
                    for status_ in status_file:
                        if status_["value"] == data["status"]:
                            new_val = status_["text"]
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Status', old_val=old_val, new_val=new_val)
            elif item == 'description':
                new_val = data["description"]                
                old_val = ''
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Description', old_val=old_val, new_val=new_val)
        if table_template:
            temp_changed_data = Template(table_template).render(table_content=changed_data)
            changed_data = temp_changed_data
        # for item in data.items():
        #     if item[0] not in ['created_at', 'updated_at', 'name_for_search'] and type(item[1]) != dict and type(item[1]) != list:
        #         curr_data.append(item)
        input_data["changed_data"] = changed_data
        for employee_id in notify_recipient_ids:
            if employee_id is None:
                continue  
            notify_user = NotifyUser()
            notify_user.notify_id = str(notify.id)
            notify_user.notify_no = notify.notify_no
            notify_user.notify_type = notify.notify_type
            notify_user.title = notify.title
            notify_user.title_for_search = notify.title_for_search
            notify_user.plan_send_at = notify.plan_send_at
            notify_user.expired_at = notify.expired_at
            notify_user.tenant_id = notify.tenant_id            
            # notify_user.curr_data = curr_data

            employee = Employee.query.get(employee_id)
            if employee is None:
                continue
            notify_user.user_id = str(employee.id) 
            notify_user.user_phone = employee.work_phone_number
            notify_user.user_email = employee.email
            input_data["recipient_name"] = employee.name if employee.name is not None else ''
            input_data["recipient_phone"] = employee.work_phone_number if employee.work_phone_number is not None else ''
            input_data["recipient_email"] = employee.email if employee.email is not None else ''
            
            notify_user.content = Template(notify.content).render(**input_data)
            db.session.add(notify_user)
            db.session.flush()

    elif request.method == 'DELETE':
        notify_no = table_name + "_" + methods["DELETE"]
        notify = db.session.query(Notify).filter(Notify.notify_no==notify_no).first()
        if notify is None: 
            return None   
        old_result = eval(Model.__name__).query.filter(eval(Model.__name__).id == instance_id).first()
        old_result_dict = to_dict(old_result)
        for item in old_result_dict:
            if item == 'name':
                new_val = old_result_dict["name"] 
                if "code" in old_result_dict:
                    new_val = new_val + " ("+ old_result_dict["code"] +")"
                old_val = ''
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Name', old_val=old_val, new_val=new_val)
            elif item == 'process_time':
                new_val = datetime.fromtimestamp(old_result_dict["process_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                old_val = ''
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Process time', old_val=old_val, new_val=new_val)
            elif item == 'end_time':
                new_val = datetime.fromtimestamp(old_result_dict["end_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                old_val = ''
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='End time', old_val=old_val, new_val=new_val)
            elif item == 'assignee_name':
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Assignee', old_val='', new_val=old_result_dict["assignee_name"])
            elif item == 'status':
                new_val = ''
                old_val = ''                
                if status_file is not None:
                    for status_ in status_file:
                        if status_["value"] == old_result_dict["status"]:
                            new_val = status_["text"]
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Status', old_val=old_val, new_val=new_val)
            elif item == 'description':
                new_val = old_result_dict["description"]                
                old_val = ''
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Description', old_val=old_val, new_val=new_val)
        if table_template:
            temp_changed_data = Template(table_template).render(table_content=changed_data)
            changed_data = temp_changed_data
        # for item in old_result_dict.items():
        #     if item[0] not in ['created_at', 'updated_at', 'name_for_search'] and type(item[1]) != dict and type(item[1]) != list:
        #         prev_data.append(item)
        input_data["changed_data"] = changed_data
        for employee_id in notify_recipient_ids:
            if employee_id is None:
                continue                      
            notify_user = NotifyUser()
            notify_user.notify_id = str(notify.id)
            notify_user.notify_no = notify.notify_no
            notify_user.notify_type = notify.notify_type
            notify_user.title = notify.title
            notify_user.title_for_search = notify.title_for_search
            notify_user.plan_send_at = notify.plan_send_at
            notify_user.expired_at = notify.expired_at
            notify_user.tenant_id = notify.tenant_id            
            # notify_user.prev_data = prev_data

            employee = Employee.query.get(employee_id)
            if employee is None:
                continue
            notify_user.user_id = str(employee.id) 
            notify_user.user_phone = employee.work_phone_number
            notify_user.user_email = employee.email
            
            notify_user.content = Template(notify.content).render(**input_data)
            db.session.add(notify_user)
            db.session.flush()
    db.session.commit()
    
#### add_project_member
async def add_project_member(request=None, Model=None, result=None, **kw):
    employee_ids = {member.get("employee_id") for item in result.get('objects', []) for member in item.get('members', []) if member.get('employee_id')}
    employees = db.session.query(Employee).filter(Employee.id.in_(employee_ids)).all() if employee_ids else []
    employees_by_id = {str(employee.id): employee for employee in employees}
    for object_ in result['objects']:
        if "members" in object_:
            for member_ in object_["members"]:
                member_["employee_name"] = ''
                member_["employee_no"] = ''
                if "employee_id" in member_ and member_["employee_id"] is not None:
                    employee_ = employees_by_id.get(str(member_["employee_id"]))
                    if employee_ is not None:
                        member_["employee_name"] = employee_.name   
                        member_["employee_no"] = employee_.employee_no   

def _generate_next_project_code():
    """Generate the next unique sequential project code across all topics in DB (e.g. DATN-003)."""
    rows = db.session.query(Project.code).all()
    existing_codes = set()
    max_num = 0
    for (raw_code,) in rows:
        if not raw_code:
            continue
        code_str = str(raw_code).strip()
        existing_codes.add(code_str.upper())
        m = re.search(r'(\d+)$', code_str)
        if m:
            num = int(m.group(1))
            if num > max_num:
                max_num = num
    next_num = max_num + 1
    while True:
        candidate = f"DATN-{next_num:03d}"
        if candidate.upper() not in existing_codes:
            return candidate
        next_num += 1


def preprocess_auto_project_code(request=None, data=None, Model=None, **kw):
    """Auto-generate unique sequential project code on creation."""
    if not isinstance(data, dict):
        return None
    raw_code = str(data.get("code") or "").strip()
    if not raw_code or raw_code.upper() == "AUTO":
        data["code"] = _generate_next_project_code()
    else:
        exists = db.session.query(Project.id).filter(Project.code == raw_code).first()
        if exists:
            data["code"] = _generate_next_project_code()


@app.route('/api/v1/project/next_code', methods=['GET'])
async def get_next_project_code(request):
    return json({"code": _generate_next_project_code()})


def preprocess_capture_project_status(request=None, instance_id=None, data=None, Model=None, **kw):
    """Capture project status prior to PUT_SINGLE so approval/rejection transitions can trigger GVHD email."""
    if request is None or not instance_id or not isinstance(data, dict) or "status" not in data:
        return None
    proj = db.session.query(Project).filter(Project.id == instance_id).first()
    if proj is not None:
        try:
            request["_prev_project_status"] = proj.status
        except Exception:
            try:
                setattr(request, "_prev_project_status", proj.status)
            except Exception:
                pass
    return None


def postprocess_project_approval_email(request=None, result=None, Model=None, **kw):
    """Send background email notification to GVHD(s) when a pending project is approved or a project is rejected."""
    if request is None or not isinstance(result, dict):
        return None
    prev_status = None
    try:
        prev_status = request.get("_prev_project_status")
    except Exception:
        prev_status = getattr(request, "_prev_project_status", None)
    new_status = result.get("status")
    if prev_status is None or new_status is None:
        return None
    is_approved_transition = (prev_status == 0 and new_status == 1)
    is_rejected_transition = (prev_status != 4 and new_status == 4)
    if not (is_approved_transition or is_rejected_transition):
        return None

    pid = result.get("id")
    if not pid:
        return None

    recipients = []
    seen_emails = set()

    def _add_lec(emp):
        if not emp:
            return
        em = (emp.email or "").strip()
        if not em or not EMAIL_REGEX.match(em):
            return
        low = em.lower()
        if low in seen_emails:
            return
        seen_emails.add(low)
        recipients.append((emp.name or "Thầy/Cô", em))

    pe_rows = db.session.query(ProjectEmployee).filter(ProjectEmployee.project_id == pid).all()
    for pe in pe_rows:
        rc = (pe.role_code or "").lower()
        rn = (pe.role_name or "").lower()
        if rc == "lecturer" or "hướng dẫn" in rn:
            emp = db.session.query(Employee).filter(Employee.id == pe.employee_id, Employee.deleted == False).first()
            _add_lec(emp)

    author_id = result.get("author_id")
    if author_id:
        emp = db.session.query(Employee).filter(Employee.id == author_id, Employee.deleted == False).first()
        if emp:
            nick = (emp.nick_name or "").lower()
            desc = (emp.description or "").lower()
            if nick == "lecturer" or "giảng viên" in desc:
                _add_lec(emp)

    if not recipients and result.get("manager"):
        mgr_name = str(result.get("manager") or "").strip()
        if mgr_name:
            emp = db.session.query(Employee).filter(
                Employee.deleted == False,
                Employee.name == mgr_name
            ).first()
            _add_lec(emp)

    proj_name = str(result.get("name") or "")
    proj_code = str(result.get("code") or "")
    cohort = str(result.get("client_name") or "")
    batch = str(result.get("client_no") or "")

    for lec_name, lec_email in recipients:
        threading.Thread(
            target=send_project_approval_email,
            kwargs={
                "lecturer_name": lec_name,
                "lecturer_email": lec_email,
                "project_name": proj_name,
                "project_code": proj_code,
                "approved": is_approved_transition,
                "cohort": cohort,
                "batch": batch,
            },
            daemon=True,
        ).start()

    result["email_queued"] = len(recipients) > 0
    result["notified_emails"] = [em for _, em in recipients]
    return None


### Project
apimanager.create_api(collection_name='project', model=Project,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        max_results_per_page=2000,
        preprocess=dict(GET_SINGLE=[auth_func, require_model_project_access], GET_MANY=[auth_func,filter_tenant_id,filter_is_archive,filter_project_catalog],
                POST=[auth_func,require_model_project_access,preprocess_auto_project_code,gen_name_for_search,add_tenant_id,gen_project_nottification,preprocess_activity_log],
                PUT_SINGLE=[auth_func, require_model_project_access, preprocess_capture_project_status, gen_name_for_search,add_tenant_id,gen_project_nottification,preprocess_activity_log],
                PUT_MANY=[deny_request], DELETE_MANY=[deny_request], 
                DELETE_SINGLE=[auth_func,require_model_project_access,project_check_is_archive,gen_project_nottification,preprocess_activity_log]),
        postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt,
                add_project_member], POST=[], PUT_SINGLE=[postprocess_project_approval_email],  DELETE_SINGLE=[], DELETE_MANY=[]),)
## Remove api _selectize
# apimanager.create_api(collection_name='project_selectize', model=Project,
#         methods=['GET', 'POST', 'DELETE', 'PUT'],
#         url_prefix='/api/v1',
#         preprocess=dict(GET_SINGLE=[deny_request], GET_MANY=[auth_func,filter_tenant_id], POST=[deny_request],
#                 PUT_SINGLE=[deny_request], PUT_MANY=[deny_request], DELETE_MANY=[deny_request], 
#                 DELETE_SINGLE=[auth_func,gen_nottification]),
#         postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
#                 PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),
#         include_columns=["id", "name", "name_for_search", "code"])


@app.route('/api/v1/project_summary', methods=["GET"])
async def project_summary(request):
    # uid = current_uid(request)
    # if uid is None:
    #     return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
    project_id = request.args.get('project_id')    
    tenant_id = cookie_tenant_id(request)
    # user_in_project_id = db.session.query(ProjectEmployee.project_id).filter(ProjectEmployee.employee_id == uid).all()
    # if project_id not in user_in_project_id and check_role_admin(request) == False:
    #     return json({"error_message": "Bạn không thuộc dự án!.", "error_code": "NOT IN PROJECT"}, status=520)
    project = db.session.query(Project).filter(Project.id == project_id).\
        filter(Project.tenant_id==tenant_id).first()
    if project_id is None or project is None:
        return json({'message': "Dự án không tồn tại!"}, status=520)
    data = to_dict(project)   
    return json(data)


@app.route('/api/v1/project/back_log', methods=["GET"])
async def project_back_log(request):
    # uid = current_uid(request)
    # if uid is None:
    #     return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
    project_id = request.args.get('project_id',None)     
    if project_id is None:
        return json({"error_message": "PROJECT ID NOT FOUND", "error_code": "PROJECT_ID_NOT_FOUND"}, status=520)
    epic_id = request.args.get('epic_id',None)  
    name_for_search = request.args.get('name_for_search',None)      
    tenant_id = cookie_tenant_id(request)
    # user_in_project_id = db.session.query(ProjectEmployee.project_id).filter(ProjectEmployee.employee_id == uid).all()
    # if project_id not in user_in_project_id and check_role_admin(request) == False:
    #     return json({"error_message": "Bạn không thuộc dự án!.", "error_code": "NOT IN PROJECT"}, status=520)
    project = db.session.query(Project).filter(Project.id == project_id).\
        filter(Project.tenant_id==tenant_id).first()
    if project_id is None or project is None:
        return json({'message': "Dự án không tồn tại!"}, status=520)
    data = {}

    data["project"] = to_dict(project)
    data["sprint"] = []
    data["epic"] = []
    data["task"] = []
    # data["task_ord"] = []
    for sprint in db.session.query(Sprint).filter(Sprint.project_id == project_id).\
        filter(Sprint.tenant_id==tenant_id).order_by(Sprint.updated_at.desc()).all():
        data["sprint"].append(to_dict(sprint))
    for epic in db.session.query(Epic).filter(Epic.project_id == project_id).\
        filter(Epic.tenant_id==tenant_id).order_by(Epic.updated_at.desc()).all():
        data["epic"].append(to_dict(epic))
    task_query = db.session.query(Task).filter(Task.project_id == project_id).\
        filter(Task.tenant_id==tenant_id)
    if epic_id is not None: 
        task_query = task_query.filter(Task.epic_id==epic_id)
    if name_for_search is not None:        
        task_query = task_query.filter(Task.name_for_search.ilike("%" + name_for_search + "%"))
    for task in task_query.order_by(Task.ordinal.asc(),Task.sub_ordinal.asc(),Task.updated_at.desc()).all():
        data["task"].append(to_dict(task))
        # obj = {}
        # obj["id"] = str(task.id)
        # obj["ordinal"] = task.ordinal
        # obj["sub_ordinal"] = task.sub_ordinal        
        # data["task_ord"].append(obj)

    return json(data, status=200)


### ProjectProcessStep
apimanager.create_api(collection_name='project_process_step', model=ProjectProcessStep,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func,require_model_project_access], GET_MANY=[auth_func,filter_tenant_id,filter_project_records],
                POST=[auth_func,require_model_project_access,gen_name_for_search,add_tenant_id,gen_nottification],
                PUT_SINGLE=[auth_func,require_model_project_access, gen_name_for_search,add_tenant_id,gen_nottification],
                PUT_MANY=[deny_request], DELETE_MANY=[deny_request],DELETE_SINGLE=[auth_func,require_model_project_access,gen_nottification]),
        postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[],
                PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)


### ProjectProcessStep
apimanager.create_api(collection_name='projects_employees', model=ProjectEmployee,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func,require_model_project_access], GET_MANY=[auth_func,filter_tenant_id,filter_project_records],
                POST=[auth_func,require_admin,gen_name_for_search,add_tenant_id,gen_nottification],
                PUT_SINGLE=[auth_func,require_admin, gen_name_for_search,add_tenant_id,gen_nottification],
                PUT_MANY=[deny_request], DELETE_MANY=[deny_request],DELETE_SINGLE=[auth_func,require_admin,gen_nottification]),
        postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[],
                PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)



@app.route('/api/v1/contact')
async def list_contact(request):
    current_user = auth.current_user(request)
    current_tenant_id = request['session'].get('current_tenant_id', None)
    url = app.config.get("CRM_URL") + "/api/v1/contact"
    headers = {
        "access-token": app.config.get("INTERNAL_ACCESS_TOKEN")
    }
    q={
        "filters":{
            '$and': [
                {"tenant_id": {'$eq': current_tenant_id}}
            ]
            
        }
    }
    resp = requests.get(url,params={"q": ujson.dumps(q)}, headers=headers)
    return json(resp.json())


@app.route('/api/v1/organization')
async def list_organization(request):
    current_user = auth.current_user(request)
    current_tenant_id = request['session'].get('current_tenant_id', None)
    url = app.config.get("CRM_URL") + "/api/v1/organization"
    headers = {
        "access-token": app.config.get("INTERNAL_ACCESS_TOKEN")
    }
    q={
        "filters":{
            '$and': [
                {"tenant_id": {'$eq': current_tenant_id}}
            ]
            
        }
    }
    resp = requests.get(url,params={"q": ujson.dumps(q)}, headers=headers)
    return json(resp.json())


# ==================== BULK IMPORT PROJECTS / TOPICS (XLSX / XLS / CSV) ====================

PROJECT_HEADER_ALIASES = {
    "stt": ("stt", "tt", "so_thu_tu"),
    "dot": ("dot", "dot_thuc_hien", "dot_datn", "batch"),
    "student_code": ("ma_sv", "mssv", "ma_sinh_vien", "ma_so_sinh_vien", "id_sv"),
    "student_name": (
        "ho_va_ten_sv", "ho_va_ten_hssv", "ho_va_ten", "ho_ten",
        "ten_sinh_vien", "ten_sv", "sinh_vien", "full_name", "fullname"
    ),
    "student_class": ("lop", "lop_khoa", "class"),
    "project_name": ("ten_de_tai", "ten_de_an", "de_tai", "ten_du_an", "project_name", "topic_name", "name"),
    "lecturer_type": ("loai_giang_vien", "loai_gv", "hinh_thuc_gv", "loai"),
    "lecturer_phone": (
        "so_dien_thoai_giang_vien", "sdt_giang_vien", "so_dien_thoai_gv",
        "sdt_gv", "dien_thoai_giang_vien", "dien_thoai_gv", "so_dien_thoai", "sdt"
    ),
    "lecturer_email": ("email_giang_vien", "email_gv", "mail_giang_vien", "mail_gv", "email"),
    "gvhd1": ("gvhd_1", "gvhd1", "giang_vien_huong_dan_1", "gvhd", "giang_vien_huong_dan", "nguoi_huong_dan", "giang_vien"),
    "gvhd2": ("gvhd_2", "gvhd2", "giang_vien_huong_dan_2", "dong_huong_dan"),
    "institution": ("dai_hoc", "don_vi", "truong", "co_quan", "don_vi_cong_tac", "bo_mon_khoa", "khoa"),
    "cohort": ("khoa_hoc", "khoa_sv", "nien_khoa", "cohort", "khoa_sinh_vien"),
    "start_date": ("ngay_bat_dau", "bat_dau", "start_date", "tu_ngay"),
    "end_date": ("ngay_ket_thuc", "ket_thuc", "end_date", "den_ngay"),
    "topic_type": ("loai_de_tai", "hinh_thuc", "hinh_thuc_thuc_hien", "loai_hinh", "client_type"),
    "note": ("ghi_chu", "note", "notes", "mo_ta")
}


def _map_project_headers(header_row):
    col_map = {}
    for idx, raw_col in enumerate(header_row):
        norm = _normalize_header_key(raw_col)
        if not norm:
            continue
        for field, aliases in PROJECT_HEADER_ALIASES.items():
            if field in col_map:
                continue
            if norm in aliases or any(norm.startswith(a + "_") for a in aliases):
                col_map[field] = idx
                break
    return col_map


def _detect_project_header_and_start(rows):
    header_idx = 0
    for idx in range(min(15, len(rows))):
        cand = _map_project_headers(rows[idx])
        if "project_name" in cand:
            header_idx = idx
            break
    return rows[header_idx], header_idx + 1


def _strip_academic_title(name_str):
    norm = _normalize_header_key(name_str)
    for prefix in ("pgs_ts_", "gs_ts_", "pgs_", "gs_", "ts_", "ths_", "cn_", "ks_"):
        if norm.startswith(prefix):
            return norm[len(prefix):]
    return norm


def _detect_project_client_type(topic_type_val="", note_val=""):
    """Classify imported topic as 'group' when explicit type column or Ghi chú marks a group topic."""
    type_norm = _normalize_header_key(topic_type_val)
    if type_norm:
        if any(tok in type_norm for tok in ("nhom", "group", "team")):
            return "group"
        if any(tok in type_norm for tok in ("ca_nhan", "individual", "1_sv")):
            return "individual"
    note_norm = _normalize_header_key(note_val)
    if note_norm and any(tok in note_norm for tok in ("de_tai_nhom", "theo_nhom", "group_project", "nhom")):
        if "khong_nhom" not in note_norm and "ca_nhan" not in note_norm:
            return "group"
    return "individual"


def _normalize_cohort_label(raw_val=""):
    """Normalize cohort values like '17', 'k17', 'Khóa 17' into 'K17'."""
    txt = str(raw_val or "").strip()
    if not txt:
        return ""
    m = re.search(r'(?:k|khoa|khóa)\s*(\d{2})', txt, re.I)
    if m:
        return f"K{m.group(1)}"
    if re.fullmatch(r'\d{2}', txt):
        return f"K{txt}"
    return txt.upper() if len(txt) <= 8 else txt


def _extract_project_cohort(raw_cohort="", stu_class="", stu_code=""):
    """Infer student cohort (e.g. 'K17') from explicit cohort, student class, or MSSV prefix."""
    explicit = _normalize_cohort_label(raw_cohort)
    if explicit:
        return explicit
    cls_txt = str(stu_class or "").strip()
    if cls_txt:
        m_cls = re.search(r'(?:^|[^\d])(\d{2})(?:\s*[-–_]|\s*$|\s+[A-Za-z0-9])', cls_txt)
        if not m_cls:
            m_cls = re.search(r'(?:k|cntt|it|d|dh)\s*(\d{2})', cls_txt, re.I)
        if m_cls and 10 <= int(m_cls.group(1)) <= 99:
            return f"K{m_cls.group(1)}"
    code_txt = re.sub(r'\D', '', str(stu_code or ""))
    if len(code_txt) >= 6:
        prefix = int(code_txt[:2])
        if 10 <= prefix <= 99:
            return f"K{prefix}"
    return ""


def _parse_date_to_ts(raw_val):
    """Parse YYYY-MM-DD, DD/MM/YYYY, Excel serial, or epoch seconds into an integer timestamp."""
    if raw_val is None or raw_val == "":
        return None
    if isinstance(raw_val, (int, float)):
        num = float(raw_val)
        if 20000 < num < 90000:
            # Excel serial date (days since 1899-12-30)
            dt = datetime(1899, 12, 30, tzinfo=timezone.utc) + timedelta(days=int(num))
            return int(dt.timestamp())
        if num > 1000000000000:
            return int(num // 1000)
        if num > 100000000:
            return int(num)
        return None
    txt = str(raw_val).strip()
    if not txt:
        return None
    if txt.isdigit():
        return _parse_date_to_ts(int(txt))
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%Y/%m/%d"):
        try:
            dt = datetime.strptime(txt[:10], fmt)
            return int(dt.replace(tzinfo=timezone(timedelta(hours=7))).timestamp())
        except Exception:
            continue
    return None


@app.route('/api/v1/project/import_template', methods=['GET'])
async def download_project_import_template(request):
    """Download ready-to-fill Excel (.xlsx) template for bulk importing DATN topics."""
    import xlsxwriter

    output = io.BytesIO()
    wb = xlsxwriter.Workbook(output, {'in_memory': True})
    ws = wb.add_worksheet("DanhSachDeTai")

    header_fmt = wb.add_format({
        'bold': True, 'font_color': '#FFFFFF', 'bg_color': '#FF5722',
        'border': 1, 'align': 'center', 'valign': 'vcenter'
    })
    cell_fmt = wb.add_format({'border': 1, 'valign': 'vcenter'})

    headers = [
        "STT", "Đợt", "Mã SV", "Họ và tên", "Lớp", "Tên Đề tài *",
        "GVHD 1", "GVHD 2", "Loại giảng viên", "Số điện thoại giảng viên",
        "Email giảng viên", "Đơn vị / Trường", "Ghi Chú"
    ]
    sample = [
        "1", "Đợt 1", "1771020210", "Nguyễn Văn A", "CNTT 17 - 01",
        "Xây dựng hệ thống quản lý và theo dõi đồ án tốt nghiệp",
        "TS. Vũ Hải Cảnh", "", "Cơ hữu", "0912345678",
        "canhvh@dainam.edu.vn", "Đại học Đại Nam", ""
    ]

    ws.set_row(0, 26)
    for col_idx, h_text in enumerate(headers):
        ws.write(0, col_idx, h_text, header_fmt)
        width = 42 if col_idx == 5 else max(15, len(h_text) + 4)
        ws.set_column(col_idx, col_idx, width)
    for col_idx, s_val in enumerate(sample):
        ws.write(1, col_idx, s_val, cell_fmt)

    wb.close()
    return raw_response(
        output.getvalue(),
        status=200,
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="mau_import_de_tai.xlsx"'}
    )


@app.route('/api/v1/project/import', methods=['POST'])
async def bulk_import_projects(request):
    """Bulk import DATN topics with automatic GVHD & Student lookup/creation and linking."""
    sess_user = _get_session_user(request)
    if not sess_user or sess_user.get("role") != "admin":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Chỉ Quản trị viên mới có quyền import danh sách đề tài."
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

    send_email_flag = bool(data.get("send_email", False))
    file_name = str(data.get("file_name") or "").strip().lower()
    file_b64 = str(data.get("file_base64") or "").strip()
    default_academic_year = str(data.get("default_academic_year") or "").strip()
    default_cohort = _normalize_cohort_label(data.get("default_cohort") or "")
    default_batch = str(data.get("default_batch") or "").strip()
    default_start_date = str(data.get("default_start_date") or "").strip()
    default_end_date = str(data.get("default_end_date") or "").strip()
    sync_term_schedule = bool(data.get("sync_term_schedule", False))
    default_start_ts = _parse_date_to_ts(default_start_date)
    default_end_ts = _parse_date_to_ts(default_end_date)
    if default_start_ts and not default_end_ts:
        default_end_ts = default_start_ts + 83 * 86400
    if not default_academic_year and default_start_date:
        from application.controllers.api_auth import infer_academic_year
        default_academic_year = infer_academic_year(default_start_date)

    if not file_b64:
        return json({"error_code": "PARAM_ERROR", "error_message": "Vui lòng chọn tệp danh sách đề tài (.xlsx, .xls hoặc .csv)."}, status=400)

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

    header_row, data_start_idx = _detect_project_header_and_start(rows)
    col_map = _map_project_headers(header_row)
    if "project_name" not in col_map:
        return json({
            "error_code": "INVALID_HEADERS",
            "error_message": "Không tìm thấy cột 'Tên Đề tài' trong tệp tải lên. Vui lòng kiểm tra lại tiêu đề cột."
        }, status=400)

    # Preload employees & projects for fast lookup + deduplication
    all_emps = db.session.query(Employee).filter(Employee.deleted == False).all()
    lec_by_email = {}
    lec_by_norm = {}
    lec_by_stripped = {}
    stu_by_code = {}
    stu_by_norm = {}

    for e in all_emps:
        nick = (e.nick_name or "").lower()
        desc_l = (e.description or "").lower()
        is_lec = ("lecturer" in nick or "gv" in nick or "giảng viên" in desc_l)
        if is_lec:
            if e.email:
                lec_by_email[str(e.email).strip().lower()] = e
            if e.name:
                lec_by_norm[_normalize_header_key(e.name)] = e
                lec_by_stripped[_strip_academic_title(e.name)] = e
        else:
            if e.employee_no:
                stu_by_code[str(e.employee_no).strip().lower()] = e
            if e.name:
                stu_by_norm[_normalize_header_key(e.name)] = e

    all_projs = db.session.query(Project).filter(Project.deleted == False).all()
    existing_codes = set()
    max_seq = 0
    existing_topic_stu_keys = set()
    proj_by_id = {str(p.id): p for p in all_projs}

    for p in all_projs:
        if p.code:
            c_up = str(p.code).strip().upper()
            existing_codes.add(c_up)
            m = re.search(r'(\d+)$', c_up)
            if m:
                max_seq = max(max_seq, int(m.group(1)))

    # Map existing (topic_slug, student_key) to prevent duplicate re-imports
    emp_by_id = {str(e.id): e for e in all_emps}
    pe_all = db.session.query(ProjectEmployee).all()
    proj_student_keys = {}
    for pe in pe_all:
        if (pe.role_code or "").lower() == "student" or "sinh viên" in (pe.role_name or "").lower():
            st_obj = emp_by_id.get(str(pe.employee_id))
            if st_obj:
                skey = (st_obj.employee_no or _normalize_header_key(st_obj.name)).strip().lower()
                proj_student_keys.setdefault(str(pe.project_id), set()).add(skey)
    for p in all_projs:
        pslug = slugify(p.name or "")
        skeys = proj_student_keys.get(str(p.id), set())
        if skeys:
            for sk in skeys:
                existing_topic_stu_keys.add((pslug, sk))
        else:
            existing_topic_stu_keys.add((pslug, ""))

    def _next_code():
        nonlocal max_seq
        while True:
            max_seq += 1
            cand = f"DATN-{max_seq:03d}"
            if cand.upper() not in existing_codes:
                existing_codes.add(cand.upper())
                return cand

    now_ts = floor(time.time())
    created_projects = []
    created_lecturers = []
    created_students = []
    errors = []
    mail_queue = []

    def _cell(row_vals, key):
        idx = col_map.get(key)
        if idx is None or idx >= len(row_vals):
            return ""
        return str(row_vals[idx]).strip()

    def _resolve_or_create_lecturer(raw_name, lec_email="", lec_phone="", lec_type="", inst=""):
        clean_name = str(raw_name or "").strip()
        clean_email = str(lec_email or "").strip().lower()
        if clean_email and not EMAIL_REGEX.match(clean_email):
            clean_email = ""
        if not clean_name and not clean_email:
            return None

        found = None
        if clean_email and clean_email in lec_by_email:
            found = lec_by_email[clean_email]
        if not found and clean_name:
            n_key = _normalize_header_key(clean_name)
            s_key = _strip_academic_title(clean_name)
            found = lec_by_norm.get(n_key) or lec_by_stripped.get(s_key)

        if found:
            if lec_phone and not found.mobile_phone_number:
                found.mobile_phone_number = lec_phone[:32]
            if inst and not found.work_location:
                found.work_location = inst
            if lec_type and not found.position:
                found.position = lec_type[:32]
            if clean_email and not found.email and clean_email not in lec_by_email:
                found.email = clean_email
                lec_by_email[clean_email] = found
            return found

        plain_pw = generate_random_password(8) if clean_email else "123456"
        salt = generate_salt()
        pw_hash = hash_password(plain_pw, salt)
        disp_name = clean_name or clean_email.split("@")[0]

        emp = Employee(
            name=disp_name,
            name_for_search=slugify(disp_name),
            nick_name="lecturer",
            description="Giảng viên hướng dẫn",
            email=clean_email or None,
            mobile_phone_number=(lec_phone[:32] if lec_phone else None),
            work_location=(inst or None),
            position=(lec_type[:32] if lec_type else None),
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
        db.session.flush()
        if clean_email:
            lec_by_email[clean_email] = emp
            mail_queue.append((disp_name, clean_email, "Giảng viên hướng dẫn", "", plain_pw))
        lec_by_norm[_normalize_header_key(disp_name)] = emp
        lec_by_stripped[_strip_academic_title(disp_name)] = emp
        created_lecturers.append({"name": disp_name, "email": clean_email})
        return emp

    def _resolve_or_create_student(stu_code, stu_name, stu_class=""):
        clean_code = _normalize_excel_num_text(stu_code)
        clean_name = str(stu_name or "").strip()
        if not clean_code and not clean_name:
            return None

        found = None
        if clean_code and clean_code.lower() in stu_by_code:
            found = stu_by_code[clean_code.lower()]
        elif clean_name:
            found = stu_by_norm.get(_normalize_header_key(clean_name))

        if found:
            if stu_class and not found.work_location:
                found.work_location = stu_class
            return found

        salt = generate_salt()
        pw_hash = hash_password("123456", salt)
        disp_name = clean_name or clean_code

        emp = Employee(
            name=disp_name,
            name_for_search=slugify(disp_name),
            employee_no=(clean_code or None),
            nick_name="student",
            description="Sinh viên thực hiện ĐATN",
            work_location=(stu_class or None),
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
        db.session.flush()
        if clean_code:
            stu_by_code[clean_code.lower()] = emp
        stu_by_norm[_normalize_header_key(disp_name)] = emp
        created_students.append({"name": disp_name, "employee_no": clean_code})
        return emp

    for r_idx, row_vals in enumerate(rows[data_start_idx:], start=data_start_idx + 1):
        stt_raw = _cell(row_vals, "stt") or (str(row_vals[0]).strip() if row_vals else "")
        stt_norm = _normalize_header_key(stt_raw)
        if "vi_du" in stt_norm or stt_norm in ("mau", "sample", "example"):
            continue

        topic_name = _cell(row_vals, "project_name")
        stu_code = _normalize_excel_num_text(_cell(row_vals, "student_code"))
        stu_name = _cell(row_vals, "student_name")
        stu_class = _cell(row_vals, "student_class")
        dot = _cell(row_vals, "dot") or default_batch
        raw_cohort = _cell(row_vals, "cohort")
        row_start_raw = _cell(row_vals, "start_date")
        row_end_raw = _cell(row_vals, "end_date")
        gvhd1_name = _cell(row_vals, "gvhd1")
        gvhd2_name = _cell(row_vals, "gvhd2")
        lec_type = _cell(row_vals, "lecturer_type")
        lec_phone = _normalize_excel_num_text(_cell(row_vals, "lecturer_phone"))
        lec_email = _cell(row_vals, "lecturer_email")
        inst = _cell(row_vals, "institution")
        topic_type_val = _cell(row_vals, "topic_type")
        note = _cell(row_vals, "note")
        detected_client_type = _detect_project_client_type(topic_type_val, note)
        cohort_val = _extract_project_cohort(raw_cohort or default_cohort, stu_class, stu_code)
        start_ts = _parse_date_to_ts(row_start_raw) or default_start_ts
        end_ts = _parse_date_to_ts(row_end_raw) or default_end_ts
        if start_ts and not end_ts:
            end_ts = start_ts + 83 * 86400

        if not any((topic_name, stu_code, stu_name, gvhd1_name)):
            continue
        if not topic_name:
            errors.append({"row": r_idx, "name": stu_name or stu_code, "reason": "Thiếu Tên Đề tài"})
            continue

        topic_slug = slugify(topic_name)
        stu_dedup_key = (stu_code or _normalize_header_key(stu_name)).strip().lower()
        if (topic_slug, stu_dedup_key) in existing_topic_stu_keys:
            errors.append({"row": r_idx, "name": topic_name, "reason": "Đề tài đã tồn tại cho sinh viên này"})
            continue

        gvhd1_emp = _resolve_or_create_lecturer(gvhd1_name, lec_email, lec_phone, lec_type, inst)
        gvhd2_emp = _resolve_or_create_lecturer(gvhd2_name, "", "", lec_type, inst) if gvhd2_name else None
        stu_emp = _resolve_or_create_student(stu_code, stu_name, stu_class)

        desc_parts = []
        if dot:
            desc_parts.append(f"Đợt: {dot}")
        if gvhd2_name:
            desc_parts.append(f"GVHD 2: {gvhd2_name}")
        if lec_type:
            desc_parts.append(f"Loại GV: {lec_type}")
        if inst:
            desc_parts.append(f"Đơn vị: {inst}")
        if note:
            desc_parts.append(f"Ghi chú: {note}")

        proj_code = _next_code()
        manager_label = gvhd1_emp.name if gvhd1_emp else (gvhd1_name or "Chờ GVHD nhận")
        if gvhd2_emp and gvhd1_emp and str(gvhd2_emp.id) != str(gvhd1_emp.id):
            manager_label = f"{gvhd1_emp.name}, {gvhd2_emp.name}"

        proj = Project(
            code=proj_code,
            name=topic_name,
            name_for_search=topic_slug,
            client_type=detected_client_type,
            client_no=(dot or None),
            client_name=(cohort_val or None),
            product_name=(default_academic_year or None),
            start_date=start_ts,
            end_date=end_ts,
            location=(inst or None),
            author_id=(gvhd1_emp.id if gvhd1_emp else None),
            manager=manager_label,
            description=" | ".join(desc_parts) if desc_parts else None,
            status=(1 if gvhd1_emp else 0),
            tenant_id="default"
        )
        db.session.add(proj)
        db.session.flush()
        existing_topic_stu_keys.add((topic_slug, stu_dedup_key))

        added_emp_ids = set()
        if gvhd1_emp:
            db.session.add(ProjectEmployee(
                project_id=proj.id,
                employee_id=gvhd1_emp.id,
                role_name="Giảng viên hướng dẫn",
                role_code="lecturer",
                tenant_id="default"
            ))
            added_emp_ids.add(str(gvhd1_emp.id))
        if gvhd2_emp and str(gvhd2_emp.id) not in added_emp_ids:
            db.session.add(ProjectEmployee(
                project_id=proj.id,
                employee_id=gvhd2_emp.id,
                role_name="Giảng viên hướng dẫn 2",
                role_code="lecturer",
                tenant_id="default"
            ))
            added_emp_ids.add(str(gvhd2_emp.id))
        if stu_emp and str(stu_emp.id) not in added_emp_ids:
            db.session.add(ProjectEmployee(
                project_id=proj.id,
                employee_id=stu_emp.id,
                role_name="Sinh viên thực hiện",
                role_code="student",
                tenant_id="default"
            ))
            added_emp_ids.add(str(stu_emp.id))

            stu_tags = dict(stu_emp.tags) if isinstance(stu_emp.tags, dict) else {}
            existing_reg = stu_tags.get("registration") if isinstance(stu_tags.get("registration"), dict) else None
            if not existing_reg or existing_reg.get("status") != "approved":
                stu_tags["registration"] = {
                    "status": "approved",
                    "lecturer_id": str(gvhd1_emp.id) if gvhd1_emp else None,
                    "lecturer_name": gvhd1_emp.name if gvhd1_emp else (gvhd1_name or ""),
                    "project_id": str(proj.id),
                    "project_name": proj.name,
                    "updated_at": now_ts
                }
                stu_emp.tags = stu_tags
                flag_modified(stu_emp, "tags")

        created_projects.append({
            "row": r_idx,
            "code": proj_code,
            "name": topic_name,
            "student": stu_emp.name if stu_emp else "",
            "lecturer": gvhd1_emp.name if gvhd1_emp else ""
        })

    if created_projects or created_lecturers or created_students:
        db.session.commit()
        record_activity_log(
            request=request,
            action='IMPORT',
            subject='Project',
            summary=f"Import {len(created_projects)} đề tài ĐATN ({len(created_students)} SV, {len(created_lecturers)} GVHD)",
            content={'created_projects': len(created_projects), 'created_students': len(created_students), 'created_lecturers': len(created_lecturers), 'skipped': len(errors)},
        )

    if sync_term_schedule and default_start_date:
        _sync_term_dates_to_settings(default_start_date, default_end_date, default_cohort, default_batch, default_academic_year)

    email_sent_count = 0
    if send_email_flag and mail_queue:
        host = getattr(request, "host", None) or "localhost:9035"
        scheme = getattr(request, "scheme", None) or "http"
        login_url = f"{scheme}://{host}/v3/login.html"
        for (m_name, m_email, m_role, m_no, m_pw) in mail_queue:
            ok, _ = send_account_activation_email(
                name=m_name,
                email=m_email,
                role_label=m_role,
                employee_no=m_no,
                plain_password=m_pw,
                login_url=login_url,
                is_reset=False
            )
            if ok:
                email_sent_count += 1

    return json({
        "error_code": 0,
        "created_count": len(created_projects),
        "created_lecturers_count": len(created_lecturers),
        "created_students_count": len(created_students),
        "skipped_count": len(errors),
        "email_sent_count": email_sent_count,
        "created": created_projects,
        "errors": errors
    })


@app.route('/api/v1/project/bulk_delete', methods=['POST'])
async def bulk_delete_projects(request):
    """Bulk delete selected or all projects (Admin only), cleaning links & student registrations."""
    sess_user = _get_session_user(request)
    if not sess_user or sess_user.get("role") != "admin":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Chỉ Quản trị viên mới có quyền xóa hàng loạt đề tài."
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
    raw_ids = data.get("ids") or []
    if not isinstance(raw_ids, list):
        raw_ids = []

    if delete_all and not raw_ids:
        target_ids = [str(r[0]) for r in db.session.query(Project.id).filter(Project.deleted == False).all()]
    else:
        target_ids = list(dict.fromkeys(str(i).strip() for i in raw_ids if i))

    if not target_ids:
        return json({"error_code": 0, "deleted_count": 0})

    target_set = set(target_ids)
    # Clear student registration references to deleted projects
    all_emps = db.session.query(Employee).filter(Employee.deleted == False).all()
    for emp in all_emps:
        if isinstance(emp.tags, dict) and isinstance(emp.tags.get("registration"), dict):
            reg_pid = str(emp.tags["registration"].get("project_id") or "")
            if reg_pid in target_set:
                new_tags = dict(emp.tags)
                new_tags.pop("registration", None)
                emp.tags = new_tags
                flag_modified(emp, "tags")

    deleted_count = 0
    chunk_size = 500
    for idx in range(0, len(target_ids), chunk_size):
        chunk = target_ids[idx:idx + chunk_size]
        db.session.query(ProjectEmployee).filter(ProjectEmployee.project_id.in_(chunk)).delete(synchronize_session=False)
        db.session.query(Task).filter(Task.project_id.in_(chunk)).update({Task.project_id: None}, synchronize_session=False)
        deleted_count += db.session.query(Project).filter(Project.id.in_(chunk)).delete(synchronize_session=False)

    db.session.commit()
    if deleted_count:
        record_activity_log(
            request=request,
            action='DELETE',
            subject='Project',
            summary=f"Xóa hàng loạt {deleted_count} đề tài ĐATN",
            content={'deleted_count': int(deleted_count), 'project_ids': target_ids[:30]},
        )
    return json({"error_code": 0, "deleted_count": int(deleted_count)})


def _sync_term_dates_to_settings(start_str="", end_str="", cohort_val="", batch_val="", academic_year=""):
    """Upsert this specific term into system_settings['terms'] without altering other terms."""
    from application.controllers.api_auth import upsert_term_in_settings
    start_ts = _parse_date_to_ts(start_str)
    if not start_ts:
        return
    start_iso = datetime.fromtimestamp(start_ts, tz=timezone(timedelta(hours=7))).strftime("%Y-%m-%d")
    end_ts = _parse_date_to_ts(end_str) or (start_ts + 83 * 86400)
    end_iso = datetime.fromtimestamp(end_ts, tz=timezone(timedelta(hours=7))).strftime("%Y-%m-%d")
    if cohort_val and batch_val:
        upsert_term_in_settings(academic_year, cohort_val, batch_val, start_iso, end_iso)


@app.route('/api/v1/project/bulk_update_schedule', methods=['POST'])
async def bulk_update_project_schedule(request):
    """Admin-only update of academic_year (product_name), cohort (client_name), batch (client_no), and start/end dates for selected projects."""
    sess_user = _get_session_user(request)
    if not sess_user or sess_user.get("role") != "admin":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Chỉ Quản trị viên mới có quyền thiết lập Khóa / Đợt cho đề tài."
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

    raw_ids = data.get("ids") or []
    if not isinstance(raw_ids, list):
        raw_ids = []
    target_ids = list(dict.fromkeys(str(i).strip() for i in raw_ids if i))

    academic_year_val = str(data.get("academic_year") or "").strip()
    cohort_val = _normalize_cohort_label(data.get("cohort") or "")
    batch_val = str(data.get("batch") or "").strip()
    start_raw = str(data.get("start_date") or "").strip()
    end_raw = str(data.get("end_date") or "").strip()
    start_ts = _parse_date_to_ts(start_raw)
    end_ts = _parse_date_to_ts(end_raw)
    if start_ts and not end_ts:
        end_ts = start_ts + 83 * 86400
    sync_term_schedule = bool(data.get("sync_term_schedule", False))

    if not target_ids:
        return json({"error_code": 0, "updated_count": 0})

    updates = {}
    if academic_year_val:
        updates[Project.product_name] = academic_year_val
    if cohort_val:
        updates[Project.client_name] = cohort_val
    if batch_val:
        updates[Project.client_no] = batch_val
    if start_ts:
        updates[Project.start_date] = start_ts
    if end_ts:
        updates[Project.end_date] = end_ts

    updated_count = 0
    if updates:
        chunk_size = 500
        for idx in range(0, len(target_ids), chunk_size):
            chunk = target_ids[idx:idx + chunk_size]
            updated_count += db.session.query(Project).filter(
                Project.id.in_(chunk),
                Project.deleted == False
            ).update(updates, synchronize_session=False)
        db.session.commit()
        record_activity_log(
            request=request,
            action='UPDATE',
            subject='Project',
            summary=f"Cập nhật Khóa/Đợt & lịch trình cho {updated_count} đề tài ({cohort_val} • {batch_val})",
            content_changed={'updated_count': int(updated_count), 'academic_year': academic_year_val, 'cohort': cohort_val, 'batch': batch_val, 'start_date': start_raw, 'end_date': end_raw},
        )

    if sync_term_schedule and start_raw and cohort_val and batch_val:
        _sync_term_dates_to_settings(start_raw, end_raw, cohort_val, batch_val, academic_year_val)

    return json({"error_code": 0, "updated_count": int(updated_count)})
