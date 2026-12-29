# Đặc Tả Toàn Bộ Luồng Nghiệp Vụ & Phân Quyền Hệ Thống ĐATN (Mã #356)

> Cập nhật hiệu năng 25/12: API tổng quan gom quan hệ từ ba truy vấn thay vì
> truy vấn từng giảng viên/đề tài. Chat tách chuẩn bị ngữ cảnh → thả giao dịch
> DB → HTTP Groq async → kiểm tra lại quyền → lưu cặp tin; lượt AI cùng hội
> thoại dùng lease Redis, không giữ khóa/giao dịch PostgreSQL khi chờ mạng.
> Không chuyển ORM session sang thread; không bỏ qua kiểm tra lại quyền sau await.

> Mốc/UI hiện tại: Admin lưu lịch tại Cài đặt → Lịch mốc G1–G3 theo đợt;
> sinh viên nộp file ≤25 MB hoặc link, không nhập nội dung/kết quả. Còn hạn và
> trạng thái cho phép thì nộp lại, giữ bản cũ; mốc đã đạt cần GVHD yêu cầu bổ sung.
> Không còn panel lịch sử hồ sơ cuối kỳ tại Mốc đồ án. MFA tự bật ở menu tài
> khoản, đăng nhập OTP trang riêng và mã dự phòng; không bắt buộc mọi tài khoản.
> Cảnh báo tuần dùng hạn gia hạn; Hội đồng từ chối ca kết thúc sang ngày sau.

> Duyệt báo cáo đã gộp mốc G1–G3: chưa nộp/cần bổ sung quá hạn hiệu lực →
> Đỏ “Trễ mốc Gx”; pending chờ GVHD → Vàng; approved không bị tính trễ.
> Hạn dùng cả gia hạn. Bộ lọc màu và quá hạn dùng cùng dữ liệu đã giới hạn quyền;
> cảnh báo tuần vẫn ưu tiên Đỏ nếu có. Không có cấu hình không tự tạo hạn mốc.

> Cập nhật 25/12 — Groq/SMTP: trước khi gửi AI, backend che định danh đã biết,
> các mẫu điện thoại/mã số/email/tên/địa chỉ và bí mật trong câu hỏi, lịch sử AI,
> ngữ cảnh hướng dẫn; `/ai` chung không tự gửi lịch sử người thật. Giới hạn bộ
> lọc theo mẫu ở [Groq](../docs/groq.md). Worker email cũ dùng chung `mail_helper`
> và biến `EMAIL_*`, không còn credential SMTP hoặc CC gắn cứng trong source.

> Tài liệu đặc tả chi tiết **toàn bộ kiến trúc phân quyền (RBAC)** và **10 luồng nghiệp vụ khép kín** của Hệ thống Hỗ trợ Quản lý, Hướng dẫn và Theo dõi Tiến độ Đồ án Tốt nghiệp (Khoa CNTT — Trường Đại học Đại Nam, lộ trình K17), được đối chiếu trực tiếp từ mã nguồn thực tế (`application/controllers/`, `staticv3/app/`) và bộ Cẩm nang triển khai Đề tài #356.

---

## 1. Tổng Quan Dự Án, Ngăn Xếp Công Nghệ & Dữ Liệu

### 1.1. Ngăn xếp công nghệ thực tế trong mã nguồn
| Thành phần | Công nghệ đang chạy trong repo | Vai trò chính |
| :--- | :--- | :--- |
| **Backend API** | `Python 3.8`, `Sanic` / `Gatco`, `SQLAlchemy` | Xử lý REST API nghiệp vụ, phân quyền RBAC, sinh Excel/PDF, gửi mail |
| **CSDL & Phiên** | `PostgreSQL` (bảng chuẩn + JSONB `tags`) & `Redis` (`RedisSessionInterface`) | Lưu dữ liệu giao dịch bền vững & quản lý session cookie đăng nhập |
| **Frontend SPA** | `GonrinJS` (`Backbone`, `Underscore`, `jQuery`, `RequireJS`), HTML5/CSS3 (`staticv3`) | Giao diện SPA đa vai trò, biểu đồ Chart.js, FullCalendar, cache-busting `urlArgs` |
| **Kiểm tra trùng đề tài** | `TF-IDF (1–2 gram) + Cosine Similarity` ([`api_similarity.py`](../application/controllers/api_similarity.py)) | Chuẩn hóa tiếng Việt + từ đồng nghĩa, cảnh báo sớm trùng lặp tên & mô tả đề tài |
| **Xuất tài liệu & Email** | `XlsxWriter`, `fpdf2` (font Unicode tiếng Việt), `smtplib` ([`mail_helper.py`](../application/controllers/mail_helper.py)) | Xuất tiến độ Excel/PDF, Bảng điểm Excel, Biên bản Bảo vệ PDF & email thông báo |

### 1.2. 04 Trụ cột Lõi (MVP) & 04 Cổng Gác Lộ trình K17 (01/12/2026 – 08/03/2027)
Hệ thống khép kín vòng đời ĐATN xoay quanh **4 trụ cột**:
1. **Quản lý Đợt & Chống trùng đề tài**: Danh mục Khoa–Ngành, Đợt ĐATN, cảnh báo trùng lặp sớm bằng `TF-IDF + Cosine Similarity`.
2. **Kiểm soát Tiến độ 12 Tuần & Ngoại lệ Đỏ–Vàng–Xanh**: Nộp báo cáo tuần bắt buộc minh chứng (Git, Docs, Video 60–90s), lưu vết phiên bản `revisions[]`, khóa cổng cứng theo giờ máy chủ GMT+7 và gia hạn có lưu vết.
3. **Không gian Điều phối & Giao tiếp 2 Chiều**: Lịch họp định kỳ chuẩn 24h, RSVP, Biên bản họp, Phiếu thắc mắc (`#tickets`), Bảng tin (`#pinboard`), Chuông thông báo hợp nhất theo Đợt.
4. **Hội đồng Bảo vệ & Chấm điểm Rubric OBE**: Nộp hồ sơ chốt cuối kỳ, Xét điều kiện bảo vệ, Phân công Phản biện (chặn trùng GVHD), Lập Hội đồng, Chấm Rubric `CLO1..CLOn`, Chế độ chấm kín (**Blind Grading**), Cảnh báo lệch điểm QA, Xuất Excel & Biên bản PDF.

Gắn với **04 Cổng gác K17** trong Cẩm nang:
- **G1 (`15/12/2026`)**: Nộp đề cương & xét duyệt đề tài (Tuần 1–2).
- **G2 (`11–15/01/2027`)**: Kiểm tra tiến độ 50–60% giữa kỳ (Tuần 5–6).
- **Chốt MVP trước Tết (`31/01/2027`)** & **G3 (`22/02/2027`)**: Nộp kiểm soát chất lượng cấp Khoa & Hồ sơ bảo vệ cuối kỳ.
- **G4 (`03–08/03/2027`)**: Bảo vệ trước Hội đồng & 07 ngày hoàn thiện sau bảo vệ.

### 1.3. Cơ chế lưu dữ liệu mở rộng trên bảng `Post` (JSONB `tags` + `category_name`)
Các nghiệp vụ mở rộng được lưu an toàn trên bảng `post` với `category_name` riêng để không phá vỡ schema gốc, và được lọc loại trừ khỏi Bảng tin chung tại [`api_pinboard.py`](../application/controllers/api_pinboard.py) & [`api_registration.py`](../application/controllers/api_registration.py):

| `category_name` | `tags.kind` | Dữ liệu lưu trữ | Controller |
| :--- | :--- | :--- | :--- |
| *(trống / Pinboard)* | *(tin bảng tin)* | Thông báo chính thức của Khoa / GVHD | `api_pinboard.py` |
| `DATN_WEEKLY_REPORT` | `datn_weekly_report` | Báo cáo 12 tuần, `revisions[]`, đánh giá, `extended_until`, `extension_history[]` | `api_weekly_report.py` |
| `DATN_MILESTONE` | `datn_milestone` / `datn_milestone_config` | Lịch G1–G3 theo `term_id`; nộp/duyệt/gia hạn theo đề tài, toàn bộ revision/review/events | `api_milestone.py` |
| `DATN_REMINDER` | `datn_reminder` | Lịch sử gửi nhắc nhở SV trễ hạn | `api_weekly_report.py` |
| `DATN_MEETING` | `datn_meeting` | Lịch họp định kỳ, RSVP của SV, biên bản & việc buổi sau | `api_meeting.py` |
| `DATN_TICKET` | `datn_ticket` | Phiếu thắc mắc, mức độ ưu tiên, chuỗi phản hồi `replies[]` | `api_ticket.py` |
| `DATN_DEFENSE_RECORD` | `datn_defense_record` | Hồ sơ cuối kỳ, điều kiện bảo vệ, `reviewer_id`, `council_id`, `rubric_*`, `score_*`, `scores_published/locked` | `api_defense.py` |
| `DATN_COUNCIL` | `datn_council` | Hội đồng bảo vệ (Chủ tịch, Thư ký, Ủy viên, phòng/ngày/ca từng ĐT) | `api_defense.py` |
| `DATN_DEFENSE_GRADE` | `datn_defense_grade` | Một phiếu riêng cho mỗi đề tài–Hội đồng–người chấm; điểm CLO, nhận xét, phiên bản Rubric và lịch sử sửa | `api_defense.py` |

---

## 2. Kiến Trúc Phân Quyền Chi Tiết (RBAC & Data Scoping)

### 2.1. 03 Role Hệ thống & 04 Vai trò Nghiệp vụ
Ở tầng tài khoản đăng nhập (`Employee` / `DEFAULT_ACCOUNTS`), hệ thống lưu `role` gồm **3 giá trị**: `admin`, `lecturer`, `student`. Ở phân hệ Bảo vệ ĐATN ([`api_defense.py`](../application/controllers/api_defense.py)), tài khoản `lecturer` được gán động thành **nhóm vai trò thứ 4** (Giảng viên Phản biện / Thành viên Hội đồng) dựa trên liên kết với từng đề tài (`my_defense_roles`):

| Vai trò | Định danh kỹ thuật | Màn hình mặc định | Phạm vi truy cập dữ liệu |
| :--- | :--- | :--- | :--- |
| **1. Quản trị / Giáo vụ Khoa** | `role == 'admin'` | `#dashboard` | Toàn quyền trên mọi Đợt ĐATN, Khoa–Ngành, Đề tài, Giảng viên, Sinh viên, Hội đồng, Bảng điểm & Nhật ký |
| **2. Giảng viên Hướng dẫn (GVHD)** | `role == 'lecturer'` (`lecturer_ids` hoặc `Project.author_id` / `Project.manager`) | `#dashboard` | Đề tài do mình tạo/hướng dẫn (`accessible_project_ids`), SV được duyệt theo mình, thông báo thuộc phạm vi của mình |
| **3. GV Phản biện / Thành viên HĐ** | `role == 'lecturer'` có `pb` (`reviewer_id == uid`) hoặc `hd` (`uid in _council_member_id_set`) | `#dashboard` / `#defense` | Đọc hồ sơ bảo vệ của đề tài được phân công phản biện hoặc nằm trong Hội đồng chấm; **chỉ xem & chấm đúng slot `pb`/`hd` của mình** khi chưa công bố điểm |
| **4. Sinh viên thực hiện** | `role == 'student'` | `#projects` | Chỉ thấy đề tài mở (`status = 1`) để đăng ký, đề tài của bản thân (`approved`), GVHD đang hoạt động, bài đăng/thông báo thuộc khóa/đợt của mình |

### 2.2. Bảo vệ 3 tầng (Defense-in-Depth)

#### Tầng A — Guard Route & UI trên Frontend ([`router.js`](../staticv3/app/router.js), [`nav.js`](../staticv3/app/base/nav/nav.js))
1. **Ép đổi mật khẩu lần đầu**: Nếu `backendUser.require_change_passwd === true`, mọi điều hướng (trừ `change_password`) bị chặn và chuyển thẳng về `#change_password?require_change_passwd=true`.
2. **Whitelist route của `student`**: Chỉ được mở `['weekly', 'milestones', 'calendar', 'defense', 'projects', 'lecturers', 'members', 'pinboard', 'tickets', 'chat', 'change_password']`. Mọi route khác (`dashboard`, `report`, `review`, `students`, `settings`, `project-approval`, `catalog`, `activity-log`, `tasks`) tự điều hướng về `#projects` kèm toast cảnh báo.
3. **Chặn route của `lecturer`**:
   - Chặn `#lecturers` (chuyển hướng sang `#students`).
   - Chặn `#settings`, `#project-approval`, `#catalog` và `#activity-log` (chỉ Admin).
   - Trong sidebar ẩn các mục chỉ Admin thấy (`#project-approval`, `#catalog`, `#lecturers`, `#settings`, `#activity-log`).
4. **Gating theo trạng thái đăng ký của SV**: Menu `#weekly` và `#defense` kiểm tra `tags.registration.status === 'approved'`; nếu SV chưa được duyệt đề tài/GVHD sẽ hiển thị màn hình khóa hướng dẫn SV đi chọn đề tài/GVHD trước.

#### Tầng B — Guard Xác thực, Scoping & Chống Leo thang Quyền Backend ([`access_control.py`](../application/controllers/helpers/access_control.py))
- `session_user(request)`: Đọc người dùng từ `auth.current_user(request)` hoặc fallback `request['session']['current_user']` / `'_auth'` trong Redis.
- `require_login(request)`: Chưa đăng nhập trả `401 UNAUTHORIZED`; role ngoài `('admin', 'lecturer', 'student')` trả `403 FORBIDDEN`.
- `require_admin(request)`: Chặn non-admin trả `403 FORBIDDEN`.
- `accessible_project_ids(user)`:
  - `admin` → trả `None` (không giới hạn).
  - `lecturer` → tập hợp `ProjectEmployee.project_id` + `Project.id` có `author_id == uid`.
  - `student` → tập hợp `ProjectEmployee.project_id` + `Employee.tags.registration.project_id` (khi `status == 'approved'`).
- `require_project_access(request, project_id)` & `require_model_project_access(...)`: Chặn đọc/ghi chéo đề tài/task/comment của người khác (`403 FORBIDDEN`), ngoại trừ `GET` đề tài đang mở `status == 1` cho `student` duyệt danh sách đăng ký.
- **API cũ — cập nhật 25/12/2026:** Post CRUD/list và các đường Bảng tin không được đọc/ghi báo cáo tuần, mốc/bảo vệ hoặc chat nội bộ; nhận diện cả category và kind cũ. Điều kiện quyền phải bọc ngoài bộ lọc người gọi, không nối cạnh `$or`. Báo cáo tuần đọc qua API chuyên trách. Upload Task/TaskComment/ExpenseClaim phải qua `require_project_access`, đối chiếu đối tượng thuộc đúng đề tài trên URL và chưa bị xóa trước khi ghi tệp; TaskComment kiểm tra thêm Task cha. Xem `docs/audit-fixes.md` và minh chứng 93 lượt HTTP.
- **Chống sửa dữ liệu nhạy cảm / tự nâng quyền**:
  - `preprocess_create_employee` / `require_admin_employee_op` (`api_employee.py`): Chỉ `admin` mới được **thêm mới** (`POST`), **xóa** (`DELETE`), **bulk_delete** hoặc **import Excel** tài khoản.
  - `preprocess_update_employee`: Khi non-admin tự sửa hồ sơ chính mình, backend xóa bỏ `nick_name`, `email`, `deleted`, `tenant_id`, giữ nguyên `tags.auth`, `tags.registration`, `tags.datn_term_id`, `tags.employment_status`, và các trường học vụ Admin quản lý (`current_gpa`, `accumulated_credit`, `academic_status`, `faculty_id`, `department_id`, `major_id`).
  - `require_model_project_access` (đối với `Project`): SV bị chặn hoàn toàn `POST/PUT/DELETE` đề tài; GVHD tạo đề tài mới bị ép `author_id = uid` và `status = 0` (chờ duyệt); GVHD sửa đề tài bị tước `author_id`, `members` và bị chặn chuyển `status` từ `0/4` sang duyệt/từ chối (`403 Chỉ Quản trị viên được duyệt hoặc từ chối đề tài`).
  - `api_weekly_report.py`: Chỉ dựa vào `now_ts = floor(time.time())` của máy chủ GMT+7; SV gửi quá hạn khi bật khóa cổng bị chặn `403 DEADLINE_LOCKED` và không bao giờ nhận timestamp client; chỉ `lecturer` phụ trách đề tài hoặc `admin` mới gọi được `/extend`.
  - `api_defense.py`: Phân công GVPB tự chặn trùng với GVHD của đề tài (`400 REVIEWER_CONFLICT`); chế độ **Blind Grading** lọc sạch `score_*`, `rubric_*`, `comment_*`, `final_score`, `grade_letter` trong JSON trả về nếu người gọi không có quyền xem slot đó.

### 2.3. Ma trận Phân quyền Tổng hợp theo Từng Nghiệp vụ

*(Ký hiệu: `✔ Toàn quyền`, `◐ Phạm vi của mình / được phân công`, `👁 Chỉ xem`, `✖ Bị chặn`)*

| Phân hệ / Chức năng cụ thể | Admin (Giáo vụ) | GVHD | GVPB / Hội đồng | Sinh viên | Guard chính tại Backend |
| :--- | :---: | :---: | :---: | :---: | :--- |
| Đăng nhập, đổi mật khẩu cá nhân, xem `/auth/me` | ✔ | ✔ | ✔ | ✔ | `api_auth.py` |
| Reset mật khẩu thành viên gửi mail | ✔ | ✖ | ✖ | ✖ | `api_auth.py` (`/admin_reset_password`) |
| Quản lý Đợt ĐATN, Khoa–Ngành, Quy định, Hạn mức, Khóa cổng tuần, Rubric OBE | ✔ | 👁 Đọc settings/terms | 👁 Đọc settings/terms | 👁 Đọc lịch tuần | `api_auth.py`, `api_academic_catalog.py`, `api_defense.py` |
| Tạo / Sửa / Xóa / Import Excel tài khoản SV & GV | ✔ | ✖ | ✖ | ✖ | `api_employee.py` (`require_admin_employee_op`) |
| Sửa thông tin liên hệ hồ sơ cá nhân (trừ `email`, `role`, GPA) | ✔ | ◐ Tự sửa | ◐ Tự sửa | ◐ Tự sửa | `api_employee.py` (`preprocess_update_employee`) |
| Khóa/mở trạng thái nhận SV & set quota GVHD | ✔ | ✖ | ✖ | ✖ | `api_registration.py` |
| Kiểm tra trùng đề tài (`check-similarity` / `batch-similarity`) | ✔ | ✔ | ✔ (chỉ `check`) | ◐ Chỉ `check` (`batch` 403) | `api_similarity.py` |
| Tạo / Import đề tài ĐATN | ✔ (mở ngay `1`) | ✔ (`status = 0` chờ duyệt) | ✖ | ✖ (chỉ đăng ký) | `access_control.py` (`require_model_project_access`) |
| Duyệt / Từ chối đề tài (`status 0 ↔ 1 / 4`) | ✔ | ✖ | ✖ | ✖ | `access_control.py` |
| Đăng ký / Hủy đăng ký đề tài hoặc GVHD | ✖ | ✖ | ✖ | ◐ Đề tài mở | `api_registration.py` |
| Duyệt / Từ chối / Gỡ SV khỏi đề tài | ✔ | ◐ SV đăng ký mình | ✖ | ✖ | `api_registration.py` |
| Tạo / Cập nhật Task, Gantt, Kanban | ✔ | ◐ ĐT hướng dẫn | ✖ | ◐ ĐT được duyệt | `api_task.py` (`require_model_project_access`) |
| Nộp / Sửa Báo cáo 12 Tuần (trong hạn hoặc còn gia hạn) | ✔ | ◐ ĐT hướng dẫn | ✖ | ◐ ĐT được duyệt | `api_weekly_report.py` (`POST /weekly-reports`) |
| Duyệt Báo cáo tuần (`passed` / `excellent` / `needs_work`) | ✔ | ◐ ĐT hướng dẫn | ✖ | ✖ | `api_weekly_report.py` (`POST /evaluate`) |
| Gia hạn / Thu hồi gia hạn nộp báo cáo tuần | ✔ | ◐ ĐT hướng dẫn | ✖ | ✖ | `api_weekly_report.py` (`POST /extend`) |
| Xem Dashboard, Báo cáo Đề tài, Gửi nhắc trễ hạn, Xuất Excel/PDF tiến độ | ✔ | ◐ ĐT hướng dẫn | ✖ | ✖ | `api_weekly_report.py`, `router.js` |
| Tạo / Sửa / Xóa Lịch họp & Ghi Biên bản họp | ✔ | ◐ ĐT hướng dẫn | ✖ | ✖ | `api_meeting.py` |
| Xác nhận tham gia / Báo bận họp (`RSVP`) | ✖ | ✖ | ✖ | ◐ Buổi họp của mình | `api_meeting.py` (`/rsvp`) |
| Nộp hồ sơ cuối kỳ (PDF/Slide/Git/Demo) & Tải file lên | ✔ | ◐ | ✖ | ◐ ĐT được duyệt | `api_defense.py` (`/upload`, `/submission`) |
| Xét **`Đủ điều kiện bảo vệ`** / Yêu cầu bổ sung | ✔ | ◐ ĐT hướng dẫn | ✖ | ✖ | `api_defense.py` (`/eligibility`) |
| Phân công GVPB, Lập / Sửa / Xóa Hội đồng & Ca bảo vệ | ✔ | ✖ | ✖ | ✖ | `api_defense.py` (`/assign-reviewer`, `/councils`) |
| Chấm Rubric OBE (`gvhd` / `pb` / `hd`) & xem điểm khi chưa công bố | ✔ (mọi slot) | ◐ Slot `gvhd` | ◐ Đúng slot `pb`/`hd` | ✖ (ẩn điểm kín) | `api_defense.py` (`/grade`, `_can_view_slot`) |
| Công bố & Khóa / Mở khóa bảng điểm | ✔ | ✖ | ✖ | ✖ | `api_defense.py` (`/publish`) |
| Xuất Bảng điểm Excel & Biên bản Bảo vệ PDF | ✔ | ◐ ĐT liên quan | ◐ ĐT liên quan | ✖ | `api_defense.py` (`/export-scores`, `/export-pdf`) |
| Đăng / Xóa thông báo Bảng tin (`#pinboard`) | ✔ | ✔ | 👁 Xem | 👁 Xem theo đối tượng | `api_pinboard.py` |
| Tạo Phiếu thắc mắc (`#tickets`), Trả lời & Đóng phiếu | ✔ | ✔ | ◐ | ◐ Chỉ phiếu của mình | `api_ticket.py` |
| Xem / Xuất / Xóa Nhật ký Hoạt động (`#activity-log`) | ✔ | ✖ | ✖ | ✖ | `api_activity_log.py` |

---

## 3. Chi Tiết 10 Luồng Nghiệp Vụ Đầu–Cuối

### Luồng 1 — Xác thực, Đổi Mật Khẩu & Quản Lý Phiên (`#login`, `#change_password`)
- **Backend**: [`api_auth.py`](../application/controllers/api_auth.py) (`/api/v1/auth/login`, `/logout`, `/me`, `/change_password`, `/admin_reset_password`).
- **Quy trình**:
  1. Người dùng nhập **Email / MSSV / Mã GV** + mật khẩu (PBKDF2-HMAC-SHA256 kèm `salt`, riêng 2 tài khoản Admin hệ thống đối chiếu `DEFAULT_ACCOUNTS` + DB `Employee`).
  2. Server kiểm tra `verify_password`, lưu phiên vào `RedisSessionInterface` (`current_user`, `_auth`) và ghi `ActivityLog` (`LOGIN`).
  3. **Bắt buộc đổi mật khẩu**: Tài khoản mới cấp/reset hoặc mật khẩu hết hạn bị guard backend chặn nghiệp vụ bằng 403 `PASSWORD_CHANGE_REQUIRED`, dựa vào DB ở từng request, kể cả phiên đã mở. Chỉ cho POST `/auth/change_password`, đăng xuất và GET danh tính/trạng thái phiên để dựng trang đổi mật khẩu; giao diện ép mở `#change_password?require_change_passwd=true`. Nếu đã bật MFA, vẫn phải qua OTP trước khi vào bước đổi mật khẩu. Đổi thành công mới mở lại nghiệp vụ, xóa `must_change_password`, cập nhật `passwd_expired_date` (+180 ngày), gửi email xác nhận và ghi `ActivityLog`. Đổi sai không mở khóa.
  4. **Reset mật khẩu qua Email**: Admin bấm **Reset mật khẩu** → `POST /api/v1/auth/admin_reset_password` tạo mật khẩu ngẫu nhiên 8 ký tự (`generate_random_password(8)`), hash 1 chiều lưu `tags.auth`, đặt `must_change_password = True` và gửi mail trực tiếp qua SMTP.
  5. **Đồng bộ phiên & Cookie**: Toàn hệ thống cấu hình giữ đồng nhất phiên (kèm fallback khi `/current_user` trả `401`); lưu ý truy cập thống nhất 1 host (`localhost:9035` hoặc `127.0.0.1:9035`) để không bị khác cookie phiên trên Redis.

---

### Luồng 2 — Thiết lập Đợt ĐATN, Cơ cấu Khoa–Ngành, Quy định & Rubric OBE (`#settings`, `#catalog`)
- **Backend**: [`api_auth.py`](../application/controllers/api_auth.py) (`/api/v1/system_settings`, `/api/v1/datn/terms`, `/<term_id>`), [`api_academic_catalog.py`](../application/controllers/api_academic_catalog.py) (`/api/v1/catalog/*`), [`api_defense.py`](../application/controllers/api_defense.py) (`/api/v1/datn/defense/config`), [`api_registration.py`](../application/controllers/api_registration.py) (`/lecturer-quotas`, `/lecturer/status`).
- **Frontend**: [`SettingsView.js`](../staticv3/app/settings/SettingsView.js), [`CatalogView.js`](../staticv3/app/catalog/CatalogView.js).
- **Quy trình**:
  1. **Cơ cấu Khoa–Ngành (`#catalog`)**: Admin quản lý Khoa (`faculties`), Bộ môn (`departments`), Ngành (`majors`) và điều kiện học vụ được làm ĐATN (`eligibility`: GPA tối thiểu, số tín chỉ tích lũy, trạng thái `STUDYING`).
  2. **Quản lý Đợt ĐATN (`#settings` — Card 1)**: Admin tạo Đợt (`academic_year`, `cohort`, `batch`, `start_date`, `end_date`). Backend tự sinh **12 tuần** (`compute_term_weeks`: `week`, `start_date`, `end_date`, `label`, `short_label`). Chuyển Đợt ở thanh bên (`datn_selected_term_id`) sẽ lọc đồng bộ toàn bộ 9 màn hình còn lại.
  3. **Hạn mức & Khóa cổng tự động (`#settings` — Card 2)**: Cấu hình theo từng Đợt hoặc chung gồm `max_topics_per_gvhd`, `max_students_per_topic`, `max_students_per_gvhd` và tùy chọn **`lock_weekly_after_deadline`** (*Tự động khóa cổng nộp báo cáo tuần sau hạn 23:59 ngày cuối tuần*).
  4. **Chỉ tiêu riêng từng GVHD (`#settings` — Card 3)**: Thiết lập quota đề tài/SV riêng cho từng giảng viên trong Đợt đang chọn (`quotas`) hoặc khóa/mở trạng thái nhận SV (`ACTIVE` / `INACTIVE`).
  5. **Trọng số & Rubric Chuẩn đầu ra OBE (`#settings` — Card 4)**: Thiết lập tỷ lệ thành phần (`GVHD 30% • GVPB 30% • Hội đồng 40%`), ngưỡng cảnh báo lệch điểm (`discrepancy_threshold`, mặc định `2.0`), và danh sách tiêu chí chuẩn đầu ra `CLO1..CLOn` (mặc định `CLO1` 25%, `CLO2` 35%, `CLO3` 20%, `CLO4` 20%).

---

### Luồng 3 — Quản lý Hồ sơ Thành viên, Import Excel & Cấp Tài khoản (`#students`, `#lecturers`)
- **Backend**: [`api_employee.py`](../application/controllers/api_employee.py) (`/api/v1/employee`, `/import_template`, `/import`, `/bulk_delete`).
- **Frontend**: [`MembersView.js`](../staticv3/app/members/MembersView.js).
- **Quy trình**:
  1. **Tạo tài khoản đơn lẻ**: Admin tạo SV/GV mới. Nếu có email và không nhập mật khẩu riêng, hệ thống tự sinh **mật khẩu ngẫu nhiên 8 ký tự** (`must_change_password = True`) và gửi email kích hoạt qua `postprocess_send_activation_email`. Nếu tạo không có email (chỉ MSSV/Mã GV) thì đặt mật khẩu mặc định `123456` (`must_change_password = True`).
  2. **Import Excel hàng loạt**: Admin tải file mẫu theo vai trò (`import_template?role=student|lecturer`), điền danh sách (MSSV/Mã GV, họ tên, lớp/đơn vị, Khoa–Ngành, GPA, tín chỉ, email...) → `/import` kiểm tra trùng lặp Email/MSSV/CCCD, tạo hàng loạt, gắn Đợt hiện tại (`datn_term_id`) và tùy chọn gửi email kích hoạt hàng loạt.
  3. **Sửa hồ sơ & Đổi email**: Chỉ Admin sửa được `email` tài khoản; đổi `email` giữ nguyên mật khẩu hiện tại (`tags.auth`) — nếu tài khoản chưa từng kích hoạt ở email mới, Admin bấm **Reset mật khẩu** để cấp lại và gửi về email mới.
  4. **Ngữ cảnh riêng GVHD trên `#students`**: Chỉ thấy danh sách SV đang hướng dẫn (`Sinh viên tôi đang hướng dẫn`); khối *Yêu cầu Sinh viên đăng ký chờ bạn duyệt* tự ẩn khi bằng `0` và chỉ hiện khi có SV đang chờ duyệt.

---

### Luồng 4 — Đề xuất Đề tài, Kiểm tra Trùng lặp Tiếng Việt (TF-IDF + Cosine) & Duyệt Đề tài (`#projects`, `#project-approval`)
- **Backend**: [`api_project.py`](../application/controllers/api_project.py), [`api_similarity.py`](../application/controllers/api_similarity.py).
- **Frontend**: [`ProjectsView.js`](../staticv3/app/project/ProjectsView.js).
- **Vòng đời `Project.status`**: `0` (*Chờ Admin duyệt*) → `1` (*Đang mở / Thực hiện*) → `2`/`3` (*Hoàn thành / Bảo vệ đạt*) hoặc `4` (*Từ chối*).
- **Quy trình Kiểm tra Trùng lặp Đề tài Tiếng Việt (`api_similarity.py`)**:
  1. **Tiền xử lý (`preprocess_vi_tokens`)**: Chuẩn hóa Unicode NFC, chữ thường, quy đổi **từ đồng nghĩa chuyên ngành** (ví dụ: `trí tuệ nhân tạo tại biên` ↔ `edge_ai`, `trí tuệ nhân tạo` / `ai` ↔ `tri_tue_nhan_tao`, `học máy` / `machine learning` ↔ `hoc_may`, `học sâu` / `deep learning` ↔ `hoc_sau`, `thị giác máy tính` / `computer vision` ↔ `thi_giac_may_tinh`, `xử lý ngôn ngữ tự nhiên` / `nlp` ↔ `xu_ly_ngon_ngu`, `internet vạn vật` / `iot` ↔ `internet_van_vat`, `cơ sở dữ liệu` / `csdl` ↔ `co_so_du_lieu`...), loại bỏ cụm học thuật rỗng (*"xây dựng hệ thống"*, *"nghiên cứu và phát triển"*...) và danh sách `_STOPWORDS`.
  2. **Trích xuất đặc trưng**: Kết hợp **1-gram + 2-gram**; tiêu đề nhân trọng số **`×2`**, mô tả **`×1`**.
  3. **TF-IDF & Cosine Similarity**: Tính sublinear TF `(1 + log(tf)) × idf` với `idf = log((1 + N)/(1 + df)) + 1`, chuẩn hóa L2 và đo `Cosine Similarity` với toàn bộ đề tài khác `status != 4` trong DB (`Project.deleted == False`).
  4. **Ngưỡng phân loại**:
     - `green` (`< 35%`): Chưa vượt ngưỡng cảnh báo; không khẳng định an toàn hoặc không trùng.
     - `yellow` (`>=35%` và `<60%`): Cần đối chiếu thêm nội dung/phạm vi.
     - `red` (`>= 60%`): Tương đồng văn bản cao, cần giảng viên rà soát; không tự kết luận trùng.
     - Ngưỡng tập trung tại `SIMILARITY_POLICY` và trả qua trường `thresholds` của cả API kiểm tra lẻ/hàng loạt; trạng thái hiệu chỉnh `provisional`. Điểm TF-IDF không phải xác suất trùng. UI giữ các ứng viên điểm thấp để người dùng xem, kể cả khi mức tổng thể còn xanh.
     - Đánh giá riêng tỷ lệ tìm đúng đích Top-3, tỷ lệ truy vấn có cảnh báo và tỷ lệ đúng đích Top-3 đồng thời vượt ngưỡng. Xem `benchmarks/SIMILARITY_THRESHOLD_REPORT.md`, CSV quét 0–100% và danh sách nhãn cần kiểm chứng. Không chọn ngưỡng trên chính bộ đang báo cáo, không coi 5 nhãn âm tính dự kiến là dữ liệu đã được thẩm định.
     - Bản 23/12 `tfidf-v2-concepts-review-only-35-60` thêm chuẩn hóa khái niệm nghiệp vụ, giữ từ mang nghĩa, bỏ bigram mới khỏi vector truy vấn nhưng giữ unigram mới, xếp hạng theo điểm chưa làm tròn và trả điểm hai chữ số thập phân. Xem `benchmarks/K15_SIMILARITY_REPORT.md`: 70 ca K15 tự soạn, phần bổ sung đạt 9/10 đúng nhóm Top-3 vượt ngưỡng, 0/10 cảnh báo nhầm; chưa có nhãn GVHD và không đại diện toàn kho.
     - Cập nhật 25/12: `benchmarks/review_similarity.py` và `benchmarks/TEACHER_REVIEW.md` cung cấp packet kiểm chứng độc lập đóng băng toàn kho; GVHD tự viết/gán nhãn ca mới không xem điểm. Không tự nhận đã có xác nhận GVHD, không sửa nhãn/giảm ngưỡng để đạt 90%; chưa có nhãn thật thì trạng thái vẫn chờ duyệt và không tính chỉ số nghiệm thu.
  5. **Hai điểm tích hợp**:
     - `POST /api/v1/datn/projects/check-similarity`: Quét realtime ngay trong form Tạo/Sửa đề tài, trả về Top-5 đề tài giống nhất, `%` tương đồng và từ khóa trùng.
     - `POST /api/v1/datn/projects/batch-similarity`: Quét hàng loạt cho màn Admin `#project-approval` để gắn badge `% trùng` trực tiếp trên danh sách chờ duyệt.
- **Quy trình Duyệt Đề tài**:
  1. GVHD/Admin tạo đề tài (sinh mã tự động `/next_code` dạng `DATN-xxx` hoặc Import Excel `/project/import`). Đề tài của GVHD mặc định ở `status = 0` và báo chuông cho Admin.
  2. Admin vào `#project-approval` đối chiếu badge trùng lặp TF-IDF → Duyệt (`status = 1`) hoặc Từ chối (`status = 4`) → hệ thống ghi `ActivityLog` và gửi email thông báo kết quả tới GVHD (`postprocess_project_approval_email`).

---

### Luồng 5 — Sinh viên Đăng ký Đề tài / GVHD & Phê duyệt Phân công (`#projects`, `#lecturers`, `#students`)
- **Backend**: [`api_registration.py`](../application/controllers/api_registration.py) (`/registration/request`, `/cancel`, `/review`, `/remove`).
- **Quy trình**:
  1. SV chọn đề tài mở thuộc Đợt mình ở `#projects` hoặc chọn GVHD ở `#lecturers` → gửi `POST /api/v1/datn/registration/request` (chọn chế độ Cá nhân hoặc Nhóm). Có thể tự hủy khi đang chờ duyệt qua `/cancel`.
  2. Backend kiểm tra: GVHD phải đang `ACTIVE`, chưa vượt quota `max_topics_per_gvhd` / `max_students_per_gvhd`, đề tài chưa vượt `max_students_per_topic`.
  3. GVHD/Admin nhận thông báo chuông → duyệt hoặc từ chối qua `POST /api/v1/datn/registration/review`:
     - **Chấp nhận**: Tạo bản ghi `ProjectEmployee` (`role_code = 'student'`), ghi `Employee.tags.registration = {status: 'approved', project_id, ...}`, mở khóa menu `#weekly`, `#defense` và lịch cá nhân của SV.
     - **Từ chối / Gỡ khỏi đề tài**: Cập nhật trạng thái hoặc gỡ liên kết (`POST /registration/remove`) kèm lý do.

---

### Luồng 6 — Thực hiện Công việc & Báo cáo Tiến độ 12 Tuần kèm Khóa cổng cứng + Gia hạn (`#weekly`, `#review`, `#tasks`)
- **Backend**: [`api_weekly_report.py`](../application/controllers/api_weekly_report.py), [`api_task.py`](../application/controllers/api_task.py).
- **Frontend**: [`WeeklyView.js`](../staticv3/app/weekly/WeeklyView.js), [`ReviewView.js`](../staticv3/app/review/ReviewView.js), [`TasksWorkspaceView.js`](../staticv3/app/task/TasksWorkspaceView.js).
- **Luồng 6A — Sinh viên nộp Báo cáo Tuần & Khóa cổng cứng (`#weekly`)**:
  - **Minh chứng bắt buộc**: Mỗi lần nộp/nộp lại cần ít nhất một link Git, Tài liệu hoặc Video hợp lệ. Mọi ô link đã điền đều phải là URL HTTP/HTTPS đầy đủ, tối đa 2.048 ký tự, không chứa khoảng trắng hay thông tin đăng nhập. Giao diện và API cùng kiểm tra; API trả `400 EVIDENCE_REQUIRED` hoặc `400 INVALID_EVIDENCE_URL` kèm tên trường, không cập nhật báo cáo khi dữ liệu sai. Báo cáo cũ thiếu/sai minh chứng vẫn xem được và có thể yêu cầu bổ sung, nhưng không được duyệt `passed`/`excellent`. Kiểm tra định dạng không xác nhận quyền truy cập hay nội dung thực tế của link; SV cần cấp quyền xem cho GVHD.
  1. SV chọn Tuần `1..12` khớp lịch Đợt, nhập: *Mục tiêu* (`goal`), *Kết quả* (`result`), *Khó khăn* (`issues`), *Link Git* (`github`), *Link Tài liệu* (`docs`), và *Link Video demo 60–90s* (`video`).
  2. Gửi `POST /api/v1/datn/weekly-reports`. **Dấu thời gian nộp (`submitted_at`) luôn do máy chủ tính theo GMT+7 (`floor(time.time())`)**, mọi giá trị giả mạo từ client bị bỏ qua.
  3. **Khóa cứng theo hạn tuần (`DEADLINE_LOCKED`)**:
     - Khi bật `lock_weekly_after_deadline`, sau `23:59:59+07:00` ngày cuối tuần (`end_date`), SV bị frontend khóa form + chuyển nút nộp sang màu đỏ (`Cổng Tuần X đã khóa hạn`), badge cột tuần chuyển **`Hết hạn`**, đồng thời backend từ chối mọi request `POST` từ SV với **HTTP `403` (`error_code = 'DEADLINE_LOCKED'`)**.
     - Ngoại lệ duy nhất: nếu GVHD/Admin mở **Gia hạn còn hiệu lực** (`extended_until >= now_ts`), SV được phép nộp và bản báo cáo gắn cờ `submitted_under_extension = True` cùng `original_deadline_ts` gốc.
  4. **Lưu vết đầy đủ phiên bản (`revisions[]`)**: Mỗi lần SV nộp/cập nhật nội dung mới đều lưu snapshot vào `tags.revisions[]`, không cắt 15 bản, đặt `evalStatus = 'pending'`. Nếu trước đó bị đánh dấu `needs_work`, bản nộp mới tự động đánh dấu `afterNeedsWork = True`. Khi tuần đã duyệt `passed`/`excellent`, SV bị khóa `409 REPORT_LOCKED` trừ khi GVHD yêu cầu sửa lại.
- **Luồng 6B — GVHD / Admin Duyệt bài, Phân luồng 3 Màu & Gia hạn (`#review`)**:
  1. Bảng danh sách trên `#review` hiển thị giao diện Ant Design Table kèm **Bộ lọc ngoại lệ 3 màu tự động**:
     - **Đỏ (`red`)**: Có tuần đã quá hạn nhưng SV chưa nộp báo cáo.
     - **Vàng (`yellow`)**: Có tuần nộp trễ hạn, bị yêu cầu sửa (`needs_work`), hoặc đã nộp nhưng thiếu minh chứng (`github` / `docs` / `video`).
     - **Xanh (`green`)**: Nộp đúng hạn và đầy đủ minh chứng.
  2. Mở tuần của SV mặc định hiển thị ngay tab **Bản mới nhất**, kèm các tab **So sánh Lần trước → Lần mới** (diff từng trường gồm cả Link Video) và **Bản đầu**.
  3. **Gia hạn có lưu vết (`POST /api/v1/datn/weekly-reports/extend`)**: GVHD của đề tài hoặc Admin chọn ngày + giờ GMT+7 (`23:59`, `21:00`, `17:00`, `12:00`) + bắt buộc nhập **Lý do gia hạn**. Bản ghi gia hạn lưu `extension_history[]`, ghi `ActivityLog` (`subject = 'WeeklyReportExtension'`), bắn thông báo chuông (`weekly_extended`) cho SV và thu hồi được bất cứ lúc nào (`revoke = True`). Nếu SV chưa từng nộp bài cho tuần đó, bản ghi placeholder chỉ hiện trong `extensions` chứ không đưa vào `objects[]` để tránh làm sai lệch thống kê tiến độ.
  4. **Đánh giá (`POST /api/v1/datn/weekly-reports/evaluate`)**: GVHD/Admin chọn `passed` (*Đạt*), `excellent` (*Xuất sắc*) hoặc `needs_work` (*Cần bổ sung / Sửa lại* — bắt buộc nhập nhận xét) → lưu vào `revisions[]`, ghi `ActivityLog` (`EVALUATE`), bắn chuông & gửi email tới SV (`send_weekly_report_evaluated_email`).

---

### Luồng 7 — Thống kê Tuần hiện tại, Dashboard, Báo cáo Giai đoạn, Nhắc Trễ hạn & Xuất File (`#dashboard`, `#report`)
- **Backend**: [`api_weekly_report.py`](../application/controllers/api_weekly_report.py) (`/export-progress`, `/export-progress-pdf`, `/overdue-students`, `/reminders`), [`api_registration.py`](../application/controllers/api_registration.py) (`/overview`).
- **Frontend**: [`DashboardView.js`](../staticv3/app/dashboard/DashboardView.js), [`ReportView.js`](../staticv3/app/report/ReportView.js).
- **Quy trình**:
  1. **Thống kê nhanh Tuần hiện tại** (trên cả `#dashboard` và `#report`): tự xác định tuần hiện tại của Đợt đang chọn, chia tỷ lệ `% Đã nộp` (chia rõ *Đã duyệt*, *Chờ duyệt*, *Cần sửa*) vs `% Chưa nộp`, cho phép đổi nhanh tuần `1..12` và nhảy thẳng sang `#review` đúng tuần đó.
  2. **Dashboard (`#dashboard`)**: 6 KPI tổng hợp + các biểu đồ tải hướng dẫn GVHD so với quota, phân bố theo Khoa/Khóa/Giai đoạn.
  3. **Báo cáo Đề tài (`#report`)**:
     - Mô hình đánh giá **12 tuần × số đồ án có SV** và **Lộ trình 6 Giai đoạn** (2 tuần/GĐ). Chỉ tính **Đạt** khi tuần được duyệt `passed` / `excellent` (hoặc toàn bộ task trong tuần `done`); tuần chưa nộp chỉ quá hạn sau `max(hạn gốc GMT+7, extended_until)`, tính cả gia hạn placeholder. Giờ máy chủ áp dụng cho trang tổng hợp và Excel/PDF/cảnh báo backend; task giữ deadline riêng.
     - **Cảnh báo & Nhắc nhở SV trễ hạn**: Lọc `Trễ từ 1 / 2 / 3 tuần` (`/overdue-students?min_overdue=...`) → chọn hàng loạt gửi nhắc (`POST /datn/reminders`) → lưu `DATN_REMINDER`, hiện banner trên `#weekly` & tùy chọn gửi mail nhắc SV.
     - **Xuất báo cáo trực tiếp**: **Xuất Excel** (`/export-progress` — 2 sheet chi tiết) và **Xuất PDF** (`/export-progress-pdf` — A4 ngang `fpdf2` kèm KPI & bảng 12 tuần).

---

### Luồng 8 — Lịch Biểu, Họp Định Kỳ (24h), RSVP & Biên Bản Họp (`#calendar`)
- **Backend**: [`api_meeting.py`](../application/controllers/api_meeting.py) (`/api/v1/datn/meetings`, `/<id>`, `/rsvp`, `/minutes`).
- **Frontend**: [`CalendarView.js`](../staticv3/app/scheduler/CalendarView.js).
- **Quy trình**:
  1. Hiển thị hợp nhất 3 lớp trên cùng lịch FullCalendar: **Mốc hạn 12 tuần & 6 giai đoạn**, **Lịch họp GVHD/Admin (`DATN_MEETING`)**, và **Ca Bảo vệ Hội đồng (`DATN_COUNCIL`)**.
  2. GVHD/Admin đặt lịch đơn lẻ hoặc lặp định kỳ (hàng tuần / 2 tuần, chuẩn hóa nhập giờ 24h `00:00–23:59` để tránh lỗi nhập `AM/PM`), cho 1 đề tài hoặc tất cả SV hướng dẫn → bắn chuông `#calendar` và gửi email (`send_meeting_scheduled_email`).
  3. SV mở buổi họp bấm **RSVP** (`attending` xác nhận hoặc `declined` báo bận kèm lý do) → thông báo ngược lại cho GVHD.
  4. Sau buổi họp, GVHD/Admin ghi **Biên bản họp** (`minutes_summary`), **Việc cần làm buổi sau** (`minutes_action_items`) và đánh dấu hoàn thành → gửi thông báo tới SV.

---

### Luồng 9 — Bảo vệ Cuối kỳ 3 Chặng: Hồ sơ → Phản biện & Hội đồng → Chấm Rubric OBE & Xuất PDF (`#defense`)

Cập nhật 23/12: màn `#milestones` và `api_milestone.py` triển khai cổng G1
Đề cương → G2 Giữa kỳ → G3 Nộp quyển. Admin lưu lịch mở/hạn theo đợt; SV chỉ
nộp trong hạn/gia hạn khi mốc trước đạt; GVHD duyệt hoặc yêu cầu bổ sung.
Mỗi bản nộp giữ tài liệu và nhận xét cũ, các sự kiện gia hạn giữ lý do.
Chỉ xét đủ điều kiện bảo vệ khi cả ba mốc đã đạt; không có bỏ qua cho Admin
theo lựa chọn người dùng. G4 dùng luồng Hội đồng dưới đây. Các hồ sơ cũ giữ
trạng thái đã có, không sinh duyệt mốc hồi tố. Hồ sơ cuối kỳ mới lưu đầy đủ
`submission_revisions` ở API hồ sơ; panel lịch sử cuối kỳ tại Mốc đồ án đã bỏ.
Không khôi phục được bản cũ
đã mất. Test 06/07 và bộ bàn giao `handover/` ghi phạm vi đã xác minh.
- **Backend**: [`api_defense.py`](../application/controllers/api_defense.py).
- **Frontend**: [`DefenseView.js`](../staticv3/app/defense/DefenseView.js) + bảng cấu hình Rubric trong [`SettingsView.js`](../staticv3/app/settings/SettingsView.js).
- **Chặng 1 — Nộp Hồ sơ Cuối kỳ & Xét Điều kiện Bảo vệ**:
  1. SV tải trực tiếp PDF/Word Khóa luận & Slide (tối đa `25MB`/tệp qua `/upload`, phục vụ an toàn qua `/file/<project_id>/<filename>`) hoặc dán link báo cáo/GitHub/Demo → gửi `POST /submission`.
  2. GVHD của đề tài (hoặc Admin) nhận thông báo & email → duyệt `POST /eligibility`: **`Đủ điều kiện bảo vệ`** (`eligible`), `Yêu cầu bổ sung` (`needs_revision`), hoặc `Không đủ điều kiện` (`not_eligible`) kèm lý do & email phản hồi tới SV.
- **Chặng 2 — Phân công GV Phản biện & Lập Hội đồng Bảo vệ** (chỉ Admin):
  1. Gán GVPB cho các đề tài `eligible` qua `POST /assign-reviewer`; backend **tự chặn trùng với GVHD của đề tài (`400 REVIEWER_CONFLICT`)**.
  2. Lập Hội đồng (`DATN_COUNCIL`) qua `POST /councils` (Chủ tịch, Thư ký, Ủy viên, ngày, giờ bắt đầu, phòng, thời lượng mỗi ca `slot_minutes`, danh sách đề tài `eligible`) → tự chia khung giờ từng SV và đồng bộ sang `#calendar`.
- **Chặng 3 — Chấm Rubric OBE, Blind Grading, Công bố & Xuất Bảng điểm**:
  1. GVHD/GVPB chấm slot được phân công; mỗi thành viên HĐ chấm **Phiếu chấm của tôi** qua `POST /grade`, bắt buộc đủ tiêu chí `CLO1..CLOn` (0–10, hữu hạn). Server dùng ID phiên đăng nhập, không nhận ID người chấm từ client. Mỗi phiếu là một `Post` riêng, cập nhật chỉ phiếu của chính người đó và lưu lịch sử. Admin ngoài danh sách thành viên không được chấm hộ HĐ.
  2. **Blind Grading (Chấm kín)**: Trước công bố, thành viên chỉ thấy nội dung phiếu HĐ của chính mình; danh sách thành viên khác chỉ hiện đã/chưa chấm. Điểm HĐ tổng hợp và điểm cuối chỉ Admin thấy; SV không thấy điểm. `my_hd_grade`, `hd_members`, `hd_submitted_count`, `hd_required_count` phục vụ giao diện. Snapshot `grading_config` tại lần chấm đầu cố định trọng số/tiêu chí của đề tài; mỗi phiếu cũng lưu cấu hình đó.
  - Điểm HĐ là trung bình điểm cá nhân (mỗi thành viên duy nhất có trọng số ngang nhau), chỉ tính khi đủ toàn bộ Chủ tịch/Thư ký/Ủy viên; chưa đủ phiếu thì `score_hd` và `final_score` rỗng. Khi đủ HĐ + GVHD + GVPB mới cho công bố. Có cảnh báo riêng khi điểm cá nhân HĐ lệch quá ngưỡng. Khóa giao dịch PostgreSQL bảo vệ chấm đồng thời, công bố và sửa Hội đồng.
  - Công bố đồng thời khóa điểm; mở khóa phải thu hồi công bố và nhập lý do có lưu vết. Không đổi thành viên/gỡ đề tài đã có phiếu; không xóa Hội đồng đã có phiếu hoặc sửa Hội đồng chứa bảng điểm đã khóa.
  - Điểm chung cũ được lưu `legacy_hd_grade` khi bắt đầu luồng mới, không tự chuyển thành phiếu của một người. Bảng điểm cũ đã công bố/khóa được giữ nguyên. Excel có sheet phiếu thành viên; PDF có tình trạng và điểm từng người theo quyền xem. API Post/Bảng tin không được đọc/ghi dữ liệu bảo vệ để vượt chấm kín.
  - **Phiên bản Rubric của bảng điểm**: Lần chấm thành công đầu tiên lưu nguyên cấu hình (`grading_config`), mã phiên bản theo nội dung (`grading_config_version`, dạng `R-...`), thời điểm và ID người chấm khởi tạo. Các lần chấm tiếp, tính tổng, công bố và mở khóa sử dụng đúng bản đã lưu, không chuẩn hóa lại hoặc thay bằng mặc định hiện hành. Phiếu HĐ lưu thêm phiên bản trong lịch sử sửa.
  - `POST /defense/config` chỉ đổi mặc định cho đề tài chưa chấm; không cập nhật lại bất kỳ điểm cũ nào. Giao diện gửi `rubric_version` khi lưu phiếu; nếu phiên bản đã thay đổi từ lúc mở form, API trả `409 RUBRIC_CHANGED` để tải lại trước khi chấm. Settings hiển thị phiên bản hiện tại, bảng điểm/form và màn hình SV hiển thị phiên bản/trọng số riêng của đề tài.
  - Excel có cột phiên bản/trọng số từng đề tài và sheet `Rubric luu theo de tai` chứa nguyên tiêu chí, tên CLO, trọng số, ngưỡng và thời điểm lưu. PDF từng đề tài dùng cấu hình riêng; bản tổng hợp nhiều phiên bản không gán chung trọng số hiện hành.
  - Hồ sơ cũ có điểm nhưng không lưu cấu hình gốc hiển thị `legacy_missing`; bản xuất giữ điểm, ghi rõ thiếu Rubric thay vì suy diễn tên/trọng số từ cấu hình mới. Nếu chấm lại, lưu bản điểm cũ vào `legacy_grading_snapshot`, bắt đầu snapshot hiện tại và đánh dấu `grading_config_pending_slots`; những vai trò có điểm cũ phải được chấm lại theo cùng phiên bản trước khi có điểm cuối/công bố. Không cập nhật hàng loạt dữ liệu cũ.
  3. **Kiểm soát QA lệch điểm & Công bố**: Nếu có từ 2 đầu điểm trở lên và `max - min >= discrepancy_threshold` (mặc định `2.0`), hệ thống tự gắn cờ cảnh báo `has_discrepancy = True`. Admin kiểm tra rồi tích chọn hàng loạt → `POST /publish` để **Công bố & Khóa điểm** (tự chuyển `Project.status = 3` nếu tổng kết `>= 4.0`).
  4. **Thang xếp loại tự động**: `>= 9.0` *Xuất sắc*, `>= 8.0` *Giỏi*, `>= 7.0` *Khá*, `>= 5.5` *Trung bình*, `>= 4.0` *Đạt*, `< 4.0` *Không đạt*.
  5. **Xuất tài liệu Bảo vệ**:
     - **Xuất Excel Bảng điểm**: `GET /api/v1/datn/defense/export-scores`.
     - **Xuất Biên bản / Phiếu điểm Bảo vệ PDF**: `GET /api/v1/datn/defense/export-pdf` (nút đầu Tab 3 xuất PDF gồm Trang tổng hợp A4 ngang + Phiếu điểm Biên bản A4 dọc từng đề tài có điểm; nút `PDF` từng dòng xuất riêng Biên bản 1 trang của đúng đề tài đó, kèm bảng điểm từng CLO, độ lệch QA, nhận xét và 3 chữ ký Hội đồng/Khoa).

---

### Luồng 10 — Truyền thông, Phiếu Thắc mắc, Thông báo Chuông & Nhật ký Hoạt động (`#pinboard`, `#tickets`, `#activity-log`)
- **Bảng tin Thông báo (`#pinboard`)** — [`api_pinboard.py`](../application/controllers/api_pinboard.py): GVHD/Admin đăng thông báo theo đối tượng (`all`, `lecturer`, `student`) + Khóa/Đợt, hỗ trợ hẹn giờ đăng (`publish_at`) và gửi email hàng loạt.
- **Phiếu Thắc Mắc (`#tickets`)** — [`api_ticket.py`](../application/controllers/api_ticket.py): Trao đổi 2 chiều có mã phiếu `TK-...`, mức ưu tiên, trạng thái *Mở / Đang xử lý / Đã đóng*, gửi thông báo chuông và email mỗi khi có phản hồi (`send_ticket_reply_email`).
- **Chuông Thông Báo Hợp Nhất (`GET /api/v1/datn/notifications`)** — [`api_registration.py`](../application/controllers/api_registration.py): Tổng hợp tức thời các việc cần xử lý theo đúng vai trò & Đợt đang chọn (duyệt đăng ký SV, duyệt đề tài mới, báo cáo tuần mới/nộp lại, tuần được gia hạn, nhắc trễ hạn, lịch họp/RSVP/biên bản, ticket mới/phản hồi, hồ sơ bảo vệ).
- **Nhật Ký Hoạt Động (`#activity-log`, chỉ Admin)** — [`api_activity_log.py`](../application/controllers/api_activity_log.py): Ghi nhận tự động qua `record_activity_log` kèm `actor`, `IP`, `action`, `subject`, `summary`, `content` trước & `content_changed` sau; cho phép lọc theo module/hành động/vai trò/ngày, xóa chọn lọc và xuất Excel kiểm toán.

---

## 4. Bảng Đối Chiếu Triển Khai Với Cẩm Nang Đề Tài #356

| Hạng mục trong Cẩm nang #356 | Vị trí triển khai thực tế trong hệ thống | Ghi chú đối chiếu trung thực |
| :--- | :--- | :--- |
| **Kiểm tra trùng đề tài tiếng Việt (TF-IDF + Cosine, Trang 2, 5, 6)** | [`api_similarity.py`](../application/controllers/api_similarity.py) (`/check-similarity`, `/batch-similarity`), `#projects`, `#project-approval` | Tiền xử lý NFC + chuẩn hóa từ đồng nghĩa (`Edge AI` ↔ `trí tuệ nhân tạo tại biên`...) + `1–2 gram` theo từ (word unigram+bigram), không dùng char-ngram; trọng số title `×2`; đã benchmark đạt `p95 ~ 138.56 ms` trên `418` đề tài |
| **Lưu vết phiên bản nộp bài & nhận xét (Audit Trail, Trang 6)** | [`api_weekly_report.py`](../application/controllers/api_weekly_report.py) (`revisions[]`), `#weekly`, `#review` | Lưu đủ từng phiên bản `goal/result/issues/github/docs/video/evalStatus/evalFeedback`, đối chiếu diff 2 phiên bản ngay trên `#review` |
| **Phân luồng ngoại lệ Đỏ–Vàng–Xanh (Trang 2, 6, 9)** | [`ReviewView.js`](../staticv3/app/review/ReviewView.js) (`getProjectMetrics`, `#review-status-filter`) | Tự động gắn nhãn Đỏ (quá hạn chưa nộp) / Vàng (muộn, `needs_work`, thiếu minh chứng) / Xanh (đúng hạn đủ minh chứng) |
| **Khóa cổng theo hạn tuần & Gia hạn có lưu vết (Câu hỏi #2 Trang 20, Tiêu chí 4 Trang 12)** | [`api_weekly_report.py`](../application/controllers/api_weekly_report.py) (`/weekly-reports`, `/extend`), `#settings`, `#weekly`, `#review` | Khóa bằng giờ máy chủ GMT+7 (`403 DEADLINE_LOCKED`), không nhận `submitted_at` client; GVHD/Admin gia hạn bắt buộc lý do, lưu `extension_history[]` & `ActivityLog` (`WeeklyReportExtension`) |
| **Phân công Phản biện, Hội đồng & Rubric OBE (Trang 4, 6, 12)** | [`api_defense.py`](../application/controllers/api_defense.py), `#settings` (Card 4), `#defense` | Chặn GVPB trùng GVHD, Blind Grading ẩn điểm chéo trước công bố, cảnh báo lệch điểm `>= 2.0`, công thức tổng kết giữ nguyên bản lịch sử từng đề tài đã khóa (`scores_locked`) |
| **Kịch bản Demo 60s & Xuất PDF Biên bản (Trang 5, Câu hỏi #3 Trang 20)** | `#projects` (TF-IDF) → `#review` (lọc Đỏ & gia hạn) → `#defense` Tab 3 (`/export-pdf`, `/export-scores`) | Tải thẳng Bảng điểm Excel và Biên bản / Phiếu điểm Bảo vệ PDF tiếng Việt không cần qua hộp thoại in |
| **Khác biệt ngăn xếp công nghệ so với bản nháp Cẩm nang** | Xem Mục 1.1 ở trên | Code thực tế dùng **`Python 3.8 + Sanic/Gatco + SQLAlchemy + PostgreSQL + Redis + GonrinJS`** (thay cho bản nháp tham khảo `FastAPI/ReactJS` trong Cẩm nang; tệp Đề cương `.docx` đã được đồng bộ đúng stack thật) |
