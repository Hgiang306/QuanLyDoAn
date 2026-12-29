# from itertools import count
from application.models.model_manage import GroupProject, GroupProjectEmployee
# from application.models.model import *
from application.models.models import *
# from gatco_apimanager.views.sqlalchemy.helpers import to_dict
# from gatco_restapi.helpers import to_dict
from application.extensions import apimanager
# import gitlab
# from slugify import slugify
# from application.controllers.log import post_to_log
from gatco.response import json, text, html
from application.server import app

from application.controllers.helpers.helper_common import (data_validation,gen_name_for_search,
    cookie_current_uid,add_tenant_id,filter_tenant_id,postprocess_gen_stt)
from application.controllers.api_manager import gen_nottification
from gatco.response import json, text, html

def auth_func(request = None, **kw):  
    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_code": "PERMISSION_DENY", "error_message":"Permission deny"}, status=520)

def auth_func_admin(request=None, **kw):
    pass

# def auth_func(request=None, **kw):
#     uid = current_uid(request)
#     if uid is None:
#         return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
#     # pass


async def deny_request(request=None, data=None, Model=None, **kw):
    return json({'error_code': 'DENY_REQUEST', 'error_message': 'request not found'}, status=401)


def auth_func_filter_collection(request=None, search_params=None, **kw):
    pass
    # uid = current_uid(request)
    # print("request________", request.args)
    # if uid is None:
    #     return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)

    if not "filters" in search_params:
        search_params["filters"] = {}
    if not "$and" in search_params["filters"]:
        search_params["filters"]["$and"] = []

    # search_params["filters"]["$and"].append({"author_id": {"$eq": uid}})

    # member_id = request.args.get('member_id', None)
    # if member_id is not None:
    #     group_project_ids = (
    #         id for id, in db.session.query(GroupProjectEmployee.group_project_id).filter(
    #             GroupProjectEmployee.employee_id == member_id).all() if id is not None
    #     )
    #     search_params["filters"]["$and"].append(
    #         {"id": {"$in": group_project_ids}}
    #     )


def group_project_filter_collection(request=None, search_params=None, Model=None, **kw):
    if not "filters" in search_params: 
        search_params["filters"] = {}   
    if not "$and" in search_params["filters"]: 
        search_params["filters"]["$and"] = []
    # curr_user_id = request.args.get("curr_user_id" , None)
    # if curr_user_id is not None:
    #     query_group_project = db.session.query(GroupProjectEmployee.group_project_id).filter(
    #         GroupProjectEmployee.employee_id == curr_user_id)
    #     list_group_project_id = [
    #         id for id, in query_group_project.all()
    #     ] 
    #     print('list_bus_stop_id=============================',list_group_project_id)
    #     search_params["filters"]["$and"].append({"id": {"$in": list_group_project_id}})

# def update_role_git(request=None,data=None,**kw):

