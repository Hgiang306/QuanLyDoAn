
import time
from application.models.model_manage import *
# from application.models.model import *
from application.models.models import *
# from gatco_apimanager.views.sqlalchemy.helpers import to_dict
from gatco_restapi.helpers import to_dict
from application.extensions import apimanager
from application.extensions import auth

from application.controllers.helpers.helper_common import (deny_request,data_validation,
        gen_name_for_search,add_tenant_id,postprocess_gen_stt,
        cookie_current_uid,filter_tenant_id,cookie_tenant_id)

from slugify import slugify
from gatco.response import json, text, html
from application.server import app
import unidecode
import requests
from gatco.response import json, text, html

def auth_func(request = None, **kw):  
    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_code": "PERMISSION_DENY", "error_message":"Permission deny"}, status=520)


@app.route('/api/v1/employee_tree')
async def get_employee_tree(request):
    employee_id = request.args.get("employee_id")
    datascource = None

    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_code": "PERMISSION_DENY", "error_message":"Permission deny"}, status=520)
    
    tenant_id = cookie_tenant_id(request)
    if tenant_id is None:
        return json({"error_code": "TENANT_ID_MISSING", "error_message":"Tenant id missing"}, status=520)

    if employee_id not in [None, "rootNode"]:
        # root_item = Employee.query.filter(Employee.id == employee_id).first()
        # if root_item is None:
        #     return json({}, status=520)
        datascource = []
        items = Employee.query.filter(Employee.tenant_id==tenant_id).\
            filter(Employee.report_to_employee_id == employee_id).filter(Employee.date_of_exit.is_(None)).all()
        for item in items:
            obj = {
                "id": str(item.id),
                "name": '<i class="fas fa-solid fa-sm fa-user-tie parentNodeSymbol"></i>' + item.name,
                'className': 'employee-node',
                "title": item.designation.name if item.designation is not None else "",
                "relationship": '111'
            }
            datascource.append(obj)
    else:
        datascource = {
            'id': "rootNode",
            "name": "Root",
            'className': 'org-node',
            'relationship': '101',
            'children': []
        }
        items = Employee.query.filter(Employee.tenant_id==tenant_id).\
            filter(Employee.report_to_employee_id.is_(None)).filter(Employee.date_of_exit.is_(None)).all()
        for item in items:
            obj = {
                "id": str(item.id),
                "name": '<i class="fas fa-solid fa-sm fa-user-tie parentNodeSymbol"></i>' + item.name,
                'className': 'employee-node',
                "title": item.designation.name if item.designation is not None else "",
                "relationship": '111'
            }
            datascource["children"].append(obj)
            # datascource = {
            #         'id': 'n1',
            #         'name': 'Test Name',
            #         'title': 'department manager',
            #         'relationship': '111',
            #         'children': [
            #           { 'id': 'n2','name': 'Nguyen', 'title': 'senior engineer', 'relationship': '111' },
            #           { 'id': 'n3','name': 'Tran', 'title': 'senior engineer', 'relationship': '111' }
            #         ]
            #     }
    return json(datascource)

# https://github.com/dabeng/OrgChart
# // relationshipValue is a string composed of three "0/1" identifier.
#   // First character stands for wether current node has parent node;
#   // Scond character stands for wether current node has siblings nodes;
#   // Third character stands for wether current node has children node.
@app.route('/api/v1/department_tree')
async def get_department_tree(request):
    department_id = request.args.get("department_id")
    datascource = None

    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_code": "PERMISSION_DENY", "error_message":"Permission deny"}, status=520)
        
    tenant_id = cookie_tenant_id(request)
    if tenant_id is None:
        return json({"error_code": "TENANT_ID_MISSING", "error_message":"Tenant id missing"}, status=520)

    if department_id not in [None, "rootNode"]:
        
        datascource = []
        items = Department.query.filter(Department.tenant_id==tenant_id).\
            filter(Department.parent_id == department_id).all()
        for item in items:
            obj = {
                "id": str(item.id),
                "name": item.name,
                'className': 'org-node',
                "title": "Lead: {}".format(item.department_lead_name) if item.department_lead_name is not None else "",
                "relationship": '111'
            }
            datascource.append(obj)

        e_items = Employee.query.filter(Department.tenant_id==tenant_id).\
            filter(Employee.department_id == department_id).filter(Employee.date_of_exit.is_(None)).all()
        for item in e_items:
            obj = {
                "id": str(item.id),
                "name": '<i class="fas fa-solid fa-sm fa-user-tie parentNodeSymbol"></i>' + item.name,
                'className': 'employee-node',
                "title": item.designation.name if item.designation is not None else "",
                "relationship": '110'
            }
            datascource.append(obj)
    else:
        datascource = {
            'id': "rootNode",
            'className': 'org-node',
            "name": "Root",
            'relationship': '101',
            'children': []
        }
        items = Department.query.filter(Department.tenant_id==tenant_id).\
            filter(Department.parent_id.is_(None)).all()
        for item in items:
            obj = {
                "id": str(item.id),
                "name": item.name,
                'className': 'org-node',
                "title": "Lead: {}".format(item.department_lead_name) if item.department_lead_name is not None else "",
                "relationship": '111'
            }
            datascource["children"].append(obj)
    return json(datascource)