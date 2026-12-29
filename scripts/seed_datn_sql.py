import uuid
import json
from sqlalchemy import create_engine, text

DATABASE_URI = "postgresql://YOUR_DB_USER:YOUR_DB_PASSWORD@localhost:5432/devworkspacedb"
engine = create_engine(DATABASE_URI)

def seed():
    with engine.connect() as conn:
        tenant_id = "default"
        project_id = "b1000000-0000-0000-0000-000000000001"
        sv_id = "a1000000-0000-0000-0000-000000000001"
        gv_id = "a2000000-0000-0000-0000-000000000002"

        # 1. Project
        res = conn.execute(text("SELECT count(*) FROM project WHERE id = :id"), {"id": project_id}).scalar()
        if res == 0:
            conn.execute(text("""
                INSERT INTO project (id, code, name, description, status, tenant_id)
                VALUES (:id, :code, :name, :description, :status, :tenant_id)
            """), {
                "id": project_id,
                "code": "DATN-2026-CNTT01",
                "name": "Xây dựng hệ thống quản lý và theo dõi tiến độ đồ án tốt nghiệp",
                "description": "Hệ thống quản lý và theo dõi tiến độ đồ án tốt nghiệp tích hợp bảng Kanban và nhật ký công việc theo tuần",
                "status": 1,
                "tenant_id": tenant_id
            })
            print("Seeded Project")
        else:
            print("Project exists")

        # 2. Employees (Student & Supervisor)
        res_sv = conn.execute(text("SELECT count(*) FROM employee WHERE id = :id"), {"id": sv_id}).scalar()
        if res_sv == 0:
            conn.execute(text("""
                INSERT INTO employee (id, employee_no, name, email, mobile_phone_number, tenant_id)
                VALUES (:id, :employee_no, :name, :email, :mobile_phone_number, :tenant_id)
            """), {
                "id": sv_id,
                "employee_no": "SV-2020601234",
                "name": "Trần Anh Quân",
                "email": "quan.ta2060@sv.devwork.edu.vn",
                "mobile_phone_number": "0987654321",
                "tenant_id": tenant_id
            })
            print("Seeded Student")
        else:
            print("Student exists")

        res_gv = conn.execute(text("SELECT count(*) FROM employee WHERE id = :id"), {"id": gv_id}).scalar()
        if res_gv == 0:
            conn.execute(text("""
                INSERT INTO employee (id, employee_no, name, email, mobile_phone_number, tenant_id)
                VALUES (:id, :employee_no, :name, :email, :mobile_phone_number, :tenant_id)
            """), {
                "id": gv_id,
                "employee_no": "GV-0889",
                "name": "TS. Nguyễn Hoàng Nam",
                "email": "nam.nh@devwork.edu.vn",
                "mobile_phone_number": "0912345678",
                "tenant_id": tenant_id
            })
            print("Seeded Supervisor")
        else:
            print("Supervisor exists")

        # Additional Members
        conn.execute(text("""
            INSERT INTO employee (id, employee_no, name, email, mobile_phone_number, tenant_id)
            VALUES 
            ('a3000000-0000-0000-0000-000000000003', 'SV-2020605678', 'Lê Thị Mai Anh', 'anh.ltm2060@sv.devwork.edu.vn', '0978112233', 'default'),
            ('a4000000-0000-0000-0000-000000000004', 'GV-0312', 'PGS.TS. Vũ Đình Khoa', 'khoa.vd@devwork.edu.vn', '0903889977', 'default')
            ON CONFLICT (id) DO NOTHING;
        """))

        # Seed Posts (Pinboard)
        res_posts = conn.execute(text("SELECT count(*) FROM post")).scalar()
        if res_posts == 0:
            conn.execute(text("""
                INSERT INTO post (id, title, content, author_name, category_name, is_feature, publish_at, tenant_id)
                VALUES 
                (:id1, 'Thông báo kế hoạch nộp quyển báo cáo ĐATN & Slide bảo vệ đợt 1', 'Sinh viên các ngành Kỹ thuật Phần mềm, Hệ thống Thông tin lưu ý hạn cuối nộp bản mềm thuyết minh ĐATN (PDF) có chữ ký đồng ý của GVHD trước 17:00 ngày 15/11/2026. Sau thời hạn này hệ thống sẽ khóa nộp.', 'Khoa Công nghệ Thông tin', 'Kế hoạch chung', True, 1792000000, 'default'),
                (:id2, 'Lịch họp review tiến độ đồ án tuần 8 & Hướng dẫn test UAT', 'Thầy nhắc các bạn nhóm ĐATN chuẩn bị sẵn demo tính năng kéo thả Kanban và bảng báo cáo tuần. Buổi họp sẽ diễn ra tại Văn phòng 402 - C10 vào sáng Thứ 5 tuần này lúc 09:00.', 'TS. Nguyễn Hoàng Nam', 'Thông báo GVHD', True, 1792100000, 'default'),
                (:id3, 'Hướng dẫn format trình bày và tài liệu tham khảo theo chuẩn IEEE', 'Sinh viên tải mẫu template Word/LaTeX và hướng dẫn trích dẫn tài liệu tham khảo chuẩn IEEE để áp dụng vào báo cáo đồ án tốt nghiệp. Quyển đồ án phải đạt tối thiểu 60 trang.', 'Hội đồng Khoa học Khoa CNTT', 'Quy chuẩn', False, 1791900000, 'default')
            """), {
                "id1": str(uuid.uuid4()),
                "id2": str(uuid.uuid4()),
                "id3": str(uuid.uuid4())
            })
            print("Seeded Pinboard posts")

        # Seed Task Work Logs
        res_wl = conn.execute(text("SELECT count(*) FROM task_work_log")).scalar()
        if res_wl == 0:
            tasks = conn.execute(text("SELECT id, name, tags FROM task WHERE project_id = 'b1000000-0000-0000-0000-000000000001'")).fetchall()
            for t in tasks:
                t_id, t_name, tags = t[0], t[1], t[2]
                week_str = "Tuần 1"
                if tags:
                    tag_list = tags if isinstance(tags, list) else json.loads(tags)
                    for tg in tag_list:
                        if str(tg).startswith("Tuần "):
                            week_str = str(tg)
                conn.execute(text("""
                    INSERT INTO task_work_log (id, project_id, task_id, content, time_spent, time_spent_in_seconds, status, tenant_id)
                    VALUES (:id, 'b1000000-0000-0000-0000-000000000001', :task_id, :content, 20, 72000, 1, 'default')
                """), {
                    "id": str(uuid.uuid4()),
                    "task_id": t_id,
                    "content": f"Báo cáo hoàn thành công việc: {t_name} ({week_str})"
                })
            print("Seeded TaskWorkLogs")

        # 3. Tasks
        res_tasks = conn.execute(text("SELECT count(*) FROM task WHERE project_id = :project_id"), {"project_id": project_id}).scalar()
        if res_tasks == 0:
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
                conn.execute(text("""
                    INSERT INTO task (
                        id, project_id, code, code_num, name, description,
                        status, priority, tags, assignee_name, creator_name,
                        report_to_name, tenant_id
                    ) VALUES (
                        :id, :project_id, :code, :code_num, :name, :description,
                        :status, :priority, :tags, :assignee_name, :creator_name,
                        :report_to_name, :tenant_id
                    )
                """), {
                    "id": str(uuid.uuid4()),
                    "project_id": project_id,
                    "code": item["code"],
                    "code_num": item["code_num"],
                    "name": item["name"],
                    "description": item["description"],
                    "status": item["status"],
                    "priority": item["priority"],
                    "tags": json.dumps(item["tags"]),
                    "assignee_name": item["assignee_name"],
                    "creator_name": "Trần Anh Quân",
                    "report_to_name": "TS. Nguyễn Hoàng Nam",
                    "tenant_id": tenant_id
                })
            print(f"Seeded {len(tasks_data)} tasks.")
        else:
            print(f"Tasks already exist: {res_tasks}")

if __name__ == "__main__":
    seed()
