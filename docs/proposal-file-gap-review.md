# Đối chiếu đúng DOCX người dùng chỉ định — 25/12/2026

Nguồn: `docs/1771020234_Nguyen_Huong_Giang_De_Cuong_DATN (1).docx`.
Đã đọc toàn bộ `word/document.xml`: 147 đoạn, gồm nội dung trong 3 bảng.
Đối chiếu mã hiện tại và bằng chứng đã lưu; lượt này chỉ rà, không sửa app,
không gọi Groq/SMTP hoặc thay dữ liệu K15/K17. Không coi việc có mã là mọi
trường hợp nghiệp vụ đều đã được nghiệm thu.

## Chức năng còn chưa khớp hoàn toàn

**Cập nhật sau yêu cầu bổ sung:** phần cảnh báo hợp nhất mô tả bên dưới đã
được triển khai. Duyệt báo cáo/weekly-reports có trạng thái G1–G3 theo quyền,
lọc Đỏ và hiện lý do trễ mốc; chờ duyệt hiện Vàng, gia hạn được tính. Kiểm tra
8 ca màu, Chromium và bộ lõi 7/7 đạt. Mô tả dưới giữ bối cảnh trước sửa;
xem [chi tiết](audit-fixes.md). Các thiếu sót sản phẩm/nghiệm thu khác vẫn mở.

**Cảnh báo Đỏ/Vàng/Xanh chưa tổng hợp trượt mốc cứng G1–G3.**

Mục 5.1 nêu đỏ khi bỏ báo cáo liên tiếp hoặc trượt mốc cứng. Hiện
`staticv3/app/review/ReviewView.js`, `getProjectMetrics` tính màu từ báo cáo
tuần, hạn/gia hạn, minh chứng và yêu cầu bổ sung; luồng tải danh sách không
lấy trạng thái G1–G3. Ví dụ đã nộp đủ tuần nhưng G1 quá hạn chưa được nộp thì
không có căn cứ để hàm màu này chuyển đỏ do G1. Màn Mốc có trạng thái riêng
và cổng bảo vệ đã chặn thiếu mốc; phần thiếu là **cảnh báo hợp nhất để GVHD
lọc một lần**, không phải chưa xây mốc.

Ngoài ra mã hiện tại đỏ khi bất kỳ tuần nào chưa nộp quá hạn, còn mục 5.1
diễn đạt “bỏ báo cáo liên tiếp”; mục 4.2/8.2 lại nói chưa báo cáo/quá hạn nói
chung. Cần chốt quy tắc đỏ/vàng theo số tuần và mức trễ, tránh tự đặt ngưỡng
nghiệp vụ rồi khẳng định đúng đề cương. Lỗi gia hạn vẫn đỏ trước đây đã sửa.

## Sản phẩm hoặc bằng chứng còn cần hoàn thiện

| Mục DOCX | Hiện có | Phần còn lại |
|---|---|---|
| 7 — Kịch bản/demo có sinh viên chậm và đề tài trùng | Video mới 107,72 giây quay mốc/nộp lại/HĐ/công bố | Chưa có cảnh cảnh báo trùng và lọc sinh viên chậm trong `handover/demo/kich-ban.md`/video. Cần bổ sung hai tình huống, không phải thêm phân hệ mới. Kế hoạch mục 9 dự kiến video 90 giây; hiện dài hơn khoảng 18 giây. |
| 8.1 — Top-3 ≥90% cặp trùng nghiệp vụ | K15 tự soạn có 9/10 ca dương challenge đạt; phiếu độc lập snapshot 424 đề tài | Hiện 0/70 ca GVHD duyệt. Chưa có xác nhận độc lập, Precision/Recall chính thức và biên bản thật. Không lấy thử kỹ thuật công cụ làm kết quả chất lượng thuật toán. |
| 3.2, 5.1, 7 — Khảo sát, biểu mẫu Khoa và báo cáo | Có Word/PDF 5 chương, ERD, slide, hướng dẫn | Chưa có bằng chứng đầy đủ về khảo sát thực địa/GVHD duyệt biểu mẫu và bản báo cáo đáp ứng mẫu Khoa. Không viết thêm kết quả khảo sát giả. |
| 5.1, 6 — Kiểm thử từ import tới bảng điểm | Có import/export và bảy ca lõi, các ca mở rộng riêng | Chưa có bài nghiệm thu xuyên suốt import cả đợt 100–300 đề tài → phân công → báo cáo/mốc → chấm → xuất, kèm mọi ca Excel lỗi và đối chiếu biểu mẫu PDF. |
| 7 — Kho mã GitHub và cài đặt | Source local, hướng dẫn, bộ xuất và manifest | Chưa xác minh kho GitHub bàn giao cuối/cài mới/phục hồi trên máy nhận. Git/deploy do người dùng phụ trách; không tự push. |
| 12 — Không đưa định danh/bí mật ra AI ngoài | Đã che dữ liệu theo mẫu, tách trả lời nội bộ và chờ Groq async | Không chứng minh che tuyệt đối mọi văn bản tự do/mã hóa. Cần chính sách dữ liệu và nghiệm thu riêng nếu giữ cam kết tuyệt đối; không coi regex là bảo đảm tuyệt đối. |

## Các phần đã có, không tính là thiếu

- Quản lý đợt, SV/GV, đăng ký/phân công, kiểm tra trùng tên/mô tả với kho
  cùng đợt và khóa trước; điểm tương đồng không tự kết luận trùng.
- Báo cáo tuần có minh chứng, lọc màu, khóa hạn/gia hạn, lưu đầy đủ phiên bản.
- G1 Đề cương → G2 Giữa kỳ → G3 Nộp quyển, file/link, nộp lại khi được phép,
  duyệt/nhận xét và lịch sử; đủ ba mốc trước xét bảo vệ.
- Trao đổi hai chiều, chat riêng/nhóm, `/ai`, tệp/ảnh/link, tìm tin; lịch họp,
  RSVP, biên bản và thắc mắc. Authenticator tự chọn/OTP riêng là phần mở rộng.
- Phân công PB/HĐ, phiếu thành viên, Rubric động/snapshot, cảnh báo lệch điểm,
  chấm kín, khóa/công bố và Excel/PDF. API phân quyền và ép đổi mật khẩu đã sửa.
- Bộ bàn giao đã xuất lại: báo cáo 20 trang/5 chương, 15 slide và demo; không
  còn đúng khi nói các sản phẩm này hoàn toàn chưa được xây dựng.
- Tiêu chí 8.5 đã có đo N=100 local: p95 similarity 123,45 ms, báo cáo 89,42 ms,
  tổng quan 175,49 ms trên kho hiện có 426 đề tài; chưa phải thử tải đông người.

Mục thời gian “07 ngày hoàn thiện sau bảo vệ” nằm ở lộ trình, chưa xác định
thành yêu cầu một module hậu bảo vệ riêng trong bốn luồng MVP; không tự tính
đây là tính năng bắt buộc còn thiếu. Đạo văn toàn văn Internet, học phí và
tích hợp xét nợ môn tự động được DOCX loại khỏi phạm vi, không cần thêm để
đủ đề cương. Groq/chat nâng cao/MFA cũng không thay bốn tiêu chí nghiệp vụ lõi.

**Ưu tiên:** cảnh báo trượt mốc hợp nhất → bổ sung hai cảnh demo → nhận nhãn/
biên bản GVHD → nghiệm thu toàn đợt và máy bàn giao. Không cần tự mở rộng
thêm chức năng ngoài phạm vi chỉ để tăng số lượng tính năng.
