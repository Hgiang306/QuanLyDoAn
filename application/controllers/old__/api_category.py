from application.controllers.role import check_permission
from application.models.model_category import *
from application.models.model_manage import *
from application.models.models import *
from application.controllers.log import post_to_log
from gatco_apimanager.views.sqlalchemy.helpers import to_dict
from application.extensions import apimanager
from application.controllers.helpers.helper_common import (current_user, default_uuid, current_uid,data_validation,
    check_role_or,gen_name_for_search, postprocess_gen_stt)
from application.controllers.log import check_role_admin
from gatco.response import json, text, html
import os
import os.path
from application.server import app

def auth_func(request=None, **kw):
    pass
def auth_func_admin(request=None, **kw):
    pass

# def auth_func(request=None, **kw):
#     uid = current_uid(request)
#     if uid is None:
#         return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)

# def auth_func_admin(request=None, **kw):
#     uid = current_uid(request)
#     if uid is None:
#         return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
#     if not check_role_or(uid,['admin','system_admin']):
#         return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)


async def deny_request(request=None, data=None, Model=None, **kw):
    return json({'error_code': 'DENY_REQUEST', 'error_message': 'request not found'}, status=401)



async def prepro_post_category(request=None, data=None, Model=None, **kw):
    if 'id' in data and data['id'] is None:
        uuid_category = default_uuid()
        data['title'] = data['title'].replace("<", "&lt;").replace(">", "&gt;")
        data['id'] = uuid_category
        if 'handle' in data:
            data['handle'] = "blogs/view?category_id=" + uuid_category




# apimanager.create_api(collection_name='category', model=Category,
#     methods=['GET', 'POST', 'DELETE', 'PUT'],
#     url_prefix='/admin/api/v1',
#     preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func],
#     POST=[auth_func,prepro_post_category], PUT_SINGLE=[auth_func],
#     PUT_MANY=[deny_request], DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
#     )


# apimanager.create_api(collection_name='file_pdf', model=FilePdf,
#                       methods=['GET', 'POST', 'DELETE', 'PUT'],
#                       url_prefix='/admin/api/v1',
#                       preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func], POST=[auth_func, gen_name_for_search, data_validation],
#                                       PUT_SINGLE=[auth_func, gen_name_for_search, data_validation], PUT_MANY=[deny_request], DELETE_MANY=[deny_request, post_to_log], DELETE_SINGLE=[auth_func, post_to_log]),
#                       postprocess=dict(GET_SINGLE=[], GET_MANY=[], POST=[post_to_log], PUT_SINGLE=[
#                           post_to_log], PUT_MANY=[post_to_log], DELETE_MANY=[], DELETE_SINGLE=[]))

apimanager.create_api(collection_name='project_type', model=ProjectType,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/admin/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func, check_permission], GET_MANY=[auth_func, check_permission],
            POST=[auth_func_admin, gen_name_for_search, data_validation, check_permission], PUT_SINGLE=[auth_func_admin, gen_name_for_search, data_validation, check_permission],
            PUT_MANY=[deny_request], DELETE_MANY=[deny_request, post_to_log], DELETE_SINGLE=[auth_func_admin, post_to_log, check_permission]),
        postprocess=dict(GET_MANY=[postprocess_gen_stt], POST=[post_to_log], PUT_SINGLE=[
            post_to_log], PUT_MANY=[post_to_log], DELETE_MANY=[], DELETE_SINGLE=[post_to_log])
        )

apimanager.create_api(collection_name='project_level', model=ProjectLevel,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/admin/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func, check_permission], GET_MANY=[auth_func, check_permission],
            POST=[auth_func_admin, gen_name_for_search, data_validation, check_permission], PUT_SINGLE=[auth_func_admin, gen_name_for_search, data_validation, check_permission],
            PUT_MANY=[deny_request], DELETE_MANY=[deny_request, post_to_log], DELETE_SINGLE=[auth_func_admin, post_to_log, check_permission]),
        postprocess=dict(GET_MANY=[postprocess_gen_stt], POST=[post_to_log], PUT_SINGLE=[
            post_to_log], PUT_MANY=[post_to_log], DELETE_MANY=[], DELETE_SINGLE=[post_to_log])
        )

