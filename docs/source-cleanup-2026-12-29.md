# Dọn mã kế thừa — 29/12/2026

## Bổ sung ngày 30/12/2026

Gỡ tiếp bốn template HTML cũ và adapter `application/extensions/jinja.py`;
bỏ khởi tạo adapter và hàm `init_components` không được luồng chạy dùng.
Giữ các import model trong `components` vì lệnh CLI `create_data` còn dùng.
Thay dependency adapter `gatco_jinja2` bằng dependency trực tiếp `Jinja2`
đã được ứng dụng dùng để dựng email; không cài/nâng thư viện trong lượt này.

Gỡ đăng ký `staticv2` cho thư mục không tồn tại; gỡ ba CRUD nghỉ phép và
route tổng hợp `/api/v1/leave/summary/data` khỏi `api_manager.py`. Xóa các
comment mã cũ, import trùng và import không còn dùng trong module này.
Các callback còn được module/worker nhập vẫn giữ lại.

Giảm thêm 639 dòng, xóa 5 tệp. Không đổi ORM, bảng DB hoặc dữ liệu K15/K17.
Bản sao trước sửa/checksum nằm ngoài repo tại
`D:\QuanLyDoAn\.agent-tools\cleanup-legacy-20261230`.

Kiểm tra: bộ nghiệp vụ hai worker đạt 7/7; settings gốc không đổi, SMTP tắt,
fixture còn lại bằng 0. Backend khởi tạo, route cũ không còn, các trang
`/index.html`, `/login.html`, `/otp.html` còn đăng ký; dựng Jinja2 với fixture
thành công và parse toàn bộ Python trong `application/` không lỗi.

## Lượt dọn ngày 29/12/2026

Đối chiếu các import Python, điểm nạp `init_controllers`, lời gọi trong
`staticv3`, tests và scripts trước khi gỡ. Thay đổi thực hiện local.

Đã xóa 23 tệp Python:

- 13 bản controller dự phòng trong `application/controllers/old__/`.
- Hai bản mã chỉ có comment trong `application/controllers/svm_api/`.
- Ba API lương, workflow và báo cáo chấm công cũ: `api_payroll.py`,
  `api_workflow.py`, `api_report.py`; gỡ import tại điểm khởi động.
- Năm module không được nạp hoặc gọi: `api_leave.py`, `api_notify.py`,
  `api_employee_change_history.py`, `api_group_project.py`, `user_controller.py`.

`export_excel.py` chỉ giữ hàm `category_export_excel` vì API danh mục còn
gọi; gỡ các route chấm công và helper riêng của chúng. Dọn đoạn route/comment
đã bỏ ở điểm khởi động. Tổng giảm hơn 6.100 dòng; bản sao trước sửa và danh
sách checksum nằm ngoài source tại
`D:\QuanLyDoAn\.agent-tools\cleanup-unused-20261229`.

Giữ ORM, bảng DB và dữ liệu hiện tại; không chạy migration hoặc xóa dữ liệu
K15/K17. Giữ tài nguyên `static/`, thư viện và các API còn có caller; không
coi toàn bộ thư mục cũ là mã chết chỉ dựa vào tên. Đây là danh sách mã thừa
đã xác minh, không phải chứng nhận mọi tệp còn lại đều cần thiết.

Kiểm tra sau dọn bằng Python 3.8 của dự án:

- Backend khởi tạo thành công; các route API lương/workflow/chấm công đã gỡ.
- Parse thành công 107 tệp Python trong `application/`.
- Excel danh mục xuất được workbook và đúng các cột/dữ liệu giả kiểm tra.
- Bảy ca nghiệp vụ lõi trên backend thử hai worker: đạt 7/7; SMTP tắt,
  cấu hình gốc không đổi, fixture còn lại bằng 0.
- Bảy ca chống trùng K15 hiện có: đạt 7/7. Không gọi Groq/SMTP để kiểm thử.

Chưa push GitHub; tiến trình backend đã chạy từ trước cần khởi động lại để
áp dụng danh sách route mới. Không thay giao diện trong lượt dọn này.
