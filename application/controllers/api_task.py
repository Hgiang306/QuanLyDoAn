from application.models.model_manage import (Project,ProjectEmployee,Employee)
from application.models.models import (TaskComment, TaskCommentLike,Task,TasksEmployees,Employee,
        TaskWorkLog,ExpenseClaim,Notify,NotifyUser)

from gatco_restapi.helpers import to_dict
from application.extensions import apimanager, auth
from application.controllers.helpers.access_control import require_login, require_model_project_access, filter_project_records
from application.server import app
from gatco.response import json, file_stream, file
from application.database import db,redisdb
import time
from math import floor
import unidecode
from application.controllers.helpers.helper_common import (deny_request,data_validation,
        gen_name_for_search,add_tenant_id,postprocess_gen_stt,
        cookie_current_uid,filter_tenant_id,cookie_tenant_id)
from application.controllers.api_manager import (gen_nottification, gen_notify_keys_function)
from application.controllers.api_category import (pogetm_excel_export)
from application.controllers.api_activity_log import (preprocess_activity_log, record_activity_log)
# from  application.controllers.api_gopage import (deny_request)
from application.controllers.minio import (delete_file_minio)
import copy
from application.extensions import minioClient   
import os, shutil
import os.path   
from jinja2 import Template
import json as json_lib
from datetime import datetime, timezone, timedelta
from gatco.response import json, text, html

def auth_func(request=None, **kw):
    return require_login(request)


async def deny_request(request=None, data=None, Model=None, **kw):
    return json({'error_code':'DENY_REQUEST', 'error_message':'request not found'}, status=401)


async def pre_post_comment(request=None, data=None, Model=None, **kw):
    login_user_id = cookie_current_uid(request)
    if login_user_id is not None:
        employee = db.session.query(Employee).filter(Employee.login_user_id==login_user_id).first()
        if employee is not None:
            data["author_id"] = employee.id
    else:
        data["author_id"] = None


async def post_getm_comment(request=None, Model=None, result=None, **kw):
    curr_user_id = None
    for obj in result["objects"]:
        if obj["author_id"] is not None:
            author_data = db.session.query(Employee.employee_no,Employee.avatar_url,Employee.name).\
                filter(Employee.id==obj["author_id"]).first()
            obj["author_name"] = author_data[0] if author_data[0] is not None else author_data[2]
            obj["author_avatar"] = author_data[1]
        obj["liked_status"] = 0
        liked_value = db.session.query(TaskCommentLike.liked_status).filter(TaskCommentLike.comment_id==obj["id"]).\
            filter(TaskCommentLike.employee_id==curr_user_id).first()
        if liked_value is not None:
            obj["liked_status"] = liked_value[0]
        obj["num_likes"] = db.session.query(TaskCommentLike).filter(TaskCommentLike.comment_id==obj["id"]).\
            filter(TaskCommentLike.liked_status==1).count()
        obj["num_sub_cmts"] = db.session.query(TaskComment).filter(TaskComment.parent_comment_id==obj["id"]).count()
        sub_comments = db.session.query(TaskComment).filter(TaskComment.parent_comment_id==obj["id"]).all()
        if len(sub_comments) > 0:
            for sub_comment in sub_comments:
                sub_obj = to_dict(sub_comment)
                if sub_obj["author_id"] is not None:
                    author_data = db.session.query(Employee.employee_no,Employee.avatar_url).\
                        filter(Employee.id==sub_obj["author_id"]).first()
                    sub_obj["author_name"] = author_data[0]
                    sub_obj["author_avatar"] = author_data[1]
                sub_obj["liked_status"] = 0
                liked_value = db.session.query(TaskCommentLike.liked_status).filter(TaskCommentLike.comment_id==sub_obj["id"]).\
                    filter(TaskCommentLike.employee_id==curr_user_id).first()
                if liked_value is not None:
                    sub_obj["liked_status"] = liked_value[0]
                result["objects"].append(sub_obj)


def sanitize_task_payload(request=None, data=None, Model=None, **kw):
    """Strip non-column fields (e.g., week, due_date) into tags so SQLAlchemy Task(**data) never raises 520."""
    if not isinstance(data, dict):
        return None
    tags = data.get("tags")
    if not isinstance(tags, dict):
        tags = {}
    if "week" in data:
        w = data.pop("week")
        if w is not None:
            tags["week"] = w
    if "due_date" in data:
        dd = data.pop("due_date")
        if dd:
            tags["due_date"] = dd
    if tags:
        data["tags"] = tags

    valid_cols = set(c.name for c in Task.__table__.columns)
    for k in list(data.keys()):
        if k not in valid_cols and k != "members_incharge":
            data.pop(k, None)

    # Convert empty string UUIDs to None
    for uuid_col in ("project_id", "assignee_id", "report_to", "report_to_id", "component_id", "epic_id", "sprint_id", "parent_task_id"):
        if uuid_col in data and data[uuid_col] == "":
            data[uuid_col] = None


def auto_gen_creator(request=None, data=None, **kw):
    current_user = auth.current_user(request)
    if current_user is None:
        try:
            current_user = request['session'].get('current_user') or request['session'].get('_auth')
        except Exception:
            current_user = None
    if current_user is not None:
        uid = current_user.get("id")
        employee = None
        if uid:
            try:
                employee = Employee.query.filter(
                    (Employee.login_user_id == uid) | (Employee.id == uid)
                ).first()
            except Exception:
                employee = None
        if employee is not None:
            data["creator_name"] = employee.name
            data["creator_email"] = employee.email
            data["creator_employee_id"] = str(employee.id)
            data["creator_user_id"] = uid
        else:
            data["creator_name"] = current_user.get("display_name") or current_user.get("name")
            data["creator_email"] = current_user.get("email")
            data["creator_user_id"] = uid

### Task
def auto_gen_code_task(request=None, data=None, **kw):
    tenant_id = data.get('tenant_id') or 'default'
    project_id = data.get('project_id')
    last_task = db.session.query(Task).filter(Task.project_id == project_id).\
        order_by(Task.code_num.desc()).first()
    if last_task is None:
        proj_row = db.session.query(Project.name, Project.code).filter(Project.id == project_id).first()
        project_name = (proj_row[0] if proj_row and proj_row[0] else 'DATN')
        code_string = ''
        for word in project_name.split():
            if word:
                code_string += unidecode.unidecode(word[0].upper())
        code_string = ''.join(ch for ch in code_string if ch.isalnum())[:12] or 'TSK'
        code_num = 1
        code = f'{code_string}-{code_num}'
        # Ensure global uniqueness across tenant_id
        while db.session.query(Task).filter(Task.code == code, Task.tenant_id == tenant_id).first() is not None:
            code_num += 1
            code = f'{code_string}-{code_num}'
        data['code'] = code
        data['code_num'] = code_num
    else:
        last_code_num = last_task.code_num if last_task.code_num is not None else 0
        code_num = gen_last_task_code_num(last_code_num, project_id)
        prefix = last_task.code.split("-")[0] if (last_task.code and "-" in last_task.code) else 'TSK'
        code = f'{prefix}-{code_num}'
        while db.session.query(Task).filter(Task.code == code, Task.tenant_id == tenant_id).first() is not None:
            code_num += 1
            code = f'{prefix}-{code_num}'
        data['code_num'] = code_num
        data['code'] = code

def gen_last_task_code_num(code_num,project_id):
    next_code_num = code_num + 1
    check_task = db.session.query(Task).filter(Task.project_id == project_id).\
        filter(Task.code_num==next_code_num).first()
    if check_task is None:
        return next_code_num
    return gen_last_task_code_num(next_code_num,project_id)

def auto_rearrange_task_ordinal(request=None, data=None, **kw):
    if 'parent_task_id' in data and data['parent_task_id'] is not None:
        new_sub_ordinal = 1
        parent_task = db.session.query(Task).filter(Task.id==data['parent_task_id']).first()
        if parent_task is not None:
            data['ordinal'] = parent_task.ordinal
        ###  the_last_sub_task_in_parent_task
        the_last_sub_task = db.session.query(Task).filter(Task.parent_task_id==data['parent_task_id']).\
            order_by(Task.sub_ordinal.desc(),Task.updated_at.desc()).first()
        if the_last_sub_task is not None:
            new_sub_ordinal = the_last_sub_task.sub_ordinal + 10
        data['sub_ordinal'] = new_sub_ordinal
    elif 'sprint_id' in data and data['sprint_id'] is not None:
        new_ordinal = 1
        the_last_task_in_sprint = db.session.query(Task).filter(Task.sprint_id==data['sprint_id']).\
            order_by(Task.ordinal.desc(),Task.updated_at.desc()).first()
        if the_last_task_in_sprint is not None:
            new_ordinal = the_last_task_in_sprint.ordinal + 10
        data['ordinal'] = new_ordinal
    else:
        new_ordinal = 1
        the_last_task_in_sprint = db.session.query(Task).filter(Task.sprint_id==None).\
            order_by(Task.ordinal.desc(),Task.updated_at.desc()).first()
        if the_last_task_in_sprint is not None:
            new_ordinal = the_last_task_in_sprint.ordinal + 10
        data['ordinal'] = new_ordinal

# def get_time_acceptance(request=None, data=None, Model=None, **kw):
#     if 'acceptance_status' in data and (data['acceptance_status'] == 1 or data['acceptance_status'] == '1'):
#         data['acceptance_time'] = int(datetime.now().timestamp())
#         print("success!!!!")

def format_data_assignee(request=None, Model=None, result=None, **kw):
    # print("result====================",result)
    task_uid = result["id"]
    project_id = result["project_id"]
    status = result["status"]
    start_time = result["start_time"]
    end_time = result["end_time"]
    tenant_id = result["tenant_id"]    
    for task_employee in  db.session.query(TasksEmployees).filter(TasksEmployees.task_uid == task_uid).all():
        task_employee.project_id = project_id
        task_employee.status = status
        task_employee.start_time = start_time
        task_employee.end_time = end_time
        task_employee.tenant_id = tenant_id
        db.session.flush() 
    db.session.commit()
    # pass

##### Cập nhật các thông số Component, Sprint, Epic của task cha và các task con
def format_data_sub_task(request=None, Model=None, result=None, **kw):
    if "parent_task_id" in result and result["parent_task_id"] is not None:
        return None
    # is_sub_task = db.Column(SmallInteger(), default=0)
    # parent_task_id = db.Column(UUID(as_uuid=True), db.ForeignKey('task.id',
    task_uid = result["id"]
    # project_id = result["project_id"]
    # tenant_id = result["tenant_id"]    
    for sub_task in  db.session.query(Task).filter(Task.parent_task_id == task_uid).all():
        sub_task.component_id = result["component_id"]
        sub_task.component_name = result["component_name"]
        sub_task.epic_id = result["epic_id"]
        sub_task.epic_name = result["epic_name"]
        sub_task.sprint_id = result["sprint_id"]
        sub_task.sprint_name = result["sprint_name"]
        db.session.flush() 
    db.session.commit()
    
### generate task notification (NotifyUser-notify_user) 
async def gen_task_notification(request=None, result=None, data=None, Model=None, instance_id=None, **kw):
    print("gen_task_notification====================================================")  
    tenant_id = cookie_tenant_id(request) 
    if tenant_id is None:    
        return None
    # login_user_id = cookie_current_uid(request)
    # employee = None
    # if login_user_id is not None:
    #     employee = db.session.query(Employee).filter(Employee.login_user_id==login_user_id).first()
    #     if employee is None: 
    #         print("employee is None")

    table_name = Model.__table__.name

    if not table_name:     
        return None   
    if table_name != "task":
        return None
        # return json({"error_code": "DATA_INVALID", "error_message": "Table name is missing"}, status=520)
    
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
    task_keys = ['code', 'name', 'process_time', 'end_time', 'assignee_name', 'status', 'description']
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
    if request.method == 'PUT':        
        if 'creator_employee_id' in data and data['creator_employee_id'] is not None:
            notify_recipient_ids.append(data['creator_employee_id'])
        if 'assignee_id' in data and data['assignee_id'] is not None:
            notify_recipient_ids.append(data['assignee_id'])
        if 'report_to' in data and data['report_to'] is not None:
            notify_recipient_ids.append(data['report_to'])
        if 'members_incharge' in data and data['members_incharge'] is not None:
            for member_incharge in data['members_incharge']:      
                notify_recipient_ids.append(member_incharge["id"])
        if 'name' in data and data['name'] is not None:
            input_data["name"] = data['name']        
        if 'project' in data and data['project'] is not None and data['project']['name'] is not None:
            input_data["project_name"] = data['project']['name']
    elif request.method == 'POST':
        if 'creator_employee_id' in result and result['creator_employee_id'] is not None:
            notify_recipient_ids.append(result['creator_employee_id'])        
        if 'assignee_id' in result and result['assignee_id'] is not None:
            notify_recipient_ids.append(result['assignee_id'])
        if 'report_to' in result and result['report_to'] is not None:
            notify_recipient_ids.append(result['report_to'])
        if 'members_incharge' in result and result['members_incharge'] is not None:
            for member_incharge in result['members_incharge']:      
                notify_recipient_ids.append(member_incharge["id"])
        if 'name' in result and result['name'] is not None:
            input_data["name"] = result['name']
        if 'project' in result and result['project'] is not None and result['project']['name'] is not None:
            input_data["project_name"] = result['project']['name']
    # elif request.method == 'DELETE' and instance_id is not None:
    #     task = Task.query.get(instance_id)
    #     if task is not None:
    #         notify_recipient_ids.append(task.assignee_id)
    #         notify_recipient_ids.append(task.report_to)
    #         for member_incharge in task.members_incharge:      
    #             notify_recipient_ids.append(member_incharge.id)
    #         input_data["name"] = task.name if task.name is not None else ''            
    #         if task.project is not None and task.project.name is not None:
    #             input_data["project_name"] = task.project.name
    notify_recipient_ids = list(set(notify_recipient_ids))
    changed_data = ''
    if request.method == 'PUT':
        notify_no = table_name + "_" + methods["PUT"]
        notify = db.session.query(Notify).filter(Notify.notify_no==notify_no).first()
        if notify is None: 
            return None      
        old_task = Task.query.get(instance_id)         
        for item in data:
            if item == 'name':
                new_val = data["name"] 
                if "code" in data:
                    new_val = new_val + " (" + data["code"] + ")"
                old_val = '' 
                if old_task is not None and old_task.name is not None:
                    old_val = old_task.name                
                if old_task.code is not None:
                    old_val = old_val + " (" + old_task.code + ")"
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Name', old_val=old_val, new_val=new_val)
            elif item == 'process_time' and data["process_time"] is not None:
                new_val = datetime.fromtimestamp(data["process_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                old_val = ''
                if old_task is not None and old_task.process_time is not None:
                    old_val = datetime.fromtimestamp(old_task.process_time,tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Process time', old_val=old_val, new_val=new_val)
            elif item == 'end_time' and data["end_time"] is not None:
                new_val = datetime.fromtimestamp(data["end_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                old_val = ''
                if old_task is not None and old_task.end_time is not None:
                    old_val = datetime.fromtimestamp(old_task.end_time,tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='End time', old_val=old_val, new_val=new_val)
            elif item == 'assignee_name':
                old_val = ''
                if old_task is not None and old_task.assignee_name is not None:
                    old_val = old_task.assignee_name
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Assignee', old_val=old_val, new_val=data["assignee_name"])
            elif item == 'status':
                new_val = ''
                old_val = ''                 
                if status_file is not None:
                    for status_ in status_file:
                        if status_["value"] == data["status"]:
                            new_val = status_["text"]
                        if old_task is not None and old_task.status is not None and status_["value"] == old_task.status:
                            old_val = status_["text"]
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Status', old_val=old_val, new_val=new_val)
            elif item == 'description':
                new_val = data["description"]                
                old_val = ''
                if old_task is not None and old_task.name is not None:
                    old_val = old_task.description
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Description', old_val=old_val, new_val=new_val)
        if table_template:
            temp_changed_data = Template(table_template).render(table_content=changed_data)
            changed_data = temp_changed_data
        # for item in data.items():
        #     if item[0] not in ['created_at', 'updated_at', 'name_for_search'] and type(item[1]) != dict and type(item[1]) != list:
        #         curr_data.append(item)      
        input_data["changed_data"] = changed_data
        input_data["link_detail"] = app.config['DOMAIN'] +'/#project_task/model?id='+instance_id+'&project_id='+ data["project_id"]
        for employee_id in notify_recipient_ids:
            if employee_id is None:
                continue            
            notify_user = NotifyUser()
            notify_user.notify_id = str(notify.id)
            notify_user.notify_no = notify.notify_no
            notify_user.notify_type = notify.notify_type         
            notify_user.title = notify.title + ": " + data["name"] + " (" + input_data["project_name"] + ")"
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
        for item in result:
            if item == 'name':
                new_val = result["name"] 
                if "code" in result:
                    new_val = new_val + " (" + result["code"] + ")"
                old_val = ''
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Name', old_val=old_val, new_val=new_val)
            elif item == 'process_time' and result["process_time"] is not None:
                new_val = datetime.fromtimestamp(result["process_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                old_val = ''
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Process time', old_val=old_val, new_val=new_val)
            elif item == 'end_time' and result["end_time"] is not None:
                new_val = datetime.fromtimestamp(result["end_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                old_val = ''
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='End time', old_val=old_val, new_val=new_val)
            elif item == 'assignee_name':
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Assignee', old_val='', new_val=result["assignee_name"])
            elif item == 'status':
                new_val = ''
                old_val = ''                
                if status_file is not None:
                    for status_ in status_file:
                        if status_["value"] == result["status"]:
                            new_val = status_["text"]
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Status', old_val=old_val, new_val=new_val)
            elif item == 'description':
                new_val = result["description"]                
                old_val = ''
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Description', old_val=old_val, new_val=new_val)
        if table_template:
            temp_changed_data = Template(table_template).render(table_content=changed_data)
            changed_data = temp_changed_data
        input_data["changed_data"] = changed_data
        input_data["link_detail"] = app.config['DOMAIN'] +'/#project_task/model?id='+ result["id"] +'&project_id='+ result["project_id"]

        for employee_id in notify_recipient_ids: 
            if employee_id is None:
                continue 
            notify_user = NotifyUser()
            notify_user.notify_id = str(notify.id)
            notify_user.notify_no = notify.notify_no
            notify_user.notify_type = notify.notify_type            
            notify_user.title = notify.title + ": " + result["name"] + " (" + input_data["project_name"] + ")"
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

    # elif request.method == 'DELETE':
    #     notify_no = table_name + "_" + methods["DELETE"]
    #     notify = db.session.query(Notify).filter(Notify.notify_no==notify_no).first()
    #     if notify is None: 
    #         return None   
    #     old_result = eval(Model.__name__).query.filter(eval(Model.__name__).id == instance_id).first()
    #     old_result_dict = to_dict(old_result)
                 
    #     for item in old_result_dict:
    #         if item == 'name':
    #             old_val = old_result_dict["name"] 
    #             if "code" in old_result_dict:
    #                 old_val = old_val + " (" + old_result_dict["code"] + ")"
    #             new_val = ''
    #             changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
    #                 td_elem, field='Name', old_val=old_val, new_val=new_val)
    #         elif item == 'process_time':
    #             old_val = datetime.fromtimestamp(old_result_dict["process_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
    #             new_val = ''
    #             changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
    #                 td_elem, field='Process time', old_val=old_val, new_val=new_val)
    #         elif item == 'end_time':
    #             old_val = datetime.fromtimestamp(old_result_dict["end_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
    #             new_val = ''
    #             changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
    #                 td_elem, field='End time', old_val=old_val, new_val=new_val)
    #         elif item == 'assignee_name':
    #             changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
    #                 td_elem, field='Assignee', old_val='', new_val=old_result_dict["assignee_name"])
    #         elif item == 'status':
    #             old_val = ''
    #             new_val = ''                
    #             if status_file is not None:
    #                 for status_ in status_file:
    #                     if status_["value"] == old_result_dict["status"]:
    #                         old_val = status_["text"]
    #             changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
    #                 td_elem, field='Status', old_val=old_val, new_val=new_val)
    #         elif item == 'description':
    #             old_val = old_result_dict["description"]                
    #             new_val = ''
    #             changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
    #                 td_elem, field='Description', old_val=old_val, new_val=new_val)
    #     if table_template:
    #         temp_changed_data = Template(table_template).render(table_content=changed_data)
    #         changed_data = temp_changed_data

    #     input_data["changed_data"] = changed_data

        # for employee_id in notify_recipient_ids:  
        #     if employee_id is None:
        #         continue                    
        #     notify_user = NotifyUser()
        #     notify_user.notify_id = str(notify.id)
        #     notify_user.notify_no = notify.notify_no
        #     notify_user.notify_type = notify.notify_type
        #     notify_user.title = notify.title + ": " + old_result.name + " (" + input_data["project_name"] + ")"
        #     notify_user.title_for_search = notify.title_for_search
        #     notify_user.plan_send_at = notify.plan_send_at
        #     notify_user.expired_at = notify.expired_at
        #     notify_user.tenant_id = notify.tenant_id            
        #     # notify_user.prev_data = prev_data

        #     employee = Employee.query.get(employee_id)
        #     if employee is None:
        #         continue
        #     notify_user.user_id = str(employee.id) 
        #     notify_user.user_phone = employee.work_phone_number
        #     notify_user.user_email = employee.email
            
        #     notify_user.content = Template(notify.content).render(**input_data)
        #     db.session.add(notify_user)
        #     db.session.flush()
    
    db.session.commit()

def filter_project_id(request=None, search_params=None, instance_id=None, **kw):
    print("filter_project_id")
    project_id = request.args.get("project_id", None)
    if project_id is None:
        return None
    if not "filters" in search_params: 
        search_params["filters"] = {}   
    if not "$and" in search_params["filters"]: 
        search_params["filters"]["$and"] = []
    search_params["filters"]["$and"].append({"project_id": {"$eq": project_id}})


apimanager.create_api(collection_name='task', model=Task,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func, require_model_project_access], GET_MANY=[auth_func,filter_tenant_id,filter_project_id,filter_project_records],
        POST=[auth_func, require_model_project_access, sanitize_task_payload, gen_name_for_search,auto_rearrange_task_ordinal,add_tenant_id,
            auto_gen_code_task,auto_gen_creator,preprocess_activity_log],
        PUT_SINGLE=[auth_func, require_model_project_access, sanitize_task_payload, gen_name_for_search,
            add_tenant_id,gen_task_notification,preprocess_activity_log], PUT_MANY=[deny_request],
        DELETE_MANY=[deny_request], DELETE_SINGLE=[deny_request]),
        postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt, pogetm_excel_export], POST=[format_data_assignee,gen_task_notification],
        PUT_SINGLE=[format_data_assignee,format_data_sub_task],  DELETE_SINGLE=[], DELETE_MANY=[]),)

## Remove api _selectize
# apimanager.create_api(collection_name='task_selectize', model=Task,
#     methods=['GET', 'POST', 'DELETE', 'PUT'],
#     url_prefix='/api/v1',
#     preprocess=dict(GET_SINGLE=[deny_request], 
#     GET_MANY=[auth_func,filter_tenant_id,filter_project_id], POST=[deny_request], 
#     PUT_SINGLE=[deny_request], PUT_MANY=[deny_request], 
#     DELETE_MANY=[deny_request], DELETE_SINGLE=[deny_request]),
#     postprocess=dict(GET_MANY=[]),
#     include_columns=["id", "name", "name_for_search", "code", "status"],
#     )
    


### generate task_comment notification (NotifyUser-notify_user) 
async def gen_task_comment_nottification(request=None, result=None, data=None, Model=None, instance_id=None, **kw):
    print("gen_task_comment_nottification====================================================")    
    tenant_id = cookie_tenant_id(request) 
    if tenant_id is None:    
        return None  
    table_name = Model.__table__.name
    if not table_name:     
        return None   
    if table_name!="task_comment":
        return None
    if not 'author_id' in result :       
        return None
    if 'author_id' in result and result['author_id'] is None:    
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
    
    from application.constant.changed_data import TABLE as table_template
    td_elem = '<td style="padding: .4em; border: 1px solid #bfbfbf;">'

    changed_data = ''
    if request.method == 'POST':
        notify_no = table_name + "_" + methods["POST"]
        notify = db.session.query(Notify).filter(Notify.notify_no==notify_no).first()
        if notify is None: 
            return None   
        input_data["task_name"] = ''
        if 'author_id' in result and result['author_id'] is not None:    
            notify_recipient_ids.append(result['author_id'])   
        if 'task' in result and result['task'] is not None:               
            if 'name' in result['task'] and result['task']['name'] is not None:
                input_data["task_name"] = result['task']['name']           
            if 'creator_employee_id' in result['task'] and result['task']['creator_employee_id'] is not None:
                notify_recipient_ids.append(result['task']['creator_employee_id'])                
            if 'assignee_id' in result['task'] and result['task']['assignee_id'] is not None:
                notify_recipient_ids.append(result['task']['assignee_id'])
            if 'report_to' in result['task'] and result['task']['report_to'] is not None:
                notify_recipient_ids.append(result['task']['report_to'])
            if 'members_incharge' in result['task'] and result['task']['members_incharge'] is not None:
                for member_incharge in result['task']['members_incharge']:      
                    notify_recipient_ids.append(member_incharge["id"])
            if 'project_id' in result['task'] and result['task']['project_id'] is not None:
                project_obj = Project.query.get(result['task']['project_id'])
                if project_obj is not None and project_obj.name is not None:
                    input_data["project_name"] = project_obj.name       
        
        notify_recipient_ids = list(set(notify_recipient_ids))
        if 'content' in result and result['content'] is not None:
            input_data["name"] = result['content']
        for item in result:
            if item == 'content':
                new_val = result["content"]                
                old_val = ''
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Content', old_val=old_val, new_val=new_val)
            elif item == 'published_at' and result["published_at"] is not None:
                new_val = datetime.fromtimestamp(result["published_at"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                old_val = ''
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Published at', old_val=old_val, new_val=new_val)
           
        if table_template:
            temp_changed_data = Template(table_template).render(table_content=changed_data)
            changed_data = temp_changed_data
        input_data["changed_data"] = changed_data
        input_data["link_detail"] = app.config['DOMAIN'] +'/#project_task/model?id='+ result["task_id"]
        
        for employee_id in notify_recipient_ids: 
            if employee_id is None:
                continue 
            notify_user = NotifyUser()
            notify_user.notify_id = str(notify.id)
            notify_user.notify_no = notify.notify_no
            notify_user.notify_type = notify.notify_type            
            notify_user.title = notify.title + ": " + input_data["name"] + " (" +\
                input_data["task_name"] + ")" + " (" + input_data["project_name"] + ")"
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

    db.session.commit()
    

def task_comment_add_tenant_id(request=None, data=None, Model=None, **kw):
    if data.get("tenant_id") is None:
        tenant_id = cookie_tenant_id(request)
        data['tenant_id'] = tenant_id

apimanager.create_api(collection_name='task_comment', model=TaskComment,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func, require_model_project_access], GET_MANY=[auth_func,filter_tenant_id,filter_project_records],
        POST=[auth_func,require_model_project_access,task_comment_add_tenant_id,pre_post_comment],
        PUT_SINGLE=[auth_func,require_model_project_access,task_comment_add_tenant_id],
        PUT_MANY=[deny_request], DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func,require_model_project_access]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[post_getm_comment],
        POST=[gen_task_comment_nottification]),
    )

apimanager.create_api(collection_name='task_comments_likes', model=TaskCommentLike,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func, require_model_project_access], GET_MANY=[auth_func,filter_tenant_id,filter_project_records],
        POST=[auth_func,require_model_project_access,add_tenant_id,gen_nottification],
        PUT_SINGLE=[auth_func,require_model_project_access,add_tenant_id,gen_nottification],
        PUT_MANY=[deny_request], DELETE_MANY=[deny_request], 
        DELETE_SINGLE=[auth_func,require_model_project_access,gen_nottification]),
    )


@app.route('/api/v1/task_comment_likes', methods=['POST'])
async def comment_likes(request):
    # if not check_content_json(request):
    #     return json({"error_message": "content type is not application-json", "error_code": "PARAM_ERROR"}, status=520)

    # user_token = request.headers.get("TOKEN-R-PUSER", None)
    # if user_token is None:
    #     return None
    # uid = redisdb.get("sessions:" + user_token)
    # currentUser = db.session.query(Employee).filter(Employee.id == uid.decode('utf8')).filter(Employee.deleted == False).first()
    # if (currentUser is  None):
    #     return json({"error_code": "Employee IS INVALID", "error_msg": "Employee không tồn tại!"}, status=520)
    # auth_func()
    
    data = request.json
    comment_id = data.get("comment_id",None)
    employee_id = data.get("employee_id",None)
    liked_status = data.get("liked_status",None)
    # print()
    if comment_id is None or employee_id is None:
        return json({"error_code": "DATA IS WRONG", "error_msg": "Dữ liệu chưa đúng!"}, status=520)
    comment = db.session.query(TaskComment).filter(TaskComment.id==comment_id).first()
    if comment is None:
        return json({"error_code": "COMMENT IS NONE", "error_msg": "Dữ liệu chưa đúng!"}, status=520)
    public_user = db.session.query(Employee).filter(Employee.id==employee_id).first()
    if public_user is None:
        return json({"error_code": "Employee IS NONE", "error_msg": "Dữ liệu chưa đúng!"}, status=520)
    comment_like = db.session.query(TaskCommentLike).filter(TaskCommentLike.comment_id==comment_id).\
        filter(TaskCommentLike.employee_id==employee_id).first()
    if comment_like is None:
        comment_like = TaskCommentLike()
        comment_like.created_at = time.time()
        comment_like.comment_id = comment_id
        comment_like.employee_id = employee_id
    if liked_status is not None:
        comment_like.liked_status = liked_status
    comment_like.updated_at = time.time()
    db.session.add(comment_like)
    db.session.commit()
    return json(to_dict(comment_like), status=200)

### generate work_log nottification (NotifyUser-notify_user) 
async def gen_work_log_nottification(request=None, result=None, data=None, Model=None, instance_id=None, **kw):
    tenant_id = cookie_tenant_id(request) 
    if tenant_id is None:    
        return None
    table_name = Model.__table__.name
    # TaskWorkLog
    if not table_name:     
        return None   
    if table_name!="task_work_log":
        return None
    if not 'author_id' in result :       
        return None
    if 'author_id' in result and result['author_id'] is None:    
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
    
    from application.constant.changed_data import TABLE as table_template
    td_elem = '<td style="padding: .4em; border: 1px solid #bfbfbf;">'

    changed_data = ''
    if request.method == 'POST':
        notify_no = table_name + "_" + methods["POST"]
        notify = db.session.query(Notify).filter(Notify.notify_no==notify_no).first()
        if notify is None: 
            return None   
        input_data["task_name"] = ''
        if 'author_id' in result and result['author_id'] is not None:    
            notify_recipient_ids.append(result['author_id'])   
        if 'task' in result and result['task'] is not None:               
            if 'name' in result['task'] and result['task']['name'] is not None:
                input_data["task_name"] = result['task']['name']    
            if 'creator_employee_id' in result['task'] and result['task']['creator_employee_id'] is not None:
                notify_recipient_ids.append(result['task']['creator_employee_id'])              
            if 'assignee_id' in result['task'] and result['task']['assignee_id'] is not None:
                notify_recipient_ids.append(result['task']['assignee_id'])
            if 'report_to' in result['task'] and result['task']['report_to'] is not None:
                notify_recipient_ids.append(result['task']['report_to'])
            if 'members_incharge' in result['task'] and result['task']['members_incharge'] is not None:
                for member_incharge in result['task']['members_incharge']:      
                    notify_recipient_ids.append(member_incharge["id"])
            if 'project_id' in result['task'] and result['task']['project_id'] is not None:
                project_obj = Project.query.get(result['task']['project_id'])
                if project_obj is not None and project_obj.name is not None:
                    input_data["project_name"] = project_obj.name       

        notify_recipient_ids = list(set(notify_recipient_ids))

        if 'content' in result and result['content'] is not None:
            input_data["name"] = result['content']
        for item in result:
            if item == 'content':
                new_val = result["content"]                
                old_val = ''
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Content', old_val=old_val, new_val=new_val)
            elif item == 'started_at' and result["started_at"] is not None:
                new_val = datetime.fromtimestamp(result["started_at"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                old_val = ''
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem,field='Started at', old_val=old_val, new_val=new_val)
                
        if table_template:
            temp_changed_data = Template(table_template).render(table_content=changed_data)
            changed_data = temp_changed_data
        input_data["changed_data"] = changed_data
        # input_data["link_detail"] = app.config['DOMAIN'] +'/#project_task/model?id='+ result["task_id"]
        input_data["link_detail"] = app.config['DOMAIN'] +'/#project_task/model?id='+ result["task_id"] + '&project_id='+ result["project_id"]
 
        for employee_id in notify_recipient_ids: 
            if employee_id is None:
                continue 
            notify_user = NotifyUser()
            notify_user.notify_id = str(notify.id)
            notify_user.notify_no = notify.notify_no
            notify_user.notify_type = notify.notify_type            
            notify_user.title = notify.title + ": " + input_data["name"] + " (" +\
                input_data["task_name"] + ")" + " (" + input_data["project_name"] + ")"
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

    db.session.commit()
    


async def pre_post_work_log(request=None, data=None, Model=None, **kw):
    print("pre_post_work_log===")


apimanager.create_api(collection_name='task_work_log', model=TaskWorkLog,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func, require_model_project_access],GET_MANY=[auth_func,filter_tenant_id,filter_project_records],
        POST=[auth_func,require_model_project_access,add_tenant_id,pre_post_work_log],
        PUT_SINGLE=[auth_func,require_model_project_access,add_tenant_id,pre_post_work_log],
        PUT_MANY=[deny_request], DELETE_MANY=[deny_request],
        DELETE_SINGLE=[auth_func,require_model_project_access]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[post_getm_comment],POST=[gen_work_log_nottification]),
    )

       
@app.route('/api/v1/task/fetch_data_assign_to_me', methods=["GET"])
async def task_fetch_data_assign_to_me(request):
    # uid = current_uid(request)
    # if uid is None:
    #     return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_message": "SESSION_EXPIRED", "error_code": "SESSION_EXPIRED"}, status=520)
    employee = db.session.query(Employee).filter(Employee.login_user_id==login_user_id).first()
    if employee is None: 
        return json({"error_message": "EMPLOYEE NOT FOUND", "error_code": "EMPLOYEE_NOT_FOUND"}, status=520)
    project_id = request.args.get("project_id", None)
    if project_id is None:
        return json({"error_message": "IS NOT PROJECT MEMBER", "error_code": "IS_NOT_PROJECT_MEMBER"}, status=520)
    ### Check project member
    project_member = db.session.query(ProjectEmployee).filter(ProjectEmployee.project_id==project_id).\
        filter(ProjectEmployee.employee_id==employee.id).first()
    if project_member is None:
        return json({"error_message": "IS NOT PROJECT MEMBER", "error_code": "IS_NOT_PROJECT_MEMBER"}, status=520)
    
    data = {}
    data["id"] = str(employee.id)
    data["name"] = employee.name
    data["name_for_search"] = employee.name_for_search
    data["employee_no"] = employee.employee_no

    return json(data, status=200)
     
@app.route('/api/v1/attachment/task/<task_id>/<attachment_id>', methods=["DELETE","GET"])
async def task_attachment(request,task_id=None,attachment_id=None):         
    if task_id is None:            
        return json({"error_message": "TASK ID IS MISSING", "error_code": "DATA_MISSING"}, status=520)
    if attachment_id is None:            
        return json({"error_message": "ATTACHMENT ID IS MISSING", "error_code": "DATA_MISSING"}, status=520)
    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_message": "SESSION_EXPIRED", "error_code": "SESSION_EXPIRED"}, status=520)
    task_ = db.session.query(Task).filter(Task.id==task_id).first()
    if task_ is None:            
        return json({"error_message": "Task doesn't exist", "error_code": "DATA_INVALID"}, status=520)
    project_id = str(task_.project_id) if task_.project_id is not None else None
    if project_id is None:     
        return json({"error_message": "Project id don't exist", "error_code": "DATA_INVALID"}, status=520)          
    attachments_ = copy.deepcopy(task_.attachments) if task_.attachments is not None else []
    if request.method == 'DELETE':  
        flag = False
        for attach in attachments_:
            if attach["id"] == attachment_id:
                await delete_file_minio(attach["url"])
                attachments_.remove(attach)
                print("attachments=====================",attachments_,len(attachments_))
                print("task_.attachments=====================",task_.attachments,len(task_.attachments))
                flag = True
                break
        if flag:    
            task_new = db.session.query(Task).filter(Task.id==task_id).first()
            task_new.attachments = attachments_                 
            db.session.flush() 
            db.session.commit()
            return json({}, status=200)  
        else:
            return json({"error_message": "Task attachments error", "error_code": "ERROR"}, status=520)
    if request.method == 'GET': 
        for attach in attachments_:
            if attach["id"] == attachment_id:
                try:    
                    # response = await request_sanic.respond()
                    # response_minio = minioClient.get_object(app.config['MINIO_BUCKET_NAME'], attach["url"])
                    # for chunk in response_minio:
                    #     await response.send(chunk)
                    # # Optionally, you can explicitly end the stream by calling:
                    # await response.eof()                
                    response = minioClient.get_object(app.config['MINIO_BUCKET_NAME'], attach["url"])
                    data = response.read()
                    fsroot = app.config['MINIO_STORED']                      
                    if not os.path.exists(fsroot):
                        os.makedirs(fsroot)
                    for filename in os.listdir(fsroot):
                        file_path = os.path.join(fsroot, filename)
                        try:
                            if os.path.isfile(file_path) or os.path.islink(file_path):
                                os.unlink(file_path)
                            elif os.path.isdir(file_path):
                                shutil.rmtree(file_path)
                        except Exception as e:
                            print('Failed to delete %s. Reason: %s' % (file_path, e))
                    file_path_ = fsroot + attach["name"]
                    with open(file_path_, 'wb') as fd:
                        fd.write(data)
                    return await file_stream(
                        file_path_,
                        chunk_size=1024000,
                        mime_type="application/metalink4+xml",
                        headers={
                            "Content-Disposition": f'Attachment; filename="{attach["name"]}"',
                            "Content-Type": "application/metalink4+xml",
                        },
                    )
                except Exception as err:
                    print(err)               
                return json({}, status=200) 

        return json({"error_message": "Task attachments error", "error_code": "ERROR"}, status=520)


@app.route('/api/v1/attachment/task_comment/<task_comment_id>/<attachment_id>', methods=["DELETE","GET"])
async def task_comment_attachment(request,task_comment_id=None,attachment_id=None):         
    if task_comment_id is None:            
        return json({"error_message": "TASK comment ID IS MISSING", "error_code": "DATA_MISSING"}, status=520)
    if attachment_id is None:            
        return json({"error_message": "ATTACHMENT ID IS MISSING", "error_code": "DATA_MISSING"}, status=520)
    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_message": "SESSION_EXPIRED", "error_code": "SESSION_EXPIRED"}, status=520)
    task_comment_ = db.session.query(TaskComment).filter(TaskComment.id==task_comment_id).first()
    if task_comment_ is None:            
        return json({"error_message": "Task comment doesn't exist", "error_code": "DATA_INVALID"}, status=520)
    # project_id =  str(task_comment_.project_id) if task_comment_.project_id is not None else None
    # if project_id is None:     
    #     return json({"error_message": "Project id don't exist", "error_code": "DATA_INVALID"}, status=520)          
    attachments_ = copy.deepcopy(task_comment_.attachments) if task_comment_.attachments is not None else []
    if request.method == 'DELETE':  
        flag = False
        for attach in attachments_:
            if attach["id"] == attachment_id:
                await delete_file_minio(attach["url"])
                attachments_.remove(attach)
                flag = True
                break
        if flag:    
            task_comment_new = db.session.query(TaskComment).filter(TaskComment.id==task_comment_id).first()
            task_comment_new.attachments = attachments_                 
            db.session.flush() 
            db.session.commit()
            return json({}, status=200)  
        else:
            return json({"error_message": "Task attachments error", "error_code": "ERROR"}, status=520)
    if request.method == 'GET': 
        for attach in attachments_:
            if attach["id"] == attachment_id:
                try:                    
                    response = minioClient.get_object(app.config['MINIO_BUCKET_NAME'], attach["url"])
                    data = response.read()
                    fsroot = app.config['MINIO_STORED']                      
                    if not os.path.exists(fsroot):
                        os.makedirs(fsroot)
                    for filename in os.listdir(fsroot):
                        file_path = os.path.join(fsroot, filename)
                        try:
                            if os.path.isfile(file_path) or os.path.islink(file_path):
                                os.unlink(file_path)
                            elif os.path.isdir(file_path):
                                shutil.rmtree(file_path)
                        except Exception as e:
                            print('Failed to delete %s. Reason: %s' % (file_path, e))
                    file_path_ = fsroot + attach["name"]
                    with open(file_path_, 'wb') as fd:
                        fd.write(data)
                    return await file_stream(
                        file_path_, chunk_size=1024000, mime_type="application/metalink4+xml",
                        headers={
                            "Content-Disposition": f'Attachment; filename="{attach["name"]}"',
                            "Content-Type": "application/metalink4+xml",
                        },
                    )
                except Exception as err:
                    print(err)               
                return json({}, status=200) 

        return json({"error_message": "Task attachments error", "error_code": "ERROR"}, status=520)     


### Change position (ordinal) task in back log and sprint
@app.route('/api/v1/back_log/task/change_position', methods=['POST'])
async def change_task_position(request):
    data = request.json    
    project_id = data.get("project_id", None)
    sprint_id = data.get("sprint_id", None)
    task_id = data.get("task_id", None)
    action = data.get("action", None)
    tasks_ord = data.get("tasks_ord", [])
    # sub_tasks_ord = data.get("sub_tasks_ord", []) 
    # now_time = floor(time.time())   
    # if (task_id is None) or (action is None) or (project_id is None):    
    #     return json({"error_code": "ERROR", "error_message": "error"}, status=520)
    ### Rearrange
    # new_ordinal = 0
    for task_item in tasks_ord:
        if task_item["task_id"] is not None:
            the_task = Task.query.get(task_item["task_id"])
            if the_task is not None:
                if task_item["ordinal"] is not None:
                    the_task.ordinal = task_item["ordinal"]
                if task_item["sub_ordinal"] is not None:
                    the_task.sub_ordinal = task_item["sub_ordinal"]
                db.session.flush() 
                for sub_task in db.session.query(Task).filter(Task.parent_task_id==task_item["task_id"]).all():
                    sub_task.ordinal = task_item["ordinal"]
                    db.session.flush() 
    db.session.commit()

    return json({"task_id": task_id}, status=200)


    # name,   
    # name_for_search,    description,   
    # creator_user_id,    creator_employee_id,    creator_name,
    # report_to_id,    report_to_name,
    # claim_time,
    # start_time,    end_time, 
    # status,    
    # amount,    currency_id,    currency_no,
    # exchange_rate,    claim_amount,    claim_currency_id,    claim_currency_no,
    # acceptance_status,    approve_time,    reject_time,    reject_reason,    attachments,

### generate expense_claim notification (NotifyUser-notify_user) 
async def gen_expense_claim_nottification(request=None, result=None, data=None, Model=None, instance_id=None, **kw):
    print("gen_expense_claim_notification====================================================")  
    tenant_id = cookie_tenant_id(request) 
    print("tenant_id====================================================",tenant_id)  
    if tenant_id is None:    
        return None
    table_name = Model.__table__.name
    if not table_name:     
        return None   
    if table_name != "expense_claim":
        return None
        # return json({"error_code": "DATA_INVALID", "error_message": "Table name is missing"}, status=520)
    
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
 
    from application.constant.changed_data import TABLE as table_template
    td_elem = '<td style="padding: .4em; border: 1px solid #bfbfbf;">'

    changed_data = ''
    if request.method == 'PUT':
        notify_no = table_name + "_" + methods["PUT"]
        notify = db.session.query(Notify).filter(Notify.notify_no==notify_no).first()
        if notify is None: 
            return None      
     
        if 'creator_user_id' in data and data['creator_user_id'] is not None:
            notify_recipient_ids.append(data['creator_user_id'])
        if 'report_to_id' in data and data['report_to_id'] is not None:
            notify_recipient_ids.append(data['report_to_id'])
        input_data["task_name"] = ''    
        if 'task' in result and result['task'] is not None:               
            if 'name' in result['task'] and result['task']['name'] is not None:
                input_data["task_name"] = result['task']['name']    
            if 'creator_employee_id' in result['task'] and result['task']['creator_employee_id'] is not None:
                notify_recipient_ids.append(result['task']['creator_employee_id'])              
            if 'assignee_id' in result['task'] and result['task']['assignee_id'] is not None:
                notify_recipient_ids.append(result['task']['assignee_id'])
            if 'report_to' in result['task'] and result['task']['report_to'] is not None:
                notify_recipient_ids.append(result['task']['report_to'])
            if 'members_incharge' in result['task'] and result['task']['members_incharge'] is not None:
                for member_incharge in result['task']['members_incharge']:      
                    notify_recipient_ids.append(member_incharge["id"])  

        if 'name' in data and data['name'] is not None:
            input_data["name"] = data['name']        
        if 'project' in data and data['project'] is not None and data['project']['name'] is not None:
            input_data["project_name"] = data['project']['name']

        notify_recipient_ids = list(set(notify_recipient_ids))  
        old_expense_claim = ExpenseClaim.query.get(instance_id)         
        for item in data:
            if item == 'name':
                new_val = data["name"]               
                old_val = '' 
                if old_expense_claim is not None and old_expense_claim.name is not None:
                    old_val = old_expense_claim.name       
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Name', old_val=old_val, new_val=new_val)
            elif item == 'claim_time' and data["claim_time"] is not None:
                new_val = datetime.fromtimestamp(data["claim_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                old_val = ''
                if old_expense_claim is not None and old_expense_claim.claim_time is not None:
                    old_val = datetime.fromtimestamp(old_expense_claim.claim_time,tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Claim time', old_val=old_val, new_val=new_val)
            elif item == 'start_time' and data["start_time"] is not None:
                new_val = datetime.fromtimestamp(data["start_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                old_val = ''
                if old_expense_claim is not None and old_expense_claim.start_time is not None:
                    old_val = datetime.fromtimestamp(old_expense_claim.start_time,tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Start time', old_val=old_val, new_val=new_val)
            elif item == 'end_time' and data["end_time"] is not None:
                new_val = datetime.fromtimestamp(data["end_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                old_val = ''
                if old_expense_claim is not None and old_expense_claim.end_time is not None:
                    old_val = datetime.fromtimestamp(old_expense_claim.end_time,tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='End time', old_val=old_val, new_val=new_val)
            elif item == 'amount':
                old_val = ''
                if old_expense_claim is not None and old_expense_claim.amount is not None:
                    old_val = old_expense_claim.amount
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Amount', old_val=old_val, new_val=data["amount"])
            elif item == 'currency_no':
                old_val = ''
                if old_expense_claim is not None and old_expense_claim.currency_no is not None:
                    old_val = old_expense_claim.currency_no
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Currency no', old_val=old_val, new_val=data["currency_no"])
            elif item == 'description':
                new_val = data["description"]                
                old_val = ''
                if old_expense_claim is not None and old_expense_claim.name is not None:
                    old_val = old_expense_claim.description
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Description', old_val=old_val, new_val=new_val)
        if table_template:
            temp_changed_data = Template(table_template).render(table_content=changed_data)
            changed_data = temp_changed_data
  
        input_data["changed_data"] = changed_data
        input_data["link_detail"] = app.config['DOMAIN'] +'/#project_task/model?id='+instance_id+'&project_id='+ data["project_id"]
        for employee_id in notify_recipient_ids:
            if employee_id is None:
                continue            
            notify_user = NotifyUser()
            notify_user.notify_id = str(notify.id)
            notify_user.notify_no = notify.notify_no
            notify_user.notify_type = notify.notify_type                 
            notify_user.title = notify.title + ": " + input_data["name"] + " (" +\
                input_data["task_name"] + ")" + " (" + input_data["project_name"] + ")"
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
        input_data["task_name"] = ''
        if 'author_id' in result and result['author_id'] is not None:    
            notify_recipient_ids.append(result['author_id'])   
        if 'task' in result and result['task'] is not None:               
            if 'name' in result['task'] and result['task']['name'] is not None:
                input_data["task_name"] = result['task']['name']    
            if 'creator_employee_id' in result['task'] and result['task']['creator_employee_id'] is not None:
                notify_recipient_ids.append(result['task']['creator_employee_id'])              
            if 'assignee_id' in result['task'] and result['task']['assignee_id'] is not None:
                notify_recipient_ids.append(result['task']['assignee_id'])
            if 'report_to' in result['task'] and result['task']['report_to'] is not None:
                notify_recipient_ids.append(result['task']['report_to'])
            if 'members_incharge' in result['task'] and result['task']['members_incharge'] is not None:
                for member_incharge in result['task']['members_incharge']:      
                    notify_recipient_ids.append(member_incharge["id"])     

        if 'name' in result and result['name'] is not None:
            input_data["name"] = result['name']        
        if 'project' in result and result['project'] is not None:               
            if 'name' in result['project'] and result['project']['name'] is not None:
                input_data["project_name"] = result['project']['name']       

        notify_recipient_ids = list(set(notify_recipient_ids))
        old_val = '' 
        for item in result: 
            if item == 'name':
                new_val = result["name"]                
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Name', old_val=old_val, new_val=new_val)
            elif item == 'claim_time' and result["claim_time"] is not None:
                new_val = datetime.fromtimestamp(result["claim_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Claim time', old_val=old_val, new_val=new_val)
            elif item == 'start_time' and result["start_time"] is not None:
                new_val = datetime.fromtimestamp(result["start_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Start time', old_val=old_val, new_val=new_val)
            elif item == 'end_time' and result["end_time"] is not None:
                new_val = datetime.fromtimestamp(result["end_time"],tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M')
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='End time', old_val=old_val, new_val=new_val)
            elif item == 'amount':
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Amount', old_val=old_val, new_val=result["amount"])
            elif item == 'currency_no':
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Currency no', old_val=old_val, new_val=result["currency_no"])
            elif item == 'description':
                new_val = result["description"]                
                changed_data = changed_data + '<tr>{0}{field}</td>{0}{old_val}</td>{0}{new_val}</td></tr>'.format(
                    td_elem, field='Description', old_val=old_val, new_val=new_val)
        if table_template:
            temp_changed_data = Template(table_template).render(table_content=changed_data)
            changed_data = temp_changed_data
        input_data["changed_data"] = changed_data
        input_data["link_detail"] = app.config['DOMAIN'] +'/#project_task/model?id='+ result["id"] +'&project_id='+ result["project_id"]

        for employee_id in notify_recipient_ids: 
            if employee_id is None:
                continue 
            notify_user = NotifyUser()
            notify_user.notify_id = str(notify.id)
            notify_user.notify_no = notify.notify_no
            notify_user.notify_type = notify.notify_type    
            notify_user.title = notify.title + ": " + input_data["name"] + " (" +\
                input_data["task_name"] + ")" + " (" + input_data["project_name"] + ")"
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
    db.session.commit()


async def pre_post_expense_claim(request=None, data=None, Model=None, **kw):
    print("pre_post_expense_claim====")
    if data["status"] == 2 or data["status"] == 3:
        return json({"error_code": "DATA_INVALID", "error_message": "This document is non-editable and non-deletable"}, status=520)
    # cookie = request.headers.get("Cookie",None).split("; ")
    # login_user_id = cookie_current_uid(request)
    # if login_user_id is not None:
    #     employee = db.session.query(Employee).filter(Employee.login_user_id==login_user_id).first()
    #     if employee is not None: 
    #         data["author_id"] = employee.id
    #     print("user_id=========================",login_user_id)

apimanager.create_api(collection_name='expense_claim', model=ExpenseClaim,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func],GET_MANY=[auth_func,filter_tenant_id],
        POST=[auth_func,add_tenant_id,pre_post_expense_claim], 
        PUT_SINGLE=[auth_func,add_tenant_id,pre_post_expense_claim,gen_expense_claim_nottification],
        PUT_MANY=[deny_request], DELETE_MANY=[deny_request],
        DELETE_SINGLE=[auth_func,gen_nottification]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt],
        POST=[gen_expense_claim_nottification], ),
    )


@app.route('/api/v1/attachment/expense_claim/<expense_claim_id>/<attachment_id>', methods=["DELETE","GET"])
async def expense_claim_attachment(request,expense_claim_id=None,attachment_id=None):         
    if expense_claim_id is None:            
        return json({"error_message": "EXPENSE CLAIM ID IS MISSING", "error_code": "DATA_MISSING"}, status=520)
    if attachment_id is None:            
        return json({"error_message": "ATTACHMENT ID IS MISSING", "error_code": "DATA_MISSING"}, status=520)
    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_message": "SESSION_EXPIRED", "error_code": "SESSION_EXPIRED"}, status=520)
    expense_claim_ = db.session.query(ExpenseClaim).filter(ExpenseClaim.id==expense_claim_id).first()
    if expense_claim_ is None:            
        return json({"error_message": "Expense claim doesn't exist", "error_code": "DATA_INVALID"}, status=520)
    # project_id =  str(expense_claim_.project_id) if expense_claim_.project_id is not None else None
    # if project_id is None:     
    #     return json({"error_message": "Project id don't exist", "error_code": "DATA_INVALID"}, status=520)          
    attachments_ = copy.deepcopy(expense_claim_.attachments) if expense_claim_.attachments is not None else []
    if request.method == 'DELETE':  
        flag = False
        for attach in attachments_:
            if attach["id"] == attachment_id:
                await delete_file_minio(attach["url"])
                attachments_.remove(attach)
                flag = True
                break
        if flag:    
            expense_claim_new = db.session.query(ExpenseClaim).filter(ExpenseClaim.id==expense_claim_id).first()
            expense_claim_new.attachments = attachments_                 
            db.session.flush() 
            db.session.commit()
            return json({}, status=200)  
        else:
            return json({"error_message": "Task attachments error", "error_code": "ERROR"}, status=520)
    if request.method == 'GET': 
        for attach in attachments_:
            if attach["id"] == attachment_id:
                try:                    
                    response = minioClient.get_object(app.config['MINIO_BUCKET_NAME'], attach["url"])
                    data = response.read()
                    fsroot = app.config['MINIO_STORED']                      
                    if not os.path.exists(fsroot):
                        os.makedirs(fsroot)
                    for filename in os.listdir(fsroot):
                        file_path = os.path.join(fsroot, filename)
                        try:
                            if os.path.isfile(file_path) or os.path.islink(file_path):
                                os.unlink(file_path)
                            elif os.path.isdir(file_path):
                                shutil.rmtree(file_path)
                        except Exception as e:
                            print('Failed to delete %s. Reason: %s' % (file_path, e))
                    file_path_ = fsroot + attach["name"]
                    with open(file_path_, 'wb') as fd:
                        fd.write(data)
                    return await file_stream(
                        file_path_, chunk_size=1024000, mime_type="application/metalink4+xml",
                        headers={
                            "Content-Disposition": f'Attachment; filename="{attach["name"]}"',
                            "Content-Type": "application/metalink4+xml",
                        },
                    )
                except Exception as err:
                    print(err)               
                return json({}, status=200) 

        return json({"error_message": "Task attachments error", "error_code": "ERROR"}, status=520)     


@app.route('/api/v1/task/bulk_delete', methods=['POST'])
async def bulk_delete_tasks(request):
    """Bulk delete selected or all tasks (Admin only), cleaning related assignment/comment/worklog rows."""
    from application.controllers.api_employee import _get_session_user
    sess_user = _get_session_user(request)
    if sess_user and sess_user.get("role") and sess_user.get("role") != "admin":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Chỉ Quản trị viên mới có quyền xóa hàng loạt công việc."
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
        target_ids = [str(r[0]) for r in db.session.query(Task.id).filter(Task.deleted == False).all()]
    else:
        target_ids = list(dict.fromkeys(str(i).strip() for i in raw_ids if i))

    if not target_ids:
        return json({"error_code": 0, "deleted_count": 0})

    deleted_count = 0
    chunk_size = 500
    for idx in range(0, len(target_ids), chunk_size):
        chunk = target_ids[idx:idx + chunk_size]
        db.session.query(TasksEmployees).filter(TasksEmployees.task_uid.in_(chunk)).delete(synchronize_session=False)
        db.session.query(TaskComment).filter(TaskComment.task_id.in_(chunk)).delete(synchronize_session=False)
        db.session.query(TaskWorkLog).filter(TaskWorkLog.task_id.in_(chunk)).delete(synchronize_session=False)
        db.session.query(Task).filter(Task.parent_task_id.in_(chunk)).update({Task.parent_task_id: None}, synchronize_session=False)
        deleted_count += db.session.query(Task).filter(Task.id.in_(chunk)).delete(synchronize_session=False)

    db.session.commit()
    if deleted_count:
        record_activity_log(
            request=request,
            action='DELETE',
            subject='Task',
            summary=f"Xóa hàng loạt {deleted_count} công việc",
            content={'deleted_count': int(deleted_count), 'task_ids': target_ids[:30]},
        )
    return json({"error_code": 0, "deleted_count": int(deleted_count)})
