# Chat SV – GVHD, nhóm và trợ lý ĐATN

Cập nhật 25/12: Groq chờ bất đồng bộ, không giữ giao dịch DB trong lúc chờ.
Tin người thật vẫn gửi được; cặp hỏi/đáp AI lưu khi hoàn tất sau kiểm tra lại
quyền. Gửi lại cùng mã không lưu trùng; lỗi giữ bản nháp. Xem
[Groq và giới hạn dữ liệu](groq.md), [kết quả hiệu năng](../plans/20261225-ai-overview-performance/report.md).

## Sử dụng

Gõ `/` ở đầu ô soạn tin để mở gợi ý **Trợ lý AI ĐATN**. Bấm gợi ý hoặc
Tab để điền `/ai `, rồi nhập câu hỏi. Gửi `/ai câu hỏi` bằng Enter hoặc nút
Gửi: câu hỏi và câu trả lời AI được lưu ngay trong cuộc trò chuyện SV–GVHD
hoặc nhóm đang mở, các thành viên cùng xem được; không chuyển sang chat khác.
Chat riêng với trợ lý vẫn mở được từ danh sách hội thoại.

Chỉ câu hỏi sau `/ai` được gửi cho AI; lịch sử hội thoại và dữ liệu riêng
của tài khoản không tự được đưa vào câu trả lời chung. Hỏi AI chỉ nhận văn
bản; nếu đang đính kèm tệp, gửi tệp thành tin riêng trước. Khi lỗi, bản nháp
được giữ lại; gửi lại cùng yêu cầu không tạo thêm câu trả lời.
Escape đóng gợi ý; Shift+Enter vẫn xuống dòng. Dấu `/` trong URL hoặc giữa
câu không mở lệnh.

Kiểm tra HTTP cô lập ngày 25/12/2026 đạt 8/8 ca, gồm AI trong DM/nhóm,
phân quyền, đếm tin chưa đọc khi có nhiều người gửi, gửi lại và rollback khi
dịch vụ AI lỗi. Phản hồi AI trong bộ kiểm tra được mô phỏng, không gọi Groq.
Chromium cũng đạt thao tác chọn gợi ý, Tab/Enter/Gửi trong cùng hội thoại,
giữ bản nháp chat AI riêng, giữ tệp khi chặn gửi kèm, Escape, URL và bố cục
390px; không có lỗi JavaScript.

Khởi động lại backend để nạp controller mới, tải lại giao diện bằng Ctrl+F5,
đăng nhập tài khoản SV/GVHD và mở mục **Tin nhắn GVHD / Tin nhắn sinh viên**
hoặc `/v3/index.html#chat`. Không cần cài thêm thư viện, dịch vụ hoặc migration.

Nút **Mở chat toàn màn hình** ở cửa sổ nổi mở `#chat`, ẩn sidebar xanh và thanh
trên cùng, cho chat chiếm toàn bộ vùng hiển thị của ứng dụng. Nút **Thu về cửa
sổ nổi** hoặc **Thu nhỏ** trở về trang trước; sidebar/thanh trên cùng hiện lại.
Cuộc trò chuyện, bản nháp và tin đang trả lời được giữ nguyên. Trang chat bỏ
viền, bo góc và khoảng đệm card; cửa sổ chat nổi giữ bố cục riêng.

Khung nổi được thu gọn còn tối đa 360 × 480 px, tự co theo màn hình. Khi mở
một hội thoại, tên người nhận và các nút điều khiển dùng chung một thanh đầu;
thanh ghim và ô nhập một hàng được rút gọn để dành chỗ cho lịch sử. Các chức
năng ảnh/tệp/liên kết/emoji, trả lời, danh sách ghim, tìm kiếm và thông tin vẫn
dùng được. Đã kiểm tra 28/28 ca Chromium, gồm khung 320px và chuyển qua lại
giữa chat nổi, toàn màn hình và danh sách hội thoại.
Danh sách trong khung nổi dùng khoảng cách gọn hơn, mỗi dòng hiện tên và tin
gần nhất; tên đề tài dài giữ ở chế độ toàn màn hình. Khung danh sách cao 480 px
như khung hội thoại, tự co lại nếu màn hình thấp; các dòng vẫn xếp sát nhau.

Bấm **tên cuộc trò chuyện ▾** để mở menu cạnh khung nổi như Messenger. Menu
gồm mở toàn màn hình, ghim/đánh dấu, tìm kiếm, ảnh/tệp/thông tin và lưu trữ/xóa
phía tôi. Nhóm có thêm thành viên; mục thêm người chỉ hiện với người có quyền.
Các mục quản lý dùng API và xác nhận xóa hiện có. Góc phải khung nổi chỉ giữ
**–** (thu nhỏ, giữ người nhận) và **×** (đóng, trở lại danh sách khi mở lại),
vẫn giữ bản nháp. Menu đóng khi bấm ngoài, Escape, Tab, đổi người nhận hoặc đổi
kích thước cửa sổ; hỗ trợ phím mũi tên và tự giữ trong vùng nhìn trên điện thoại.

Danh bạ lấy từ đăng ký hướng dẫn đã duyệt và phân công `ProjectEmployee`,
theo cùng quy tắc của chức năng đăng ký ĐATN. Hỗ trợ đăng ký GVHD đã duyệt
nhưng chưa chọn đề tài. Đăng ký còn chờ duyệt không cấp quyền chat.

Cả hai phía chủ động gửi được tin đầu tiên; người nhận không cần online.
Danh sách **Tin nhắn** chỉ hiện hội thoại đã có tin gửi/nhận, gồm cả nhóm
và trợ lý đã trao đổi. Người chưa từng nhắn không tự xuất hiện trong danh sách.
Bấm **⋯** cạnh tiêu đề Tin nhắn để mở các tùy chọn **Tin nhắn mới**, **Tạo nhóm**,
**Lưu trữ**. Menu đóng khi chọn mục, bấm ra ngoài hoặc nhấn Escape.
Chọn **Tin nhắn mới** để tìm/chọn người, trợ lý hoặc nhóm chưa có tin; chọn
xong trở về danh sách hội thoại. Sau tin đầu tiên, cuộc trò chuyện tự xuất hiện
ở cả hai phía. Nhóm vừa tạo chưa có tin vẫn mở được qua **Tin nhắn mới**.
Một cặp SV–GVHD dùng chung một lịch sử, không tách theo đợt đang chọn ở sidebar.
Gỡ quan hệ hướng dẫn sẽ thu hồi quyền đọc/gửi; lịch sử được giữ nguyên trong DB.
Admin không có quyền đọc hội thoại qua API chat hoặc API Post dùng chung.

## Quản lý hội thoại

Nút **Thông tin** (biểu tượng chữ i) ở đầu hội thoại mở cột dọc bên phải,
có nút đóng riêng; trên màn hình hẹp/cửa sổ nổi, cột trượt phủ bên phải.
Nội dung gồm tên, loại hội thoại,
mã số/đề tài, thời điểm bắt đầu, số tin hiện còn ở phía bạn và thành viên nhóm.
Cách tách phần thông tin tham khảo `RightMenuView.js`/`tpl/right-menu.html`
trong `D:\Chat\chatbot\static\app\livechat`; không sao chép thông tin khách
hàng, Facebook hoặc các trường nội bộ không áp dụng cho ĐATN.

- **Lưu trữ** chuyển hội thoại sang mục Lưu trữ phía bạn, mở qua menu **⋯**
  cạnh tiêu đề Tin nhắn (chỉ hiện số lượng khi lớn hơn 0), giữ lịch sử;
  **Khôi phục** đưa lại danh sách chính. Có tin mới gửi/nhận thì hội thoại
  tự trở lại danh sách chính. Trạng thái độc lập giữa các thành viên.
- **Xóa phía tôi** dùng popup xác nhận chung của staticv3 với nút Hủy/Xóa
  phía tôi, ẩn lịch sử đến mốc tin đã tải khi mở popup.
  Tin mới sau mốc đó vẫn giữ. Không khôi phục phần đã xóa phía mình; không
  thu hồi tin hay xóa dữ liệu của người khác. Có thể chọn lại người/nhóm qua
  Tin nhắn mới và tiếp tục gửi. Không phải thao tác xóa nhóm/rời nhóm.
- **Tải lịch sử TXT** xuất toàn bộ lịch sử phía bạn còn được xem, gồm các
  trang cũ chưa tải lên giao diện, tên người gửi và giờ Việt Nam. Phần lịch
  sử đã xóa phía bạn không xuất hiện trong file. Tin có đính kèm xuất thêm tên
  tệp và đường dẫn có kiểm tra quyền tải.

Trạng thái cá nhân nằm trong `tags.user_states[employee_id]` của hội thoại,
dùng cùng khóa giao dịch khi cập nhật. Mốc xóa chỉ tăng; lịch sử, thông tin,
xem trước và xuất TXT đều áp dụng mốc này. Mở nhiều cửa sổ cùng tài khoản
sẽ tải lại lịch sử khi mốc xóa thay đổi; bản ghi tin và thứ tự chung không đổi.
Không cần bảng mới hoặc migration.

## Thao tác trên từng tin nhắn

Bấm **⋯** cạnh một tin hoặc nhấp chuột phải để mở menu. Menu dùng được ở
trang chat, cửa sổ nổi và trên điện thoại; Escape hoặc bấm ra ngoài để đóng.

- **Sao chép**: chép nội dung và tên/đường dẫn tệp. Trình duyệt không cho truy cập
  clipboard sẽ mở hộp thoại để tự sao chép.
- **Ghim / Bỏ ghim**: dùng chung cho thành viên đang có quyền trong hội thoại.
  Mục **Xem tin nhắn đã ghim** trong menu cuộc trò chuyện mở danh sách,
  phân trang 20 tin/lượt; không còn nút riêng ở đầu lịch sử.
  Khi có tin ghim, thanh dưới tên hội thoại hiện người gửi và nội dung rút gọn,
  giữ nguyên khi cuộn lịch sử. Bấm thanh mở toàn bộ danh sách ghim, có nội dung,
  người gửi, thời gian và nút bỏ ghim cho từng tin. Tin cũ ngoài lịch sử đang tải
  vẫn có trong danh sách; hơn 20 tin thì có **Xem thêm**. Nút **⋯** cho phép bỏ
  ghim tin đang xem trước hoặc mở danh sách. Không có tin ghim thì thanh tự ẩn.
- **Đánh dấu / Bỏ đánh dấu**: riêng từng tài khoản, xem lại bằng **Đã đánh dấu**.
- **Chọn nhiều**: tối đa 50 tin, hỗ trợ sao chép và xóa phía mình theo lô.
  Thanh **Đã chọn / Sao chép / Xóa phía tôi / Hủy chọn** luôn hiện ngay trên
  ô soạn tin khi đang chọn, không cuộn theo lịch sử tin nhắn.
  API xác thực toàn bộ danh sách trước khi cập nhật, không xóa một phần khi có ID sai.
- **Xem chi tiết**: người gửi, thời gian, trạng thái gửi/thu hồi và số tệp đính kèm.
  Không suy diễn trạng thái đã đọc của từng người nhận.
- **Thu hồi**: chỉ người gửi thực hiện được, kể cả GVHD cũng không được thu hồi
  tin của SV. Nội dung thay bằng thông báo thu hồi, bỏ ghim/đánh dấu, chặn đường tải
  tệp cũ và loại khỏi tìm kiếm/thư viện. Người nhận có thể đã lưu bản sao trước đó.
  Hiện không giới hạn thời gian thu hồi.
- **Xóa chỉ ở phía tôi**: ẩn riêng các tin đã chọn, không ảnh hưởng người khác;
  phần đã xóa không còn trong lịch sử, tìm kiếm, danh sách ghim/đánh dấu, TXT hay
  đường tải tệp của tài khoản đó. Không có thao tác khôi phục.

Giờ gửi hiển thị trong bong bóng; rê chuột hoặc dùng bàn phím vào tin nhắn để
hiện cụm **Sao chép / Trả lời / ⋯** ở góc dưới. Trên thiết bị cảm ứng, cụm nút
luôn hiện. **Trả lời** mở thanh riêng trên ô nhập, hiển thị tên người gửi và
nội dung/tên tệp của tin gốc; nút **×** hoặc Escape hủy trả lời mà giữ phần đang
gõ. Bản nháp giữ tin đang trả lời riêng theo hội thoại. Khi gửi, API nhận thêm
`reply_to_id` và lưu trong tags của Post, không cần migration. Lịch sử trả
`reply_to` để hiện khung trích dẫn trong bong bóng, không chèn ký tự `>` vào
nội dung. Tin gốc phải thuộc lịch sử còn được xem của người gửi; khi tin gốc
bị ẩn/xóa/thu hồi, khung trích dẫn không tiết lộ nội dung gốc. Mã gửi chống lặp
cũng kiểm tra `reply_to_id`. Ngày giờ đầy đủ nằm trong chú thích khi rê chuột
vào giờ gửi. Thay đổi này cần khởi động lại backend và Ctrl+F5 giao diện.

Tin gửi dùng nền xanh nhạt; công cụ sao chép/trả lời/menu nằm cạnh bong bóng,
không phủ lên nội dung hoặc giờ gửi. Tin chỉ gồm tên và URL ở hai dòng được
hiển thị gọn với tên liên kết và tên miền; URL dài trong văn bản cũng được rút
gọn khi hiển thị. Đích mở, chú thích và nội dung sao chép vẫn giữ URL đầy đủ.
Không tải ảnh hoặc thông tin xem trước từ website bên ngoài. Đã kiểm tra 26/26
ca Chromium sau thay đổi, gồm liên kết và thao tác hai phía trên khung 320px,
390px, desktop, giao diện toàn màn hình và chuyển về cửa sổ nổi.

API mới: `POST /api/v1/datn/chat/contacts/<peer_id>/messages/actions`, JSON
`{"action":"pin|unpin|star|unstar|hide|recall","message_ids":["UUID"]}`;
`GET .../<peer_id>/marked?kind=pinned|starred&before=N` trả tối đa 20 tin.
Tất cả áp dụng cùng kiểm tra tenant, quan hệ hướng dẫn/thành viên nhóm hiện tại.
Trạng thái nằm trong tags của từng Post tin nhắn, dùng khóa giao dịch hội thoại
hiện có; không cần migration. `message_revision` của lịch sử giúp các cửa sổ
tải lại khi tin cũ thay đổi trong lượt cập nhật tiếp theo (tối đa khoảng 4 giây
khi cửa sổ hiển thị). Sau thay đổi, khung tải lại 50 tin gần nhất; tin cũ vẫn
xem được bằng nút tải thêm.

Kiểm tra cục bộ ngày 23/12/2026 trên tài khoản tổng hợp: 66 lượt HTTP đạt cho
quyền sở hữu, phạm vi riêng/nhóm, ghim chung/đánh dấu riêng, tính nguyên tử theo lô,
cập nhật đồng thời, che nội dung và chặn tệp sau thu hồi, ẩn riêng và xem trước.
Chromium đạt sao chép clipboard, menu chuột phải, danh sách ghim/đánh dấu, chi tiết,
chọn nhiều/sao chép, popup thu hồi/xóa và vị trí menu trên desktop/390px; không lỗi JS.

## Nhắn tin nhóm

Cả SV và GVHD dùng nút **Tạo nhóm** trong danh sách Tin nhắn. Nhập tên,
chọn GVHD và các SV cùng người hướng dẫn. Người tạo và GVHD tự động tham gia;
nhóm có 3–50 người. SV không thêm người thuộc GVHD khác hoặc đăng ký chờ duyệt.
GVHD chọn các SV mình đang hướng dẫn. Danh bạ chat riêng giữ nguyên phạm vi.

Nhóm xuất hiện trong danh sách của các thành viên khi có tin; biểu tượng nhóm ở đầu
hội thoại mở danh sách thành viên hiện còn quyền. Tin hiển thị tên người gửi,
lưu lịch sử/phân trang và có số chưa đọc riêng từng người trên menu/nút chat.
Dùng được ở trang đầy đủ, cửa sổ nổi, thu nhỏ và điện thoại.

Mỗi lần đọc/gửi đều kiểm tra thành viên, tenant và quan hệ hướng dẫn hiện tại.
SV bị gỡ phân công mất quyền nhóm cũ; nhóm không còn trong danh bạ của SV đó.
Lịch sử trước đó được giữ cho các thành viên còn quyền. Người tạo nhóm hoặc
GVHD có nút hình người kèm dấu cộng ở đầu hội thoại để thêm SV đang được
cùng GVHD hướng dẫn. Người được thêm xem được lịch sử nhóm hiện có (hộp chọn
nêu rõ), nhưng tin cũ không tự tính là tin mới chưa đọc. Nhóm tối đa 50 người;
thêm lại cùng người không tạo bản sao. Chưa có thao tác bớt/rời nhóm/đổi tên.
Trợ lý AI giữ hội thoại riêng, không tự tham gia nhóm.

Nút chat ở góc dưới bên phải mở cửa sổ nổi ngay trên trang đang làm việc.
Trong khung chat, nút cửa sổ chuyển giữa trang đầy đủ và cửa sổ nổi; nút dấu
trừ thu về nút chat. Khi rời trang chat bằng menu, cuộc trò chuyện tự chuyển
sang cửa sổ nổi. Thu nhỏ từ trang đầy đủ sẽ quay lại trang làm việc trước đó.
Trên điện thoại, nút mũi tên trong hội thoại quay lại danh sách người nhận.

Chỉ dùng một khung chat cho cả ba chế độ, giữ người nhận, tin đang tải và
bản nháp khi chuyển trang/chế độ. Bản nháp chưa gửi không được giữ sau khi
tải lại trình duyệt. Các thay đổi này nằm hoàn toàn trong staticv3.

Giao diện cập nhật mỗi 4 giây khi tab và khung chat hiển thị; thu nhỏ sẽ
tạm dừng tải lịch sử và không xác nhận đã đọc tin đến lúc cửa sổ ẩn.
Số tin chưa đọc cạnh menu và nút chat vẫn được cập nhật mỗi 4 giây ở các
trang khác, ẩn khi bằng 0, hiển thị `99+` khi vượt 99; không tạo thêm lượt
lấy danh bạ nền khi khung chat đang mở.
Tin chưa đọc tính theo người nhận; chỉ xác nhận
đến vị trí tin đã tải khi người dùng ở cuối hội thoại. Mỗi lần tải tối đa 50 tin;
nút **Xem tin nhắn cũ hơn** tải tiếp lịch sử trước đó.

## Lưu trữ và quyền truy cập

- Theo mẫu các module ĐATN hiện có, dùng bảng `post` với hai loại riêng
  `DATN_CHAT_THREAD` và `DATN_CHAT_MESSAGE`. Mỗi tin là một bản ghi, không
  nhét toàn bộ lịch sử vào một JSON. Dùng chỉ mục `post.code` để tìm tin của cặp.
- ID hội thoại ổn định theo tenant và cặp người dùng. ID tin theo hội thoại,
  người gửi và `client_id`; gửi lại cùng ID/nội dung trả tin cũ. Cùng ID nhưng
  khác nội dung trả 409. Khóa giao dịch PostgreSQL bảo vệ thứ tự tin, tạo hội
  thoại và số đã đọc giữa nhiều worker.
- Backend lấy người gửi từ session và kiểm tra lại quan hệ hướng dẫn ở mọi
  yêu cầu. Không nhận danh tính người gửi từ trình duyệt. Giới hạn cùng tenant,
  không trả trường xác thực hay hồ sơ nhân sự của người nhận.
- API Post, Bảng tin và các đường tải ảnh Post bị chặn đối với bản ghi chat.
  Nội dung trên giao diện được đưa vào DOM bằng `.text()`.

## Trợ lý AI ĐATN

Chọn **Tin nhắn mới → Trợ lý AI ĐATN** khi chưa từng trao đổi. Trợ lý dùng cùng cửa sổ nổi/thu nhỏ
và có lịch sử riêng cho từng tài khoản, kể cả khi chưa được phân công GVHD.
Câu hỏi gợi ý và nút mở chức năng tương ứng dùng được ở cả desktop/mobile.

Luồng tham khảo là `LivechatKnowledgeService.process_chat_query` trong
`D:\Chat\chatbot\application\controllers\widget\knowledge_service.py`:
chuẩn hóa tiếng Việt, chấm điểm theo tiêu đề/từ khóa/câu mẫu, xét ngữ cảnh,
hỏi lại khi có nhiều kết quả gần nhau và trả nội dung từ kho kiến thức.

- `application/controllers/chat_knowledge.json`: 16 chủ đề ĐATN được đối
  chiếu với các chức năng hiện có. Sửa file này và khởi động lại backend để
  nạp lại nội dung.
- `application/controllers/chat_assistant.py`: tra cứu hướng dẫn, hỗ trợ câu
  hỏi không dấu/viết tắt, hỏi tiếp ngữ cảnh, chọn hướng dẫn theo vai trò.
- Hỏi về đề tài/GVHD/SV chỉ đọc các quan hệ trong quyền tài khoản; lịch đợt
  và giới hạn mặc định được đọc từ thiết lập hiện hành. Khi không xác định
  được đợt, trợ lý nói rõ thay vì gán lịch hoặc chỉ tiêu của đợt khác.
- Hỏi hạn nộp trả lịch chung và hướng dẫn xem hạn riêng/gia hạn tại báo cáo.
  Hỏi điểm chỉ trả hướng dẫn xem điểm, không đọc điểm chưa công bố.
- Hỏi “các báo cáo tuần tôi nộp hết ch” đọc báo cáo thực tế của đề tài trong
  quyền tài khoản: đếm tuần có nội dung, phân biệt tuần đã mở, quá hạn sau
  gia hạn và chưa đến kỳ. Phiếu gia hạn trống không tính là bài đã nộp;
  nộp đủ và được duyệt đủ được báo riêng. Thiếu lịch hoặc có nhiều đề tài
  thì nói rõ giới hạn kiểm tra. Truy vấn này không tạo/cập nhật thiết lập.
- `peer_id=ai` luôn ánh xạ tới hội thoại riêng theo tenant và người đăng nhập.
  Câu hỏi/câu trả lời được lưu nguyên tử thành một cặp; gửi lại cùng ID không
  tạo câu trả lời trùng. Không dùng nội dung chat SV–GVHD làm đầu vào.

Khi chưa có `GROQ_API_KEY`, trợ lý dùng kho kiến thức như luồng tham khảo;
câu hỏi ngoài kho được trả thông báo chưa tìm thấy và các gợi ý. Khi cấu hình
key, câu hỏi học tập/lập trình được trả qua Groq kèm lịch sử AI gần đây và tài
liệu theo vai trò; các truy vấn số liệu cá nhân vẫn do backend xử lý trực tiếp.
Câu hỏi xin tư vấn triển khai đề tài đi qua Groq, khác với yêu cầu chỉ tra tên
đề tài. Lịch sử gửi ra ngoài loại cặp trả số liệu nội bộ và che định danh đã biết.
Xem [cấu hình, dữ liệu gửi đi và giới hạn Groq](groq.md). Không cần BGE worker,
SDK mới hoặc migration.

## API

Tiền tố: `/api/v1/datn/chat/contacts`, dùng cookie đăng nhập hiện có.

| Phương thức | Đường dẫn | Nội dung |
| --- | --- | --- |
| GET | Tiền tố, không thêm hậu tố | Danh bạ, xem trước tin cuối, số tin chưa đọc, `user_id` |
| GET | `/<peer_id>/messages` | 50 tin gần nhất theo thứ tự tăng dần |
| GET | `/<peer_id>/messages?before=N` | 50 tin ngay trước N |
| GET | `/<peer_id>/messages?after=N` | Tối đa 50 tin ngay sau N |
| POST | `/<peer_id>/messages` | JSON `{ "content": "…", "client_id": "<UUID>" }` |
| POST | `/<peer_id>/read` | JSON `{ "through": N }`, chỉ xác nhận đến N |
| GET | `/<peer_id>/info` | Thông tin hội thoại và số tin phía người đăng nhập |
| POST | `/<peer_id>/state` | `{action: "archive" / "restore" / "delete", through: N}`; `through` bắt buộc khi xóa |
| GET | `/<peer_id>/export` | Tải TXT toàn bộ lịch sử còn quyền xem ở phía mình |

Lịch sử trả `{objects, has_more}`. Không dùng đồng thời `before` và `after`.
Tin văn bản dài tối đa 4.096 ký tự; từ chối rỗng hoặc chứa NUL.
Thanh công cụ dưới lịch sử có emoji, gửi ảnh, đính kèm tệp và chèn liên kết.
Mỗi tin tối đa 5 tệp, mỗi tệp tối đa 25 MB; hỗ trợ JPG/PNG/GIF/WebP, PDF,
Word, Excel, PowerPoint, TXT/CSV, ZIP/RAR. Ảnh được kiểm tra định dạng và giới
hạn 25 triệu điểm ảnh; không nhận SVG/HTML/tệp thực thi. Có thể gửi riêng ảnh/
tệp mà không cần gõ nội dung. Tệp chờ gửi có nút gỡ hoặc thử tải lại khi lỗi.
Ảnh trong tin nhắn bấm để xem lớn/tải gốc; tệp có thẻ tên, dung lượng và nút tải.
Liên kết HTTP/HTTPS trong nội dung có thể bấm mở; server không truy cập link
để lấy preview. Trợ lý AI chỉ nhận văn bản, không nhận/chuyển ảnh tệp sang Groq.

Biểu tượng kính lúp ở đầu hội thoại tìm nội dung/tên tệp trên toàn bộ lịch sử
còn quyền xem, có phân trang kết quả cũ hơn, không chỉ tìm trong các tin đang
hiện trên màn hình. Thông tin bên phải có thư viện ảnh/tệp đã chia sẻ và nút
xem thêm. Tìm kiếm, thư viện, tải tệp và TXT đều tôn trọng mốc xóa phía tôi.
Chưa có thông báo đẩy khi đóng trang.
Nhóm dùng `peer_id=group:<UUID>` trên cùng API lịch sử/gửi/đã đọc.
GET `/api/v1/datn/chat/groups/candidates` trả các GVHD và SV được phép chọn.
POST `/api/v1/datn/chat/groups` nhận `{name, supervisor_id, member_ids, client_id}`;
`client_id` UUID chống tạo trùng khi thử lại. Nhóm lưu trong cùng loại Post riêng
với `tags.kind=group`, danh sách thành viên và GVHD; không cần đổi bảng.
Số chưa đọc là tổng tin người khác gửi trừ số đã nhận đến cursor; đọc/gửi nhóm
đều làm mới bản ghi sau khóa giao dịch để tránh mất bộ đếm khi nhiều worker gửi.
`peer_id=ai` dùng chung API lịch sử/gửi/đã đọc; POST nhận thêm `page` (hash route)
và `term_id` tùy chọn. Câu trả lời trợ lý có `route` và `suggestions` để mở chức
năng và gửi câu hỏi tiếp; nguồn trả lời là kho kiến thức ở trên.

## Tệp riêng, thành viên và tìm kiếm — cập nhật 23/12/2026

| Phương thức | Hậu tố sau `/contacts/<peer_id>` | Nội dung |
| --- | --- | --- |
| POST | `/uploads` | Multipart `file`, UUID `client_id`; trả metadata tệp chờ gửi |
| GET | `/attachments/<id>` | Xem ảnh/tải tệp theo quyền; `?download=1` để tải ảnh |
| DELETE | `/attachments/<id>` | Chỉ chủ sở hữu được gỡ tệp còn chờ gửi |
| GET | `/search?q=...&before=N` | 20 kết quả mới nhất theo nội dung hoặc tên tệp, tìm literal `%`/`_` |
| GET | `/media?before=N` | Các tin có ảnh/tệp, phân trang 20 tin |
| GET | `/members/candidates` | Người tạo/GVHD xem SV được phép thêm vào nhóm |
| POST | `/members` | `{member_ids:[UUID,...]}`, chỉ thêm người trong quan hệ hướng dẫn |

POST `/messages` nhận thêm `attachment_ids` (tối đa 5). Metadata được lấy từ
server, không tin tên/URL do client tự khai. Tệp phải do chính người gửi tải
lên đúng hội thoại, chỉ gắn vào một tin; gửi lại cùng client_id giữ nguyên một
tin. Tệp chưa gửi chỉ người tải lên được xem; sau gửi chỉ người còn quyền
hội thoại và còn nhìn thấy tin đó được tải. URL cho bên nhận được tạo theo
peer của bên nhận. Admin bị chặn như chat thường.

Dữ liệu tệp lưu bằng Post loại `DATN_CHAT_UPLOAD`, ngoài CRUD Bảng tin/upload
Post chung. Nội dung nhị phân nằm trong `private_uploads/datn_chat/<thread>/`,
không nằm trong thư mục static; URL không phải liên kết công khai. Response
có `no-store`, `nosniff`; tài liệu trả dạng tải xuống. Không cần migration.
Khi sao lưu/chuyển máy phải lưu cả DB và thư mục tệp riêng này. Tệp chờ gửi
được xóa khi người dùng gỡ; chưa có tác vụ tự dọn các upload bỏ dở sau khi đóng
trình duyệt. Thư mục này được loại khỏi Git.

## Xác minh ngày 22/12/2026

### Rà soát bổ sung ngày 23/12/2026 sau các chỉnh sửa giao diện

Cập nhật tiếp theo cho **Trả lời** theo giao diện mẫu: đã thay chèn văn bản
`>` bằng thanh xem trước riêng có nút hủy và liên kết `reply_to_id` trong tin
đã gửi. Chromium đạt **24/24 ca**, gồm giữ/hủy bản nháp trả lời, gửi lại cùng mã,
khung trích dẫn sau gửi và bố cục có thanh trả lời trên mobile/chat nổi. Backend
thử riêng đạt **47 yêu cầu HTTP**, bổ sung tải lại liên kết trả lời, chống lặp
theo tin gốc, từ chối nguồn không hợp lệ và không lộ nội dung nguồn đã ẩn/thu hồi.
Suite cuối **8/8 đạt** (ca chat bổ sung và 7 ca nghiệp vụ hiện có), dữ liệu/tệp
thử đã dọn. Các số 20/32 bên dưới ghi nhận lượt rà trước thay đổi Trả lời này.

Đã tái hiện và sửa 8 lỗi trong giao diện chat: vượt giới hạn 50 tin qua menu;
Escape không hủy chọn; mất focus khi đóng menu; mất focus khi chuyển hộp thoại;
yêu cầu danh sách ghim/đánh dấu cũ không bị hủy khi mở hộp thoại khác; không thử
lại thanh ghim sau lỗi mạng; đóng menu khi cuộn kéo lịch sử trở về tin cũ; ô
textarea sao chép thủ công bị bỏ khỏi thứ tự Tab của hộp thoại.

- Chromium: **20/20 ca đạt**, chạy render và sự kiện thật của ChatView với
  API mô phỏng. Bao gồm lịch sử/phân trang, escape HTML, trích dẫn/bản nháp,
  gửi lỗi rồi thử lại giữ client_id, ghim/bỏ ghim, menu/bàn phím, lỗi mạng,
  desktop/mobile 360px/chat nổi/cột thông tin và hủy view.
- API thật trên backend thử riêng, hai worker: **32 yêu cầu HTTP đạt**, dùng
  tài khoản tổng hợp. Kiểm tra quyền, gửi hai chiều/chống gửi lặp/xung đột,
  ghim/bỏ ghim, đánh dấu riêng, giới hạn 50 tin, ẩn riêng, tải/gửi/tải xuống tệp,
  quyền tệp trước gửi/sau thu hồi, tìm kiếm, thư viện, đã đọc và xuất TXT.
- Bộ nghiệp vụ hiện có: **7/7 ca đạt**. Lượt cuối gồm ca chat tạm thời và 7 ca
  hiện có, tổng **8/8**, kết quả ở `tests/results/business_current.json`.
  Đã dọn dữ liệu thử và tệp đính kèm; cấu hình gốc không đổi, SMTP tắt.
- Kiểm tra cú pháp JavaScript đạt. Không thay đổi backend hoặc cấu trúc DB.
  Chưa kiểm tra tải lớn, mọi trình duyệt, import/export toàn hệ thống hoặc
  chất lượng/phạm vi dữ liệu Groq trong lượt rà giao diện này. Các kết quả
  bên dưới là lịch sử, không phải toàn bộ đều được chạy lại trong lượt này.

Cập nhật 23/12 cho thanh công cụ: đã kiểm tra 125 yêu cầu HTTP về tải lên,
quyền xem/tải tệp, gửi chỉ tệp, chống gửi lặp, tìm literal/phân trang tin cũ,
xóa phía tôi, thư viện ảnh và quyền thêm thành viên. Kiểm tra bổ sung xác
nhận truy vấn thành viên thu hẹp cho ảnh/tệp cho cùng kết quả với quy tắc
quyền đầy đủ; không cache quyền qua các request khi gỡ phân công.
Chromium đã kiểm tra thêm thành viên, ảnh+tệp, chỉ ảnh, phía nhận tải tệp,
xem ảnh lớn, chèn link, emoji, tìm kiếm, thư viện, mobile 390px và cửa sổ nổi;
không có lỗi JavaScript. Upload multipart dùng fetch để không chịu header
JSON chung của jQuery. Bộ nhóm cũ tiếp tục qua, gồm 54 lượt gửi đồng thời,
thứ tự/phân trang, tạo/gửi chống trùng và thu hồi quyền; suite nghiệp vụ hiện
tại chạy lại 7/7. Các mục liệt kê bên dưới là minh chứng lịch sử.

Đã chạy trên máy chủ thử riêng hai worker, dùng tài khoản/dữ liệu tổng hợp và
Redis session DB riêng; không sửa tài khoản thật hoặc gửi email. Dữ liệu thử
được dọn sau kiểm tra. Không thêm/sửa file test trong repo.

- HTTP: chưa đăng nhập, sai vai trò, sai quan hệ, hai nguồn phân công,
  GVHD nhắn trước, gửi hai chiều, lịch sử và phân trang, dữ liệu biên,
  từ chối giả người gửi, thu hồi quyền khi gỡ phân công.
- HTTP: số chưa đọc/đã đọc không lùi và không đánh dấu tin mới ngoài cursor;
  gửi trùng cùng nội dung và xung đột nội dung; chặn lộ/sửa/xóa chat qua API chung.
- Đồng thời: 60 tin có thứ tự liên tục, 12 lượt gửi cùng `client_id` chỉ tạo một tin.
- Chromium: SV/GVHD trao đổi qua hai phiên, tải lịch sử cũ, tải lại trang,
  tìm danh bạ, escape HTML, mất phản hồi sau khi server đã nhận rồi gửi lại
  không trùng; desktop và mobile 390px có thể gửi tin; thu nhỏ dừng polling lịch sử.
- Chromium: số chưa đọc tại menu SV ở trang Đề tài và GVHD ở Dashboard,
  ẩn số sau khi đọc, tiếp tục nhận số mới khi rời chat; không nhân đôi lượt
  lấy danh bạ khi đang mở trang chat.
- Chromium: nhắn hai chiều trong cửa sổ nổi/trang đầy đủ; cùng một view và
  DOM qua các lần mở rộng/thu nhỏ; giữ người nhận/bản nháp khi chuyển trang;
  tin đến lúc thu nhỏ vẫn chưa đọc, mở lại cập nhật số; quay lại danh bạ,
  giao diện sáng/tối và khung/nút gửi nằm trong màn hình mobile 390px.
- Qua ba ca hồi quy hiện có: `test_01_unauthenticated_blocked`,
  `test_02_rbac_privilege_isolation`, `test_05_rubric_formula_boundaries_and_historical_invariance`.
- Kiểm tra cú pháp Python/JavaScript. Chưa đo tải nhiều người dùng đồng thời;
  60 lượt gửi chỉ xác minh tính đúng khi ghi đồng thời, không phải benchmark tải.
- Trợ lý: câu hỏi tiếng Việt không dấu, hỏi tiếp theo ngữ cảnh, gợi ý/nút mở
  đúng vai trò, dữ liệu cá nhân trong quyền tài khoản, lịch/hạn mức từ cấu hình,
  từ chối trả lời khi không đủ khớp, không tiết lộ điểm chưa công bố.
- Trợ lý: lịch sử SV/GVHD độc lập, không lộ qua API Post, bộ đếm đã đọc,
  lưu cặp hỏi/đáp chống trùng, chat người thật vẫn độc lập. Chromium xác minh
  cửa sổ nổi/trang đầy đủ/mobile, bản nháp khi thu nhỏ, escape HTML và thử lại
  khi mất phản hồi sau khi server đã lưu câu trả lời.
- Tình trạng báo cáo: kiểm tra câu trong ảnh, không dấu/viết tắt, chuyển về
  câu hỏi cách nộp, tuần tương lai, gia hạn còn/hết hiệu lực, phiếu trống,
  bài cần bổ sung, báo cáo trùng/đã xóa và phạm vi đề tài/tenant. Chromium
  xác minh số tuần thực tế, nút mở báo cáo và nút gửi trên mobile 390px.
- Nhóm: SV/GVHD tạo nhóm, giới hạn thành viên theo GVHD, quyền thành viên và
  thu hồi khi gỡ phân công, chặn API Post chung, tạo/gửi chống trùng, bộ đếm
  đã đọc độc lập, 54 lượt gửi đồng thời có thứ tự và phân trang đủ lịch sử.
- Chromium: SV tạo nhóm trên desktop, GVHD tạo trên mobile 390px, chọn/xem
  thành viên, escape tên nhóm, nhắn hai chiều, số chưa đọc ngoài chat,
  giữ bản nháp khi chuyển nổi/đầy đủ và giữ lịch sử sau tải lại. Ba ca hồi quy
  xác thực/phân quyền/rubric nêu trên tiếp tục đạt sau khi thêm nhóm.
- Danh sách hội thoại: Chromium kiểm tra ẩn người/AI/nhóm chưa có tin, chọn
  qua Tin nhắn mới, tự hiện khi gửi/nhận tin đầu, tìm kiếm, tải lại, truy cập
  AI trên mobile và chuyển qua/lại biểu mẫu tạo nhóm.
- Quản lý: API kiểm tra lưu trữ/khôi phục/xóa độc lập theo tài khoản,
  tin đến sau mốc xóa, mốc đã đọc không lùi, không lộ qua phân trang/export,
  xuất hơn 50 tin, thông tin nhóm, xóa rồi hỏi lại AI và từ chối người ngoài.
- Chromium: thông tin/TXT, hủy và xác nhận xóa, lưu trữ/khôi phục qua danh
  sách, người còn lại giữ lịch sử, cửa sổ khác cùng tài khoản bỏ phần đã xóa,
  có tin mới tự hiện lại, tải lại trang, nút quản lý trong mobile 390px.
