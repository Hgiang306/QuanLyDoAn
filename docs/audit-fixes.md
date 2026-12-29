# Các sửa lỗi sau rà soát

## Báo cáo tổng hợp tính hạn gia hạn — 25/12/2026

`ReportView` đọc `extensions` kể cả tuần chỉ có placeholder chưa nộp; xét
quá hạn khi giờ máy chủ vượt `max(hạn gốc 23:59:59 GMT+7, extended_until)`.
Áp dụng vào phân loại tuần, số tuần chưa nộp quá hạn và sáu giai đoạn.
Đồng hồ dùng độ lệch từ `server_now`, ngày Việt Nam không phụ thuộc múi giờ
trình duyệt. Báo cáo chỉ chứa video cũng được nhận là đã nộp. Deadline riêng
của task vẫn theo task, gia hạn báo cáo không tự gia hạn công việc.

Backend dùng chung `_collect_progress_rows` đã áp dụng hạn gia hạn trong lần
sửa xuất theo màu phía dưới, nên lần này không thêm đường tính backend khác.
Kiểm tra lại chế độ tổng hợp mặc định qua endpoint Excel/PDF/overdue-students:
12 tuần chưa nộp nhưng còn gia hạn → 0 quá hạn; thu hồi → 12 quá hạn. Đọc ô
Excel cả hai sheet và trích văn bản PDF xác nhận số liệu; bài nộp trong gia
hạn không bị tính muộn. Chromium chạy múi giờ Mỹ kiểm tra mốc đúng hạn,
hết hạn, thu hồi, không rút ngắn hạn gốc, fallback extension trong report,
đồng hồ server và bộ dựng tổng hợp 12→11 tuần quá hạn đều đạt.
Không đổi dữ liệu/cấu hình K15/K17 hoặc gửi email. Cache giao diện 6.30.

## Xuất Excel theo màu Duyệt báo cáo — 25/12/2026

Backend `/export-progress` xử lý Đỏ/Vàng/Xanh và bộ lọc nhiều màu của cột
Hạn nộp; giữ giới hạn quyền và đợt. Nút xuất gửi bộ lọc cột đang dùng, kể cả
khi khác lựa chọn màu ở thanh công cụ. Hai sheet dùng cùng danh sách đã lọc.
Chế độ xuất từ Duyệt báo cáo tính màu theo tuần/mốc G1–G3, thiếu minh chứng,
bài cần sửa và hạn gia hạn; mốc pending không bị coi là trễ. Gia hạn tuần
cũng được áp dụng trong thống kê xuất dùng chung. Luồng báo cáo tổng hợp cũ
vẫn giữ cách tính hoàn thành của đề tài đã kết thúc; chế độ Duyệt báo cáo
không tự coi tuần chưa nộp là đã đạt chỉ vì đề tài kết thúc.

Kiểm tra tạm ngoài repo: 9 tình huống phân màu, chọn nhiều màu/ghi đè màu,
giao với Chờ duyệt, danh sách rỗng và đọc nội dung cả hai sheet XLSX đạt.
Đối chiếu read-only K15 qua hàm endpoint xuất thật và ReviewView thật trong
Chromium: Đỏ gồm DATN-K15-04/05; Vàng gồm DATN-418, DATN-K15-03; Xanh gồm
DATN-K15-01/02/06. Kiểm tra nút xuất gửi đúng tham số đạt. Không sửa dữ liệu
K15/K17, không gửi email. Cache giao diện 6.29.
Bộ nghiệp vụ hiện có 7/7 đạt; settings gốc giữ nguyên, fixture còn 0.

## Nhắc sinh viên trễ mốc — 25/12/2026

Nút Nhắc SV trễ hạn trong Duyệt báo cáo tính cả đề tài chỉ trễ G1/G2/G3,
không chỉ báo cáo tuần. Popup hiển thị lý do mốc trễ. Backend đọc lại trạng
thái/hạn hiệu lực mốc từ DB trong phạm vi đề tài được phép, không tin mã mốc
do client gửi; thông báo và email tự động chứa lý do Gx. Chuông của nhắc chỉ
trễ mốc mở Mốc đồ án; nhắc có tuần vẫn mở Báo cáo tuần. Khi đã được gia hạn,
đã duyệt hoặc đang chờ duyệt, không gán nhãn trễ mốc cũ. Lời nhắn tùy chỉnh
vẫn được giữ. Không thay quy tắc xuất Excel/tính quá hạn báo cáo tổng hợp
trong lần sửa này.

5 kiểm tra endpoint/mail mock đạt, Chromium đạt đếm 1→2 đề tài chỉ trễ mốc,
hai dòng popup và lý do G3; không bấm gửi thật. Bộ lõi 7/7 đạt, settings giữ
nguyên, fixture còn 0. Không gửi email hoặc sửa K15/K17. Backend/cache 6.28.
Thử trên K15 → Duyệt báo cáo → Đỏ: hiện hai đề tài thì nút Nhắc phải là (2).

## Gộp cảnh báo mốc vào Duyệt báo cáo — 25/12/2026

GET weekly-reports bổ sung `milestones` tối thiểu (code/name/status/deadline_ts)
theo cùng phạm vi đề tài người gọi, không gửi tài liệu/nhận xét/lịch sử mốc.
Truy vấn theo lô, không gọi API từng đề tài. Hạn hiệu lực lấy hạn mốc hoặc gia
hạn lớn hơn, múi giờ Việt Nam giống cổng nộp. Không có cấu hình không tự suy ra hạn.

ReviewView dùng cả báo cáo tuần và mốc: chưa nộp/cần bổ sung quá hạn → Đỏ,
nhãn “Trễ mốc G1/G2/G3”; đã đạt không cảnh báo dù hạn cũ đã qua. Đang chờ GVHD
duyệt → Vàng “Gx chờ duyệt”, không tự kết luận sinh viên trễ vì người duyệt
chưa xử lý. Còn gia hạn không tính quá hạn. Nếu đồng thời có lỗi báo cáo tuần
thì vẫn giữ cảnh báo mức cao hơn. Bộ lọc Đỏ/Vàng và Nộp muộn/Quá hạn dùng
cùng hàm tính, số lượng và nhãn nhất quán.

Kiểm tra: 8 ca màu/hạn, helper DB mô phỏng kiểm tra gia hạn/phạm vi rỗng và
payload tối thiểu; Chromium đạt render nhãn G3 và lọc Đỏ/Vàng; bộ lõi 7/7 đạt,
settings gốc giữ nguyên, fixture còn 0. Không thay dữ liệu K15/K17.
Backend local đã nạp frontend `6.27`. Script kiểm tra ở workspace
`.agent-tools/verify-gate-alerts.*`, `gate-alert-browser.cjs`.

Để thử: Ctrl+F5 → chọn K15 → Duyệt báo cáo → lọc Đỏ. Dữ liệu K15 đọc tại lần
sửa có DATN-K15-04/05 cần bổ sung G3 và quá hạn, nên có “Trễ mốc G3”. Chỉ
Admin hoặc GVHD được phân công mới thấy đúng các đề tài trong phạm vi mình.
Nếu đổi hạn/duyệt mốc trong tab khác, tải lại danh sách để nhận trạng thái mới.

## Quy trình nghiệm thu chống trùng — 25/12/2026

Đã thêm `benchmarks/review_similarity.py` để chốt phiên bản thuật toán,
ngưỡng, kho còn hiệu lực và phiếu 70 ca mới do GVHD tự viết/duyệt. Xuất Excel
không có điểm/thứ hạng/nhãn đề xuất; mã ca riêng mỗi packet tránh trộn nhầm
nhãn. Thiếu nhãn không tính điểm; đổi kho/thuật toán hoặc sửa nhãn sau khi xem
điểm bị từ chối. Tính riêng tỷ lệ đúng đích Top-3 vượt ngưỡng, Precision/
Recall theo cặp, cảnh báo nhầm, giao thoa và khoảng tin cậy; không nâng điểm
bằng cảnh báo sang đề tài không liên quan.

CLI chỉ chuẩn bị hồ sơ để người có thẩm quyền nghiệm thu, không tự xác minh
danh tính/chữ ký GVHD. Phiếu thật hiện vẫn trống, chưa có số liệu nghiệm thu
mới. Script K15 cũ cũng từ chối ghi đè phiếu đã có nhãn/người duyệt.
22 kiểm tra công cụ bằng dữ liệu giả và 7/7 hồi quy K15 đạt; không đổi thuật
toán/ngưỡng hoặc dữ liệu DB. Xem [hướng dẫn](../benchmarks/TEACHER_REVIEW.md).

## Hiệu năng AI và tổng quan — 25/12/2026

Tổng quan dùng quan hệ Project/Employee/ProjectEmployee đã tải theo lô để
đếm giảng viên, đề tài, sinh viên; không cache câu trả lời hoặc đổi trường
dữ liệu. So sánh 15 trường hợp vai trò/đợt với hàm cũ: dữ liệu tương đương,
truy vấn trường hợp Admin toàn bộ từ 660 xuống 3 (chưa tính guard xác thực).
HTTP local trước sửa N=20: p95 1.302,23 ms; sau sửa N=100: 175,49 ms.

Groq chuyển sang aiohttp async, tách chờ mạng khỏi ORM/khóa DB. Lease Redis
điều phối các lượt AI cùng hội thoại; đọc lại quyền/tài khoản và tin đang trả
lời trước lưu. Cùng client_id gửi đồng thời chỉ gọi provider một lần khi lượt
đầu thành công; lỗi không lưu nửa cặp. Tin người thật vẫn gửi trong lúc AI chờ.
Bộ che dữ liệu biên dịch danh sách định danh một lần mỗi lượt, ca 100 liên hệ/
12 tin lịch sử giảm chuẩn bị từ 269,95 xuống 62,40 ms (đo đơn, không phải p95).

9/9 nghiệp vụ/chat/concurrency, 13 ca provider/lease và 43 ca riêng tư/SMTP đạt.
Không gọi Groq thật hoặc đổi dữ liệu K15/K17. Độ trễ trả lời thực tế vẫn phụ
thuộc provider/model và mạng. Bằng chứng và giới hạn đo ở
[báo cáo hiệu năng](../plans/20261225-ai-overview-performance/report.md).

## Dữ liệu gửi Groq và SMTP trong source — 25/12/2026

`chat_assistant.redact_external_text` che dữ liệu trước khi gọi provider trên
câu hỏi, lịch sử AI, tên đề tài và nội dung hướng dẫn. Bổ sung điện thoại,
mã số/UUID, tên và các trường cá nhân có nhãn, URL, token/mật khẩu và các
dạng key phổ biến; che cả định danh không dấu đã biết, chuẩn hóa Unicode.
Nội dung hội thoại gốc không bị sửa. `/ai` chung vẫn chỉ gửi câu hỏi chủ động.
Giới hạn nhận diện theo mẫu và khả năng che dư được ghi rõ trong [Groq](groq.md).

`application/worker/send_mail.py` bỏ toàn bộ SMTP riêng, tài khoản/mật khẩu
ghi cứng và comment chứa credential, CC gắn sẵn cùng log toàn bộ nội dung mail.
Giữ hai hàm legacy cho caller cũ, chuyển sang `mail_helper.send_mail` dùng
`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_ACCOUNT`, `EMAIL_PASSWORD`. Default tài khoản
trong mail helper để trống; thiếu cấu hình không kết nối hoặc giả thành công.
Cổng 465 dùng SSL, các cổng STARTTLS dùng xác minh chứng chỉ TLS hiện có.

43 ca riêng đạt với provider/SMTP giả lập; bộ nghiệp vụ + chat inline 8/8 đạt,
không gửi email/Groq thật, settings không đổi và fixture còn 0. Không chép
credential cũ sang env. Chủ tài khoản cần thay/vô hiệu hóa thông tin SMTP từng
ghi trong source; xóa khỏi mã hiện tại không xóa các bản sao/lịch sử đã chia sẻ.

## Cảnh báo gia hạn và lịch Hội đồng qua ngày — 25/12/2026

Danh sách duyệt báo cáo dùng hạn hiệu lực là hạn lớn hơn giữa hạn tuần và
`extended_until`, cùng múi giờ Việt Nam như backend. Giờ hiển thị tiến triển
từ giờ server tại lần tải gần nhất, bù chênh lệch đồng hồ máy khách. Tuần còn
gia hạn không bị tính quá hạn; hết/thu hồi gia hạn thì cảnh báo trở lại. Bản
nộp trong hạn gia hạn không bị tính nộp muộn; thiếu minh chứng vẫn cảnh báo vàng.

API tạo và sửa Hội đồng dùng chung kiểm tra tổng lịch, từ chối ca kết thúc
từ 00:00 ngày sau, trả HTTP 400 với hướng dẫn chọn giờ sớm hơn hoặc chia
Hội đồng sang ngày khác. Không tạo ca quay về đầu ngày cũ. Không đổi lịch
đã lưu hoặc dữ liệu demo K15/K17. Frontend cache `6.26`.

Kiểm tra riêng bằng dữ liệu giả: 8 ca cảnh báo/thời gian và 8 ca xếp lịch
đạt. Script/bằng chứng nằm tại workspace `.agent-tools/audit-20261225/`,
`verify-deadline-fix.cjs`, `verify-council-fix.py` và hai tệp kết quả JSON.
Các phép thử này gọi phương thức thật với dữ liệu/provider DB giả lập,
không ghi dữ liệu thật.

Bộ nghiệp vụ hiện có chạy lại 7/7 đạt trên backend thử hai worker, settings
gốc giữ nguyên, fixture còn 0 sau dọn. Chromium kiểm tra hồi quy ô giờ và
dropdown tìm giảng viên với 100 người giả lập đạt cả desktop và mobile.
Backend local 9035 đã khởi động lại và phục vụ frontend `6.26`.

## Giờ bắt đầu Hội đồng — 25/12/2026

Ô giờ bắt đầu dùng `input type=time`, chính xác đến phút, bắt buộc chọn giờ;
bỏ ô nhập văn bản và việc tự thay ô trống bằng 08:00 khi lưu. Giá trị gửi
vẫn là HH:mm theo giờ 24h; thời lượng mỗi ca tiếp tục tính bằng phút.
Backend từ chối giờ ngoài 00–23 hoặc phút ngoài 00–59, vẫn nhận 8:05 và
chuẩn hóa thành 08:05 để tương thích client cũ. Chromium kiểm tra ô trống
không gửi, lưu 13:45, sửa giữ 09:30 và tìm giảng viên trên desktop/mobile;
API mô phỏng. Kiểm tra hàm backend với DB mô phỏng: bảy giờ sai bị từ chối,
bốn giờ hợp lệ chuẩn hóa đúng. Không đổi lịch Hội đồng có sẵn.

## Tìm giảng viên khi lập/sửa Hội đồng — 25/12/2026

Hai ô Chủ tịch và Thư ký Hội đồng bật tìm kiếm bằng dropdown dùng chung
(`data-searchable`), không thêm widget hoặc thay đổi dữ liệu lưu. Gõ tên có
dấu/không dấu, không phân biệt hoa thường; hỗ trợ Enter/Escape và chọn chuột.
Chromium với 100 giảng viên tổng hợp đạt lọc cả hai ô, không có kết quả,
mở lại tìm kiếm, lưu đúng ID, giữ lựa chọn khi sửa và màn hình 390px.
API mô phỏng, không ghi dữ liệu thật; kiểm tra cú pháp JavaScript đạt.

## Bắt buộc đổi mật khẩu tại backend — 25/12/2026

- `require_login` đọc `must_change_password` và thời hạn mật khẩu từ DB ở
  từng request, không dựa vào cờ phiên cũ. Kết nối đọc được đóng riêng để
  không rollback giao dịch của handler; kết quả chỉ cache trong request đó.
- Khi bắt buộc đổi/hết hạn, API nghiệp vụ trả 403 `PASSWORD_CHANGE_REQUIRED`.
  Chỉ cho POST đổi mật khẩu, đăng xuất và GET danh tính/trạng thái phiên
  (`/current_user`, `/api/v1/auth/me`) để dựng trang đổi mật khẩu. Các API
  cấu hình, hồ sơ, chat, tệp và thiết lập MFA đều bị chặn trong trạng thái này.
- Phiên đang mở cũng bị chặn khi Admin reset mật khẩu. Đổi thành công mới
  mở lại nghiệp vụ theo trạng thái DB; đổi sai/mật khẩu yếu không mở khóa.
  Không thay đổi mật khẩu hoặc bật MFA cho tài khoản thật trong lượt sửa.
- Tài khoản đã bật Authenticator vẫn xác thực mật khẩu rồi OTP trước khi
  tạo phiên; sau OTP mới tới bước đổi mật khẩu nếu có yêu cầu. Không cho
  dùng trang đổi mật khẩu để bỏ qua OTP hoặc tự tắt MFA.
- Giao diện nhận lỗi riêng thì kiểm tra lại danh tính trước khi chuyển về
  trang đổi mật khẩu, tránh phản hồi 403 cũ kéo người vừa đổi thành công về
  form. Khi đã ở form, lỗi từ request nền không dựng lại form làm mất nội dung.
- Bộ thử riêng hai worker đạt 8/8, gồm bảy ca lõi và **72 lượt HTTP** của
  ca mới. Chromium kiểm tra đăng nhập bắt buộc, điều hướng, đổi thật, tải lại,
  phản hồi cũ và đăng xuất; phần chuyển hướng giữa phiên dùng lỗi/danh tính
  mô phỏng. Hồi quy OTP riêng (68 HTTP và Chromium) và phân quyền cũ
  (93 HTTP) đều tiếp tục đạt 8/8. SMTP tắt, settings gốc không đổi, fixture dọn hết.
- Bằng chứng: [kiểm tra mật khẩu](../plans/20261225-password-change-gate/reports/http-checks.json),
  [suite](../plans/20261225-password-change-gate/reports/business-current.json).

## Khóa truy cập báo cáo/upload qua API cũ — 25/12/2026

- API Post chung chặn báo cáo tuần, dữ liệu bảo vệ/mốc và chat theo category
  hoặc kind nội bộ, gồm báo cáo cũ chỉ có `tags.kind`. List lọc bằng SQL trước
  khi đếm/phân trang; điều kiện bảo vệ bao ngoài bộ lọc người gọi để không bị
  `$or` làm mất hiệu lực. Bảng tin chi tiết/danh sách, ảnh, reaction và xóa
  thông báo cũng không được xử lý các bản ghi nội bộ này.
- Ba route upload cũ cho Task/TaskComment/ExpenseClaim dùng lại
  `require_project_access` trước khi ghi tệp. Đối tượng phải thuộc đúng đề tài
  trên URL và chưa bị xóa; bình luận phải có Task cha hợp lệ trong đề tài đó.
  Không dùng một project_id được phép để gắn tệp vào đối tượng của đề tài khác.
- Báo cáo vẫn xem qua `/api/v1/datn/weekly-reports` theo phạm vi tài khoản;
  người ngoài nhận danh sách rỗng. API Post chung từ chối đọc từng bản ghi
  nội bộ bằng 403, kể cả Admin; không dùng API chung để đi vòng luồng nghiệp vụ.
- Backend thử riêng hai worker đạt **8/8 ca**, gồm bảy ca nghiệp vụ có sẵn và
  ca quyền bổ sung với **93 lượt HTTP**. Kiểm tra quyền SV/GVHD/Admin, người
  ngoài, giả project/đối tượng, đối tượng đã xóa, category/kind cũ, lọc OR,
  phân trang và bài công khai. Tệp lưu qua storage mô phỏng, SMTP tắt; settings
  gốc không đổi và fixture được dọn. Không đổi ORM/migration hay dữ liệu thật.
- Bằng chứng: [93 lượt HTTP](../plans/20261225-private-api-guards/reports/http-checks.json)
  và [kết quả suite](../plans/20261225-private-api-guards/reports/business-current.json).

## Popup đính kèm tài liệu mốc — 24/12/2026

- Thay ô file mặc định bằng khung nét đứt/biểu tượng cloud, chọn hoặc kéo
  thả tệp; hiện tên/dung lượng và nút bỏ. Căn lại header, mô tả và chân Hủy/Lưu.
- Giữ định dạng/giới hạn 25 MB và hợp đồng nộp cũ; tệp cũ vẫn giữ khi nộp lại.
- Đạt 8/8 ca backend và Chromium với API thật: chọn qua file chooser, bỏ,
  kéo thả, chặn tệp rỗng/sai loại, nộp không cần link, tải byte đúng cho
  SV/GVHD, lưu sau reload và popup desktop/390px. Dữ liệu/tệp thử đã dọn.

## Phím tìm kiếm Ctrl+K — 24/12/2026

- Bắt phím ở capture phase, nhận cả `KeyK` khi bộ gõ phát `Process`, để ô
  nhập không chặn phím tắt. Ctrl/Cmd+K tập trung và chọn nội dung tìm kiếm;
  không giành focus của popup hoặc header đang ẩn.
- Entry app dùng cùng phiên bản RequireJS, bỏ query cố định cũ. Chromium tải
  nguyên trang với API tài khoản mô phỏng đạt Ctrl/Cmd+K, IME, input chặn
  bubbling, thay nội dung, phím thường/Shift và bảo vệ focus popup; không sửa DB.

## Authenticator tự bật theo tài khoản — 24/12/2026

- Menu ảnh đại diện có **Bảo mật hai lớp**: xác nhận mật khẩu, QR/khóa nhập
  thủ công, xác nhận OTP mới bật, 10 mã dự phòng, tự tắt/cấp bộ mới bằng hai yếu tố.
- Login chưa tạo danh tính khi mới đúng mật khẩu của tài khoản đã bật. Chống
  dùng lại OTP/mã dự phòng giữa worker, khóa bước MFA sau 5 lần sai/5 phút và đổi ID phiên khi login.
- Khóa TOTP mã hóa Fernet; khóa máy chủ nằm trong biến môi trường riêng, không
  đưa vào source/frontend. API Employee ẩn auth và không thể bỏ MFA qua tags null.
  Đổi/cấp lại mật khẩu giữ MFA; cập nhật hồ sơ bảo vệ auth bằng khóa hàng.
- Thiết lập tạm lưu riêng trong Redis, gắn với phiên và TTL 10 phút, khắc phục
  việc request nền ghi đè snapshot session làm mất QR vừa tạo.
- Đạt 8/8 ca backend, 42 lượt HTTP bảo mật cộng kiểm tra OTP đồng thời, và
  Chromium luồng thật bật/đăng nhập/tắt trên desktop/390px. Không bật cho tài
  khoản thật hoặc thay đổi ORM. Xem [hướng dẫn](authenticator.md).

## Khôi phục thanh tiến trình G1–G3 — 24/12/2026

- Theo yêu cầu người dùng, khôi phục các nút tròn nối bằng thanh tiến trình,
  thay ba thẻ; đoạn nối chỉ sáng theo mốc đã được duyệt đạt. Chọn xem mốc
  khác không làm tăng tiến độ. Màn hẹp dùng thanh nối dọc.
- Giữ bố cục phần tài liệu/ngày hạn bên dưới. Chromium với API mô phỏng đạt
  12/12 ca, gồm kiểm tra đoạn sáng ở cả 0/1/2/3 mốc đạt và hiển thị 320–1600px.

## Bố cục Mốc đồ án — 24/12/2026

- Ba thẻ G1–G3 gọn, thể hiện trạng thái, hạn nộp và mốc đang chọn; màn hẹp
  xếp dọc. Tách tài liệu/nhận xét với ngày mở/hạn nộp, nút nộp dùng màu chính.
- Nội dung nộp và nhận xét GVHD đều hiển thị; giữ thao tác và lịch sử hiện có.
  Không đổi API hoặc quy tắc mở/duyệt mốc.
- Chromium với API mô phỏng đạt 11/11 ca: vai trò, chọn mốc, nộp/duyệt,
  lịch sử, escape dữ liệu, đổi đề tài và bố cục 320–1600px; không lỗi JS.

## Gợi ý lệnh hỏi AI trong chat — 24/12/2026

- Gõ `/` hoặc `/ai` mở gợi ý AI; chọn bằng chuột, Enter/Tab. Câu hỏi chuyển
  sang ô soạn chat AI riêng để xem lại rồi gửi, không gửi sang GVHD/nhóm.
- Giữ tệp/trả lời ở hội thoại gốc và bản nháp AI; chặn gộp bản nháp quá 4096
  ký tự. Escape đóng gợi ý, Shift+Enter xuống dòng; URL và dấu `/` giữa câu
  không kích hoạt. Không chuyển lịch sử chat cho AI.
- Chromium với API mô phỏng đạt định tuyến/chọn lệnh, giữ bản nháp, thao tác
  phím và bố cục desktop/390px; bộ hồi quy chat hiện có đạt 29/29.
  Không thay đổi backend, thư viện hoặc dữ liệu thật.

## Tải tài liệu mốc từ máy — 24/12/2026

- G1–G3 nhận tệp trực tiếp hoặc link; giữ/thay tệp khi nộp lại, lịch sử vẫn
  tải được bản cũ. Không bắt nhập link nếu đã chọn hoặc giữ tệp hiện tại.
- Tệp tối đa 25 MB, lưu trong thư mục riêng, kiểm tra quyền đề tài khi tải;
  không nhận đường dẫn/metadata tệp tùy ý từ trình duyệt. Không thay đổi ORM.
- Backend thử riêng đạt 8/8 ca, gồm 7 ca nghiệp vụ cũ và kiểm tra upload bổ sung;
  Chromium đạt nộp/lưu/tải lại và tải byte đúng cho SV/GVHD, popup desktop/390px.
  Dữ liệu/tệp thử đã dọn, cấu hình gốc không đổi. Xem [chi tiết](milestone-files.md).

## Menu thao tác từng tin nhắn — 23/12/2026

- Thêm sao chép, ghim chung, đánh dấu riêng, chọn nhiều (tối đa 50), xem chi tiết,
  thu hồi tin chính mình và xóa riêng. Danh sách ghim/đánh dấu phân trang phía máy chủ.
- Khóa giao dịch hội thoại bảo vệ cập nhật đồng thời; kiểm tra toàn bộ ID trước khi
  thay đổi. Tin thu hồi không lộ nội dung qua lịch sử/tìm kiếm/TXT hoặc tệp cũ.
  Tin ẩn riêng không ảnh hưởng thành viên khác và không xuất hiện trong xem trước.
- Đã đạt 66 lượt kiểm tra HTTP riêng/nhóm; Chromium đạt clipboard, menu chuột phải,
  danh sách ghim/đánh dấu, chi tiết, chọn nhiều, popup thu hồi/xóa và menu ở 390px.
  Kiểm tra hồi quy nhóm đạt cả hai vai trò, phân quyền, phân trang và 54 lượt gửi đồng thời.
  Python/JS qua kiểm tra cú pháp. Không thêm thư viện hoặc migration.

## Công cụ chat, ảnh/tệp và thêm thành viên — 23/12/2026

- Header chat có thêm thành viên (người tạo/GVHD) và tìm toàn bộ lịch sử còn
  quyền xem. Thêm SV cùng GVHD, tối đa 50 người; người mới xem được lịch sử
  nhưng tin cũ không bị tính là chưa đọc. Gỡ phân công thu hồi quyền ngay.
- Composer có emoji, ảnh, tệp và link; tối đa 5 tệp/tin, 25 MB/tệp. Ảnh xem
  lớn, tài liệu tải xuống và thư viện theo hội thoại. Không nhận tệp vào AI.
- Tệp nằm ngoài static, metadata Post riêng và bị chặn khỏi API Post/upload
  chung. Tải xuống kiểm tra quan hệ hướng dẫn, thành viên và mốc xóa; metadata
  gửi tin chỉ nhận từ upload của chính người gửi và đúng hội thoại.
- Có gửi lại chống trùng, thử tải lại, gỡ tệp chờ và gửi ảnh/tệp không cần
  văn bản. Multipart dùng fetch vì jQuery toàn cục ép Content-Type JSON.
- Đã kiểm tra 125 request HTTP và UI desktop/mobile/nổi, cùng quyền truy
  cập sau khi gỡ phân công. Thu hẹp truy vấn xác minh thành viên cho ảnh/tệp
  nhưng vẫn dùng cùng quy tắc cấp quyền hiện tại, không lưu cache quyền dài hạn.
- Không đổi model hoặc migration. Cần sao lưu thêm `private_uploads/datn_chat/`.

## Cổng mốc và phiên bản hồ sơ cuối kỳ — 23/12/2026

- Bổ sung `api_milestone.py` và `#milestones` trong staticv3: Admin cấu hình
  lịch toàn đợt; SV nộp theo thứ tự; GVHD duyệt hoặc yêu cầu bổ sung; gia hạn
  có lý do. Lưu toàn bộ snapshot bản cũ/nhận xét và events, kiểm tra revision.
- Bắt buộc G1/G2/G3 đều đạt trước xét đủ điều kiện bảo vệ, không có Admin
  bỏ qua mốc theo lựa chọn người dùng. Hồ sơ cũ không tự được duyệt mốc hồi tố.
- Hồ sơ bảo vệ lưu mọi `submission_revisions` thay vì ghi đè mất quyển/slide/
  link cũ. Đã thử 18 bản; dữ liệu cũ bị mất trước đây không tự phục hồi được.
- Bảo vệ dữ liệu mốc khỏi CRUD Bảng tin, feed thông báo và upload Post chung.
  Dùng Post JSONB có sẵn, không đổi ORM và không chạy migration.
- Mở rộng suite từ 5 lên 7 ca, 7/7 qua ở hai cấu hình; fixture còn 0 sau dọn,
  settings thật giữ nguyên. Bộ bàn giao và giới hạn nghiệm thu ở `handover/`.

## Đồng bộ kiểm thử Hội đồng — 23/12/2026

- Theo yêu cầu cập nhật test, đã thay ca 04 cũ trong repo bằng phiếu cá nhân
  ba thành viên, Rubric đầy đủ, chấm kín và đủ phiếu mới tổng hợp/công bố.
- Bao gồm ghi đồng thời, giả ID, lịch sử sửa, điểm HĐ cũ, khóa roster,
  snapshot khi đổi cấu hình, đối chiếu điểm Excel và xuất PDF, khóa/mở khóa.
- Chạy 5/5 ở cấu hình hiện tại sao chép, 5/5 ở cấu hình trọng số/tiêu chí khác.
  Runner dùng hai worker, tắt SMTP, settings tạm, đếm fixture còn 0 sau dọn.
- [Kết quả và cách tái lập](council-testing.md). Ghi chú ca 04 cũ ở phần lịch
  sử ngày 17/12 bên dưới đã được xử lý trong cập nhật này.

## Chống trùng và bộ thử K15 — 23/12/2026

- Chuẩn hóa thêm khái niệm, giữ từ nghiệp vụ, sửa phạt bigram mới và xếp hạng
  theo điểm chưa làm tròn; giữ ngưỡng 35/60 và trạng thái hiệu chỉnh tạm thời.
- Tạo 70 ca tự soạn trên snapshot 8 đề tài K15, không chèn vào dữ liệu thật.
  20 ca bổ sung sau khi chốt thuật toán: 9/10 ca trùng đúng nhóm Top-3 vượt
  ngưỡng, 0/10 ca khác cảnh báo nhầm. Nhãn chưa được GVHD thẩm định và chỉ
  gồm 5 nhóm nghiệp vụ; chưa đủ kết luận đạt >=90% trong thực tế.
- 7 kiểm thử hồi quy qua; API lẻ/hàng loạt khớp cả 8 đề tài K15 đang hoạt
  động; 100 yêu cầu không lỗi, p95 199,96 ms trên máy phát triển.
- Bộ cũ tăng đúng đích vượt ngưỡng từ 17/24 lên 22/24 nhưng có 1/5 ca âm tạm
  thời bị cảnh báo. Giữ nguyên nhãn và kết quả cũ để đối chiếu.
  [Báo cáo, ca bỏ sót và phiếu thẩm định](../benchmarks/K15_SIMILARITY_REPORT.md).

## Giữ đầy đủ phiên bản báo cáo tuần — 23/12/2026

- Bỏ giới hạn 15 snapshot và 20 lượt gia hạn; giữ toàn bộ lịch sử đang có,
  tiếp tục thêm phiên bản khi nội dung thay đổi/nộp lại sau yêu cầu bổ sung.
  Không tự renumber hoặc tạo bù các bản cũ đã bị cắt. Log cũ không đủ toàn bộ
  trường để khôi phục chính xác; cần backup đầy đủ nếu muốn phục hồi phần đó.
- Khóa giao dịch PostgreSQL theo đề tài/tuần dùng chung cho nộp, đánh giá và
  gia hạn; đọc lại bản ghi sau khóa, kể cả lúc tạo mới. Luôn rollback phần
  giao dịch còn lại khi kết thúc/yêu cầu lỗi để giải phóng khóa.
- API trả đủ `revisions`; Duyệt Báo cáo có danh sách chọn từng phiên bản để
  xem cả các bản giữa, giữ các nút Bản đầu/Bản mới nhất/So sánh như trước.
- Kiểm tra trên server thử hai worker, tắt SMTP và chỉ dùng dữ liệu tổng hợp:
  35 bản tuần tự + 10 đồng thời giữ đủ 45, sau sửa/đánh giá giữ đủ 47; bản đầu
  và video còn nguyên sau đọc lại DB. Tạo mới đồng thời giữ đủ 10 bản trong
  một báo cáo, đủ 25 lượt gia hạn, giữ nhận xét và chặn sửa bài đã duyệt.
  Các nhánh lỗi giải phóng khóa và sinh viên khác không truy cập được.
- Chromium xác minh đủ 47 lựa chọn, xem đúng bản 1/17/47 và video bản đầu,
  tải lại trang vẫn đủ. Bốn ca hiện có 01/02/03/05 đều đạt, gồm khóa hạn và
  gia hạn tuần. Không thấy lịch sử ngoài dữ liệu thử bắt đầu từ phiên bản
  lớn hơn 1 tại thời điểm kiểm tra; đây không phải khẳng định phục hồi backup.
- Không đổi ORM, không migration, không thêm/sửa file test trong repo.

## Thời gian thông báo đăng ký — 23/12/2026

- Bản ghi đăng ký cũ thiếu `reviewed_at` không còn dùng thời gian tải API làm
  thời gian duyệt. Thông báo duyệt/từ chối chỉ dùng mốc duyệt thực tế; không
  dùng ngày gửi yêu cầu để giả định ngày duyệt.
- Thông báo yêu cầu đăng ký/đề tài thiếu ngày tạo cũng không tự gán giờ hiện tại.
  Giao diện hiển thị “Không rõ thời điểm” khi không có mốc thời gian.
- Không thay đổi trạng thái/ngày đăng ký trong DB hoặc tự ghi bù thời điểm.

Cập nhật ngày 13/12/2026.

## Xác thực và phân quyền

- API `/api/v1/` yêu cầu phiên đăng nhập có vai trò hợp lệ, ngoại trừ đăng nhập và yêu cầu OPTIONS.
- Cookie `X-USER-ID` không còn được dùng để xác thực; chế độ development không bỏ qua đăng nhập cho các API chính.
- Chỉ Admin được cấp lại mật khẩu và cập nhật thiết lập/danh mục.
- Đề tài, công việc và báo cáo tuần được giới hạn theo quan hệ phân công; sinh viên vẫn xem được đề tài đã công bố để đăng ký.
- Không cho sửa báo cáo đã đạt/xuất sắc cho đến khi giảng viên yêu cầu bổ sung. Không duyệt báo cáo chưa nộp.

## Tài khoản Admin

Mật khẩu Admin lưu bằng hash trong `Employee.tags.auth`, dùng chung cho các worker.
Biến `DATN_ADMIN_INITIAL_PASSWORD` trong `env/devenv` chỉ dùng để khởi tạo tài khoản
Admin chưa có thông tin xác thực. Lần đăng nhập khởi tạo yêu cầu đổi mật khẩu.
Sau khi đã có hash, thay đổi biến khởi tạo không đặt lại mật khẩu trong cơ sở dữ liệu.
Không in nội dung yêu cầu đăng nhập ra log.

Tài khoản cũ không có hash hoặc mật khẩu được lưu không còn được đăng nhập bằng
mật khẩu mặc định ngầm; Admin dùng chức năng cấp lại mật khẩu cho các tài khoản đó.

## Dữ liệu và cập nhật đồng thời

- Báo cáo tuần và xuất tiến độ không còn bị cắt ngầm ở 1.000/3.000 bản ghi.
- Các màn hình chính đọc đủ các trang danh sách thông qua `fetchAllPages`.
- Thiết lập/danh mục ghi JSON bằng file tạm và thay thế nguyên tử; cập nhật được khóa giữa các tiến trình.
- File JSON hỏng được giữ nguyên và trả lỗi, thay vì tự ghi đè dữ liệu mặc định.
- Duyệt đăng ký và thay đổi chỉ tiêu dùng khóa giao dịch PostgreSQL để bảo vệ hạn mức.
- Tên thành viên đề tài được truy vấn theo lô thay vì truy vấn từng thành viên.
- Email đổi/cấp lại mật khẩu được gửi qua executor để không chặn event loop.

## Cài đặt và giới hạn

`requirements.txt` bổ sung đúng phiên bản MinIO và fpdf2 đang có trong môi trường dự án.
Không tạo hoặc chạy migration trong đợt sửa này.

Các kiểm tra ghi dữ liệu sử dụng giao dịch hoàn tác; email được thay thế trong tiến trình
kiểm tra để không gửi thư thật. Phiên kiểm tra Redis được xóa sau khi kiểm tra.
Các script cũ trong `scripts/test_*` chưa được coi là bộ kiểm thử tự động đầy đủ.
Phản biện, hội đồng, lịch bảo vệ và chấm điểm vẫn là phạm vi phát triển tiếp theo.

Các danh sách còn sử dụng lọc tại trình duyệt sẽ vẫn truyền toàn bộ dữ liệu được phép xem.
Thay đổi này bảo đảm không bỏ sót trang; chuyển toàn bộ các màn hình đó sang phân trang
và tổng hợp phía server là công việc tối ưu lớn hơn.

## Minh chứng báo cáo tuần — cập nhật 16/12/2026

- Nộp mới/nộp lại phải có ít nhất một URL HTTP/HTTPS hợp lệ trong Git, Tài liệu hoặc Video; tất cả link đã nhập đều được kiểm tra định dạng và độ dài tối đa 2.048 ký tự.
- API chặn dữ liệu sai trước khi ghi báo cáo, lịch sử phiên bản hoặc gửi thông báo. Các kiểm tra phân quyền, hạn mở/đóng, gia hạn và khóa báo cáo đã duyệt vẫn giữ hiệu lực.
- Báo cáo cũ thiếu/sai minh chứng được giữ nguyên; chỉ cho yêu cầu bổ sung, chặn duyệt Đạt/Xuất sắc cho tới khi SV nộp lại hợp lệ. Bộ lọc cảnh báo coi cả link sai định dạng là thiếu minh chứng hợp lệ.
- Đã kiểm tra 38 trường hợp URL ở Python và Chromium; chạy 5 ca hồi quy hiện có cùng ca kiểm tra bổ sung trên API tại máy chủ thử riêng, tắt gửi email. Kiểm tra giao diện gồm chặn gửi, báo lỗi/focus đúng trường và chặn duyệt ở cả Weekly/Review.
- Hệ thống kiểm tra định dạng URL; giảng viên vẫn xác nhận nội dung minh chứng và quyền xem tài liệu. Không tự truy cập link do người dùng nhập.

## Phiếu chấm riêng từng thành viên Hội đồng — 17/12/2026

- Mỗi phiếu được lưu thành bản ghi `Post` loại `DATN_DEFENSE_GRADE`, theo đề tài/Hội đồng/ID người chấm. Không cần đổi ORM hoặc chạy migration. Khóa giao dịch PostgreSQL tuần tự hóa thao tác để chống trùng phiếu và mất cập nhật giữa các worker.
- Thành viên phải chấm đủ Rubric; chỉ sửa phiếu của mình. Chưa công bố thì chỉ Admin xem được toàn bộ điểm; các thành viên không xem được điểm của nhau hoặc điểm HĐ trung bình. Điểm HĐ và điểm cuối chỉ có sau khi đủ phiếu, công bố thiếu điểm bị từ chối. Mỗi phiếu và hồ sơ lưu cấu hình Rubric sử dụng.
- Giữ lịch sử sửa phiếu và điểm chung cũ; không suy diễn thành phiếu cá nhân. Bảng điểm lịch sử đã khóa được giữ nguyên. Mở khóa yêu cầu thu hồi công bố và có lý do; phiếu vẫn giữ lại.
- Chặn thay roster/gỡ đề tài đã chấm, xóa Hội đồng có phiếu, sửa Hội đồng có bảng điểm khóa. Excel thêm sheet chi tiết phiếu; PDF thêm tình trạng/điểm thành viên theo quyền xem.
- API Post thông thường, Bảng tin và thông báo loại trừ dữ liệu chấm điểm; chỉ dùng API Bảo vệ có phân quyền để truy cập.
- Đã chạy kiểm tra HTTP trên máy chủ thử hai worker: phiếu riêng, cập nhật đồng thời, đủ phiếu mới tổng hợp, chấm kín, ngăn giả ID, dữ liệu biên, giữ điểm cũ, lưu lịch sử, xuất Excel/PDF, công bố nguyên tử và mở khóa có lý do. Chromium kiểm tra bảng tiến độ, form riêng, snapshot Rubric, nhập đủ tiêu chí và yêu cầu mở khóa.
- Ca `test_04_defense_reviewer_conflict_blind_grading_and_publish` trong bộ test cũ còn giả định một điểm HĐ chung và một người chấm là đủ; không còn đúng hợp đồng API mới. Các ca 01/02/03/05 vẫn qua; ca kiểm tra thay thế cho luồng mới được chạy riêng trong thư mục tạm. Chưa sửa file test trong repo.

## Cố định Rubric theo bảng điểm — 17/12/2026

- Loại bỏ vòng tính lại điểm các hồ sơ chưa khóa khi Admin lưu cấu hình Rubric chung. API cấu hình và chấm điểm dùng cùng khóa giao dịch để tránh thay mặc định giữa các bước chấm đầu tiên.
- Snapshot lưu đầy đủ tiêu chí/CLO, tên, trọng số, ngưỡng lệch điểm, mã phiên bản theo nội dung, thời điểm và ID người chấm khởi tạo. Điểm HĐ, điểm cuối, công bố, form và bản xuất dùng nguyên snapshot; không chuẩn hóa lại bản đã lưu. Mở khóa không đổi Rubric của đề tài.
- Phiếu gửi mã phiên bản; form đã cũ nhận `409 RUBRIC_CHANGED`, không ghi điểm. Giữ tương thích với API client cũ không truyền mã phiên bản; server vẫn tính và lưu theo snapshot có hiệu lực.
- Excel thêm phiên bản và trọng số ở từng dòng, cùng sheet cấu hình/tiêu chí gốc theo đề tài. PDF từng hồ sơ dùng snapshot tương ứng; tiêu đề tổng hợp nhiều phiên bản không dùng mặc định hiện tại. Giao diện SV dùng trọng số của bảng điểm đã công bố; Settings giữ đúng trọng số 0% và phần thập phân khi hiển thị/lưu lại.
- Không suy diễn Rubric gốc của dữ liệu cũ. Hồ sơ chưa có snapshot hiển thị thiếu cấu hình, xuất điểm đã lưu kèm cảnh báo. Khi người dùng chủ động chấm lại, lưu bản điểm cũ và yêu cầu chấm lại các vai trò có điểm cũ theo phiên bản thống nhất trước khi tổng hợp/công bố.
- Đã kiểm tra thay cấu hình A → B → C qua HTTP trên máy chủ thử hai worker, với file cấu hình sao chép riêng: bảng điểm đang chấm và đã khóa giữ nguyên, đề tài mới nhận cấu hình mới, stale form bị chặn, mở khóa vẫn dùng bản cũ. Kiểm tra nội dung Excel và văn bản trong bộ dựng PDF thật cho bảng nhiều phiên bản/thiếu metadata lịch sử. Xác nhận file settings và các hồ sơ thật không thay đổi.
- Chromium kiểm tra form/phiên bản gửi lên, trọng số lịch sử ở màn hình SV, cảnh báo dữ liệu cũ, form chấm lại không điền sẵn điểm cũ và hiển thị/lưu trọng số 0%/thập phân. Không đổi ORM hoặc tạo/chạy migration.

## Đánh giá ngưỡng tương đồng — 17/12/2026

- Tách phép đo tìm đúng đích Top-3 khỏi cảnh báo truy vấn và cảnh báo ở chính đích Top-3: lần đo trên 427 đề tài so khớp (424 thật + 3 thêm trong RAM) tương ứng 23/24, 19/24 và 17/24 tại ngưỡng vàng 35%. Cả ba chỉ số được ghi riêng; không dùng Top-3 để khẳng định hiệu quả cảnh báo.
- Benchmark ghi ma trận TP/FP/FN/TN, Precision/Recall/F1, tỷ lệ báo nhầm tham khảo cho 101 ngưỡng, metadata chính sách, dấu vân tay dữ liệu và thời điểm đo. Cặp đích ngoài Top-5 vẫn được tính điểm riêng (ca trước ghi 0 nay đo được 8%); đích benchmark thiếu khỏi DB làm dừng thay vì âm thầm bỏ qua.
- Nhãn 5 ca âm tính chỉ là dự kiến, cần đối chiếu kho đề tài thật. Có ca phòng khám nha khoa gặp đề tài cùng nghiệp vụ phòng khám; không mặc định mọi cảnh báo đều là báo nhầm. Bộ dữ liệu cũng chưa gán nhãn ba mức trùng/giao thoa/khác biệt và chưa có tập hiệu chỉnh/đánh giá độc lập. Các chỉ số phân loại hiện tại chỉ tham khảo theo giả định nhãn.
- Giữ ngưỡng vận hành 35%/60%, chưa tự hạ để khớp bộ đánh giá nhỏ. Ngưỡng 20% cảnh báo 3/5 ca âm tính tạm; ngưỡng 30% giảm ca dương tính xanh từ 5 xuống 3 nhưng chưa đủ cơ sở xác nhận ngưỡng mới. Báo cáo đối chiếu đầy đủ tại `benchmarks/SIMILARITY_THRESHOLD_REPORT.md`.
- API trả chính sách ngưỡng chung cho kiểm tra lẻ và hàng loạt; mức xanh trên UI đổi thành “Chưa vượt ngưỡng cảnh báo”, bỏ khẳng định “An toàn”, nêu rõ độ tương đồng không phải xác suất trùng và vẫn hiển thị các gợi ý điểm thấp.
- Đã kiểm tra phép đo/biên ngưỡng, mẫu số 0, dữ liệu đích ngoài Top-5 và tổng ma trận tại mọi ngưỡng; API qua máy chủ thử hai worker kiểm tra xác thực, metadata, màu từng kết quả, top_k không hợp lệ, quyền quét hàng loạt và loại trừ chính đề tài. Chromium kiểm tra nội dung ba màu, gợi ý điểm thấp và escape tiêu đề. DB dự án không bị thay đổi.
