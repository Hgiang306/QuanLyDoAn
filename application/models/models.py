from copyreg import constructor
from email.policy import default
from itertools import product
from locale import currency
from operator import index
from sqlalchemy import (
    Column, String, Integer, SmallInteger, BigInteger, DateTime, Date, Boolean, DECIMAL,
    Text, ForeignKey, UniqueConstraint, JSON, Index, Float
)
from sqlalchemy.orm import relationship, backref
# from sqlalchemy.orm.collections import attribute_mapped_collection

from sqlalchemy.orm import *
from application.database import db
from application.database.model import CommonModel
from sqlalchemy.dialects.postgresql import UUID, JSONB
# from application.models.model import User, Role
import uuid
from sqlalchemy import event


def default_uuid():
    return str(uuid.uuid4())


class EmployeeType(CommonModel):
    __tablename__ = 'employee_type'
    name = db.Column(String())
    name_for_search = db.Column(db.String(), nullable=True) 
    tenant_id = db.Column(String(), index=True)

class SourceOfHire(CommonModel):
    __tablename__ = 'source_of_hire'
    name = db.Column(String())
    name_for_search = db.Column(db.String(), nullable=True) 
    tenant_id = db.Column(String(), index=True)

class MaritalStatus(CommonModel):
    __tablename__ = 'marital_status'
    name = db.Column(String())
    name_for_search = db.Column(db.String(), nullable=True) 
    tenant_id = db.Column(String(), index=True)


class Employee(CommonModel):
    __tablename__ = 'employee'
    id = db.Column(UUID(as_uuid=True), primary_key=True, default=default_uuid)
    # org_id = db.Column(UUID(as_uuid=True), db.ForeignKey('organization.id'), nullable=True)
    # contractor_id = db.Column(UUID(as_uuid=True), db.ForeignKey('contractor.id'), nullable=True)
    # user_name = db.Column(String(255), nullable=True, index=True)  # -> account REMOVE
    login_user_id = db.Column(UUID(as_uuid=True))
    login_user_name = db.Column(String())
    id_identifier = db.Column(String(32), index=True)
    employee_no = db.Column(String())
    name = db.Column(String(255))
    # name_for_search = db.Column(db.String(), nullable=True)  # ->  full_name
    name_for_search = db.Column(String(255))
    nick_name = db.Column(String(255)) 
    description =db.Column(Text())
    avatar_url = db.Column(String)
    email = db.Column(String(255), index=True)
    other_email = db.Column(String(255))
    date_of_birth = db.Column(BigInteger())
    mobile_phone_number = db.Column(String(32), nullable=True)
    mobile_phone_countrycode = db.Column(String(10))
    work_phone_number = db.Column(String(32), nullable=True)
    work_phone_extension = db.Column(String(32), nullable=True)
    work_location = db.Column(String())

    department_id = db.Column(UUID(as_uuid=True), db.ForeignKey('department.id'))
    department = db.relationship("Department")

    location_id = db.Column(UUID(as_uuid=True), db.ForeignKey('location.id'))
    location = db.relationship("Location")

    designation_id = db.Column(UUID(as_uuid=True), db.ForeignKey('designation.id'))
    designation = db.relationship("Designation")
    
    role_id = db.Column(UUID(as_uuid=True))
    employee_type_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee_type.id'))
    employee_type = db.relationship("EmployeeType")
    source_of_hire_id = db.Column(UUID(as_uuid=True), db.ForeignKey('source_of_hire.id'))
    source_of_hire = db.relationship("SourceOfHire")


    date_of_joining = db.Column(BigInteger())
    date_of_exit = db.Column(BigInteger())

    report_to_employee_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id')) #boss
    report_to_employee = db.relationship("Employee", remote_side=[id])

    attachment_files = db.Column(JSONB())
    address = db.Column(String)
    present_address = db.Column(JSONB())
    permanent_address = db.Column(JSONB())

    gender = db.Column(SmallInteger())  # 1: Nam; 2 Nữ
    marital_status_id = db.Column(UUID(as_uuid=True), db.ForeignKey('marital_status.id'))
    marital_status = db.relationship("MaritalStatus")
    about_me = db.Column(String)
    expertise = db.Column(String)
    position = db.Column(String(32))

    # workstations = db.relationship("Workstation", secondary="employee_workstation")
    status = db.Column(SmallInteger)
    roles = db.Column(JSONB())
    
    # user = db.relationship("User")
    tags = db.Column(JSONB())
    tenant_id = db.Column(String(), index=True)
    work_experiences = db.relationship("EmployeeWorkExperience", cascade="all, delete-orphan", lazy='dynamic')
    education_details = db.relationship("EmployeeEducation", cascade="all, delete-orphan", lazy='dynamic')
    dependent_details = db.relationship("EmployeeDependent", cascade="all, delete-orphan", lazy='dynamic')
   
    __table_args__ = (UniqueConstraint('id_identifier', 'tenant_id', name='employee_id_identifier_tenant_id_uc'),)    
    __table_args__ = (UniqueConstraint('email', 'tenant_id', name='employee_email_tenant_id_uc'),)

class EmployeeWorkExperience(CommonModel):
    __tablename__ = 'employee_work_experience'
    employee_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id'), nullable=True)
    # employee = db.relationship("Employee", )
    employer = db.Column(String)
    jobtitle = db.Column(String)
    from_date = db.Column(BigInteger())
    to_date = db.Column(BigInteger())
    previous_jobdesc = db.Column(String)
    relevance = db.Column(String)
    tenant_id = db.Column(String(), index=True)

# class EmployeePosition(CommonModel):
#     __tablename__ = 'employee_position'
#     department_id = db.Column(UUID(as_uuid=True), index=True)
#     department_no = db.Column(String())
#     department_name = db.Column(String())
#     name = db.Column(String(255))
#     name_for_search = db.Column(String(255))
#     tenant_id = db.Column(String(), index=True)

class EmployeeEducation(CommonModel):
    __tablename__ = 'employee_education'
    employee_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id'), nullable=True)
    college = db.Column(String)
    degree = db.Column(String)
    specialization = db.Column(String)
    year_of_graduation = db.Column(Integer) 
    tenant_id = db.Column(String(), index=True)

class EmployeeDependent(CommonModel):
    __tablename__ = 'employee_dependent'
    employee_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id'), nullable=True)
    name = db.Column(String)
    name_for_search = db.Column(String(255), nullable=True, index=True)
    relationship = db.Column(String)
    date_of_birth = db.Column(String) 
    tenant_id = db.Column(String(), index=True)

class EmployeeChangeHistory(CommonModel):
    __tablename__ = 'employee_change_history'
    employee_id = db.Column(UUID(as_uuid=True), index=True)
    employee_name = db.Column(String())
    employee_no = db.Column(String())
    report_to_employee_id = db.Column(UUID(as_uuid=True), index=True)
    report_to_employee_no = db.Column(String())
    report_to_employee_name = db.Column(String())
    department_id = db.Column(UUID(as_uuid=True), index=True)
    department_no = db.Column(String())
    department_name = db.Column(String())
    location_id = db.Column(UUID(as_uuid=True), index=True)
    location_name = db.Column(String())
    position = db.Column(String(32))
    change_at = db.Column(BigInteger(), index=True, nullable=False) 
    tenant_id = db.Column(String(), index=True)

class Component(CommonModel):  # Nguoi tao, nguoi thuc hien, nguoi dong thuc thien(core assignee),nguoi duoc bao cao report to
    __tablename__ = 'component'
    project_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'project.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    # code = db.Column(db.String(), nullable=False)
    name = db.Column(db.String(255), nullable=False)
    name_for_search = db.Column(db.String(255), nullable=False)
    description = db.Column(String(255))
    lead_id = db.Column(UUID(as_uuid=True)) ##lead_employee
    lead_name = db.Column(String(255)) ##lead_employee
    tenant_id = db.Column(String(), index=True)

class Epic(CommonModel):  # Nguoi tao, nguoi thuc hien, nguoi dong thuc thien(core assignee),nguoi duoc bao cao report to
    __tablename__ = 'epic'
    project_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'project.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)    
    # code = db.Column(db.String(), nullable=False)
    name = db.Column(db.String(255), nullable=False)
    name_for_search = db.Column(db.String(255), nullable=False)
    description = db.Column(String(255))
    start_time = db.Column(BigInteger(), index=True, nullable=True)
    end_time = db.Column(BigInteger(), index=True, nullable=True)
    processing_time = db.Column(BigInteger(), index=True, nullable=True)
    complete_time = db.Column(BigInteger())
    
    tenant_id = db.Column(String(), index=True)
    # due_time = db.Column(BigInteger(), index=True, nullable=True)

class Sprint(CommonModel):  # Nguoi tao, nguoi thuc hien, nguoi dong thuc thien(core assignee),nguoi duoc bao cao report to
    __tablename__ = 'sprint'
    project_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'project.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    # code = db.Column(db.String(), nullable=False)
    name = db.Column(db.String(255), nullable=False)
    name_for_search = db.Column(db.String(255), nullable=False)
    type = db.Column(String()) ## 1_week, 2_week, 3_week, 4_week, custom
    duration = db.Column(BigInteger(), default=0)
    goal = db.Column(String(255))
    start_time = db.Column(BigInteger(), index=True, nullable=True)
    end_time = db.Column(BigInteger(), index=True, nullable=True)
    processing_time = db.Column(BigInteger(), index=True, nullable=True)
    complete_time = db.Column(BigInteger())
    status = db.Column(String(), index=True, default="open")
    ## open - processing - completed
    tenant_id = db.Column(String(), index=True)

class Task(CommonModel):  # Nguoi tao, nguoi thuc hien, nguoi dong thuc thien(core assignee),nguoi duoc bao cao report to
    __tablename__ = 'task'
    project_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'project.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    project = db.relationship("Project")
    task_hash = db.Column(String(), index=True) #for integration from other application
    
    component_id = db.Column(UUID(as_uuid=True), db.ForeignKey('component.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    component_name = db.Column(String())

    epic_id = db.Column(UUID(as_uuid=True), db.ForeignKey('epic.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    epic_name = db.Column(String())

    sprint_id = db.Column(UUID(as_uuid=True), db.ForeignKey('sprint.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    sprint_name = db.Column(String())

    code = db.Column(String(32), index=True, nullable=False)  # mã nhiệm vụ task
    code_num = db.Column(Integer(), index=True, nullable=True)  # mã nhiệm vụ task ( task code number )
    name = db.Column(String(255), nullable=False)  # tên
    name_for_search = db.Column(String(255), nullable=True, index=True)     # tên không dấu phục vụ truy vấn dữ liệu lớn
    # người tham gia, thực hành
    creator_user_id = db.Column(UUID(as_uuid=True))
    creator_employee_id = db.Column(UUID(as_uuid=True))
    creator_name = db.Column(String())
    creator_email = db.Column(String())
    creator_phone = db.Column(String())

    report_to = db.Column(UUID(as_uuid=True))
    report_to_id = db.Column(UUID(as_uuid=True)) #employee _id nguoi duyet
    report_to_name = db.Column(String(255))

    assignee_id = db.Column(UUID(as_uuid=True), index=True)
    assignee_name = db.Column(String())
    members_incharge = db.relationship("Employee", secondary="tasks_employees")    
    watchers = db.Column(JSONB()) #nguoi dang ky theo doi nhan thong tin cap nhat

    is_sub_task = db.Column(SmallInteger(), default=0)
    parent_task_id = db.Column(UUID(as_uuid=True), db.ForeignKey('task.id',
        onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    previous_task_id = db.Column(UUID(as_uuid=True), db.ForeignKey('task.id',
        onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    next_task_id = db.Column(UUID(as_uuid=True), db.ForeignKey('task.id',
        onupdate="CASCADE", ondelete="SET NULL"), nullable=True)

    tags = db.Column(JSONB())  # tag
    # {1: highest, 2: high, 3: medium, 4: low, 5: lowest}
    priority = db.Column(SmallInteger, index=True, default=3)
    # { 1: new ,2: to do , 3: in process, 4: done, 5: Không chấp nhận} 
    # { 1: open, 2: processing, 3:resolved, 4: golive, 5: cancelled, 6: completed}
    status = db.Column(SmallInteger, index=True, default=1)
    # { "1": "user_story","2":"issue/task","3":"bug"}
    type = db.Column(SmallInteger, index=True, default=1)
    ordinal = db.Column(Integer, index=True, default=1000)  # Stt
    sub_ordinal = db.Column(Integer, index=True, default=-1000)  # Stt sub_task

    attachments = db.Column(JSONB(), default=[])  # file dinh kem url [{id, name, type, size, url}]
    link_issue = db.Column(String(255))  # link git issue
    original_estimate = db.Column(Integer)  # minute deadline
    start_time = db.Column(BigInteger(), index=True, nullable=True) 
    end_time = db.Column(BigInteger(), index=True, nullable=True) ### due_time
    processing_time = db.Column(BigInteger())
    complete_time = db.Column(BigInteger())

    rating = db.Column(SmallInteger)  # 1-> 5*
    description = db.Column(Text())  # mo tả
    # 0 : Khóa hoạt động, 1: Hoạt động
    active = db.Column(SmallInteger, default=1)
    # { "0": "fasle","1":"true"}
    in_diagram = db.Column(SmallInteger, default=0)
    # 0: Chưa hoàn thành, 1: Hoàn thành
    acceptance_status = db.Column(SmallInteger(), default=0)
    acceptance_time = db.Column(BigInteger())
    cancel_reason = db.Column(Text())

    workflow_id = db.Column(UUID(as_uuid=True))
    workflow_item_id = db.Column(UUID(as_uuid=True))
    workflow_task_id = db.Column(UUID(as_uuid=True))
    workflow_request_id = db.Column(UUID(as_uuid=True)) #truong nay dc khởi tạo và forward cho tất cả các task trong cùng 1 workflow.

    tenant_id = db.Column(String(), index=True)    
    __table_args__ = (UniqueConstraint('code', 'tenant_id', name='task_code_tenant_id_uc'),)
    __table_args__ = (UniqueConstraint('code_num', 'project_id', 'tenant_id', 
            name='task_code_number_project_id_tenant_id_uc'),)
    __table_args__ = (UniqueConstraint('task_hash', 'project_id', 'tenant_id', 
            name='task_hash_project_id_tenant_id_uc'),)

class TasksEmployees(CommonModel):
    __tablename__ = 'tasks_employees'

    project_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'project.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    task_uid = db.Column(UUID(as_uuid=True), ForeignKey(
        'task.id', onupdate='cascade', ondelete='cascade'), primary_key=True)
    task = db.relationship("Task")
    employee_uid = db.Column(UUID(as_uuid=True), ForeignKey(
        'employee.id', onupdate='cascade', ondelete='SET NULL'), primary_key=True)
    employee = db.relationship("Employee")
    # extra_data = db.Column(String())    
    status = db.Column(SmallInteger, index=True, default=1)
    start_time = db.Column(BigInteger(), index=True, nullable=True)
    end_time = db.Column(BigInteger(), index=True, nullable=True)
    tenant_id = db.Column(String(), index=True)


class TaskComment(CommonModel):
    __tablename__ = 'task_comment'
    author_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'employee.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    author = db.relationship("Employee")
    task_id = db.Column(UUID(as_uuid=True),
                        db.ForeignKey('task.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    task = db.relationship("Task")
    sub_comment = db.Column(SmallInteger(), default=0)
    parent_comment_id = db.Column(
        UUID(as_uuid=True), db.ForeignKey('task_comment.id'), nullable=True)
    parent_comment = db.relationship("TaskComment")

    content = db.Column(db.Text(), nullable=True)
    attachments = db.Column(JSONB(), default=[])  # file dinh kem url [{id, name, type, size, url}]
    published_at = db.Column(BigInteger)
    status = db.Column(SmallInteger(), default=1)
    tenant_id = db.Column(String(), index=True)


class TaskCommentLike(CommonModel):
    __tablename__ = 'task_comments_likes'
    comment_id = db.Column(db.ForeignKey(
        'task_comment.id', ondelete='cascade'), primary_key=True)
    employee_id = db.Column(db.ForeignKey(
        'employee.id', onupdate='cascade'), primary_key=True)
    # created_at = db.Column(BigInteger(), index=True)
    # updated_at = db.Column(BigInteger(), index=True)
    history_change = db.Column(JSONB())
    # liked_status SmallInterger 0: Not L
    liked_status = db.Column(SmallInteger(), default=0)
    tenant_id = db.Column(String(), index=True)

# from application.controllers.api_notification import task_oncreate_listener, task_onupdate_listener,task_after_transaction_end

# event.listen(Task, 'before_insert', task_oncreate_listener, propagate=False)
# event.listen(Task, 'before_update', task_onupdate_listener, propagate=False)

class TaskWorkLog(CommonModel):
    __tablename__ = 'task_work_log'
    author_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'employee.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    author = db.relationship("Employee")
    task_id = db.Column(UUID(as_uuid=True),
            db.ForeignKey('task.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    task = db.relationship("Task")
    project_id = db.Column(UUID(as_uuid=True),
            db.ForeignKey('project.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    project = db.relationship("Project")
    content = db.Column(db.Text(), nullable=True)
    started_at = db.Column(BigInteger)
    time_spent =  db.Column(String())
    time_spent_in_seconds = db.Column(BigInteger)
    time_remaining =  db.Column(String())
    time_remaining_in_seconds = db.Column(BigInteger)
    status = db.Column(SmallInteger(), default=1)
    tenant_id = db.Column(String(), index=True)

# {"timeSpent":"4800m","started":"2024-08-03T04:07:15.479+0700","comment":{"version":1,"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"test"}]}]}}

# {
#     "self": "https://gonstack.atlassian.net/rest/api/3/issue/10229/worklog/10003",
#     "author": {
#         "self": "https://gonstack.atlassian.net/rest/api/3/user?accountId=5c876da1aa59444d2c0b33d6",
#         "accountId": "5c876da1aa59444d2c0b33d6",
#         "emailAddress": "cuongnc.coder@gmail.com",
#         "avatarUrls": {
#             "48x48": "https://secure.gravatar.com/avatar/c886adb357f4bdd74ac4aecd53fe3524?d=https%3A%2F%2Favatar-management--avatars.us-west-2.prod.public.atl-paas.net%2Finitials%2FCN-6.png",
#             "24x24": "https://secure.gravatar.com/avatar/c886adb357f4bdd74ac4aecd53fe3524?d=https%3A%2F%2Favatar-management--avatars.us-west-2.prod.public.atl-paas.net%2Finitials%2FCN-6.png",
#             "16x16": "https://secure.gravatar.com/avatar/c886adb357f4bdd74ac4aecd53fe3524?d=https%3A%2F%2Favatar-management--avatars.us-west-2.prod.public.atl-paas.net%2Finitials%2FCN-6.png",
#             "32x32": "https://secure.gravatar.com/avatar/c886adb357f4bdd74ac4aecd53fe3524?d=https%3A%2F%2Favatar-management--avatars.us-west-2.prod.public.atl-paas.net%2Finitials%2FCN-6.png"
#         },
#         "displayName": "Cuong Nguyen",
#         "active": true,
#         "timeZone": "Asia/Saigon",
#         "accountType": "atlassian"
#     },
#     "updateAuthor": {
#         "self": "https://gonstack.atlassian.net/rest/api/3/user?accountId=5c876da1aa59444d2c0b33d6",
#         "accountId": "5c876da1aa59444d2c0b33d6",
#         "emailAddress": "cuongnc.coder@gmail.com",
#         "avatarUrls": {
#             "48x48": "https://secure.gravatar.com/avatar/c886adb357f4bdd74ac4aecd53fe3524?d=https%3A%2F%2Favatar-management--avatars.us-west-2.prod.public.atl-paas.net%2Finitials%2FCN-6.png",
#             "24x24": "https://secure.gravatar.com/avatar/c886adb357f4bdd74ac4aecd53fe3524?d=https%3A%2F%2Favatar-management--avatars.us-west-2.prod.public.atl-paas.net%2Finitials%2FCN-6.png",
#             "16x16": "https://secure.gravatar.com/avatar/c886adb357f4bdd74ac4aecd53fe3524?d=https%3A%2F%2Favatar-management--avatars.us-west-2.prod.public.atl-paas.net%2Finitials%2FCN-6.png",
#             "32x32": "https://secure.gravatar.com/avatar/c886adb357f4bdd74ac4aecd53fe3524?d=https%3A%2F%2Favatar-management--avatars.us-west-2.prod.public.atl-paas.net%2Finitials%2FCN-6.png"
#         },
#         "displayName": "Cuong Nguyen",
#         "active": true,
#         "timeZone": "Asia/Saigon",
#         "accountType": "atlassian"
#     },
#     "comment": {
#         "version": 1,
#         "type": "doc",
#         "content": [
#             {
#                 "type": "paragraph",
#                 "content": [
#                     {
#                         "type": "text",
#                         "text": "test"
#                     }
#                 ]
#             }
#         ]
#     },
#     "created": "2024-08-06T12:07:42.604+0700",
#     "updated": "2024-08-06T12:13:57.934+0700",
#     "started": "2024-08-03T04:07:15.479+0700",
#     "timeSpent": "2w",
#     "timeSpentSeconds": 288000,
#     "id": "10003",
#     "issueId": "10229"
# }

### tham khao zoho

class ExpenseClaim(CommonModel):
    __tablename__ = 'expense_claim'

    task_id = db.Column(UUID(as_uuid=True),
            db.ForeignKey('task.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    task = db.relationship("Task")
    project_id = db.Column(UUID(as_uuid=True),
            db.ForeignKey('project.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    project = db.relationship("Project")

    name = db.Column(String(255), nullable=False)  # tên
    # tên không dấu phục vụ truy vấn dữ liệu lớn
    name_for_search = db.Column(String(255), nullable=True, index=True)
    description = db.Column(Text())  # mo tả
    # người tham gia, thực hành
    creator_user_id = db.Column(UUID(as_uuid=True))
    creator_employee_id = db.Column(UUID(as_uuid=True))
    creator_name = db.Column(String())

    report_to_id = db.Column(UUID(as_uuid=True)) #employee _id nguoi duyet
    report_to_name = db.Column(String(255))

    claim_time = db.Column(BigInteger(), index=True, nullable=True) #luwu ngay tao cliam

    start_time = db.Column(BigInteger(), index=True, nullable=True) # lay tu start_time cuar task dua sang
    end_time = db.Column(BigInteger(), index=True, nullable=True) ### lay tu end_time cuar task dua sang
    # { 1: open, 2: rejected, 3:approved} static\app\constant\ExpenseClaimStatus.json
    status = db.Column(SmallInteger, index=True, default=1)
    
    amount = db.Column(DECIMAL()) #Kế toán duyệt theo currency thanh toán cho nhân viên 
    currency_id = db.Column(String())
    currency_no = db.Column(String())

    exchange_rate = db.Column(DECIMAL()) #from claim amount to amount, trường này do kế toán điền lúc duyệt claim.
    claim_amount = db.Column(DECIMAL())  #trường nhân viên khai báo lúc tạo claim 
    claim_currency_id = db.Column(String())
    claim_currency_no = db.Column(String())

    # acceptance_status = db.Column(SmallInteger(), default=0)
    approve_time = db.Column(BigInteger())
    reject_time = db.Column(BigInteger())
    reject_reason = db.Column(Text())
    attachments = db.Column(JSONB(), default=[])
    items = db.relationship("ExpenseClaimItem", cascade="all, delete-orphan", lazy='dynamic')

    tenant_id = db.Column(String(), index=True)

class ExpenseClaimItem(CommonModel):
    __tablename__ = 'expense_claim_item'
    claim_id = db.Column(UUID(as_uuid=True),
            db.ForeignKey('expense_claim.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    project_id = db.Column(UUID(as_uuid=True))
    item_name = db.Column(String())
    amount = db.Column(DECIMAL())
    currency_id = db.Column(String())
    currency_no = db.Column(String())
    description = db.Column(String())
    action_time = db.Column(BigInteger())
    tenant_id = db.Column(String(), index=True)


class Location(CommonModel):
    __tablename__ = 'location'
    name = db.Column(String(255))
    name_for_search = db.Column(db.String(), nullable=True)
    mail_alias = db.Column(String())
    description = db.Column(String())
    address = db.Column(JSONB())
    time_zone = db.Column(String())

    address_city = db.Column(String(30), nullable=True)
    address_code = db.Column(String(30), nullable=True)
    address_country = db.Column(String(30), nullable=True)
    address_state = db.Column(String(30), nullable=True)
    address_line = db.Column(String(), nullable=True)
    address_line2 = db.Column(String(), nullable=True)
    address_pobox = db.Column(String(30), nullable=True)

    active = db.Column(Boolean())
    tenant_id = db.Column(String(), index=True)

class Department(CommonModel):
    __tablename__ = 'department'
    name = db.Column(String(255))
    name_for_search = db.Column(db.String(), nullable=True)
    department_no = db.Column(String())
    mail_alias = db.Column(String())
    description = db.Column(String())
    department_lead_id = db.Column(UUID(as_uuid=True))
    department_lead_name = db.Column(String())
    parent_id = db.Column(UUID(as_uuid=True))
    parent_name = db.Column((String))
    tenant_id = db.Column(String(), index=True)


class Designation(CommonModel):
    __tablename__ = 'designation'
    # code = db.Column(String(), index=True, unique=False) 
    name = db.Column(String(255))
    name_for_search = db.Column(db.String(), nullable=True)
    mail_alias = db.Column(String())
    description = db.Column(String())
    tenant_id = db.Column(String(), index=True)


class Organization(CommonModel):
    __tablename__ = 'organization'
    
    tin_code = db.Column(String(50), nullable=True) # Tax Identifier Number
    sic_code = db.Column(String(50), nullable=True) # Standard Industrial Classification
    organization_name = db.Column(String(255), nullable=False)
    parent_id = db.Column(UUID(as_uuid=True), nullable=True) # PARENT COMPANY
    organization_type = db.Column(String(200), nullable=True, index=True) # company, group,..
    business_line = db.Column(String(200), nullable=True) # NGÀNH NGHỀ
    annual_revenue = db.Column(Float(25,8), nullable=True) # DOANH THU HÀNG NĂM
    rating = db.Column(Integer(), nullable=True)
    logo = db.Column(Text())
    phone = db.Column(String(30), nullable=True)
    email = db.Column(String(100), nullable=True)
    website = db.Column(String(100), nullable=True)
    fax = db.Column(String(50), nullable=True)
    member_number = db.Column(Integer(), nullable=True)
    director = db.Column(String(100), nullable=True)

    address = db.Column(Text(), nullable=True)
    district = db.Column(String(), nullable=True)
    city = db.Column(String(), nullable=True)
    country = db.Column(String(), nullable=True)

    bill_address_city = db.Column(String(30), nullable=True)
    bill_address_code = db.Column(String(30), nullable=True)
    bill_address_country = db.Column(String(30), nullable=True)
    bill_address_state = db.Column(String(30), nullable=True)
    bill_address_street = db.Column(String(250), nullable=True)
    bill_address_pobox = db.Column(String(30), nullable=True)
    
    ship_address_city = db.Column(String(30), nullable=True)
    ship_address_code = db.Column(String(30), nullable=True)
    ship_address_country = db.Column(String(30), nullable=True)
    ship_address_state = db.Column(String(30), nullable=True)
    ship_address_street = db.Column(String(250), nullable=True)
    ship_address_pobox = db.Column(String(30), nullable=True)
    tenant_id = db.Column(String(), index=True)
    
    # Methods
    def __repr__(self):
        return '<organization: {}>'.format(self.id)
    
class BusinessUnit(CommonModel):
    __tablename__ = 'business_unit'
    name = db.Column(String(255))
    name_for_search = db.Column(db.String(), nullable=True)
    description = db.Column(String())
    tenant_id = db.Column(String(), index=True)


class Division(CommonModel):
    __tablename__ = 'division'
    name = db.Column(String(255))
    name_for_search = db.Column(db.String(), nullable=True)
    description = db.Column(String())
    parent_id = db.Column(UUID(as_uuid=True))
    tenant_id = db.Column(String(), index=True)

class LeaveType(CommonModel):
    __tablename__ = 'leave_type'

    code = db.Column(String(32), index=True, unique=False) 
    name = db.Column(String(255))
    name_for_search = db.Column(db.String(), nullable=True)
    description = db.Column(String())
    active = db.Column(SmallInteger(), default=1)
    tenant_id = db.Column(String(), index=True)

class LeaveBalance(CommonModel):
    __tablename__ = 'leave_balance'
    # code = db.Column(String(32), index=True, unique=False)
    employee_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'employee.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    employee = db.relationship("Employee")

    year = db.Column(SmallInteger(), index=True)
    month = db.Column(SmallInteger(), index=True)
    total_leave_days = db.Column(Integer()) #Số ngày nghỉ dược phép trong tháng
    total_leave_days_from_prev_month = db.Column(Integer())

    number_of_leave_days = db.Column(Integer()) #"Number of days off" có nghĩa là "số ngày nghỉ phép" hoặc "số ngày đã nghỉ" trong tháng

    paid_leave_days = db.Column(Integer()) # Số ngày nghỉ có lương

    annual_leave_days = db.Column(Integer()) # Số ngày nghỉ phép hàng năm
    leave_of_absence_days = db.Column(Integer()) # Số ngày nghỉ phép daif han
    sick_leave_days  = db.Column(Integer()) # Số ngày nghỉ ốm
    personal_leave_days  = db.Column(Integer()) # Số ngày nghỉ cá nhân
    other_leave_days  = db.Column(Integer()) # Số ngày nghỉ cá nhân

    tenant_id = db.Column(String(), index=True)        


class LeaveRequest(CommonModel):
    __tablename__ = 'leave_request'
    
    leave_type_id = db.Column(UUID(as_uuid=True))
    leave_type_name = db.Column(String())    
    employee_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id'))
    employee = db.relationship("Employee")
    report_to_id = db.Column(UUID(as_uuid=True))
    report_to_name = db.Column(String(255))

    from_time = db.Column(BigInteger(), index=True, nullable=True)
    to_time = db.Column(BigInteger(), index=True, nullable=True)
    from_day = db.Column(String())  #"fromDay": "Wednesday",
    to_day = db.Column(String()) # "Saturday",
    from_date = db.Column(String())
    to_date = db.Column(String()) #"24-Aug-2024",

    leave_taken = db.Column(Integer())
    is_one_day = db.Column(Boolean())
    
    reason = db.Column(String())

    leave_details = db.relationship("LeaveRequestDayDetail", cascade="all, delete-orphan")
    # { 1: open, 2: rejected, 3:approved} static\app\constant\ExpenseClaimStatus.json
    status = db.Column(SmallInteger, index=True, default=1)

    tenant_id = db.Column(String(), index=True)

class LeaveRequestDayDetail(CommonModel):
    __tablename__ = 'leave_request_day_detail'
    request_id = db.Column(UUID(as_uuid=True), db.ForeignKey('leave_request.id'))
    date = db.Column(String(), nullable=True) #"23 Aug"
    time = db.Column(BigInteger(), nullable=True) #timestamp
    leavecount = db.Column(Float()) # "1.0",
    display = db.Column(String()) #"display": "Fri",
    ishalfday = db.Column(Boolean()) # 1;0
    ishalfholiday = db.Column(Boolean())
    tenant_id = db.Column(String(), index=True)

class Notify(CommonModel):
    __tablename__ = "notify"
    notify_no = db.Column(String(), nullable=False) #mã notify
    title = db.Column(String(), index=True) #title template
    title_for_search = db.Column(String(), index=True) #title template
    content = db.Column(String()) #content template
    notify_type = db.Column(String(), index=True) #email or notify or instant_message
    url = db.Column(String())    
    # action = db.Column(String(), index=True)
    # notify_condition = db.Column(String())
    # notify_phone_number = db.Column(JSONB(), index=True)
    plan_send_at = db.Column(BigInteger)
    expired_at = db.Column(BigInteger)    
    # recipient = db.relationship("Employee", secondary="notifys_employees") ### Recipient, TargetEmployees
    active = db.Column(SmallInteger(), default=1)
    tenant_id = db.Column(String(), index=True)    
    __table_args__ = (UniqueConstraint('notify_no', 'tenant_id', name='notify_no_tenant_id_uc'),)

class NotifyUser(CommonModel):
    __tablename__ = "notify_user"
    user_id = db.Column(String())
    user_phone = db.Column(String())
    user_email = db.Column(String())
    notify_id = db.Column(String(), index=True)    
    notify_no = db.Column(String(), index=True) #mã notify
    notify_type = db.Column(String(), index=True) #email or notify or instant_message
    title = db.Column(String())  #email subject
    title_for_search = db.Column(String(), index=True) 
    content = db.Column(Text()) #actual content
    prev_data = db.Column(JSONB()) #Old data has been stored in the database.
    curr_data = db.Column(JSONB()) #New data has been stored in the database.

    plan_send_at = db.Column(BigInteger)
    send_at = db.Column(BigInteger) #actual send
    expired_at = db.Column(BigInteger)
    read_at = db.Column(Float, index=True)
    state = db.Column(String(), index=True)    
    tenant_id = db.Column(String(), index=True)

#####
class Banner(CommonModel):
    __tablename__ = "banner"
    code = db.Column(String(32), index=True, unique=False) 
    title =  db.Column(String()) 
    title_for_search = db.Column(db.String(), nullable=True) 
    image_url = db.Column(String()) 
    link = db.Column(String()) 
    publish_at = db.Column(BigInteger(), index=True)
    active = db.Column(Boolean(), default=True)
    tenant_id = db.Column(String(), index=True)

class PostCategory(CommonModel):
    __tablename__ = "post_category" 
    code = db.Column(String(32), index=True, unique=False) 
    name = db.Column(String()) 
    name_for_search = db.Column(db.String(), nullable=True) 
    description = db.Column(String())
    active = db.Column(Boolean(), default=True)
    tenant_id = db.Column(String(), index=True)

class Post(CommonModel):
    __tablename__ = "post" 
    author_user_id = db.Column(UUID(as_uuid=True), index=True) #user.id 
    author_employee_id = db.Column(UUID(as_uuid=True), index=True) #employee.id
    author_profile_url = db.Column(String()) #update in current user in redis
    author_name = db.Column(String())   
    category_id = db.Column(UUID(as_uuid=True), index=True) #post_category.id
    category_name = db.Column(String())
    code = db.Column(String(32), index=True, unique=False)    
    title = db.Column(String())    
    title_for_search = db.Column(String(), nullable=True)
    description = db.Column(String())
    # thumnail_url = db.Column(String())
    picture_urls = db.Column(JSONB()) #list pictures 
    content = db.Column(String())
    tags  = db.Column(JSONB()) # truong nay chua can lam luon
    is_feature = db.Column(Boolean(), default=True) #tin dang chu y trong ngay, chi cho trong hot news ngay = publish_at
    publish_at = db.Column(BigInteger(), index=True)
    tenant_id = db.Column(String(), index=True)

class PostReact(CommonModel):
    __tablename__ = "post_react"
    post_id = db.Column(UUID(as_uuid=True), index=True) #post_id
    author_user_id = db.Column(UUID(as_uuid=True), index=True) #user.id 
    # author_employee_id = db.Column(UUID(as_uuid=True), index=True) #employee.id
    # react = db.Column(Boolean()) # 1: like, -1: dislike
    react_status = db.Column(SmallInteger(), default=0)  # 1: like, -1: dislike
    tenant_id = db.Column(String(), index=True)

class PostComment(CommonModel):
    __tablename__ = "post_comment"
    author_id = db.Column(UUID(as_uuid=True), index=True) #user.id 
    author_profile_url = db.Column(String()) #update in current user in redis
    author_employee_id = db.Column(UUID(as_uuid=True), index=True) #employee.id
    author_name = db.Column(String())
    post_id = db.Column(UUID(as_uuid=True), index=True)
    sub_comment = db.Column(SmallInteger(), default=0)
    parent_comment_id = db.Column(
        UUID(as_uuid=True), db.ForeignKey('post_comment.id'), nullable=True)
    content = db.Column(String())
    tenant_id = db.Column(String(), index=True)


# class PostCommentReact(CommonModel):
#     __tablename__ = 'post_comments_react'
#     comment_id = db.Column(db.ForeignKey(
#         'post_comment.id', ondelete='cascade'), primary_key=True)
#     author_user_id = db.Column(UUID(as_uuid=True), index=True) #user.id 
#     author_employee_id = db.Column(db.ForeignKey(
#         'employee.id', onupdate='cascade'), primary_key=True) #employee.id
#     history_change = db.Column(JSONB())
#     # liked_status SmallInterger 0: Not L
#     react_status = db.Column(SmallInteger(), default=0)
#     tenant_id = db.Column(String(), index=True)
