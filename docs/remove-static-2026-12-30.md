# Bỏ giao diện static cũ — 30/12/2026

**Cập nhật sau khi dọn:** người dùng yêu cầu đổi tên `staticv3/` thành
`static/`. Thư mục `static/` hiện tại là giao diện mới, không phải bản cũ đã
gỡ bên dưới. Backend tiếp tục phục vụ tại `/`; hai tệp cấu hình vẫn nằm
ở `application/constant/`.

Sau đổi tên đã chạy lại 7/7 ca nghiệp vụ thành công trên backend thử; ba
trang index/login/OTP từ thư mục mới không thiếu tài nguyên hoặc lỗi JavaScript.

Theo yêu cầu người dùng, bỏ toàn bộ thư mục `static/` khỏi source: 4.341 tệp,
70.178.551 byte. Không đụng `staticv3/`, dữ liệu DB hoặc tệp người dùng.
Bản sao trước thay đổi và checksum từng tệp ở workspace ngoài repo:
`D:\QuanLyDoAn\.agent-tools\remove-static-20261230\before`.

Các phụ thuộc đã xử lý:

- Chuyển nguyên nội dung `TaskStatus.json` và `notify_template.json` sang
  `application/constant/`; các hàm thông báo đề tài/công việc và tạo notify
  keys đọc cùng `CONSTANT_ROOT`, không tạo lại thư mục `static/`.
- Bỏ cấu hình `CONSTANT_STATIC_ROOT`, `FS_ROOT_FILE` không còn caller.
- `STATIC_URL` dùng `/` cho các môi trường; bỏ đăng ký phục vụ `./static`
  tại backend và bỏ route `/sales` trỏ vào giao diện cũ.
- `staticv3/vendors` là thư mục độc lập, không có symlink/junction vào `static`.

Kiểm tra sau thay đổi:

- Backend khởi động bằng Python 3.8; bộ nghiệp vụ hai worker đạt 7/7 ca.
  SMTP tắt, settings gốc không đổi và fixture còn lại bằng 0.
- Chromium nạp `index.html`, `login.html`, `otp.html` từ riêng `staticv3`:
  không thiếu tài nguyên local, không lỗi JavaScript. API phiên được mock
  chưa đăng nhập, không gửi yêu cầu ra dịch vụ ngoài.
- Không còn tham chiếu `static/app/constant` hay `CONSTANT_STATIC_ROOT` trong
  backend đang nạp. Không kiểm thử giao diện cũ đã gỡ.

Thay đổi local, chưa push. Khởi động lại backend đang chạy để áp dụng route
và cấu hình mới; người dùng tiếp tục mở `/index.html`.
