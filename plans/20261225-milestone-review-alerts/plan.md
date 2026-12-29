# Cảnh báo mốc G1–G3 trong danh sách Duyệt báo cáo

- [x] Tóm tắt mốc theo lô, cùng phạm vi quyền weekly-reports, không xuất hồ sơ.
- [x] Gộp hạn/gia hạn và trạng thái vào màu/filter/nhãn danh sách.
- [x] Không tính pending review là lỗi chưa nộp; giữ cảnh báo tuần nếu nặng hơn.
- [x] 8 ca tính màu, helper mô phỏng, Chromium filter/nhãn và 7/7 ca lõi đạt.
- [x] Đọc trước dữ liệu K15 để hướng dẫn kiểm tra, không ghi dữ liệu thật.
- [x] Khởi động lại local, cache frontend 6.27 và cập nhật hướng dẫn.

K15 hiện có DATN-K15-04/05 cần bổ sung G3 quá hạn. Người dùng tự kiểm tra tại
K15 → Duyệt báo cáo → Đỏ; cần quyền Admin/GVHD tương ứng. Các file kiểm tra
workspace nằm ngoài repo, không thay bộ test chuẩn nếu chưa được yêu cầu.
Đây là kiểm tra local, không coi là nghiệm thu GVHD hoặc thử tải đông người.
