# XÂY DỰNG HỆ THỐNG HỖ TRỢ QUẢN LÝ, HƯỚNG DẪN VÀ THEO DÕI TIẾN ĐỘ ĐỒ ÁN TỐT NGHIỆP

ĐẠI HỌC ĐẠI NAM · KHOA CÔNG NGHỆ THÔNG TIN

BÁO CÁO ĐỒ ÁN TỐT NGHIỆP · NGÀNH CÔNG NGHỆ THÔNG TIN

Sinh viên: **Nguyễn Hương Giang** · MSSV **1771020234** · Lớp **CNTT 17-09**

Giảng viên hướng dẫn: **ThS. Lê Thái Bảo**

Hà Nội, 2026 · Bản kỹ thuật đối chiếu mã nguồn ngày 25/12/2026

## Tóm tắt

Đề tài xây dựng ứng dụng Web hỗ trợ quản lý vòng đời đồ án tốt nghiệp ở cấp
Khoa, từ đăng ký đề tài đến theo dõi tiến độ, duyệt tài liệu và tổng hợp điểm.
Hệ thống giải quyết bốn nhóm công việc: quản lý đợt và cảnh báo tương đồng
đề tài; kiểm soát báo cáo tuần và các mốc; trao đổi hai chiều có lịch sử;
phân công phản biện/Hội đồng và chấm Rubric độc lập. Backend sử dụng Python,
Gatco/Sanic, SQLAlchemy, PostgreSQL và Redis. Frontend sử dụng GonrinJS,
Backbone, RequireJS và cấu trúc module `staticv3`.

Đóng góp triển khai gồm chuẩn hóa tiếng Việt kết hợp TF-IDF 1–2 gram và
cosine; cổng G1/G2/G3 với lịch đợt, hạn và phiên bản tài liệu; cơ chế phiếu
riêng cho từng thành viên Hội đồng và snapshot Rubric. Các thao tác quan
trọng có phân quyền phía server, kiểm tra phiên bản và khóa giao dịch.
Chat riêng/nhóm và Groq được tích hợp như phần mở rộng, không thay thế các
quyết định học vụ từ dữ liệu nội bộ.

Các kết quả được báo cáo theo đúng phạm vi đã đo. Bộ K15 tự soạn gồm 70 ca;
10 ca trùng bổ sung đạt 9/10 cảnh báo đúng nhóm Top-3 vượt ngưỡng, 10 ca khác
không cảnh báo nhầm. Đây chưa phải nhãn được GVHD thẩm định. Bộ kiểm thử
nghiệp vụ lưu trong repo xác minh phân quyền, hạn, phiếu HĐ, mốc và lịch sử
hồ sơ. Các hạn chế về dữ liệu đánh giá, tải đông người và dữ liệu gửi AI
được nêu rõ, không suy diễn thành đã nghiệm thu toàn bộ.

## Mục lục

1. Chương 1. Tổng quan và bài toán
2. Chương 2. Cơ sở lý thuyết và công nghệ
3. Chương 3. Phân tích và thiết kế hệ thống
4. Chương 4. Triển khai và thực nghiệm
5. Chương 5. Kết luận và hướng phát triển

Cuối báo cáo: tài liệu tham khảo. Sơ đồ và bảng minh chứng nằm trong chương
3–4; hướng dẫn vận hành và ma trận nghiệm thu là các tệp bàn giao đi kèm.

## Danh mục viết tắt

| Viết tắt | Diễn giải |
| --- | --- |
| ĐATN | Đồ án tốt nghiệp |
| GVHD / GVPB / HĐ | Giảng viên hướng dẫn / phản biện / Hội đồng |
| OBE / CLO | Giáo dục theo chuẩn đầu ra / chuẩn đầu ra học phần |
| RBAC | Phân quyền dựa trên vai trò |
| TF-IDF | Trọng số tần suất thuật ngữ và nghịch đảo tần suất tài liệu |
| API / SPA | Giao diện lập trình / ứng dụng Web một trang |
| JSONB | Kiểu dữ liệu JSON nhị phân trong PostgreSQL |

# CHƯƠNG 1. TỔNG QUAN VÀ BÀI TOÁN

## 1.1. Bối cảnh

ĐATN cần phối hợp sinh viên, giảng viên, giáo vụ và Hội đồng trong cùng một
đợt có nhiều hạn nộp. Khi thông tin phân tán trong bảng tính, tệp Word và nhóm
nhắn tin, người quản lý khó xác định bản tài liệu nào đang được duyệt, ai
chưa báo cáo, hoặc điểm thành phần đã được khóa hay chưa. Bài toán không chỉ
là lưu danh sách đề tài; cần biểu diễn trạng thái, quyền thao tác và lịch sử
chuyển trạng thái để người dùng đối chiếu được quyết định.

Đề cương gốc xác định bốn hạn chế: rà soát trùng phạm vi nghiệp vụ thủ công;
tiến độ thiếu minh chứng; thất lạc các phiên bản nộp/nhận xét; tổng hợp Rubric
dễ sai số. Báo cáo sử dụng mô tả này làm đầu vào yêu cầu. Không trình bày
phỏng vấn hoặc thống kê khảo sát thực địa như kết quả đã thực hiện nếu chưa
có biên bản tương ứng.

## 1.2. Mục tiêu và phạm vi

Mục tiêu tổng quát là hỗ trợ quản lý khép kín đồ án ở cấp Khoa. Mục tiêu kỹ
thuật gồm kiểm tra tương đồng tên/mô tả đề tài trong kho nội bộ; quản lý báo
cáo có minh chứng; nộp–duyệt tài liệu theo mốc; chấm điểm độc lập và xuất dữ
liệu phục vụ biên bản. Phạm vi loại trừ kiểm tra đạo văn toàn văn trên
Internet, học phí và xét nợ môn tự động từ hệ thống đào tạo của trường.

| Nhóm người dùng | Công việc chính |
| --- | --- |
| Giáo vụ/Bộ môn — Admin | Tạo đợt, danh mục, người dùng; duyệt đề tài; cấu hình lịch và Rubric; phân công, công bố |
| GVHD/GVPB | GVHD duyệt tiến độ và mốc; GVPB chấm phần được phân công |
| Hội đồng | Chấm phiếu cá nhân theo tiêu chí, theo dõi đủ phiếu và cảnh báo lệch |
| Sinh viên | Đăng ký, nộp báo cáo/tài liệu, xem nhận xét, trao đổi và xem điểm đã công bố |

Một giảng viên có thể mang nhiều vai trò nghiệp vụ tùy đề tài. Quyền GVHD,
GVPB hoặc thành viên HĐ phải được đối chiếu với phân công của chính đề tài,
không chỉ dựa vào nhãn tài khoản `lecturer`.

## 1.3. Các mốc và tiêu chí chấp nhận

Lộ trình đề cương gồm G1 đề cương, G2 kiểm tra giữa kỳ, G3 nộp quyển/kiểm soát
chất lượng và G4 bảo vệ. G1–G3 được triển khai thành cổng nộp–duyệt; G4 đi
qua hồ sơ bảo vệ, lịch Hội đồng, chấm và công bố điểm. Ngày mở/hạn thuộc đợt,
do Admin cấu hình; ngày trong đề cương K17 không được gán cứng cho mọi khóa.

Theo lựa chọn người dùng, cả G1/G2/G3 phải đạt trước khi xét đủ điều kiện bảo
vệ. Không có chức năng bỏ qua mốc của Admin. Gia hạn vẫn được phép nhưng có
lý do và lịch sử. Báo cáo đã đạt hoặc mốc đã duyệt không được sinh viên sửa
ngầm. Thao tác chấm phải giữ cấu hình sử dụng và điểm kín trước công bố.

Các chỉ tiêu đánh giá phải có mẫu số và phạm vi. Tìm được đích trong Top-3
khác với cảnh báo đúng đích vượt ngưỡng. Tương tự, xuất được tệp PDF hợp lệ
khác với đối chiếu đầy đủ mọi dòng trên biên bản. Ma trận nghiệm thu phân
biệt những mức bằng chứng này.

## 1.4. Phương pháp thực hiện

Quá trình thực hiện dựa trên đối chiếu đề cương, đọc cấu trúc dữ liệu và luồng
API, bổ sung các nhánh thiếu rồi kiểm tra bằng tài khoản tổng hợp. Các lỗi
liên quan phiên bản và quyền truy cập được kiểm tra ở server; giao diện chỉ
hướng dẫn thao tác. Kết quả đo lịch sử và kết quả mới được lưu riêng để tránh
ghi đè số liệu. Nhãn tự soạn được giữ trạng thái chưa thẩm định.

# CHƯƠNG 2. CƠ SỞ LÝ THUYẾT VÀ CÔNG NGHỆ

## 2.1. Biểu diễn văn bản và TF-IDF

Một đề tài được biểu diễn bằng tiêu đề và mô tả. Tiền xử lý chuyển Unicode
về NFC, chữ thường, bỏ dấu câu, chuẩn hóa cách gọi chuyên ngành và loại các
cụm chung như “xây dựng hệ thống”. Hệ thống không bỏ dấu tiếng Việt. Đặc
trưng gồm từ đơn và cặp từ liền kề; đây là word 1–2 gram, không phải mô hình
ngữ nghĩa học sâu hoặc bộ tách từ tiếng Việt hoàn chỉnh.

Trọng số trong mã nguồn sử dụng `tf_weight = 1 + ln(tf)` và
`idf = ln((1 + N)/(1 + df)) + 1`. Tiêu đề đóng góp hai lần tần suất, mô tả
một lần trước khi tính TF. Vector tài liệu được chuẩn hóa L2 để giảm ảnh
hưởng độ dài. Lý thuyết TF-IDF và mô hình vector tham khảo [1], [2]; công
thức làm trơn và chuẩn hóa cụ thể là lựa chọn triển khai của dự án.

## 2.2. Cosine, xếp hạng và ngưỡng

`cos(q,d) = dot(q,d) / (norm(q) * norm(d))`. Hệ thống xếp theo điểm thực,
sau đó làm tròn tỷ lệ phần trăm hai chữ số để hiển thị. Tự so sánh với đề
tài đang sửa được loại bằng ID. Kho ứng viên gồm các đề tài không bị xóa và
không ở trạng thái từ chối, kể cả khóa trước; vì vậy không giới hạn API thực
tế vào một đợt duy nhất.

| Mức | Điều kiện | Cách sử dụng |
| --- | --- | --- |
| Xanh | Điểm <35% | Chưa vượt ngưỡng, không chứng minh hoàn toàn khác |
| Vàng | 35% <= điểm <60% | Cần xem lại phạm vi và nội dung |
| Đỏ | Điểm >=60% | Tương đồng văn bản cao, cần giảng viên quyết định |

Các từ đồng nghĩa như chấm công/điểm danh và gương mặt/khuôn mặt được gom
khái niệm để giảm lệch cách viết. Bigram chưa có trong kho được loại khỏi
vector truy vấn, tránh phạt lặp khi đổi thứ tự từ; từ đơn mới vẫn giữ để
không đẩy các bài toán khác chỉ dùng chung công nghệ lên điểm cao. Đây là
heuristic cần kiểm chứng bằng dữ liệu đa lĩnh vực, không phải bảo đảm phát
hiện mọi cặp diễn đạt lại. Điểm tương đồng không phải xác suất trùng.

## 2.3. RBAC và kiểm soát theo đối tượng

RBAC xác định nhóm quyền lớn: Admin, giảng viên và sinh viên. Các vai trò
GVHD/GVPB/HĐ được bổ sung bằng quan hệ phân công theo đề tài. Kiểm tra theo
đối tượng ngăn tài khoản hợp lệ đọc hoặc ghi đề tài không thuộc phạm vi.
Kiểm tra này phải đặt ở API, kể cả khi frontend đã ẩn nút.

Phiên đăng nhập được lưu qua Redis và cookie; không đặt API key Groq ở
JavaScript. Các loại dữ liệu `Post` nghiệp vụ riêng bị chặn khỏi CRUD Bảng
tin. Cần bảo vệ cả GET đơn, GET nhiều và cập nhật thông qua đường đi phụ,
không chỉ endpoint nghiệp vụ chính.

## 2.4. Giao dịch, phiên bản và Audit Trail

Hai người có thể gửi đồng thời hoặc mở cùng một form cũ. Hệ thống kết hợp
khóa giao dịch PostgreSQL với kiểm tra phiên bản. Khóa tuần tự hóa cập nhật
liên quan; token phiên bản phát hiện form cũ để trả `409` thay vì ghi đè.
Lịch sử tài liệu lưu snapshot bản trước; lịch sử sự kiện lưu thao tác, người,
thời điểm và lý do. Hai loại lịch sử phục vụ các câu hỏi khác nhau và không
thay thế nhau.

PostgreSQL JSONB [3] phù hợp dữ liệu nghiệp vụ có nhiều cấu trúc mở rộng,
nhưng các khóa `project_id`, `grader_id` bên trong JSON không tự trở thành
foreign key của DB. Ứng dụng phải xác minh tham chiếu và quyền. Sơ đồ ERD
phân biệt khóa ngoại ORM với quan hệ logic trong JSONB.

## 2.5. Rubric và snapshot

Điểm một phiếu được tính từ các tiêu chí `CLO`, điểm và trọng số. Điểm HĐ là
trung bình các phiếu thành viên hợp lệ duy nhất trong roster; chỉ tổng hợp
khi mọi người đã nộp. Điểm tổng kết là tổng điểm GVHD, GVPB và HĐ nhân trọng
số thành phần. Trọng số và tiêu chí cấu hình động; bản chấm phải lưu snapshot
để thay mặc định sau này không làm đổi bảng điểm đã chấm.

Mã hiện tại làm tròn điểm phiếu, trung bình HĐ và tổng kết đến hai chữ số.
Các ca kiểm tra dùng Decimal độc lập để đối chiếu theo các bước này. Không
coi hai biểu diễn số nhị phân tương đương như `8.029999999999999` và `8.03`
trong XLSX là sai lệch một phần trăm điểm; vẫn kiểm tra sai số dưới `10^-12`
và giá trị hai chữ số phải giống nhau.

## 2.6. Ngăn xếp triển khai

Backend bất đồng bộ dùng Gatco/Sanic, ORM SQLAlchemy và PostgreSQL; Redis
phục vụ phiên. Frontend `staticv3` tổ chức View, HTML template và CSS riêng.
XlsxWriter xuất bảng tính; fpdf2 xuất PDF Unicode. Chat AI gọi Groq qua HTTPS
theo giao diện tương thích OpenAI [4]. Đây là thành phần tùy chọn, có chế độ
hướng dẫn local khi không cấu hình key.

# CHƯƠNG 3. PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG

## 3.1. Yêu cầu chức năng

| Nhóm | Đầu vào và đầu ra |
| --- | --- |
| Đợt/đề tài | Cấu hình đợt, giới hạn hướng dẫn, đăng ký, phê duyệt và danh sách theo quyền |
| Chống trùng | Tên/mô tả → Top-K, điểm, mức và cụm từ chung; giảng viên quyết định |
| Báo cáo tuần | Công việc và minh chứng → trạng thái nộp, đánh giá, cảnh báo, lịch sử |
| Mốc G1–G3 | Lịch đợt, tài liệu, nhận xét → trạng thái phiên bản và điều kiện chuyển mốc |
| Giao tiếp | Tin nhắn, nhóm, lịch họp, RSVP và ticket → trao đổi có phạm vi và lịch sử |
| Bảo vệ | Hồ sơ, phân công, roster, phiếu Rubric → tổng hợp, cảnh báo lệch, công bố, Excel/PDF |

Yêu cầu phi chức năng gồm phân quyền server, tính toàn vẹn khi cập nhật đồng
thời, thời gian phản hồi phù hợp thao tác học vụ và khả năng truy vết. Không
dùng lưu trữ trên trình duyệt làm nguồn dữ liệu chính cho báo cáo hoặc điểm.

## 3.2. Kiến trúc tổng thể

Trình duyệt tải SPA từ `/v3/`, đăng nhập qua API và gửi cookie cho các yêu
cầu tiếp theo. Middleware kiểm tra đăng nhập; controller xác minh quyền theo
đề tài và chuyển dữ liệu qua ORM. PostgreSQL giữ bản ghi nghiệp vụ. Tệp hồ
sơ được lưu trong `uploads/datn_defense/<project_id>/` và tải qua API có
kiểm soát quyền. Redis giữ session và lease điều phối lượt AI, không giữ thay
bản sao tài liệu. Tệp chat/mốc cũng lưu riêng và cần sao lưu cùng metadata.

Chat AI đi qua backend: câu hỏi nội bộ có thể trả từ dữ liệu được phép đọc;
câu hỏi tổng quát có thể đi tới Groq. Điều này giúp khóa không xuất hiện ở
frontend nhưng không tự giải quyết mọi vấn đề riêng tư của văn bản nhập tự
do. Chính sách dữ liệu và các giới hạn được trình bày ở chương 5.

![Kiến trúc triển khai](../diagrams/architecture.png)

## 3.3. Mô hình dữ liệu

![ERD vật lý và quan hệ logic](../diagrams/erd.png)

| Thành phần | Khóa và dữ liệu chính | Ghi chú |
| --- | --- | --- |
| `employee` | `id`, tên, mã, vai trò, `tags` | Tài khoản và thông tin nghiệp vụ |
| `project` | `id`, `author_id`, mã/tên, khóa/đợt, trạng thái | `author_id` có FK đến employee |
| `projects_employees` | `id`, `project_id`, `employee_id`, `role_code` | Hai FK liên kết thành viên và đề tài |
| `post` | `id`, `category_name`, `tags`, thời điểm | Lưu nhiều loại nghiệp vụ, Post không có FK ORM đến project |
| `activity_log` | `id`, `user_id`, `project_id`, hành động, thay đổi | Quan hệ ID ở mức ứng dụng |
| `system_settings.json` | `terms`, cấu hình mặc định | Đợt không phải một bảng ORM độc lập trong mã hiện tại |

Các loại Post quan trọng gồm `DATN_WEEKLY_REPORT`, `DATN_MILESTONE`,
`DATN_DEFENSE_RECORD`, `DATN_COUNCIL`, `DATN_DEFENSE_GRADE`, `DATN_CHAT_THREAD`
và `DATN_CHAT_MESSAGE`. Dùng cùng bảng không có nghĩa cùng phạm vi truy cập;
mỗi nhóm có controller và guard riêng.

`DATN_MILESTONE` lưu hai kiểu: lịch theo `term_id` và bản mốc theo
`project_id + gate`. Mỗi bản mốc có `revision`, `submission`, `review`,
`revisions`, `events`, `extended_until`. Cấu hình lịch có revision riêng để
không ghi đè lịch mới bằng form cũ. Các quan hệ này được thể hiện nét đứt
trong ERD, tránh mô tả sai thành ràng buộc foreign key đã tồn tại.

## 3.4. Thiết kế máy trạng thái mốc

`Chưa nộp → Chờ duyệt → Đã đạt` hoặc `Chờ duyệt → Cần bổ sung → Chờ duyệt`.
Nộp lại tăng revision và chụp bản trước cùng nhận xét. Khi đã đạt, sinh viên
không sửa tại chỗ. Chỉ nhận xét bản đang chờ; form có revision cũ nhận
`STALE_VERSION`. Giảng viên chỉ duyệt đề tài mình hướng dẫn, không phải mọi
đề tài trong đợt.

Điều kiện nộp gồm lịch đã cấu hình, trong khoảng mở–hạn hoặc gia hạn, mốc
trước đã đạt và trạng thái cho phép nộp. Gia hạn không tự đánh dấu đạt, không
bỏ qua mốc trước. Backend tính hạn theo UTC+7, không tin đồng hồ trình duyệt.
Khi cả ba mốc đạt, GVHD mới được xét hồ sơ đủ điều kiện bảo vệ.

![Luồng trạng thái](../diagrams/workflow.png)

## 3.5. Lịch sử tài liệu

Báo cáo tuần giữ toàn bộ revisions được lưu từ thời điểm tính năng đầy đủ có
hiệu lực; không cắt 15 bản cuối. Mốc giữ snapshot nộp cũ và review tương ứng.
Hồ sơ bảo vệ giữ quyển, slide, link nguồn/demo, ghi chú, người và thời điểm
nộp, trạng thái xét duyệt ở từng phiên bản trước khi thay bản hiện hành.
Lịch sử hồ sơ không chứa điểm chấm kín trong snapshot tài liệu.

Không thể suy ra nội dung phiên bản đã bị ghi đè trước khi có lịch sử. Báo
cáo đánh dấu giới hạn dữ liệu cũ thay vì tạo bản hồi tố giả. Các tệp upload
vẫn cần được sao lưu cùng DB để URL phiên bản cũ tiếp tục tải được.

## 3.6. Thiết kế chấm và công bố

Một phiếu HĐ được xác định bằng đề tài, Hội đồng và ID người chấm. ID người
chấm lấy từ session; tham số giả danh không được phép thay phiếu người khác.
Thành viên chấm đầy đủ tiêu chí, sửa phiếu của mình trước khóa, giữ revisions.
Điểm và snapshot của thành viên khác bị loại khi serialize cho người chưa
được xem. Admin có quyền kiểm soát toàn bộ để xử lý chênh lệch.

Trước khi công bố, API kiểm tra đủ người, đủ điểm thành phần và snapshot
Rubric. Công bố nhiều đề tài là giao dịch nguyên tử: một ID không hợp lệ sẽ
không để một phần danh sách đã công bố. Sau công bố điểm bị khóa; mở khóa
phải có lý do và thu hồi công bố. Các bảng điểm lịch sử không tự tính lại
theo trọng số mặc định mới.

## 3.7. Hợp đồng API chính

| API | Quyền và nội dung |
| --- | --- |
| `POST /api/v1/datn/projects/check-similarity` | Đã đăng nhập; trả ứng viên có điểm và ngưỡng |
| `GET /api/v1/datn/weekly-reports` | Đọc theo phạm vi đề tài |
| `POST /api/v1/datn/weekly-reports` | SV nộp trong cổng hợp lệ |
| `GET /api/v1/datn/milestones?project_id=...` | SV/GVHD liên quan và Admin đọc trạng thái/lịch sử |
| `POST /api/v1/datn/milestones/config` | Admin lưu lịch G1–G3 theo đợt |
| `POST /api/v1/datn/milestones/action` | Nộp, duyệt hoặc gia hạn theo quyền và revision |
| `POST /api/v1/datn/defense/submission` | Lưu phiên bản hồ sơ cuối kỳ |
| `POST /api/v1/datn/defense/eligibility` | GVHD/Admin xét, chặn đủ điều kiện khi thiếu mốc |
| `POST /api/v1/datn/defense/grade` | Lưu điểm theo vai trò và snapshot |
| `POST /api/v1/datn/defense/publish` | Admin công bố/khóa hoặc mở khóa có lý do |

# CHƯƠNG 4. TRIỂN KHAI VÀ THỰC NGHIỆM

## 4.1. Tổ chức mã nguồn

Controller nghiệp vụ nằm trong `application/controllers/`; model kế thừa
trong `application/models/`. Mỗi màn hình `staticv3/app/<module>/` có View
JavaScript và template trong `tpl/`; CSS theo module ở `staticv3/css/`.
Màn Mốc đồ án được khai báo trong nav/router và không tạo một hệ frontend
khác song song. Bộ kiểm thử, kết quả và tài liệu xuất được lưu cùng repo.

Những điểm sửa quan trọng gồm bỏ cắt lịch sử tuần, thêm kiểm tra phiên bản,
khóa giao dịch, lưu phiếu HĐ riêng, snapshot Rubric, module mốc và lịch sử hồ
sơ cuối kỳ. Không tạo migration trong đợt hoàn thiện này; dữ liệu mới dùng
Post JSONB hiện có. Khi chuyển môi trường vẫn cần chuẩn bị CSDL đúng cấu
trúc của dự án, không suy diễn đã có bộ cài sạch tự động.

## 4.2. Giao diện và thao tác

Màn Mốc đồ án hiển thị thanh tiến trình ba mốc theo thứ tự, ngày mở/hạn, trạng thái, tài liệu
và nhận xét; form popup dùng để nộp, duyệt hoặc gia hạn. Lịch sử có thể mở
xem từng phiên bản. Cấu hình Admin tại Cài đặt nêu rõ phạm vi toàn đợt để tránh nhầm là
chỉ đổi lịch cho đề tài đang chọn. Lỗi phía server như `STALE_VERSION` và
`GATE_LOCKED` được trả về ngay trong popup.

Chat cung cấp danh sách đã có trao đổi, số chưa đọc, nhóm, lưu trữ/xóa phía
người dùng và xuất TXT; có chế độ nổi/thu nhỏ. Các hành vi này là hỗ trợ
giao tiếp, không cho phép sửa quyết định duyệt hoặc điểm bằng nội dung chat.
Thông tin học vụ vẫn lấy từ các API có phân quyền.

![Mốc đồ án: nộp lại và xem nhận xét của phiên bản trước bằng tài khoản tổng hợp](../demo/02-sinh-vien-lich-su.png)

![Hội đồng: phiếu cá nhân theo tiêu chí, dữ liệu trình diễn tổng hợp](../demo/04-hoi-dong-phieu-rieng.png)

## 4.3. Phương pháp kiểm thử

Bộ nghiệp vụ được chạy qua HTTP trên backend riêng hai worker bằng
`tests/run_business_checks.py`. Runner sao chép settings, tạo namespace đợt
riêng, tắt SMTP và dùng các tài khoản tổng hợp. Cleanup được đăng ký trước
khi tạo fixture; cuối lượt đếm lại các tài khoản, đề tài, Post và Hội đồng
còn lại, kiểm tra checksum settings gốc.

Các nhóm kiểm tra gồm: chưa đăng nhập; leo thang quyền; báo cáo theo hạn;
xung đột GVHD/GVPB; đủ phiếu HĐ; chấm kín; dữ liệu số không hợp lệ; cập nhật
đồng thời; lịch sử; snapshot sau thay cấu hình; Excel/PDF; công bố nguyên
tử; khóa và mở khóa có lý do. Phần bổ sung kiểm tra lịch mốc, nộp lại, quyền
duyệt, thứ tự mốc và điều kiện bảo vệ, cùng 18 lần nộp hồ sơ cuối kỳ.

Lượt kiểm thử sau bổ sung mốc có 7 phương thức; kết quả mới nhất nằm trong
`tests/results/business_current.json` và `business_alternate.json` kèm hash
mã test. Bộ cũ 5/5 ngày 15/12 không được dùng thay kết quả này. Ca PDF chỉ
xác nhận tệp hợp lệ; kiểm tra trực quan giao diện và video được lưu riêng.

## 4.4. Thực nghiệm chống trùng

Trên snapshot của bộ phát triển cũ, bản v2 tìm đúng đích Top-3 ở 23/24; đúng
đích và vượt ngưỡng ở 22/24 (91,67%), tăng từ 17/24 (70,83%). Tuy nhiên có
1/5 ca âm tạm thời bị cảnh báo. Ca quản lý phòng khám nha khoa so với phòng
khám được giữ nguyên nhãn tạm thời, không đổi nhãn để tăng chỉ số.

| Bộ K15 | Ca trùng đúng nhóm Top-3 và >=35% | Ca khác bị cảnh báo nhầm |
| --- | --- | --- |
| Hiệu chỉnh | 10/10 | 0/6 |
| Kiểm tra trong phát triển | 20/20 | 0/10 |
| Bổ sung sau khi chốt thuật toán | 9/10 | 0/10 |

Bốn ca giao thoa được báo riêng, hai ca vượt ngưỡng đúng nhóm. Ca trùng bỏ
sót ở phần bổ sung đạt 34,46%, vẫn dưới 35%; không hạ ngưỡng để biến thành
đạt. Nhãn đều do trợ lý soạn và chưa được GVHD duyệt; phần đã xem khi phát
triển không phải holdout mù. Kho thử K15 chỉ gồm 8 đề tài, 5 nhóm nghiệp vụ,
không đại diện toàn hệ thống. Mẫu 9/10 không chứng minh tỷ lệ tổng thể >=90%.

Danh sách ca, điểm, phiên bản thuật toán và phiếu thẩm định trống được lưu ở
`benchmarks/results/k15_v2/`. Cần bổ sung nhãn thực tế độc lập trước nghiệm
thu chỉ tiêu chống trùng trong đề cương.

## 4.5. Hiệu năng và tính đúng

API similarity được gọi 100 lần tuần tự có đăng nhập, kho 425 đề tài gồm một
fixture tạm, không lỗi, p95 199,96 ms. Cả 8 đề tài K15 đang hoạt động cho
kết quả kiểm tra lẻ/hàng loạt giống nhau và loại chính mình. Đây là phép đo
local, không phải thử tải nhiều người đồng thời.

Cập nhật 25/12: gom quan hệ tổng quan theo lô giảm trường hợp Admin từ 660
truy vấn trong handler xuống 3. Đối chiếu 15 trường hợp ba vai trò/bốn đợt
và toàn bộ cho dữ liệu tương đương. HTTP sau sửa N=100 local, kho hiện có
426 đề tài chưa xóa: similarity p95 123,45 ms, báo cáo tuần 89,42 ms và
tổng quan 175,49 ms, không lỗi HTTP. Trước sửa tổng quan N=20 p95 1.302,23 ms.
Hai lượt khác cỡ mẫu và máy không cô lập; không gọi đây là thử tải đông người.

Groq dùng aiohttp async; payload đã che được chuẩn bị trước khi thả giao dịch
DB. Sau chờ provider phải kiểm tra lại quyền và lưu nguyên cặp hỏi/đáp.
Lease Redis điều phối lượt AI cùng hội thoại, tin người thật vẫn gửi được.
Bộ mở rộng chín ca lõi/chat/concurrency đạt; provider giả lập, không đo tốc độ
sinh câu trả lời Groq thật. Bộ che/SMTP 43 ca và provider/lease 13 ca đạt.
Chi tiết, CSV và giới hạn đo tại plans/20261225-ai-overview-performance/.

Các bài chấm điểm được chạy thêm cấu hình 20%/25%/55% cho GVHD/GVPB/HĐ,
ba tiêu chí 20%/50%/30% để phát hiện mã tính cố định theo mẫu. Thay mặc định
sau khi bắt đầu chấm không làm đổi snapshot/điểm bảng cũ. Excel được đọc lại
các ô điểm để đối chiếu với phép tính độc lập, không chỉ kiểm tra HTTP 200.

## 4.6. Khả năng tái lập

Mã nguồn benchmark, fixture, CSV và JSON được giữ trong repo. Báo cáo mới
không ghi đè kết quả lịch sử. Video dùng các đối tượng tổng hợp, quay thao
tác giao diện đang gọi API thật tại máy thử; không dùng dữ liệu người dùng
thật để minh họa. Bộ bàn giao có nguồn Markdown/Mermaid/nội dung slide và
script xuất để người nhận chỉnh sửa, không chỉ có PDF khóa nội dung.

## 4.7. Cập nhật chức năng và xác thực ngày 25/12

Người dùng tự bật Authenticator từ menu tài khoản: QR liên kết, trang OTP
riêng sau mật khẩu và mã dự phòng một lần. Backend ép đổi mật khẩu với mọi
API nghiệp vụ cho đến khi hoàn tất, kể cả phiên đang mở. API Post cũ đã
loại bản ghi báo cáo nội bộ; upload công việc kiểm tra quyền và quan hệ đích.

Admin cấu hình G1–G3 tại Cài đặt theo đợt. Sinh viên nộp file từ máy tối đa
25 MB hoặc link, không phải nhập nội dung/kết quả. Có nộp lại khi điều kiện
cho phép và giữ lịch sử; panel lịch sử hồ sơ cuối kỳ tại Mốc đồ án đã bỏ,
API hồ sơ vẫn giữ submission_revisions. Màu báo cáo tính theo hạn gia hạn;
lịch Hội đồng từ chối ca kết thúc sang ngày sau, chọn giảng viên có tìm tên.

Chat /ai hỏi ngay trong cuộc trao đổi đang mở, có ảnh/tệp/link, tìm tin và
menu tùy chọn. Chỉ câu hỏi chủ động được gửi ra AI, không tự mang lịch sử
người thật. Che định danh, URL và các mẫu bí mật trước HTTP; nhận diện theo
mẫu vẫn có thể bỏ sót/che dư, không chứng nhận ẩn danh tuyệt đối. SMTP legacy
dùng EMAIL_* chung, đã bỏ credential trong mã; chủ tài khoản cần thay các
giá trị từng xuất hiện trong source cũ.

Bộ kiểm chứng độc lập có snapshot 424 đề tài, phiếu Excel/CSV 70 câu mới,
khóa phiên bản và bộ tính Precision/Recall theo cặp. Hiện 0/70 câu được GVHD
duyệt, trạng thái pending_review, không có kết quả nghiệm thu ≥90% mới.
7 ca hồi quy chống trùng và 22 ca kiểm tra công cụ thẩm định đạt; không thay
nhãn người thật bằng dữ liệu trợ lý tự soạn.

# CHƯƠNG 5. KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN

## 5.1. Kết quả đạt được

Hệ thống đã triển khai các thành phần lõi tương ứng bốn nhóm nghiệp vụ của
đề cương. Việc đưa mốc G1–G3 thành máy trạng thái có phiên bản khắc phục
khác biệt giữa nhãn giai đoạn và một cổng nộp–duyệt thực sự. Hồ sơ cuối kỳ
có lịch sử tài liệu; phiếu HĐ tách từng thành viên và dùng snapshot Rubric;
các quyết định công bố/khóa được kiểm tra ở server.

Đối với chống trùng, v2 xử lý thêm từ đồng nghĩa, từ mang nghĩa và xếp hạng
trước làm tròn, đạt cải thiện trên bộ phát triển. Bộ K15 cung cấp tình huống
tái lập và danh sách ca chưa đạt để tiếp tục kiểm chứng. Chat/AI mở rộng
trải nghiệm hỗ trợ nhưng không tự phê duyệt dữ liệu học vụ.

## 5.2. Hạn chế và điều kiện nghiệm thu còn lại

Thứ nhất, nhãn chống trùng chưa được thẩm định độc lập và mẫu ít nhóm nghiệp
vụ; chưa đủ căn cứ xác nhận mục tiêu >=90% trong thực tế. Thứ hai, tổng quan đã đạt p95 dưới một giây ở phép đo local tuần tự;
vẫn cần thử tải đông người trên môi trường nghiệm thu. Thứ ba, chưa chạy mọi
tổ hợp import/export, phân công và nội dung/bố cục PDF. Thứ tư, bản cài mới
cần quy trình cung cấp bản sao DB được phép và kiểm chứng phục hồi.

Đối với Groq, backend đã có biện pháp che định danh đã biết và không gửi các
cặp trả lời số liệu nội bộ vào lịch sử ngoài. Tuy nhiên chưa chứng minh nhận
diện mọi dữ liệu nhạy cảm trong văn bản tự do. Đây là khoảng trống so với
cam kết dữ liệu trong đề cương, cần chính sách và kiểm tra bổ sung trước khi
nghiệm thu xử lý dữ liệu thật. Không tuyên bố các biện pháp hiện có là ẩn
danh hoàn toàn hoặc đã được nhà trường phê duyệt.

## 5.3. Hướng phát triển

Ưu tiên tiếp theo là GVHD thẩm định cặp trùng/giao thoa/khác, thu thập bộ
kiểm chứng mới ở nhiều lĩnh vực và đóng băng phép đo trước đánh giá. Về vận
hành, cần đo lại overview, giảm truy vấn tổng hợp và thử tải đồng thời.
Về dữ liệu, hoàn thiện cơ chế giảm thiểu thông tin gửi AI, lưu trữ/sao lưu
tệp và kiểm chứng phục hồi trên máy nhận bàn giao.

Các thay đổi tiếp theo phải giữ khả năng truy vết phiên bản, không tính lại
bảng điểm lịch sử theo cấu hình mới, và mở rộng kiểm thử theo luồng đầu-cuối.
Hồ sơ bàn giao này cung cấp đầu vào để tác giả và GVHD rà soát nội dung,
chuẩn hóa biểu mẫu Khoa và lập biên bản nghiệm thu có người xác nhận.

## Tài liệu tham khảo

[1] Manning, Raghavan, Schütze. Introduction to Information Retrieval, mục
TF-IDF weighting. https://nlp.stanford.edu/IR-book/html/htmledition/tf-idf-weighting-1.html

[2] Cùng tác giả, Queries as vectors.
https://nlp.stanford.edu/IR-book/html/htmledition/queries-as-vectors-1.html

[3] PostgreSQL Documentation, JSON Types.
https://www.postgresql.org/docs/current/datatype-json.html

[4] Groq Documentation, OpenAI Compatibility.
https://console.groq.com/docs/openai

[5] Đề cương ĐATN của Nguyễn Hương Giang, MSSV 1771020234, ngày 15/12/2026,
tệp gốc được người dùng cung cấp; không sửa bản gốc trong đợt bàn giao.

[6] Mã nguồn repo: `api_similarity.py`, `api_weekly_report.py`,
`api_milestone.py`, `api_defense.py`, `api_chat.py`, `staticv3/`.

[7] Tệp kết quả nội bộ: `benchmarks/results/k15_v2/`, `tests/results/`,
`docs/council-testing.md`, `docs/completion-review.md`, ngày 23/12/2026.

Nguồn trực tuyến đối chiếu ngày 23/12/2026. Các đoạn giải thích được diễn
đạt cho triển khai của dự án, không sao chép nguyên văn chương sách.
