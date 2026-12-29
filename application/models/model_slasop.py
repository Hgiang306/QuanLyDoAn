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

# Dataroom
#     │
#     │ Document / SOP / SLA source
#     ▼
# Knowledge Engine
#     │
#     ├── SOP
#     │    ├── Version
#     │    ├── Step
#     │    ├── Checklist
#     │    └── Metric
#     │
#     ├── SLA
#     │    ├── Rule
#     │    └── Metric
#     │
#     └── DataType
#            │
#            ▼
#        Workspace
#            │
#            ├── Task
#            ├── SOP Execution
#            ├── Step Execution
#            └── SLA Execution
#            │
#            ▼
#       Performance

# SOP/SLA = Definition
# Workspace = Execution
# Performance = Measurement


class DataType(CommonModel):
    __tablename__ = "data_type"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=True
    )

    code = db.Column(
        String(50),
        index=True,
        nullable=False
    )

    name = db.Column(
        String(255),
        nullable=False
    )

    description = db.Column(Text())

    # string
    # integer
    # decimal
    # boolean
    # date
    # datetime
    # duration
    # currency
    # percentage
    # rating
    # enum
    # json

    base_type = db.Column(
        String(50),
        nullable=False
    )

    # Ví dụ:
    #
    # duration:
    #   unit = second
    #
    # currency:
    #   unit = VND
    #
    # percentage:
    #   min = 0
    #   max = 100
    #
    # rating:
    #   min = 1
    #   max = 5

    unit = db.Column(String(50))

    min_value = db.Column(Float())

    max_value = db.Column(Float())

    format = db.Column(String(100))

    properties = db.Column(JSONB())

    active = db.Column(
        Boolean(),
        default=True,
        index=True
    )

    __table_args__ = (
        UniqueConstraint(
            "code",
            "tenant_id",
            name="data_type_code_tenant_id_uc"
        ),
    )

# SOP Definition
class SOP(CommonModel):
    __tablename__ = "sop"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=False
    )

    code = db.Column(
        String(64),
        index=True,
        nullable=False
    )

    name = db.Column(
        String(500),
        nullable=False
    )

    name_for_search = db.Column(
        String(500),
        index=True
    )

    description = db.Column(Text())

    # retail
    # academy
    # hospital
    # hotel
    # manufacturing
    # banking
    # generic

    domain_type = db.Column(
        String(50),
        index=True,
        nullable=False,
        default="generic"
    )

    # sales
    # customer_service
    # operation
    # finance
    # hr
    # academic
    # clinical
    # housekeeping
    # front_office
    # etc.

    category = db.Column(
        String(100),
        index=True
    )

    owner_department_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    owner_role_code = db.Column(
        String(100)
    )

    # draft
    # active
    # suspended
    # archived

    status = db.Column(
        String(30),
        index=True,
        default="draft"
    )

    current_version_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    source_document_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    source_revision_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    tags = db.Column(JSONB())

    properties = db.Column(JSONB())

    active = db.Column(
        Boolean(),
        default=True
    )

    __table_args__ = (
        UniqueConstraint(
            "code",
            "tenant_id",
            name="sop_code_tenant_id_uc"
        ),
    )

# SOP Version
# quan trọng cho audit.
class SOPVersion(CommonModel):
    __tablename__ = "sop_version"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=False
    )

    sop_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey(
            "sop.id",
            ondelete="CASCADE"
        ),
        index=True,
        nullable=False
    )

    version = db.Column(
        Integer(),
        nullable=False
    )

    version_name = db.Column(
        String(100)
    )

    description = db.Column(Text())

    effective_from = db.Column(
        BigInteger(),
        index=True
    )

    effective_to = db.Column(
        BigInteger(),
        index=True
    )

    status = db.Column(
        String(30),
        default="draft",
        index=True
    )

    # draft
    # review
    # approved
    # published
    # archived

    source_document_id = db.Column(
        UUID(as_uuid=True)
    )

    source_revision_id = db.Column(
        UUID(as_uuid=True)
    )

    approved_by = db.Column(
        UUID(as_uuid=True)
    )

    approved_at = db.Column(
        BigInteger()
    )

    published_at = db.Column(
        BigInteger()
    )

    content = db.Column(
        JSONB()
    )

    properties = db.Column(
        JSONB()
    )

    sop = db.relationship(
        "SOP",
        foreign_keys=[sop_id]
    )

    __table_args__ = (
        UniqueConstraint(
            "sop_id",
            "version",
            "tenant_id",
            name="sop_version_uc"
        ),
    )

class SOPStep(CommonModel):
    __tablename__ = "sop_step"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=False
    )

    sop_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey(
            "sop.id",
            ondelete="CASCADE"
        ),
        index=True,
        nullable=False
    )

    sop_version_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey(
            "sop_version.id",
            ondelete="CASCADE"
        ),
        index=True,
        nullable=False
    )

    parent_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey(
            "sop_step.id",
            ondelete="SET NULL"
        ),
        index=True
    )

    code = db.Column(
        String(64),
        index=True,
        nullable=False
    )

    name = db.Column(
        String(500),
        nullable=False
    )

    name_for_search = db.Column(
        String(500),
        index=True
    )

    description = db.Column(
        Text()
    )

    ordinal = db.Column(
        Integer(),
        default=1,
        index=True
    )

    # manual
    # automatic
    # approval
    # checklist
    # inspection
    # measurement
    # decision

    step_type = db.Column(
        String(50),
        default="manual"
    )

    # role / position thực hiện
    role_code = db.Column(
        String(100),
        index=True
    )

    department_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    # Có bắt buộc hay không
    required = db.Column(
        Boolean(),
        default=True
    )

    # Có cần evidence không
    evidence_required = db.Column(
        Boolean(),
        default=False
    )

    # Có cần người khác verify không
    verification_required = db.Column(
        Boolean(),
        default=False
    )

    estimated_duration = db.Column(
        Integer()
    )

    estimated_duration_unit = db.Column(
        String(20),
        default="minute"
    )

    input_schema = db.Column(
        JSONB()
    )

    output_schema = db.Column(
        JSONB()
    )

    condition = db.Column(
        JSONB()
    )

    properties = db.Column(
        JSONB()
    )

    active = db.Column(
        Boolean(),
        default=True
    )

# Một SOP không chỉ có checklist mà phải có chỉ số để đo việc thực hiện.
class SOPMetric(CommonModel):
    __tablename__ = "sop_metric"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=False
    )

    sop_id = db.Column(
        UUID(as_uuid=True),
        index=True,
        nullable=False
    )

    sop_version_id = db.Column(
        UUID(as_uuid=True),
        index=True,
        nullable=False
    )

    sop_step_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    code = db.Column(
        String(100),
        index=True,
        nullable=False
    )

    name = db.Column(
        String(255),
        nullable=False
    )

    description = db.Column(
        Text()
    )

    datatype_id = db.Column(
        UUID(as_uuid=True),
        index=True,
        nullable=False
    )

    # count
    # sum
    # average
    # min
    # max
    # duration
    # percentage
    # boolean
    # compliance

    aggregation = db.Column(
        String(50)
    )

    target_value = db.Column(
        Float()
    )

    min_value = db.Column(
        Float()
    )

    max_value = db.Column(
        Float()
    )

    unit = db.Column(
        String(50)
    )

    formula = db.Column(
        Text()
    )

    calculation_config = db.Column(
        JSONB()
    )

    active = db.Column(
        Boolean(),
        default=True
    )

# SLA nên tách khỏi SOP.
# Một SOP có thể có SLA, nhưng SLA cũng có thể tồn tại độc lập.

# Ví dụ:
# SLA:
# Customer response ≤ 5 minutes

class SLA(CommonModel):
    __tablename__ = "sla"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=False
    )

    code = db.Column(
        String(64),
        index=True,
        nullable=False
    )

    name = db.Column(
        String(500),
        nullable=False
    )

    name_for_search = db.Column(
        String(500),
        index=True
    )

    description = db.Column(
        Text()
    )

    domain_type = db.Column(
        String(50),
        index=True,
        default="generic"
    )

    category = db.Column(
        String(100),
        index=True
    )

    service_type = db.Column(
        String(100),
        index=True
    )

    priority = db.Column(
        SmallInteger(),
        default=3
    )

    status = db.Column(
        String(30),
        default="draft",
        index=True
    )

    source_document_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    source_revision_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    active = db.Column(
        Boolean(),
        default=True
    )

    properties = db.Column(
        JSONB()
    )

    __table_args__ = (
        UniqueConstraint(
            "code",
            "tenant_id",
            name="sla_code_tenant_id_uc"
        ),
    )

# SLA Rule
# Đây là nơi chứa điều kiện cụ thể.
# Ví dụ:
# Nếu priority = high
# → response <= 5 minutes

class SLARule(CommonModel):
    __tablename__ = "sla_rule"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=False
    )

    sla_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey(
            "sla.id",
            ondelete="CASCADE"
        ),
        index=True,
        nullable=False
    )

    code = db.Column(
        String(100),
        nullable=False
    )

    name = db.Column(
        String(255),
        nullable=False
    )

    description = db.Column(
        Text()
    )

    # trigger event
    trigger_event = db.Column(
        String(100),
        index=True
    )

    # điều kiện áp dụng
    condition = db.Column(
        JSONB()
    )

    # response / resolution / completion
    metric_type = db.Column(
        String(50),
        nullable=False
    )

    # duration
    # count
    # percentage
    # value

    datatype_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    target_value = db.Column(
        Float()
    )

    warning_value = db.Column(
        Float()
    )

    breach_value = db.Column(
        Float()
    )

    unit = db.Column(
        String(50)
    )

    # calendar / business_hour / 24x7

    calendar_type = db.Column(
        String(50),
        default="24x7"
    )

    business_calendar_id = db.Column(
        UUID(as_uuid=True)
    )

    # Tính từ event nào đến event nào

    start_event = db.Column(
        String(100)
    )

    end_event = db.Column(
        String(100)
    )

    priority = db.Column(
        SmallInteger(),
        default=3
    )

    active = db.Column(
        Boolean(),
        default=True
    )

    properties = db.Column(
        JSONB()
    )

class SLARule(CommonModel):
    __tablename__ = "sla_rule"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=False
    )

    sla_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey(
            "sla.id",
            ondelete="CASCADE"
        ),
        index=True,
        nullable=False
    )

    code = db.Column(
        String(100),
        nullable=False
    )

    name = db.Column(
        String(255),
        nullable=False
    )

    description = db.Column(
        Text()
    )

    # trigger event
    trigger_event = db.Column(
        String(100),
        index=True
    )

    # điều kiện áp dụng
    condition = db.Column(
        JSONB()
    )

    # response / resolution / completion
    metric_type = db.Column(
        String(50),
        nullable=False
    )

    # duration
    # count
    # percentage
    # value

    datatype_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    target_value = db.Column(
        Float()
    )

    warning_value = db.Column(
        Float()
    )

    breach_value = db.Column(
        Float()
    )

    unit = db.Column(
        String(50)
    )

    # calendar / business_hour / 24x7

    calendar_type = db.Column(
        String(50),
        default="24x7"
    )

    business_calendar_id = db.Column(
        UUID(as_uuid=True)
    )

    # Tính từ event nào đến event nào

    start_event = db.Column(
        String(100)
    )

    end_event = db.Column(
        String(100)
    )

    priority = db.Column(
        SmallInteger(),
        default=3
    )

    active = db.Column(
        Boolean(),
        default=True
    )

    properties = db.Column(
        JSONB()
    )

#một SOP có thể có nhiều SLA và một SLA có thể áp dụng cho nhiều SOP.
class SOPSLA(CommonModel):
    __tablename__ = "sop_sla"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=False
    )

    sop_id = db.Column(
        UUID(as_uuid=True),
        index=True,
        nullable=False
    )

    sop_version_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    sop_step_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    sla_id = db.Column(
        UUID(as_uuid=True),
        index=True,
        nullable=False
    )

    sla_rule_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    required = db.Column(
        Boolean(),
        default=True
    )

    properties = db.Column(
        JSONB()
    )

    __table_args__ = (
        UniqueConstraint(
            "sop_version_id",
            "sop_step_id",
            "sla_id",
            "sla_rule_id",
            "tenant_id",
            name="sop_sla_uc"
        ),
    )

class SOPAssignment(CommonModel):
    __tablename__ = "sop_assignment"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=False
    )

    sop_id = db.Column(
        UUID(as_uuid=True),
        index=True,
        nullable=False
    )

    sop_version_id = db.Column(
        UUID(as_uuid=True),
        index=True,
        nullable=False
    )

    # employee / role / department / location

    target_type = db.Column(
        String(30),
        index=True
    )

    # employee
    # role
    # department
    # location
    # organization

    target_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    target_code = db.Column(
        String(100)
    )

    target_name = db.Column(
        String(255)
    )

    effective_from = db.Column(
        BigInteger(),
        index=True
    )

    effective_to = db.Column(
        BigInteger(),
        index=True
    )

    active = db.Column(
        Boolean(),
        default=True
    )

    properties = db.Column(
        JSONB()
    )

# đã có Task với assignee, start/end time, status, workflow... rồi.
# Chỉ thêm bảng liên kết:

class SOPExecution(CommonModel):
    __tablename__ = "sop_execution"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=False
    )

    sop_id = db.Column(
        UUID(as_uuid=True),
        index=True,
        nullable=False
    )

    sop_version_id = db.Column(
        UUID(as_uuid=True),
        index=True,
        nullable=False
    )

    task_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey(
            "task.id",
            ondelete="SET NULL"
        ),
        index=True
    )

    employee_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    location_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    started_at = db.Column(
        BigInteger(),
        index=True
    )

    completed_at = db.Column(
        BigInteger(),
        index=True
    )

    status = db.Column(
        String(30),
        index=True
    )

    # pending
    # processing
    # completed
    # failed
    # skipped

    compliance_status = db.Column(
        String(30),
        index=True
    )

    # pass
    # partial
    # fail

    score = db.Column(
        Float()
    )

    evidence = db.Column(
        JSONB()
    )

    properties = db.Column(
        JSONB()
    )

class SOPStepExecution(CommonModel):
    __tablename__ = "sop_step_execution"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=False
    )

    sop_execution_id = db.Column(
        UUID(as_uuid=True),
        index=True,
        nullable=False
    )

    sop_step_id = db.Column(
        UUID(as_uuid=True),
        index=True,
        nullable=False
    )

    task_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    employee_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    status = db.Column(
        String(30),
        index=True
    )

    started_at = db.Column(
        BigInteger()
    )

    completed_at = db.Column(
        BigInteger()
    )

    actual_duration = db.Column(
        BigInteger()
    )

    result = db.Column(
        JSONB()
    )

    evidence = db.Column(
        JSONB()
    )

    verification_status = db.Column(
        String(30)
    )

    verified_by = db.Column(
        UUID(as_uuid=True)
    )

    verified_at = db.Column(
        BigInteger()
    )

    properties = db.Column(
        JSONB()
    )

class SLAExecution(CommonModel):
    __tablename__ = "sla_execution"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=False
    )

    sla_id = db.Column(
        UUID(as_uuid=True),
        index=True,
        nullable=False
    )

    sla_rule_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    sop_execution_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    task_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )
    # AI source
    inspection_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    observation_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    employee_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    location_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    start_at = db.Column(
        BigInteger(),
        index=True
    )

    due_at = db.Column(
        BigInteger(),
        index=True
    )

    completed_at = db.Column(
        BigInteger(),
        index=True
    )

    target_value = db.Column(
        Float()
    )

    actual_value = db.Column(
        Float()
    )

    variance_value = db.Column(
        Float()
    )

    datatype_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    unit = db.Column(
        String(50)
    )

    status = db.Column(
        String(30),
        index=True
    )

    # pending
    # met
    # warning
    # breached
    # cancelled

    breach_reason = db.Column(
        Text()
    )

    properties = db.Column(
        JSONB()
    )

# Retail
# domain_type = retail

# SOP
#   RETAIL-SALE-001
#   "Tư vấn và bán hàng"

# SLA
#   RETAIL-SLA-001
#   "Phản hồi khách hàng ≤ 5 phút"

# Metric
#   conversion_rate
#   average_service_time
#   basket_value
#   complaint_rate
#   accessory_attach_rate
# Học viện
# domain_type = academy

# SOP
#   ACADEMY-CLASS-001
#   "Chuẩn bị lớp học"

# SOP
#   ACADEMY-STUDENT-001
#   "Tiếp nhận học viên"

# SLA
#   ACADEMY-SLA-001
#   "Phản hồi phụ huynh ≤ 30 phút"

# Metric
#   attendance_rate
#   homework_completion_rate
#   teacher_class_start_delay
#   student_retention
# Bệnh viện
# domain_type = hospital

# SOP
#   HOSPITAL-RECEPTION-001
#   "Tiếp nhận bệnh nhân"

# SOP
#   HOSPITAL-CLINICAL-001
#   "Quy trình khám"

# SLA
#   HOSPITAL-SLA-001
#   "Thời gian chờ khám ≤ 30 phút"

# Metric
#   waiting_time
#   consultation_duration
#   patient_satisfaction
#   incident_rate
# Khách sạn
# domain_type = hotel

# SOP
#   HOTEL-FRONT-001
#   "Check-in khách"

# SOP
#   HOTEL-HOUSEKEEPING-001
#   "Dọn phòng"

# SLA
#   HOTEL-SLA-001
#   "Phòng sẵn sàng ≤ 30 phút"

# Metric
#   room_ready_time
#   checkin_time
#   housekeeping_duration
#   occupancy_rate
#   guest_satisfaction

class MetricDimension(CommonModel):
    __tablename__ = "metric_dimension"

    tenant_id = db.Column(String(), index=True)

    metric_id = db.Column(
        UUID(as_uuid=True),
        index=True,
        nullable=False
    )

    dimension_type = db.Column(
        String(50),
        index=True
    )

    # employee
    # role
    # department
    # location
    # product
    # service
    # customer
    # shift
    # date

    field_code = db.Column(
        String(100)
    )

    datatype_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    properties = db.Column(JSONB())



# CAMERA / IMAGE
#       ↓
# AI Inspection
#       ↓
# Observation
#       ↓
# SOP / SLA Evaluation
#       ↓
# Violation / Compliance
#       ↓
# Workspace / Performance

# `SOPInspectionResult`

# Đây là bảng nối **AI → SOP**.

# Ví dụ:

# ```text
# SOP:
# "Nhân viên phải đeo khẩu trang"

# AI:
# Detected = false

# → SOP = FAIL

class SOPInspectionResult(CommonModel):
    __tablename__ = "sop_inspection_result"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=False
    )

    inspection_id = db.Column(
        UUID(as_uuid=True),
        index=True,
        nullable=False
    )

    observation_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    sop_id = db.Column(
        UUID(as_uuid=True),
        index=True,
        nullable=False
    )

    sop_version_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    sop_step_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    sop_metric_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    employee_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    location_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    # pass
    # partial
    # fail
    # not_applicable
    # unknown

    result = db.Column(
        String(30),
        index=True
    )

    expected_value = db.Column(
        JSONB()
    )

    actual_value = db.Column(
        JSONB()
    )

    score = db.Column(
        Float()
    )

    confidence = db.Column(
        Float()
    )

    evaluated_at = db.Column(
        BigInteger(),
        index=True
    )

    verified = db.Column(
        Boolean(),
        default=False
    )

    verified_by = db.Column(
        UUID(as_uuid=True)
    )

    verified_at = db.Column(
        BigInteger()
    )

    properties = db.Column(
        JSONB()
    )


# AI phát hiện:
# Nhân viên không đội mũ
#         ↓
# Violation
#         ↓
# Create Task
#         ↓
# Notify Manager
#         ↓
# Employee Correct
#         ↓
# Close Violation

class SOPViolation(CommonModel):
    __tablename__ = "sop_violation"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=False
    )

    inspection_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    observation_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    sop_id = db.Column(
        UUID(as_uuid=True),
        index=True,
        nullable=False
    )

    sop_version_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    sop_step_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    sop_metric_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    employee_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    location_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    violation_code = db.Column(
        String(100),
        index=True
    )

    violation_type = db.Column(
        String(100),
        index=True
    )

    severity = db.Column(
        String(30),
        index=True
    )

    # critical
    # high
    # medium
    # low

    title = db.Column(
        String(500)
    )

    description = db.Column(
        Text()
    )

    expected_value = db.Column(
        JSONB()
    )

    actual_value = db.Column(
        JSONB()
    )

    confidence = db.Column(
        Float()
    )

    detected_at = db.Column(
        BigInteger(),
        index=True
    )

    # open
    # acknowledged
    # correcting
    # resolved
    # rejected
    # false_positive

    status = db.Column(
        String(30),
        index=True,
        default="open"
    )

    task_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    resolved_at = db.Column(
        BigInteger()
    )

    resolved_by = db.Column(
        UUID(as_uuid=True)
    )

    resolution_note = db.Column(
        Text()
    )

    properties = db.Column(
        JSONB()
    )



#                   DATAROOM
#                        │
#                  SOP / Policy
#                        │
#                        ▼
#               KNOWLEDGE ENGINE
#                        │
#           ┌────────────┴────────────┐
#           │                         │
#          SOP                        SLA
#           │                         │
#       SOP Version               SLA Rule
#           │                         │
#       SOP Step                  SLA Metric
#           │
#       SOP Metric
#           │
#           ▼
#        WORKSPACE
#           │
#        Assignment
#           │
#           ▼
#        TASK / WORK
#           │
#           │
#           ├─────────────────────┐
#           │                     │
#           ▼                     ▼
#       HUMAN WORK            CAM AI
#                               │
#                        AI Inspection
#                               │
#                        AI Observation
#                               │
#                        AI Event
#                               │
#                ┌──────────────┴──────────────┐
#                │                             │
#                ▼                             ▼
#         SOP Evaluation                 SLA Evaluation
#                │                             │
#                ▼                             ▼
#         SOPViolation                   SLAExecution
#                │
#                ▼
#              TASK
#                │
#                ▼
#         PERFORMANCE ENGINE