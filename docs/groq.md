# Groq trong chat ĐATN

Backend gọi [Chat Completions của Groq](https://console.groq.com/docs/api-reference#chat-create)
qua HTTPS bằng `aiohttp` bất đồng bộ đã có trong requirements. Không cần cài
SDK hoặc đổi database.

## Cấu hình

Tạo API key trong [Groq Console](https://console.groq.com/keys). Thêm vào
`env/devenv` trên máy chạy backend hoặc đặt biến môi trường tương ứng:

```dotenv
GROQ_API_KEY=THAY_BANG_API_KEY_CUA_BAN
GROQ_MODEL=openai/gpt-oss-20b
```

Không đưa key thật vào frontend, tài liệu, Git hoặc nội dung tin nhắn.
`manage.py` tự đọc `env/devenv`; biến đã có trong môi trường được ưu tiên.
Khởi động lại backend sau khi đổi cấu hình. Khi chưa đặt key, trợ lý vẫn dùng
kho hướng dẫn cũ; danh bạ hiển thị đúng chế độ hiện hành.

Model mặc định `openai/gpt-oss-20b` thuộc
[danh sách model của Groq](https://console.groq.com/docs/models) khi kiểm tra
ngày 22/12/2026. Có thể đổi `GROQ_MODEL` thành model mà tài khoản của bạn có
quyền dùng. Quyền truy cập, hạn mức và model còn hỗ trợ do Groq quyết định.

## Cách hoạt động

Mở **⋯ → Tin nhắn mới → Trợ lý AI ĐATN**. Khi có key, danh bạ ghi
**AI Groq • Hỗ trợ học tập và ĐATN**; câu do Groq trả lời có nhãn `(Groq)`.

- Truy vấn cá nhân về trạng thái báo cáo, tra cứu tên đề tài, GVHD/SV, lịch đợt và chỉ tiêu
  vẫn được trả trực tiếp từ backend trong phạm vi tài khoản, không nhờ mô hình
  suy đoán số liệu.
- Câu như “Đề tài của t nên làm gì”, “Đề tài của tôi cần những gì” là yêu cầu
  tư vấn, đi qua Groq thay vì lặp lại tên đề tài. Backend bổ sung tên đề tài
  trong quyền tài khoản khi xác định được một đề tài duy nhất; nếu chưa rõ
  thì trợ lý hỏi lại. Không gửi mã đề tài hoặc danh sách thành viên làm ngữ cảnh.
- Các câu hỏi còn lại gửi tới Groq: câu hỏi hiện tại, tối đa 12 tin gần nhất
  trong chính hội thoại AI này (mỗi tin tối đa 3.000 ký tự), chỉ giữ các cặp
  đã được Groq trả lời, vai trò SV/GVHD và kho hướng dẫn ĐATN tương ứng. Cặp
  hỏi/đáp trả số liệu nội bộ không được đưa vào lịch sử ngoài. Phần đã xóa phía
  bạn bị loại khỏi ngữ cảnh.
- Bộ che dữ liệu chạy trước HTTP trên câu hỏi, lịch sử AI và toàn bộ nội dung
  hướng dẫn/ngữ cảnh gửi đi: định danh đã biết của tài khoản/danh bạ (cả tên
  không dấu), email, điện thoại/số định danh từ 6 chữ số, mã dạng K15SV001,
  UUID, tên Việt viết hoa theo mẫu phổ biến, các trường họ tên/địa chỉ/ngày
  sinh/mã số có nhãn. URL được thay toàn bộ để không lọt tên người hoặc token
  trong đường dẫn/query. Mật khẩu/token có nhãn, Bearer/JWT, private key PEM,
  key Groq/OpenAI/GitHub/AWS và giá trị bí mật cấu hình đã biết cũng được che.
  Chuẩn hóa Unicode và loại ký tự định dạng vô hình trước khi che.
- Trong chat SV–GVHD/nhóm, chỉ câu hỏi người dùng chủ động gửi sau `/ai` đi
  qua cùng bộ che; không tự gửi lịch sử chat người thật hoặc ngữ cảnh tài
  khoản. Không thay đổi nội dung bản gốc lưu trong hội thoại.
- Đây là bộ lọc theo mẫu, không phải công cụ nhận diện mọi thông tin cá nhân:
  có thể che dư số liệu/code hoặc bỏ sót tên lạ viết thường, dữ liệu mã hóa,
  địa chỉ/bí mật viết tự do không theo mẫu. Dùng tên giả và placeholder khi
  hỏi AI; không coi bộ lọc là chứng nhận đạt toàn bộ cam kết mục 12 đề cương.
- Trợ lý không có công cụ sửa/nộp/duyệt dữ liệu hoặc đọc điểm chưa công bố.
  Nội dung trả về hiển thị dạng văn bản, không thực thi HTML hay lệnh.
- Tối đa 2.048 token đầu ra; kết nối tối đa 5 giây, chờ đọc 30 giây và tổng
  thời gian gọi provider tối đa 35 giây. Chờ HTTP bất đồng bộ, không giữ kết
  nối/giao dịch DB hoặc khóa PostgreSQL trong lúc chờ Groq. Chuẩn bị ngữ cảnh
  và che dữ liệu xong mới thả giao dịch; sau phản hồi kiểm tra lại tài khoản,
  quyền hội thoại và tin đang trả lời rồi mới lưu nguyên cặp hỏi/đáp.
- Các lượt AI trong cùng hội thoại được điều phối bằng lease Redis (60 giây,
  chờ tối đa 40 giây, hết thời gian trả 429 và giữ bản nháp). Nhiều worker gửi
  lại cùng client_id chỉ gọi provider một lần sau khi lượt đầu thành công.
  Tin nhắn người thật vẫn gửi được trong lúc AI chờ; câu hỏi/câu trả lời AI
  được lưu liền nhau sau khi thành công, sau các tin người thật vừa tới.
  Chưa có streaming hoặc tác vụ nền trả kết quả sau khi HTTP kết thúc.
- Chỉ lưu cặp hỏi/đáp khi thành công; khi timeout, sai key/model, giới hạn
  lượt hoặc phản hồi rỗng thì rollback, báo lỗi rõ và giữ bản nháp để gửi lại.
  Không ghi key hay phản hồi lỗi thô từ nhà cung cấp ra log/giao diện.

## Kiểm tra

Ngày 25/12: 43 kiểm tra riêng bằng dữ liệu giả đạt cho bộ che và SMTP, gồm
payload thực tế của chat AI riêng, `/ai` chung không mang lịch sử, tên đề tài
tự bổ sung và giữ nguyên câu hỏi kỹ thuật bình thường. HTTP Groq và SMTP đều
được mock, không gọi nhà cung cấp. Script/bằng chứng tại workspace
`.agent-tools/audit-20261225/verify-privacy-smtp.py`, `privacy-smtp-results.json`.
Bộ nghiệp vụ + chat inline tại lần sửa bảo mật đạt 8/8. Cập nhật hiệu năng
cùng ngày: 9/9 gồm ca gửi đồng thời, kiểm tra không giữ DB khi chờ, không gọi
provider trùng, đổi quyền/mật khẩu giữa lượt và rollback khi lỗi; 13 ca provider/
lease đạt. Bộ che/SMTP 43 ca vẫn đạt sau chuyển async. Xem
[báo cáo hiệu năng](../plans/20261225-ai-overview-performance/report.md).
Settings gốc giữ nguyên, fixture còn 0; không gọi Groq thật trong lượt này.

Ngày 23/12/2026 đã gọi Groq thật bằng câu thử không có dữ liệu cá nhân: HTTP
200, nội dung trả lời không rỗng. Đồng thời thử qua API chat đăng nhập bằng tài
khoản tổng hợp riêng với câu “Đề tài của t nên làm gì”: HTTP 201, câu trả lời
có `provider=groq`, được lưu vào cặp hỏi/đáp. Không lấy lịch sử tài khoản thật
hoặc chat SV–GVHD để thử. Key không được in/log và dữ liệu thử được dọn.

Đã qua kiểm tra giả lập: HTTP/model, không gửi chat người thật, phân tách tài
khoản, tối đa 12 tin cũ, loại phần đã xóa, dữ liệu thật trả local, thiếu key
không gọi mạng, timeout/mất kết nối/400/401/403/429/500/JSON sai/nội dung rỗng,
rollback cặp tin, gửi lại cùng ID và 5 lượt đồng thời chỉ lưu một cặp. Chromium
kiểm tra nhãn Groq, mở qua menu ⋯, lỗi 429 giữ bản nháp, thử lại và mobile 390px.
Ba ca hồi quy hiện có về xác thực/phân quyền/rubric tiếp tục đạt.
