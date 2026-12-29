# Kế hoạch xử lý hiệu năng

- [x] Đo lại hiện trạng HTTP và tái hiện chặn vòng xử lý AI.
- [x] Gom truy vấn tổng quan; so sánh dữ liệu cũ/mới ở mọi đợt cho ba vai trò.
- [x] Tách chuẩn bị payload, chờ HTTP async và kiểm tra/ghi DB; giữ quyền,
  idempotency, che dữ liệu và nguyên tử cặp hỏi/đáp.
- [x] Chạy hồi quy, thử gửi đồng thời, đổi quyền giữa lượt, timeout/hủy/lỗi lease.
- [x] Đo HTTP sau sửa N=100, lưu báo cáo và giới hạn đo.
- [x] Khởi động lại backend local và kiểm tra sẵn sàng.

Chi tiết/bằng chứng: [report.md](report.md). Không đổi model/provider, schema,
frontend, cấu hình tài khoản hoặc dữ liệu demo K15/K17.
