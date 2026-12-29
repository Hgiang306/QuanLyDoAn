# Những việc còn lại sau rà soát ngày 25/12/2026

**Cập nhật sau sửa:** hai lỗi mới ở mục 1–2 bên dưới đã được xử lý theo yêu
cầu người dùng: cảnh báo theo hạn gia hạn và chặn lịch Hội đồng vượt ngày.
Mô tả bên dưới giữ tình huống trước sửa để đối chiếu;
xem [chi tiết sửa và kiểm tra](audit-fixes.md). Các vấn đề còn lại chưa được
đóng bởi lần sửa này.

**Cập nhật tiếp:** đã bổ sung che dữ liệu Groq theo mẫu và bỏ SMTP credential
trong mã cũ, chuyển worker sang cấu hình `EMAIL_*` dùng chung; 43 ca riêng và
8/8 nghiệp vụ/chat inline đạt. Giới hạn nhận diện dữ liệu tự do và việc chủ
tài khoản thay credential cũ vẫn cần lưu ý; không tuyên bố hoàn thành toàn bộ
cam kết mục 12 chỉ bằng bộ lọc theo mẫu.

**Cập nhật hiệu năng:** đã chuyển chờ Groq sang async, bỏ giữ giao dịch DB
khi chờ và gom truy vấn tổng quan theo lô. HTTP tổng quan p95 sau sửa 175,49 ms
qua 100 lượt; bộ kiểm tra 9/9 đạt. Xem
[báo cáo hiệu năng](../plans/20261225-ai-overview-performance/report.md).

Đối chiếu đề cương gốc `D:\1771020234_Nguyen_Huong_Giang_De_Cuong_DATN.docx`
(147 đoạn, 3 bảng), quy tắc `.agents`, đặc tả nghiệp vụ, mã ứng dụng và kết quả
kiểm thử đã lưu. Đây là báo cáo hiện trạng sau các sửa lỗi phân quyền, mật khẩu
và ô giờ Hội đồng; không sửa ứng dụng hoặc dữ liệu thật trong lượt rà này.

## Hai lỗi mới đã tái hiện

### 1. Còn gia hạn báo cáo tuần nhưng danh sách vẫn cảnh báo đỏ

- Vị trí: `staticv3/app/review/ReviewView.js:342`, hàm `getProjectMetrics`.
- Thử một tuần chưa nộp, hạn gốc hôm qua, đã gia hạn đến ngày mai. Hàm vẫn trả
  `trafficLight=red`, `overdueWeeks=[1]`. Cùng View đọc được gia hạn còn hiệu lực
  qua `getWeekExtension` và có nhãn mở gia hạn trong `renderExtensionBar`.
- Nguyên nhân: tính màu chỉ dùng hạn gốc và giờ máy khách, chưa xét hạn được
  gia hạn. Việc này ảnh hưởng tiêu chí 8.2 DOCX: phân loại chính xác để can thiệp.
- Cần thống nhất hạn hiệu lực/giờ máy chủ giữa cảnh báo, bộ lọc và cổng nộp.
- Bằng chứng: `.agent-tools/audit-20261225/recheck-ui.cjs` và `recheck-ui.json`
  ở thư mục workspace, ngoài mã nguồn ứng dụng. Chạy trực tiếp phương thức
  View bằng Node VM, không phải kiểm tra toàn màn hình trên trình duyệt.

### 2. Xếp ca bảo vệ qua nửa đêm nhưng vẫn giữ ngày cũ

- Vị trí: `application/controllers/api_defense.py:1248`,
  `_build_council_payload_and_slots`; đồng bộ ngày ở `_sync_council_slots_to_records`.
- Thử ngày 25/12/2026, bắt đầu 23:45, mỗi ca 30 phút, hai đề tài đủ điều kiện.
  Hàm chấp nhận và sinh `23:45–00:15`, `00:15–00:45`, ngày chung vẫn 25/12.
- `staticv3/app/scheduler/CalendarView.js` cũng lấy ngày chung này cho từng ca.
  Vì vậy ca sau 0 giờ có thể bị hiển thị sang đầu ngày cũ.
- Cần chặn lịch vượt ngày hoặc hỗ trợ ngày riêng cho từng ca xuyên ngày.
  Ô `type=time` mới chỉ kiểm tra giờ bắt đầu hợp lệ, chưa giải quyết tổng lịch.
- Bằng chứng: `.agent-tools/audit-20261225/recheck-council.py` và JSON cùng tên.
  Gọi hàm thật với truy vấn DB được thay bằng dữ liệu tổng hợp; không ghi DB.

## Trạng thái các vấn đề cũ

| Việc | Hiện trạng và ảnh hưởng |
|---|---|
| Kiểm soát dữ liệu gửi Groq | Đã bổ sung che điện thoại/MSSV, tên, địa chỉ có nhãn và nhiều dạng bí mật trên payload. Giới hạn nhận diện dữ liệu tự do vẫn được ghi trong `docs/groq.md`; chưa chứng nhận toàn bộ mục 12 DOCX. |
| Thông tin SMTP nằm trong source cũ | Đã xóa khỏi worker và dùng cấu hình chung. Chủ tài khoản vẫn cần thay/vô hiệu hóa credential cũ; không thử hiệu lực, không tự đổi tài khoản bên ngoài. |
| AI làm worker chờ | Đã chuyển aiohttp async, thả DB trước chờ và kiểm tra lại quyền trước lưu. Kiểm tra đồng thời, chống trùng, đổi quyền và lỗi đạt; thời gian trả lời thật vẫn phụ thuộc model/mạng/provider. |
| Tổng quan chậm | Đã bỏ truy vấn theo từng giảng viên/đề tài; sau sửa N=100: p95 tổng quan 175,49 ms, báo cáo tuần 89,42 ms và so trùng 123,45 ms. Đo local tuần tự, không thay cho thử tải đông người. |
| Bộ kiểm thử bàn giao | Bảy ca lõi có trong repo; nhiều ca mới MFA/chat/API/trình duyệt nằm ở công cụ local, chưa đóng gói thành bộ hồi quy để máy khác chạy đầy đủ. |

Xem bằng chứng và phạm vi chi tiết trong
[báo cáo lần đầu](../plans/20261225-full-audit/reports/review.md), mục 4–11.
Ba phát hiện đầu của báo cáo cũ đã sửa, không tính là lỗi đang mở.

## Đối chiếu tiêu chí nghiệm thu DOCX

| Yêu cầu | Mức đáp ứng hiện tại | Phần còn phải hoàn thiện/xác minh |
|---|---|---|
| 8.1 — Top-3 cảnh báo đúng ≥90% cặp trùng nghiệp vụ | Có thuật toán và đánh giá K15; đã bổ sung packet thẩm định độc lập trên 424 đề tài, phiếu 70 ca mới, khóa phiên bản/nhãn và tính đúng Precision/Recall | Gói mới đang chờ GVHD viết/duyệt nhãn và biên bản; kết quả 9/10 cũ vẫn tự soạn. Chưa đủ kết luận nghiệm thu ≥90%. Hướng dẫn tại `benchmarks/TEACHER_REVIEW.md`. |
| 8.2 — Đỏ/Vàng/Xanh chính xác, lọc một thao tác | Có màu và bộ lọc; lỗi gia hạn vẫn đỏ đã sửa, 8 ca kiểm tra riêng đạt | Rà tiếp tổng hợp cảnh báo cổng G1–G3: hiện màu danh sách báo cáo chủ yếu dựa báo cáo tuần, không tự chứng minh đã bao phủ mọi mốc. |
| 8.3 — Rubric động, Excel khớp 100% | Các ca công thức, Rubric thay thế và ô điểm xuất Excel đã đạt trong bộ lõi | Cần lưu biên bản nghiệm thu trên cấu hình Khoa và mẫu thực tế; không thay bằng nhận xét chung rằng mọi cấu hình đều đúng. |
| 8.4 — Khóa hạn/gia hạn, phân quyền chấm kín | Các ca lõi đạt; đã sửa ba lỗ hổng API/mật khẩu phát hiện trước | Chưa kiểm tra mọi route cũ/tổ hợp vai trò. Cần giữ bộ hồi quy đầy đủ khi bàn giao. |
| 8.5 — UI rõ, lọc/so trùng p95 ≤1s với N=100, kho 300 | Đã đo lại N=100 trên kho 426 đề tài hiện có; so trùng, báo cáo và tổng quan đều p95 dưới 1 giây | Có cấu hình máy và dữ liệu từng lượt; chưa có thử tải toàn hệ thống đông người hoặc nghiệm thu UI cuối cùng. |
| 12 — Không đưa dữ liệu định danh/bí mật vào AI ngoài | Đã hạn chế ngữ cảnh và mở rộng che dữ liệu theo mẫu, kiểm tra payload giả lập đạt | Bộ lọc không nhận diện mọi định danh/bí mật viết tự do hoặc mã hóa; cần dùng dữ liệu giả khi hỏi AI và đánh giá thêm trước nghiệm thu cam kết tuyệt đối. |

## Tài liệu, AGENTS và bộ bàn giao

**Cập nhật tài liệu 25/12:** đã thay hướng dẫn `.agents/AGENTS.md` bằng quy
tắc đúng workspace/staticv3; đồng bộ nghiệp vụ, hướng dẫn và nguồn báo cáo/
slide với MFA/OTP, mốc file/link/nộp lại, `/ai`, SMTP, bảo mật và số đo hiệu
năng hiện tại. Danh sách bên dưới là phát hiện lúc rà trước cập nhật; các
điều kiện cần nghiệm thu bằng người thật/máy sạch vẫn còn hiệu lực.

**Đã có:** báo cáo Word/PDF 5 chương, ERD, slide, video demo, hướng dẫn cài đặt
và sử dụng. Không còn đúng khi nói các sản phẩm này hoàn toàn chưa được làm.
Sau xuất lại tài liệu ngày 25/12: báo cáo đủ 5 chương, PDF 20 trang, slide
15 trang và video mới 107,72 giây đã giải mã kiểm tra; manifest tạo lại sau cùng.
Mọi tệp được kê checksum, không dùng checksum của bản cũ làm chứng cứ bản mới.

**Trạng thái tài liệu sau cập nhật:**

1. Hướng dẫn vận hành đã sửa vị trí lịch mốc, nộp file/link/nộp lại, bỏ mô tả
   panel hồ sơ cuối kỳ đã xóa; bổ sung MFA, OTP, /ai và SMTP.
2. `.agents/business-flows.md` đã bỏ giới hạn 15 phiên bản, cập nhật route,
   MFA, lịch mốc, AI async, quyền và vị trí xem dữ liệu đúng hiện tại.
3. `.agents/AGENTS.md` đã thay bằng quy tắc đúng workspace/GonrinJS/staticv3;
   bỏ chỉ dẫn giường bệnh/skill không tồn tại và ví dụ link mẫu. Giữ giới hạn
   Git, migration, dữ liệu, kiểm thử và yêu cầu không áp dụng mọi skill cùng lúc.
4. Nguồn báo cáo/slide/sơ đồ và kịch bản video đã cập nhật; bản xuất/manifest
   được kiểm tra trong bộ bàn giao. Nội dung học thuật và mẫu trình bày Khoa
   vẫn cần tác giả/GVHD rà soát trước nộp chính thức.
5. Xác minh cài mới/khôi phục trên máy sạch; kiểm tra SMTP, lưu tệp thực tế,
   các lỗi nhập Excel và tải đồng thời. Chưa xác nhận kho GitHub bàn giao cuối;
   thao tác Git/publish do người dùng thực hiện theo quy tắc dự án.

## Những phần đã sửa và không còn tính là thiếu

- API Post cũ đã chặn đọc báo cáo nội bộ ngoài luồng chuyên trách; upload kiểm tra
  quyền và quan hệ đối tượng. Bằng chứng lần sửa: 93 lượt HTTP đạt.
- Bắt đổi mật khẩu đã chặn ở backend, cả phiên đang mở; 72 lượt HTTP và giao diện
  đạt. MFA/OTP đã kiểm tra hồi quy, từng người tự bật theo yêu cầu.
- Lịch sử báo cáo đã bỏ giới hạn 15; G1–G3 có upload, phiên bản, nộp lại theo điều
  kiện và duyệt; đủ ba mốc mới xét điều kiện bảo vệ.
- Chat người thật/nhóm và `/ai` tại hội thoại hiện tại đã có kiểm tra hành vi.
- Chọn Chủ tịch/Thư ký đã tìm tên được; giờ bắt đầu đã là ô giờ và kiểm tra HH:MM.
- Bảy ca chuẩn có trong repo; bộ mở rộng local gần nhất đạt 9/9 gồm chat/
  concurrency. Hai ca biên đã có kiểm tra riêng sau sửa. Không xem hash của
  bảy ca chuẩn là mô tả đầy đủ các script mở rộng ngoài repo.

Ưu tiên tiếp: dữ liệu/credential → cảnh báo gia hạn và lịch qua ngày → hiệu năng
AI/tổng quan → bộ thực nghiệm độc lập và tài liệu bàn giao. Chưa có cơ sở xác
nhận hoàn thành 100%. Lượt rà này không gọi Groq thật, gửi email, sửa dữ liệu
K15/K17 hoặc kiểm tra toàn bộ dependency/vendor.
