# Bộ bàn giao ĐATN

Đề tài: **Xây dựng hệ thống hỗ trợ quản lý, hướng dẫn và theo dõi tiến độ đồ án tốt nghiệp**.
Sinh viên: Nguyễn Hương Giang · 1771020234 · CNTT 17-09.
GVHD: ThS. Lê Thái Bảo. Đối chiếu đề cương ngày 15/12/2026, cập nhật bộ bàn giao ngày 25/12/2026.

| Sản phẩm | Tệp sử dụng | Nguồn chỉnh sửa |
| --- | --- | --- |
| Báo cáo 5 chương | [Word](report/bao-cao-datn.docx), [PDF](report/bao-cao-datn.pdf) | [Markdown](report/bao-cao-datn.md) |
| ERD và kiến trúc | [ERD SVG](diagrams/erd.svg), [PNG](diagrams/erd.png) | [Mermaid](diagrams/erd.mmd), [mô tả](diagrams/README.md) |
| Slide bảo vệ | [PowerPoint](slides/bao-ve-datn.pptx), [PDF](slides/bao-ve-datn.pdf) | [Nội dung slide](slides/slides.json) |
| Video demo | [MP4](demo/demo-datn.mp4) | [Kịch bản](demo/kich-ban.md), [phụ đề](demo/demo-datn.srt) |
| Cài đặt và vận hành | [Hướng dẫn](huong-dan-van-hanh.md) | Markdown |
| Đối chiếu yêu cầu | [Ma trận](ma-tran-nghiem-thu.md) | Markdown |

Các số liệu thực nghiệm trong báo cáo dẫn đến tệp kết quả gốc; không coi nhãn
K15 tự soạn là thẩm định GVHD hoặc kết luận đạt >=90% trên toàn trường.
Video dùng tài khoản và đề tài tổng hợp. Không kèm API key, file env, bản dump
DB thật hoặc tài liệu riêng của người dùng khác.

Hiện trạng và phạm vi còn chờ nghiệm thu: [đối chiếu](../docs/remaining-review-2026-12-25.md),
[hiệu năng](../plans/20261225-ai-overview-performance/report.md),
[phiếu GVHD](../benchmarks/TEACHER_REVIEW.md). Chưa có nhãn GVHD thật.

Tái tạo tài liệu: xem [công cụ xuất](../tools/handover/README.md). Chạy kiểm tra nghiệp vụ bằng
`tests/run_business_checks.py`. Kiểm tra lại checksum và danh sách sản phẩm
trong [manifest.json](manifest.json) sau khi xuất lại tệp.
