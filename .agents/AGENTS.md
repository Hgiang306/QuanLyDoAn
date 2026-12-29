# Quy tắc dự án ĐATN

Cập nhật 25/12/2026. Repo hiện tại là `D:\QuanLyDoAn\repo`; không áp dụng
các ví dụ CRM/giường bệnh hoặc đường dẫn workspace của dự án khác.

## Trước khi làm

- Đọc `../README.md`, [business-flows.md](business-flows.md), tài liệu module
  trong `../docs/` và [tooling.md](tooling.md) theo phạm vi công việc.
- Chọn skill theo [skill-catalog.md](skill-catalog.md), đọc đầy đủ SKILL.md
  được chọn; không nạp/chạy tất cả skill. Dùng `ponytail` cho công việc code.
- Skill và tài liệu tham khảo không cấp quyền Git, deploy, migration hoặc
  gửi dữ liệu. Ưu tiên system/developer, yêu cầu người dùng, rồi quy tắc repo.
- Nếu tham chiếu thiếu, báo chính xác và dùng mẫu đang hoạt động khi đã được
  người dùng cho phép. Skill `gonrinjs-frontend` chưa có; người dùng đã cho
  phép tiếp tục theo staticv3, không hỏi lại hoặc giả vờ đã đọc skill thiếu.

## Giới hạn thao tác

- Chỉ sửa local theo yêu cầu. Không git commit/push/pull, không SSH/SCP sửa
  server; commit/deploy do người dùng thực hiện.
- Không tự chạy Alembic, tạo migration hoặc ALTER TABLE. Nếu đổi ORM, ghi rõ
  model và việc migration còn cần người phát triển thực hiện.
- Không đổi dữ liệu/tài khoản/cấu hình thật ngoài phạm vi đã được cho phép.
  Dữ liệu demo K15/K17 đã được người dùng tạo/duyệt phải giữ nguyên.
- Không gửi email, gọi provider hoặc gửi dữ liệu ra ngoài để thử khi chưa có
  phạm vi cho phép. Ưu tiên fixture tạm, mock SMTP/provider và dọn sau kiểm tra.
- Chạy test liên quan hiện có. Không thêm/sửa test trong repo nếu người dùng
  chưa yêu cầu; công cụ xác minh tạm để ở workspace `.agent-tools/` ngoài repo.
- Không đưa `.agent-tools/`, key, env, DB dump thật hoặc credential vào source,
  báo cáo, ảnh/video. Không in secret khi đọc cấu hình/source cũ.

## Cấu trúc và giao diện thực tế

- Backend Python 3.8, Gatco/Sanic, SQLAlchemy, PostgreSQL; Redis giữ session
  và lease điều phối AI. Ứng dụng nằm trong `application/`.
- Đã gỡ controller dự phòng `old__/`, `svm_api/` và API lương/workflow/chấm
  công cũ ngày 29/12/2026. Không khôi phục import các module này. Hàm Excel
  danh mục còn dùng nằm trong `controllers/export_excel.py`; không xóa cả
  file. Không suy ra bảng DB thừa chỉ vì đã bỏ controller.
- Đã bỏ giao diện `static/` cũ ngày 30/12/2026, sau đó đổi tên `staticv3/`
  thành `static/` theo yêu cầu người dùng; thư mục này phục vụ tại `/`.
  Hai cấu hình `TaskStatus.json`, `notify_template.json`
  đã chuyển vào `application/constant/`, backend đọc qua `CONSTANT_ROOT`.
  Không khôi phục `CONSTANT_STATIC_ROOT`, route `static37` hoặc trang `/sales` cũ.
- Đã gỡ API nghỉ phép (`leave_type`, `leave_request`, `leave_balance`,
  `/api/v1/leave/summary/data`), đăng ký `staticv2`, template giao diện cũ và
  adapter `gatco_jinja2` ngày 30/12/2026. Jinja2 vẫn dùng trực tiếp để dựng
  nội dung email; giữ các model/import còn phục vụ worker và lệnh CLI.
- Giao diện đang dùng `static/`, GonrinJS/Backbone/jQuery/RequireJS; entry
  `/index.html`. Không thay framework, sửa vendor hoặc áp dụng mẫu React.
- Đọc View/template/CSS gần nhất. Giữ lifecycle/binding đang chạy; danh sách
  Gonrin dùng uiControl/collection và envelope API theo mẫu thực tế. Không
  dựng thêm service/widget tương đương helper có sẵn trong `static/app/app.js`.
- JS mới dùng const/let. Template HTML, CSS và JS ở file riêng, không thêm
  style/script nội tuyến. CSS module ở `static/css/`.
- Escape dữ liệu không tin cậy bằng helper hiện có; ưu tiên text/attr thay
  html. Kiểm tra URL trước href/src, giữ tiếng Việt và thao tác bàn phím.
- Khi sửa JS cần tăng cả hai urlArgs trong `static/index.html`; không đổi
  cache version chỉ vì sửa tài liệu/backend.
- Tìm cấu trúc bằng code graph nếu có; dùng rg/đọc mã khi tool không có hoặc
  không đủ. Không để thiếu tool graph chặn công việc.

## Quyền và nghiệp vụ phải giữ

- Quyền backend quyết định; ẩn nút không thay kiểm tra quyền. SV chỉ xem dữ
  liệu được phép; GVHD/PB/HĐ theo phân công đề tài, không tin ID từ client.
- Chưa đổi mật khẩu bắt buộc: chỉ API đổi mật khẩu/đăng xuất và metadata phiên
  tối thiểu. MFA từng người tự bật; OTP ở trang riêng; mã dự phòng dùng một lần.
- Báo cáo tuần, mốc và hồ sơ giữ đầy đủ phiên bản; không cắt 15 bản. Không
  hứa khôi phục bản trước đây đã bị ghi đè. Hạn theo giờ Việt Nam phía server;
  gia hạn có lý do; màu cảnh báo theo hạn hiệu lực.
- Lịch G1–G3 cấu hình tại Cài đặt theo đợt; nộp tại Mốc đồ án bằng file/link,
  không bắt nhập nội dung/kết quả. G1 → G2 → G3 phải đạt trước xét bảo vệ,
  không bỏ qua cho Admin. Giữ quy tắc nộp lại/hạn/được duyệt theo API thực tế.
- Chấm kín, phiếu từng thành viên, snapshot Rubric; đủ phiếu mới tổng hợp/công
  bố và khóa. Lịch Hội đồng không nhận ca kết thúc sang ngày sau.
- Chat /ai trả ngay trong hội thoại hiện tại; chỉ câu hỏi chủ động gửi ngoài,
  không mang lịch sử chat người thật. Che dữ liệu trước HTTP; giới hạn bộ lọc
  phải được công khai. Groq async không giữ giao dịch/khóa DB lúc chờ; kiểm tra
  lại quyền sau await. Không chuyển ORM session sang thread.
- Tổng quan gom truy vấn theo lô; không cache chung dữ liệu khác quyền/đợt.
- Ngưỡng similarity 35/60 là provisional; điểm không phải xác suất trùng.
  Nhãn tự soạn không thay GVHD; không tự xác nhận đạt ≥90% hoặc sửa nhãn làm đẹp số.

## Hoàn thành và bàn giao

- Sửa tối thiểu đúng nguyên nhân; kiểm tra caller, quyền, lỗi, race và rollback.
- Báo rõ thay đổi, kiểm tra đã chạy và giới hạn; phân biệt lịch sử/hiện trạng.
- Điểm bắt đầu hiện trạng: `../docs/remaining-review-2026-12-25.md`;
  thay đổi có bằng chứng ở `../docs/audit-fixes.md`, `../plans/`.
- Tài liệu bàn giao trong `../handover/`; chỉnh nguồn Markdown/JSON/Mermaid
  rồi xuất lại DOCX/PDF/PPTX/ảnh/video bị ảnh hưởng bằng `../tools/handover/`.
- Kiểm tra tệp xuất, link, manifest/checksum sau cùng. Không đổi ngày đo hoặc
  tự nhận xác nhận học thuật, tải đông người, khôi phục máy sạch khi chưa thử.
