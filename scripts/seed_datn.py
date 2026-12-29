import os
import sys
import uuid
import time
import uvloop
import asyncio

asyncio.set_event_loop_policy(uvloop.EventLoopPolicy())
loop = asyncio.get_event_loop()

# Add root directory to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from application.server import app
from application.database import db
from application.models.model_manage import Project, Employee
from application.models.models import Task, TaskWorkLog

def seed_datn_data():
    tenant_id = "default"
    project_id = uuid.UUID("b1000000-0000-0000-0000-000000000001")
    
    # 1. Project
    project = db.session.query(Project).filter_by(id=project_id).first()
    if not project:
        project = Project(
            id=project_id,
            code="DATN-2026-CNTT01",
            name="Xây dựng hệ thống quản lý và theo dõi tiến độ đồ án tốt nghiệp",
            description="Hệ thống quản lý và theo dõi tiến độ đồ án tốt nghiệp tích hợp bảng Kanban và nhật ký công việc theo tuần",
            status=1,
            tenant_id=tenant_id
        )
        db.session.add(project)
        db.session.commit()
        print("Created Project:", project.name)
    else:
        print("Project already exists:", project.name)

    # 2. Employees (Student & Supervisor)
    sv_id = uuid.UUID("a1000000-0000-0000-0000-000000000001")
    gv_id = uuid.UUID("a2000000-0000-0000-0000-000000000002")

    sv = db.session.query(Employee).filter_by(id=sv_id).first()
    if not sv:
        sv = Employee(
            id=sv_id,
            code="SV-2020601234",
            name="Trần Anh Quân",
            email="quan.ta2060@sv.devwork.edu.vn",
            phone="0987654321",
            tenant_id=tenant_id
        )
        db.session.add(sv)

    gv = db.session.query(Employee).filter_by(id=gv_id).first()
    if not gv:
        gv = Employee(
            id=gv_id,
            code="GV-0889",
            name="TS. Nguyễn Hoàng Nam",
            email="nam.nh@devwork.edu.vn",
            phone="0912345678",
            tenant_id=tenant_id
        )
        db.session.add(gv)
    db.session.commit()
    print("Created/Verified Student & Supervisor")

    # 3. Tasks
    existing_tasks = db.session.query(Task).filter_by(project_id=project_id).count()
    if existing_tasks == 0:
        tasks_data = [
            # To Do (status: 1)
            {
                "code": "TASK-101",
                "code_num": 101,
                "name": "Xây dựng trang xem lịch sử chỉnh sửa báo cáo tuần",
                "description": "Cho phép sinh viên và GVHD xem lại các phiên bản nháp và nhận xét cũ của từng tuần.",
                "status": 1,
                "priority": 3,
                "tags": ["Frontend", "Tuần 9"],
                "assignee_name": "Trần Anh Quân"
            },
            {
                "code": "TASK-102",
                "code_num": 102,
                "name": "Tích hợp tính năng gửi email thông báo khi GV duyệt",
                "description": "Cấu hình SMTP gửi mail tự động cho sinh viên khi GV phê duyệt hoặc yêu cầu bổ sung minh chứng.",
                "status": 1,
                "priority": 2,
                "tags": ["Backend", "Tuần 9"],
                "assignee_name": "Trần Anh Quân"
            },
            {
                "code": "TASK-103",
                "code_num": 103,
                "name": "Xuất file PDF tổng hợp tiến độ 12 tuần chuẩn mẫu Khoa",
                "description": "Sinh viên có thể tải về file PDF chứa đầy đủ chữ ký số hoặc xác nhận điện tử của GVHD.",
                "status": 1,
                "priority": 2,
                "tags": ["Báo cáo", "Tuần 10"],
                "assignee_name": "Trần Anh Quân"
            },
            # In Progress (status: 2)
            {
                "code": "TASK-201",
                "code_num": 201,
                "name": "Xây dựng component Upload minh chứng (Images, PDFs)",
                "description": "Hỗ trợ kéo thả file, validate dung lượng tối đa 10MB, hiển thị tiến độ upload.",
                "status": 2,
                "priority": 2,
                "tags": ["Frontend", "Tuần 8"],
                "assignee_name": "Trần Anh Quân"
            },
            {
                "code": "TASK-202",
                "code_num": 202,
                "name": "Viết nội dung báo cáo tuần 8 & liên kết GitHub PR",
                "description": "Ghi nhận 18 giờ làm việc, đính kèm kết quả pull request và mô tả khó khăn khi preview file.",
                "status": 2,
                "priority": 3,
                "tags": ["Báo cáo", "Tuần 8"],
                "assignee_name": "Trần Anh Quân"
            },
            # Under Review (status: 3)
            {
                "code": "TASK-301",
                "code_num": 301,
                "name": "Bảng Kanban kéo thả công việc với 4 cột trạng thái",
                "description": "Hỗ trợ kéo thả card giữa các cột Cần làm -> Đang làm -> Chờ duyệt -> Hoàn thành.",
                "status": 3,
                "priority": 2,
                "tags": ["Frontend", "Tuần 7"],
                "assignee_name": "Trần Anh Quân"
            },
            {
                "code": "TASK-302",
                "code_num": 302,
                "name": "Dashboard biểu đồ tiến độ & Cảnh báo trễ hạn",
                "description": "Thống kê tổng số task, tỷ lệ hoàn thành theo tuần, danh sách cảnh báo công việc bị trễ hạn.",
                "status": 3,
                "priority": 2,
                "tags": ["Frontend", "Tuần 7"],
                "assignee_name": "Trần Anh Quân"
            },
            # Done (status: 4)
            {
                "code": "TASK-401",
                "code_num": 401,
                "name": "Đặc tả yêu cầu phần mềm (SRS) và tài liệu Use Case",
                "description": "Hoàn thiện tài liệu 45 trang mô tả toàn bộ tác nhân, luồng nghiệp vụ và phi chức năng.",
                "status": 4,
                "priority": 2,
                "tags": ["Tài liệu", "Tuần 2"],
                "assignee_name": "Trần Anh Quân"
            },
            {
                "code": "TASK-402",
                "code_num": 402,
                "name": "Thiết kế CSDL quan hệ PostgreSQL & Scripts Migration",
                "description": "16 bảng dữ liệu, cấu hình quan hệ cascade, indexes và migration Alembic.",
                "status": 4,
                "priority": 2,
                "tags": ["Database", "Tuần 3"],
                "assignee_name": "Trần Anh Quân"
            },
            {
                "code": "TASK-403",
                "code_num": 403,
                "name": "Thiết kế Prototype UI/UX trên Figma (Desktop & Mobile)",
                "description": "Wireframe và High-fidelity prototypes cho toàn bộ màn hình hệ thống.",
                "status": 4,
                "priority": 3,
                "tags": ["UI/UX", "Tuần 4"],
                "assignee_name": "Trần Anh Quân"
            },
            {
                "code": "TASK-404",
                "code_num": 404,
                "name": "Phát triển RESTful APIs cho xác thực người dùng và Roles",
                "description": "API Đăng nhập, SSO Token verification, Middleware phân quyền Sinh viên / GVHD.",
                "status": 4,
                "priority": 2,
                "tags": ["Backend", "Tuần 5"],
                "assignee_name": "Trần Anh Quân"
            },
            {
                "code": "TASK-405",
                "code_num": 405,
                "name": "Xây dựng REST APIs quản lý Task và Di chuyển Kanban",
                "description": "CRUD Task, API di chuyển trạng thái, ghi nhận lịch sử thay đổi.",
                "status": 4,
                "priority": 2,
                "tags": ["Backend", "Tuần 6"],
                "assignee_name": "Trần Anh Quân"
            }
        ]

        for item in tasks_data:
            t = Task(
                id=uuid.uuid4(),
                project_id=project_id,
                code=item["code"],
                code_num=item["code_num"],
                name=item["name"],
                description=item["description"],
                status=item["status"],
                priority=item["priority"],
                tags=item["tags"],
                assignee_name=item["assignee_name"],
                creator_name="Trần Anh Quân",
                report_to_name="TS. Nguyễn Hoàng Nam",
                tenant_id=tenant_id
            )
            db.session.add(t)
        db.session.commit()
        print(f"Created {len(tasks_data)} Tasks for Project")
    else:
        print(f"Tasks already exist: {existing_tasks}")

if __name__ == "__main__":
    seed_datn_data()
