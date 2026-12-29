# Hiệu năng AI và tổng quan — 25/12/2026

## Kết quả

| Chỉ số | Trước | Sau |
|---|---:|---:|
| Tổng quan HTTP p95 | 1.302,23 ms, N=20 | 175,49 ms, N=100 |
| Truy vấn trong handler tổng quan, Admin toàn bộ | 660 | 3 |
| Chuẩn bị AI, 100 liên hệ + 12 tin lịch sử | 269,95 ms | 62,40 ms |
| Nhịp hẹn 10 ms khi provider giả lập chờ 250 ms | Khoảng 253 ms ở kiểm tra cũ | Khoảng 10–11 ms |

Phép đo HTTP sau sửa trên backend local hai worker, kho hiện có 426 đề tài
chưa xóa; mỗi API 100 lượt tuần tự, không lỗi HTTP:

| API | p50 | p95 | max |
|---|---:|---:|---:|
| Kiểm tra trùng | 81,56 ms | 123,45 ms | 164,60 ms |
| Báo cáo tuần | 52,62 ms | 89,42 ms | 105,21 ms |
| Tổng quan | 122,26 ms | 175,49 ms | 319,36 ms |

Không coi lượt đo tuần tự là thử tải toàn hệ thống. N trước/sau khác nhau và
máy local không cô lập CPU; thời gian chuẩn bị AI là ca đo đơn bằng dữ liệu
giả, không phải percentile. Không đo tốc độ sinh câu trả lời của Groq thật.

## Thay đổi

- `api_registration.py`: tái sử dụng bảng đã tải, xây chỉ mục quan hệ trong
  phạm vi request; giữ logic đăng ký/quan hệ trực tiếp và lọc đợt. Helper
  `_get_lecturer_approved_students` nhận dữ liệu theo lô tùy chọn, caller cũ
  vẫn dùng quy tắc cũ. Không cache hoặc thay schema/payload API.
- `chat_assistant.py`: tách chuẩn bị payload (gồm kiểm soát dữ liệu) khỏi
  HTTP aiohttp; không đọc ORM trong bước chờ. Timeout tổng 35 giây, không
  theo redirect, lỗi provider vẫn qua thông báo an toàn.
- `api_chat.py`: không ghi câu hỏi hoặc giữ transaction qua bước chờ provider.
  Trước/sau await đọc lại quyền; kiểm tra lại mật khẩu bắt buộc đổi, nhóm,
  người nhận, reply target và client_id trước lưu cặp tin nguyên tử. Nếu có
  tin người thật tới trong lúc chờ, cặp AI được thêm sau các tin đó.
- Lease Redis theo hội thoại, TTL 60 giây/chờ tối đa 40 giây, điều phối lượt
  AI qua nhiều worker và chống gọi trùng khi gửi lại cùng client_id. Khi
  worker chết, lease tự hết hạn; lỗi Redis trả 503; chờ quá hạn trả 429.
  SQL advisory lock chỉ dùng ở các phần kiểm tra/ghi ngắn, không giữ lúc chờ mạng.
- Biên dịch regex định danh riêng một lần mỗi lượt, giữ bộ che chung và kiểm
  tra payload. Không dùng thread cho ORM session.

## Kiểm tra

- So sánh kết quả handler cũ/mới ở 15 trường hợp: Admin/GV/SV × toàn bộ/bốn
  đợt, đều tương đương. Trường hợp Admin đo 660 → 3 truy vấn trong handler;
  guard mật khẩu có truy vấn riêng ngoài số này. Không tự mở rộng quyền xem.
- Bộ lõi, chat inline và concurrency: 9/9 đạt, settings gốc giữ nguyên,
  fixture employees/projects/posts/councils còn 0 sau dọn.
- Ba yêu cầu AI cùng client_id qua HTTP: một lần provider, một HTTP 201 và
  hai HTTP 200 duplicate, chỉ một cặp hỏi/đáp.
- Trong lúc provider giả lập chờ 1,2 giây: tin người thật khoảng 36 ms,
  tổng quan khoảng 93–163 ms trong lượt kiểm tra cuối. Provider kiểm tra
  session không giữ kết nối DB cả trước và sau await.
- Ép đổi mật khẩu hoặc loại khỏi nhóm giữa lúc chờ: từ chối trước khi lưu,
  không để lại cặp AI. Provider lỗi: không lưu nửa cặp hỏi/đáp.
- 13 ca provider/lease: thành công, status lỗi, dữ liệu sai/rỗng, timeout,
  mất kết nối, câu trả lời local không gọi mạng, hủy lượt nhả lease, Redis
  lỗi và chờ lease quá hạn. Tác vụ hẹn 10 ms vẫn chạy khoảng 10–11 ms.
- 43 ca che dữ liệu/SMTP chạy lại đạt sau chuyển async; không gọi provider
  hoặc gửi email thật. Cú pháp 131 tệp Python đạt.

## Bằng chứng và tái chạy

Tệp kết quả trong [reports](reports/): `before-n20.json`, `after-n100.json`,
hai CSV từng lượt, `overview-parity.json`, `provider.json`, `concurrency.json`,
`privacy-smtp.json`, `business-current.json`, `source-hashes.json`.

Script ngoài mã nguồn ứng dụng tại workspace `.agent-tools/performance-fix/`:
`compare-overview.py`, `verify-provider.py`, `measure-preparation.py`, `runner.py`
và `performance_case.py`; bộ riêng tư ở `.agent-tools/audit-20261225/`.
Runner dùng thêm `inline_case.py` trong `.agent-tools/inline-ai-check/`.
Hash nguồn thử và nguồn ứng dụng được lưu kèm vì 9 ca bao gồm phần chèn thêm
ngoài bảy ca lõi; hash file lõi đơn lẻ không mô tả hết kiểm tra mở rộng.

Để đo HTTP lại, dùng `benchmarks/bench_performance.py` hiện có với tài khoản
benchmark tạm mà script tự tạo/dọn; đặt N=100 và thư mục kết quả ngoài repo.
Không sửa tài khoản người thật, lịch demo K15/K17 hoặc cấu hình nhà cung cấp.
Giao diện không thay đổi; backend local được khởi động lại để nạp bản sửa.
