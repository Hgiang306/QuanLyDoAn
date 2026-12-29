# Che dữ liệu Groq và bỏ credential SMTP trong mã

- [x] Rà caller: chat riêng, `/ai` chung, lịch sử và tên đề tài; worker email.
- [x] Bổ sung lớp che trước HTTP; giữ dữ liệu nội bộ và bản gốc tại local.
- [x] Chuyển worker sang mail helper dùng cấu hình EMAIL_*; xóa credential cũ
  và comment, bỏ tài khoản mặc định trong helper, không đổi env/tài khoản thật.
- [x] 43 kiểm tra riêng dùng dữ liệu giả/SMTP và HTTP mock đạt.
- [x] Bộ nghiệp vụ + inline chat 8/8 đạt với settings sao chép, fixture còn 0.
- [x] 131 tệp Python không lỗi cú pháp, bộ bàn giao 30/30 checksum còn nguyên.
- [x] Cập nhật tài liệu và giới hạn nhận diện theo mẫu; không chứng nhận mọi
  thông tin cá nhân viết tự do đã bị loại.

Bằng chứng ở `reports/`; script tạm tại workspace ngoài repo:
`.agent-tools/audit-20261225/verify-privacy-smtp.py`,
`.agent-tools/inline-ai-check/runner.py`.

Chủ credential SMTP cũ cần thay/vô hiệu hóa các giá trị từng xuất hiện trong
source. Không thử đăng nhập, thay credential bên ngoài hoặc xóa lịch sử Git.
Hiệu năng gọi Groq đồng bộ nằm ngoài thay đổi này.
