# Cài đặt, sử dụng và vận hành

## 1. Thành phần cần có

Backend của repo dùng Python 3.8, Gatco/Sanic, SQLAlchemy; DB PostgreSQL;
Redis giữ session. Frontend chạy tại `/v3/index.html`, tải module bằng RequireJS.
Máy phát triển hiện tại dùng WSL, môi trường `/mnt/d/QuanLyDoAn/bin/python`.
Không dùng nội dung hạ tầng CRM trong README cũ làm hướng dẫn nghiệp vụ ĐATN.

Trên máy mới, tạo virtualenv đúng phiên bản Python, cài `requirements.txt`,
cấu hình PostgreSQL/Redis và nạp **bản sao CSDL đã ẩn danh do đơn vị bàn giao
cung cấp**. Repo kế thừa nhiều bảng CRM, không có bộ migration/bootstrap sạch
đã được xác minh để dựng toàn bộ DB chỉ từ một lệnh. Không xóa DB hoặc tự chạy
migration trên môi trường đang dùng. Khi chuyển máy cần xác nhận phiên bản
PostgreSQL, extension, dữ liệu danh mục và quyền user DB bằng bản sao thử.

## 2. Cấu hình backend

`manage.py` đọc `env/devenv`; biến môi trường đã có được ưu tiên. Không đưa
giá trị bí mật vào tài liệu, Git hoặc frontend. Các tên cấu hình quan trọng:

| Biến | Mục đích |
| --- | --- |
| `SQLALCHEMY_DATABASE_URI` | Kết nối PostgreSQL của môi trường được cấp |
| `REDIS_ADDRESS_URI` | Địa chỉ Redis |
| `SESSION_REDIS_DB` | DB Redis dùng cho phiên, tách môi trường thử và thật |
| `PORT` | Cổng backend; máy hiện tại dùng 9035 |
| `GROQ_API_KEY` | Khóa phía server; để trống khi chỉ dùng hướng dẫn local |
| `GROQ_MODEL` | Model được tài khoản Groq hỗ trợ; cấu hình hiện tại `openai/gpt-oss-20b` |
| `DATN_MFA_ENCRYPTION_KEY` | Khóa Fernet bảo vệ bí mật Authenticator; giữ nguyên cùng bản sao DB khi phục hồi |
| `EMAIL_HOST`, `EMAIL_PORT` | SMTP; cổng 465 dùng SSL, cổng STARTTLS theo cấu hình |
| `EMAIL_ACCOUNT`, `EMAIL_PASSWORD` | Tài khoản/mật khẩu SMTP phía server; không có credential dự phòng trong source |

Tham khảo [Groq](../docs/groq.md) và [các sửa bảo mật](../docs/audit-fixes.md).
Worker email cũ cũng dùng cấu hình EMAIL_*; thiếu cấu hình không gửi email.
Thông tin SMTP từng nằm trong source cần chủ tài khoản thay/vô hiệu hóa.
Không sao chép
khóa thật từ máy phát triển sang video, screenshot hoặc bộ bàn giao.

## 3. Khởi động tại máy hiện tại

Từ PowerShell:

```powershell
wsl --cd /mnt/d/QuanLyDoAn/repo --exec /mnt/d/QuanLyDoAn/bin/python manage.py run
```

PostgreSQL/Redis phải đang hoạt động. Mở `http://localhost:9035/v3/index.html`.
Tài khoản thật được Admin tạo/cấp lại mật khẩu; không có mật khẩu chung mặc
định để ghi vào tài liệu. Nếu đổi env, khởi động lại backend. Nếu đổi frontend,
cập nhật cache version rồi tải lại trang. Không chạy thêm instance cùng cổng.

## 4. Admin/Giáo vụ

1. Cấu hình đợt, danh mục, người dùng và giới hạn hướng dẫn trong Thiết lập.
2. Duyệt đề tài sau khi xem cảnh báo trùng; điểm tương đồng không tự từ chối đề tài.
3. Tại **Cài đặt → Lịch mốc G1–G3 theo đợt**, chọn đúng đợt và
   nhập ngày mở/hạn G1–G3. Cấu hình áp dụng chung đợt, không phải riêng đề tài
   đang chọn. Lần thay lịch tiếp theo phải có lý do và đúng phiên bản lịch.
4. Theo dõi báo cáo, lịch họp và các ngoại lệ gia hạn. Gia hạn phải có lý do.
5. Sau khi GVHD xác nhận hồ sơ đủ điều kiện, phân công GVPB khác GVHD,
   lập Hội đồng và lịch bảo vệ. Không đổi thành viên Hội đồng đã có phiếu.
   Ô Chủ tịch/Thư ký có tìm tên; giờ bắt đầu dùng HH:mm, mỗi ca tính bằng phút.
   Lịch có ca kết thúc từ 00:00 ngày sau bị từ chối; chọn giờ sớm hơn hoặc chia Hội đồng.
6. Chỉ công bố khi đủ GVHD, GVPB và mọi thành viên Hội đồng. Công bố đồng thời
   khóa điểm. Muốn sửa phải thu hồi công bố, mở khóa kèm lý do.

## 5. Sinh viên

1. Chọn/đăng ký đề tài và GVHD theo đợt; chờ phê duyệt.
2. Nộp báo cáo tuần bằng nội dung công việc và link minh chứng hợp lệ.
   Báo cáo đã đánh giá đạt bị khóa cho đến khi được yêu cầu bổ sung.
3. Trong **Mốc đồ án**, chọn/tải tệp từ máy (tối đa 25 MB) hoặc dán link G1;
   không cần nhập nội dung/kết quả. Bấm **Nộp lại tài liệu** để thay bản khi
   còn hạn/gia hạn và API cho phép; bản cũ và nhận xét vẫn được giữ. Mốc đã
   duyệt đạt cần GVHD yêu cầu bổ sung trước khi thay bản.
4. Chỉ được nộp G2 sau G1 đạt, G3 sau G2 đạt. Ngoài hạn liên hệ GVHD gia hạn.
   Lịch đợt chưa cấu hình sẽ chặn nộp; không dùng đồng hồ trình duyệt để lách hạn.
5. Chuẩn bị hồ sơ cuối kỳ ở Hồ sơ bảo vệ. API giữ `submission_revisions` của
   quyển/slide/link từ lúc tính năng có hiệu lực; không có panel “Lịch sử hồ sơ
   cuối kỳ” tại Mốc đồ án. Không thể phục hồi những bản trước đây đã ghi đè.
6. Xem kết quả sau công bố; trao đổi riêng/nhóm với người được phân công ở Chat.
7. Bấm ảnh đại diện → **Bảo mật hai lớp** để tự bật Authenticator bằng QR.
   Các lần đăng nhập sau dùng trang OTP riêng hoặc mã dự phòng một lần.
   Nếu bị yêu cầu đổi mật khẩu thì phải đổi xong mới dùng nghiệp vụ khác.
8. Trong chat dùng **⋯** cho tin nhắn mới/tạo nhóm/lưu trữ; gõ `/ai câu hỏi`
   để hỏi ngay trong hội thoại đang mở. Có gửi ảnh/tệp/link, tìm tin và thu nhỏ.
   Nội dung gốc vẫn lưu tại hệ thống; không đưa thông tin nhạy cảm vào câu hỏi AI.

## 6. GVHD, GVPB và Hội đồng

GVHD duyệt mốc thuộc đề tài mình, ghi nhận xét đạt hoặc yêu cầu bổ sung, gia
hạn có lý do. GVPB/Hội đồng không có quyền duyệt mốc chỉ vì được phân công chấm.
**Bắt buộc cả G1/G2/G3 đạt trước khi xét đủ điều kiện bảo vệ, không có bỏ qua
mốc cho Admin**. Các hồ sơ cũ đã có trạng thái đủ điều kiện được giữ nguyên,
không tự tạo bản duyệt mốc hồi tố.

Khi chấm điểm, dùng đúng snapshot Rubric của đề tài, không phải cấu hình mặc
định mới nhất. Thành viên HĐ nhập đầy đủ tiêu chí trong phiếu riêng, không
ghi một điểm HĐ chung thay người khác. Trước công bố chỉ thấy điểm của mình;
Admin xem được toàn bộ để kiểm tra. Điểm HĐ chỉ xuất hiện khi đủ phiếu.

## 7. Sao lưu và phục hồi

Sao lưu nhất quán cả PostgreSQL, thư mục `uploads/datn_defense/`,
`private_uploads/datn_chat/` (ảnh/tệp chat),
`private_uploads/datn_milestones/` (tài liệu nộp G1–G3, bổ sung 23/12), tệp cấu hình
nghiệp vụ `system_settings.json`/danh mục và thông tin cấu hình môi trường qua
kênh bảo mật. Không chỉ lưu DB vì liên kết tài liệu còn trỏ tới tệp trên đĩa.
Redis giữ phiên và lease điều phối AI; mất Redis có thể yêu cầu đăng nhập lại
và làm AI tạm không sẵn sàng, không thay thế bản sao DB.

Tài khoản tự bật tại **ảnh đại diện → Bảo mật hai lớp**. Máy nhận bàn giao
phải được cấp đúng `DATN_MFA_ENCRYPTION_KEY` qua kênh bảo mật; không tạo khóa
mới khi phục hồi DB có tài khoản đã bật. Xem [hướng dẫn Authenticator](../docs/authenticator.md).

Admin hạ tầng thực hiện `pg_dump`/`pg_restore` bằng tài khoản được cấp, thử
phục hồi vào DB tách biệt và kiểm tra đăng nhập, quyền xem tệp, số phiên bản,
snapshot Rubric, điểm và file xuất. Tài liệu này không kèm dump dữ liệu thật.

## 8. Kiểm tra sau cài đặt

Chạy `tests/run_business_checks.py` và bản `--alternate-rubric` bằng Python dự
án trên DB phát triển được phép ghi bản ghi tổng hợp. Runner tự khởi động
server local hai worker, sao chép settings, tạo namespace đợt riêng, tắt SMTP,
đăng xuất và dọn fixture. Kết quả ở `tests/results/`.

Chạy `benchmarks/bench_similarity_k15.py` theo hướng dẫn trong báo cáo K15;
script này không ghi DB. Không dùng kết quả thử giả lập để cam kết độ chính
xác thực tế hoặc tải đồng thời. Không thử gửi email/Groq thật nếu chưa cấu hình
và chưa xem chính sách dữ liệu của môi trường.

## 9. Xử lý sự cố thường gặp

| Hiện tượng | Kiểm tra |
| --- | --- |
| Mốc không có nút nộp | Lịch chưa cấu hình, trước ngày mở, hết hạn, mốc trước chưa đạt hoặc mốc đã được duyệt |
| `STALE_VERSION` | Có người vừa thay đổi dữ liệu; tải lại rồi thao tác trên bản mới |
| `MILESTONES_INCOMPLETE` | G1/G2/G3 còn mốc chưa được duyệt đạt |
| `RUBRIC_CHANGED` | Phiếu dùng sai phiên bản; mở lại phiếu, giữ snapshot của đề tài |
| `INCOMPLETE_GRADES` | Thiếu một phiếu HĐ hoặc thiếu điểm GVHD/GVPB |
| Chat AI trả hướng dẫn local | Key chưa cấu hình hoặc câu hỏi được xử lý nội bộ; xem `docs/groq.md` |
| Mất file khi chuyển máy | Chưa phục hồi đúng thư mục upload hoặc quyền đọc tệp |

Màu báo cáo dùng hạn hiệu lực gồm gia hạn và giờ Việt Nam. Chưa nộp nhưng
còn gia hạn không bị tính quá hạn; hết/thu hồi gia hạn thì cảnh báo trở lại.
Ctrl/Cmd+K đưa focus vào tìm kiếm nhanh khi không có popup cần nhập liệu.

Các điều kiện còn cần nghiệm thu thực tế: nhãn chống trùng do GVHD xác nhận,
tải đông người, nhập/xuất toàn đợt, nội dung/bố cục PDF và quy trình phục
hồi trên máy nhận bàn giao. Xem ma trận nghiệm thu để phân biệt đã thử/chưa thử.
Tổng quan đã đo lại p95 175,49 ms qua 100 lượt local; không phải thử tải đông người.
