import time
from application.models.model_manage import *
# from application.models.model import *
from application.models.models import *
# from gatco_apimanager.views.sqlalchemy.helpers import to_dict
from gatco_restapi.helpers import to_dict
from application.extensions import apimanager
from application.extensions import auth
from application.controllers.helpers.helper_common import (data_validation,postprocess_gen_stt)
from slugify import slugify
from gatco.response import json, text, html
from application.server import app
import unidecode
import requests
import ujson


@auth.user_loader
def user_loader(token):
    if token is not None:
        if 'exprire' in token:
            if token['exprire'] < time.time():
                return None
            del(token["exprire"])
        return token
    return None

@app.route('/logout')
async def logout(request):
    try:
        # current_user = get_current_user(request)
        current_user = auth.current_user(request)
        if current_user is not None:
            user_id = current_user.get('id')
        auth.logout_user(request)
        request['session']['current_tenant_id'] = None
    except:
        pass
    return json({})

@app.route('/tenant/set_current_tenant', methods=['POST'])
async def set_current_tenant(request):
    current_user = auth.current_user(request)
    if current_user is None:
        return json({
            "error_code": 'SESSION_EXPIRED',
            "error_message": "Phiên làm việc hết hạn"
        }, status=520)

    body_data = request.json

    tenant_id = body_data.get('tenant_id', None)
    if tenant_id is None:
        return json({
            'error_code': 'DATA_ERROR',
            'error_message': 'Dữ liệu không hợp lệ'
        }, status=520)

    request['session']['current_tenant_id'] = tenant_id

    return json({}, status=200)

@app.route('/current_user')
async def get_current_user_api(request):

    current_user = None
    try:
        current_user = auth.current_user(request)
    except Exception:
        pass

    if current_user is None:
        current_user = request['session'].get('current_user') or request['session'].get('_auth')

    if current_user is None:
        return json({
            "error_code": 'SESSION_EXPIRED',
            "error_message": "Phiên làm việc hết hạn"
        }, status=401)

    current_tenant_id = request['session'].get('current_tenant_id', None)
    print("current_user", current_tenant_id, current_user)
    if (current_tenant_id is not None):
        current_user["current_tenant_id"] = current_tenant_id
    
    # Role Resolution & Account Integration (Option A)
    # Look up corresponding Employee in PostgreSQL matching login_user_id or email
    try:
        user_id = current_user.get('id')
        user_email = current_user.get('email')
        employee = None

        from application.database import db
        from application.models.models import Employee
        from sqlalchemy import or_

        filters = []
        if user_id:
            try:
                filters.append(Employee.login_user_id == user_id)
            except Exception:
                pass
        if user_email:
            filters.append(Employee.email == user_email)

        if filters:
            employee = db.session.query(Employee).filter(or_(*filters)).first()

        role = None
        if employee:
            current_user["employee_id"] = str(employee.id)
            current_user["employee_no"] = employee.employee_no or ""
            current_user["work_location"] = employee.work_location or ""
            if not current_user.get("name") and employee.name:
                current_user["name"] = employee.name
                current_user["display_name"] = employee.name

            # Live check require_change_passwd from PostgreSQL (mirrors enocloud helper_common.py)
            emp_tags = employee.tags if isinstance(employee.tags, dict) else {}
            emp_auth = emp_tags.get("auth") if isinstance(emp_tags.get("auth"), dict) else None
            if emp_auth:
                exp_ts = emp_auth.get("passwd_expired_date")
                must_chg = bool(emp_auth.get("must_change_password"))
                current_user["require_change_passwd"] = bool(must_chg or (exp_ts is not None and int(exp_ts) <= int(time.time())))
            else:
                current_user["require_change_passwd"] = False

            emp_role = (employee.nick_name or "").lower()
            if "admin" in emp_role:
                role = "admin"
            elif "lecturer" in emp_role or "gv" in emp_role or "giang vien" in emp_role or "giảng viên" in emp_role:
                role = "lecturer"
            elif "student" in emp_role or "sv" in emp_role or "sinh vien" in emp_role or "sinh viên" in emp_role:
                role = "student"

        if not role:
            # Check user roles from account payload
            user_roles = current_user.get("roles") or []
            if isinstance(user_roles, list):
                roles_str = " ".join([str(r).lower() for r in user_roles])
            else:
                roles_str = str(user_roles).lower()

            user_name_lower = (current_user.get("user_name") or current_user.get("email") or "").lower()
            if "admin" in roles_str or "admin" in user_name_lower:
                role = "admin"
            elif "lecturer" in roles_str or "gv" in roles_str:
                role = "lecturer"
            elif "student" in roles_str or "sv" in roles_str:
                role = "student"
            else:
                role = "lecturer"

        current_user["role"] = role
        role_labels = {
            "admin": "Quản trị hệ thống",
            "lecturer": "Giảng viên hướng dẫn",
            "student": "Sinh viên thực hiện"
        }
        current_user["role_label"] = role_labels.get(role, "Giảng viên hướng dẫn")
    except Exception as e:
        print("Error resolving user role:", e)
        if "role" not in current_user:
            current_user["role"] = "lecturer"
            current_user["role_label"] = "Giảng viên hướng dẫn"

    return json(current_user, headers={"Cache-Control": "no-store, no-cache, must-revalidate"})



@app.route('/api/v1/user')
async def list_user(request):
    current_user = auth.current_user(request)
    if current_user is None:
        return json({
            "error_code": 'SESSION_EXPIRED',
            "error_message": "Phiên làm việc hết hạn"
        }, status=520)
    
    current_tenant_id = request['session'].get('current_tenant_id', None)
    if (current_tenant_id is None):
        return json({
            "error_code": 'SESSION_EXPIRED',
            "error_message": "Không hợp lệ"
        }, status=520)
    
    # url = app.config.get("ACCOUNT_URL") + "/api/v1/user"
    url = app.config.get("ACCOUNT_URL") + "/api/v1/user/get_scoped_users"
    
    headers = {
        "access-token": app.config.get("INTERNAL_ACCESS_TOKEN")
    }
    page = request.args.get("page")
    results_per_page = request.args.get("results_per_page")
    
    print("current_user", current_tenant_id, current_user)
    

    filters = {
        "$and":[
            # {"$or":[{"name_for_search":{"$likeI":"eno"}}]},
            {"tenant_id": {"$eq": current_tenant_id}}
        ]
    }
    params = {
        "page": int(page),
        "results_per_page": int(results_per_page),
        # "q": ujson.dumps({"filters": filters})
        "tid": current_tenant_id
    }
    resp = requests.get(url,params=params,headers=headers)
    if resp.status_code == 200:
        data = resp.json()
        return json({
            "objects": data
        })
    # print(resp,resp.status_code)
    return json(resp.json())

