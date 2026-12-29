# Sơ đồ kiến trúc và dữ liệu

- `erd.mmd` là ERD vật lý rút gọn đúng ORM của các bảng lõi; không mô tả toàn
  bộ schema CRM kế thừa. `erd.svg/png` thêm các quan hệ logic JSONB bằng nét đứt.
- `employee → project.author_id`, `employee → projects_employees.employee_id`
  và `project → projects_employees.project_id` là foreign key thật.
- `post.tags.project_id`, `post.tags.grader_id`, `post.tags.council_id`,
  `activity_log.project_id/user_id` là tham chiếu ở mức ứng dụng, không có
  foreign key vật lý tương ứng. Các kiểu nghiệp vụ chia qua `category_name`.
- Đợt nằm trong `system_settings.json`; không vẽ một bảng `term` giả.
- `architecture.svg/png` thể hiện trình duyệt, API, PostgreSQL, Redis, upload
  và Groq tùy chọn; khóa Groq chỉ ở backend.
  Redis còn giữ lease điều phối lượt AI; HTTP Groq async không giữ giao dịch
  PostgreSQL trong lúc chờ. Tệp chat/mốc/hồ sơ đều phải sao lưu cùng metadata.
- `workflow.svg/png` thể hiện G1 → G2 → G3 → xét điều kiện → G4 Hội đồng.
  Nhánh yêu cầu bổ sung quay lại nộp cùng mốc, revision mới giữ bản cũ.

SVG có thể chỉnh sửa bằng trình biên tập vector, PNG để chèn Word/PowerPoint.
Các sơ đồ được xuất lại bằng script `tools/handover/build_documents.py` và
`tools/handover/render_artifacts.cjs`.
