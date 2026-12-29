""" Module represents a User. """

from email.policy import default
from enum import unique
from pyexpat import version_info
from sqlalchemy import (
    Column, String, Integer, SmallInteger, BigInteger, DateTime, Date, Boolean, DECIMAL, Text, ForeignKey, UniqueConstraint, JSON, Index, Float
)
from sqlalchemy.orm import relationship, backref
# from sqlalchemy.orm.collections import attribute_mapped_collection
from sqlalchemy.ext.hybrid import hybrid_property

from sqlalchemy.orm import *
from application.database import db
from application.database.model import CommonModel
from sqlalchemy.dialects.postgresql import UUID, JSONB
# from application.models.model import User, Role, PublicUser
from application.models.models import Employee
# from sqlalchemy import or_, and_
# import uuid


class GroupProject(CommonModel):
    __tablename__ = 'group_project'
    
    code = db.Column(db.String())
    name = db.Column(db.String(), nullable=False)
    name_for_search = db.Column(db.String(), nullable=True)
    # author_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
    #     'employee.id'), nullable=True)  # owner
    description = db.Column(Text())
    # members = db.Column(JSONB())  ## so nhieu
    members = db.relationship('Employee', secondary='group_projects_employees')
    is_active = db.Column(Boolean, default=False) 
    tenant_id = db.Column(String(), index=True)
    __table_args__ = (UniqueConstraint('code', 'tenant_id', name='group_project_code_tenant_id_uc'),)
    __table_args__ = (UniqueConstraint('name', 'tenant_id', name='group_project_name_tenant_id_uc'),)

class GroupProjectEmployee(CommonModel):
    __tablename__ = 'group_projects_employees'
    group_project_id = db.Column(db.ForeignKey(
        'group_project.id',onupdate="CASCADE", ondelete="SET NULL"), primary_key=True)
    employee_id = db.Column(db.ForeignKey(
        'employee.id', onupdate='cascade'), primary_key=True)
    # gitlab_role_code = db.Column(db.String(50),default='40')
    # created_at = db.Column(BigInteger(), index=True)
    # updated_at = db.Column(BigInteger(), index=True)
    extra_data = db.Column(db.String(50)) 
    tenant_id = db.Column(String(), index=True)
    
class Project(CommonModel):
    __tablename__ = 'project'

    author_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id', onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    project_level = db.Column(SmallInteger())
    project_level_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'project_level.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    comment_enabled = db.Column(SmallInteger(), default=1)
    # comments = db.relationship("Comment")

    client_id = db.Column(UUID(as_uuid=True)) 
    client_no = db.Column(db.String())
    client_name = db.Column(db.String())
    client_type = db.Column(db.String())  #org, contact - To chuc hay ca nhan

    code = db.Column(db.String())
    name = db.Column(db.String(), nullable=False)
    name_for_search = db.Column(db.String(), nullable=True)
    members = db.relationship('ProjectEmployee', cascade="all, delete-orphan")
    description = db.Column(Text())
    # classification = db.Column(db.String())
    project_type_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'project_type.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    project_type = db.relationship("ProjectType")
    # type = db.Column(SmallInteger(), default=1)
    status = db.Column(SmallInteger(), default=1)
    start_date = db.Column(BigInteger())
    end_date = db.Column(BigInteger())

    # contract_code= db.Column(String())
    product_type = db.Column(SmallInteger()) # 1: web-app 2: computer-app 3: other
    product_name = db.Column(String()) # Tên sản phẩm

    manager = db.Column(db.String())
    location = db.Column(db.String())
    rating_point = db.Column(Float(), default=5)  # 0 - 5
    # tasks = db.relationship("Task", cascade="all, delete-orphan")
    # production_files = db.relationship(
    #     "ProductionFile", cascade="all, delete-orphan")
    project_category_id = db.Column(UUID(as_uuid=True), db.ForeignKey('project_category.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    project_category = db.relationship("ProjectCategory")
    group_project_id = db.Column(UUID(as_uuid=True), db.ForeignKey('group_project.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    group_project = db.relationship("GroupProject")
    error_message =  db.Column(String()) 
    is_archive = db.Column(Boolean(), default=False)
    archive_time  = db.Column(BigInteger)
    tenant_id = db.Column(String(), index=True)    
    __table_args__ = (UniqueConstraint('code', 'tenant_id', name='project_code_tenant_id_uc'),)
# project_process &&& TaskSchedule

class ProjectProcess(CommonModel):
    __tablename__ = 'project_process'

    project_id = db.Column(UUID(as_uuid=True), db.ForeignKey('project.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=False)
    stored_map = db.Column(JSONB())
    version = db.Column(SmallInteger(), default=1)
    steps_in_diagram = db.Column(JSONB())  # List Steps []
    active = db.Column(SmallInteger, default=1)
    tenant_id = db.Column(String(), index=True)


class ProjectProcessStep(CommonModel):
    __tablename__ = 'project_process_step'
    project_process_id = db.Column(UUID(as_uuid=True), nullable=True)
    project_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'project.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=False)
    code = db.Column(String(32), index=True, unique=False)  # mã nhiệm vụ task
    name = db.Column(String(255), nullable=False)  # tên
    # tên không dấu phục vụ truy vấn dữ liệu lớn
    name_for_search = db.Column(String(255), nullable=True, index=True)
    # người tham gia, thực hành
    # assignee = db.relationship("Employee", secondary="project_process_steps_employees")
    
    parent_project_process_step_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'project_process_step.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)

    creator_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id', ondelete='SET NULL'), nullable=True)
    assignee_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id', ondelete='SET NULL'), nullable=True)
    assignee = db.relationship("Employee", foreign_keys='ProjectProcessStep.assignee_id')
    verifier_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id', ondelete='SET NULL'), nullable=True)#### report_to
    verifier = db.relationship("Employee", foreign_keys='ProjectProcessStep.verifier_id')

    tags = db.Column(JSONB())  # tag
    # {1: highest, 2: high, 3: medium, 4: low, 5: lowest}
    priority = db.Column(SmallInteger, index=True, default=3)
    # { 1: new ,2: to_do ", "3: in_progress, 4: done , 5: not_accept"}
    status = db.Column(SmallInteger, index=True, default=1)
    # { "1": "user_story","2":"issue/task","3":"bug"}
    type = db.Column(SmallInteger, index=True, default=1)
    ordinal = db.Column(Integer, index=True, default=1)  # Stt

    attach_file = db.Column(String(255))  # file dinh kem url
    link_issue = db.Column(String(255))  # link git issue
    original_estimate = db.Column(Integer)  # minute deadline
    start_time = db.Column(BigInteger(), index=True, nullable=False) ## Kế hoạch
    end_time = db.Column(BigInteger(), index=True, nullable=True)  ## Kế hoạch

    in_progress_time = db.Column(BigInteger(), index=True, nullable=True)  ## Thời điểm tiến hành
    done_time = db.Column(BigInteger(), index=True, nullable=True)  ## Thời điểm hoàn thành

    rating = db.Column(SmallInteger)  # 1-> 10*
    description = db.Column(Text())  # mo tả
    required_documents = db.Column(Text()) # Tài liệu đề xuất
    # 0 : Khóa hoạt động, 1: Hoạt động
    active = db.Column(SmallInteger, default=1)
    # { "0": "fasle","1":"true"}
    in_diagram = db.Column(SmallInteger, default=0)
    # task_many_times  = db.Column(Boolean,default=True)
    verify_status = db.Column(SmallInteger(), default=0)
    verify_time = db.Column(BigInteger())
    tenant_id = db.Column(String(), index=True)
    

class ProjectProcessStepsEmployees(CommonModel):
    __tablename__ = 'project_process_steps_employees'
    project_process_step_uid = db.Column(UUID(as_uuid=True), ForeignKey(
        'project_process_step.id', onupdate='cascade', ondelete='SET NULL'), primary_key=True)
    project_process_step = db.relationship("ProjectProcessStep")
    employee_uid = db.Column(UUID(as_uuid=True), ForeignKey(
        'employee.id', onupdate='cascade', ondelete='SET NULL'), primary_key=True)
    employee = db.relationship("Employee")
    extra_data = db.Column(String())
    tenant_id = db.Column(String(), index=True)
    

class ProjectProcessRevision(CommonModel):
    __tablename__ = 'project_process_revision'

    project_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'project.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=False)
    project = db.relationship("Project")
    ord = db.Column(Integer(), default=1)
    code = db.Column(String(32), index=True, unique=False, nullable=False)  # mã ProjectProcessTemplate
    name = db.Column(String(255), nullable=False)  # tên ProjectProcessTemplate
    name_for_search = db.Column(String(255), nullable=True, index=True)

    priority = db.Column(Integer(), default=1000)
         
    description = db.Column(Text())
    active = db.Column(SmallInteger, default=1)
    project_revision_steps = db.relationship('ProjectRevisionStep', cascade="all, delete-orphan")
    tenant_id = db.Column(String(), index=True)

class ProjectRevisionStep(CommonModel):
    __tablename__ = 'project_revision_step'
    
    project_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'project.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=False)
    project_process_revision_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'project_process_revision.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=False)
    code = db.Column(String(32), index=True, unique=False, nullable=False)  # mã nhiệm vụ task
    name = db.Column(String(255), nullable=False)  # tên
    # tên không dấu phục vụ truy vấn dữ liệu lớn
    name_for_search = db.Column(String(255), nullable=True, index=True)
    # người tham gia, thực hành
    # assignee = db.relationship("Employee", secondary="project_process_steps_employees")
    parent_project_revision_step_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'project_revision_step.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)

    creator_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id', ondelete='SET NULL'), nullable=True)
    assignee_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id', ondelete='SET NULL'), nullable=True)
    assignee = db.relationship("Employee", foreign_keys='ProjectRevisionStep.assignee_id')
    verifier_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id', ondelete='SET NULL'), nullable=True)#### report_to
    verifier = db.relationship("Employee", foreign_keys='ProjectRevisionStep.verifier_id')

    tags = db.Column(JSONB())  # tag
    # {1: highest, 2: high, 3: medium, 4: low, 5: lowest}
    priority = db.Column(SmallInteger, index=True, default=3)
    # { 1: new ,2: to_do ", "3: in_progress, 4: done , 5: not_accept"}
    status = db.Column(SmallInteger, index=True, default=1)
    # { "1": "user_story","2":"issue/task","3":"bug"}
    type = db.Column(SmallInteger, index=True, default=1)
    ordinal = db.Column(Integer, index=True, default=1)  # Stt

    attach_file = db.Column(String(255))  # file dinh kem url
    link_issue = db.Column(String(255))  # link git issue
    original_estimate = db.Column(Integer)  # minute deadline
    start_time = db.Column(BigInteger(), index=True, nullable=False) ## Kế hoạch
    end_time = db.Column(BigInteger(), index=True, nullable=True)  ## Kế hoạch

    in_progress_time = db.Column(BigInteger(), index=True, nullable=True)  ## Thời điểm tiến hành
    done_time = db.Column(BigInteger(), index=True, nullable=True)  ## Thời điểm hoàn thành

    rating = db.Column(SmallInteger)  # 1-> 10*
    description = db.Column(String(255))  # mo tả
    # 0 : Khóa hoạt động, 1: Hoạt động
    active = db.Column(SmallInteger, default=1)
    # { "0": "fasle","1":"true"}
    in_diagram = db.Column(SmallInteger, default=0)
    # task_many_times  = db.Column(Boolean,default=True)
    tenant_id = db.Column(String(), index=True)


class ProjectEmployee(CommonModel):
    __tablename__ = 'projects_employees'
    project_id = db.Column(db.ForeignKey('project.id', ondelete='cascade',onupdate="SET NULL"), index=True, nullable=False)
    project = db.relationship("Project")
    employee_id = db.Column(db.ForeignKey('employee.id',ondelete='cascade', onupdate='SET NULL'), index=True, nullable=False)
    employee = db.relationship("Employee")
    # roles = db.Column(JSONB())
    role_id = db.Column(db.String())
    role_code = db.Column(db.String())
    role_name = db.Column(db.String())
    permisions = db.Column(JSONB())
    is_accounting_approval = db.Column(db.Boolean()) #duyet expense claim
    note = db.Column(db.Text())
    extra_data = db.Column(db.String(50))
    status = db.Column(SmallInteger(), default=0) ### { 0: no, 1: lock}
    tenant_id = db.Column(String(), index=True)
    __table_args__ = (UniqueConstraint('project_id', 'employee_id', name='project_employee_uc'),)
    # [
    #     { "role_id": 1, "role_code": "1", "role_name": "Assistant Manager" },
    #     { "role_id": 2, "role_code": "2", "role_name": "Manager" },
    #     { "role_id": 3, "role_code": "3", "role_name": "Team Member" },        
    #     { "role_id": 4, "role_code": "4", "role_name": "Accountant" }
    # ]

class ProjectCategory(CommonModel):
    __tablename__ = 'project_category'
    name = db.Column(String())
    active = db.Column(Boolean(), default=True)
    name_for_search = db.Column(String())
    tenant_id = db.Column(String(), index=True)

