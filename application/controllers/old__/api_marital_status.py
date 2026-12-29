
from application.extensions import  apimanager

# import model
from application.models import MaritalStatus
# import view
from application.controllers.helpers.helper_common import (deny_request,data_validation,
        gen_name_for_search,add_tenant_id,postprocess_gen_stt,
        cookie_current_uid,filter_tenant_id,cookie_tenant_id)
from application.controllers.api_manager import gen_nottification
from gatco.response import json, text, html

def auth_func(request = None, **kw):  
    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_code": "PERMISSION_DENY", "error_message":"Permission deny"}, status=520)
#
# apimanager.create_api(model = MaritalStatus,
#     methods=['GET', 'POST', 'DELETE', 'PUT'],
#     url_prefix='/api/v1',
#     preprocess=dict(GET_SINGLE=[auth_func],
#                     GET_MANY=[auth_func],
#                     POST=[auth_func],
#                     PUT_SINGLE=[auth_func]),
#     collection_name='marital_status')

apimanager.create_api(collection_name='marital_status', model=MaritalStatus,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[], 
            POST=[auth_func,data_validation,gen_name_for_search,add_tenant_id,gen_nottification],
            PUT_SINGLE=[auth_func,data_validation, gen_name_for_search,add_tenant_id,gen_nottification], 
            PUT_MANY=[deny_request], DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func,gen_nottification]),
        postprocess=dict(GET_SINGLE=[], POST=[], 
            GET_MANY=[postprocess_gen_stt ], PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),
        )