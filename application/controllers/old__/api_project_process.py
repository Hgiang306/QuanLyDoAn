from queue import PriorityQueue
import time
from application.controllers.role import check_permission
from application.database import db, redisdb
from application.models.model_manage import (Document, DocumentProjectProcessStep, ProjectProcess, Project, 
    ProjectProcessStep,ProjectProcessRevision,ProjectRevisionStep)
from application.models.model_category import ProjectProcessTemplate, ProcessStep
# from application.models.models import Task, Log, User
from gatco_apimanager.views.sqlalchemy.helpers import to_dict
from application.extensions import apimanager
from application.controllers.helpers.helper_common import (current_user, default_uuid, current_uid,data_validation,
    check_role_or,postprocess_gen_stt, gen_name_for_search)

from gatco.response import json, text, html
from application.controllers.log import post_to_log
from application.server import app



def auth_func(request=None, **kw):
    uid = current_uid(request)
    if uid is None:
        return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)


def auth_func_admin(request=None, **kw):
    uid = current_uid(request)
    if uid is None:
        return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
    if not check_role_or(uid,['admin','system_admin']):
        return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)
# project process

def process_filter_collection(request=None, search_params=None, **kw):
    if not "filters" in search_params: 
        search_params["filters"] = {}   
    if not "$and" in search_params["filters"]: 
        search_params["filters"]["$and"] = []
    
    search_name = request.args.get('search_name',None)

    if search_name is not None:
        project_ids = (
            id for id, in db.session.query(Project.id).filter(
                Project.name_for_search.ilike('%'+search_name+'%')).all() if id is not None
        )
        print(search_name,type(search_name))
        filter_obj = None
        if search_name.isdigit():
            filter_obj =  {
                    "$or": [
                        {"project_id": {"$in": project_ids}},
                        { 'version': { '$eq': int(search_name) } }
                    ]
                }
        else:
            filter_obj =  {"project_id": {"$in": project_ids}}
        if filter_obj is not None:
            search_params["filters"]["$and"].append(filter_obj)
      



async def deny_request(request=None, data=None, Model=None, **kw):
    return json({'error_code': 'DENY_REQUEST', 'error_message': 'request not found'}, status=401)

# def project_process_version(request=None, data =None, **kw):
#     if 'project_id' in data and data['project_id'] is not None:
#         project_process_version = db.session.query(ProjectProcess.version).filter(
#             ProjectProcess.project_id == data['project_id']).order_by(ProjectProcess.version.desc()).first()
#         if project_process_version is not None:
#             data['version'] = int(project_process_version[0]) + 1

# async def postpro_process_sync_step(request=None, Model=None, result=None, **kw):
#     if 'project_id' in result and result['project_id'] is not None:
#         db.session.query(ProjectProcess).filter(ProjectProcess.project_id == result['project_id']).\
#             filter(ProjectProcess.id != result['id']).update({ProjectProcess.active : 0})  
#         db.session.commit() 

#     if 'steps_in_diagram' in result and result['steps_in_diagram'] is not None:
#         list_step_s = result['steps_in_diagram'] if result['steps_in_diagram'] else []
#         print('list_tasks============', list_step_s)
#         for step_ in db.session.query(ProjectProcessStep).filter(ProjectProcessStep.project_process_id == 
#             result['id']).all():
#             if str(step_.id) in list_step_s:
#                 print('step_.id in list_step_=================', step_.id)
#                 step_.in_diagram = 1
#                 db.session.add(step_)
#                 db.session.flush()
#             else:
#                 print('step_.id not in list_step_', step_.id)
#                 step_.in_diagram = 0
#                 db.session.add(step_)
#                 db.session.flush()
#         db.session.commit()


# async def prepro_dels(request=None, instance_id=None, **kw):
#     print("Process id____________", instance_id)
#     # uid = current_uid(request)
#     project_id = db.session.query(ProjectProcess.project_id).filter(
#         ProjectProcess.id == instance_id).first()
#     if project_id is not None:
#         print("project_id id____________", project_id)
        # for task in db.session.query(Task).filter(Task.project_id == project_id[0]).filter(
        #         Task.in_diagram == 1).all():
        #     task.in_diagram = 0
        #     db.session.add(task)
        #     db.session.flush()
        # db.session.commit()
async def postprocess_project_process(request=None, Model=None, result=None, **kw):
    for obj in result['objects']:
        if "project_id" in obj and obj["project_id"] is not None:
            project_name = db.session.query(Project.name).filter(Project.id==obj["project_id"]).first()
            obj["project_name"] = project_name[0]


async def postprocess_gets_project_process(request=None, Model=None, result=None, **kw):
    if 'project_id' in result and result['project_id'] is not None:
        project_name = db.session.query(Project.name).filter(Project.id == result['project_id']).first()
        if project_name is not None:
            result['project_name'] = project_name

    if 'parent_project_process_step_id' in result and result['parent_project_process_step_id'] is not None:       
        project_process_step = db.session.query(ProjectProcessStep.name,
            ProjectProcessStep.name_for_search).filter(
            ProjectProcessStep.id == result["parent_project_process_step_id"]).first()
        if project_process_step is not None:
            result["parent_project_process_step_name"]= project_process_step[0]
            result["parent_project_process_step_name_for_search"]= project_process_step[1]

async def postprocess_getm_document_project_process_step(request=None, Model=None, result=None, **kw):
    if result['objects'] is not None:
        for obj in result['objects']:
            if obj['document_id'] is not None:
                title = db.session.query(Document.title).filter(Document.id == obj['document_id']).first()
                if title is not None:
                    obj['title'] = title


apimanager.create_api(collection_name='document_project_process_step', model=DocumentProjectProcessStep,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='admin/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func, check_permission], GET_MANY=[auth_func, check_permission], 
        POST=[auth_func,data_validation, check_permission], PUT_SINGLE=[auth_func,data_validation, check_permission], 
        DELETE_SINGLE=[post_to_log, auth_func, check_permission],DELETE_MANY=[deny_request]),
        postprocess=dict(POST=[post_to_log], GET_SINGLE=[], GET_MANY=[postprocess_getm_document_project_process_step, postprocess_gen_stt], PUT_SINGLE=[
            post_to_log, ], PUT_MANY=[post_to_log], DELETE_MANY=[], DELETE_SINGLE=[]),
        )

@app.route('/admin/api/v1/document_project_process_step/post', methods=['POST'])
async def change_status_project_process(request):
    uid = current_uid(request)
    if uid is None:
        return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
    # if not check_role_or(uid,['admin','system_admin']):
    #     return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)
    data = request.json
    print("data===", data)
    project_process_step_id = data.get('project_process_step_id', None)
    document_ids = data.get('document_id', None)
    for document_id in document_ids:
        document_project_process_step = DocumentProjectProcessStep()
        check_exits = db.session.query(DocumentProjectProcessStep).filter(
            DocumentProjectProcessStep.project_process_step_id == project_process_step_id).filter(
            DocumentProjectProcessStep.document_id == document_id).first()
        if check_exits is not None:
            pass
        else:
            document_project_process_step.document_id = document_id
            document_project_process_step.project_process_step_id = project_process_step_id
            db.session.add(document_project_process_step)
            db.session.commit()
    return json({"message": "Thêm tài liệu thành công."}, status=200)



# apimanager.create_api(collection_name='project_process', model=ProjectProcess,
#         methods=['GET', 'POST', 'DELETE', 'PUT'],
#         url_prefix='/admin/api/v1',
#         preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,process_filter_collection],
#         POST=[auth_func_admin, data_validation,gen_name_for_search,project_process_version], 
#         PUT_SINGLE=[auth_func_admin,data_validation, gen_name_for_search],
#         PUT_MANY=[deny_request], DELETE_MANY=[deny_request], 
#         DELETE_SINGLE=[auth_func_admin, prepro_dels, post_to_log]),
#         postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt,postprocess_project_process], 
#         POST=[postpro_process_sync_step, post_to_log],
#         PUT_SINGLE=[postpro_process_sync_step, post_to_log], DELETE_MANY=[], DELETE_SINGLE=[])
#         )


async def postpro_getm_project(request=None, Model=None, result=None, **kw):
    if "num_results" in result and (result["num_results"] > 0):
        results_per_page = int(request.args.get("results_per_page"))
        page = int(result['page'])
        stt = (page-1) * results_per_page
        for obj in result['objects']:
            stt = stt + 1
            obj["stt"] = stt
            obj["project_process_count"] = db.session.query(ProjectProcess).filter(
                ProjectProcess.project_id == obj["id"]).count()
            obj["count_steps"] = db.session.query(ProjectProcessStep).filter(
                ProjectProcessStep.project_id == obj["id"]).count()
            obj["project_process_active_count"] = db.session.query(ProjectProcess).filter(
                ProjectProcess.project_id == obj["id"]).filter(ProjectProcess.active == 1).count()
                

# apimanager.create_api(collection_name='project_process_collection', model=Project,
#     methods=['GET', 'POST', 'DELETE', 'PUT'],
#     url_prefix='/admin/api/v1',
#     preprocess=dict(GET_SINGLE=[deny_request], GET_MANY=[auth_func_filter_collection],
#     POST=[deny_request], PUT_SINGLE=[deny_request], PUT_MANY=[deny_request],
#     DELETE_MANY=[deny_request], DELETE_SINGLE=[deny_request, post_to_log]),
#     postprocess=dict(GET_MANY=[postpro_getm_project]))
def get_verify_time(request=None, result=None, **kw):
    if result["verify_status"] is not None and int(result['verify_status']) == 1 and result['verify_time'] is None:
        time_now = int(time.time())
        if "id" in result and result['id'] is not None:
            db.session.query(ProjectProcessStep).filter(ProjectProcessStep.id == result['id']).update({ProjectProcessStep.verify_time: time_now})
            db.session.commit()


def check_verify_status (request=None,instance_id=None, data=None, **kw):
    if instance_id is None:
        if (data is not None) and ("id" in data) and (data["id"] is not None):
            instance_id = data["id"]
        verify_status = db.session.query(ProjectProcessStep.verify_status).filter(ProjectProcessStep.id == instance_id).first()
        if verify_status == 1:
            if request.method == 'PUT':
                return json({"error_message": "Quy trình đã được duyệt, không thể sửa!"}, status=520)
            if request.method == 'Delete':
                return json({"error_message": "Quy trình đã được duyệt, không thể xóa!"}, status=520)

def check_time_process_step(request=None, Model=None, data=None, **kw):
    if "start_time" in data and data['start_time'] is not None and "end_time" in data and data['end_time'] is not None:
        if data['start_time'] > data["end_time"]:
            return json({"error_message": "Thời gian bắt đầu phải trước thời gian kết thúc!"}, status=520)
        
async def count_request(request=None, Model=None, data=None, instance_id=None, **kw):
    if False:
        model_name = Model.__name__
        uid = current_uid(request)
        uid_model = f'{str(uid)}_{model_name}'
        count = redisdb.get(uid_model)
        if count is None:
            count = 1
            redisdb.set(uid_model, count)
            redisdb.expire(uid_model, 60)
        else:
            count = int(count.decode("utf-8"))
            if count < 3:
                count += 1
                redisdb.set(uid_model, count)
                redisdb.expire(uid_model, 60)
            if count == 3:
                count += 1
                redisdb.set(uid_model, count)
                redisdb.expire(uid_model, 300)
                return json({"error_message": "Bạn cập nhật quá nhanh, vui lòng thử lại sau 5 phút!"}, status=520)
            if count > 3:
                return json({"error_message": "Bạn cập nhật quá nhanh, vui lòng thử lại sau 5 phút!"}, status=520)



apimanager.create_api(collection_name='project_process_step', model=ProjectProcessStep,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/admin/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func, check_permission], GET_MANY=[auth_func, check_permission], POST=[auth_func_admin,data_validation, gen_name_for_search, check_permission, check_time_process_step, count_request],
    PUT_SINGLE=[auth_func_admin,data_validation, gen_name_for_search, check_permission, check_verify_status, check_time_process_step, count_request], PUT_MANY=[deny_request], 
    DELETE_MANY=[deny_request, post_to_log], DELETE_SINGLE=[auth_func_admin, post_to_log, check_verify_status]),
    postprocess=dict(GET_SINGLE=[postprocess_gets_project_process],GET_MANY=[postprocess_gen_stt], POST=[ post_to_log, get_verify_time], 
    PUT_SINGLE=[post_to_log, get_verify_time]),)


# @app.route('/admin/api/v1/change_status_project_process/<project_process_id>', methods=['POST'])
# async def change_status_project_process(request,project_process_id=None):
#     uid = current_uid(request)
#     if uid is None:
#         return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
#     if not check_role_or(uid,['admin','system_admin']):
#         return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)

#     resp = {}
#     # {"error_message": "DATA_VALID.", "error_code": "DATA_VALID"}
#     if project_process_id is None:
#         return json( resp , status=520)
#     data = request.json

#     active_status = data.get("active",None)
#     if active_status is None:
#         return json( resp , status=520)

#     project_process = db.session.query(ProjectProcess).filter(ProjectProcess.id ==project_process_id).first()
#     if project_process is None:
#         return json( resp , status=520) 
#     project_process.active = active_status
#     db.session.add(project_process) 

#     if project_process.project_id is not None:
#         db.session.query(ProjectProcess).filter(ProjectProcess.project_id == project_process.project_id).\
#             filter(ProjectProcess.id != project_process_id).update({ProjectProcess.active : 0})  
    
    
#     db.session.commit() 
    
#     return json(resp, status=200)

# @app.route('/admin/api/v1/deactive_project_process/<project_id>', methods=['POST'])
# async def deactive_project_process(request,project_id=None):
#     uid = current_uid(request)
#     if uid is None:
#         return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
#     if not check_role_or(uid,['admin','system_admin']):
#         return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)

#     resp = {}
#     # {"error_message": "DATA_VALID.", "error_code": "DATA_VALID"}
#     if project_id is None:
#         return json( resp , status=520)
#     data = request.json

#     active_process = data.get("active_process",None)
#     if active_process is None:
#         return json( resp , status=520)


#     if project_id is not None and active_process == 0:
#         db.session.query(ProjectProcess).filter(ProjectProcess.project_id == project_id).\
#             update({ProjectProcess.active : 0})  
#     elif project_id is not None and active_process == 1:
#         db.session.query(ProjectProcess).filter(ProjectProcess.project_id == project_id).\
#             update({ProjectProcess.active : 0})  
#         db.session.flush()
         
#         lastest_project_process = db.session.query(ProjectProcess).filter(ProjectProcess.project_id ==
#             project_id).order_by(ProjectProcess.version.desc()).first()
#         if lastest_project_process is not None:
#             lastest_project_process.active = 1
#             db.session.add(lastest_project_process) 

#     db.session.commit() 
    
#     return json(resp, status=200)
async def postprocess_gets_process_step(request=None, Model=None, result=None, **kw):
    if 'parent_process_step_id' in result and result['parent_process_step_id'] is not None:       
        process_step_ = db.session.query(ProcessStep.name,
            ProcessStep.name_for_search).filter(
            ProcessStep.id == result["parent_process_step_id"]).first()
        if process_step_ is not None:
            result["parent_process_step_name"]= process_step_[0]
            result["parent_process_step_name_for_search"]= process_step_[1]

async def postpro_getm_project_process_template(request=None, Model=None, result=None, **kw):
    if "num_results" in result and (result["num_results"] > 0):
        results_per_page = int(request.args.get("results_per_page"))
        page = int(result['page'])
        stt = (page-1) * results_per_page
        for obj in result['objects']:
            stt = stt + 1
            obj["stt"] = stt
            obj["count_steps"] = db.session.query(ProcessStep).filter(
                ProcessStep.project_process_template_id == obj["id"]).count()

    

apimanager.create_api(collection_name='project_process_template', model=ProjectProcessTemplate,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/admin/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func, check_permission], GET_MANY=[auth_func, check_permission], POST=[auth_func,data_validation, gen_name_for_search, check_permission],
        PUT_SINGLE=[auth_func,data_validation, gen_name_for_search, check_permission], PUT_MANY=[deny_request], 
        DELETE_MANY=[deny_request, post_to_log], DELETE_SINGLE=[auth_func, post_to_log, check_permission]),
        postprocess=dict(GET_MANY=[postpro_getm_project_process_template], GET_SINGLE=[], POST=[ post_to_log], 
        PUT_SINGLE=[ post_to_log]),)

apimanager.create_api(collection_name='process_step', model=ProcessStep,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/admin/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func, check_permission], GET_MANY=[auth_func, check_permission], POST=[auth_func_admin,data_validation,gen_name_for_search, check_permission],
    PUT_SINGLE=[auth_func_admin,data_validation,gen_name_for_search, check_permission], PUT_MANY=[deny_request], 
    DELETE_MANY=[deny_request, post_to_log], DELETE_SINGLE=[auth_func_admin, post_to_log, check_permission]),
    postprocess=dict(GET_SINGLE=[postprocess_gets_process_step],GET_MANY=[postprocess_gen_stt], POST=[ post_to_log], 
    PUT_SINGLE=[post_to_log]),)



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
    # parent_project_process_step_id
    parent_project_process_step_id = {}
    for process_step in project_template.process_steps:
        # print(process_step)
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
        # project_process_step.attach_file = process_step.attach_file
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
        # print(process_step)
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
        # project_process_step.attach_file = process_step.attach_file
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
    # return json(to_dict(passenger), status=200)


@app.route('/admin/api/v1/create_project_process_step_by_process_template', methods=["POST"])
async def create_project_process_step_by_process_template(request, user_id = None):
    print('create_project_process_step_by_process_template=========================')
    uid = current_uid(request)
    if uid is None:
        return json({"error_code": "SESSION_EXPIRED", "error_msg": "Hết phiên làm việc, vui lòng đăng nhập lại!"}, status=520)
    if not check_role_or(uid,['admin','system_admin']):
        return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)
    param = request.json
    project_id = param.get("project_id", None)
    project_process_template_id = param.get("project_process_template_id", None)
    response_val = create_project_process_step_by_project_id_and_project_process_template_id(project_id,
        project_process_template_id)
    return response_val


async def gen_project_revision_step(request=None, Model=None, result=None, **kw):
    if 'project_id' in result and result['project_id'] is not None:
        project_process_step_mains = db.session.query(ProjectProcessStep).filter(
            ProjectProcessStep.project_id == result['project_id']).filter(
                ProjectProcessStep.parent_project_process_step_id == None).all()    
        parent_project_process_step_id = {}
        for process_step in project_process_step_mains:
            if process_step.parent_project_process_step_id is not None:
                continue
            project_revision_step = ProjectRevisionStep()
            project_revision_step.project_id = result['project_id']
            project_revision_step.project_process_revision_id = result['id']
            project_revision_step.code = process_step.code
            project_revision_step.name = process_step.name
            project_revision_step.name_for_search = process_step.name_for_search

            project_revision_step.creator_id  = process_step.creator_id 
            project_revision_step.assignee_id  = process_step.assignee_id 
            project_revision_step.verifier_id  = process_step.verifier_id 
            project_revision_step.tags  = process_step.tags 
            project_revision_step.priority  = process_step.priority 
            project_revision_step.status  = process_step.status 
            project_revision_step.type = process_step.type
            project_revision_step.ordinal = process_step.ordinal
            # project_revision_step.attach_file = process_step.attach_file
            project_revision_step.link_issue = process_step.link_issue
            project_revision_step.original_estimate = process_step.original_estimate
            project_revision_step.start_time = process_step.start_time
            project_revision_step.end_time = process_step.end_time
            project_revision_step.in_progress_time = process_step.in_progress_time
            project_revision_step.done_time = process_step.done_time
            project_revision_step.rating = process_step.rating
            project_revision_step.description = process_step.description
            project_revision_step.active = process_step.active
            project_revision_step.in_diagram = process_step.in_diagram
            db.session.add(project_revision_step) 
            db.session.flush() 
            parent_project_process_step_id[str(process_step.id)] = str(project_revision_step.id)


        project_process_step_details = db.session.query(ProjectProcessStep).filter(
            ProjectProcessStep.project_id == result['project_id']).filter(
                ProjectProcessStep.parent_project_process_step_id != None).all() 
        for process_step in project_process_step_details:
            if process_step.parent_project_process_step_id is None:
                continue
            project_revision_step = ProjectRevisionStep()
            project_revision_step.project_id = result['project_id']
            project_revision_step.project_process_revision_id = result['id']
            project_revision_step.code = process_step.code
            project_revision_step.name = process_step.name
            project_revision_step.name_for_search = process_step.name_for_search
            project_revision_step.parent_project_revision_step_id = \
                parent_project_process_step_id[str(process_step.parent_project_process_step_id)]
            project_revision_step.creator_id  = process_step.creator_id 
            project_revision_step.assignee_id  = process_step.assignee_id 
            project_revision_step.verifier_id  = process_step.verifier_id 
            project_revision_step.tags  = process_step.tags 
            project_revision_step.priority  = process_step.priority 
            project_revision_step.status  = process_step.status 
            project_revision_step.type = process_step.type
            project_revision_step.ordinal = process_step.ordinal
            # project_revision_step.attach_file = process_step.attach_file
            project_revision_step.link_issue = process_step.link_issue
            project_revision_step.original_estimate = process_step.original_estimate
            project_revision_step.start_time = process_step.start_time
            project_revision_step.end_time = process_step.end_time
            project_revision_step.in_progress_time = process_step.in_progress_time
            project_revision_step.done_time = process_step.done_time
            project_revision_step.rating = process_step.rating
            project_revision_step.description = process_step.description
            project_revision_step.active = process_step.active
            project_revision_step.in_diagram = process_step.in_diagram
            db.session.add(project_revision_step) 
            db.session.flush() 
        db.session.commit() 



apimanager.create_api(collection_name='project_process_revision', model=ProjectProcessRevision,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/admin/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func, check_permission], GET_MANY=[auth_func, check_permission], POST=[auth_func,data_validation, gen_name_for_search, check_permission],
        PUT_SINGLE=[auth_func,data_validation, gen_name_for_search, check_permission], PUT_MANY=[deny_request], 
        DELETE_MANY=[deny_request, post_to_log], DELETE_SINGLE=[auth_func, post_to_log, check_permission]),
        postprocess=dict(GET_MANY=[postpro_getm_project_process_template], GET_SINGLE=[], 
        POST=[gen_project_revision_step,post_to_log], 
        PUT_SINGLE=[ post_to_log]),)


@app.route('/admin/api/v1/apply_project_process_step_by_project_process_revision', methods=["POST"])
async def apply_project_process_step_by_project_process_revision(request, user_id = None):
    print('apply_project_process_step_by_project_process_revision=========================')
    uid = current_uid(request)
    if uid is None:
        return json({"error_code": "SESSION_EXPIRED", "error_msg": "Hết phiên làm việc, vui lòng đăng nhập lại!"}, status=520)
    if not check_role_or(uid,['admin','system_admin']):
        return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)
    param = request.json
    # project_id = param.get("project_id", None)
    project_process_revision_id = param.get("project_process_revision_id", None)
    if project_process_revision_id is None:
        return json({"error_code": "DATA_INVALID", "error_msg": "Thiếu thông tin id"}, status=520)
    
    project_process_revision = db.session.query(ProjectProcessRevision).filter(ProjectProcessRevision.id
        ==project_process_revision_id).first()
    if project_process_revision is None:
        return json({"error_code": "DATA_INVALID", "error_msg": "Thiếu thông tin id"}, status=520)  
    db.session.query(ProjectProcessStep).filter(ProjectProcessStep.project_id==
        project_process_revision.project_id).delete(synchronize_session=False)
    # parent_project_process_step_id
    parent_project_process_step_id = {}
    for process_step in project_process_revision.project_revision_steps:
        print(process_step)
        if process_step.parent_project_revision_step_id is not None:
            continue
        project_process_step = ProjectProcessStep()
        project_process_step.project_id = project_process_revision.project_id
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
        # project_process_step.attach_file = process_step.attach_file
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

    for process_step in project_process_revision.project_revision_steps:
        print(process_step)
        if process_step.parent_project_revision_step_id is None:
            continue
        project_process_step = ProjectProcessStep()
        project_process_step.project_id = project_process_revision.project_id
        project_process_step.code = process_step.code
        project_process_step.name = process_step.name
        project_process_step.name_for_search = process_step.name_for_search
        project_process_step.parent_project_process_step_id = \
            parent_project_process_step_id[str(process_step.parent_project_revision_step_id)]
        project_process_step.creator_id  = process_step.creator_id 
        project_process_step.assignee_id  = process_step.assignee_id 
        project_process_step.verifier_id  = process_step.verifier_id 
        project_process_step.tags  = process_step.tags 
        project_process_step.priority  = process_step.priority 
        project_process_step.status  = process_step.status 
        project_process_step.type = process_step.type
        project_process_step.ordinal = process_step.ordinal
        # project_process_step.attach_file = process_step.attach_file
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

    return json({}, status=200)