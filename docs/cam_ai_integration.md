Đúng, **thiếu một lớp rất quan trọng** trong thiết kế trước: kết quả **CAM AI Observation / Inspection**.

Không nên ghi trực tiếp kết quả camera vào `SOPExecution` hoặc `SLAExecution`, vì một lần camera phát hiện có thể chứa nhiều observation, nhiều bằng chứng ảnh/video và có thể đồng thời đánh giá nhiều SOP/metric.

Tôi sẽ bổ sung một lớp:

```text
CAMERA / IMAGE
      ↓
AI Inspection
      ↓
Observation
      ↓
SOP / SLA Evaluation
      ↓
Violation / Compliance
      ↓
Workspace / Performance
```

## 1. Model `AIInspection`

Đại diện cho **một lần AI phân tích ảnh/video/camera**.

```python
class AIInspection(CommonModel):
    __tablename__ = "ai_inspection"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=False
    )

    # camera / uploaded image / video / stream
    source_type = db.Column(
        String(50),
        index=True,
        nullable=False
    )
    # camera
    # image
    # video
    # mobile
    # upload

    source_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    camera_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    location_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    captured_at = db.Column(
        BigInteger(),
        index=True
    )

    started_at = db.Column(BigInteger())
    completed_at = db.Column(BigInteger())

    # model
    ai_model = db.Column(
        String(255)
    )

    ai_model_version = db.Column(
        String(100)
    )

    inspection_type = db.Column(
        String(100),
        index=True
    )

    # sop_compliance
    # safety
    # hygiene
    # uniform
    # service
    # housekeeping
    # security
    # custom

    status = db.Column(
        String(30),
        index=True
    )

    # pending
    # processing
    # completed
    # failed

    confidence = db.Column(
        Float()
    )

    processing_time_ms = db.Column(
        Integer()
    )

    image_count = db.Column(
        Integer(),
        default=0
    )

    video_duration = db.Column(
        Float()
    )

    properties = db.Column(JSONB())
```

---

# 2. `AIObservation`

Đây mới là bảng **quan trọng nhất**.

Một inspection có thể có nhiều observation:

```text
Camera
   ↓
Inspection #123
   ├── nhân viên không đeo khẩu trang
   ├── nhân viên không mặc đúng đồng phục
   ├── quầy không sạch
   └── khách đang chờ > SLA
```

Model:

```python
class AIObservation(CommonModel):
    __tablename__ = "ai_observation"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=False
    )

    inspection_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey(
            "ai_inspection.id",
            ondelete="CASCADE"
        ),
        index=True,
        nullable=False
    )

    observation_type = db.Column(
        String(100),
        index=True,
        nullable=False
    )

    # person
    # object
    # action
    # behavior
    # environment
    # event
    # violation
    # compliance

    code = db.Column(
        String(100),
        index=True
    )

    name = db.Column(
        String(255)
    )

    description = db.Column(
        Text()
    )

    confidence = db.Column(
        Float()
    )

    # AI phát hiện cái gì
    detected_value = db.Column(
        JSONB()
    )

    # bounding box
    bbox = db.Column(
        JSONB()
    )

    # polygon / segmentation
    polygon = db.Column(
        JSONB()
    )

    # frame trong video
    frame_no = db.Column(
        Integer()
    )

    timestamp_ms = db.Column(
        BigInteger()
    )

    # người/đối tượng được nhận diện
    subject_type = db.Column(
        String(50)
    )

    subject_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    subject_name = db.Column(
        String(255)
    )

    properties = db.Column(
        JSONB()
    )
```

---

# 3. `AIObservationEvidence`

Không nên nhét ảnh vào `AIObservation`.

Ảnh/video/frame là evidence.

```python
class AIObservationEvidence(CommonModel):
    __tablename__ = "ai_observation_evidence"

    tenant_id = db.Column(
        String(),
        index=True,
        nullable=False
    )

    observation_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey(
            "ai_observation.id",
            ondelete="CASCADE"
        ),
        index=True,
        nullable=False
    )

    artifact_id = db.Column(
        UUID(as_uuid=True),
        index=True
    )

    evidence_type = db.Column(
        String(50),
        index=True
    )

    # image
    # video
    # frame
    # snapshot

    file_url = db.Column(
        String()
    )

    storage_path = db.Column(
        String()
    )

    captured_at = db.Column(
        BigInteger(),
        index=True
    )

    frame_no = db.Column(
        Integer()
    )

    timestamp_ms = db.Column(
        BigInteger()
    )

    checksum = db.Column(
        String(128)
    )

    metadata = db.Column(
        JSONB()
    )
```

Nếu hệ thống Dataroom đã quản lý artifact/file thì `artifact_id` là đủ, không cần duplicate file management.

---

# 4. `SOPInspectionResult`

Đây là bảng nối **AI → SOP**.

Ví dụ:

```text
SOP:
"Nhân viên phải đeo khẩu trang"

AI:
Detected = false

→ SOP = FAIL
```

```python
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
```

---

# 5. `SOPViolation`

Tôi **khuyên nên có bảng riêng** cho violation.

Không nên chỉ dựa vào:

```text
SOPInspectionResult.result = fail
```

Vì violation là một business event cần workflow.

Ví dụ:

```text
AI phát hiện:
Nhân viên không đội mũ

        ↓

Violation

        ↓

Create Task

        ↓

Notify Manager

        ↓

Employee Correct

        ↓

Close Violation
```

Model:

```python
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
```

---

# 6. SLA từ Camera

Tương tự SOP, AI có thể **đo SLA**.

Ví dụ khách sạn:

```text
Camera
  ↓
Khách đứng ở reception
  ↓
AI phát hiện 14:01
  ↓
Nhân viên bắt đầu phục vụ 14:04
  ↓
Duration = 3 phút

SLA:
Response <= 5 phút

→ MET
```

Bảng `SLAExecution` ở thiết kế trước **có thể dùng**, nhưng cần thêm thông tin nguồn AI:

```python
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

    datatype_id = db.Column(
        UUID(as_uuid=True),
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

    confidence = db.Column(
        Float()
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
```

---

# 7. Thêm `AIEvent`

Có một vấn đề nữa: camera không chỉ tạo violation.

Nó có thể phát hiện:

```text
person_enter
person_exit
queue_start
queue_end
service_start
service_end
cleaning_start
cleaning_end
customer_waiting
employee_serving
safety_violation
uniform_violation
```

Do đó tôi sẽ có một bảng event riêng.

```python
class AIEvent(CommonModel):
    __tablename__ = "ai_event"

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

    event_type = db.Column(
        String(100),
        index=True,
        nullable=False
    )

    event_code = db.Column(
        String(100),
        index=True
    )

    subject_type = db.Column(
        String(50)
    )

    subject_id = db.Column(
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

    started_at = db.Column(
        BigInteger(),
        index=True
    )

    ended_at = db.Column(
        BigInteger(),
        index=True
    )

    duration = db.Column(
        BigInteger()
    )

    confidence = db.Column(
        Float()
    )

    payload = db.Column(
        JSONB()
    )

    properties = db.Column(
        JSONB()
    )
```

---

# 8. DataType nên dùng thế nào?

Ví dụ DataType:

```text
duration
    base_type = duration
    unit = second

percentage
    base_type = percentage
    unit = %

count
    base_type = integer
    unit = count

currency
    base_type = decimal
    unit = VND

rating
    base_type = decimal
    min = 1
    max = 5

boolean
    base_type = boolean
```

Khi đó:

### Retail

```text
SOP Metric

uniform_compliance
datatype = boolean

service_time
datatype = duration

queue_length
datatype = integer
```

### Hospital

```text
patient_waiting_time
datatype = duration

patient_satisfaction
datatype = rating

hand_hygiene_compliance
datatype = percentage
```

### Hotel

```text
room_cleaning_time
datatype = duration

room_ready
datatype = boolean

guest_waiting_time
datatype = duration
```

### Academy

```text
class_start_delay
datatype = duration

attendance_rate
datatype = percentage

teacher_presence
datatype = boolean
```

---

# 9. Tổng thể sau khi bổ sung

Tôi sẽ chốt architecture thành:

```text
                    DATAROOM
                       │
                 SOP / Policy
                       │
                       ▼
              KNOWLEDGE ENGINE
                       │
          ┌────────────┴────────────┐
          │                         │
         SOP                        SLA
          │                         │
      SOP Version               SLA Rule
          │                         │
      SOP Step                  SLA Metric
          │
      SOP Metric
          │
          ▼
       WORKSPACE
          │
       Assignment
          │
          ▼
       TASK / WORK
          │
          │
          ├─────────────────────┐
          │                     │
          ▼                     ▼
      HUMAN WORK            CAM AI
                              │
                       AI Inspection
                              │
                       AI Observation
                              │
                       AI Event
                              │
               ┌──────────────┴──────────────┐
               │                             │
               ▼                             ▼
        SOP Evaluation                 SLA Evaluation
               │                             │
               ▼                             ▼
        SOPViolation                   SLAExecution
               │
               ▼
             TASK
               │
               ▼
        PERFORMANCE ENGINE
```

### Như vậy mỗi nguồn đều được truy vết:

```text
SOPViolation
    ↓
SOP
    ↓
SOPVersion
    ↓
SOPStep
    ↓
AIObservation
    ↓
AIInspection
    ↓
Camera
    ↓
Evidence Image / Video
```

Đây là điểm rất quan trọng cho enterprise: sau này manager không chỉ thấy **“nhân viên vi phạm SOP”**, mà click vào được:

> **Vi phạm gì → SOP nào → version nào → bước nào → AI phát hiện lúc nào → camera nào → ảnh/frame nào → confidence bao nhiêu → nhân viên nào → location nào → đã tạo task xử lý chưa → đã khắc phục chưa.**

Và `Dataroom/Knowledge Engine` vẫn giữ **“quy định phải làm gì”**, còn **AIInspection/Observation/Violation/SLAExecution** giữ **“thực tế đã xảy ra gì”**. Đây là separation tôi nghĩ nên giữ rất chặt.
