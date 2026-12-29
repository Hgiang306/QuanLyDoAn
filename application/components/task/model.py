from application.database.model import CommonModel, SimpleModel
from application.database import db
from sqlalchemy import (
    String, Integer, BigInteger, Text, SmallInteger, Boolean, ForeignKey
)
from sqlalchemy.dialects.postgresql import UUID, JSONB

class Employee(CommonModel):
    __tablename__ = 'employee'
    org_id = db.Column(String(255), nullable=True)
    contractor_id = db.Column(String(255), nullable=True)
    user_name = db.Column(String(255), nullable=True, index=True)  # -> account
    name = db.Column(String(255))  # ->  full_name
    name_for_search = db.Column(String(255))
    avatar_url = db.Column(String)
    email = db.Column(String(255), index=True, unique=True)
    birthday = db.Column(BigInteger())
    phone_number = db.Column(String(32), nullable=True)
    id_identifier = db.Column(String(32), index=True, unique=True)
    attachment_files = db.Column(JSONB())
    address = db.Column(String)
    gender = db.Column(SmallInteger())  # 1: Nam; 2 Nữ
    position = db.Column(String(32))
    # workstations = db.relationship("Workstation", secondary="employee_workstation")
    status = db.Column(SmallInteger)
    type = db.Column(SmallInteger)
    start_time = db.Column(BigInteger(), index=True)
    end_time = db.Column(BigInteger(), index=True)
    active = db.Column(Boolean, default=True)
    roles = db.Column(JSONB())
    # user = db.relationship("User")


class Task(CommonModel):  # Nguoi tao, nguoi thuc hien, nguoi dong thuc thien(core assignee),nguoi duoc bao cao report to
    __tablename__ = 'task'
    project_id = db.Column(String(255), nullable=False)
    code = db.Column(String(32), index=True, unique=False,
                     nullable=False)  # mã nhiệm vụ task
    name = db.Column(String(255), nullable=False)  # tên
    # tên không dấu phục vụ truy vấn dữ liệu lớn
    name_for_search = db.Column(String(255), nullable=True, index=True)
    # người tham gia, thực hành
    creator_user_id = db.Column(UUID(as_uuid=True))
    report_to = db.Column(UUID(as_uuid=True))
    assignee = db.relationship("Employee", secondary="tasks_employees")

    sub_task = db.Column(SmallInteger(), default=0)
    parent_task_id = db.Column(
        String(255), nullable=True)
    previous_task_id = db.Column(
       String(255), nullable=True)
    next_task_id = db.Column(
       String(255), nullable=True)

    tags = db.Column(JSONB())  # tag
    # {1: highest, 2: high, 3: medium, 4: low, 5: lowest}
    priority = db.Column(SmallInteger, index=True, default=3)
    # { 1: new ,2: do to , 3: in process, 4: done, 5: Không chấp nhận}
    status = db.Column(SmallInteger, index=True, default=1)
    # { "1": "user_story","2":"issue/task","3":"bug"}
    type = db.Column(SmallInteger, index=True, default=1)
    ordinal = db.Column(Integer, index=True, default=1)  # Stt

    attach_file = db.Column(String(255))  # file dinh kem url
    link_issue = db.Column(String(255))  # link git issue
    original_estimate = db.Column(Integer)  # minute deadline
    start_time = db.Column(BigInteger(), index=True, nullable=False)
    end_time = db.Column(BigInteger(), index=True, nullable=True)

    rating = db.Column(SmallInteger)  # 1-> 10*
    description = db.Column(Text())  # mo tả
    # 0 : Khóa hoạt động, 1: Hoạt động
    active = db.Column(SmallInteger, default=1)
    # { "0": "fasle","1":"true"}
    in_diagram = db.Column(SmallInteger, default=0)
    # 0: Chưa hoàn thành, 1: Hoàn thành
    acceptance_status = db.Column(SmallInteger(), default=0)
    acceptance_time = db.Column(BigInteger())
    cancel_reason = db.Column(Text())

class TasksEmployees(SimpleModel):
    __tablename__ = 'tasks_employees'
    task_uid = db.Column(UUID(as_uuid=True), ForeignKey(
        'task.id', onupdate='cascade', ondelete='cascade'), primary_key=True)
    task = db.relationship("Task")
    employee_uid = db.Column(UUID(as_uuid=True), ForeignKey(
        'employee.id', onupdate='cascade', ondelete='cascade'), primary_key=True)
    employee = db.relationship("Employee")
    extra_data = db.Column(String())


