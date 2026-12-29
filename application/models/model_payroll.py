""" Module represents a Payroll """

from sqlalchemy import ( Column, String, Integer, SmallInteger, BigInteger, DateTime, 
    Date, Boolean, DECIMAL, Text, ForeignKey, UniqueConstraint, JSON, Index, Float)
# from sqlalchemy.orm import relationship, backref
# from sqlalchemy.orm.collections import attribute_mapped_collection
# from sqlalchemy.ext.hybrid import hybrid_property

from sqlalchemy.orm import *
from application.database import db
from application.database.model import CommonModel
from sqlalchemy.dialects.postgresql import UUID, JSONB
from application.models.models import Employee
# from sqlalchemy import or_, and_

# Luong co ban + Phu cap - Chính sách lương
class Salary(CommonModel):
    __tablename__ = 'salary'
    employee_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'employee.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    employee = db.relationship("Employee")
    name = db.Column(db.String())
    name_for_search = db.Column(db.String())
    code = db.Column(db.String())
    basic_salary = db.Column(db.Float()) ### lương cơ bản
    res_allowance = db.Column(db.Float()) ### responsibility_allowance - lương trách nhiệm
    # adjustments = db.relationship('Adjustment', cascade="all, delete-orphan")   
    note = db.Column(db.Text())
    ordinal = db.Column(db.Integer(), default=10) ## ordinal priority mức độ ưu tiên
    active = db.Column(Boolean(), default=True) 
    tenant_id = db.Column(String(), index=True)    
    # __table_args__ = (UniqueConstraint('employee_id', 'tenant_id', name='employee_salary_tenant_id_uc'),)

 
class PublicHoliday(CommonModel):
    __tablename__ = 'public_holiday'
    name = db.Column(db.String())
    name_vi = db.Column(db.String())
    code = db.Column(db.String())
    date = db.Column(db.BigInteger()) 
    lunar_date = db.Column(db.String()) 
    duration = db.Column(db.Float())
    start_time = db.Column(BigInteger(), nullable=False) #cả tháng Ví dụ 2/9/2025 00:00
    end_time = db.Column(BigInteger(), nullable=False) #cả tháng Ví dụ 2/9/2025 23:59
    note = db.Column(db.Text())
    active = db.Column(db.Boolean(), default=True) 
    tenant_id = db.Column(String(), index=True)   
 
# class Adjustment(CommonModel):
#     __tablename__ = 'adjustment'
#     salary_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
#         'salary.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
#     salary = db.relationship("Salary")
#     name = db.Column(db.String())
#     name_for_search = db.Column(db.String())
#     code = db.Column(db.String())
#     type = db.Column(db.SmallInteger(), default=1) #### 1=allowances, 2=bonus, 3=deduction
#     value = db.Column(db.Float())
#     note = db.Column(db.Text())
#     active = db.Column(db.Boolean(), default=True) 
#     tenant_id = db.Column(String(), index=True)   

# class ShiftSchedule(CommonModel):
#     __tablename__ = 'shift_schedule'
#     name = db.Column(db.String(), nullable=False)
#     name_for_search = db.Column(db.String(), nullable=False)
#     code = db.Column(db.String(), nullable=False)
#     description = db.Column(db.Text())  
#     note = db.Column(db.Text())
#     active = db.Column(db.Boolean(), default=True) 
#     tenant_id = db.Column(String(), index=True)   

class Shift(CommonModel):
    __tablename__ = 'shift'
    department_id = db.Column(UUID(as_uuid=True), db.ForeignKey('department.id', 
        onupdate='cascade', ondelete='cascade'), nullable=True)    
    department_no = db.Column(String())
    department_name = db.Column(String())
    designation_id = db.Column(UUID(as_uuid=True), db.ForeignKey('designation.id', 
        onupdate='cascade', ondelete='cascade'), nullable=True)     
    # designation_no = db.Column(String())
    designation_name = db.Column(String())    

    name = db.Column(db.String(), nullable=False)
    # name_for_search = db.Column(db.String(), nullable=False)
    code = db.Column(db.String(), nullable=False)
    description = db.Column(db.Text())  
    in_time = db.Column(db.String()) # Giờ vào  08:00
    out_time = db.Column(db.String()) #- Giờ ra 12:00
    latest_in_time = db.Column(db.String()) # Giờ vào  09:00 ### Giờ chậm nhất được tính 
    earliest_out_time = db.Column(db.String()) # Giờ ra  16:00 ### Giờ sớm nhất được tính 
    unit_labor = db.Column(db.Float(), default=1) ## Đếm công (man-day) đếm công

    is_night_shift = db.Column(db.Boolean(), default=False) 
    
    note = db.Column(db.Text())
    ordinal = db.Column(Integer, index=True, default=1)  # Stt priority
    active = db.Column(db.Boolean(), default=True) 
    days_of_weeks = db.Column(JSONB())  #Null là tất cả các ngày trong tuần, [0,1,2,3,4,5,6] 
    tenant_id = db.Column(String(), index=True)


class AttendanceDevice (CommonModel): #### Bảng máy chấm công.
    __tablename__ = 'attendance_device'
    name = db.Column(db.String(), nullable=False)
    code = db.Column(db.String(), nullable=False)
    location = db.Column(db.String())
    lat = db.Column(db.Float())
    lng = db.Column(db.Float())
    connect_type = db.Column(db.String()) ### TCP,
    gate_com = db.Column(db.SmallInteger(), default=0) 
    ip_address = db.Column(db.String())  ### 192.168.1.201
    password = db.Column(db.String())
    port = db.Column(db.String())
    load_circle = db.Column(db.BigInteger(), default=60) ### seconds
    error_time = db.Column(db.BigInteger(), default=60)  ### seconds
    serial_no = db.Column(db.String())
    register_no = db.Column(db.String())
    note = db.Column(db.Text())
    active = db.Column(db.Boolean(), default=True) 
    tenant_id = db.Column(String(), index=True)   


# class AttendanceUser (CommonModel): #### Bảng máy chấm công.
#     __tablename__ = 'attendance_user'
#     code = db.Column(db.String(), nullable=False)
#     name = db.Column(db.String(), nullable=False)
#     name_for_search = db.Column(db.String(), nullable=False)

#     note = db.Column(db.Text())
#     active = db.Column(db.Boolean(), default=True) 
#     tenant_id = db.Column(String(), index=True)   

# class AttendanceStatus (CommonModel): #### Kí hiệu chấm công.
#     __tablename__ = 'attendance_status'
#     code = db.Column(db.String(), nullable=False)
#     name = db.Column(db.String(), nullable=False)
#     name_for_search = db.Column(db.String(), nullable=False)
#     name_en = db.Column(db.String())
#     ord = db.Column(db.Integer(), default=10) ## ordinal priority mức độ ưu tiên
#     day_factor = db.Column(db.Float(), default=1)

#     note = db.Column(db.Text())
#     active = db.Column(db.Boolean(), default=True) 
#     tenant_id = db.Column(String(), index=True)   
    # __table_args__ = (UniqueConstraint('code', 'tenant_id', name='attendance_status_code_tenant_id_uc'),)

# class PayrollType(CommonModel): ### Bảng lương tổng hợp gắn với đơn vị, phòng ban
#     __tablename__ = 'payroll_type'
    
#     code = db.Column(db.String(), nullable=False)
#     name = db.Column(db.String(), nullable=False)
#     name_for_search = db.Column(db.String(), nullable=False)
#     keywords = db.Column(db.String())

#     sheet_day = db.Column(SmallInteger(), default=1)
#     wage_type = db.Column(db.String())

#     manager_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id', 
#         onupdate='cascade', ondelete='cascade'))
#     manager = db.relationship("Employee", foreign_keys='PayrollType.manager_id')
#     observer_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id', 
#         onupdate='cascade', ondelete='cascade'))
#     observer = db.relationship("Employee", foreign_keys='PayrollType.observer_id' )

#     departments = db.relationship('Department', secondary="payroll_types_departments") ###### Phòng ban áp dụng 
#     configure_columns  = db.Column(JSONB()) #### cấu hình danh sách cột

#     note = db.Column(Text)
#     active = db.Column(db.Boolean(), default=True) 
#     tenant_id = db.Column(String(), index=True)   

# class PayrollTypeDepartment(db.Model): ### Bảng lương tổng hợp gắn với đơn vị, phòng ban
#     __tablename__ = 'payroll_types_departments'

#     department_id = db.Column(db.ForeignKey('department.id', ondelete='cascade'), primary_key=True)
#     payroll_type_id = db.Column(db.ForeignKey('payroll_type.id', onupdate='cascade'), primary_key=True)
#     created_at = db.Column(BigInteger(), index=True)
#     tenant_id = db.Column(String(), index=True)   

class Payroll(CommonModel): ### Bảng lương tổng hợp gắn với đơn vị, phòng ban
    __tablename__ = 'payroll'
    
    code = db.Column(db.String(), nullable=False)
    name = db.Column(db.String(), nullable=False)
    name_for_search = db.Column(db.String(), nullable=False)   

    sheet_year = db.Column(SmallInteger())
    sheet_month = db.Column(SmallInteger())
    sheet_start_day_of_month = db.Column(SmallInteger(), default=1)
    start_time = db.Column(BigInteger())
    end_time = db.Column(BigInteger())

    departments = db.relationship('Department', secondary="payrolls_departments")   
    details = db.relationship('PayrollDetail', cascade="all, delete-orphan")   
    # timesheet_summary_id = db.Column(UUID(as_uuid=True), db.ForeignKey('timesheet_summary.id',
    #     onupdate='cascade', ondelete='cascade'), nullable=True) 
    # timesheet_summary = db.Column(JSONB()) 
    
    note = db.Column(Text)
    status = db.Column(String(),default="pending") #pending, approved
    tenant_id = db.Column(String(), index=True)   

    '''The Payroll Table stores the payroll cut-offs of the company. The system relies on this 
    table on how to compute the employees' payslips. The system will also fetch the employees' 
    attendances between the cut-off's date range. '''

class PayrollDepartment(db.Model): ### Bảng lương tổng hợp gắn với đơn vị, phòng ban
    __tablename__ = 'payrolls_departments'

    department_id = db.Column(db.ForeignKey('department.id', ondelete='cascade'), primary_key=True)
    payroll_id = db.Column(db.ForeignKey('payroll.id', onupdate='cascade'), primary_key=True)
    created_at = db.Column(BigInteger(), index=True)
    tenant_id = db.Column(String(), index=True)   

class PayrollDetail(CommonModel): ### Bảng lương chi tiết theo từng nhân viên
    __tablename__ = 'payroll_detail'

    payroll_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'payroll.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    payroll = db.relationship("Payroll")
    department_id = db.Column(UUID(as_uuid=True), db.ForeignKey('department.id', 
        onupdate='cascade', ondelete='cascade'), nullable=True)    
    # department = db.relationship("Department")    
    employee_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id', 
        onupdate='cascade', ondelete='cascade'), nullable=False)
    employee = db.Column(JSONB())   
    employee_code = db.Column(String())
    employee_name = db.Column(String())
    employee_name_for_search = db.Column(String())
    present = db.Column(db.SmallInteger(), default=0)
    absent = db.Column(db.SmallInteger(), default=0)
    gross_salary = db.Column(db.Integer(), default=0)
    allowance_amount = db.Column(db.Integer(), default=0)
    allowances = db.Column(db.Text())
    deduction = db.Column(db.Integer(), default=0)
    deductions = db.Column(db.Text())
    net_salary = db.Column(db.Integer(), default=0)
    # date_created = db.Column(db.BigInteger(), default=0)

    active = db.Column(db.Boolean(), default=True) 
    tenant_id = db.Column(String(), index=True)  
    
    # process_steps = db.relationship('ProcessStep', cascade="all, delete-orphan")  

    # __table_args__ = (UniqueConstraint('id_identifier', 'tenant_id', name='employee_id_identifier_tenant_id_uc'),)    
    # __table_args__ = (UniqueConstraint('email', 'tenant_id', name='employee_email_tenant_id_uc'),)


# class Payslip(CommonModel):
#     __tablename__ = 'payslip'
#     payroll_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
#         'payroll.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
#     payroll = db.relationship("Payroll")
#     name = db.Column(db.String(), nullable=False)
#     name_for_search = db.Column(db.String(), nullable=False)
#     code = db.Column(db.String(), nullable=False)
#     present = db.Column(db.SmallInteger(), default=0)
#     absent = db.Column(db.SmallInteger(), default=0)
#     gross_salary = db.Column(db.Integer(), default=0)
#     allowance_amount = db.Column(db.Integer(), default=0)
#     allowances = db.Column(db.Text())
#     deduction = db.Column(db.Integer(), default=0)
#     deductions = db.Column(db.Text())
#     net_salary = db.Column(db.Integer(), default=0)
#     date_created = db.Column(db.BigInteger(), default=0)
#     active = db.Column(db.Boolean(), default=True) 
#     tenant_id = db.Column(String(), index=True)  

#     '''The Payslip Table stores the payslip details of each employee for a certain payroll. This 
#     table contains the number of presents, absences, late of the employee. The Allowances and 
#     Deductions JSON Data of employees is also stored in this table.''' 
    
#     # process_steps = db.relationship('ProcessStep', cascade="all, delete-orphan")  

#     # __table_args__ = (UniqueConstraint('id_identifier', 'tenant_id', name='employee_id_identifier_tenant_id_uc'),)    
#     # __table_args__ = (UniqueConstraint('email', 'tenant_id', name='employee_email_tenant_id_uc'),)

# class TimesheetSummary(CommonModel): ###Bảng Công tổng hợp
#     __tablename__ = 'timesheet_summary'

#     code = db.Column(db.String(), nullable=False)
#     name = db.Column(db.String(), nullable=False)
#     name_for_search = db.Column(db.String(), nullable=False)

#     timesheet_summary_type = db.Column(SmallInteger, default= 1) #### (1 = Công buổi, 2 = Công giờ) enum(IN/OUT/UNK)	Nếu máy hỗ trợ phân biệt
#     sheet_year = db.Column(SmallInteger())
#     sheet_month = db.Column(SmallInteger())
#     sheet_day = db.Column(SmallInteger(), default= 1)
#     start_time = db.Column(BigInteger())
#     end_time = db.Column(BigInteger())

#     from_attendance  = db.Column(SmallInteger, default= 1) 
#     # departments = db.relationship('Department', secondary="timesheet_summarys_departments")
#     # department_id = db.Column(UUID(as_uuid=True), db.ForeignKey('department.id', 
#     #     onupdate='cascade', ondelete='cascade'), nullable=True)
#     # department = db.relationship("Department")    
#     # timesheets = db.relationship('Timesheet', cascade="all, delete-orphan")
    
#     note = db.Column(Text)
    
#     active = db.Column(Boolean(), default=True) 
#     tenant_id = db.Column(String(), index=True)   
#     __table_args__ = (UniqueConstraint( 'employee_id','sheet_year','sheet_month',name='uc_employee_timesheet'),)

# class TimesheetSummaryDepartment(db.Model): ### Bảng công tổng hợp gắn với đơn vị, phòng ban
#     __tablename__ = 'timesheet_summarys_departments'
#     department_id = db.Column(db.ForeignKey('department.id', ondelete='cascade'), primary_key=True)
#     timesheet_summary_id = db.Column(db.ForeignKey('timesheet_summary.id', onupdate='cascade'), primary_key=True)
#     created_at = db.Column(BigInteger(), index=True)
#     tenant_id = db.Column(String(), index=True)   

class OvertimeType(CommonModel): ### Bảng Loại Phiếu Tăng ca
    __tablename__ = 'overtime_type'    
    code = db.Column(db.String(), nullable=False)
    name = db.Column(db.String(), nullable=False)
    name_for_search = db.Column(db.String(), nullable=True)

    coefficient = db.Column(Float(), default=1)

    note = db.Column(Text())
    status = db.Column(String(), default="pending") #pending, approved
    active = db.Column(Boolean(), default=True) 
    tenant_id = db.Column(String(), index=True)   


class Overtime(CommonModel): ### Bảng Phiếu Tăng ca
    __tablename__ = 'overtime'
    creator_employee_id = db.Column(UUID(as_uuid=True)) #ke toan nào tạo hoặc hệ thống
    creator_no = db.Column(String())
    creator_name = db.Column(String())
    creator_email = db.Column(String())

    report_to = db.Column(UUID(as_uuid=True))
    report_to_id = db.Column(UUID(as_uuid=True)) #employee _id nguoi duyet
    report_to_no = db.Column(String())
    report_to_name = db.Column(String(255))
    
    department_id = db.Column(UUID(as_uuid=True))  
    department_no = db.Column(String())
    department_name = db.Column(String())

    employee_id = db.Column(UUID(as_uuid=True))
    employee_no = db.Column(String())
    employee_name = db.Column(String())
    employee_name_for_search = db.Column(String())

    shift_id = db.Column(UUID(as_uuid=True), index=True)
    shift_no = db.Column(String(), index=True)
    shift_name = db.Column(String())
    working_date = db.Column(db.BigInteger(), index=True)

    overtime_start_time = db.Column(BigInteger(), nullable=False) #cả tháng Ví dụ 3/9/2025
    overtime_end_time = db.Column(BigInteger(), nullable=False) #cả tháng Ví dụ 3/10/2025

    overtime_type_id = db.Column(String()) # phân loại Overtime -từ phân loại này sẽ ra hệ số
    overtime_type_no = db.Column(String()) # phân loại Overtime -từ phân loại này sẽ ra hệ số
    overtime_type_name = db.Column(String()) # phân loại Overtime -từ phân loại này sẽ ra hệ số
    coefficient = db.Column(Float(), default=1)

    content = db.Column(Text())
    note = db.Column(Text())
    status = db.Column(String(), default="pending") #pending, approved
    tenant_id = db.Column(String(), index=True)  


class Timesheet(CommonModel): ###Bảng Công chi tiết
    __tablename__ = 'timesheet'
    code = db.Column(String())

    creator_employee_id = db.Column(UUID(as_uuid=True)) #ke toan nào tạo hoặc hệ thống
    creator_name = db.Column(String())
    creator_email = db.Column(String())

    report_to = db.Column(UUID(as_uuid=True))
    report_to_id = db.Column(UUID(as_uuid=True)) #employee _id nguoi duyet
    report_to_name = db.Column(String(255))
    
    department_id = db.Column(UUID(as_uuid=True))  
    department_no = db.Column(String())
    department_name = db.Column(String())

    employee_id = db.Column(UUID(as_uuid=True))
    employee_no = db.Column(String())
    employee_name = db.Column(String())
    employee_name_for_search = db.Column(String())

    sheet_year = db.Column(SmallInteger(), nullable=False)
    sheet_month = db.Column(SmallInteger(), nullable=False)
    sheet_start_day_of_month = db.Column(SmallInteger(), default=1) # ngay bắt đầu tính lương của tháng

    start_time = db.Column(BigInteger(), nullable=False) #cả tháng Ví dụ 3/9/2025
    end_time = db.Column(BigInteger(), nullable=False) #cả tháng Ví dụ 3/10/2025

    details = db.relationship('TimesheetDetail', cascade="all, delete-orphan")

    workdays = db.Column(Float(), default=0)  ### Số ngày công ## work_day, ngay_cong # trừ tất cả các loại ngày nghỉ. Tất các ngày đi làm không phải OT có checkin checkout

    paid_leave_days = db.Column(Float(),default=0) ### Ngày nghỉ có phép, có lương 
    unpaid_leave_days = db.Column(Float(),default=0) ### Số ngày không phép ##absence_without_leave

    # holiday_days = db.Column(Float(),default=0) ### Số ngày công lễ 33 holiday theo lịch nghỉ lễ cả nước.
    # weekend_days = db.Column(Float(),default=0) ### Số ngày công chủ nhật weekend

    total_workdays = db.Column(Float(),default=0) ### Tổng số công phải đi làm work_days + paid_leave_days

    standard_workdays = db.Column(Float(),default=0) ### Số ngày công tiêu chuẩn để tính lương (công định mức)
    ##work_days,annual_leave_days,unpaid_leave_days,holiday_work_days,weekend_work_days,total_work_days,standard_work_days

    regular_seconds = db.Column(Float(),default=0) ### Giờ làm việc bình thường
    overtime_seconds = db.Column(Float(),default=0) ### Giờ làm việc tăng ca
    paid_leave_seconds = db.Column(Float(),default=0) ### Giờ nghỉ phép
    unpaid_leave_seconds = db.Column(Float(),default=0) ### Giờ không phép
    sick_seconds = db.Column(Float(),default=0) ### Giờ nghỉ ốm
    vacation_seconds = db.Column(Float(),default=0) ### Giờ nghỉ mát
    weekend_seconds = db.Column(Float(),default=0) ### Giờ làm cuối tuần    
    holiday_seconds = db.Column(Float(),default=0) ### Giờ làm ngày lễ
    others_seconds = db.Column(Float(),default=0) ### Giờ nghỉ khác
    total_seconds = db.Column(Float(),default=0) ### Tổng giờ làm

    note = db.Column(Text)
    status = db.Column(String(),default="pending") #pending, approved
    tenant_id = db.Column(String(), index=True)   
    # __table_args__ = (UniqueConstraint( 'employee_id','timesheet_summary_id',name='uc_employee_timesheet'),)
    

class TimesheetDetail(CommonModel): ###Bảng Công chi tiết
    __tablename__ = 'timesheet_detail'

    timesheet_id = db.Column(UUID(as_uuid=True), db.ForeignKey('timesheet.id',
        onupdate='cascade', ondelete='cascade'), nullable=False)
    # timesheet_summary_id = db.Column(UUID(as_uuid=True), db.ForeignKey('timesheet_summary.id',
    #     onupdate='cascade', ondelete='cascade'), nullable=False)
    department_id = db.Column(UUID(as_uuid=True))    
    employee_id = db.Column(UUID(as_uuid=True))

    working_date = db.Column(BigInteger(), nullable=True) #### timestamp attendance date
    # working_date_str = db.Column(String(), nullable=True) #### string attendance date
    
    shift1_in_time = db.Column(BigInteger())
    shift1_out_time = db.Column(BigInteger())    
    shift1_overtime_sec = db.Column(db.BigInteger()) ####	timestamp Số giây tăng ca
    shift1_late_in_sec = db.Column(db.BigInteger()) #### timestamp Số giây vào muộn
    shift1_early_out_sec = db.Column(db.BigInteger()) #### timestamp Số giây về sớm    
    shift1_unit_labor = db.Column(Float(), default=1)
    shift1_coefficient = db.Column(Float(), default=1)

    shift2_in_time = db.Column(BigInteger())
    shift2_out_time = db.Column(BigInteger())
    shift2_overtime_sec = db.Column(db.BigInteger()) ####	timestamp Số giây tăng ca
    shift2_late_in_sec = db.Column(db.BigInteger()) #### timestamp Số giây vào muộn
    shift2_early_out_sec = db.Column(db.BigInteger()) ####  timestamp Số giây về sớm
    shift2_unit_labor = db.Column(Float(), default=1)
    shift2_coefficient = db.Column(Float(), default=1)

    shift3_in_time = db.Column(BigInteger())
    shift3_out_time = db.Column(BigInteger())
    shift3_overtime_sec = db.Column(db.BigInteger()) ####	timestamp Số giây tăng ca
    shift3_late_in_sec = db.Column(db.BigInteger()) #### timestamp Số giây vào muộn
    shift3_early_out_sec = db.Column(db.BigInteger()) ####  timestamp Số giây về sớm
    shift3_unit_labor = db.Column(Float(), default=1)
    shift3_coefficient = db.Column(Float(), default=1)
    shift4_in_time = db.Column(BigInteger())
    shift4_out_time = db.Column(BigInteger())
    shift4_overtime_sec = db.Column(db.BigInteger()) ####	timestamp Số giây tăng ca
    shift4_late_in_sec = db.Column(db.BigInteger()) #### timestamp Số giây vào muộn
    shift4_early_out_sec = db.Column(db.BigInteger()) ####  timestamp Số giây về sớm
    shift4_unit_labor = db.Column(Float(), default=1)
    shift4_coefficient = db.Column(Float(), default=1)

    regular_seconds = db.Column(Float(),default=0) ### Giờ làm việc bình thường
    overtime_seconds = db.Column(Float(),default=0) ### Giờ làm việc tăng ca
    paid_leave_seconds = db.Column(Float(),default=0) ### Giờ nghỉ phép
    unpaid_leave_seconds = db.Column(Float(),default=0) ### Giờ không phép
    sick_seconds = db.Column(Float(),default=0) ### Giờ nghỉ ốm
    vacation_seconds = db.Column(Float(),default=0) ### Giờ nghỉ mát
    weekend_seconds = db.Column(Float(),default=0) ### Giờ làm cuối tuần    
    holiday_seconds = db.Column(Float(),default=0) ### Giờ nghỉ lễ
    others_seconds = db.Column(Float(),default=0) ### Giờ nghỉ khác
    total_seconds = db.Column(Float(),default=0) ### Tổng giờ làm

    workdays = db.Column(Float(), default=0)  ### Số ngày công ## work_day, ngay_cong # trừ tất cả các loại ngày nghỉ. Tất các ngày đi làm không phải OT có checkin checkout
    paid_leave_days = db.Column(Float(),default=0) ### Ngày nghỉ có phép, có lương 
    unpaid_leave_days = db.Column(Float(),default=0) ### Số ngày không phép ##absence_without_leave
    total_workdays = db.Column(Float(),default=0) ### Tổng số công phải đi làm work_days + paid_leave_days
    standard_workdays = db.Column(Float(),default=0) ### Số ngày công tiêu chuẩn để tính lương (công định mức)

    tenant_id = db.Column(String(), index=True)     


class EmployeeShift (CommonModel): #### EmployeeShift Attendance = bảng ghi nhận chấm công.
    __tablename__ = 'employee_shift'
    employee_id = db.Column(UUID(as_uuid=True), index=True)
    employee_no = db.Column(String(), index=True)
    employee_name = db.Column(String())
    shift_id = db.Column(UUID(as_uuid=True), index=True)
    shift_no = db.Column(String(), index=True)
    shift_name = db.Column(String())    
    shift_in_time = db.Column(db.String()) # Giờ vào 08:00
    shift_out_time = db.Column(db.String()) # Giờ ra 12:00
    working_date = db.Column(db.BigInteger(), index=True)
    check_in_time = db.Column(db.BigInteger()) ####	timestamp Giờ vào ca
    check_out_time = db.Column(db.BigInteger()) #### timestamp Giờ tan ca   

    latest_in_time = db.Column(db.BigInteger()) #### Lưu giờ vào chậm nhất được tính lương(timestamp)
    earliest_out_time  = db.Column(db.BigInteger()) #### Lưu giờ ra sớm nhất được tính lương(timestamp)
    late_in_sec = db.Column(db.BigInteger()) #### Số giây đến muộn - Là chính xác số giây đã trừ
    early_out_sec = db.Column(db.BigInteger()) #### Số giây về sớm - Là chính xác số giây đã trừ
    overtime_sec = db.Column(db.BigInteger()) #### Số giây tăng ca - Là chính xác số giây đã trừ

    unit_labor = db.Column(Float(), default=1)
    coefficient = db.Column(Float(), default=1)
    shift_type =  db.Column(String(), default="regular", index=True)
    #đã tính lương
    note = db.Column(db.Text())
    tenant_id = db.Column(String(), index=True)   

'''The EmployeeShift/Attendance Table stores all the attendances of the employees. Each employee will have 4 data 
per day in this table. This data could be the employees for Time-in, Lunch-out, After Lunch-in, 
and Time-out. This also contains a DateTime log that will be used in calculating the rendered 
working hours of the employees each working day.'''

class AttendanceLog (CommonModel): #### CheckInOut (AttendanceLog) = dữ liệu raw - bảng ghi nhận chấm công . CheckIn
    __tablename__ = 'attendance_log'
    # attendance_device = db.relationship("AttendanceDevice")   
    device_id  = db.Column(String(), index=True)   ###	varchar	Máy chấm công nào (cổng nào)
    log_id = db.Column(String(), index=True) #tuong ung IdStr đồng bộ từ máy chấm công sang
    employee_no = db.Column(String(), index=True)
    employee_phone = db.Column(String())
    employee_email = db.Column(String())
    employee_name = db.Column(String())
    department_name = db.Column(String())
    
    employee_id = db.Column(UUID(as_uuid=True), nullable=True) ## truy vấn (add vào khi xử lý dữ liệu)
    processed = db.Column(db.SmallInteger(), default=0) ##is_processed: đã xử lý dữ liệu này chưa, mỗi lần xử lý + thêm 1.

    # log_type = db.Column(db.SmallInteger(), default=1) #### CheckInOut Log Type (1 = Time IN, 2 = Time Out, 3 = After Lunch In, 4 =  Lunch Out ) enum(IN/OUT/UNK)	Nếu máy hỗ trợ phân biệt
    # time_log = db.Column(db.BigInteger(), index=True) #### Thời điểm quẹt (máy ghi nhận)
    log_at = db.Column(db.BigInteger(), index=True) #### Thời điểm quẹt (máy ghi nhận)
    note = db.Column(db.Text())
    tenant_id = db.Column(String(), index=True)


class SalaryAdvance (CommonModel): #### SalaryAdvance - Bảng ứng lương
    __tablename__ = 'salary_advance'
    code = db.Column(String())

    creator_employee_id = db.Column(UUID(as_uuid=True)) #ke toan nào tạo hoặc hệ thống
    creator_name = db.Column(String())
    creator_email = db.Column(String())

    report_to = db.Column(UUID(as_uuid=True))
    report_to_id = db.Column(UUID(as_uuid=True)) #employee _id nguoi duyet
    report_to_name = db.Column(String(255))
    
    department_id = db.Column(UUID(as_uuid=True))  
    department_no = db.Column(String())
    department_name = db.Column(String())

    designation_id = db.Column(UUID(as_uuid=True))  
    designation_name = db.Column(String())    

    employee_id = db.Column(UUID(as_uuid=True))
    employee_no = db.Column(String())
    employee_name = db.Column(String())
    employee_name_for_search = db.Column(String())

    amount = db.Column(db.BigInteger()) #### Số tiền
    issue_time = db.Column(db.BigInteger()) #### Thời điểm lập phiếu ứng lương issue_date
    transaction_time = db.Column(db.BigInteger()) ### Thời điểm giao dịch ứng lương transaction_date
    payment_time = db.Column(db.BigInteger()) ### Thời điểm thanh toán ứng lương payment_date
    
    purpose = db.Column(db.Text())
    note = db.Column(db.Text())
    tenant_id = db.Column(String(), index=True)


class Reimbursement (CommonModel): #### Reimbursement - Bảng hoàn ứng
    __tablename__ = 'reimbursement'
    code = db.Column(String())

    creator_employee_id = db.Column(UUID(as_uuid=True)) #ke toan nào tạo hoặc hệ thống Prepared by
    creator_name = db.Column(String())
    creator_email = db.Column(String())

    report_to = db.Column(UUID(as_uuid=True))
    report_to_id = db.Column(UUID(as_uuid=True)) #employee_id nguoi duyet Approved by
    report_to_name = db.Column(String(255))
    
    department_id = db.Column(UUID(as_uuid=True))  
    department_no = db.Column(String())
    department_name = db.Column(String())
    
    designation_id = db.Column(UUID(as_uuid=True))  
    designation_name = db.Column(String())    

    employee_id = db.Column(UUID(as_uuid=True)) ### Recipient
    employee_no = db.Column(String())
    employee_name = db.Column(String())
    employee_name_for_search = db.Column(String())

    amount = db.Column(db.BigInteger()) #### Số tiền
    issue_time = db.Column(db.BigInteger()) #### Thời điểm lập phiếu hoàn ứng issue_date
    transaction_time = db.Column(db.BigInteger()) ### Thời điểm giao dịch hoàn ứng transaction_date
    payment_time = db.Column(db.BigInteger()) ### Thời điểm thanh toán hoàn ứng payment_date

    purpose = db.Column(db.Text())
    note = db.Column(db.Text())
    tenant_id = db.Column(String(), index=True)

