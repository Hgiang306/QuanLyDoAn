---
title: "Chat riêng giữa sinh viên và giảng viên hướng dẫn"
description: "Xây mới trong staticv3, sử dụng phiên đăng nhập và quan hệ hướng dẫn hiện có."
status: completed
created: 2026-12-22
---

- [x] API: danh bạ đúng quan hệ hướng dẫn, nhắn hai chiều, lịch sử phân trang, xác nhận đã đọc.
- [x] Lưu bằng Post theo mẫu các module ĐATN, mỗi tin là một bản ghi; bảo vệ khỏi API Post/Bảng tin dùng chung. Không đổi schema hoặc chạy migration.
- [x] Giao diện Gonrin.View/RequireJS trong staticv3; thêm menu SV/GVHD và quản lý polling theo trạng thái hiển thị.
- [x] Kiểm tra API và giao diện bằng dữ liệu thử riêng; xác minh phân quyền, retry và thứ tự tin.
- [x] Giao diện chat gọn hơn, cửa sổ nổi/mở rộng/thu nhỏ giữ bản nháp; số chưa đọc tại menu và nút mở nhanh trên các trang khác.
- [x] Trợ lý ĐATN theo luồng truy xuất kiến thức của dự án tham khảo: câu hỏi gợi ý, hướng dẫn theo vai trò, ngữ cảnh và cấu hình thật, lịch sử AI riêng từng tài khoản.
- [x] Câu hỏi đã nộp đủ báo cáo đọc dữ liệu đề tài thực tế; phân biệt bài đã nộp/đã duyệt, tuần đang mở/quá hạn/chưa đến kỳ và gia hạn.
- [x] SV và GVHD tạo nhóm cùng quan hệ hướng dẫn; chọn thành viên, nhắn chung, xem danh sách, số chưa đọc riêng và kiểm tra gửi đồng thời/desktop/mobile.
- [x] Thông tin hội thoại, lưu trữ/khôi phục riêng từng tài khoản, xóa phía mình theo mốc tin đã tải và tải toàn bộ lịch sử còn quyền xem dạng TXT.
- [x] Tích hợp Groq qua biến môi trường, ngữ cảnh chỉ từ hội thoại AI hiện tại; dữ liệu cá nhân trả trực tiếp, xử lý lỗi và giữ bản nháp. Ngày 23/12 đã gọi Groq thật và xác minh câu hỏi tư vấn đề tài qua API chat bằng tài khoản tổng hợp.

Phạm vi: chat văn bản từng cặp SV–GVHD và nhóm 3–50 người cùng GVHD, gồm cả đăng ký hướng dẫn được duyệt chưa có đề tài. Kiểm tra quan hệ hướng dẫn hiện hành khi truy cập. Trợ lý ĐATN riêng từng tài khoản dùng kho hướng dẫn và dữ liệu được phép xem, kết nối Groq khi có key backend. Chưa có tệp đính kèm hoặc streaming AI.

Người dùng cho phép theo cấu trúc staticv3 khi skill frontend được tham chiếu trong .agents/AGENTS.md không có trong bản checkout.

Chi tiết hợp đồng và bằng chứng kiểm tra: [docs/chat.md](../../docs/chat.md).
