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

class Workflow(CommonModel):
    __tablename__ = 'workflow'
    workflow_name = db.Column(String())
    workflow_no = db.Column(String())
    active = db.Column(Boolean(), default=True)
    auto_trigger_conditions = db.Column(JSONB) #khi bao and, or dieu kien. #cac su kien se trigger workflow tu dong. Neu task ko gan vao 1 project nao thi xem cac task nay o dau?
    tenant_id = db.Column(String(), index=True)

# class WorkflowItemGroup(CommonModel):
#     __tablename__ = 'workflow_item_group'
#     name = db.Column(String())

class WorkflowItem(CommonModel):
    __tablename__ = 'workflow_item'
    workflow_id = db.Column(UUID(as_uuid=True), db.ForeignKey('workflow.id', onupdate="CASCADE", ondelete="CASCADE"), nullable=True)
    workflow_no = db.Column(String())
    # workflow_item_group_id = db.Column(UUID(as_uuid=True), db.ForeignKey('workflow.id', onupdate="CASCADE", ondelete="SET NULL"), nullable=True)
    
    workflow_item_name = db.Column(String())
    description = db.Column(String())
    previous_item_id = db.Column(UUID(as_uuid=True), db.ForeignKey('workflow_item.id',
        onupdate="CASCADE", ondelete="RESTRICT"), nullable=True) # 1 item co the tao nhieu task song song, co quan he cha con
    # is_tracking_group_status = db.Column(String())
    
    trigger_on_previous_status = db.Column(String()) #failure , complete
    priority = db.Column(Integer(), default=100)
    tenant_id = db.Column(String(), index=True)

#tao cac task song song cung luc
class WorkflowTask(CommonModel):
    __tablename__ = 'workflow_task'
    workflow_item_id = db.Column(UUID(as_uuid=True), db.ForeignKey('workflow_item.id', onupdate="CASCADE", ondelete="CASCADE"), nullable=True)
    task_name = db.Column(String())
    task_type = db.Column(SmallInteger, default=1)
    task_estimate = db.Column(BigInteger) #in seconds auto add to from_time to calculate to_time
    # task_assignee = db.Column(JSONB)  # update late
    is_add_to_active_sprint = db.Column(Boolean())
    task_description = db.Column(String())  #dang template co the dien them client_id...
    is_complete_required = db.Column(Boolean()) # task nay can Complete thi workflow item moi dc danh dau complate khi thuc hien buoc sau
    is_failure_required = db.Column(Boolean()) # task nay can Complete thi workflow item moi dc danh dau complate khi thuc hien buoc sau
    complete_on_status = db.Column(JSONB) # ["DONE", "CANCELLED"] task chuyen 1 trong nhung trang thai thi dc tinh la complete ["DONE", "REJECT", "DONE_LATED"]
    failure_on_status = db.Column(JSONB)
    parent_workflow_task_id = db.Column(UUID(as_uuid=True), db.ForeignKey('workflow_task.id',
        onupdate="CASCADE", ondelete="SET NULL"), nullable=True) # 1 item co the tao nhieu task song song, co quan he cha con
    hander_code = db.Column(String()) #Dành cho các task thực hiện automation bởi hệ thống. hander_code --> mã hàm thực hiện.
    tenant_id = db.Column(String(), index=True)
