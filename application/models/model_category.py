""" Module represents a User. """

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
# from application.models.model import User, Role
from application.models.models import Employee
# from sqlalchemy import or_, and_
# import uuid

# oganization
# project

class ProjectType(CommonModel):
    __tablename__ = 'project_type'

    name = db.Column(db.String(), nullable=False)
    name_for_search = db.Column(db.String(), nullable=False)
    code = db.Column(db.String(), nullable=False)
    budget = db.Column(db.String())
    effective_date_from = db.Column(BigInteger())
    effective_date_to = db.Column(BigInteger())
    circulars = db.Column(String)
    active = db.Column(Boolean(), default=True) 
    tenant_id = db.Column(String(), index=True)

class ProjectLevel(CommonModel):
    __tablename__ = 'project_level'
    name = db.Column(db.String(), nullable=False)
    name_for_search = db.Column(db.String(), nullable=False)
    code = db.Column(db.String(), nullable=False)
    active = db.Column(Boolean(), default=True) 
    tenant_id = db.Column(String(), index=True)


class ProjectProcessTemplate(CommonModel):
    __tablename__ = 'project_process_template'

    ord = db.Column(Integer(), default=1)
    code = db.Column(String(32), index=True, unique=False, nullable=False)  # mã ProjectProcessTemplate
    name = db.Column(String(255), nullable=False)  # tên ProjectProcessTemplate
    name_for_search = db.Column(String(255), nullable=True, index=True)

    project_type_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'project_type.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    project_type = db.relationship("ProjectType")
    project_category_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'project_category.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    project_category = db.relationship("ProjectCategory")

    priority = db.Column(Integer(), default=1000)
         
    description = db.Column(Text())
    active = db.Column(SmallInteger, default=1)
    process_steps = db.relationship('ProcessStep', cascade="all, delete-orphan")    
    tenant_id = db.Column(String(), index=True)

class ProcessStep(CommonModel):
    __tablename__ = 'process_step'

    project_process_template_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'project_process_template.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    code = db.Column(String(32), index=True, unique=False, nullable=False)  # mã nhiệm vụ task
    name = db.Column(String(255), nullable=False)  # tên
    # tên không dấu phục vụ truy vấn dữ liệu lớn
    name_for_search = db.Column(String(255), nullable=True, index=True)
    # người tham gia, thực hành
    # assignee = db.relationship("Employee", secondary="project_process_steps_employees")
    
    parent_process_step_id = db.Column(UUID(as_uuid=True), db.ForeignKey(
        'process_step.id',onupdate="CASCADE", ondelete="SET NULL"), nullable=True)

    creator_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id', ondelete='SET NULL'), nullable=True)
    assignee_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id', ondelete='SET NULL'), nullable=True)
    assignee = db.relationship("Employee", foreign_keys='ProcessStep.assignee_id')
    verifier_id = db.Column(UUID(as_uuid=True), db.ForeignKey('employee.id', ondelete='SET NULL'), nullable=True)#### report_to
    verifier = db.relationship("Employee", foreign_keys='ProcessStep.verifier_id')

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


class Country(CommonModel):
    __tablename__ = 'country'
    code = db.Column(String())
    name = db.Column(String())
    name_for_search = db.Column(String(255), nullable=True, index=True)
    icon = db.Column(String())

class District(CommonModel):
    __tablename__ = 'district'
    code = db.Column(String())
    name = db.Column(String())
    name_for_search = db.Column(String(255), nullable=True, index=True)
    icon = db.Column(String())
    country_id = db.Column(UUID(as_uuid=True), db.ForeignKey('country.id', ondelete='SET NULL'), nullable=True)
    country = db.relationship("Country")
    
class ProjectRole(CommonModel):
    __tablename__ = 'project_role'
    code = db.Column(db.String(), nullable=False)
    name = db.Column(db.String(), nullable=False)
    name_for_search = db.Column(db.String(), nullable=False)
    note = db.Column(db.Text())
    is_active = db.Column(SmallInteger(), default=1)
    tenant_id = db.Column(String(), index=True)

class Currency(CommonModel):
    __tablename__ = 'currency'
    
    code = db.Column(String(), unique=True)
    name = db.Column(String())
    name_for_search = db.Column(String(255), nullable=True, index=True)
    note = db.Column(db.Text())
    is_active = db.Column(SmallInteger(), default=1)


class ActivityLog(CommonModel):
    __tablename__ = 'activity_log'

    user_id = db.Column(String(), index=True, nullable=True)
    user_name = db.Column(String(255), index=True)
    user_role = db.Column(String(32), index=True)
    record_id = db.Column(String(), index=True)
    project_id = db.Column(String(), index=True, nullable=True)
    action = db.Column(String(32), index=True)
    subject = db.Column(String(120), index=True)
    summary = db.Column(db.Text())
    content = db.Column(JSONB())
    content_changed = db.Column(JSONB())
    ip_address = db.Column(String(64))
    action_time = db.Column(BigInteger(), index=True)
