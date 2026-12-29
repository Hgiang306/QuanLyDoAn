# Bắt buộc đổi mật khẩu tại backend

Trạng thái: hoàn tất; đã nạp backend local 9035 và frontend 6.23.

Yêu cầu: chưa đổi mật khẩu bắt buộc thì chỉ đổi mật khẩu hoặc đăng xuất;
đổi thành công mới tiếp tục dùng nghiệp vụ. Giữ luồng OTP trước khi đăng nhập.

- Đọc trạng thái must_change_password/hết hạn từ DB cho từng request, dùng
  kết nối đọc riêng và cache trong chính request; không tin cờ phiên cũ.
- Guard dùng chung và middleware chặn toàn bộ API nghiệp vụ bằng 403 với
  mã PASSWORD_CHANGE_REQUIRED. Chỉ cho POST đổi mật khẩu, logout và GET
  trạng thái phiên/danh tính tối thiểu để dựng trang đổi mật khẩu.
- Đồng bộ cờ phiên khi tải danh tính; giao diện nhận mã lỗi riêng thì chuyển
  về trang đổi mật khẩu, không dựng lại form nếu người dùng đang nhập.
- Kiểm tra phiên cũ/mới, SV/GV/Admin, hết hạn, đổi sai/đúng, logout, OTP và
  Chromium. Backend thử riêng, settings sao chép, SMTP tắt, fixture tổng hợp.
- Không đổi schema hoặc mật khẩu/tài khoản thật; không sửa test trong repo.

Kết quả: 8/8 ca đạt, gồm 72 lượt HTTP kiểm tra mới và Chromium với thao tác
đổi mật khẩu thật. Kiểm tra lại OTP 68 lượt HTTP/Chromium và phân quyền cũ
93 lượt HTTP đều đạt 8/8. Settings gốc không đổi, fixture còn 0 sau dọn.
Kết quả máy đọc được ở [reports/](reports/).

Đã soát bằng ponytail-review: lỗi đồng bộ cờ phiên do gọi serializer Gatco
cho dict được xử lý bằng cách cập nhật đúng kho phiên hiện có; không đăng
nhập lại trong guard. Phản hồi 403 đến muộn phải xác minh lại trạng thái
trước khi điều hướng, tránh ép người vừa đổi thành công về form. Giữ kết nối
đọc riêng để không rollback giao dịch đang chạy ở handler.

Giới hạn: không gửi SMTP thật, không thử tải đông người; kiểm tra chuyển
hướng giữa phiên dùng phản hồi lỗi/danh tính mô phỏng. Chính sách gate được
kiểm tra qua HTTP thật bằng tài khoản tổng hợp, kể cả trước/sau OTP.
