import os
from application.models.model_category import *
from application.models.model_manage import *
from application.models.models import *
# from gatco_apimanager.views.sqlalchemy.helpers import to_dict
from gatco_restapi.helpers import to_dict
from application.extensions import apimanager
# from application.controllers.helpers.helper_common import (current_user, default_uuid, current_uid, postprocess_gen_stt)
from application.controllers.helpers.helper_common import (deny_request,data_validation,
        gen_name_for_search,add_tenant_id,postprocess_gen_stt,
        cookie_current_uid,filter_tenant_id,cookie_tenant_id)
from application.controllers.export_excel  import category_export_excel
from application.controllers.api_common import (auth_func,auth_func_admin,pogetm_excel_export,
        gen_nottification)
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

# def auth_func(request = None, **kw):  
#     login_user_id = cookie_current_uid(request)
#     if login_user_id is None:
#         return json({"error_code": "PERMISSION_DENY", "error_message":"Permission deny"}, status=520)
    
# def auth_func_admin(request=None, **kw):
#     pass

# ### generate nottification (NotifyUser-notify_user) 
# async def gen_nottification(request=None, result=None, data=None, Model=None, instance_id=None, **kw):
#     print("gen_nottification==================================================================")


### ProjectType
apimanager.create_api(collection_name='project_type', model=ProjectType,
                methods=['GET', 'POST', 'DELETE', 'PUT'],
                url_prefix='/api/v1',
                preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
                        POST=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification],
                        PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification], PUT_MANY=[deny_request], 
                        DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func,gen_nottification]),
                postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
                        PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)


### ProjectLevel
apimanager.create_api(collection_name='project_level', model=ProjectLevel,
                methods=['GET', 'POST', 'DELETE', 'PUT'],
                url_prefix='/api/v1',
                preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
                        POST=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification],
                        PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification], PUT_MANY=[deny_request], 
                        DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func,gen_nottification]),
                postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
                        PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)
### ProjectProcessTemplate
apimanager.create_api(collection_name='project_process_template', model=ProjectProcessTemplate,
                methods=['GET', 'POST', 'DELETE', 'PUT'],
                url_prefix='/api/v1',
                preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
                        POST=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification],
                        PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification], PUT_MANY=[deny_request], 
                        DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func,gen_nottification]),
                postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
                        PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)
### ProcessStep
apimanager.create_api(collection_name='process_step', model=ProcessStep,
                methods=['GET', 'POST', 'DELETE', 'PUT'],
                url_prefix='/api/v1',
                preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
                        POST=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification],
                        PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification], PUT_MANY=[deny_request], 
                        DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func,gen_nottification]),
                postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
                        PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

### ProjectRole
apimanager.create_api(collection_name='project_role', model=ProjectRole,
                methods=['GET', 'POST', 'DELETE', 'PUT'],
                url_prefix='/api/v1',
                preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
                        POST=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification],
                        PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification], PUT_MANY=[deny_request], 
                        
                        DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func,gen_nottification]),
                postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
                        PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)


def create_project_process_step_by_project_id_and_project_process_template_id(project_id = None, 
    project_process_template_id = None):
    if project_id is None or project_process_template_id is None:
        return json({"error_code": "DATA_INVALID", "error_message": "Thiếu thông tin id"}, status=520)
    project = db.session.query(Project).filter(Project.id == project_id).first()
    if project is None:
        return json({"error_code": "DATA_INVALID", "error_message": "Thiếu thông tin dự án"}, status=520)

    project_template = db.session.query(ProjectProcessTemplate).filter(ProjectProcessTemplate.id == 
        project_process_template_id).first()
    if project_template is None:
        return json({"error_code": "DATA_INVALID", "error_message": "Thiếu thông tin dự án"}, status=520)
    count_project_process_step_exist = db.session.query(ProjectProcessStep).filter(ProjectProcessStep.project_id == 
        project_id).count()
    if count_project_process_step_exist > 0:
        return json({"error_code": "DATA_EXIST", "error_message": "Quy trình dự án đã tồn tại, vui lòng xóa hết quy trình cũ"}, status=520)
    parent_project_process_step_id = {}
    for process_step in project_template.process_steps:
        if process_step.parent_process_step_id is not None:
            continue
        project_process_step = ProjectProcessStep()
        project_process_step.project_id = project_id
        project_process_step.code = process_step.code
        project_process_step.name = process_step.name
        project_process_step.name_for_search = process_step.name_for_search

        project_process_step.creator_id  = process_step.creator_id 
        project_process_step.assignee_id  = process_step.assignee_id 
        project_process_step.verifier_id  = process_step.verifier_id 
        project_process_step.tags  = process_step.tags 
        project_process_step.priority  = process_step.priority 
        project_process_step.status  = process_step.status 
        project_process_step.type = process_step.type
        project_process_step.ordinal = process_step.ordinal

        project_process_step.link_issue = process_step.link_issue
        project_process_step.original_estimate = process_step.original_estimate
        project_process_step.start_time = process_step.start_time
        project_process_step.end_time = process_step.end_time
        project_process_step.in_progress_time = process_step.in_progress_time
        project_process_step.done_time = process_step.done_time
        project_process_step.rating = process_step.rating
        project_process_step.description = process_step.description
        project_process_step.active = process_step.active
        project_process_step.in_diagram = process_step.in_diagram
        db.session.add(project_process_step) 
        db.session.flush() 
        parent_project_process_step_id[str(process_step.id)] = str(project_process_step.id)

    for process_step in project_template.process_steps:
        if process_step.parent_process_step_id is None:
            continue
        project_process_step = ProjectProcessStep()
        project_process_step.project_id = project_id
        project_process_step.code = process_step.code
        project_process_step.name = process_step.name
        project_process_step.name_for_search = process_step.name_for_search
        project_process_step.parent_project_process_step_id = \
            parent_project_process_step_id[str(process_step.parent_process_step_id)]
        project_process_step.creator_id  = process_step.creator_id 
        project_process_step.assignee_id  = process_step.assignee_id 
        project_process_step.verifier_id  = process_step.verifier_id 
        project_process_step.tags  = process_step.tags 
        project_process_step.priority  = process_step.priority 
        project_process_step.status  = process_step.status 
        project_process_step.type = process_step.type
        project_process_step.ordinal = process_step.ordinal
        project_process_step.link_issue = process_step.link_issue
        project_process_step.original_estimate = process_step.original_estimate
        project_process_step.start_time = process_step.start_time
        project_process_step.end_time = process_step.end_time
        project_process_step.in_progress_time = process_step.in_progress_time
        project_process_step.done_time = process_step.done_time
        project_process_step.rating = process_step.rating
        project_process_step.description = process_step.description
        project_process_step.active = process_step.active
        project_process_step.in_diagram = process_step.in_diagram
        db.session.add(project_process_step) 
        db.session.flush() 
    db.session.commit() 
    print("generate success!!!")
    return json({}, status=200)


@app.route('/api/v1/create_project_process_step_by_process_template', methods=["POST"])
async def create_project_process_step_by_process_template(request, user_id = None):
    print('create_project_process_step_by_process_template=========================')
    # uid = current_uid(request)
    # if uid is None:
    #     return json({"error_code": "SESSION_EXPIRED", "error_msg": "Hết phiên làm việc, vui lòng đăng nhập lại!"}, status=520)
    # if not check_role_or(uid,['admin','system_admin']):
    #     return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)
    param = request.json
    project_id = param.get("project_id", None)
    project_process_template_id = param.get("project_process_template_id", None)
    response_val = create_project_process_step_by_project_id_and_project_process_template_id(project_id,
        project_process_template_id)
    return response_val

### LeaveType
apimanager.create_api(collection_name='leave_type', model=LeaveType,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
                POST=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification],
                PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification], PUT_MANY=[deny_request],          
                DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func,gen_nottification]),
        postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
                PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)


### LeaveRequest
apimanager.create_api(collection_name='leave_request', model=LeaveRequest,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
                POST=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification],
                PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification], PUT_MANY=[deny_request], 
                DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func,gen_nottification]),
        postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
                PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

### LeaveBalance
apimanager.create_api(collection_name='leave_balance', model=LeaveBalance,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func, gen_name_for_search,add_tenant_id],
            PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

# leave/summary/data
@app.route('/api/v1/leave/summary/data', methods=["GET"])
async def leave_summary_data(request, user_id = None):
    print('leave_summary_data=========================')
    # uid = current_uid(request)
    # if uid is None:
    #     return json({"error_code": "SESSION_EXPIRED", "error_msg": "Hết phiên làm việc, vui lòng đăng nhập lại!"}, status=520)
    # if not check_role_or(uid,['admin','system_admin']):
    #     return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)
    # project_id = request.args.get('project_id',None)
    ret_val = []
    tenant_id = cookie_tenant_id(request)
    login_user_id = cookie_current_uid(request)
    if login_user_id is not None:
        employee = db.session.query(Employee).filter(Employee.login_user_id==login_user_id).first()
        if employee is None: 
            return json(ret_val, status=520)
        for data in db.session.query(LeaveRequest).filter(LeaveRequest.employee_id==employee.id).\
            filter(LeaveRequest.tenant_id==tenant_id).all():
            obj = to_dict(data)
            obj["booked"] = len(data.leave_details)
            ret_val.append(obj)
    return json(ret_val, status=200)

def filter_collection_project_id(request=None, search_params=None, Model=None, **kw):
    project_id = request.args.get('project_id',None)
    if project_id is None:
        return None
    if not "filters" in search_params:
        search_params["filters"] = {}
    if not "$and" in search_params["filters"]:
        search_params["filters"]["$and"] = []
    search_params["filters"]["$and"].append({"project_id": {"$eq": project_id}})

### Component
apimanager.create_api(collection_name='component', model=Component,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id,filter_collection_project_id],            
                POST=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification],
                PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification], PUT_MANY=[deny_request],   
                DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func,gen_nottification]),
        postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
                PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)


### Epic
apimanager.create_api(collection_name='epic', model=Epic,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id,filter_collection_project_id],   
                POST=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification],
                PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification], PUT_MANY=[deny_request],             
                DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func,gen_nottification]),
        postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
                PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

### Sprint
apimanager.create_api(collection_name='sprint', model=Sprint,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id,filter_collection_project_id], 
                POST=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification],
                PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id,gen_nottification], PUT_MANY=[deny_request], 
                DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func,gen_nottification]),
        postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
                PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)


@app.route('/api/v1/complete_sprint', methods=["GET","POST"]) 
async def complete_sprint(request):
    # uid = current_uid(request)
    # if uid is None:
    #     return json({"error_code": "SESSION_EXPIRED", "error_msg": "Hết phiên làm việc, vui lòng đăng nhập lại!"}, status=520)
    # if not check_role_or(uid,['admin','system_admin']):
    #     return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)
    data_post = request.json
    sprint_id = data_post.get("sprint_id",None)
    move_to_sprint_id = data_post.get("move_to_sprint_id",None)    
    ret_val = []
    tenant_id = cookie_tenant_id(request)
    # login_user_id = cookie_current_uid(request)
    if sprint_id is None or tenant_id is None:
        return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)

    sprint = db.session.query(Sprint).filter(Sprint.id==sprint_id).filter(Sprint.tenant_id==tenant_id).first()
    if sprint is None: 
        return json({"error_code": "SPRINT_NOT_FOUND", "error_message":"SPRINT NOT FOUND"}, status=520)
    sprint.status="completed"    
    sprint.complete_time=floor(time.time())
    db.session.flush()
    if move_to_sprint_id==sprint_id or move_to_sprint_id=="back_log":
        move_to_sprint_id = None
    for task in db.session.query(Task).filter(Task.sprint_id == sprint_id).\
        filter(Task.tenant_id==tenant_id).filter(Task.status!=6).all():        
        task.sprint_id=move_to_sprint_id
        db.session.flush()
    db.session.commit()
    return json(ret_val, status=200)

### Notify
apimanager.create_api(collection_name='notify', model=Notify,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func, gen_name_for_search,add_tenant_id],
            PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[deny_request]),
        postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)


@app.route('/api/v1/gen_notify_template', methods=["GET"])
async def gen_notify_template(request, user_id = None):
    tenant_id = cookie_tenant_id(request)
    if tenant_id is None:
        return json({"error_code": "TENANT_ID_MISSED", "error_message":"Tenant id is missing"}, status=520)

    print('gen_notify_template=======================================',tenant_id)
    gen_notify_template_uid = redisdb.get("gen_notify_template"+tenant_id)
    if gen_notify_template_uid is not None:
        return json({"error_code": "IN_PROGRESS", "error_message":"The process is in progress"}, status=520)
    current_uid = cookie_current_uid(request)
    if current_uid is None:
        return json({"error_code": "SESSION_EXPIRED", "error_msg": "Hết phiên làm việc, vui lòng đăng nhập lại!"}, status=520)
    # if not check_role_or(uid,['dieu_phoi_vien', 'admin']):
    #     return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)
    
    p = redisdb.pipeline()
    p.set("gen_notify_template"+tenant_id,current_uid)
    p.expire("gen_notify_template"+tenant_id,600)
    p.execute()
    
    notify_content = ''
    CONSTANT_ROOT = app.config['CONSTANT_ROOT']
    FILE_NAME = "notify_email.json"

    if not os.path.exists(CONSTANT_ROOT):
        os.makedirs(CONSTANT_ROOT)
    file_path = os.path.join(CONSTANT_ROOT, FILE_NAME)

    if os.path.exists(file_path):
        with open(file_path, 'r') as outfile:
            file_data = json_lib.load(outfile)
            if "notify_content" in file_data: 
                notify_content = file_data["notify_content"]   
    
    METHODS_FILE_NAME = "methods.json"
    methods_file_path = os.path.join(CONSTANT_ROOT, METHODS_FILE_NAME)
    methods = {"POST": "create", "PUT": "edit", "DELETE": "delete"}
    if os.path.exists(methods_file_path):
        with open(methods_file_path, 'r') as outfile:
            methods = json_lib.load(outfile) 
        
    for cls in [cls for cls in db.Model._decl_class_registry.values() if isinstance(cls, type) and issubclass(cls, db.Model)]:
        # class_name = cls.__name__
        table_name = cls.__table__.name

        if not table_name:
            continue
        for method, method_text in methods.items():
            notify_no = table_name + "_" + method_text
            notify_title = notify_no.replace("_"," ").title()
            notify_item =  db.session.query(Notify).filter(Notify.notify_no==notify_no).\
                filter(Notify.tenant_id==tenant_id).first()
            if notify_item is not None:
                continue
            notify_ = Notify(tenant_id=tenant_id,notify_no=notify_no,notify_type="email",title=notify_title,
                title_for_search=notify_title,content=notify_content)
            notify_.plan_send_at = floor(time.time())
            notify_.expired_at = floor(time.time())
            db.session.add(notify_)
            db.session.flush()
    db.session.commit()

    return json({}, status=200)


@app.route('/api/v1/list_notify_no', methods=["GET"])
async def list_notify_no(request):    
    nums_results = int(request.args.get("nums_results", "10"))
    search_query = request.args.get("search_query", None)    
    result = {}
    result["objects"] = []
     
    CONSTANT_ROOT = app.config['CONSTANT_ROOT']
    if not os.path.exists(CONSTANT_ROOT):
        os.makedirs(CONSTANT_ROOT)
    METHODS_FILE_NAME = "methods.json"
    methods_file_path = os.path.join(CONSTANT_ROOT, METHODS_FILE_NAME)
    methods = {"POST": "create", "PUT": "edit", "DELETE": "delete"}
    if os.path.exists(methods_file_path):
        with open(methods_file_path, 'r') as outfile:
            methods = json_lib.load(outfile)  

    count = 0      
    for cls in [cls for cls in db.Model._decl_class_registry.values() if isinstance(cls, type) and issubclass(cls, db.Model)]:        
        if count >= nums_results:
            break
        table_name = cls.__table__.name
        if not table_name:
            continue
        for method, method_text in methods.items():
            notify_no = table_name + "_" + method_text
            if search_query is None:
                result["objects"].append({"notify_no": notify_no})
                count = count + 1                
            elif search_query is not None and search_query in notify_no:
                result["objects"].append({"notify_no": notify_no})
                count = count + 1      
            if count >= nums_results:
                break          

    return json(result, status=200)


@app.route('/api/v1/gen_notify_keys', methods=["GET"])
async def gen_notify_keys(request):    
    tenant_id = cookie_tenant_id(request)
    if tenant_id is None:
        return json({"error_code": "TENANT_ID_MISSED", "error_message":"Tenant id is missing"}, status=520)

    print('gen_notify_keys=======================================')
    gen_notify_keys_uid = redisdb.get("gen_notify_keys")
    if gen_notify_keys_uid is not None:
        return json({"error_code": "IN_PROGRESS", "error_message":"The process is in progress"}, status=520)
    current_uid = cookie_current_uid(request)
    if current_uid is None:
        return json({"error_code": "SESSION_EXPIRED", "error_msg": "Hết phiên làm việc, vui lòng đăng nhập lại!"}, status=520)
    # if not check_role_or(uid,['dieu_phoi_vien', 'admin']):
    #     return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)
    
    p = redisdb.pipeline()
    p.set("gen_notify_keys",current_uid)
    p.expire("gen_notify_keys",600)
    p.execute()

    gen_notify_keys_function()
    
    return json({}, status=200)

def gen_notify_keys_function():
    file_path = ''
    file_json = {}

    CONSTANT_ROOT = app.config['CONSTANT_ROOT']
    CONSTANT_STATIC_ROOT = app.config['CONSTANT_STATIC_ROOT']
    
    NOTIFY_KEYS_FILE = app.config['NOTIFY_KEYS_FILE']
    NOTIFY_TEMPLATE_FILE = app.config['NOTIFY_TEMPLATE_FILE']

    if not os.path.exists(CONSTANT_ROOT):
        os.makedirs(CONSTANT_ROOT)
    if not os.path.exists(CONSTANT_STATIC_ROOT):
        os.makedirs(CONSTANT_STATIC_ROOT)
    file_path = os.path.join(CONSTANT_ROOT, NOTIFY_KEYS_FILE)
    static_file_path = os.path.join(CONSTANT_STATIC_ROOT, NOTIFY_TEMPLATE_FILE)

    if os.path.exists(static_file_path):
        with open(static_file_path, 'r') as outfile:
            file_data = json_lib.load(outfile)
            for item in file_data:    
                if "field_key" in item: 
                    file_json[item["field_key"]] = ""   
    else:          
        with open(static_file_path, 'w') as outfile:
            json_lib.dump([],  outfile, indent=4,)      
        
    with open(file_path, 'w') as outfile:
        json_lib.dump(file_json,  outfile, indent=4,) 