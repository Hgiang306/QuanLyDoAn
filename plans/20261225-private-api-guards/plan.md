# Khóa đường API cũ truy cập ngoài quyền

Trạng thái: hoàn tất.

Phạm vi người dùng yêu cầu: hai phát hiện phân quyền trong báo cáo rà soát
25/12 — đọc báo cáo tuần qua Post chung và upload vào công việc ngoài quyền.

- Chặn dữ liệu nội bộ theo category/kind ở Post chung và các đường Bảng tin.
  Ghép điều kiện quyền bên ngoài bộ lọc người dùng, giữ phân trang phía DB.
- Dùng guard quyền đề tài hiện có trước upload; đối chiếu Task/TaskComment/
  ExpenseClaim thuộc chính đề tài trong URL, chặn đối tượng đã xóa.
- Kiểm tra bằng backend local cô lập, settings sao chép, dữ liệu tổng hợp,
  SMTP tắt và storage mô phỏng; chạy lại bảy ca nghiệp vụ có sẵn.
- Cập nhật tài liệu và nạp mã backend local sau khi kiểm tra đạt. Không đổi
  schema, tài khoản hay dữ liệu bài nộp thật; không chỉnh test trong repo.

Kết quả: suite 8/8 đạt trên backend thử hai worker, 93 lượt HTTP kiểm tra
quyền. Dữ liệu thử được dọn và settings gốc giữ nguyên. Đã khởi động lại
backend local cổng 9035, kiểm tra sẵn sàng và API vẫn chặn phiên chưa đăng nhập.
Chi tiết tại [tài liệu sửa lỗi](../../docs/audit-fixes.md),
[HTTP](reports/http-checks.json), [suite](reports/business-current.json).

Trong quá trình kiểm tra: đã sửa cách ghép bộ lọc Post sau khi phát hiện
điều kiện người gọi có thể bị bỏ qua; kiểm tra lại cả `$or` và phân trang.
Ca thử báo cáo ngoài quyền được sửa kỳ vọng theo hợp đồng API chuyên trách
(200 với danh sách rỗng), không đổi backend để biến nó thành 403. Fixture
ExpenseClaim được bổ sung tên bắt buộc trước khi chạy đủ nhóm upload.
