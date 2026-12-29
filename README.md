# Hệ thống quản lý và theo dõi Đồ án tốt nghiệp

Ứng dụng Web theo đợt ĐATN: đăng ký/phân công đề tài, cảnh báo tương đồng,
báo cáo tuần có minh chứng, mốc G1–G3, lịch họp, Hội đồng/Rubric, chat và AI.
Cập nhật tài liệu ngày 25/12/2026; không coi trạng thái kế hoạch là nghiệm thu Khoa.

## Bắt đầu

- [Cài đặt, cấu hình, sử dụng theo vai trò và sao lưu](handover/huong-dan-van-hanh.md).
- [Bộ bàn giao](handover/README.md): báo cáo 5 chương, ERD, slide và video.
- [Hiện trạng và giới hạn](docs/remaining-review-2026-12-25.md),
  [các sửa lỗi đã kiểm tra](docs/audit-fixes.md).
- Agent lập trình đọc [AGENTS.md](AGENTS.md) trước khi sửa.

## Công nghệ và chạy local

Python 3.8 · Gatco/Sanic · SQLAlchemy · PostgreSQL · Redis.
Giao diện GonrinJS/Backbone/jQuery/RequireJS trong `static/` (đổi tên từ
`staticv3/` ngày 30/12/2026), tiếp tục phục vụ tại `/`.
Giao diện `static/` cũ đã gỡ trước khi đổi tên; cấu hình trạng thái/thông báo
backend nằm tại `application/constant/`. Chi tiết: [dọn static](docs/remove-static-2026-12-30.md).

Máy hiện tại dùng WSL và môi trường Python đã cài. Từ PowerShell:

```powershell
wsl --cd /mnt/d/QuanLyDoAn/repo --exec /mnt/d/QuanLyDoAn/bin/python manage.py run
```

Mở `http://localhost:9035/index.html`. PostgreSQL/Redis phải hoạt động;
không chạy hai backend cùng cổng. Máy mới cần môi trường/requirements và
bản sao DB được phép; chưa có quy trình dựng/phục hồi máy sạch được nghiệm thu.
Không dùng hướng dẫn/database CRM hoặc canteen kế thừa cho app ĐATN.

`manage.py` nạp `env/devenv`; biến đã có trong môi trường được ưu tiên.
Không đưa env, key, mật khẩu hoặc dump dữ liệu thật vào Git/bộ bàn giao.
SMTP dùng EMAIL_* ở backend; Groq tùy chọn dùng GROQ_API_KEY/GROQ_MODEL.
MFA tự bật và sao lưu khóa: [Authenticator](docs/authenticator.md).

## Kiểm tra và bàn giao

Bảy ca lõi: chạy `tests/run_business_checks.py` bằng Python dự án trên DB
local được phép tạo fixture; dùng `--alternate-rubric` để kiểm tra cấu hình khác.
Runner dùng hai worker, sao chép settings, tắt SMTP và dọn fixture. Kiểm tra
mở rộng local có phạm vi và hash riêng trong các báo cáo `plans/`.

- [Thẩm định chống trùng](benchmarks/TEACHER_REVIEW.md): chờ nhãn GVHD thật,
  không coi bộ tự soạn là bằng chứng nghiệm thu ≥90%.
- [Hiệu năng đo lại](plans/20261225-ai-overview-performance/report.md): p95
  tổng quan 175,49 ms qua 100 lượt local tuần tự; chưa phải thử tải đông người.
- [Chat](docs/chat.md), [Groq/giới hạn dữ liệu](docs/groq.md),
  [tệp mốc](docs/milestone-files.md).
- [Xuất lại tài liệu và demo](tools/handover/README.md); kiểm tra
  `handover/manifest.json` sau khi xuất. Video chỉ dùng tài khoản tổng hợp.

Commit, push/pull, deploy và migration do người dùng/người phát triển phụ trách;
không tự chạy lệnh hệ thống phá dữ liệu để làm theo tài liệu tham khảo.
