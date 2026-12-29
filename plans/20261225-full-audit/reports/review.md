# Rà soát ĐATN — 25/12/2026

**Cập nhật sau rà soát, 25/12:** đã xử lý phát hiện **1, 2 và 3** theo yêu cầu
người dùng: khóa đường Post/Bảng tin tới báo cáo nội bộ và kiểm tra quyền,
quan hệ đề tài khi upload. Kiểm tra 93 lượt HTTP và suite 8/8 đạt; xem
[chi tiết sửa](../../../docs/audit-fixes.md). Phát hiện 3 được sửa bằng guard
trạng thái mật khẩu từ DB: 72 lượt HTTP và Chromium đạt; OTP và quyền cũ đã
kiểm tra hồi quy. Cập nhật tiếp: phát hiện 4 đã bổ sung bộ che dữ liệu Groq
(còn giới hạn nhận diện theo mẫu); phát hiện 5 đã xóa credential khỏi source,
worker dùng cấu hình SMTP chung. Kiểm tra riêng 43 ca và bộ lõi/chat 8/8 đạt;
chủ tài khoản vẫn cần thay credential cũ. Phát hiện 6–7 đã sửa bằng HTTP async
không giữ DB khi chờ và truy vấn tổng quan theo lô; p95 tổng quan sau sửa
175,49 ms qua 100 lượt, 9/9 kiểm tra nghiệp vụ/chat đạt. Xem
[báo cáo hiệu năng](../../20261225-ai-overview-performance/report.md).
Phát hiện 8–11 chưa được đóng.
Phần bên dưới giữ bằng chứng tại thời điểm phát hiện.

Ứng dụng quản lý đợt, đề tài, báo cáo, mốc G1–G3, bảo vệ và trao đổi SV–GVHD.
Phạm vi đánh giá là một đợt cấp Khoa có hàng trăm đề tài, nhiều người cùng dùng
và backend hai worker. **Chưa đủ điều kiện kết luận toàn bộ hệ thống đã ổn.**

Đã đối chiếu đề cương DOCX gốc (147 đoạn, gồm nội dung trong ba bảng), hướng
dẫn workspace/repo, `.agents/AGENTS.md`, đặc tả nghiệp vụ, tài liệu trong
`docs/`, bộ bàn giao và các đường đi mã có rủi ro cao. Không đọc từng dòng
thư viện/vendor hoặc coi tất cả 74 skill là yêu cầu chức năng của sản phẩm.
Lượt này tạo báo cáo và bằng chứng; không sửa mã ứng dụng hay dữ liệu thật.

## Phần đã kiểm tra đạt

| Phạm vi | Kết quả chạy lại |
|---|---|
| Nghiệp vụ lõi | 7/7 với cấu hình hiện tại; 7/7 với Rubric thay thế |
| Authenticator tự chọn | 8/8 gồm bảy ca lõi và ca MFA; 68 lượt HTTP cùng kiểm tra chống dùng lại đồng thời |
| Giao diện MFA/OTP | Chromium đạt menu bảo mật, QR, bật/tắt, trang OTP riêng, mã dự phòng, desktop/mobile |
| Cảnh báo trùng K15 | 7/7 kiểm tra hồi quy; bộ challenge vẫn 9/10 ca trùng đúng nhóm và vượt ngưỡng, 0/10 ca khác bị cảnh báo |
| `/ai` tại hội thoại đang mở | Chromium đạt Enter/Gửi/Tab, giữ người nhận/bản nháp, chặn gửi kèm tệp mà không làm mất tệp, mobile 390px |
| Ctrl/Cmd+K | Chromium đạt chuyển focus, chọn/thay nội dung, bộ gõ IME và không giành focus popup |
| Cú pháp | 131 tệp Python và 30 tệp JavaScript ứng dụng staticv3: không lỗi cú pháp |
| Bộ bàn giao | 30/30 tệp khớp checksum; Word/PPTX ZIP hợp lệ; PDF báo cáo 19 trang có đủ 5 chương; slide 15 trang/15 slide |

Bộ nghiệp vụ có kiểm tra giữ phiên bản, hạn/gia hạn, ba mốc trước bảo vệ,
chấm kín, phiếu từng thành viên HĐ, snapshot Rubric, công bố/khóa và ô điểm
Excel so với phép tính độc lập. Kết quả đạt chỉ xác nhận những nhánh này,
không thay cho kiểm tra mọi API cũ đang còn mở.

## Cần sửa trước khi dùng rộng rãi

### 1. Sinh viên đọc được báo cáo tuần của người khác qua API Post cũ — cao

- **Vị trí:** `application/controllers/api_pinboard.py:30`, `:98`.
- **Vấn đề:** API báo cáo tuần kiểm tra phạm vi đề tài, nhưng GET của API Post
  chung chỉ chặn các nhóm bảo vệ/chat. Bản ghi `DATN_WEEKLY_REPORT` chưa được
  bảo vệ tương tự. Phiên sinh viên không được phân công vẫn nhận HTTP 200 và
  nội dung mục tiêu của một báo cáo tổng hợp thuộc sinh viên khác.
- **Cách sửa nhỏ nhất:** chặn bản ghi nghiệp vụ tuần khỏi API Post chung,
  hoặc áp dụng đúng quyền của API chuyên trách cho cả list/single. Rà cùng
  quy tắc với các category nội bộ khác trước khi kết luận đã khóa hết.
- **Nếu bỏ qua:** quyền xem ở màn hình báo cáo có thể bị đi vòng qua API cũ.
  Thử PUT của sinh viên đã bị chặn 403; không kết luận sinh viên sửa được điểm.

### 2. API đính kèm công việc thiếu kiểm tra người được phân công — cao

- **Vị trí:** `application/controllers/upload.py:57`, cùng họ route ở `:100`, `:144`.
- **Vấn đề:** route công việc chỉ kiểm tra Task và Project tồn tại, không
  kiểm tra quyền đề tài của người gọi hoặc Task thuộc Project trên URL. Thử
  bằng sinh viên không liên quan vẫn HTTP 200 và ghi được metadata vào Task.
  Dịch vụ lưu tệp được thay bằng stub trong backend thử, không gửi tệp ra MinIO.
- **Cách sửa:** dùng guard quyền đề tài hiện có, đối chiếu quan hệ của đối
  tượng đích và áp dụng cùng quy tắc cho task comment/expense claim nếu giữ route.
- **Nếu bỏ qua:** người đã đăng nhập có thể gắn tệp vào công việc ngoài quyền.

### 3. Bắt buộc đổi mật khẩu mới chỉ chặn ở giao diện — cao

- **Vị trí:** `staticv3/app/router.js:18`, `application/controllers/api_auth.py:209`,
  `application/controllers/helpers/access_control.py:17`.
- **Vấn đề:** tài khoản có `must_change_password=True` vẫn được tạo phiên đủ
  quyền. Router ép mở trang đổi mật khẩu, nhưng API chỉ xét ID/vai trò.
  Ca tổng hợp nhận cờ yêu cầu đổi mật khẩu rồi vẫn đọc API báo cáo thành công 200.
- **Cách sửa:** phía backend chỉ cho các API phục vụ đổi mật khẩu/phiên và
  thoát khi đang bắt buộc đổi; không chỉ dựa vào điều hướng frontend.
- **Nếu bỏ qua:** người dùng có thể tiếp tục gọi nghiệp vụ bằng mật khẩu cấp
  ban đầu hoặc đã hết hạn. Đây là vấn đề khác với OTP: bước OTP đã kiểm tra đạt.

### 4. Bộ che thông tin gửi Groq chưa đáp ứng cam kết trong đề cương — cao

- **Vị trí:** `application/controllers/chat_assistant.py:56`.
- **Vấn đề:** đã che định danh đã biết, email và key Groq, nhưng số điện thoại
  và MSSV tự nhập không thuộc danh bạ vẫn đi nguyên vào payload. Đã xác minh
  bằng chuỗi tổng hợp và HTTP giả lập, không gửi dữ liệu thử ra nhà cung cấp.
  Mục 12 DOCX cam kết không đưa dữ liệu định danh/bí mật vào AI ngoài.
- **Cách sửa:** xác định chính sách dữ liệu được phép gửi, kiểm soát trước khi
  gọi provider và có kiểm tra chống lọt dữ liệu. Không coi vài biểu thức che
  chuỗi là bảo đảm nhận diện mọi thông tin cá nhân.
- **Nếu bỏ qua:** câu hỏi tự do có thể mang thông tin cá nhân sang dịch vụ ngoài.
  `/ai` hiện không tự chuyển lịch sử chat chung hay số liệu tài khoản sang AI;
  phần đó đã được tách, nhưng không giải quyết hết dữ liệu người dùng tự nhập.

### 5. Còn thông tin đăng nhập dịch vụ ghi trực tiếp trong mã cũ — cao khi chia sẻ repo

- **Vị trí:** `application/worker/send_mail.py:91`, hàm `send_mail_aws`.
- **Vấn đề:** AST xác nhận lời gọi SMTP login có cả hai đối số là chuỗi cố
  định. Không chép các giá trị vào báo cáo, không thử đăng nhập và không xác
  nhận chúng còn hiệu lực. Có tham chiếu từ mã worker, nên không tự kết luận
  đây là đoạn không còn được dùng để xóa ngay.
- **Cách sửa:** bỏ credential khỏi source, nạp qua cấu hình; chủ tài khoản
  xác minh và thay/vô hiệu hóa giá trị từng được đưa vào mã nếu cần.
- **Nếu bỏ qua:** chia sẻ mã nguồn tiếp tục phát tán thông tin xác thực cũ.

## Cần hoàn thiện tiếp

### 6. Groq chờ đồng bộ, làm các yêu cầu khác trên cùng worker phải chờ — vừa

- **Vị trí:** `api_chat.py:248`, `:278`, `:701`; `chat_assistant.py:90`.
- **Vấn đề:** handler async gọi trực tiếp hàm đồng bộ có `requests.post`,
  timeout kết nối 5 giây/chờ đọc 30 giây. Trong lúc đó còn giữ giao dịch và
  khóa hội thoại. Giả lập provider chờ 250 ms làm tác vụ hẹn 10 ms phải đợi
  khoảng 253,5 ms trên cùng vòng xử lý; không gọi Groq thật.
- **Cách sửa:** dùng I/O bất đồng bộ hoặc tách công việc chờ provider khỏi
  vòng xử lý, đồng thời thiết kế lại giao dịch/chống trùng. Không đưa nguyên
  phiên SQLAlchemy dùng chung vào thread để che triệu chứng.
- **Nếu bỏ qua:** vài lượt hỏi AI cùng lúc có thể làm người khác thấy hệ thống chậm.

### 7. API tổng quan vẫn vượt một giây ở lượt đo hiện tại — vừa

Chạy lại script benchmark có sẵn, 100 lượt tuần tự mỗi endpoint, không lỗi HTTP:

| Endpoint | p95 mới |
|---|---:|
| Kiểm tra trùng | 125,86 ms |
| Danh sách báo cáo tuần | 105,56 ms |
| Tổng quan `/datn/overview` | **1.736,33 ms** |

- **Vị trí:** `application/controllers/api_registration.py`, hàm
  `datn_registration_overview` (đọc toàn bộ Employee/Project và tổng hợp quan hệ).
- **Cách sửa:** đo số truy vấn/thời gian từng phần, thu hẹp dữ liệu theo vai
  trò/đợt và tổng hợp theo lô trước khi bổ sung cache.
- **Nếu bỏ qua:** tổng quan/chọn dữ liệu phụ thuộc API này vẫn chậm. Đây là
  đo local trong lúc rà soát, không phải máy benchmark cô lập hoặc bài tải
  đồng thời. Không suy diễn similarity/báo cáo tuần cũng trượt SLA.

### 8. Tiêu chí chống trùng ≥90% chưa được nghiệm thu độc lập — vừa

- **Vị trí:** `benchmarks/data/k15_similarity_cases.json`,
  `benchmarks/K15_SIMILARITY_REPORT.md`.
- **Vấn đề:** kết quả chạy lại giữ 9/10 ở phần challenge nhưng chỉ dựa trên
  8 đề tài/5 nhóm, nhãn do trợ lý soạn. Ca giao thoa và một ca trùng vẫn có
  điểm dưới ngưỡng; chưa có nhãn GVHD xác nhận.
- **Cách hoàn thiện:** xác nhận nhãn, bổ sung nhóm nghiệp vụ và đánh giá trên
  tập độc lập đã chốt, giữ cả ca sai; không hạ ngưỡng chỉ để báo số đẹp.
- **Nếu bỏ qua:** có số thử nội bộ tốt nhưng chưa đủ bằng chứng cho mục 8.1 DOCX.

### 9. AGENTS còn yêu cầu đến tài nguyên không có trong dự án — vừa

- **Vị trí:** `.agents/AGENTS.md:49`, `:116`, `:143`.
- **Vấn đề:** có đủ 74 skill trong danh mục đã cài, nhưng không có
  `gonrinjs-frontend`, các reference của `find-skills`, `cook`, `docs`,
  `ck-code-review` mà hướng dẫn vẫn dẫn tới. Còn đường dẫn workspace
  `d:\enocloud\repo` và ví dụ màn hình quản lý giường bệnh không thuộc app này.
- **Cách hoàn thiện:** đồng bộ quy tắc với GonrinJS/staticv3 thật, dẫn đến
  tài nguyên tồn tại, đánh dấu rõ phần tham khảo theo vai trò; giữ thứ tự ưu
  tiên chỉ dẫn và không áp dụng toàn bộ skill cùng lúc.
- **Nếu bỏ qua:** agent sau dễ dừng vì skill thiếu hoặc áp dụng nhầm kiến trúc.
  Người dùng đã cho phép theo mẫu hiện có khi thiếu skill frontend; lượt rà
  này không lấy vấn đề đó làm lý do ngừng việc hay xin lại quyền.

### 10. Hướng dẫn bàn giao chưa theo kịp các thay đổi giao diện — vừa

- **Vị trí:** `handover/huong-dan-van-hanh.md:40`, `:58`, `:63`;
  `.agents/business-flows.md:125`; `docs/groq.md`; phần trợ lý trong `docs/chat.md`.
- **Vấn đề:** còn chỉ Admin mở lịch mốc tại trang Mốc đồ án (đã chuyển vào
  Cài đặt), chỉ SV nhập kết quả/note (đã bỏ), chỉ xem lịch sử hồ sơ cuối kỳ
  ở panel đã xóa. Đặc tả xác thực chưa mô tả MFA tự chọn/trang OTP; một số
  đoạn còn nói chat người thật hoàn toàn không được gửi AI, thiếu ngoại lệ
  câu hỏi `/ai` do người dùng chủ động gửi trong hội thoại.
- **Cách hoàn thiện:** cập nhật hướng dẫn, ảnh/video và nguồn báo cáo trước
  lần xuất bộ bàn giao mới; ghi rõ phần lịch sử kiểm tra thay vì coi là hiện trạng.
- **Nếu bỏ qua:** người nhận đọc tài liệu nhưng không tìm thấy đúng nút/chức năng.
  Checksum khớp chỉ chứng minh tệp chưa đổi, không chứng minh nội dung còn cập nhật.

### 11. Một phần kiểm tra mới chỉ tái chạy được nhờ script ngoài repo — vừa

- **Vị trí:** `tests/run_business_checks.py`, `docs/authenticator.md`, `docs/chat.md`.
- **Vấn đề:** bảy ca lõi được lưu trong repo, nhưng các ca bổ sung cho MFA,
  upload, chat và một số kiểm tra Chromium nằm ở thư mục tạm/công cụ local.
  JSON hiện tại ghi được 8 ca khi chèn ca MFA lúc chạy; hash nguồn test lõi
  không mô tả đầy đủ mã của ca được chèn thêm.
- **Cách hoàn thiện:** đóng gói các kiểm tra cần giữ cùng hướng dẫn và dấu
  vết phiên bản phù hợp; không coi kết quả từ mã tạm là bộ regression đầy đủ
  cho máy mới. Lượt này không thêm/sửa test trong repo theo quy tắc dự án.
- **Nếu bỏ qua:** người nhận chỉ chạy lệnh chuẩn có thể không kiểm tra lại
  được những chức năng vừa thêm, dù đã kiểm tra được trên máy hiện tại.

## Giới hạn và tính trung thực của lượt rà

Bằng chứng đã lưu cùng báo cáo:
[cú pháp/checksum](static-checks.json), [ca tái hiện bằng dữ liệu tổng hợp](behavior-checks.json),
[nghiệp vụ và MFA](business-current-with-mfa.json), [Rubric thay thế](business-alternate.json),
[độ trễ](latency-summary.json), [300 mẫu thời gian](latency-n100.csv).

- Không đổi các quyết định người dùng: MFA từng người tự bật, Groq, GonrinJS,
  G1–G3 trước bảo vệ, dữ liệu demo K15/K17 đã được yêu cầu tạo/duyệt.
- Dữ liệu demo và ngày nộp được điều chỉnh theo yêu cầu không phải chứng cứ
  sinh viên thật đã nộp hay GVHD thật đã thẩm định; không dùng để nghiệm thu
  độc lập chất lượng phát hiện trùng.
- Kiểm tra đọc/ghi ngoài quyền chỉ dùng fixture; mock dịch vụ lưu tệp và
  provider. Không gửi email hoặc gọi Groq thật. Settings gốc giữ nguyên,
  fixture lõi còn 0 sau dọn.
- Loại bỏ giả thuyết sai sau khi thử: PUT báo cáo qua Post của sinh viên trả
  403. Lượt dò ban đầu kỳ vọng 200 nên assertion thất bại; sau khi phân biệt
  quyền đọc/ghi, chỉ giữ phát hiện quyền đọc đã xác minh. Không sửa mã để làm
  ca dò thành công. Kiểm tra Ctrl+K cũ cũng cần đổi số cache kỳ vọng 6.08 sang
  phiên bản thật 6.22; các kiểm tra hành vi sau đó đều đạt.
- Chưa kiểm tra mọi tổ hợp import Excel, SMTP/MinIO thật, mất điện khi ghi
  tệp, khôi phục trên máy sạch, tải đông người, toàn bộ giao diện từng vai trò
  và bố cục mọi trang PDF. Video khớp checksum; chưa giải mã lại trong lượt này.
- Không đánh giá mọi dependency/vendor, không thử hiệu lực credential cũ,
  không kết luận mọi dữ liệu nhạy cảm tự nhập đều đã được phát hiện.

**Thứ tự xử lý:** khóa hai đường API ngoài quyền (1–2), hoàn thiện xác thực
và kiểm soát dữ liệu/credential (3–5), rồi hiệu năng (6–7), bằng chứng nghiệm
thu và hướng dẫn/tái lập (8–11). Chưa phát hành kết luận “hoàn thành 100%”.
