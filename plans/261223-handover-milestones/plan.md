# Hoàn thiện mốc và bàn giao — 23/12/2026

Yêu cầu: rà lại DOCX/Markdown, hoàn thiện luồng từng mốc và hồ sơ bàn giao
(báo cáo 5 chương, ERD, slide, video demo) có thể dùng được.

1. Đối chiếu đề cương gốc, yêu cầu G1/G2/G3/G4 và các controller/view hiện có.
2. Bổ sung nộp/duyệt/gia hạn/lịch sử từng mốc còn thiếu; xác minh điều kiện
   bảo vệ. Lưu lịch sử hồ sơ cuối kỳ, không suy diễn trạng thái dữ liệu cũ.
3. Kiểm tra phân quyền/hạn/chuỗi mốc/phiên bản và hồi quy Hội đồng/báo cáo.
4. Soạn báo cáo 5 chương, ERD đúng ORM + quan hệ JSONB, hướng dẫn vận hành,
   ma trận yêu cầu, slide và quay demo bằng tài khoản tổng hợp.
5. Xuất tài liệu sử dụng được, kiểm tra tệp và cập nhật completion-review.

Giới hạn: không migration, không commit/push/deploy; không đưa env/key hoặc
dữ liệu người dùng thật vào bộ bàn giao/video; không bịa kết quả khảo sát,
thẩm định GVHD, số đo hoặc xác nhận nghiệm thu. Skill frontend thiếu đã được
người dùng cho phép dùng mẫu staticv3 hiện có ở các lượt trước.

Trạng thái: đã triển khai G1/G2/G3, lịch theo đợt, phiên bản/nhận xét/gia hạn
và lịch sử hồ sơ cuối kỳ. Người dùng chọn bắt buộc đủ 3 mốc, không bỏ qua
cho Admin. 7/7 ca qua ở hai cấu hình; quay được luồng bốn nhóm vai trò bằng
tài khoản tổng hợp. Hoàn thành Word/PDF 5 chương (PDF 19 trang), 15 slide
PPTX/PDF, ERD/kiến trúc/luồng, video H.264 123,76 giây, hướng dẫn và ma trận.
Đã kiểm tra tệp/giải mã video và xuất manifest SHA-256; fixture đã dọn,
settings thật giữ nguyên; backend 9035 đã tải mã mới. Các giới hạn giữ rõ
trong ma trận, không tự coi đã đạt nhãn chống trùng độc lập hoặc SLA toàn hệ thống.
