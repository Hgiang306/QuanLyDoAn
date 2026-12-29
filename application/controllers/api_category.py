import ujson
from application.extensions import apimanager
from application.server import app
from gatco.response import json, text, html
# import model
from application.models.model_category import (Currency,Country,District)
from application.models.models import (Department,Designation,MaritalStatus)
from application.models.model_recruit import *
from application.models import (GroupProject)

# import view
from application.controllers.api_manager import gen_nottification
from application.controllers.helpers.helper_common import (deny_request,data_validation,
        gen_name_for_search,add_tenant_id,postprocess_gen_stt,
        cookie_current_uid,filter_tenant_id,cookie_tenant_id)
from application.controllers.export_excel  import category_export_excel

#
# default generated API
def auth_func(request=None, **kw):
    from application.controllers.helpers.access_control import require_login, require_admin
    return require_login(request) if request.method == 'GET' else require_admin(request)

async def pogetm_excel_export(request=None, Model=None, result=None, **kw):
    excel_export = request.args.get("excel")
    if excel_export:
        print("excel_export=======================",excel_export)
        columns = request.args.get("columns")
        if columns not in [None, ""]:
            columns = ujson.loads(columns)
        else:
            columns = []
        return await category_export_excel(result["objects"], Model.__tablename__,Model.__name__, columns=columns)
### Currency
apimanager.create_api(collection_name='currency', model=Currency,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func], 
            POST=[auth_func,gen_name_for_search],PUT_SINGLE=[auth_func,gen_name_for_search], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

### Country
apimanager.create_api(collection_name='country', model=Country,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func], 
            POST=[auth_func,gen_name_for_search],PUT_SINGLE=[auth_func,gen_name_for_search], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

### District
apimanager.create_api(collection_name='district', model=District,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func], 
            POST=[auth_func,gen_name_for_search],
            PUT_SINGLE=[auth_func,gen_name_for_search], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

### Department
apimanager.create_api(collection_name='department', model=Department,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func,gen_name_for_search,add_tenant_id],
            PUT_SINGLE=[auth_func,gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

### Designation
apimanager.create_api(collection_name='designation', model=Designation,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func], 
            POST=[auth_func,gen_name_for_search,gen_nottification],
            PUT_SINGLE=[auth_func,gen_name_for_search,gen_nottification], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

### Job
apimanager.create_api(collection_name='job', model=Job,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[], 
            POST=[auth_func,data_validation,gen_name_for_search,add_tenant_id,gen_nottification],
            PUT_SINGLE=[auth_func,data_validation, gen_name_for_search,add_tenant_id,gen_nottification], 
            PUT_MANY=[deny_request], DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func,gen_nottification]),
        postprocess=dict(GET_SINGLE=[], POST=[], 
            GET_MANY=[pogetm_excel_export,postprocess_gen_stt ], PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),
        )

### MaritalStatus
apimanager.create_api(collection_name='marital_status', model=MaritalStatus,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[], 
            POST=[auth_func,data_validation,gen_name_for_search,add_tenant_id,gen_nottification],
            PUT_SINGLE=[auth_func,data_validation, gen_name_for_search,add_tenant_id,gen_nottification], 
            PUT_MANY=[deny_request], DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func,gen_nottification]),
        postprocess=dict(GET_SINGLE=[], POST=[], 
            GET_MANY=[pogetm_excel_export,postprocess_gen_stt ], PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),
        )


####GroupProject
apimanager.create_api(collection_name='group_project', model=GroupProject,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[filter_tenant_id], 
            POST=[auth_func,data_validation,gen_name_for_search,add_tenant_id,gen_nottification],
            PUT_SINGLE=[auth_func,data_validation, gen_name_for_search,add_tenant_id,gen_nottification], 
            PUT_MANY=[deny_request], DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func,gen_nottification]),
        postprocess=dict(GET_SINGLE=[], POST=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt
            ], PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),
        )
