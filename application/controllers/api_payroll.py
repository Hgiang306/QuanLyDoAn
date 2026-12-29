from application.extensions import apimanager
from gatco.response import json, text, html
# import model
from application.models.model_payroll import *

# import view
from application.controllers.api_manager import gen_nottification
from application.controllers.helpers.helper_common import (deny_request,data_validation,
        safe_value,gen_name_for_search,add_tenant_id,postprocess_gen_stt,
        cookie_current_uid,filter_tenant_id,cookie_tenant_id)
from application.controllers.export_excel  import category_export_excel
from application.server import app
import time
from math import (floor, ceil)
# from application.extensions import auth
from datetime import datetime, timezone, timedelta
from datetime import date as datetime_date
import calendar
from gatco_restapi.helpers import to_dict

from sqlalchemy.inspection import inspect as inspect

#
# default generated API
def auth_func(request = None, **kw):  
    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_code": "PERMISSION_DENY", "error_message":"Permission deny"}, status=520)

async def pogetm_excel_export(request=None, Model=None, result=None, **kw):
    excel_export = request.args.get("excel")
    if excel_export:
        print("excel_export=======================",excel_export)
        return await category_export_excel(result["objects"], Model.__tablename__,Model.__name__)

def get_many_timesheet_summary(request=None, search_params=None, Model=None, **kw):
    print("request.args========================",request.args)
    department_id = request.args.get('department_id',None)     
    if department_id is None:
        return None     
    ts_ids = [str(id) for id, in db.session.query(TimesheetSummaryDepartment.timesheet_summary_id
        ).filter(TimesheetSummaryDepartment.department_id==department_id).all()]
    ts_ids = list(set(ts_ids))
    if not "filters" in search_params:
        search_params["filters"] = {}
    if not "$and" in search_params["filters"]:
        search_params["filters"]["$and"] = []
    search_params["filters"]["$and"].append({"id": {"$in": ts_ids}})
    print("search_params========================",search_params)

# def get_many_timesheet(request=None, search_params=None, Model=None, **kw):
#     print("request.args========================",request.args)
#     search_name = request.args.get('search_name',None)     
#     if search_name is None:
#         return None     
#     ts_ids = [str(id) for id, in db.session.query(TimesheetSummaryDepartment.timesheet_summary_id
#         ).filter(TimesheetSummaryDepartment.search_name==search_name).all()]
#     ts_ids = list(set(ts_ids))
#     if not "filters" in search_params:
#         search_params["filters"] = {}
#     if not "$and" in search_params["filters"]:
#         search_params["filters"]["$and"] = []
#     search_params["filters"]["$and"].append({"id": {"$in": ts_ids}})
#     print("search_params========================",search_params)
    
### Salary
apimanager.create_api(collection_name='salary', model=Salary,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func, gen_name_for_search,add_tenant_id],
            PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

# ### Adjustment
# apimanager.create_api(collection_name='adjustment', model=Adjustment,
#     methods=['GET', 'POST', 'DELETE', 'PUT'],
#     url_prefix='/api/v1',
#     preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
#             POST=[auth_func, gen_name_for_search,add_tenant_id],
#             PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
#             DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
#     postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
#             PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

# ### PayrollType
# apimanager.create_api(collection_name='payroll_type', model=PayrollType,
#     methods=['GET', 'POST', 'DELETE', 'PUT'],
#     url_prefix='/api/v1',
#     preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
#             POST=[auth_func, gen_name_for_search,add_tenant_id],
#             PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
#             DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
#     postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
#             PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

### Payroll
apimanager.create_api(collection_name='payroll', model=Payroll,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func, gen_name_for_search,add_tenant_id],
            PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

# ### TimesheetSummary
# apimanager.create_api(collection_name='timesheet_summary', model=TimesheetSummary,
#     methods=['GET', 'POST', 'DELETE', 'PUT'],
#     url_prefix='/api/v1',
#     preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id,get_many_timesheet_summary], 
#             POST=[auth_func,gen_name_for_search,add_tenant_id],
#             PUT_SINGLE=[auth_func,gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
#             DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
#     postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
#             PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

### generate employee change history (NotifyUser-notify_user) 
async def do_generate_timesheet_details(request=None, result=None, data=None, Model=None, instance_id=None, **kw):
    # do_manage_payroll_generate_timesheet_details(result)
    do_manage_payroll_generate_timesheet_details(result["id"])
    
    
### Only status approved 
def format_put_timesheet(request=None, data=None, Model=None, **kw):
    keys_arr = []
    for key in data:
        if key in ["status"]: continue
        keys_arr.append(key)
    
    for k in keys_arr:
        del data[k] 

    print("timesheet_status_data================================",data)

### Timesheet
apimanager.create_api(collection_name='timesheet', model=Timesheet,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func, gen_name_for_search,add_tenant_id], 
            PUT_SINGLE=[auth_func,format_put_timesheet],
            PUT_MANY=[deny_request], DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], 
            POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

### EmployeeShift
apimanager.create_api(collection_name='employee_shift', model=EmployeeShift,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func, gen_name_for_search,add_tenant_id],
            PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

# ### ShiftSchedule
# apimanager.create_api(collection_name='shift_schedule', model=ShiftSchedule,
#     methods=['GET', 'POST', 'DELETE', 'PUT'],
#     url_prefix='/api/v1',
#     preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
#             POST=[auth_func, gen_name_for_search,add_tenant_id],
#             PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
#             DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
#     postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
#             PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

### Shift
apimanager.create_api(collection_name='shift', model=Shift,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func,add_tenant_id],
            PUT_SINGLE=[auth_func,add_tenant_id], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)
### AttendanceDevice
apimanager.create_api(collection_name='attendance_device', model=AttendanceDevice,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func,add_tenant_id],
            PUT_SINGLE=[auth_func,add_tenant_id], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

### PublicHoliday
apimanager.create_api(collection_name='public_holiday', model=PublicHoliday,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func,add_tenant_id],
            PUT_SINGLE=[auth_func,add_tenant_id], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)
### OvertimeType
apimanager.create_api(collection_name='overtime_type', model=OvertimeType,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func,gen_name_for_search,add_tenant_id],
            PUT_SINGLE=[auth_func,gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)


#### validate_overtime
def validate_overtime(request=None, data=None, Model=None, instance_id=None,**kw):
    overtime = db.session.query(Overtime).get(instance_id)
    if overtime is None:    return None
    if overtime.status in ["approved", "cancel"]:        
        return json({ "error_code": "OVERTIME_NOT_MODIFIABLE",
        "error_message": "This overtime request has already been approved or canceled and cannot be modified."}, status=520)

#### do_overtime_generate_employee_shift
async def do_overtime_generate_employee_shift(request=None, result=None, data=None, Model=None, instance_id=None, **kw):
    do_manage_payroll_overtime_generate_employee_shift(result["id"])
    
### Overtime
apimanager.create_api(collection_name='overtime', model=Overtime,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func,add_tenant_id],
            PUT_SINGLE=[auth_func,add_tenant_id,validate_overtime], 
            PUT_MANY=[deny_request], DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], 
            POST=[do_overtime_generate_employee_shift], 
            PUT_SINGLE=[do_overtime_generate_employee_shift],  DELETE_SINGLE=[], DELETE_MANY=[]),)

### SalaryAdvance
apimanager.create_api(collection_name='salary_advance', model=SalaryAdvance,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func,add_tenant_id],
            PUT_SINGLE=[auth_func,add_tenant_id], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

### Reimbursement
apimanager.create_api(collection_name='reimbursement', model=Reimbursement,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func,add_tenant_id],
            PUT_SINGLE=[auth_func,add_tenant_id], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)


# ### AttendanceUser
# apimanager.create_api(collection_name='attendance_user', model=AttendanceUser,
#     methods=['GET', 'POST', 'DELETE', 'PUT'],
#     url_prefix='/api/v1',
#     preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
#             POST=[auth_func, gen_name_for_search,add_tenant_id],
#             PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
#             DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
#     postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
#             PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)
# ### AttendanceStatus
# apimanager.create_api(collection_name='attendance_status', model=AttendanceStatus,
#     methods=['GET', 'POST', 'DELETE', 'PUT'],
#     url_prefix='/api/v1',
#     preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
#             POST=[auth_func, gen_name_for_search,add_tenant_id],
#             PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
#             DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
#     postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], POST=[], 
#             PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)


from application.worker.import_data_cate import (
        do_work_add_danhmuc_attendance_status)
#     do_work_add_danhmuc_attendance_status()
@app.route('/api/v1/manage_payroll/generate_attendance_status', methods=["GET"])
async def manage_payroll_generate_attendance_status(request, instance_id = None):
    print('generate_attendance_status=========================')
    tenant_id = cookie_tenant_id(request)
    print("filter_tenant_id", tenant_id)
    if tenant_id is None:
        return json({"error_code": "TENANT_ID_NOT_FOUND", 
            "error_msg": "Tenant Id Is Not Found!"}, status=520)
    # uid = current_uid(request)
    # if uid is None:
    #     return json({"error_code": "SESSION_EXPIRED", "error_msg": "Hết phiên làm việc, vui lòng đăng nhập lại!"}, status=520)
    # if not check_role_or(uid,['admin','system_admin']):
    #     return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)
    do_work_add_danhmuc_attendance_status(tenant_id=tenant_id)   
    return json({"message": "Success!"}, status=200) 

#### do_attendance_log_generate_employee_shift
async def do_attendance_log_generate_employee_shift(request=None, result=None, data=None, 
        Model=None, instance_id=None, **kw):
    do_manage_payroll_attendance_log_generate_employee_shift(result["id"])
    

### AttendanceLog (CheckInOut)
apimanager.create_api(collection_name='attendance_log', model=AttendanceLog,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func, gen_name_for_search,add_tenant_id],
            PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[pogetm_excel_export,postprocess_gen_stt], 
            POST=[do_attendance_log_generate_employee_shift], 
            PUT_SINGLE=[do_attendance_log_generate_employee_shift],  DELETE_SINGLE=[], DELETE_MANY=[]),)

@app.route('/api/v1/manage_payroll/attendance_log/checkinout', methods=["POST"])
async def manage_payroll_attendance_log_checkinout(request, instance_id = None):
    print('manage_payroll_attendance_checkinout=========================')
    tenant_id = cookie_tenant_id(request)
    print("filter_tenant_id", tenant_id)

    if tenant_id is None:
        return json({"error_code": "TENANT_ID_NOT_FOUND", 
            "error_msg": "Tenant Id Is Not Found!"}, status=520)
    
    # uid = current_uid(request)
    # if uid is None:
    #     return json({"error_code": "SESSION_EXPIRED", "error_msg": "Hết phiên làm việc, vui lòng đăng nhập lại!"}, status=520)
    # if not check_role_or(uid,['admin','system_admin']):
    #     return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)
    
    data = request.json
    if data is None:
        return json({"error_code": "INPUT_DATA_ERROR", 
            "error_msg": "INPUT DATA ERROR!"}, status=520)
    
    model_id = data.get('model_id', None)
    status = data.get('status', None)

    attendance = Attendance.query.get(model_id)    
    if attendance is None:
        return json({"error_code": "ATTENDANCE_NOT_FOUND", 
            "error_msg": "Attendance Not Found!"}, status=520)
    
    # CheckInOut
    checkinout = CheckInOut(employee_id=attendance.employee_id,tenant_id=attendance.tenant_id)
    # time_now = floor(time.time())    
    datetime_now = datetime.now().replace(tzinfo=timezone(timedelta(hours=7)))
    time_now = datetime_now.timestamp()
    checkinout.time_log = time_now
    # current_user = auth.current_user(request)
    current_uid = cookie_current_uid(request)
    print("current_uid", current_uid)
    if current_uid is not None:
        checkinout.note = "created_by_user_uid:" + current_uid
    
    attendance.date_ts = time_now
    # attendance.date = time_now.strftime("%Y/%m/%d")
    attendance.date = datetime_now.strftime("%d/%m/%Y")
    if attendance.check_in is None:
        attendance.check_in = datetime_now.strftime("%H:%M")
    else:
        attendance.check_out = datetime_now.strftime("%H:%M")

    db.session.add(checkinout)
    # db.session.add(attendance)
    db.session.flush()
    db.session.commit()

#     do_work_add_danhmuc_attendance_status(tenant_id=tenant_id)   
    return json({"message": "Success!"}, status=200) 

def default_timekeeping(sheet_year,sheet_month,sheet_day=1,
        attendance = {"value":"+","text":"Present(Fullday)","day_factor": 1}):
    default_timekeeping = {}
    start_date=datetime_date(sheet_year, sheet_month, sheet_day) 
    weekday= start_date.weekday()
    monthrange = calendar.monthrange(sheet_year, sheet_month)
    start_time = datetime.combine(start_date, datetime.min.time()).timestamp()
    end_time = start_time + 86400 - 1
    default_timekeeping = {"work_days":0, "annual_leave":0, "unpaid_leave":0, "public_holiday":0, 
        "weekend_work":0, "total_workdays":0, "standard_work_days":0}
    for the_day in range(monthrange[1]):
        if the_day < 10:
            the_day_str = "d0"+str(the_day+1)            
        else:
            the_day_str = "d"+str(the_day+1) 
        if (weekday%7) <5:
            default_timekeeping[the_day_str] = {"value": attendance["value"], "text": attendance["text"],
                "start_time":start_time, "end_time":end_time, "day_factor": attendance["day_factor"]}
            default_timekeeping["work_days"] += 1
            default_timekeeping["standard_work_days"] += 1
        else:
            default_timekeeping[the_day_str] = None
        weekday = weekday + 1
        start_time = start_time + 86400
        end_time = end_time + 86400 
        default_timekeeping["total_workdays"] = default_timekeeping["work_days"]\
            + default_timekeeping["annual_leave"] + default_timekeeping["unpaid_leave"] \
            + default_timekeeping["public_holiday"]*3 + default_timekeeping["weekend_work"]*2     
    return default_timekeeping


def generate_timesheets_from_timesheet_summary(timesheet_summary_data=None):    
    if timesheet_summary_data is None:
        return json({"error_code": "TIMESHEET_SUMMARY_DATA_ERROR", 
            "error_msg": "Timesheet Summary Data Error!"}, status=520)



@app.route('/api/v1/manage_payroll/generate_timesheets', methods=["POST"])
async def manage_payroll_generate_timesheets(request, instance_id = None):
    print('manage_payroll_generate_timesheets=========================')
    tenant_id = cookie_tenant_id(request)
    print("filter_tenant_id", tenant_id)

    if tenant_id is None:
        return json({"error_code": "TENANT_ID_NOT_FOUND", 
            "error_msg": "Tenant Id Is Not Found!"}, status=520)
    
    # uid = current_uid(request)
    # if uid is None:
    #     return json({"error_code": "SESSION_EXPIRED", "error_msg": "Hết phiên làm việc, vui lòng đăng nhập lại!"}, status=520)
    # if not check_role_or(uid,['admin','system_admin']):
    #     return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)
    
    data = request.json
    if data is None:
        return json({"error_code": "INPUT_DATA_ERROR", 
            "error_msg": "INPUT DATA ERROR!"}, status=520)
    
    timesheet_summary_id = data.get('timesheet_summary_id', None)
    print("timesheet_summary_id===============================================",timesheet_summary_id)

    tss_data = TimesheetSummary.query.get(timesheet_summary_id) ##### timesheet_summary_data
    if tss_data is None:
        return json({"error_code": "TIMESHEET_SUMMARY_DATA_ERROR", 
            "error_msg": "Timesheet Summary Data Error!"}, status=520)
    
    default_timekeepings = default_timekeeping(sheet_year=int(tss_data.sheet_year),
        sheet_month=int(tss_data.sheet_month),sheet_day=1)
        # sheet_month=int(tss_data.sheet_month),sheet_day=int(tss_data.sheet_day),signal="+")
    
    department_ids = [str(id) for id, in db.session.query(TimesheetSummaryDepartment.department_id
        ).filter(TimesheetSummaryDepartment.timesheet_summary_id==timesheet_summary_id).all()]
    department_ids = list(set(department_ids))
    for ts_employee in db.session.query(Employee).filter(Employee.department_id.in_(department_ids)).all():
        print(ts_employee) 
        timesheet_new = db.session.query(Timesheet).filter(Timesheet.tenant_id==tss_data.tenant_id).filter(
            Timesheet.timesheet_summary_id==tss_data.id).filter(Timesheet.employee_id==ts_employee.id).first()
        if timesheet_new is None:
            timesheet_new = Timesheet(tenant_id=tss_data.tenant_id,
                timesheet_summary_id=timesheet_summary_id,employee_id=ts_employee.id)
            
        timesheet_new.department_id=ts_employee.department_id
        timesheet_new.sheet_year=tss_data.sheet_year
        timesheet_new.sheet_month=tss_data.sheet_month
        timesheet_new.sheet_day=tss_data.sheet_day
        timesheet_new.start_time=tss_data.start_time
        timesheet_new.end_time=tss_data.end_time
        timesheet_new.employee_code=ts_employee.employee_no
        timesheet_new.employee_name=ts_employee.name
        timesheet_new.employee_name_for_search=ts_employee.name_for_search
        
        for k, v in default_timekeepings.items():
            if hasattr(timesheet_new, k):
                setattr(timesheet_new, k, v)

        timesheet_new.employee = {"employee_no":ts_employee.employee_no,"name":ts_employee.name,
            "name_for_search":ts_employee.name_for_search}
        
        timesheet_new.department = {"department_no":ts_employee.department.department_no,
            "name":ts_employee.department.name,
            "name_for_search":ts_employee.department.name_for_search}
        
        db.session.add(timesheet_new)
        db.session.flush()
    db.session.commit()

    # Timesheet
    #timesheet_summary_id, department_id,employee_id,employee_code,employee_name,employee_name_for_search,
    # code,sheet_year,sheet_day,sheet_day,start_time,end_time,    
    # for k, v in default_timekeepings.items():
        # if hasattr(timesheet_data, k):
        #     setattr(timesheet_data, k, v)

    return json({"message": "Success!"}, status=200) 


# @app.route('/api/v1/manage_payroll/timesheet', methods=["POST"])
# async def manage_payroll_timesheet(request, instance_id = None):
#     print('manage_payroll_timesheet=========================')
#     tenant_id = cookie_tenant_id(request)
#     print("filter_tenant_id", tenant_id)

#     if tenant_id is None:
#         return json({"error_code": "TENANT_ID_NOT_FOUND", 
#             "error_msg": "Tenant Id Is Not Found!"}, status=520)

#     body = request.json
#     sheetid = body.get("sheetid",None)
#     key = body.get("key",None)
#     value = body.get("value",None)
#     if not sheetid or not key or not value:
#         return json({}, status=520)

#     timesheet_data = Timesheet.query.get(body.get("sheetid"))
#     if hasattr(timesheet_data, key):
#         setattr(timesheet_data, key, value)
#     if key == 'dtotal':
#         if timesheet_data.sheet_year is None or timesheet_data.sheet_month is None: 
#             return json({}, status=520)
#         default_timekeepings = default_timekeeping(timesheet_data.sheet_year,
#             timesheet_data.sheet_month,value)
#         for k, v in default_timekeepings.items():
#             if hasattr(timesheet_data, k):
#                 setattr(timesheet_data, k, v)
#     #### đếm lại ngày công ngày phép..
#     # start_date=datetime.date(sheet_year, sheet_month, 1) 
#     # weekday= start_date.weekday()
#     # monthrange = calendar.monthrange(sheet_year, sheet_month)
#     # for day_ in range(monthrange[1]):
#     #     if (weekday%7) <5:
#     #         ret_data["d"+str(day_+1)] = signal
#     #     else:
#     #         ret_data["d"+str(day_+1)] = None
#     #     weekday = weekday + 1

#     # db.session.add(timesheet_data)
#     db.session.commit()
#     result = to_dict(timesheet_data)

#     return json(result, status=200)



@app.route('/api/v1/manage_payroll/generate_payroll_details', methods=["POST"])
async def manage_payroll_generate_payroll_details(request, instance_id = None):
    print('manage_payroll_generate_payroll_details=========================')
    tenant_id = cookie_tenant_id(request)
    print("filter_tenant_id", tenant_id)

    if tenant_id is None:
        return json({"error_code": "TENANT_ID_NOT_FOUND", 
            "error_msg": "Tenant Id Is Not Found!"}, status=520)
    
    # uid = current_uid(request)
    # if uid is None:
    #     return json({"error_code": "SESSION_EXPIRED", "error_msg": "Hết phiên làm việc, vui lòng đăng nhập lại!"}, status=520)
    # if not check_role_or(uid,['admin','system_admin']):
    #     return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)
    
    data = request.json
    if data is None:
        return json({"error_code": "INPUT_DATA_ERROR", 
            "error_msg": "INPUT DATA ERROR!"}, status=520)
    
    payroll_id = data.get('payroll_id', None)
    print("payroll_id===============================================",payroll_id)

    payroll = Payroll.query.get(payroll_id) ##### payroll data object
    if payroll is None:
        return json({"error_code": "PAYROLL_DATA_ERROR", 
            "error_msg": "Payroll Data Error!"}, status=520)
    
    timesheet_summary_id = payroll.timesheet_summary_id    
    tss_data = TimesheetSummary.query.get(timesheet_summary_id) ##### timesheet_summary_data
    if tss_data is None:
        return json({"error_code": "TIMESHEET_SUMMARY_DATA_ERROR", 
            "error_msg": "Timesheet Summary Data Error!"}, status=520)
    #### payroll_detail_attributes
    prd_atts = ["employee","employee_code","employee_name","employee_name_for_search"]
    for timesheet in db.session.query(Timesheet).filter(Timesheet.timesheet_summary_id==timesheet_summary_id).all():
        prd_new = db.session.query(PayrollDetail).filter(PayrollDetail.tenant_id==tss_data.tenant_id).filter(
            PayrollDetail.payroll_id==payroll.id).filter(PayrollDetail.employee_id==timesheet.employee_id).first()
        if prd_new is None:
            prd_new = PayrollDetail(tenant_id=tss_data.tenant_id,payroll_id=payroll.id,
                employee_id=timesheet.employee_id,department_id=timesheet.department_id)            
        
        prd_new.employee=timesheet.employee
        prd_new.employee_code=timesheet.employee_code
        prd_new.employee_name=timesheet.employee_name
        prd_new.employee_name_for_search=timesheet.employee_name_for_search
        
        prd_new.present=timesheet.total_workdays
        prd_new.absent=timesheet.unpaid_leave
        emp_salary = db.session.query(Salary).filter(Salary.tenant_id==tss_data.tenant_id).filter(
            Salary.employee_id==timesheet.employee_id).order_by(Salary.ord.desc()).first()
        if emp_salary is None:
            db.session.add(prd_new)
            db.session.flush()
            continue
        # basic_salary, res_allowance,  
        standard_days = safe_value(timesheet.standard_work_days, 1)     
        prd_new.gross_salary = ((emp_salary.basic_salary or 0) * (prd_new.present or 0) / standard_days
            if standard_days else 0)
        prd_new.allowance_amount = emp_salary.res_allowance or 0
        prd_new.deduction = 0
        prd_new.net_salary = prd_new.gross_salary + prd_new.allowance_amount - prd_new.deduction

        db.session.add(prd_new)
        db.session.flush()    
    db.session.commit()

    return json({"message": "Success!"}, status=200) 


@app.route('/api/v1/manage_payroll/generate_timesheet_details', methods=["POST"])
async def manage_payroll_generate_timesheet_details(request, instance_id = None):
    print('manage_payroll_generate_timesheet_details=========================')
    tenant_id = cookie_tenant_id(request)
    print("filter_tenant_id", tenant_id)

    if tenant_id is None:
        return json({"error_code": "TENANT_ID_NOT_FOUND", 
            "error_msg": "Tenant Id Is Not Found!"}, status=520)
    
    # uid = current_uid(request)
    # if uid is None:
    #     return json({"error_code": "SESSION_EXPIRED", "error_msg": "Hết phiên làm việc, vui lòng đăng nhập lại!"}, status=520)
    # if not check_role_or(uid,['admin','system_admin']):
    #     return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)
    
    data = request.json
    if data is None:
        return json({"error_code": "INPUT_DATA_ERROR", 
            "error_msg": "INPUT DATA ERROR!"}, status=520)
    
    timesheet_id = data.get('timesheet_id', None)
    print("timesheet_id===============================================",timesheet_id)

    # ts_data = Timesheet.query.get(timesheet_id) ##### timesheet_data
    # if ts_data is None:
    #     return json({"error_code": "TIMESHEET_DATA_ERROR", 
    #         "error_msg": "Timesheet Data Error!"}, status=520)
    
    resp = do_manage_payroll_generate_timesheet_details(timesheet_id=timesheet_id)
    if not resp: return json({"error_code": "DO_WORK_ERROR", 
            "error_msg": "DO WORK ERROR!"}, status=520)

    if resp["status"] == 520: return json({"error_code": resp["error_code"], 
            "error_msg": resp["error_msg"]}, status=520)

    # ts_data.regular_seconds = resp["regular_seconds"]
    # ts_data.total_seconds = resp["total_seconds"]
    # db.session.commit()

    return json({"code": "SUCCESS" ,"message": "Success!"}, status=200) 


@app.route('/api/v1/manage_payroll/get_timesheet_details', methods=["POST"])
async def manage_payroll_get_timesheet_details(request, instance_id = None):
    print('manage_payroll_get_timesheet_details=========================')
    tenant_id = cookie_tenant_id(request)
    print("filter_tenant_id", tenant_id)

    if tenant_id is None:
        return json({"error_code": "TENANT_ID_NOT_FOUND", 
            "error_msg": "Tenant Id Is Not Found!"}, status=520)
    
    # uid = current_uid(request)
    # if uid is None:
    #     return json({"error_code": "SESSION_EXPIRED", "error_msg": "Hết phiên làm việc, vui lòng đăng nhập lại!"}, status=520)
    # if not check_role_or(uid,['admin','system_admin']):
    #     return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)
    
    data = request.json
    if data is None:
        return json({"error_code": "INPUT_DATA_ERROR", 
            "error_msg": "INPUT DATA ERROR!"}, status=520)

    resp = do_manage_payroll_get_timesheet_details(filters=data,tenant_id=tenant_id)
    if not resp: return json({"error_code": "DO_WORK_ERROR", 
            "error_msg": "DO WORK ERROR!"}, status=520)

    if resp["status"] == 520: return json({"error_code": resp["error_code"], 
            "error_msg": resp["error_msg"]}, status=520)

    if resp["status"] == 200: 
        return json(resp["result"], status=200)
    # ts_data.regular_seconds = resp["regular_seconds"]
    # ts_data.total_seconds = resp["total_seconds"]
    # db.session.commit()

    return json({}, status=200) 


def do_manage_payroll_generate_timesheet_details(timesheet_id=None):    
    if timesheet_id is None:
        return None
    
    resp = {"status": 200,"code": "SUCCESS" ,"message": "Success!"}
    timesheet = Timesheet.query.get(timesheet_id) ##### timesheet_data   
    if timesheet is None:
        return {"status": 520, "error_code": "TIMESHEET_DATA_ERROR",
            "error_msg": "Timesheet Data Error!"}
    if timesheet.status == "approved":
        return {"status": 520, "error_code": "TIMESHEET_STATUS_APPROVED",
            "error_msg": "Timesheet status approved!"}
    ts_data = to_dict(timesheet)
    timesheet_seconds = {"regular_seconds" : 0 ,  "overtime_seconds" : 0 , "paid_leave_seconds" : 0 , "unpaid_leave_seconds" : 0 ,
        "sick_seconds" : 0 , "vacation_seconds" : 0 , "weekend_seconds" : 0 , "holiday_seconds" : 0 ,
        "others_seconds" : 0 ,"total_seconds" : 0 }  
    
    start_time = ts_data["start_time"]
    end_time = ts_data["end_time"]
    if start_time is None and (not ts_data["sheet_year"] or not ts_data["sheet_month"]
            or not ts_data["sheet_start_day_of_month"]):
        return None
    if start_time is None:
        start_time = datetime.timestamp(datetime(year=int(ts_data["sheet_year"]),
            month=int(ts_data["sheet_month"]),day=int(ts_data["sheet_start_day_of_month"])
            ,tzinfo=timezone(timedelta(hours=7))))
    if end_time is None:
        end_time = datetime.timestamp(datetime(year=int(ts_data["sheet_year"]),
            month=int(ts_data["sheet_month"])+1,day=int(ts_data["sheet_start_day_of_month"])
            ,tzinfo=timezone(timedelta(hours=7)))) 
        
    db.session.query(TimesheetDetail).filter(TimesheetDetail.tenant_id==ts_data["tenant_id"]
        ).filter(TimesheetDetail.timesheet_id==ts_data["id"]).filter(TimesheetDetail.employee_id==
            ts_data["employee_id"]).filter(TimesheetDetail.working_date>=start_time
            ).filter(TimesheetDetail.working_date<=end_time).delete(synchronize_session=False)
    db.session.expire_all()

    working_date = start_time
    while working_date <= end_time:        
        # tsd_new = db.session.query(TimesheetDetail).filter(TimesheetDetail.tenant_id==ts_data["tenant_id"]
        #     ).filter(TimesheetDetail.timesheet_id==ts_data["id"]).filter(TimesheetDetail.department_id
        #     ==ts_data["department_id"]).filter(TimesheetDetail.employee_id==ts_data["employee_id"]
        #     ).filter(TimesheetDetail.working_date==working_date).first()
        # if tsd_new is None:
        tsd_new = TimesheetDetail(tenant_id=ts_data["tenant_id"],timesheet_id=ts_data["id"],
            department_id=ts_data["department_id"],employee_id=ts_data["employee_id"],
            working_date=working_date)
        tsd_key = ["shift1_in_time", "shift1_out_time", "shift1_late_in_sec", "shift1_early_out_sec",
                    "shift2_in_time", "shift2_out_time", "shift2_late_in_sec", "shift2_early_out_sec",
                    "shift3_in_time", "shift3_out_time", "shift3_late_in_sec", "shift3_early_out_sec",
                    "shift4_in_time", "shift4_out_time", "shift4_late_in_sec", "shift4_early_out_sec"]
        key_num = 0
        for shift_data in db.session.query(EmployeeShift).filter(EmployeeShift.employee_id==
            ts_data["employee_id"]).filter(EmployeeShift.working_date==working_date).limit(4).all():        
            setattr(tsd_new, tsd_key[key_num + 0], shift_data.check_in_time)    
            setattr(tsd_new, tsd_key[key_num + 1], shift_data.check_out_time)    
            setattr(tsd_new, tsd_key[key_num + 2], shift_data.late_in_sec)    
            setattr(tsd_new, tsd_key[key_num + 3], shift_data.early_out_sec)
            key_num = key_num + 4
        tsd_new.regular_seconds = - (tsd_new.shift1_in_time or 0) + (tsd_new.shift1_out_time or 0)\
            - (tsd_new.shift2_in_time or 0) + (tsd_new.shift2_out_time or 0)\
            - (tsd_new.shift3_in_time or 0) + (tsd_new.shift3_out_time or 0)\
            - (tsd_new.shift4_in_time or 0) + (tsd_new.shift4_out_time or 0)
        tsd_new.total_seconds = int(tsd_new.regular_seconds or 0) + int(tsd_new.paid_leave_seconds or 0)  
        print("working_date+tsd_new.regular_seconds ====================",working_date, tsd_new.shift1_in_time,tsd_new.shift1_out_time)

        db.session.add(tsd_new)
        db.session.flush()            
        timesheet_seconds["regular_seconds"] = timesheet_seconds["regular_seconds"] + tsd_new.regular_seconds
        timesheet_seconds["total_seconds"] = timesheet_seconds["total_seconds"] + tsd_new.total_seconds
        working_date = working_date + 86400
    timesheet.regular_seconds = timesheet_seconds["regular_seconds"]
    timesheet.total_seconds = timesheet_seconds["total_seconds"]
    timesheet.workdays = ceil(timesheet_seconds["regular_seconds"] / (8*3600) * 100) / 100
    timesheet.total_workdays =  ceil(timesheet_seconds["total_seconds"] / (8*3600) * 100) / 100
    timesheet.standard_workdays = calculate_standard_workdays(start_time=start_time,end_time=end_time)
    
    db.session.commit()
    # return timesheet_seconds
    return resp


def calculate_standard_workdays(start_time=None,end_time=None,workdays=[0,1,2,3,4]):
    if start_time is None or end_time is None:
        return 0
    count_standard_workdays = 0
    the_day = start_time
    while the_day < end_time:
        if datetime.fromtimestamp(the_day).weekday() in workdays:
            count_standard_workdays += 1
        the_day += 24 * 3600
    return count_standard_workdays


def do_manage_payroll_get_timesheet_details(filters={},tenant_id=None,do_commit = False): 
    if tenant_id is None:
        return {"status": 520, "error_code": "TIMESHEET_DATA_ERROR",
            "error_msg": "Timesheet Data Error!"}   
    resp = {"status": 200,"result": {}}
    timesheet_id = filters.get("timesheet_id")
    employee_id = filters.get("employee_id")
    department_id = filters.get("department_id")    
    sheet_year = filters.get("sheet_year")
    sheet_month = filters.get("sheet_month")
    sheet_start_day_of_month = filters.get("sheet_start_day_of_month")
    start_time = filters.get("start_time")
    end_time = filters.get("end_time")

    if employee_id is None: return resp
    # timesheet = Timesheet.query.get(timesheet_id) ##### timesheet_data   
    # if timesheet is None:
    #     return {"status": 520, "error_code": "TIMESHEET_DATA_ERROR",
    #         "error_msg": "Timesheet Data Error!"}
    # ts_data = to_dict(timesheet)
    timesheet_seconds = {"regular_seconds" : 0 ,  "overtime_seconds" : 0 , "paid_leave_seconds" : 0 , "unpaid_leave_seconds" : 0 ,
        "sick_seconds" : 0 , "vacation_seconds" : 0 , "weekend_seconds" : 0 , "holiday_seconds" : 0 ,
        "others_seconds" : 0 ,"total_seconds" : 0 }  
    
    if start_time is None and (not sheet_year or not sheet_month or not sheet_start_day_of_month):
        return None
    if start_time is None:
        start_time = datetime.timestamp(datetime(year=int(sheet_year), month=int(sheet_month),
            day=int(sheet_start_day_of_month),tzinfo=timezone(timedelta(hours=7))))
    if end_time is None:
        end_time = datetime.timestamp(datetime(year=int(sheet_year),month=int(sheet_month)+1,
            day=int(sheet_start_day_of_month),tzinfo=timezone(timedelta(hours=7)))) 

    resp["result"]["objects"] = []
    working_date = start_time
    while working_date <= end_time:        
        # tsd_new = db.session.query(TimesheetDetail).filter(TimesheetDetail.tenant_id==ts_data["tenant_id"]
        #     ).filter(TimesheetDetail.timesheet_id==ts_data["id"]).filter(TimesheetDetail.department_id
        #     ==ts_data["department_id"]).filter(TimesheetDetail.employee_id==ts_data["employee_id"]
        #     ).filter(TimesheetDetail.working_date==working_date).first()
        # if tsd_new is None:
        tsd_new = TimesheetDetail(tenant_id=tenant_id,department_id=department_id,
            employee_id=employee_id,working_date=working_date)
        tsd_key = ["shift1_in_time", "shift1_out_time", "shift1_late_in_sec", "shift1_early_out_sec",
                    "shift2_in_time", "shift2_out_time", "shift2_late_in_sec", "shift2_early_out_sec",
                    "shift3_in_time", "shift3_out_time", "shift3_late_in_sec", "shift3_early_out_sec",
                    "shift4_in_time", "shift4_out_time", "shift4_late_in_sec", "shift4_early_out_sec"]
        key_num = 0
        for shift_data in db.session.query(EmployeeShift).filter(EmployeeShift.employee_id==
            employee_id).filter(EmployeeShift.working_date==working_date).limit(4).all():        
            setattr(tsd_new, tsd_key[key_num + 0], shift_data.check_in_time)    
            setattr(tsd_new, tsd_key[key_num + 1], shift_data.check_out_time)    
            setattr(tsd_new, tsd_key[key_num + 2], shift_data.late_in_sec)    
            setattr(tsd_new, tsd_key[key_num + 3], shift_data.early_out_sec)
            key_num = key_num + 4
        tsd_new.regular_seconds = - (tsd_new.shift1_in_time or 0) + (tsd_new.shift1_out_time or 0)\
            - (tsd_new.shift2_in_time or 0) + (tsd_new.shift2_out_time or 0)\
            - (tsd_new.shift3_in_time or 0) + (tsd_new.shift3_out_time or 0)\
            - (tsd_new.shift4_in_time or 0) + (tsd_new.shift4_out_time or 0)
        tsd_new.total_seconds = int(tsd_new.regular_seconds or 0) + int(tsd_new.paid_leave_seconds or 0)  
        print("working_date+tsd_new.regular_seconds ====================",working_date, tsd_new.shift1_in_time,tsd_new.shift1_out_time)
        if do_commit:
            db.session.add(tsd_new)
            db.session.flush()            
        timesheet_seconds["regular_seconds"] = timesheet_seconds["regular_seconds"] + tsd_new.regular_seconds
        timesheet_seconds["total_seconds"] = timesheet_seconds["total_seconds"] + tsd_new.total_seconds
        resp["result"]["objects"].append(to_dict(tsd_new))
        working_date = working_date + 86400
    resp["result"]["regular_seconds"] = timesheet_seconds["regular_seconds"]
    resp["result"]["total_seconds"] = timesheet_seconds["total_seconds"]
    resp["result"]["workdays"] = ceil(timesheet_seconds["regular_seconds"] / (8*3600) * 100) / 100
    resp["result"]["total_workdays"] =  ceil(timesheet_seconds["total_seconds"] / (8*3600) * 100) / 100
    resp["result"]["standard_workdays"] = calculate_standard_workdays(start_time=start_time,end_time=end_time)

    if do_commit:
        db.session.commit()
    # return timesheet_seconds
    return resp



def do_manage_payroll_attendance_log_generate_employee_shift(attendance_log_id=None):    
    if attendance_log_id is None:
        return None
    
    resp = {"status": 200,"code": "SUCCESS" ,"message": "Success!"}
    attendance_log = AttendanceLog.query.get(attendance_log_id) ##### attendance_log_data   
    if attendance_log is None:
        return {"status": 520, "error_code": "ATTENDANCE_LOG_ERROR",
            "error_msg": "Attendance Log Error!"}
    tenant_id = attendance_log.tenant_id
    if tenant_id is None:           
        return None

    print("do_manage_payroll_attendance_log_generate_employee_shift===============================")
    if attendance_log.employee_no is None or attendance_log.log_at is None:
        return None

    al_employee = db.session.query(Employee).filter(Employee.employee_no==attendance_log.employee_no
        ).filter(Employee.tenant_id==tenant_id).first()
    if al_employee is None:         
        return None

    attendance_log.employee_id = al_employee.id
    attendance_log.processed = (attendance_log.processed or 0)+ 1

    employee_shift = EmployeeShift(tenant_id=tenant_id)
    
    employee_shift.employee_id = al_employee.id
    employee_shift.employee_no = al_employee.employee_no
    employee_shift.employee_name =  al_employee.name

    working_date = datetime.fromtimestamp(attendance_log.log_at).replace(
        hour=0, minute=0, second=0, microsecond=0).timestamp()
    employee_shift.working_date = working_date
    # if al_employee.department_id is not None:
    al_shift = db.session.query(Shift).filter(Shift.department_id==al_employee.department_id).filter(
        Shift.designation_id==al_employee.designation_id).filter(Shift.tenant_id==tenant_id).first()   
    # if al_shift is None:            
    #     return None

    # employee_shift.shift_id = al_shift.id
    # employee_shift.shift_no = al_shift.shift_no
    # employee_shift.shift_name = al_shift.shift_name
    # employee_shift.shift_in_time = al_shift.shift_in_time
    # employee_shift.shift_out_time = al_shift.shift_out_time
    # employee_shift.latest_in_time = al_shift.latest_in_time
    # employee_shift.earliest_out_time  = al_shift.earliest_out_time

    # .replace(hour=0, minute=0, second=0, microsecond=0)
    # employee_shift.unit_labor = al_shift.unit_labor

    
    employee_shift.check_in_time = None
    employee_shift.check_out_time = None

    employee_shift.late_in_sec = None
    employee_shift.early_out_sec = None
    # employee_shift.# overtime_sec = None
    employee_shift.coefficient = None
    # shift_type =  db.Column(String(), default="regular", index=True)
    # #đã tính lương
    employee_shift.note = None
    
    db.session.add(employee_shift)
    db.session.flush()
    db.session.commit()
    print("do_manage_payroll_attendance_log_generate_employee_shift==done===============================")
    print("attendance_log_id==========",attendance_log_id)
    # return timesheet_seconds
    return resp


def do_manage_payroll_overtime_generate_employee_shift(overtime_id=None):    
    print("do_manage_payroll_overtime_generate_employee_shift===============================")
    if overtime_id is None:
        print("overtime_id Error!")
        return None
    
    resp = {"status": 200,"code": "SUCCESS" ,"message": "Success!"}
    overtime_rec = Overtime.query.get(overtime_id) ##### overtime_rec_data   
    if overtime_rec is None:        
        print("Overtime record Error!")
        return None
    
    # if overtime_rec.status != "approved":   
    #     print("Overtime approved Error!")    
    #     return None
    
    tenant_id = overtime_rec.tenant_id
    if tenant_id is None:        
        print("tenant_id Error!")       
        return None
    
    if overtime_rec.employee_id is None:   
        print("Overtime approved Error!")    
        return None
    
    employee_rec = Employee.query.get(overtime_rec.employee_id)
    if employee_rec is None:   
        print("Employee record Error!")    
        return None
    
    if overtime_rec.shift_id is None:   
        print("Overtime approved Error!")    
        return None
    
    shift_rec = Shift.query.get(overtime_rec.shift_id)
    if shift_rec is None:   
        print("Shift record Error!")    
        return None
    print("shift_rec========================",shift_rec)
    
    employee_shift = EmployeeShift(tenant_id=tenant_id)
    employee_shift.employee_id = employee_rec.id
    employee_shift.employee_no = employee_rec.employee_no
    employee_shift.employee_name = employee_rec.name
    employee_shift.shift_id = shift_rec.id
    employee_shift.shift_no = shift_rec.code
    employee_shift.shift_name = shift_rec.name
    employee_shift.shift_in_time = shift_rec.in_time
    employee_shift.shift_out_time = shift_rec.out_time
    employee_shift.working_date = overtime_rec.working_date
    employee_shift.check_in_time = overtime_rec.overtime_start_time
    employee_shift.check_out_time = overtime_rec.overtime_end_time
    if overtime_rec.working_date is None and overtime_rec.overtime_start_time is not None:
        working_date_timestamp = None
        if overtime_rec.overtime_start_time is not None:
            working_date_timestamp = overtime_rec.overtime_start_time
        if overtime_rec.overtime_end_time is not None:
            working_date_timestamp = overtime_rec.overtime_end_time
        employee_shift.working_date = datetime.fromtimestamp(working_date_timestamp).replace(
            hour=0, minute=0, second=0, microsecond=0, tzinfo=timezone(timedelta(hours=7))).timestamp()
        
    if employee_shift.working_date is not None and shift_rec.latest_in_time is not None:
        lit_parts = shift_rec.latest_in_time.split(':')
        lit_seconds = (int(lit_parts[0]) * 3600) + (int(lit_parts[1]) * 60)
        employee_shift.latest_in_time = employee_shift.working_date + (lit_seconds or 0)
    if employee_shift.working_date is not None and shift_rec.latest_in_time is not None:
        eot_parts = shift_rec.earliest_out_time.split(':')
        eot_seconds = (int(eot_parts[0]) * 3600) + (int(eot_parts[1]) * 60)
        employee_shift.earliest_out_time = employee_shift.working_date + (eot_seconds or 0)

    overtime_sec = 0 if overtime_rec.overtime_end_time is None else overtime_rec.overtime_end_time - (
        overtime_rec.overtime_start_time or 0)
    employee_shift.overtime_sec = overtime_sec

    employee_shift.unit_labor = shift_rec.unit_labor
    employee_shift.coefficient = overtime_rec.coefficient
    employee_shift.note = overtime_rec.note

    print("employee_shift========================",employee_shift)
    db.session.add(employee_shift)
    db.session.flush()
    db.session.commit()
    
    return resp
    
    # column_attrs = inspect(Overtime).column_attrs.keys()
    # print("column_attrs===========================",column_attrs)
    # ignore_keys = ["id", "created_at", "updated_at", "deleted", "deleted_at"]
    
    # employee_shift = EmployeeShift(tenant_id=tenant_id)
    # for key in column_attrs:
    #     if key in ignore_keys:
    #         continue
    #     if hasattr(employee_shift, key):
    #         setattr(employee_shift, key, getattr(overtime_obj,key))


    # print("do_manage_payroll_attendance_log_generate_employee_shift===============================")
    # if attendance_log.employee_no is None or attendance_log.log_at is None:
    #     return None

    # al_employee = db.session.query(Employee).filter(Employee.employee_no==attendance_log.employee_no
    #     ).filter(Employee.tenant_id==tenant_id).first()
    # if al_employee is None:         
    #     return None

    # attendance_log.employee_id = al_employee.id
    # attendance_log.processed = (attendance_log.processed or 0)+ 1

    # employee_shift = EmployeeShift(tenant_id=tenant_id)
    
    # employee_shift.employee_id = al_employee.id
    # employee_shift.employee_no = al_employee.employee_no
    # employee_shift.employee_name =  al_employee.name

    # working_date = datetime.fromtimestamp(attendance_log.log_at).replace(
    #     hour=0, minute=0, second=0, microsecond=0).timestamp()
    # employee_shift.working_date = working_date
    # # if al_employee.department_id is not None:
    # al_shift = db.session.query(Shift).filter(Shift.department_id==al_employee.department_id).filter(
    #     Shift.designation_id==al_employee.designation_id).filter(Shift.tenant_id==tenant_id).first()   
    # # if al_shift is None:            
    # #     return None

    # # employee_shift.shift_id = al_shift.id
    # # employee_shift.shift_no = al_shift.shift_no
    # # employee_shift.shift_name = al_shift.shift_name
    # # employee_shift.shift_in_time = al_shift.shift_in_time
    # # employee_shift.shift_out_time = al_shift.shift_out_time
    # # employee_shift.latest_in_time = al_shift.latest_in_time
    # # employee_shift.earliest_out_time  = al_shift.earliest_out_time

    # # .replace(hour=0, minute=0, second=0, microsecond=0)
    # # employee_shift.unit_labor = al_shift.unit_labor

    
    # employee_shift.check_in_time = None
    # employee_shift.check_out_time = None

    # employee_shift.late_in_sec = None
    # employee_shift.early_out_sec = None
    # # employee_shift.# overtime_sec = None
    # employee_shift.coefficient = None
    # # shift_type =  db.Column(String(), default="regular", index=True)
    # # #đã tính lương
    # employee_shift.note = None
    

