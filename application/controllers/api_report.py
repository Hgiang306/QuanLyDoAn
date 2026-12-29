# from itertools import count
from application.models.model_manage import *
# from application.models.model import *
from application.models.models import *
# from gatco_apimanager.views.sqlalchemy.helpers import to_dict
from gatco_restapi.helpers import to_dict
from application.extensions import apimanager
# from application.controllers.helpers.helper_common import (current_user, default_uuid, current_uid, postprocess_gen_stt)
from application.controllers.helpers.helper_common import (data_validation,postprocess_gen_stt,
        cookie_tenant_id,cookie_current_uid)
# import gitlab
from slugify import slugify
# from application.controllers.log import post_to_log
from gatco.response import json, text, html
from application.server import app
import unidecode
from gatco.response import json, text, html

def auth_func(request = None, **kw):  
    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_code": "PERMISSION_DENY", "error_message":"Permission deny"}, status=520)

def current_uid(request=None, **kw):
    pass

def check_role_admin(request=None, **kw):
    return True

def auth_func_admin(request=None, **kw):
    pass

async def deny_request(request=None, data=None, Model=None, **kw):
    return json({'error_code': 'DENY_REQUEST', 'error_message': 'request not found'}, status=401)

@app.route('/api/v1/report/employee/time_sheet', methods=["GET"])
async def report_employee_time_sheet(request):
    # uid = current_uid(request)
    # if uid is None:
    #     return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)

    tenant_id = cookie_tenant_id(request)
    from_time = request.args.get("from_time")
    to_time = request.args.get("to_time")
    employee_id = request.args.get("employee_id")
    status = request.args.get("status")
    project_id = request.args.get("project_id")
    name_for_search = request.args.get("name_for_search")
    query = db.session.query(Task).filter(Task.tenant_id==tenant_id)
    if from_time:
        query = query.filter(Task.start_time>=int(from_time))
    if to_time:
        query = query.filter(Task.end_time<=int(to_time))
    if status:
        query = query.filter(Task.status==int(status))
    if project_id:
        query = query.filter(Task.project_id==project_id)
    if employee_id:
        query = query.filter(Task.assignee_id==employee_id)
    tasks = query.order_by(Task.created_at.desc()).all()
    data = {}
    data["tasks"] = []
    project_names = {}
    for task in tasks:
        obj = to_dict(task)
        employee_ = Project.query.get(task.assignee_id)
        obj["employee"]= to_dict(employee_)
        if employee_ is not None:
            obj["employee_name"] = employee_.name
        obj["project_name"] = ''
        if task.project_id:
            if str(task.project_id) in project_names:
                obj["project_name"] = project_names[str(task.project_id)]
            else:
                project_ = Project.query.get(task.project_id)
                obj["project_name"] = project_.name if project_ is not None else ''
                project_names[str(task.project_id)] = obj["project_name"]
        data["tasks"].append(obj)
    return json(data)
  

@app.route('/api/v1/report/employee/time_logs', methods=["GET"])
async def report_employee_time_logs(request):
    # uid = current_uid(request)
    # if uid is None:
    #     return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)

    tenant_id = cookie_tenant_id(request)
    from_time = request.args.get("from_time")
    to_time = request.args.get("to_time")
    employee_id = request.args.get("employee_id")
    status = request.args.get("status")
    project_id = request.args.get("project_id")
    name_for_search = request.args.get("name_for_search")
    query = db.session.query(TaskWorkLog).filter(TaskWorkLog.tenant_id==tenant_id)
    # if status:
    #     query = query.filter(TaskWorkLog.task.status==int(status))
    if from_time:
        query = query.filter(TaskWorkLog.started_at>=int(from_time))
    if to_time:
        query = query.filter(TaskWorkLog.started_at<=int(to_time))
    if project_id:
        query = query.filter(TaskWorkLog.project_id==project_id)
    if employee_id:
        query = query.filter(TaskWorkLog.author_id==employee_id)
    task_work_logs = query.order_by(TaskWorkLog.created_at.desc()).all()
    data = {}
    data["task_work_logs"] = []
    project_names = {}
    for work_log in task_work_logs:
        if  work_log.task is None:
            continue
        obj = to_dict(work_log)
        obj["start_time"] = work_log.started_at or 0
        obj["end_time"] = int(work_log.started_at or 0) +\
            int(work_log.time_spent_in_seconds or 0) +\
            int(work_log.time_remaining_in_seconds or 0)
        if (obj["start_time"] is None)and work_log.task is not None:
            obj["start_time"] = work_log.task.start_time          
        if (obj["end_time"]is None) and work_log.task is not None:
            obj["end_time"] = work_log.task.end_time
        obj["task"] = to_dict(work_log.task)
        obj["author"] = to_dict(work_log.author)
        if work_log.author is not None:
            obj["author_name"] = work_log.author.name   
        obj["project_name"] = ''
        if work_log.project_id:
            if str(work_log.project_id) in project_names:
                obj["project_name"] = project_names[str(work_log.project_id)]
            else:
                project_name = db.session.query(Project.name).filter(Project.id==work_log.project_id).first()
                obj["project_name"] = project_name[0] if project_name is not None else ''
                project_names[str(work_log.project_id)] = obj["project_name"]

        data["task_work_logs"].append(obj)
    return json(data)


# @app.route('/api/v1/report/employee/time_sheet', methods=["GET"])
# async def report_employee_time_sheet(request):
#     # uid = current_uid(request)
#     # if uid is None:
#     #     return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)

#     from_time = request.args.get("from_time")
#     to_time = request.args.get("to_time")
#     employee_id = request.args.get("employee_id")
#     status = request.args.get("status")
#     project_id = request.args.get("project_id")
#     name_for_search = request.args.get("name_for_search")
#     query = db.session.query(TasksEmployees)
#     if from_time:
#         query = query.filter(TasksEmployees.start_time>=int(from_time))
#     if to_time:
#         query = query.filter(TasksEmployees.end_time<=int(to_time))
#     if status:
#         query = query.filter(TasksEmployees.status==int(status))
#     if project_id:
#         query = query.filter(TasksEmployees.project_id==project_id)
#     if employee_id:
#         query = query.filter(TasksEmployees.employee_uid==employee_id)
#     tasks_employees = query.order_by(TasksEmployees.created_at.desc()).all()
#     data = {}
#     data["tasks_employees"] = []
#     project_names = {}
#     for task_employee in tasks_employees:
#         obj =  to_dict(task_employee)
#         if not obj["start_time"]:
#             obj["start_time"] = task_employee.task.start_time          
#         if not obj["end_time"]:
#             obj["end_time"] = task_employee.task.end_time
#         obj["task"]= to_dict(task_employee.task)
#         obj["employee"]= to_dict(task_employee.employee)
#         if task_employee.employee is not None:
#             obj["employee_name"] = task_employee.employee.name
#         obj["project_name"] = ''
#         if task_employee.project_id:
#             if str(task_employee.project_id) in project_names:
#                 obj["project_name"] = project_names[str(task_employee.project_id)]
#             else:
#                 project_ = Project.query.get(task_employee.project_id)
#                 obj["project_name"] = project_.name if project_ is not None else ''
#                 project_names[str(task_employee.project_id)] = obj["project_name"]
#         data["tasks_employees"].append(obj)
#     return json(data)
  