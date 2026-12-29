---
title: "Sửa các lỗi được xác nhận trong đợt rà soát"
description: "Siết phân quyền, bảo vệ báo cáo và mật khẩu, sửa giới hạn dữ liệu và cấu hình."
status: completed
priority: P1
created: 2026-12-13
---

## Phạm vi

Sửa lỗi của chức năng đã có. Không thay đổi dữ liệu thật để thử nghiệm,
không tạo/chạy migration và không thực hiện thao tác Git ghi dữ liệu.
Các chức năng phản biện, hội đồng và chấm điểm là yêu cầu mở rộng, không phải lỗi.

## Trình tự và kiểm tra

- [x] 1. Cấp lại mật khẩu: kiểm tra chưa đăng nhập, sai vai trò và Admin.
- [x] 2. Báo cáo tuần: xác thực và giới hạn đề tài theo người dùng.
- [x] 3. API cũ: bỏ bỏ qua xác thực và kiểm tra quyền thao tác.
- [x] 4. Thiết lập: chỉ Admin được ghi cấu hình.
- [x] 5. Mật khẩu Admin: lưu bền vững thay vì trạng thái riêng từng worker.
- [x] 6. Log: bỏ ghi nội dung chứa mật khẩu.
- [x] 7. Báo cáo đã duyệt: khóa chỉnh sửa và kiểm tra trạng thái đánh giá.
- [x] 8. Dữ liệu: bỏ cắt ngầm báo cáo, đọc đủ các trang dữ liệu liên quan.
- [x] 9. Cấu hình: ghi nguyên tử, bảo vệ cập nhật đồng thời, trả lỗi khi ghi thất bại.
- [x] 10. Đăng ký: bảo vệ kiểm tra hạn mức trong giao dịch.
- [x] 11. Hiệu năng: giảm truy vấn từng thành viên, tránh SMTP chặn event loop.
- [x] 12. Cài đặt: bổ sung các thư viện thực sự đang dùng.
- [x] 13. Kiểm tra tổng hợp: cú pháp, quyền truy cập, luồng giao diện liên quan.

## Kết quả xác minh

- API từ chối truy cập chưa đăng nhập và cookie giả ở cổng 9035.
- Đã kiểm tra quyền Admin/Giảng viên/Sinh viên, bao gồm cấp lại mật khẩu và thiết lập.
- Đổi mật khẩu được đọc lại từ database trong giao dịch sau đó hoàn tác.
- Báo cáo đã duyệt trả 409 trước khi ghi dữ liệu.
- Bốn tiến trình cập nhật JSON giữ đủ 60 lượt cập nhật; lỗi ghi và file hỏng không làm mất dữ liệu cũ.
- Khóa đăng ký ngăn hai giao dịch chạy đồng thời trong vùng kiểm tra hạn mức.
- Trình đọc danh sách tải đủ trang và từ chối kết quả dở dang nếu trang sau bị lỗi.
- Các trang chính chạy trên localhost, danh sách đề tài/nhân sự có đủ dữ liệu trả về từ API.
- Không tạo hoặc chạy migration, không gửi email thật trong kiểm tra.

Giới hạn và công việc ngoài phạm vi được ghi tại `docs/audit-fixes.md`.

## Quy tắc xác minh

Dùng kiểm tra cô lập cho thao tác ghi và các yêu cầu đọc/không hợp lệ trên localhost.
Không cấp lại mật khẩu hoặc gửi email thật để thử nghiệm.
Chỉ đánh dấu hoàn thành khi đã có bằng chứng kiểm tra.
