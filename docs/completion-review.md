# Đối chiếu mức độ hoàn thành ĐATN

## Hiện trạng ngày 25/12/2026

Phần từ ngày 22–24/12 bên dưới là lịch sử rà soát, không dùng các mô tả lỗi
cũ làm trạng thái hiện tại. Xem [hiện trạng](remaining-review-2026-12-25.md),
[các sửa lỗi](audit-fixes.md) và [bộ bàn giao cập nhật](../handover/README.md).
Đã đồng bộ hướng dẫn `.agents`, vận hành, nguồn báo cáo/slide/sơ đồ và kịch
bản quay demo theo chức năng hiện tại. Các tệp xuất và manifest nằm trong
`handover/`; phần dưới giữ kết quả theo ngày, không sửa lại số đo lịch sử.
Đã xử lý API Post/upload ngoài quyền, ép đổi mật khẩu backend, MFA tự chọn/
trang OTP, lịch sử đầy đủ, mốc file/link/nộp lại, cảnh báo gia hạn và ca HĐ
qua ngày. Groq đã async/thả DB trước chờ, che dữ liệu theo mẫu; SMTP bỏ
credential cứng. Tổng quan p95 175,49 ms qua N=100 local; bộ mở rộng 9/9 đạt.
Vẫn chờ nhãn GVHD độc lập (0/70 ca), nghiệm thu tải đông người, import/export,
phục hồi máy sạch và rà nội dung học thuật. Không kết luận hoàn thành 100%.


## Authenticator tự chọn — 24/12/2026

Đã triển khai **ảnh đại diện → Bảo mật hai lớp** cho từng người tự bật/tắt,
QR xác nhận, OTP khi đăng nhập và mã dự phòng một lần. Không bắt buộc mọi
tài khoản, không tự bật cho dữ liệu thật. Kiểm tra backend riêng đạt **8/8**
(7 ca cũ và MFA bổ sung tạm thời), gồm 42 lượt HTTP, chống dùng lại đồng thời
và luồng Chromium bật/đăng nhập/tắt. Chi tiết, giới hạn phiên đang mở và cấu
hình sao lưu khóa tại [Authenticator](authenticator.md).

## Bổ sung tải tài liệu G1–G3 từ máy — 24/12/2026

Đã hỗ trợ chọn tệp từ máy hoặc dán link khi nộp tài liệu mốc; tệp tối đa
25 MB, giữ đầy đủ phiên bản và kiểm tra quyền SV/GVHD/Admin khi tải.
Thư mục binary riêng phải được sao lưu cùng DB. Không thay đổi ORM/migration.
Kiểm tra mới nhất đạt **8/8 ca** (7 nghiệp vụ hiện có và ca upload bổ sung
tạm thời), gồm kiểm tra Chromium nộp/lưu/tải lại và byte tệp cho SV/GVHD.
Dữ liệu/tệp thử đã dọn, settings gốc không đổi; xem
[tài liệu upload](milestone-files.md) và [kết quả](../tests/results/business_current.json).

Rà soát ngày 22/12/2026. Kết luận: **đã có các phân hệ lõi, chưa đủ căn cứ
để xác nhận hoàn thành toàn bộ đề cương và hồ sơ nghiệm thu**. Trạng thái
`completed` trong từng kế hoạch chỉ áp dụng cho phạm vi kế hoạch đó.

Phần rà soát gốc ngày 22/12 không sửa nghiệp vụ. Các cập nhật 23/12 bên dưới
ghi rõ phần mã, kiểm thử và tài liệu đã hoàn thiện theo yêu cầu tiếp theo.
Không sửa DOCX đề cương gốc hoặc chạy migration; không coi benchmark cũ là
kết quả đo lại ở thời điểm hiện tại.

## Nguồn đối chiếu

- Đề cương gốc: `D:\1771020234_Nguyen_Huong_Giang_De_Cuong_DATN.docx`, đặc
  biệt mục 3–8, 10 và 12. Đọc văn bản cả đoạn và bảng trong `word/document.xml`.
- [.agents/business-flows.md](../.agents/business-flows.md),
  [docs/audit-fixes.md](audit-fixes.md), [docs/chat.md](chat.md),
  [docs/groq.md](groq.md), hai kế hoạch trong `plans/` và `README.md`.
- Hai báo cáo benchmark, `results/similarity_summary.json`,
  `results/latency_summary.json` và CSV độ trễ trong `benchmarks/`.
- Đối chiếu trực tiếp các controller đăng nhập/phân quyền, đề tài, báo cáo
  tuần, bảo vệ, chat/Groq và các view/router trong `staticv3`.
- `docs/cam_ai_integration.md` là thiết kế Camera/SOP/SLA khác với bốn trụ
  cột trong đề cương ĐATN. Không dùng tài liệu đó để tự thêm yêu cầu Camera
  vào phạm vi nghiệm thu ĐATN này. Các Markdown của thư viện/vendor hoặc
  tệp tài nguyên không phải đặc tả sản phẩm.

## Ma trận yêu cầu và triển khai

| Yêu cầu | Bằng chứng triển khai | Đánh giá |
| --- | --- | --- |
| Công nghệ Python/Sanic/Gatco, PostgreSQL/Redis, GonrinJS/RequireJS | `application/server.py`, model/controller, `staticv3/app` | Có, phù hợp đề cương |
| Bốn nhóm người dùng và phân quyền | `access_control.py`, `api_auth.py`, vai trò động PB/HĐ trong `api_defense.py`, router | Có triển khai; 3 bài kiểm tra được chạy lại, chưa phải nghiệm thu toàn bộ phân quyền |
| Đợt, SV/GV, đăng ký/phân công, import/export | `api_auth.py`, `api_employee.py`, `api_registration.py`, `api_project.py`, Settings/Members/Projects | Có phân hệ; chưa chạy lại mọi ca import/export trong đợt rà soát này |
| Chống trùng tiếng Việt TF-IDF/Cosine | `api_similarity.py`, Projects/Approval, bộ benchmark | Có thuật toán/API/UI; mục tiêu cảnh báo >=90% chưa được chứng minh đầy đủ, xem R3 |
| Báo cáo tuần, minh chứng, màu cảnh báo, hạn và gia hạn | `api_weekly_report.py`, Weekly/Review | Đã bỏ giới hạn lịch sử, kiểm tra 47 phiên bản; xem R2 |
| Mốc đề cương → giữa kỳ → nộp quyển | `api_milestone.py`, `#milestones`, hồ sơ bảo vệ | Đã bổ sung và kiểm tra nộp/duyệt/hạn/gia hạn/phiên bản, bắt buộc đủ 3 mốc trước xét bảo vệ; xem R7 |
| Trao đổi hai chiều và lịch sử tài liệu | Báo cáo/nhận xét, lịch họp/RSVP/biên bản, ticket, chat riêng/nhóm | Đã bổ sung lịch sử hồ sơ cuối kỳ, kiểm tra 18 bản; không phục hồi dữ liệu cũ đã mất |
| Phản biện/HĐ, Rubric động, chấm kín, khóa điểm và Excel/PDF | `api_defense.py`, Defense/Settings, phiếu cá nhân và snapshot Rubric | Đã đồng bộ ca HĐ với phiếu cá nhân, chạy 5/5 ở hai cấu hình Rubric; xem R5 |
| Chat mở rộng | `api_chat.py`, ChatView: menu ⋯, nhóm, số chưa đọc, nổi/thu nhỏ, thông tin dọc, lưu trữ/xóa riêng/TXT, popup xác nhận | Có trong mã nguồn; chứng cứ kiểm tra trước đó nằm ở `docs/chat.md`; không phải mọi thay đổi giao diện gần nhất đều đã chạy lại toàn bộ E2E |
| Groq | `chat_assistant.py`, cấu hình backend, lịch sử AI riêng | Đã xác minh gọi thật; chính sách dữ liệu văn bản tự do còn cần hoàn thiện, xem R1/R4 |
| Sản phẩm bàn giao mục 7 DOCX | `handover/README.md` và các tệp xuất/nguồn | Đã xây dựng báo cáo 5 chương, ERD/kiến trúc/luồng, 15 slide, video demo và hướng dẫn; xem R8 và manifest |

## Những điểm cần hoàn thiện

Cập nhật 23/12 sau rà soát: đã kiểm tra Groq thật HTTP 200 và qua API chat
bằng tài khoản tổng hợp HTTP 201 (`provider=groq`), nên giới hạn thiếu key tại
R4 bên dưới là trạng thái lịch sử. Đã sửa câu hỏi tư vấn đề tài bị trả mẫu tên
đề tài; lịch sử gửi ngoài loại cặp trả số liệu nội bộ và che định danh đã biết.
Đây là giảm thiểu một phần R1, chưa bảo đảm phát hiện mọi dữ liệu nhạy cảm
trong nội dung nhập tự do. Các mục còn lại chưa được sửa trong cập nhật này.

### R1 — Ưu tiên cao: dữ liệu định danh có thể đi vào Groq

**Yêu cầu:** Mục 12 DOCX cam kết không đưa dữ liệu định danh cá nhân hoặc
khóa bí mật vào công cụ AI bên ngoài.

**Hiện trạng:** `api_chat.py:493` lấy tối đa 12 tin trong lịch sử AI và
`api_chat.py:502` chuyển nguyên nội dung, chỉ cắt độ dài. `chat_assistant.py:57`
đưa lịch sử đó vào payload Groq. Các câu trả lời dữ liệu thật có thể chứa
tên SV/GVHD và đề tài; việc câu hỏi hiện tại thuộc dữ liệu thật được trả local
không loại được dữ liệu của lượt trước khỏi lịch sử gửi ra ngoài.

**Xác minh:** dùng phản hồi HTTP giả lập với chuỗi định danh tổng hợp
`TEST-STUDENT-0001`; chuỗi vẫn có trong payload. Không gửi HTTP thật hoặc dữ
liệu người dùng thật ra ngoài. Tại lúc rà soát, key Groq chưa cấu hình, nên
đây là rủi ro khi bật tích hợp, không phải bằng chứng đã có rò rỉ thực tế.

**Cần làm:** xác định và thực thi chính sách tối thiểu hóa/ẩn danh ở phía
backend, loại các phản hồi dữ liệu cá nhân khỏi ngữ cảnh ngoài và kiểm tra
cả nội dung người dùng nhập trước khi bật Groq cho dữ liệu thật. Chỉ loại tên
người gửi hoặc rút ngắn chuỗi chưa đáp ứng cam kết này.

### R2 — Ưu tiên cao: Audit Trail chưa giữ đầy đủ lịch sử nộp

**Cập nhật 23/12:** Đã bỏ giới hạn lịch sử báo cáo tuần/gia hạn, thêm khóa
giao dịch chống mất phiên bản khi gửi đồng thời và lựa chọn xem từng bản cũ
ở Duyệt Báo cáo. Đã kiểm tra giữ đủ 47 phiên bản, 25 lượt gia hạn; chi tiết
trong `docs/audit-fixes.md`. Không tự khôi phục các bản đã bị cắt trước đó.
Lần sửa báo cáo tuần ban đầu chưa thay đổi lịch sử hồ sơ cuối kỳ. Đợt bàn
giao tiếp theo đã xử lý như cập nhật dưới đây. Các đoạn phát hiện cũ được
giữ để đối chiếu:

Cập nhật bàn giao 23/12: đã lưu `submission_revisions` cho hồ sơ cuối kỳ,
gồm quyển/slide/link, ghi chú, người/thời điểm nộp và quyết định ở bản trước.
G1–G3 giữ snapshot tài liệu/nhận xét và sự kiện gia hạn. Test 07 giữ đủ 18
phiên bản hồ sơ; xem `handover/huong-dan-van-hanh.md`. Các bản bị ghi đè trước
đây không thể tự phục hồi. Nhận định chưa có lịch sử bên dưới là lịch sử rà soát.

`api_weekly_report.py:610` cắt `revisions` còn 15 phần tử gần nhất. Vì vậy
báo cáo nộp/sửa nhiều hơn 15 phiên bản không còn toàn bộ phiên bản trong API
lịch sử/so sánh hiện tại, trong khi `.agents/business-flows.md` mô tả lưu đủ.

Có `ActivityLog`, nhưng snapshot nộp ở `api_weekly_report.py:701` chỉ là một
phần trường và không chứa đầy đủ snapshot phiên bản như video/đánh giá/thời
điểm. Không thể coi đây là cơ chế thay thế đầy đủ cho phiên bản bị cắt.

Ngoài ra, `api_defense.py:890` cập nhật các tham chiếu hồ sơ cuối kỳ tại chỗ;
chưa thấy danh sách phiên bản nộp tương đương `revisions` cho toàn bộ tài liệu.
Cần phân biệt lịch sử chấm điểm đã có với lịch sử mọi bản tài liệu đã nộp.

**Cần làm:** lưu bền vững toàn bộ phiên bản cần kiểm toán, có phân trang và
thao tác xem lại; bổ sung kiểm tra vượt 15 phiên bản. Không tự sửa file test
trong lượt rà soát này.

### R3 — Đã cải thiện và thử K15; chưa nghiệm thu độc lập tiêu chí >=90%

Cập nhật 23/12: thuật toán v2 giữ ngưỡng 35/60, sửa chuẩn hóa khái niệm, từ
nghiệp vụ, phạt bigram mới và xếp hạng. Đã tạo 70 ca trên kho 8 đề tài K15,
không thêm dữ liệu giả vào đợt thật. 20 ca bổ sung sau khi chốt thuật toán đạt
đúng nhóm Top-3 và >=35% ở 9/10 ca trùng; 0/10 ca khác bị cảnh báo. Nhãn chưa
được GVHD xác nhận, chỉ có 5 nhóm nghiệp vụ; không suy diễn sang toàn kho.
7 kiểm thử hồi quy qua; HTTP lẻ/hàng loạt khớp ở 8 đề tài K15, 100 yêu cầu
không lỗi, p95 199,96 ms. Bộ phát triển cũ tăng lên 22/24 đúng đích vượt
ngưỡng nhưng có 1/5 ca âm tạm thời bị cảnh báo. Xem giới hạn, ca bỏ sót và
phiếu duyệt nhãn tại [báo cáo K15](../benchmarks/K15_SIMILARITY_REPORT.md).

Đối chiếu mục 8.1 DOCX với kết quả lịch sử ngày 17/12 (trước bản sửa v2):

| Phép đo | Kết quả đã lưu |
| --- | --- |
| Tìm đúng đích trong Top-3, chưa xét ngưỡng | 23/24 = 95,83% |
| Truy vấn có bất kỳ cảnh báo nào tại ngưỡng 35% | 19/24 = 79,17% |
| Đúng đích Top-3 đồng thời đích vượt ngưỡng 35% | 17/24 = 70,83% |

Không dùng chỉ số đầu để khẳng định đã đạt yêu cầu “nhóm cảnh báo top 3” nếu
nghiệm thu có xét màu/ngưỡng cảnh báo. Nhãn hiện có 24 truy vấn dương và 5
truy vấn âm tạm thời, chưa được thẩm định độc lập. Kho 424 đề tài thật cộng
3 đề tài tổng hợp đủ quy mô kho, nhưng quy mô kho không thay thế chất lượng
nhãn và phép đánh giá.

**Cần làm:** thống nhất phép đo nghiệm thu với GVHD, xác nhận nhãn trùng/giao
thoa/khác biệt, tách dữ liệu hiệu chỉnh và đánh giá, rồi đánh giá lại. Không
chỉ hạ ngưỡng để làm đẹp kết quả trên chính bộ đang báo cáo.

### R4 — Đã xác minh Groq; phần dưới là phát hiện lịch sử

Cập nhật 23/12: đã xác minh HTTP 200 trực tiếp và HTTP 201 qua chat API bằng
tài khoản tổng hợp (`provider=groq`). Không dùng kết quả này để đóng R1.
Các dòng dưới ghi hiện trạng trước khi cấu hình key:

Kiểm tra cấu hình đang nạp cho kết quả `GROQ_API_KEY configured: False`.
Model mặc định là `openai/gpt-oss-20b`. Kiểm tra giả lập trước đó không chứng
minh key/model/hạn mức và chất lượng trả lời thật trên tài khoản Groq.

**Cần làm:** xử lý R1, cấu hình key ở backend, thử câu hỏi thật và kiểm tra
lại dữ liệu gửi đi. Không yêu cầu gửi key qua nội dung chat.

### R5 — Đã đồng bộ và lưu bộ kiểm thử HĐ trong repo, 23/12

Đã thay ca 04 bằng ba phiếu cá nhân, đầy đủ Rubric, chỉ tổng hợp khi đủ người,
chấm kín, ghi đồng thời, lịch sử, snapshot cấu hình, Excel/PDF và công bố/khóa/
mở khóa có lý do. Giữ kiểm tra xung đột GVHD/GVPB và các ca 01/02/03/05.

Đã chạy lại **5/5 đạt ở cấu hình hiện tại sao chép và 5/5 ở Rubric thay thế**;
cả hai có thay cấu hình sau khi bắt đầu chấm để kiểm tra snapshot không đổi.
Không gửi email thật, settings gốc không đổi, fixture được kiểm tra đã dọn.
Xem [phạm vi, giới hạn và lệnh tái lập](council-testing.md). Đây là minh chứng
mới cho mã hiện tại; không dùng số “5/5” lịch sử ngày 15/12 thay thế kết quả này.

Sau bổ sung mốc/lịch sử hồ sơ trong đợt bàn giao, suite tăng lên 7 ca và đã
chạy **7/7 ở cả hai cấu hình**, JSON kết quả liên kết trong tài liệu kiểm thử.

### R6 — Hiệu năng: có số đo cũ đạt và chưa đạt, chưa đo lại hiện tại

Tính lại từ CSV đã lưu, mỗi endpoint có N=100:

| Endpoint | p95 |
| --- | --- |
| Kiểm tra tương đồng | 120,29 ms |
| Danh sách báo cáo tuần | 68,70 ms |
| `/api/v1/datn/overview` | 1.793,84 ms |

Hai API đầu đạt ngưỡng 1 giây ở lần đo cũ. Overview vượt ngưỡng nếu áp dụng
SLA đó cho màn hình tổng hợp tiến độ. Đây không phải bằng chứng mọi thao tác
lọc đều chậm hoặc mọi tiêu chí hiệu năng đều thất bại. Cần đo lại đường đi
thao tác thực tế và đúng bộ dữ liệu sau khi chốt phiên bản nghiệm thu.

### R7 — Đã bổ sung và kiểm tra luồng mốc G1–G3, 23/12

API `api_milestone.py` và màn `#milestones` đã triển khai lịch mở/hạn theo đợt,
nộp lại giữ phiên bản/nhận xét, duyệt của GVHD, gia hạn có lý do và kiểm tra
revision. Theo lựa chọn người dùng, không có bỏ qua mốc cho Admin: G1/G2/G3
đều phải đạt trước khi xét đủ điều kiện bảo vệ. G4 dùng luồng Hội đồng hiện có.
Không tự tạo phê duyệt hồi tố cho hồ sơ cũ. Test 06/07 xác minh điều kiện,
phân quyền, ngoài hạn, gia hạn, sai phiên bản và lịch sử hồ sơ. Bộ nghiệp vụ
hiện có 7 ca, chạy 7/7 ở cả cấu hình hiện tại sao chép và Rubric thay thế.

Phát hiện ban đầu trước cập nhật:

Đề cương yêu cầu quản lý các mốc đề cương, kiểm tra giữa kỳ, nộp quyển và
phiên bản tài liệu. Hiện có nhãn giai đoạn trong tuần, khóa hạn báo cáo và hồ
sơ bảo vệ cuối kỳ. Trong các controller/view đã rà soát chưa tìm thấy đầy đủ
luồng riêng để tạo/cấu hình, nộp, ký duyệt và lưu phiên bản ở từng cổng G1–G4.

Đây là mục **chưa xác minh đầy đủ**, không kết luận toàn bộ quản lý mốc đều
chưa có. Cần demo đầu-cuối từng mốc; nếu chưa được bao phủ thì bổ sung hoặc
thống nhất lại phạm vi triển khai với GVHD.

### R8 — Đã xây dựng bộ bàn giao trong repo, 23/12

Đã kiểm tra tệp Word/PPTX, đủ 5 chương trong PDF 19 trang, 15 trang slide và
video H.264 123,76 giây giải mã được. Checksum và danh sách tệp ở
[manifest.json](../handover/manifest.json); đây là kiểm tra kỹ thuật tệp,
không phải biên bản nghiệm thu học thuật.

Bộ bàn giao tập trung tại [handover/README.md](../handover/README.md): báo cáo
5 chương có nguồn Markdown và bản Word/PDF; ERD vật lý/quan hệ logic cùng sơ
đồ kiến trúc/luồng ở SVG/PNG/Mermaid; 15 slide có ghi chú trình bày ở PPTX/PDF;
video MP4 thao tác app thật bằng tài khoản tổng hợp, phụ đề và kịch bản; hướng
dẫn cài đặt/vận hành và ma trận yêu cầu. Script xuất/kiểm tra ở `tools/handover/`.

Không kèm API key, env hoặc bản dump người dùng thật. Video không có lời thu
âm, có chú thích; một số bước chuẩn bị phân công/phiếu phụ dùng API nghiệp vụ,
kịch bản ghi rõ phạm vi. Không bịa kết quả khảo sát/thẩm định hoặc xác nhận
nghiệm thu. Tác giả/GVHD còn cần rà soát theo biểu mẫu Khoa và ký hồ sơ chính thức.
Các hạn chế R1/R3/R6 và quy trình chuyển DB sang máy mới vẫn được nêu trong
báo cáo, không đánh dấu đã giải quyết chỉ vì có tài liệu xuất.

Phát hiện ban đầu trước khi xây bộ bàn giao:

Chưa tìm thấy trong repo các sản phẩm bàn giao mục 7: quyển báo cáo ĐATN
5 chương hoàn chỉnh, ERD/sơ đồ nghiệp vụ xuất bản, slide bảo vệ và video demo
đầu-cuối. Hai DOCX trong Downloads/Documents mang tên sinh viên là báo cáo
thực tập Enovestor, không dùng thay quyển báo cáo ĐATN này. Có thể các sản
phẩm nằm ở nơi khác; chưa kết luận chúng không tồn tại.

README hiện có nội dung hạ tầng cũ và chưa phải một hướng dẫn cài đặt/vận
hành ĐATN đầy đủ theo từng vai trò. `docs/audit-fixes.md:42` còn đoạn cũ ghi
phản biện/HĐ là phạm vi tiếp theo, trong khi phần cập nhật bên dưới đã mô tả
triển khai. `.agents/business-flows.md` cũng chưa cập nhật luồng chat/Groq
và whitelist chat. Cần đồng bộ tài liệu, phân biệt kết quả cũ/mới và trạng
thái “có mã nguồn”/“đã kiểm thử”/“đã nghiệm thu”.

## Kiểm tra thực hiện trong lượt này

- Đọc và đối chiếu nội dung DOCX gốc với Markdown và các nhánh mã nguồn nêu
  trên; không chỉnh sửa DOCX hoặc logic sản phẩm.
- Kiểm tra cấu hình Groq bằng giá trị boolean, không in API key.
- Tái hiện việc chuyển định danh tổng hợp vào payload bằng mock; 0 HTTP
  thật tới Groq, không dùng dữ liệu cá nhân thật.
- Tính lại p95 từ CSV cũ; không chạy lại benchmark hoặc ghi đè kết quả cũ.
- Chạy lại ba ca hiện có: `test_01_unauthenticated_blocked`,
  `test_02_rbac_privilege_isolation`,
  `test_05_rubric_formula_boundaries_and_historical_invariance`: **3/3 đạt**.
  Bộ test tự tạo/dọn các bản ghi thử; không coi đây là chạy toàn bộ E2E.
- Không chạy lại tất cả ca deadline/HĐ/import/export, không gửi email thử,
  không đánh giá tải đồng thời trên quy mô một học kỳ và không kiểm định
  chất lượng câu trả lời Groq thật.

## Các việc còn cần nghiệm thu sau đợt bàn giao

1. R1: hoàn thiện chính sách dữ liệu văn bản tự do gửi AI ngoài.
2. R3: GVHD thẩm định nhãn, chốt phép đo và đánh giá độc lập chống trùng.
3. R6: tối ưu/đo lại overview và thử tải phù hợp môi trường nghiệm thu.
4. Kiểm chứng import/export toàn đợt, mọi dòng/bố cục PDF và phục hồi trên máy nhận.
5. Tác giả/GVHD rà soát nội dung, chuẩn hóa biểu mẫu và ký hồ sơ chính thức.

Chat/nhóm/Groq là phần mở rộng hữu ích; không thay thế các điều kiện nghiệm
thu bốn phân hệ lõi và sản phẩm bàn giao đã ghi trong đề cương.

## Rà lại chat ngày 23/12/2026 sau chỉnh sửa theo giao diện mẫu

Đã sửa 8 lỗi về giới hạn chọn tin, Escape/focus/bàn phím, yêu cầu danh sách
cũ, thử lại thanh ghim sau lỗi mạng và cuộn lịch sử khi đóng menu. Chromium
đạt 20/20 ca với API mô phỏng; backend thử riêng đạt 32 yêu cầu HTTP chat
thật; 7/7 ca nghiệp vụ hiện có tiếp tục đạt. Lượt chạy cuối gồm ca chat bổ
sung tạm thời, tổng 8/8, dữ liệu/tệp thử đã dọn và cấu hình gốc giữ nguyên.
Xem phạm vi chi tiết và giới hạn tại [docs/chat.md](chat.md), kết quả suite
tại [business_current.json](../tests/results/business_current.json).

Đây là rà soát phần chat và hồi quy nghiệp vụ; không thay đổi kết luận hoặc
thay thế các việc còn cần nghiệm thu ở mục trên.

Cập nhật tiếp theo trong ngày: trả lời tin nhắn dùng thanh xem trước có nút
hủy và liên kết tin gốc lưu trong tags, thay cho chèn văn bản `>` vào ô nhập.
Kiểm tra sau thay đổi: Chromium **24/24**, API chat thật **47 yêu cầu**, suite
nghiệp vụ/chat **8/8**; kiểm tra cả nội dung nguồn bị ẩn/thu hồi và gửi chống lặp.
Không thay đổi ORM hoặc chạy migration. Chi tiết ở tài liệu chat nêu trên.

## Giao diện tiến trình mốc ngày 23/12/2026

Tham khảo bố cục `SignatureView` và `tpl/signatures.html` trong
`D:\enocloud\repo\staticv2\js\app\enovestorapp\manage_investor\subscription`
để thay ba card mốc bằng tiến trình G1 → G2 → G3 có đường nối, trạng thái và
số mốc đã đạt. Chọn từng mốc để xem tài liệu, nhận xét, thao tác và lịch sử ở
phần chi tiết bên dưới; tự chọn mốc đầu tiên chưa đạt khi đổi đề tài. Màn hình
nhỏ dùng tiến trình dọc. Không chỉnh sửa repo tham khảo, backend hay dữ liệu.

Kiểm tra Chromium **11/11 ca đạt** với API mô phỏng: chưa cấu hình, trạng thái
hỗn hợp/hoàn tất, chọn mốc, nộp/duyệt và payload revision, quyền SV/GV/admin,
lịch sử/gia hạn, escape nội dung và chặn URL không an toàn, đổi đề tài, phạm vi
rỗng và bố cục 320–1600 px. Kiểm tra cú pháp JavaScript đạt. Đây là thay đổi
hiển thị của một đề tài, chưa phải bảng tổng hợp nhiều đề tài và không phải
lượt chạy lại bộ kiểm thử API nghiệp vụ.

## Sửa trạng thái lịch cá nhân sinh viên ngày 23/12/2026

Lịch trước đây lấy cả danh mục đề tài công khai để tính mẫu số của sinh viên,
nên hiển thị `1/256 nộp` và báo đỏ dù đề tài của người đang đăng nhập đã nộp.
CalendarView nay lấy đăng ký đã duyệt qua overview, đối chiếu phân công theo
employee_id và dữ liệu công việc/báo cáo trong quyền tài khoản trước khi tính
lịch cá nhân. Không lấy trạng thái hoàn thành của đề tài làm bằng chứng đã
nộp mọi báo cáo tuần. Bổ sung nhận diện báo cáo chỉ có minh chứng video.

Trạng thái sinh viên: đã đạt → xanh; đã nộp/chờ duyệt hoặc cần bổ sung → đang
xử lý; chỉ thiếu bài và quá hạn mới đỏ. Bỏ số liệu tổng toàn đợt trong nhãn cá
nhân; cách tổng hợp của GV/admin giữ nguyên. Không thay đổi backend hay dữ liệu.

Chromium **10/10 ca đạt** với API mô phỏng: danh mục 256 đề tài nhưng chỉ một
đề tài được phân công, bài đã đạt/chờ duyệt/quá hạn/chưa nộp/cần sửa, chỉ video,
đăng ký hoặc phân công trực tiếp, chưa có đề tài, phạm vi GV/admin và ba chế độ
lịch tuần/tháng/danh sách. Kiểm tra cú pháp JavaScript đạt.

## Chuyển lịch mốc sang Cài đặt ngày 23/12/2026

Admin cấu hình tại **Cài đặt → Lịch mốc G1–G3 theo đợt**, chọn đợt ở bảng đợt
hoặc sidebar, nhập sáu ngày và lý do, bấm **Lưu lịch mốc**. **Lưu tất cả thiết
lập** cũng lưu lịch mốc nếu có chỉnh sửa. Bỏ nút cấu hình và form lịch khỏi
trang Mốc đồ án; trang này tiếp tục dùng lịch chung và nhắc vị trí thiết lập mới.

API cấu hình bổ sung GET/POST theo `term_id`, chỉ cho Admin, không cần đề tài
đại diện. Dùng lại Post cấu hình, revision, lịch sử thay đổi và kiểm tra ngày
hiện có; lịch đã lưu không bị di chuyển hoặc tạo lại. POST theo `project_id`
cũ tiếp tục tương thích. Không thay đổi ORM hoặc chạy migration.

Chromium phần Cài đặt **10/10 ca đạt** với API mô phỏng: tải/lưu theo đợt,
thiếu ngày, thứ tự ngày, xung đột revision, đổi đợt và phản hồi cũ, không chọn
đợt, lưu tất cả, bố cục và rời trang. Backend thử riêng đạt **8/8 ca**, gồm 7
ca nghiệp vụ hiện có và một ca API theo đợt bổ sung: quyền Admin, ngày không
hợp lệ, lưu/đọc lại, stale revision và phản ánh lịch trên đề tài. Cấu hình gốc
không đổi, dữ liệu thử đã dọn; xem `tests/results/business_current.json`.
