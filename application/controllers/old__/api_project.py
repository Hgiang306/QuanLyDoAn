import base64
from email.headerregistry import Group
from application.controllers.role import check_crud_permission, check_permission
from application.models.model import UserRole,PublicUser
from application.models.models import *
from application.models.model_manage import *
from gatco_apimanager.views.sqlalchemy.helpers import to_dict
from application.extensions import apimanager
from application.controllers.log import check_role_admin, post_to_log
from application.controllers.helpers.helper_common import (check_role, current_user, default_uuid, current_uid,data_validation, deny_request,
    check_role_or,postprocess_gen_stt, gen_name_for_search)
from application.controllers.api_project_process import create_project_process_step_by_project_id_and_project_process_template_id
from application.models.model_category import ProjectProcessTemplate,ProductionFile
from application.server import app
import requests
import gitlab
import jenkins
from sqlalchemy import distinct
# import os, sys
# from PIL import Image as PIL_Image
# from sqlalchemy.sql import type_api
# from pydoc import pager
from gatco.response import json, text, html
from application.controllers.api_manager import postpro_excel_export
from application.controllers.helpers.helper_common_puser import (current_puid)
from application.server import app
from application.models.model_landing_page import  PublicComment, PublicCommentLike
from application.mail.send_gmail import send_mail
import validators
# from application.extensions import apimanager
# from application.extensions import auth
# from application.server import app
# from gatco.exceptions import ServerError
# from application.models.model import TinhThanh, QuocGia, QuanHuyen, XaPhuong, NgheNghiep, BenhVien, *
# import aiofiles
# import hashlib
# from math import floor,ceil
# import ujson
# from application.controllers.common import  checking_duplicate_ones
# from application.client import HTTPClient
# from application.controllers.helper import update_ten_khongdau


def auth_func(request=None, **kw):
    pass
def auth_func_admin(request=None, **kw):
    pass

# def auth_func(request=None, **kw):
#     uid = current_uid(request)
#     if uid is None:
#         return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)

# def auth_func_post_release(request=None, data = None, **kw):
#     uid = current_uid(request)
#     if uid is None:
#         return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
#     data["creator_id"] = uid

# def auth_func_put_release(request=None, data = None, instance_id=None, **kw):
#     uid = current_uid(request)
#     if uid is None:
#         return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
#     if check_role_or(uid,['admin','system_admin']):
#         return None

#     # release_data = db.session.query(Release.id==instance_id).first()
#     release_inspector_ids =[id for id, in db.session.query(ReleaseInspector.employee_id).filter(
#         ReleaseInspector.release_id==instance_id).all()] 
#     if uid in release_inspector_ids:
#         obj = {}
#         obj["censorship_status"] = data["censorship_status"]
#         data = obj
#     else:
#         return json({"error_message": "NOT_PERMIT", "error_code": "NOT_PERMIT"}, status=520)

def validate_link_product(request=None, data=None, **kw):
    if 'link_site_product' in data and data['link_site_product'] is not None:
        if not validators.url(data['link_site_product']):
            return json({"error_message": "Địa chỉ website phần mềm không đúng, vui lòng kiểm tra lại!"}, status=520)


def auth_func_filter_collection(request=None, search_params=None, **kw):
    # uid = current_uid(request)
    # if uid is None:
    #     return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
    if not "filters" in search_params: 
        search_params["filters"] = {}   
    if not "$and" in search_params["filters"]: 
        search_params["filters"]["$and"] = []

    member_id = request.args.get('member_id',None)

    if member_id is not None:
        member_project_ids = (
            id for id, in db.session.query(ProjectEmployee.project_id).filter(
                ProjectEmployee.employee_id == member_id).all() if id is not None
        )
        search_params["filters"]["$and"].append(
                {"id": {"$in": member_project_ids}}
            )
    # if check_role_or(uid,['admin','system_admin']):
    #     return None
    # filter_obj = {}
    # project_ids = (
    #         id for id, in db.session.query(ProjectEmployee.project_id).filter(
    #         ProjectEmployee.employee_id ==uid ).all() if id is not None
    #     )
    # filter_obj["$or"] = [
    #     {"id": {"$in": project_ids}},
    #     {"author_id": {"$eq": uid}}
    # ]
    # search_params["filters"]["$and"].append(filter_obj)


# project process

async def pre_deny_put_many(request=None, data=None, Model=None, **kw):
    return json({'error_code': 'DENY_REQUEST', 'error_message': 'request not found'}, status=401)


async def postpro_gets_project(request=None, Model=None, result=None, **kw):
    if 'contractor_id' in result and result["contractor_id"] is not None:
        contractor_obj = db.session.query(Contractor.name, Contractor.name_for_search).filter(
            Contractor.id == result["contractor_id"]).first()
        if contractor_obj is not None:
            result["contractor_name"] = contractor_obj[0]
            result["contractor_name_for_search"] = contractor_obj[1]
    if 'contract_id' in result and result["contract_id"] is not None:
        contract_obj = db.session.query(Contract.name, Contract.name_for_search, Contract.code).filter(
            Contract.id == result["contract_id"]).first()
        if contract_obj is not None:
            result["contract_name"] = contract_obj[0]
            result["contract_name_for_search"] = contract_obj[1]
            result["contract_code"] = contract_obj[2]
    # if 'group_id' in result and result["group_id"] is not None:
    #     group_obj = db.session.query(GroupProject.name, GroupProject.name_for_search).filter(
    #         GroupProject.id == result["group_id"]).first()
    #     if group_obj is not None:
    #         result["group_name"] = group_obj[0]
    #         result["group_name_for_search"] = group_obj[1]
    if 'organization_id' in result and result['organization_id'] is not None:
        organization_obj = db.session.query(Organization.name).filter(
            Organization.id == result['organization_id']).first()
        if organization_obj is not None:
            result['organization_name'] = organization_obj[0]
    if len(result["members"]) > 0:
        for member in result["members"]:
            member["employee"] = to_dict(Employee.query.get(member["employee_id"]))
            if member['roles'] is not None:
                for role in member['roles']:
                    role_name = db.session.query(Role.name).filter(Role.id == role["id"]).first()[0]
                    role["name"] = role_name
    result["production_files"] = to_dict(ProductionFile.query.filter(ProductionFile.type=="deploy_zip").order_by(ProductionFile.created_at.desc()).first())

async def postpro_getm_project(request=None, Model=None, result=None, **kw):
    if "num_results" in result and (result["num_results"] > 0):
        results_per_page = int(request.args.get("results_per_page"))
        page = int(result['page'])
        stt = (page-1) * results_per_page
        for obj in result['objects']:
            stt = stt + 1
            obj["stt"] = stt
            obj["count_tasks"] = db.session.query(Task).filter(
                Task.project_id == obj["id"]).count()
            obj['contractor'] = db.session.query(Contractor.name).filter(
                Contractor.id == obj['contractor_id']
            ).first()
async def pre_delete_project(request=None, instance_id=None, **kw):
    # print("data id____________",instance_id)
    # uid = current_uid(request)
    tokenu_gitlab=app.config['GITLAB_ADMIN_TOKEN']
    project_dl = db.session.query(Project).filter(
        Project.id == instance_id).first()
    if project_dl is not None:
        gl = gitlab.Gitlab(app.config['GITLAB_URL'],
                           private_token=tokenu_gitlab)
        try:
            gl.projects.delete(project_dl.gitlab_project_id)
        except Exception as e:
            print(e)
        else:
            print("=============DELETE DONE GITLAB PROJECT============")

def pre_delete_project_jenkin(request=None, instance_id=None, **kw):
    # print("data id____________",instance_id)
    # uid = current_uid(request)
    project_dl = db.session.query(Project).filter(
        Project.id == instance_id).first()
    if project_dl is not None:
        # server = jenkins.Jenkins(
        #     app.config['JENKIN_URL'], username=app.config['JENKIN_ADMIN_USERNAME'], password=app.config['JENKIN_ADMIN_PASS'])
        url = '%s://%s:%s@%s' % (app.config['JENKIN_PROTOCOL'],app.config['JENKIN_ADMIN_USERNAME'], app.config['JENKIN_ADMIN_PASS'], app.config['JENKIN_DOMAIN'])
        server=jenkins.Jenkins(url)
        try:
            user = server.get_whoami()
        except Exception as e:
            print('error login user admin')
        else:
            if server.job_exists(project_dl.id):
                try:
                    server.disable_job(project_dl.id)
                    server.delete_job(project_dl.id)
                except Exception as e:
                    print(e)
                else:
                    print("============DELETE DONE JENKIN PROJECT========")
            # jobs = server.get_jobs()
            # print(server.jobs_count())
            # print(jobs)

async def generate_process(request=None, Model=None, result=None, **kw):
    print('generate_process====================', result)
    project_id = result["id"]
    project_process_template_id = None
    if ("project_type_id" in result and result["project_type_id"] is not None) and ("project_category_id" in result and result['project_category_id'] is not None):
        project_process_template = db.session.query(ProjectProcessTemplate).filter(
                ProjectProcessTemplate.project_type_id == result["project_type_id"]
            ).filter(ProjectProcessTemplate.project_category_id == result["project_category_id"]
            ).order_by(ProjectProcessTemplate.priority.desc(),ProjectProcessTemplate.updated_at.desc()).first()
        if project_process_template is not None:
            project_process_template_id = project_process_template.id

        response_val = create_project_process_step_by_project_id_and_project_process_template_id(project_id,
            project_process_template_id)

def check_project(request=None, Model=None,data=None, result=None,**kw):
    if data['name'] is not None:
        project_db=Project.query.filter(Project.name==data['name']).filter(Project.name).first()
        if project_db is not None:
            return json({'error_code':'ERROR_UNIQUE', 'error_message':'Tên project có vấn đề, vui lòng chọn tên khác!'}, status=400)

async def filter_tag(request=None, Model=None,search_params={}, result=None, **kw):
    project_id=request.args.get("project_gitlab_id")
    search_params["filters"] = {
            "project_git_id": {
                "$eq": project_id
            }
        }
async def filter_branch(request=None, Model=None,search_params={}, result=None, **kw):
    project_id=request.args.get("project_gitlab_id")
    print(project_id)
    search_params["filters"] = {
            "project_git_id": {
                "$eq": project_id
            }
        }
async def del_not_in_model(request=None,data=None, Model=None,search_params={},instance_id=None, result=None, **kw):
    if 'organization_name' in data:
        del data['organization_name']
    if 'production_files' in data:
        del data['production_files']

async def pre_create(request=None,data=None, Model=None,search_params={}, result=None, **kw):
    data['sync_state'] =1
async def check_name_validate(request=None, data=None, **kw):
    new_name= ''
    for char in data['name']:
        if char == ' ':
            new_name += char
            continue
        if (char.isalnum() == True):
            new_name += char


async def filter_project_release(request=None, Model=None,search_params=None, result=None, **kw):
    if not "filters" in search_params: 
        search_params["filters"] = {}   
    if not "$and" in search_params["filters"]: 
        search_params["filters"]["$and"] = []
    project_id=request.args.get("project_id")
    if project_id is not None:
        search_params["filters"]["$and"].append(
                    {"project_id": {"$eq": project_id}}
                )

async def postpro_process_release(request=None, Model=None, result=None, **kw):
    if 'project_id' in result and result['project_id'] is not None:
        db.session.query(Release).filter(Release.project_id == result['project_id']).\
            filter(Release.id != result['id']).update({Release.active : 0})  
        db.session.commit() 

async def update_censorship_status(request=None, Model=None, result=None, **kw):
    if "censorship_status" in result and result["censorship_status"] == 0:
        db.session.query(Release).filter(Release.id == result['id']).update({Release.active: 0})
        db.session.commit()

async def prepro_check_censorship_status(request=None, Model=None, result=None, data=None, **kw):
    if data['censorship_status'] == 0 and data['active'] == 1:
        return json({"error_message": "Phiên bản chưa được duyệt, không thể hoạt động!"}, status=520)

async def postpro_gets_release(request=None, Model=None, result=None, **kw):
    if 'project_id' in result and result['project_id'] is not None:
        project_name = db.session.query(Project.name).filter(Project.id == result['project_id']).first()[0]
        result['project_name'] = project_name
    if len(result["release_inspectors"]) > 0:
        for member in result["release_inspectors"]:
            member["employee"] = to_dict(Employee.query.get(member["employee_id"]))
            if member["employee"] is not None and 'project_id' in result and result['project_id'] is not None:
                role_ids = db.session.query(ProjectEmployee.roles).filter(
                    ProjectEmployee.employee_id == member["employee_id"]).filter(
                        ProjectEmployee.project_id==result['project_id']).first()
                if role_ids is not None:
                    member["employee"]["role_ids"] = role_ids[0]

async def check_permission_project(request=None, Model=None, instance_id=None, **kw):
    uid = current_uid(request)
    if check_role(uid, 'admin'):
        pass
    else:
        project_id = instance_id
        list_project_user_in = db.session.query(ProjectEmployee).filter(ProjectEmployee.employee_id == uid).all()
        list_project_id = []
        for project_user_in in list_project_user_in:
            list_project_id.append(str(project_user_in.project_id))
        if project_id not in list_project_id:
            return json({"error_message": "Bạn không có quyền truy cập dự án này!"}, status=520)
    
async def check_date_project(request=None, Model=None, instance_id=None, data=None, **kw):
    if "start_date" in data and data['start_date'] is not None and "end_date" in data and data['end_date'] is not None:
        if data['start_date'] > data["end_date"]:
            return json({"error_message": "Thời gian bắt đầu phải trước thời gian kết thúc!"}, status=520)

apimanager.create_api(collection_name='project', model=Project,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/admin/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func, check_permission, check_permission_project], 
                        GET_MANY=[auth_func_filter_collection, check_permission], 
                        POST=[auth_func, data_validation,check_name_validate,gen_name_for_search,pre_create,del_not_in_model, check_permission, check_date_project],
                        PUT_SINGLE=[auth_func,data_validation,del_not_in_model,check_name_validate, check_permission, check_date_project, check_permission_project], 
                        PUT_MANY=[pre_deny_put_many], 
                        DELETE_MANY=[pre_deny_put_many], 
                        DELETE_SINGLE=[auth_func,pre_delete_project, pre_delete_project_jenkin, post_to_log, check_permission]),
        postprocess=dict(GET_SINGLE=[postpro_gets_project],
            GET_MANY=[postpro_getm_project, postpro_excel_export],
            POST=[ generate_process, post_to_log], PUT_SINGLE=[ post_to_log], DELETE_MANY=[], DELETE_SINGLE=[])
        )

apimanager.create_api(collection_name='project_git_tag',model=ProjectGitTag,
                    methods=['GET', 'POST', 'DELETE', 'PUT'],
                    url_prefix='/admin/api/v1',
                    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func], POST=[auth_func, data_validation],
                                    #   PUT_SINGLE=[auth_func,data_validation], PUT_MANY=[pre_deny_put_many], DELETE_MANY=[pre_deny_put_many], DELETE_SINGLE=[auth_func, post_to_log]),
                                    PUT_SINGLE=[auth_func,data_validation], PUT_MANY=[pre_deny_put_many], DELETE_MANY=[pre_deny_put_many], DELETE_SINGLE=[auth_func,  post_to_log]),
                    postprocess=dict(GET_SINGLE=[],GET_MANY=[],POST=[post_to_log],PUT_SINGLE=[post_to_log], DELETE_MANY=[], DELETE_SINGLE=[])
                    )

apimanager.create_api(collection_name='project_git_branch',model=ProjectGitBranch,
                    methods=['GET', 'POST', 'DELETE', 'PUT'],
                    url_prefix='/admin/api/v1',
                    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func], POST=[auth_func, data_validation],
                                    #   PUT_SINGLE=[auth_func,data_validation], PUT_MANY=[pre_deny_put_many], DELETE_MANY=[pre_deny_put_many], DELETE_SINGLE=[auth_func, post_to_log]),
                                    PUT_SINGLE=[auth_func,data_validation], PUT_MANY=[pre_deny_put_many], DELETE_MANY=[pre_deny_put_many], DELETE_SINGLE=[auth_func,  post_to_log]),
                    postprocess=dict(GET_SINGLE=[],GET_MANY=[],POST=[post_to_log],PUT_SINGLE=[post_to_log], DELETE_MANY=[], DELETE_SINGLE=[])
                    )
# release_inspectors


apimanager.create_api(collection_name='release', model=Release,
            methods=['GET', 'POST', 'DELETE', 'PUT'],
            url_prefix='/admin/api/v1',
            preprocess=dict(
                GET_SINGLE=[auth_func, check_permission, check_crud_permission ], 
                GET_MANY=[auth_func, filter_project_release, check_permission], 
                POST=[auth_func_post_release, data_validation, check_permission, validate_link_product, prepro_check_censorship_status, check_crud_permission], 
                PUT_SINGLE=[data_validation, check_permission, validate_link_product, prepro_check_censorship_status, check_crud_permission],PUT_MANY=[deny_request], 
                DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func, check_permission, check_crud_permission]),
            postprocess=dict(
                GET_SINGLE=[postpro_gets_release], 
                GET_MANY=[postprocess_gen_stt],
                POST=[update_censorship_status], 
                PUT_SINGLE=[postpro_process_release, update_censorship_status]),
            )

apimanager.create_api(collection_name='screenshot_image', model=ScreenshotImage,
            methods=['GET', 'POST', 'DELETE', 'PUT'],
            url_prefix='/admin/api/v1',
            preprocess=dict(
                GET_SINGLE=[auth_func], 
                GET_MANY=[auth_func], 
                POST=[auth_func], 
                PUT_SINGLE=[data_validation, auth_func],PUT_MANY=[deny_request], 
                DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
            postprocess=dict(
                GET_SINGLE=[], 
                GET_MANY=[postprocess_gen_stt],
                POST=[], 
                PUT_SINGLE=[]),
            )
###########
###########

def auth_public_comment(request=None, data=None, **kw):
    uid = current_uid(request)
    if uid is None:
        return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
    if not check_role_or(uid,['admin','system_admin']):    
        return json({"error_message": "PERMIT_DENY.", "error_code": "PERMIT_DENY"}, status=520)
    # if not 'author_id' in data or data['author_id'] is None or data['author_id'] != str(uid):
    #     return json({"error_message": "Data valid.", "error_code": "DATA_VALID"}, status=520)
    if "document_id" in data and data['document_id'] is not None:
        print("document_id====================",data['document_id'])
        document = db.session.query(Document).filter(Document.id == data['document_id']).first()
        if document is not None and document.comment_enabled != 1:
            return json({"error_message": "Tài liệu đã bị khóa bình luận!", "error_code": "LOCKED_COMMENT"}, status=520)

async def deny_request(request=None, data=None, Model=None, **kw):
    return json({'error_code':'DENY_REQUEST', 'error_message':'request not found'}, status=401)


# filter_collection
def pcmnt_filter_collection(request=None, search_params=None, **kw):
    if not "filters" in search_params: 
        search_params["filters"] = {}   
    if not "$and" in search_params["filters"]: 
        search_params["filters"]["$and"] = []
    
    project_id = request.args.get('project_id',None)

    if project_id is not None:
        release_ids = (
            id for id, in db.session.query(Release.id).filter(
                Release.project_id == project_id).all() if id is not None
        )
        search_params["filters"]["$and"].append(
                {"release_id": {"$in": release_ids}}
            )
    

async def post_getm_comment(request=None, Model=None, result=None, **kw):
    curr_user_id = current_puid(request)
    if "num_results" in result and (result["num_results"]> 0):
        results_per_page = int(request.args.get("results_per_page"))
        page = int(result['page'])
        stt = (page-1) * results_per_page
        for obj in result["objects"]:
            stt = stt + 1
            obj["stt"] = stt
            if obj["project_id"] is not None:
                product_name = db.session.query(Project.product_name).\
                    filter(Project.id==obj["project_id"]).first()
                obj["product_name"] = product_name[0]

            if obj["author_id"] is not None:
                author_data = db.session.query(PublicUser.account,PublicUser.avatar,PublicUser.name).\
                    filter(PublicUser.id==obj["author_id"]).first()
                obj["author_name"]=author_data[2] if author_data[2] is not None else author_data[0]
                obj["author_avatar"]=author_data[1]
            obj["react_status"]=0
            liked_value = db.session.query(PublicCommentLike.react_status).filter(PublicCommentLike.pub_comment_id==obj["id"]).\
                filter(PublicCommentLike.public_user_id==curr_user_id).first()
            # print("liked_value=================",liked_value)
            if liked_value is not None:
                obj["react_status"]=liked_value[0]
            obj["num_likes"] = db.session.query(PublicCommentLike).filter(PublicCommentLike.pub_comment_id==obj["id"]).\
                filter(PublicCommentLike.react_status==1).count()
            obj["num_sub_cmts"] =db.session.query(PublicComment).filter(PublicComment.parent_comment_id==obj["id"]).count()


########### Quản lý bình luận 
apimanager.create_api(collection_name='manage_public_comment', model=PublicComment,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/admin/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func, check_permission], GET_MANY=[auth_func, pcmnt_filter_collection, check_permission], 
        POST=[auth_public_comment, data_validation], 
        PUT_SINGLE=[auth_public_comment, data_validation],PUT_MANY=[deny_request], 
        DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[post_getm_comment],POST=[]),
    )

apimanager.create_api(collection_name='manage_public_user', model=PublicUser,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/admin/api/v1',
    preprocess=dict(GET_SINGLE=[deny_request], GET_MANY=[auth_func], POST=[deny_request], PUT_SINGLE=[deny_request],
        PUT_MANY=[deny_request], DELETE_MANY=[deny_request], DELETE_SINGLE=[deny_request]),
    exclude_columns=["password", "salt"],
    )

apimanager.create_api(collection_name='language_programming', model=LanguageProgramming,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/admin/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func], POST=[auth_func], PUT_SINGLE=[auth_func],
        PUT_MANY=[auth_func], DELETE_MANY=[auth_func], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[],POST=[]),
    )



def get_data_uuid(step):
    for attr in step.get("attr"):
        if "data-uuid" in attr:
            return attr.get("data-uuid")
    return None


@app.route('/admin/api/v1/project_process_active', methods=["GET"])
async def request_state(request):
    uid = current_uid(request)
    if uid is None:
        return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
    project_id = request.args.get('project_id')
    process = ProjectProcess.query.filter(ProjectProcess.project_id == project_id).filter(ProjectProcess.active == 1).first()
    if process is not None:
        return json({
            "id": str(process.id),
            "project_id": project_id
        })

    return json({}, status=520)


@app.route('/admin/api/v1/project_summary', methods=["GET"])
async def request_state(request):
    uid = current_uid(request)
    if uid is None:
        return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
    project_id = request.args.get('project_id')
    user_in_project_id = db.session.query(ProjectEmployee.project_id).filter(ProjectEmployee.employee_id == uid).all()
    if project_id not in user_in_project_id and check_role_admin(request) == False:
        return json({"error_message": "Bạn không thuộc dự án!.", "error_code": "NOT IN PROJECT"}, status=520)
    project = db.session.query(Project).filter(Project.id == project_id).first()
    if project_id is None or project is None:
        return json({'message': "Dự án không tồn tại!"}, status=520)
    data = to_dict(project)

    # rating trung binh cua du an ..

    # so luong review - Bang review
    #migrate project id 
    allcomments = PublicComment.query.all()
    for comment in allcomments:
        if comment.project_id is None:
            release_id = comment.release_id
            if release_id is not None:
                release = Release.query.filter(Release.id == release_id).first()
                if release is not None:
                    if release.project_id is not None:
                        comment.project_id = release.project_id
    db.session.commit()
    # remove

    reviews = PublicComment.query.filter(PublicComment.project_id == project_id).all()
    data["review_count"] = len(reviews)
    

    # thanh vien du an
    data["contractor_name"] = ""
    contractor = Contractor.query.filter(Contractor.id == project.contractor_id).first()
    if contractor is not None:
        data["contractor_name"] = contractor.name
    data["member_group"] = {}
    data["members"] = []
    members = ProjectEmployee.query.filter(ProjectEmployee.project_id == project_id).all()
    for member in members:
        memberobj = to_dict(member)
        memberobj["employee_name"] = ""
        if member.employee is not None:
            memberobj["employee_name"] =  member.employee.name
        data["members"].append(memberobj)

    # member_group = {}
    # for member in members:
    #     if ProjectEmployee.
    # thong tin nha thau

    # So luong phien ban va danh sach phien ban

    #tien do du an -- granchart
    data["process_steps"] = []
    process_steps_map = {}
    process = ProjectProcess.query.filter(ProjectProcess.project_id == project_id).filter(ProjectProcess.active == 1).first()
    if process is not None:
        stored_map = process.stored_map
        steps_in_diagram = process.steps_in_diagram
        if (stored_map is not None) and (steps_in_diagram is not None):
            for block in stored_map.get("blocks"):
                # print("block", block)
                data_uuid = get_data_uuid(block)
                if block.get("parent") > -1 :
                    if data_uuid not in process_steps_map:
                        process_steps_map[data_uuid] = []
                    
                        for block_sub in stored_map.get("blocks"):
                            if block_sub.get("parent") == block.get("id") :
                                sub_data_uuid = get_data_uuid(block_sub)
                                process_steps_map[data_uuid].append(sub_data_uuid)
                



        print("process_steps_map", process_steps_map, process.id)
        # process_steps = ProjectProcessStep.query.filter(ProjectProcessStep.project_id == project_id)\
        #     .filter(ProjectProcessStep.project_process_id == process.id).order_by(ProjectProcessStep.start_time.asc()).all()

        process_steps = ProjectProcessStep.query.filter(ProjectProcessStep.project_id == project_id).filter(ProjectProcessStep.project_process_id == str(process.id)).order_by(ProjectProcessStep.start_time.asc()).all()

        print("process_steps", process_steps, len(process_steps))
        for step in process_steps:
            print("step",step.id,  step.type )
            if step.type == 1:
                # xác dinh so thu tu của step process dua vao steps_in_diagram
                # tim tat ca cac step con parent la so thu tu trong stored_map - convert nguọc lại id
                # if str(step.id) not in process_steps_map:
                #     process_steps_map[str(step.id)] = {
                #         "subs": {} 
                #     }
                stepobj = to_dict(step)
                stepobj["subs"] = []
                sub_steps = process_steps_map.get(str(step.id))
                print(str(step.id), sub_steps)
                if (sub_steps is not None) and (len(sub_steps) > 0):
                    for sub_uuid in sub_steps:
                        for sub_step_item in process_steps:
                            if sub_uuid == str(sub_step_item.id):
                                documents = DocumentProjectProcessStep.query.filter(DocumentProjectProcessStep.project_process_step_id == sub_uuid).all()
                                sub_step_item_obj = to_dict(sub_step_item)
                                sub_step_item_obj["documents"] = []
                                for doc in documents:
                                    document = Document.query.filter(Document.id == doc.document_id).first()
                                    if document is not None:
                                        sub_step_item_obj["documents"].append(to_dict(document))
                                stepobj["subs"].append(sub_step_item_obj)
    
                data["process_steps"].append(stepobj)
    return json(data)



@app.route('/admin/api/v1/project_setting', methods=["GET"])
async def request_state(request):
    uid = current_uid(request)
    if uid is None:
        return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
    project_id = request.args.get('project_id')
    project = db.session.query(Project).filter(Project.id == project_id).first()
    if project_id is None or project is None:
        return json({'message': "Dự án không tồn tại!"}, status=520)
    else:
        objects = {
            'python': 0,
            'java': 0,
            'javascript': 0,
            'c': 0,
            'c_plus': 0,
            'c_sharp': 0,
            'php': 0,
            'ruby': 0,
            'swift': 0,
            'other': 0
        }
        language_programing = db.session.query(LanguageProgramming).filter(LanguageProgramming.project_id == project_id).first()
        
        if language_programing is None:
            language_programing = LanguageProgramming()
            language_programing.project_id = project_id
            language_programing.python = 0
            language_programing.java = 0
            language_programing.javascript = 0
            language_programing.c = 0
            language_programing.c_plus = 0
            language_programing.c_sharp = 0
            language_programing.php = 0
            language_programing.ruby = 0
            language_programing.swift = 0
            language_programing.other = 0
            db.session.add(language_programing)
            db.session.commit()
        
        
        objects['python'] = language_programing.python
        objects['java'] = language_programing.java
        objects['javascript'] = language_programing.javascript
        objects['c'] = language_programing.c
        objects['c_plus'] = language_programing.c_plus
        objects['c_sharp'] = language_programing.c_sharp
        objects['php'] = language_programing.php
        objects['ruby'] = language_programing.ruby
        objects['swift'] = language_programing.swift
        objects['other'] = language_programing.other

        objects['sync_state'] = project.sync_state
        return json(objects)


@app.route('/admin/api/v1/project_setting', methods=["PUT"])
async def request_state(request):
    project_id = request.args.get('project_id')
    if project_id is None:
        return json({'message': "Dự án không tồn tại!"}, status=520)
    if project_id is not None:
        param = request.json
        language_programing  = db.session.query(LanguageProgramming).filter(LanguageProgramming.project_id == project_id).first()
        project = db.session.query(Project).filter(Project.id == project_id).first()
        if param.get('python') is not None and param.get('python') != '':
            language_programing.python = param.get('python')
        if param.get('java') is not None and param.get('java') != '':
            language_programing.java = param.get('java')
        if param.get('javascript') is not None and param.get('javascript') != '':
            language_programing.javascript = param.get('javascript')
        if param.get('c') is not None and param.get('c') != '':
            language_programing.c = param.get('c')
        if param.get('c_plus') is not None and param.get('c_plus') != '':
            language_programing.c_sharp = param.get('c_plus')
        if param.get('c_sharp') is not None and param.get('c_sharp') != '':
            language_programing.css = param.get('c_sharp')
        if param.get('php') is not None and param.get('php') != '':
            language_programing.php = param.get('php')
        if param.get('ruby') is not None and param.get('ruby') != '':
            language_programing.ruby = param.get('ruby')
        if param.get('swift') is not None and param.get('swift') != '':
            language_programing.swift = param.get('swift')
        if param.get('other') is not None and param.get('other') != '':
            language_programing.other = param.get('other')
        if param.get('sync_state') is not None and param.get('sync_state') != '':
            project.sync_state = param.get('sync_state')
        db.session.commit()
        return json({'message': "Lưu dữ liệu thành công"}, status=200)


@app.route('/admin/api/v1/send_email_test', methods=["POST"])
async def send_email_test(request):
    data = request.json
    send_mail(data)
    return json({"message": "OK"})