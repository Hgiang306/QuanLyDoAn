import ujson
from gatco.response import file, json, file_stream
from application.models.model_manage import *
from application.server import app
from gatco_restapi.helpers import to_dict
from application.models.models import *

from sqlalchemy import or_, and_, desc
import json as json_lib
import os
from datetime import datetime
from application.database import redisdb, db
from application.controllers.helpers.helper_common import (cookie_tenant_id,cookie_current_uid)

import xlsxwriter

@app.route("/api/v1/export_excel/time_logs", methods=["GET"])
async def export_excel_time_logs (request=None, **kw):
    try:
        # uid = check_current_uid(request)
        # if uid is None:
        #     return json({"error_code": "SESSION_EXPIRED", "error_message": "Hết phiên làm việc, vui lòng đăng nhập lại"}, status=520)
        # if not check_role_or(uid, ['admin']):
        #     return json({"error_code": "ERROR_PERMISSION", "error_message": "Permission deny!"}, status=520)
        ### Header
        # filename = 'report-{}-{}-export.xlsx'.format(data.get("company_id"),str(floor(time.time())))
        # file_path = "export_excel/{}".format(filename)
            
        tenant_id = cookie_tenant_id(request)
        from_time = request.args.get("from_time")
        to_time = request.args.get("to_time")
        # employee_id = request.args.get("employee_id")
        # status = request.args.get("status")
        project_id = request.args.get("project_id")
        # name_for_search = request.args.get("name_for_search")
        employees = db.session.query(Employee).filter(Employee.tenant_id==tenant_id).all()
        
        fsroot = 'export_excel'
        if not os.path.exists(fsroot):
            os.makedirs(fsroot)
        print('time_logs_export_excel=========================================================')

        file_path = fsroot + "/time_logs-excel" + ".xlsx"
        
        workbook = xlsxwriter.Workbook(file_path)
        # workbook = xlsxwriter.Workbook(filename, {'constant_memory': True})
        for employee in employees:
            add_worksheet_time_logs(workbook,employee,tenant_id,from_time,to_time)

        workbook.close()

        return await file(file_path, mime_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                          filename='Daily timesheet tracking-'+str(datetime.now()) + '.xlsx')
    except Exception as ex:
        print("Xuất excel hành khách theo bustrip", ex)
        return json({"message": "Có lỗi xảy ra trong lúc tải file", "message_system": ex})


def add_worksheet_time_logs(workbook=None, employee=None,tenant_id=None,from_time=None,to_time=None):
    # if workbook is None or employee is None or from_time is None or to_time is None:
    if workbook is None or employee is None:
        return None
    list_month = calculate_months(from_time,to_time)
    working_day, hrs_day = 20.83, 8
    row_num , col_num = 0, 0
    worksheet = workbook.add_worksheet(employee.name)
    worksheet.set_column('A:A', 30)
    worksheet.set_column('B:B', 20)
    worksheet.set_column('C:C', 20)
    worksheet.set_column('D:D', 40)

    bold = workbook.add_format({'bold': True})
    bold.set_align('vcenter') 

    bold_border1 = workbook.add_format({'bold': True,'border': 1})
    border1 = workbook.add_format({'border': 1})
    center_align = workbook.add_format({'border': 1})
    center_align.set_align('center')
    center_align.set_align('vcenter')
    right_align = workbook.add_format({'border': 1})
    right_align.set_align('right')
    right_align.set_align('vcenter')

    worksheet.write(0 , 2, 'Staff Name', bold)      
    worksheet.write(0 , 3, employee.name, bold)  
    worksheet.write(1 , 2, 'Position', bold)
    # worksheet.write(1 , 3, employee.name, bold) 
    worksheet.write(2 , 2, 'Working Day', bold)          
    worksheet.write(2 , 3, working_day, bold)

    worksheet.write(5 , 3, 'CLIENT', bold)
    temp_num = 3
    for month_ in list_month:
        temp_num += 1
        worksheet.write(5 , temp_num, month_["title"], bold)
    client_row_num = 5
    task_query = db.session.query(Task).filter(Task.tenant_id==tenant_id).\
        filter(Task.assignee_id==employee.id)
    
    client_project_info = {}
    client_project_info["no_project_id"] = {
            "client_id" : None,
            "client_no" : "no_client",
            "client_name" : "unidentified client",
            "data_hours" : {}}
    for task_ in task_query.all():
        if task_.project_id is None:
            continue        
        if str(task_.project_id) in client_project_info and client_project_info[str(task_.project_id)] is not None:
            continue
        client_obj = {
            "client_id" : task_.project.client_id,
            "client_no" : task_.project.client_no,
            "client_name" : task_.project.client_name,
            "data_hours" : {}    
            }
        client_project_info[str(task_.project_id)] = client_obj
    row_num = client_row_num + len(client_project_info) + 1

    total_row_num = row_num + 1
    worksheet.write(total_row_num , 3, 'Total spending hour per month', bold)
    worksheet.write(row_num + 2 , 3, 'Total hour for Engagement')
    worksheet.write(row_num + 3 , 3, 'Total hour for Management')
    worksheet.write(row_num + 4 , 3, 'Total hour for Project')
    worksheet.write(row_num + 5, 3, 'Total hour for CPD')
    worksheet.write(row_num + 6, 3, 'Total hour for Ad-hoc')

    worksheet.write(row_num + 7, 3, 'FTE for Engagement')
    worksheet.write(row_num + 8, 3, 'FTE for Management')
    worksheet.write(row_num + 9, 3, 'FTE for Project')
    worksheet.write(row_num + 10, 3, 'FTE for CPD')
    worksheet.write(row_num + 11, 3, 'FTE for Ad-hoc')
    worksheet.write(row_num + 12, 3, 'Actual FTE', bold)
    worksheet.write(row_num + 13, 3, 'Budget FTE', bold)
    worksheet.write(row_num + 14, 3, 'Difference', bold)
    worksheet.write(row_num + 15, 3,'Explanation', bold)
    worksheet.write(row_num + 16, 3, 'Approved FTE', bold)

    detail_row_num = row_num + 20
    worksheet.write(detail_row_num, 0, '', bold_border1)
    worksheet.write(detail_row_num, 1, 'CLIENT', bold_border1)
    worksheet.write(detail_row_num, 2, 'Task code', bold_border1)
    worksheet.write(detail_row_num, 3, 'Detail', bold_border1)
    temp_num = 3
    for month_ in list_month:
        temp_num += 1
        worksheet.write(detail_row_num , temp_num, month_["title"], bold_border1)
    
    total_spending_hour_per_month = {}
    total_budget_hour_per_month = {}
    for task_ in task_query.all():
        detail_row_num += 1
        project_id = 'no_project_id'
        if task_.project_id is None or not str(task_.project_id) in client_project_info or \
            client_project_info[str(task_.project_id)] is None:
            project_id = 'no_project_id'
        else:
            project_id = str(task_.project_id)
            
        worksheet.write(detail_row_num , 0, client_project_info[project_id]["client_name"],border1)
        worksheet.write(detail_row_num , 1, client_project_info[project_id]["client_no"],border1)
        worksheet.write(detail_row_num , 3, task_.name,border1)
        worksheet.write(detail_row_num , 2, task_.component_name,border1)
        data_hours = calculate_hours(tenant_id,task_.id,list_month)
        add_cell = 4
        for i in range(len(data_hours)):
            value = '-'
            if data_hours[i]:
                value = round(data_hours[i]/(60*60),2)
            worksheet.write(detail_row_num , (add_cell+i), value, border1)
            total_spending_hour_per_month[i] =+ data_hours[i]
            client_project_info[project_id]["data_hours"][i] =+ data_hours[i]

        if task_.start_time is not None and task_.end_time is not None: 
            for i in range(len(list_month)):
                if task_.start_time > list_month[i]["start_time"] and task_.start_time < list_month[i]["end_time"]:
                    total_budget_hour_per_month[i] =+ (task_.end_time - task_.start_time)
    for project_id_ in client_project_info:
        if len(client_project_info[project_id_]["data_hours"]) == 0:
            continue        
        client_row_num = client_row_num + 1
        print("client_=======================",project_id)
        worksheet.write(client_row_num , 2, client_project_info[project_id_]["client_name"])
        worksheet.write(client_row_num , 3, client_project_info[project_id_]["client_no"])
        add_cell = 4
        for i in client_project_info[project_id_]["data_hours"]:
            value = '-'
            if client_project_info[project_id_]["data_hours"][i]:
                value = round(client_project_info[project_id_]["data_hours"][i]/(60*60),2)
            worksheet.write(client_row_num , (add_cell+i), value)

    add_cell = 4        
    for i in range(len(list_month)):
        actual_value = "-"
        # budget_value = "-"
        actual_fte_val = "-"        
        budget_fte_val = "-"       
        diff_fte_val = "-"

        if i in total_spending_hour_per_month and total_spending_hour_per_month[i]:
            actual_value = round(total_spending_hour_per_month[i]/(60*60),2)
            actual_fte_val = round(actual_value/(working_day* hrs_day),2)
        
        if i in total_budget_hour_per_month and total_budget_hour_per_month[i]:
            budget_fte_val = round(total_budget_hour_per_month[i]/(60*60*working_day* hrs_day),2)

        if actual_fte_val != "-" and budget_fte_val != "-":        
            diff_fte_val = actual_fte_val - budget_fte_val
            if diff_fte_val == 0:
                diff_fte_val = "-"
            elif diff_fte_val < 0:
                diff_fte_val = "(" + str(abs(diff_fte_val)) + ")"
        elif actual_fte_val == "-" and budget_fte_val != "-":        
            diff_fte_val = "(" + str(budget_fte_val) + ")"

        worksheet.write(total_row_num , (add_cell+i), actual_value, bold)
        worksheet.write(total_row_num + 11 , (add_cell+i), actual_fte_val, bold)
        worksheet.write(total_row_num + 12 , (add_cell+i), budget_fte_val)
        diff_fte_align = workbook.add_format()
        if diff_fte_val != "-" :
            diff_fte_align = right_align

        worksheet.write(total_row_num + 13 , (add_cell+i), diff_fte_val, diff_fte_align)
    

def calculate_hours(tenant_id=None,task_id=None,list_month=None):
    return_data = []
    for month_ in list_month:
        hour_m = 0
        for work_log in db.session.query(TaskWorkLog).filter(TaskWorkLog.tenant_id==tenant_id).\
            filter(TaskWorkLog.task_id==task_id).filter(TaskWorkLog.started_at>=month_["start_time"]).\
                filter(TaskWorkLog.started_at<=month_["end_time"]).all():
            hour_m =+ work_log.time_spent_in_seconds 
        return_data.append(hour_m)
    return return_data 

def calculate_months(from_time=None,to_time=None):
    return_data = []
    if from_time is None or to_time is None:
        return return_data  
    # month_abbreviation = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    list_timestamp = []
    from_time = int(from_time) 
    to_time = int(to_time)
    from_time_date = datetime.fromtimestamp(from_time)
    year = from_time_date.year 
    month = from_time_date.month 
    next_time = from_time
    while next_time < to_time:        
        list_timestamp.append(int(next_time)) 
        month += 1
        if month > 12:
            month = month % 12
            year += 1
        next_time = datetime(year, month, 1, 0, 0, 0, 0).timestamp()
    list_timestamp.append(to_time) 
    for i in range(len(list_timestamp)):
        if i == 0:
            continue
        obj = {}
        obj["start_time"] = list_timestamp[i-1]
        obj["end_time"] = list_timestamp[i]
        obj["title"] = datetime.fromtimestamp(list_timestamp[i-1]).strftime("%b-%y")
        return_data.append(obj)
    # return list_timestamp
    return return_data

@app.route("/api/v1/export_excel/time_sheet", methods=["GET"])
async def export_excel_time_sheet (request=None, **kw):
    try:
        # uid = check_current_uid(request)
        # if uid is None:
        #     return json({"error_code": "SESSION_EXPIRED", "error_message": "Hết phiên làm việc, vui lòng đăng nhập lại"}, status=520)
        # if not check_role_or(uid, ['admin']):
        #     return json({"error_code": "ERROR_PERMISSION", "error_message": "Permission deny!"}, status=520)
        ### Header
        # filename = 'report-{}-{}-export.xlsx'.format(data.get("company_id"),str(floor(time.time())))
        # file_path = "export_excel/{}".format(filename)
            
        tenant_id = cookie_tenant_id(request)
        from_time = request.args.get("from_time")
        to_time = request.args.get("to_time")
        # employee_id = request.args.get("employee_id")
        # status = request.args.get("status")
        project_id = request.args.get("project_id",None)
        # name_for_search = request.args.get("name_for_search")
        projects_query = db.session.query(Project).filter(Project.tenant_id==tenant_id)
        if project_id is not None:
            projects_query = projects_query.filter(Project.id==project_id)
            
        projects = projects_query.all()
        fsroot = 'export_excel'
        if not os.path.exists(fsroot):
            os.makedirs(fsroot)
        print('time_sheet_export_excel=========================================================')

        file_path = fsroot + "/time_sheet-excel" + ".xlsx"
        
        workbook = xlsxwriter.Workbook(file_path)
        # workbook = xlsxwriter.Workbook(file_path, {'constant_memory': True})
        for project_ in projects:
            add_worksheet_time_sheet(workbook,project_,tenant_id,from_time,to_time)

        workbook.close()
        filename = 'time_sheet-'+str(datetime.now()) + '.xlsx'
        # return await file(file_path, mime_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        #                   filename=filename)
        return await file_stream(
            file_path,
            chunk_size=1024,
            mime_type="application/metalink4+xml",
            headers={
                "Content-Disposition": 'Attachment; filename="' + filename + '"',
                "Content-Type": "application/metalink4+xml",
            },
        )
    except Exception as ex:
        print("Xuất excel hành khách theo bustrip", ex)
        return json({"message": "Có lỗi xảy ra trong lúc tải file", "message_system": ex})


def add_worksheet_time_sheet(workbook=None, project_=None,tenant_id=None,from_time=None,to_time=None):
    # if workbook is None or employee is None or from_time is None or to_time is None:
    if workbook is None or project_ is None or tenant_id is None:
        return None
    if from_time is None or to_time is None:
        return None
    from_time = int(from_time)
    to_time = int(to_time)
    row_num , col_num = 0, 0
      
    CONSTANT_STATIC_ROOT = app.config['CONSTANT_STATIC_ROOT']    
    STATUS_FILE = "TaskStatus.json"
    status_file = None
    if not os.path.exists(CONSTANT_STATIC_ROOT):
        os.makedirs(CONSTANT_STATIC_ROOT)
    status_file_path = os.path.join(CONSTANT_STATIC_ROOT, STATUS_FILE)
    with open(status_file_path, 'r') as outfile:
        status_file = json_lib.load(outfile) 

    project_name = project_.name if project_.name is not None else '(Empty name)'
    worksheet = workbook.add_worksheet(project_name)
    worksheet.set_column('A:A', 20)
    worksheet.set_column('B:B', 10)
    worksheet.set_column('C:C', 25)
    worksheet.set_column('D:D', 40)
    worksheet.set_column('E:E', 30)
    worksheet.set_column('F:F', 20)
    worksheet.set_column('G:G', 10)
    worksheet.set_column('H:H', 15)
    worksheet.set_column('I:I', 10)
    worksheet.set_column('J:J', 20)

    bold = workbook.add_format({'bold': True, 'valign': 'vcenter'})
    bold_border1 = workbook.add_format({'bold': True, 'border': 1, 'align': 'center', 
        'valign': 'vcenter', 'text_wrap': True})
    border1 = workbook.add_format({'border': 1})
    border2 = workbook.add_format({'border': 2})
    center_align = workbook.add_format({'align': 'center', 'valign': 'vcenter'})
    right_align = workbook.add_format({'align': 'center', 'valign': 'vcenter'})

    worksheet.write(0 , 0, 'Project Name', bold)   
    worksheet.write(1 , 0, 'Client ID', bold)
    worksheet.write(2 , 0, 'Client Name', bold)  
    worksheet.write(3 , 0, 'Report from time', bold)  
    worksheet.write(3 , 3, 'To time', bold) 
    # project_name
    worksheet.merge_range(0 , 1, 0 , 2, project_name)
    worksheet.merge_range(1 , 1, 1 , 2, project_.client_no)
    worksheet.merge_range(2 , 1, 2 , 2, project_.client_name)

    from_time_date = datetime.fromtimestamp(from_time).strftime("%d/%m/%Y")
    to_time_date = datetime.fromtimestamp(to_time).strftime("%d/%m/%Y")

    worksheet.merge_range(3 , 1, 3 , 2, from_time_date)    
    worksheet.write(3 , 4, to_time_date) 

    list_title = ['Component','Task No','Task','Sub task','Description (requirements)',
        'Reference Documents','Assignee','Start time','End  time','Status']
    table_row_num = 5    
    for i in range(len(list_title)):
        worksheet.write(table_row_num , i, list_title[i], bold_border1)
 
    task_query = db.session.query(Task).filter(Task.tenant_id==tenant_id).\
        filter(Task.project_id==project_.id).filter(Task.start_time>=from_time).\
        filter(Task.end_time<=to_time).filter(Task.parent_task_id==None).\
        order_by(Task.component_id.desc(), Task.code.asc())
        # order_by(and_(Task.component_id.desc(), Task.code.asc()))
    add_row = 0 
    for task_ in task_query.all():
        add_row += 1       
        sub_task, task_from_time, task_to_time, task_status = '','','','' 
        for sub_task_ in db.session.query(Task).filter(Task.tenant_id==tenant_id).\
            filter(Task.parent_task_id==task_.id).all():
            sub_task = sub_task + " - " + sub_task_.name + ";"
        if task_.start_time is not None:
            task_from_time = datetime.fromtimestamp(task_.start_time).strftime("%d/%m/%Y")
        if task_.end_time is not None:
            task_to_time = datetime.fromtimestamp(task_.end_time).strftime("%d/%m/%Y")
        if status_file is not None:
            for status_ in status_file:
                if status_["value"] == task_.status:
                    task_status = status_["text"]

        worksheet.write(table_row_num + add_row , 0, task_.component_name, border1)
        worksheet.write(table_row_num + add_row , 1, task_.code, border1)
        worksheet.write(table_row_num + add_row , 2, task_.name, border1)
        worksheet.write(table_row_num + add_row , 3, sub_task, border1)
        worksheet.write(table_row_num + add_row , 4, task_.description, border1)
        worksheet.write(table_row_num + add_row , 5, "", border1)
        worksheet.write(table_row_num + add_row , 6, task_.assignee_name, border1)
        worksheet.write(table_row_num + add_row , 7, task_from_time, border1)
        worksheet.write(table_row_num + add_row , 8, task_to_time, border1)
        worksheet.write(table_row_num + add_row , 9, task_status, border1)


#####
def copy_format(book, fmt):
    properties = [f[4:] for f in dir(fmt) if f[0:4] == 'set_']
    dft_fmt = book.add_format()
    return book.add_format({k : v for k, v in fmt.__dict__.items() if k in properties and dft_fmt.__dict__[k] != v})

#############
async def category_export_excel(data, table_name, model_name, columns=[]):
    try:
        fsroot = 'export_excel'
        if not os.path.exists(fsroot):
            os.makedirs(fsroot)
        print(model_name + ' category_export_export_excel=========================================================')

        file_path = fsroot + "/category-excel" + ".xlsx"
        
        workbook = xlsxwriter.Workbook(file_path)
        
        worksheet = workbook.add_worksheet(table_name + "_category")
        worksheet.set_column('A:A', 10)
        worksheet.set_column('B:B', 30)
        worksheet.set_column('C:C', 60)
        worksheet.set_column('D:D', 25)   

        bold = workbook.add_format({'bold': True, 'valign': 'vcenter'})
        bold_border1 = workbook.add_format({'bold': True, 'border': 1, 'align': 'center', 
            'valign': 'vcenter', 'text_wrap': True})
        border1 = workbook.add_format({'border': 1})
        # border2 = workbook.add_format({'border': 2})
        center_align = workbook.add_format({'align': 'center', 'valign': 'vcenter'})
        # right_align = workbook.add_format({'align': 'center', 'valign': 'vcenter'})
  
        worksheet.write(1 , 0, model_name, bold)
        worksheet.write(2 , 0, 'Date:', bold)          
        header_ngayhientai = datetime.now().strftime("Date: %d - %m - %Y")
        worksheet.write(2 , 1, header_ngayhientai)    
        #### Table
        table_row_num = 4
        add_row = 0 

        
        worksheet.write(table_row_num + add_row , 0, "Ord", bold_border1)
        worksheet.write(table_row_num + add_row , 1, "Code", bold_border1)
        worksheet.write(table_row_num + add_row , 2, "Name", bold_border1)
        for i, col in enumerate(columns):
            worksheet.write(table_row_num + add_row , i + 3, col.get("label") if col.get("label") is not None else col.get("name"), bold_border1)

        for item_data in data:
            add_row += 1       
            worksheet.write(table_row_num + add_row , 0, add_row, border1)
            worksheet.write(table_row_num + add_row , 1, item_data.get("code", ""), border1)
            worksheet.write(table_row_num + add_row , 2, item_data.get("name", ""), border1)
            # worksheet.write(table_row_num + add_row , 2, task_.name, border1)
            for i, col in enumerate(columns):
                
                val = item_data.get(col.get("name"), "")
                function = col.get("function")
                if function == "timestamptodatetime":
                    if val is not None:
                        val = datetime.fromtimestamp(val).strftime("%Y-%m-%d %H:%M:%S")
                    
                worksheet.write(table_row_num + add_row , i + 3, val , border1)


        workbook.close()
        filename = table_name + '_category-export-' +str(datetime.now()) + '.xlsx'
        return await file(file_path, mime_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                          filename=filename)
    except Exception as ex:
        print("Xuất excel hành khách theo bustrip", ex)
        return json({"message": "Có lỗi xảy ra trong lúc tải file", "message_system": ex})


@app.route("/api/v1/export_excel/checkinout", methods=["GET"])
async def export_excel_checkinout (request=None, **kw):
    try:
        # uid = check_current_uid(request)
        # if uid is None:
        #     return json({"error_code": "SESSION_EXPIRED", "error_message": "Hết phiên làm việc, vui lòng đăng nhập lại"}, status=520)
        # if not check_role_or(uid, ['admin']):
        #     return json({"error_code": "ERROR_PERMISSION", "error_message": "Permission deny!"}, status=520)
        ### Header
        # filename = 'report-{}-{}-export.xlsx'.format(data.get("company_id"),str(floor(time.time())))
        # file_path = "export_excel/{}".format(filename)
            
        tenant_id = cookie_tenant_id(request)
        from_time = request.args.get("from_time")
        to_time = request.args.get("to_time")
        # employee_id = request.args.get("employee_id")
        # status = request.args.get("status")
        project_id = request.args.get("project_id",None)
        # name_for_search = request.args.get("name_for_search")
        projects_query = db.session.query(Project).filter(Project.tenant_id==tenant_id)
        if project_id is not None:
            projects_query = projects_query.filter(Project.id==project_id)
            
        projects = projects_query.all()
        fsroot = 'export_excel'
        if not os.path.exists(fsroot):
            os.makedirs(fsroot)
        print('time_sheet_export_excel=========================================================')

        file_path = fsroot + "/category-excel" + ".xlsx"
        
        workbook = xlsxwriter.Workbook(file_path)
        # workbook = xlsxwriter.Workbook(file_path, {'constant_memory': True})
        for project_ in projects:
            add_worksheet_time_sheet(workbook,project_,tenant_id,from_time,to_time)

        workbook.close()
        filename = 'checkinout-'+str(datetime.now()) + '.xlsx'
        # return await file(file_path, mime_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        #                   filename=filename)
        return await file_stream(
            file_path,
            chunk_size=1024,
            mime_type="application/metalink4+xml",
            headers={
                "Content-Disposition": 'Attachment; filename="' + filename + '"',
                "Content-Type": "application/metalink4+xml",
            },
        )
    except Exception as ex:
        print("Xuất excel check-in check-out", ex)
        return json({"message": "Có lỗi xảy ra trong lúc tải file", "message_system": ex})


def add_worksheet_time_sheet(workbook=None, project_=None,tenant_id=None,from_time=None,to_time=None):
    # if workbook is None or employee is None or from_time is None or to_time is None:
    if workbook is None or project_ is None or tenant_id is None:
        return None
    if from_time is None or to_time is None:
        return None
    from_time = int(from_time)
    to_time = int(to_time)
    row_num , col_num = 0, 0
      
    CONSTANT_STATIC_ROOT = app.config['CONSTANT_STATIC_ROOT']    
    STATUS_FILE = "TaskStatus.json"
    status_file = None
    if not os.path.exists(CONSTANT_STATIC_ROOT):
        os.makedirs(CONSTANT_STATIC_ROOT)
    status_file_path = os.path.join(CONSTANT_STATIC_ROOT, STATUS_FILE)
    with open(status_file_path, 'r') as outfile:
        status_file = json_lib.load(outfile) 

    project_name = project_.name if project_.name is not None else '(Empty name)'
    worksheet = workbook.add_worksheet(project_name)
    worksheet.set_column('A:A', 20)
    worksheet.set_column('B:B', 10)
    worksheet.set_column('C:C', 25)
    worksheet.set_column('D:D', 40)
    worksheet.set_column('E:E', 30)
    worksheet.set_column('F:F', 20)
    worksheet.set_column('G:G', 10)
    worksheet.set_column('H:H', 15)
    worksheet.set_column('I:I', 10)
    worksheet.set_column('J:J', 20)

    bold = workbook.add_format({'bold': True, 'valign': 'vcenter'})
    bold_border1 = workbook.add_format({'bold': True, 'border': 1, 'align': 'center', 
        'valign': 'vcenter', 'text_wrap': True})
    border1 = workbook.add_format({'border': 1})
    border2 = workbook.add_format({'border': 2})
    center_align = workbook.add_format({'align': 'center', 'valign': 'vcenter'})
    right_align = workbook.add_format({'align': 'center', 'valign': 'vcenter'})

    worksheet.write(0 , 0, 'Project Name', bold)   
    worksheet.write(1 , 0, 'Client ID', bold)
    worksheet.write(2 , 0, 'Client Name', bold)  
    worksheet.write(3 , 0, 'Report from time', bold)  
    worksheet.write(3 , 3, 'To time', bold) 
    # project_name
    worksheet.merge_range(0 , 1, 0 , 2, project_name)
    worksheet.merge_range(1 , 1, 1 , 2, project_.client_no)
    worksheet.merge_range(2 , 1, 2 , 2, project_.client_name)

    from_time_date = datetime.fromtimestamp(from_time).strftime("%d/%m/%Y")
    to_time_date = datetime.fromtimestamp(to_time).strftime("%d/%m/%Y")

    worksheet.merge_range(3 , 1, 3 , 2, from_time_date)    
    worksheet.write(3 , 4, to_time_date) 

    list_title = ['Component','Task No','Task','Sub task','Description (requirements)',
        'Reference Documents','Assignee','Start time','End  time','Status']
    table_row_num = 5    
    for i in range(len(list_title)):
        worksheet.write(table_row_num , i, list_title[i], bold_border1)
 
    task_query = db.session.query(Task).filter(Task.tenant_id==tenant_id).\
        filter(Task.project_id==project_.id).filter(Task.start_time>=from_time).\
        filter(Task.end_time<=to_time).filter(Task.parent_task_id==None).\
        order_by(Task.component_id.desc(), Task.code.asc())
        # order_by(and_(Task.component_id.desc(), Task.code.asc()))
    add_row = 0 
    for task_ in task_query.all():
        add_row += 1       
        sub_task, task_from_time, task_to_time, task_status = '','','','' 
        for sub_task_ in db.session.query(Task).filter(Task.tenant_id==tenant_id).\
            filter(Task.parent_task_id==task_.id).all():
            sub_task = sub_task + " - " + sub_task_.name + ";"
        if task_.start_time is not None:
            task_from_time = datetime.fromtimestamp(task_.start_time).strftime("%d/%m/%Y")
        if task_.end_time is not None:
            task_to_time = datetime.fromtimestamp(task_.end_time).strftime("%d/%m/%Y")
        if status_file is not None:
            for status_ in status_file:
                if status_["value"] == task_.status:
                    task_status = status_["text"]

        worksheet.write(table_row_num + add_row , 0, task_.component_name, border1)
        worksheet.write(table_row_num + add_row , 1, task_.code, border1)
        worksheet.write(table_row_num + add_row , 2, task_.name, border1)
        worksheet.write(table_row_num + add_row , 3, sub_task, border1)
        worksheet.write(table_row_num + add_row , 4, task_.description, border1)
        worksheet.write(table_row_num + add_row , 5, "", border1)
        worksheet.write(table_row_num + add_row , 6, task_.assignee_name, border1)
        worksheet.write(table_row_num + add_row , 7, task_from_time, border1)
        worksheet.write(table_row_num + add_row , 8, task_to_time, border1)
        worksheet.write(table_row_num + add_row , 9, task_status, border1)


 


    
