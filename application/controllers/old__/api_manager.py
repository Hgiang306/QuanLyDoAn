# from application.controllers.api_notification import postprocess_post_notify, postprocess_put_notify
from math import floor
import os
import time
from application.controllers.api_project_process import check_time_process_step, count_request
from application.controllers.role import check_crud_permission, check_permission
import xlrender
import ujson
from application.database import db, redisdb
from application.models.models import *
from application.models.model_manage import *
from gatco_apimanager.views.sqlalchemy.helpers import to_dict
from application.extensions import apimanager
from application.controllers.helpers.helper_common import (check_role, current_user, default_uuid, current_uid, gen_name_for_search,
        data_validation, postprocess_gen_stt, deny_request)
import gitlab
import requests
from application.controllers.log import check_role_admin, post_to_log
# import os, sys
# from PIL import Image as PIL_Image
# from sqlalchemy.sql import type_api
# from pydoc import pager
from gatco.response import json, text, html, file
# from application.extensions import apimanager
# from application.extensions import auth
from application.server import app
# from application.controllers.helper import update_ten_khongdau
from datetime import datetime
from application.controllers.export_excel import export_excel
import string
from slugify import slugify
import unidecode


def auth_func(request=None, **kw):
    pass
def auth_func_admin(request=None, **kw):
    pass

# def auth_func(request=None, **kw):
#     uid = current_uid(request)
#     if uid is None:
#         return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
    # pass

def auth_func_task(request=None,data = None, instance_id =None, **kw):
    # uid = current_uid(request)
    # if uid is None:
        # return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
    task_data = db.session.query(Task).filter(Task.id == instance_id).first()
    assignee_id = None
    if len(task_data.assignee) > 0:
        assignee_id = task_data.assignee[0].id
    # if task_data is not None and assignee_id is not None:
    #     if str(uid) != str(task_data.creator_user_id) and str(uid) != str(task_data.report_to) and str(uid) != str(assignee_id):
    #         return json({"error_message": "Bạn không có quyền thay đổi", "error_code": "PERMISSION_DENY"}, status=520)
        

async def pre_deny_put_many(request=None, data=None, Model=None, **kw):
    return json({'error_code': 'DENY_REQUEST', 'error_message': 'request not found'}, status=401)

# project_id

def deny_request(request, **kw):
    return json({'error_code':'ERROR_PERMISSION', 'error_message':'Permission deny!'}, status=403)

async def test_put(request=None, data=None, Model=None, **kw):
    print("prepro_post_document============", request, Model, data)
########


def auto_gen_code_task(request=None, data=None, **kw):
    last_code = db.session.query(Task.code).filter(Task.project_id == data['project_id']).order_by(Task.created_at.desc()).first()
    if last_code is None:
        project_name = db.session.query(Project.name).filter(Project.id == data['project_id']).first()[0]
        project_name_split = project_name.split()
        code_string = ''
        for i in project_name_split:
            letter = [j for j in i]
            code_string += unidecode.unidecode(letter[0].upper())
        code = f'{code_string}-1'
        data['code'] = code
    if last_code is not None:
        code_string = last_code[0].split("-")
        code = f'{code_string[0]}-{str(int(code_string[1]) + 1)}'
        data['code'] = code



apimanager.create_api(collection_name='task', model=Task,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/admin/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func, check_permission, check_crud_permission], GET_MANY=[auth_func, check_permission], POST=[auth_func,data_validation, gen_name_for_search, get_time_acceptance, auto_gen_code_task, check_permission, check_crud_permission, check_time_process_step, count_request],
        PUT_SINGLE=[auth_func,data_validation, gen_name_for_search, get_time_acceptance, auth_func_task, check_permission, check_crud_permission, check_time_process_step, count_request], PUT_MANY=[deny_request], 
        DELETE_MANY=[deny_request, post_to_log], DELETE_SINGLE=[auth_func_task, post_to_log, check_permission, check_crud_permission]),
        postprocess=dict(GET_MANY=[postpro_getm_task, postpro_excel_export_task], GET_SINGLE=[postpro_get_task], POST=[], 
        PUT_SINGLE=[]),)

apimanager.create_api(collection_name='employee', model=Employee,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/admin/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func, check_permission], GET_MANY=[auth_func, check_permission], POST=[auth_func,data_validation, check_permission],
                        PUT_SINGLE=[auth_func,data_validation, check_permission], PUT_MANY=[deny_request], DELETE_MANY=[deny_request, post_to_log], DELETE_SINGLE=[auth_func, post_to_log, check_permission]),
        postprocess=dict(GET_MANY=[postprocess_gen_stt], POST=[
            postprocess_sync_user, post_to_log], PUT_SINGLE=[postprocess_sync_user, post_to_log]),
        )


# project_id
def filter_collection_employee_compact(request=None, search_params=None, Model=None, **kw):
    project_id = request.args.get('project_id',None)
    # print("project_id=====", project_id)
    if project_id is None:
        return None
    if not "filters" in search_params:
        search_params["filters"] = {}
    if not "$and" in search_params["filters"]:
        search_params["filters"]["$and"] = []

    employee_ids = (id for id, in db.session.query(
        ProjectEmployee.employee_id).filter(ProjectEmployee.project_id == project_id).all())

    search_params["filters"]["$and"].append({"id": {"$in": employee_ids}})

apimanager.create_api(collection_name='employee_compact', model=Employee,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/admin/api/v1',
    preprocess=dict(GET_SINGLE=[deny_request], GET_MANY=[auth_func,filter_collection_employee_compact], 
    POST=[deny_request,data_validation], 
    PUT_SINGLE=[deny_request,data_validation], PUT_MANY=[deny_request], DELETE_MANY=[deny_request, post_to_log], DELETE_SINGLE=[deny_request, post_to_log]),
    postprocess=dict(POST=[postprocess_sync_user, post_to_log], PUT_SINGLE=[
                    postprocess_sync_user, post_to_log]),
    exclude_columns=["updated_at", "deleted", "deleted_at", "email", "birthday", "phone_number",
                    "id_identifier", "attachment_files", "address", "email", "gender", "position",
                    "status", "type", "address", "start_time", "end_time", "active", "user_id"],
    )

def filter_collection_employee_short(request=None, search_params=None, Model=None, **kw):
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

apimanager.create_api(collection_name='employee_short', model=Employee,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/admin/api/v1',
        preprocess=dict(GET_SINGLE=[deny_request], GET_MANY=[auth_func,filter_collection_employee_short], 
        POST=[deny_request], PUT_SINGLE=[deny_request],PUT_MANY=[deny_request], 
        DELETE_MANY=[deny_request], DELETE_SINGLE=[deny_request]),
        postprocess=dict(),
        include_columns=["id", "email", "user_name", "name", "name_for_search"]
        )


apimanager.create_api(collection_name='tasks_employees', model=TasksEmployees,
                    methods=['GET', 'POST', 'DELETE', 'PUT'],
                    url_prefix='/admin/api/v1',
                    preprocess=dict(GET_SINGLE=[auth_func, check_permission], GET_MANY=[auth_func, check_permission], POST=[auth_func,data_validation,data_validation, check_permission], 
                    PUT_SINGLE=[auth_func,data_validation, check_permission], PUT_MANY=[pre_deny_put_many], DELETE_MANY=[pre_deny_put_many], DELETE_SINGLE=[auth_func, post_to_log, check_permission]),
                    postprocess=dict(GET_SINGLE=[], GET_MANY=[], POST=[post_to_log], PUT_SINGLE=[
                        post_to_log], PUT_MANY=[], DELETE_MANY=[], DELETE_SINGLE=[]),
                    )


async def pre_create_organization(request=None, data=None,Model=None, result=None, **kw):
    if 'sync_state' not in data or data['sync_state'] is None:
        data['sync_state']= 1
async def add_filename(request=None, data=None,Model=None, result=None, **kw):
    if 'file_name' not in data or data['file_name'] is None:
        data['file_name']='[project]_[time]'

async def postprocess_getm_backup_restore(request=None, result=None, Model=None, **kw):
    pass
    # for obj in result['objects']:
    #     if obj['project_id'] is not None and obj['project_name'] is None:
    #         print("project get co id ======== ",obj['project_id'])
    #         project_name = db.session.query(Project.name).filter(Project.id == obj['project_id']).first()
    #         obj['project_name'] = project_name[0]

async def postprocess_gets_backup_restore(request=None, result=None, Model=None, **kw):
    pass
    # if result['project_id'] is not None and result['project_name'] is None:
    #     project_name = db.session.query(Project.name).filter(Project.id == result['project_id']).first()
    #     result['project_name'] = project_name[0]


apimanager.create_api(collection_name='project_category', model=ProjectCategory,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/admin/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func], POST=[auth_func, gen_name_for_search],
                        PUT_SINGLE=[auth_func, gen_name_for_search], PUT_MANY=[deny_request], DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
        postprocess=dict(GET_MANY=[postprocess_gen_stt],POST=[], PUT_SINGLE=[],
        DELETE_SINGLE=[], PUT_MANY=[], DELETE_MANY=[]),)
