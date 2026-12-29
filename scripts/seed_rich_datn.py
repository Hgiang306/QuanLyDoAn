import uuid
import json
import random
from sqlalchemy import create_engine, text

DATABASE_URI = "postgresql://YOUR_DB_USER:YOUR_DB_PASSWORD@localhost:5432/devworkspacedb"
engine = create_engine(DATABASE_URI)

def seed_rich():
    with engine.connect() as conn:
        tenant_id = "default"
        main_project_id = "b1000000-0000-0000-0000-000000000001"

        print("--- Seeding Projects ---")
        # 12 Projects
        projects_data = [
            ("b1000000-0000-0000-0000-000000000001", "ĐATN2025", "Ứng dụng quản lý tiến độ ĐATN", "Hệ thống quản lý và theo dõi tiến độ đồ án tốt nghiệp tích hợp bảng Kanban và nhật ký công việc theo tuần", 2),
            ("b1000000-0000-0000-0000-000000000002", "ĐATN2026-AI01", "Hệ thống nhận diện biển số xe tự động ứng dụng YOLOv8", "Đề tài ứng dụng Computer Vision trong bãi đỗ xe thông minh", 2),
            ("b1000000-0000-0000-0000-000000000003", "ĐATN2026-WEB02", "Sàn thương mại điện tử nông sản sạch kết nối Blockchain", "Truy xuất nguồn gốc sản phẩm nông nghiệp và hợp đồng thông minh", 2),
            ("b1000000-0000-0000-0000-000000000004", "ĐATN2026-IOT03", "Hệ sinh thái IoT giám sát cảnh báo cháy rừng sớm qua LoRaWAN", "Mạng cảm biến không dây truyền xa tiết kiệm năng lượng", 2),
            ("b1000000-0000-0000-0000-000000000005", "ĐATN2026-SEC04", "Phát hiện mã độc Ransomware dựa trên phân tích hành vi API", "Sử dụng Machine Learning để phát hiện mã độc tống tiền", 2),
            ("b1000000-0000-0000-0000-000000000006", "ĐATN2026-APP05", "Ứng dụng hỗ trợ học ngoại ngữ cá nhân hóa bằng mô hình LLM", "Chatbot luyện nói tiếng Anh tương tác thời gian thực", 2),
            ("b1000000-0000-0000-0000-000000000007", "ĐATN2026-CLOUD06", "Giải pháp Microservices CI/CD Pipeline trên Kubernetes", "Tối ưu hóa quy trình triển khai tự động hạ tầng đám mây", 2),
            ("b1000000-0000-0000-0000-000000000008", "ĐATN2026-MED07", "Hệ thống hỗ trợ chẩn đoán hình ảnh phổi qua X-ray với CNN", "Phát hiện tổn thương phổi và viêm phổi ứng dụng AI", 2),
            ("b1000000-0000-0000-0000-000000000009", "ĐATN2026-FIN08", "Phần mềm quản lý tài chính cá nhân tích hợp OCR quét hóa đơn", "Tự động phân loại chi tiêu từ ảnh chụp hóa đơn mua sắm", 4),
            ("b1000000-0000-0000-0000-000000000010", "ĐATN2026-EDU09", "Nền tảng thi trắc nghiệm trực tuyến chống gian lận đa kênh", "Giám sát webcam và phát hiện chuyển tab thông minh", 4),
            ("b1000000-0000-0000-0000-000000000011", "ĐATN2026-GIS10", "Hệ thống bản đồ số dẫn đường cứu nạn cứu hộ thời gian thực", "Định tuyến đường đi tối ưu khi xảy ra ngập lụt đô thị", 4),
            ("b1000000-0000-0000-0000-000000000012", "ĐATN2026-AUTO11", "Xe tự hành mô hình điều khiển tránh vật cản ứng dụng ROS2", "Thuật toán SLAM định vị và xây dựng bản đồ môi trường 2D", 4)
        ]

        for p in projects_data:
            conn.execute(text("""
                INSERT INTO project (id, code, name, description, status, tenant_id)
                VALUES (:id, :code, :name, :description, :status, :tenant_id)
                ON CONFLICT (id) DO UPDATE SET
                    code = EXCLUDED.code,
                    name = EXCLUDED.name,
                    description = EXCLUDED.description,
                    status = EXCLUDED.status
            """), {
                "id": p[0], "code": p[1], "name": p[2], "description": p[3], "status": p[4], "tenant_id": tenant_id
            })
        print(f"Seeded {len(projects_data)} projects")

        print("--- Seeding 30 Employees ---")
        first_names = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương"]
        middle_names = ["Văn", "Thị", "Hoàng", "Anh", "Đình", "Minh", "Quang", "Đức", "Hồng", "Mai", "Ngọc", "Tuấn"]
        last_names = ["Nam", "Quân", "Giang", "Hương", "Anh", "Linh", "Khoa", "Duy", "Huy", "Long", "Thảo", "Trang", "Hiếu", "Phúc", "Tú"]

        # Ensure Hương Giang and TS. Nguyễn Hoàng Nam exist
        conn.execute(text("""
            INSERT INTO employee (id, employee_no, name, email, mobile_phone_number, tenant_id)
            VALUES 
            ('a1000000-0000-0000-0000-000000000001', 'SV-2020601234', 'Hương Giang', 'hgiang@sv.devwork.edu.vn', '0987654321', 'default'),
            ('a2000000-0000-0000-0000-000000000002', 'GV-0889', 'TS. Nguyễn Hoàng Nam', 'nam.nh@devwork.edu.vn', '0912345678', 'default')
            ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email
        """))

        current_emps = conn.execute(text("SELECT count(*) FROM employee")).scalar()
        needed = 30 - current_emps
        if needed > 0:
            for i in range(needed):
                emp_id = str(uuid.uuid4())
                fn = random.choice(first_names)
                mn = random.choice(middle_names)
                ln = random.choice(last_names)
                full_name = f"{fn} {mn} {ln}"
                emp_no = f"SV-202060{random.randint(1000, 9999)}"
                email = f"{ln.lower()}.{fn.lower()}{random.randint(10,99)}@sv.devwork.edu.vn"
                phone = f"09{random.randint(10000000, 99999999)}"
                conn.execute(text("""
                    INSERT INTO employee (id, employee_no, name, email, mobile_phone_number, tenant_id)
                    VALUES (:id, :emp_no, :name, :email, :phone, :tenant_id)
                """), {"id": emp_id, "emp_no": emp_no, "name": full_name, "email": email, "phone": phone, "tenant_id": tenant_id})
        print(f"Total employees in DB: {conn.execute(text('SELECT count(*) FROM employee')).scalar()}")

        print("--- Seeding Posts (5 announcements) ---")
        conn.execute(text("DELETE FROM post"))
        posts_data = [
            ("Kế hoạch nộp quyển đồ án đợt 1 năm học 2025 - 2026", "Sinh viên các ngành Kỹ thuật Phần mềm, Hệ thống Thông tin lưu ý hạn cuối nộp bản mềm thuyết minh ĐATN (PDF) có chữ ký đồng ý của GVHD trước 17:00 ngày 15/11/2026. Sau thời hạn này hệ thống sẽ khóa nộp.", "Khoa Công nghệ Thông tin", "Kế hoạch chung", True, 7200),
            ("Lịch bảo vệ đồ án tốt nghiệp", "Hội đồng bảo vệ ĐATN đợt 1 dự kiến bắt đầu từ ngày 25/11/2026. Danh sách phòng bảo vệ và thứ tự báo cáo sẽ được niêm yết trên cổng thông tin vào ngày 20/11/2026.", "Văn phòng Khoa CNTT", "Lịch bảo vệ", False, 86400),
            ("Hướng dẫn sử dụng hệ thống ĐATN Tracker", "Tài liệu và video hướng dẫn sinh viên cách kéo thả Kanban, cập nhật nhật ký tuần và đính kèm link GitHub pull request chuẩn mẫu.", "TS. Nguyễn Hoàng Nam", "Hướng dẫn", False, 172800),
            ("Quy chuẩn format quyển thuyết minh IEEE & Slide bảo vệ", "Mẫu bìa chuẩn và định dạng trích dẫn tài liệu tham khảo theo tiêu chuẩn IEEE đã được cập nhật tại thư mục biểu mẫu đồ án.", "Hội đồng Khoa học", "Quy chuẩn", False, 259200),
            ("Nhắc nhở nộp báo cáo tiến độ tuần 12 & Xác nhận GVHD", "Tuần cuối cùng của học kỳ, sinh viên nhanh chóng hoàn thiện mọi công việc còn tồn đọng và xin chữ ký xác nhận của GVHD.", "TS. Nguyễn Hoàng Nam", "Thông báo GVHD", False, 345600)
        ]
        now_ts = 1792000000
        for p in posts_data:
            conn.execute(text("""
                INSERT INTO post (id, title, content, author_name, category_name, is_feature, publish_at, tenant_id)
                VALUES (:id, :title, :content, :author, :category, :is_feature, :publish_at, :tenant_id)
            """), {
                "id": str(uuid.uuid4()), "title": p[0], "content": p[1], "author": p[2], "category": p[3], "is_feature": p[4], "publish_at": now_ts - p[5], "tenant_id": tenant_id
            })
        print("Seeded 5 Posts")

        print("--- Seeding Tasks (80 Tasks: 52 In Progress, 24 Done, 4 Overdue) ---")
        conn.execute(text("DELETE FROM task_work_log"))
        conn.execute(text("DELETE FROM task"))

        # 3 Tickets
        tickets_info = [
            ("TK-001", "Không cập nhật được task", 2, "Em gặp lỗi không kéo thả được task trên bảng Kanban từ cột In Progress sang Done ạ.", "Hương Giang"),
            ("TK-002", "Hỏi về thời hạn nộp báo cáo", 4, "Cho em hỏi hạn chót nộp báo cáo tuần 12 là mấy giờ ngày 30/11 ạ?", "Hương Giang"),
            ("TK-003", "Lỗi đồng bộ dữ liệu", 1, "Dữ liệu commit GitHub chưa hiển thị tự động trên nhật ký tuần của em.", "Hương Giang")
        ]
        for t in tickets_info:
            conn.execute(text("""
                INSERT INTO task (
                    id, project_id, code, code_num, name, description,
                    status, priority, tags, assignee_name, creator_name,
                    report_to_name, tenant_id
                ) VALUES (
                    :id, :project_id, :code, :code_num, :name, :description,
                    :status, 2, '["Ticket", "Hỗ trợ"]', :assignee, 'Hương Giang',
                    'TS. Nguyễn Hoàng Nam', :tenant_id
                )
            """), {
                "id": str(uuid.uuid4()),
                "project_id": main_project_id,
                "code": t[0],
                "code_num": int(t[0].replace("TK-", "")),
                "name": t[1],
                "description": t[3],
                "status": t[2],
                "assignee": t[4],
                "tenant_id": tenant_id
            })

        # 24 Done Tasks (Weeks 1 to 6)
        done_task_titles = [
            ("TASK-01", "Khảo sát hiện trạng quy trình ĐATN tại Khoa CNTT", 1, "Tài liệu"),
            ("TASK-02", "Phỏng vấn 5 giảng viên hướng dẫn về nhu cầu giám sát", 1, "Tài liệu"),
            ("TASK-03", "Soạn thảo đề cương chi tiết đồ án tốt nghiệp 12 tuần", 1, "Báo cáo"),
            ("TASK-04", "Bảo vệ thông qua đề cương chi tiết trước hội đồng khoa", 1, "Báo cáo"),
            ("TASK-05", "Đặc tả yêu cầu phần mềm (SRS) và Use Case Diagram", 2, "Tài liệu"),
            ("TASK-06", "Vẽ Activity Diagrams cho 6 luồng nghiệp vụ cốt lõi", 2, "Tài liệu"),
            ("TASK-07", "Xây dựng Sequence Diagrams tương tác hệ thống", 2, "Tài liệu"),
            ("TASK-08", "Đặc tả các yêu cầu phi chức năng và bảo mật hệ thống", 2, "Tài liệu"),
            ("TASK-09", "Thiết kế kiến trúc hệ thống 3-tier Client - API - DB", 3, "Database"),
            ("TASK-10", "Thiết kế CSDL quan hệ PostgreSQL chuẩn hóa 3NF", 3, "Database"),
            ("TASK-11", "Tạo Database Migrations Alembic & Index tối ưu hóa", 3, "Database"),
            ("TASK-12", "Viết script seeding dữ liệu ban đầu cho hệ thống", 3, "Database"),
            ("TASK-13", "Thiết kế Wireframe UX cho Dashboard và Kanban", 4, "UI/UX"),
            ("TASK-14", "Thiết kế UI Prototype High-Fidelity trên Figma", 4, "UI/UX"),
            ("TASK-15", "Xây dựng Design System: Color Palette & Typography", 4, "UI/UX"),
            ("TASK-16", "Kiểm thử Usability Prototype với 10 sinh viên K15", 4, "UI/UX"),
            ("TASK-17", "Cấu hình môi trường phát triển Python Sanic / Gatco", 5, "Backend"),
            ("TASK-18", "Xây dựng Module xác thực JWT Authentication & Cookies", 5, "Backend"),
            ("TASK-19", "Xây dựng Middleware phân quyền Roles (Admin/GV/SV)", 5, "Backend"),
            ("TASK-20", "Xây dựng REST APIs quản lý thông tin Project & Member", 5, "Backend"),
            ("TASK-21", "Xây dựng REST APIs CRUD Task và Drag-and-drop Kanban", 6, "Backend"),
            ("TASK-22", "Xây dựng APIs nộp Nhật ký tuần và lưu trữ minh chứng", 6, "Backend"),
            ("TASK-23", "Xây dựng Module API Bảng tin thông báo & Ghim bài", 6, "Backend"),
            ("TASK-24", "Viết Unit Tests cho toàn bộ API Endpoints đạt 85% coverage", 6, "Backend")
        ]

        for item in done_task_titles:
            t_id = str(uuid.uuid4())
            conn.execute(text("""
                INSERT INTO task (
                    id, project_id, code, code_num, name, description,
                    status, priority, tags, assignee_name, creator_name,
                    report_to_name, tenant_id
                ) VALUES (
                    :id, :project_id, :code, :code_num, :name, :description,
                    4, 2, :tags, 'Hương Giang', 'Hương Giang', 'TS. Nguyễn Hoàng Nam', :tenant_id
                )
            """), {
                "id": t_id,
                "project_id": main_project_id,
                "code": item[0],
                "code_num": int(item[0].replace("TASK-", "")),
                "name": item[1],
                "description": f"Hoàn thành xuất sắc: {item[1]}.",
                "tags": json.dumps([item[3], f"Tuần {item[2]}"]),
                "tenant_id": tenant_id
            })

        # 52 In Progress Tasks (Weeks 7 to 12)
        in_prog_categories = ["Frontend", "Backend", "Báo cáo", "Kiểm thử", "Tài liệu", "DevOps"]
        for i in range(25, 77):
            t_code = f"TASK-{i:02d}"
            week_n = random.randint(7, 12)
            cat = random.choice(in_prog_categories)
            title = f"Triển khai module tính năng {cat} giai đoạn {i - 24}"
            if i == 25: title = "Xây dựng bảng Kanban tương tác kéo thả mượt mà với React"
            elif i == 26: title = "Thiết kế Dashboard hiển thị biểu đồ tiến độ và donut charts"
            elif i == 27: title = "Tích hợp API kết nối Sanic backend và PostgreSQL"
            elif i == 28: title = "Xây dựng Form nộp báo cáo tuần đính kèm file minh chứng"
            elif i == 29: title = "Xây dựng phân hệ Giảng viên phê duyệt báo cáo tuần"

            conn.execute(text("""
                INSERT INTO task (
                    id, project_id, code, code_num, name, description,
                    status, priority, tags, assignee_name, creator_name,
                    report_to_name, tenant_id
                ) VALUES (
                    :id, :project_id, :code, :code_num, :name, :description,
                    2, 3, :tags, 'Hương Giang', 'Hương Giang', 'TS. Nguyễn Hoàng Nam', :tenant_id
                )
            """), {
                "id": str(uuid.uuid4()),
                "project_id": main_project_id,
                "code": t_code,
                "code_num": i,
                "name": title,
                "description": f"Đang trong tiến trình thực hiện: {title}.",
                "tags": json.dumps([cat, f"Tuần {week_n}"]),
                "tenant_id": tenant_id
            })

        # 4 Overdue Tasks (Quá hạn)
        overdue_titles = [
            ("TASK-77", "Tích hợp gửi email thông báo tự động khi GV duyệt bài", 9, "Backend"),
            ("TASK-78", "Kiểm thử bảo mật SQL Injection & XSS cho toàn bộ API", 10, "Bảo mật"),
            ("TASK-79", "Xuất file PDF báo cáo tiến độ 12 tuần có chữ ký điện tử", 10, "Báo cáo"),
            ("TASK-80", "Tối ưu hóa hiệu năng truy vấn Dashboard với Redis Cache", 11, "Backend")
        ]
        for item in overdue_titles:
            conn.execute(text("""
                INSERT INTO task (
                    id, project_id, code, code_num, name, description,
                    status, priority, tags, assignee_name, creator_name,
                    report_to_name, tenant_id
                ) VALUES (
                    :id, :project_id, :code, :code_num, :name, :description,
                    1, 1, :tags, 'Hương Giang', 'Hương Giang', 'TS. Nguyễn Hoàng Nam', :tenant_id
                )
            """), {
                "id": str(uuid.uuid4()),
                "project_id": main_project_id,
                "code": item[0],
                "code_num": int(item[0].replace("TASK-", "")),
                "name": item[1],
                "description": f"Công việc quan trọng cần ưu tiên: {item[1]}.",
                "tags": json.dumps([item[3], f"Tuần {item[2]}"]),
                "tenant_id": tenant_id
            })

        # Seed TaskWorkLogs for Weeks 1 to 8
        all_tasks = conn.execute(text("SELECT id, name, tags FROM task WHERE status = 4")).fetchall()
        for t in all_tasks:
            conn.execute(text("""
                INSERT INTO task_work_log (id, project_id, task_id, content, time_spent, time_spent_in_seconds, status, tenant_id)
                VALUES (:id, :project_id, :task_id, :content, 20, 72000, 1, 'default')
            """), {
                "id": str(uuid.uuid4()),
                "project_id": main_project_id,
                "task_id": t[0],
                "content": f"Báo cáo hoàn thành công việc: {t[1]}"
            })

        total_tasks = conn.execute(text("SELECT count(*) FROM task WHERE code LIKE 'TASK%'")).scalar()
        done_cnt = conn.execute(text("SELECT count(*) FROM task WHERE status = 4 AND code LIKE 'TASK%'")).scalar()
        inprog_cnt = conn.execute(text("SELECT count(*) FROM task WHERE status = 2 AND code LIKE 'TASK%'")).scalar()
        overdue_cnt = conn.execute(text("SELECT count(*) FROM task WHERE status = 1 AND code LIKE 'TASK%'")).scalar()
        print(f"Task count summary in DB: Total={total_tasks}, Done={done_cnt}, InProgress={inprog_cnt}, Overdue={overdue_cnt}")

if __name__ == "__main__":
    seed_rich()

