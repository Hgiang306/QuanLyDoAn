import os
import ujson
from gatco.response import json
from gatco.response import json
from gatco_restapi.helpers import to_dict
from application.extensions import auth
from application.database import db
from application.server import app
from application.common.constants import ERROR_CODE, ERROR_MSG, STATUS_CODE

LOYAL_ACCESS_TOKEN = __import__("os").environ.get("LOYAL_ACCESS_TOKEN", "")
ACCESS_TOKEN = os.getenv('INTERNAL_ACCESS_TOKEN')
CHATBOT_ACCESS_TOKEN = os.getenv('INTERNAL_CHATBOT_TOKEN')

def auth_func(request=None, **kw):
    try:
        header_access_token = request.headers.get('access-token', None)
        params_access_token = request.args.get('access_token')

        if app.config.get('TENANT') == 'lalanow':
            if header_access_token == app.config.get('DEFAULT_ACCESS_TOKEN') or params_access_token == app.config.get('DEFAULT_ACCESS_TOKEN'):
                return {
                    "valid": True
                }
        
        else:
            if header_access_token == ACCESS_TOKEN or params_access_token == ACCESS_TOKEN or header_access_token == LOYAL_ACCESS_TOKEN:
                return {
                    "valid": True
                }

        return {
            "valid": False,
            "error": {
                "error_code": ERROR_CODE['AUTH_ERROR'],
                "error_message": ERROR_MSG['AUTH_ERROR']
            },
            "status": 523
        }
    except:
        return {
            "valid": False,
            "error": {
                "error_code": ERROR_CODE['AUTH_ERROR'],
                "error_message": ERROR_MSG['AUTH_ERROR']
            },
            "status": 523
        }


def verify_access(request, **kw):
    if app.config.get('ENVIRONMENT') == 'development':
        pass
    else:
        current_user = auth.current_user(request)
        if current_user is None:
            result = auth_func(request)

            if result is not None and result.get('valid') == True:
                # PASS AUTHEN
                pass
            else:
                return json({
                    "error_code": "AUTHEN_ERROR",
                    "error_message": "Authentication Failed"
                }, status=STATUS_CODE['AUTH'])


##############################################################
# CURRENT USER
##############################################################
def get_current_user(request):
    # if app.config.get('ENVIRONMENT') == 'development':
    #     return {
    #         "id": "e2f593a9-2846-41fe-856a-cac78497af99",
    #         "created_at": 1589273357727,
    #         "created_by": None,
    #         "display_name": "Administrator",
    #         "phone": "84344956594",
    #         "email": "hungnv@upgo.com",
    #         "role": None,
    #         "birthday": "2021-01-01",
    #         "gender": "male",
    #         "avatar_url": "https://upstart.vn/static/upload/accounts/024348669591596314418623.png",
    #         "department": None,
    #         "signature": None,
    #         "address_street": None,
    #         "address_city": None,
    #         "address_state": None,
    #         "address_country": "VN",
    #         "address_postalcode": None,
    #         "tz": None,
    #         "theme": None,
    #         "language": None,
    #         "time_zone": None,
    #         "config_data": {},
    #         "current_tenant_id": "demo",
    #         "tenants": [{
    #             "id": app.config.get('TENANT'),
    #             "tenant_name": "Development Tenant"
    #         }]
    #     }

    current_user = auth.current_user(request)

    return current_user


async def pre_post_set_user(request, data=None, **kw):
    current_user = get_current_user(request)


##############################################################
# CURRENT TENANT
##############################################################
def get_current_tenant(request):
    if app.config.get('ENVIRONMENT') == "development":
        return {
            "id": app.config.get('TENANT'),
            "tenant_name": "Development Tenant"
        }
    
    elif app.config.get('TENANT') == "lalanow":
        return {
            "id": app.config.get('TENANT'),
            "tenant_name": "LALANOW"
        }

    from application.components.tenant.model import Tenant
    current_tenant_id = None

    if request['session'] is not None and request['session'].get('current_tenant_id', None) is not None:
        current_tenant_id = request['session'].get('current_tenant_id', None)

    if current_tenant_id is None and request.headers.get('tenant_id') is not None:
        current_tenant_id = request.headers.get('tenant_id')

    if current_tenant_id is None:
        return {
            'error_code': 'NONE_CURRENT_TENANT',
            'error_message': 'Current tenant not found'
        }

    current_tenant = Tenant.query.get(current_tenant_id)
    if current_tenant is None:
        return None

    return to_dict(current_tenant)


async def pre_post_set_tenant_id(request, data=None, **kw):
    if data is not None:
        current_tenant = get_current_tenant(request)
        if current_tenant is None or 'error_code' in current_tenant:
            if data.get('tenant_id', None) is None:
                return json({
                    'error_code': 'NONE_CURRENT_TENANT',
                    'error_message': 'Current tenant not found'
                }, status=523)

            elif request.headers.get('access_token') == ACCESS_TOKEN:
                data['tenant_id'] = current_tenant.get('id')
        else:
            data['tenant_id'] = current_tenant.get('id')


async def pre_put_check_tenant(request, data=None, **kw):
    if data is not None:
        current_tenant = get_current_tenant(request)
        if current_tenant is None or 'error_code' in current_tenant:
            if data.get('tenant_id', None) is None:
                return json({
                    'error_code': 'NONE_CURRENT_TENANT',
                    'error_message': 'Current tenant not found'
                }, status=523)
        elif current_tenant is not None and data.get('tenant_id') is not None and data.get('tenant_id') != current_tenant.get('id'):
            return json({
                'error_code': 'NONE_CURRENT_TENANT',
                'error_message': 'Current tenant not found'
            }, status=523)
        elif data.get('tenant_id') is None:
            await pre_post_set_tenant_id(request, data)


async def pre_filter_by_deleted(search_params=None, request=None, **kw):
    if search_params is None:
        search_params = {
            "filters": {}
        }
    if 'filters' not in search_params:
        search_params['filters'] = {}
    search_params["filters"]['deleted'] = False


async def pre_filter_by_tenant(search_params=None, request=None, **kw):
    current_tenant = get_current_tenant(request)
    if current_tenant is None:
        return json({
            'error_code': 'NONE_CURRENT_TENANT',
            'error_message': 'Current tenant not found'
        }, status=523)

    if search_params is None:
        search_params = {
            "filters": {}
        }

    if 'filters' not in search_params:
        search_params['filters'] = {}

    if search_params['filters'].get('$and') is not None:
        if isinstance(search_params['filters']['$and'], list) != True:
            search_params['filters']['$and'] = []

        tenant_exist = False
        for f in search_params['filters']['$and']:
            if f.get('tenant_id') is not None:
                tenant_exist = True
        if tenant_exist == False:
            search_params['filters']['$and'].append({
                'tenant_id': {"$eq": current_tenant.get('id')}
            })
    else:
        new_filters = {
            "$and": [
                {"tenant_id": {"$eq": current_tenant.get('id')}}
            ]
        }
        for key in search_params['filters']:
            dict = {}
            dict[key] = search_params['filters'][key]
            new_filters['$and'].append(dict)
        search_params['filters'] = new_filters



def verify_token(request, **kw):
    app_token = request.headers.get('X-UPCRM-TOKEN', None)
    if app_token is None:
        return {
            "valid": False,
            "error": {
                "error_code": ERROR_CODE['TOKEN_ERROR'],
                "error_message": ERROR_MSG['TOKEN_ERROR']
            },
            "status": 523
        }

    session_data = session_redis_db.get("sessions:" + app_token)
    if session_data is None:
        return {
            "valid": False,
            "error": {
                "error_code": ERROR_CODE['TOKEN_ERROR'],
                "error_message": ERROR_MSG['TOKEN_ERROR']
            },
            "status": 523
        }
    token_info = ujson.loads(str(session_data.decode('ascii')))

    return {
        "valid": True
    }

#


def get_app_key(**kw):
    try:
        from application.components.base.model import Configuration
        config = db.session.query(
            Configuration.data['app_key']).filter().first()

        return to_dict(config)[0]
    except:
        return None
