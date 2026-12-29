# Ma trận yêu cầu và minh chứng

Nguồn: mục 3–8 của đề cương gốc, controller/view và kết quả lưu ngày 25/12/2026.

| ID | Yêu cầu | Triển khai / minh chứng | Trạng thái |
| --- | --- | --- | --- |
| RQ01 | Bốn nhóm người dùng, chặn truy cập trái phép | `helpers/access_control.py`, `api_auth.py`; test 01/02 | Đã kiểm tra các nhánh trong bộ test; chưa mọi tổ hợp vai trò |
| RQ02 | Đợt, danh mục, đăng ký và phân công | `api_auth.py`, `api_registration.py`, Projects/Members/Settings | Có mã nguồn và luồng sử dụng; chưa nghiệm thu toàn bộ import/export |
| RQ03 | Cảnh báo trùng tiếng Việt Top-3 >=90% | `api_similarity.py`, 70 ca K15, `benchmarks/results/k15_v2/` | Bộ bổ sung 9/10 đúng nhóm vượt ngưỡng; nhãn tự soạn, chưa chứng minh tổng thể |
| RQ04 | Báo cáo có minh chứng, hạn/gia hạn | `api_weekly_report.py`, test 03 | Đã kiểm tra theo lịch thử và các ca minh chứng đã lưu |
| RQ05 | G1 Đề cương → G2 Giữa kỳ → G3 Nộp quyển | `api_milestone.py`, `#milestones`, test 06/07 | Đã kiểm tra nộp–duyệt, chuỗi mốc, hạn, gia hạn, phân quyền, bản cũ |
| RQ06 | Lịch sử tài liệu và nhận xét | Weekly revisions, milestone revisions/events, dossier submission_revisions | Đã thử 47 bản tuần và 18 hồ sơ; không phục hồi được dữ liệu cũ đã mất |
| RQ07 | Trao đổi hai chiều | Chat riêng/nhóm/AI, lịch họp/RSVP/biên bản, ticket | Có triển khai; demo dùng dữ liệu tổng hợp |
| RQ08 | Phản biện khác GVHD, phiếu HĐ riêng | `api_defense.py`, test 04 | Đã kiểm tra |
| RQ09 | Rubric động, snapshot và chấm kín | Test 04/05 với hai cấu hình | Đã kiểm tra các nhánh nêu trong báo cáo kiểm thử |
| RQ10 | Khóa điểm, cảnh báo lệch, công bố | Test 04 và file xuất | Đã kiểm tra |
| RQ11 | Excel/PDF đúng dữ liệu | Đối chiếu ô Excel với Decimal; PDF có định dạng hợp lệ | Chưa đối chiếu mọi dòng/bố cục PDF |
| RQ12 | Hiệu năng lọc/cảnh báo <1 giây | N=100: similarity 123,45 ms, báo cáo 89,42 ms, tổng quan 175,49 ms | Đạt phép đo local tuần tự; chưa nghiệm thu tải đông người |
| RQ13 | Báo cáo 5 chương, ERD, slide, video | Các tệp trong `handover/` và manifest | Có bản xuất; nội dung để tác giả/GVHD rà soát trước nộp chính thức |
| RQ14 | Dữ liệu cá nhân/bí mật không gửi AI ngoài | Che định danh đã biết, tách trả lời dữ liệu nội bộ | Giảm thiểu một phần; chưa chứng minh ẩn danh mọi văn bản tự do |

G4 được thực hiện qua lịch bảo vệ, phân công Hội đồng, chấm và công bố/khóa
điểm; không tạo thêm mốc giả tự đánh dấu hoàn thành. G1–G3 không có ngoại lệ
bỏ qua của Admin theo lựa chọn người dùng. Admin/GVHD có thể gia hạn có lý do.

Kết quả “đã kiểm tra” là kết quả kỹ thuật nội bộ, không phải biên bản chấp
thuận của GVHD/Khoa. Các mục chưa đủ căn cứ giữ nguyên trong báo cáo hoàn thành.

Cập nhật bảo mật/UX 25/12: MFA tự chọn và OTP riêng; ép đổi mật khẩu ở API;
chặn API Post/upload ngoài quyền; mốc nộp file/link, nộp lại và cấu hình tại
Cài đặt; cảnh báo gia hạn đúng hạn hiệu lực; chặn lịch HĐ qua ngày. Groq async
không giữ DB lúc chờ, che dữ liệu trước HTTP; SMTP đã bỏ credential cứng.
9/9 bộ mở rộng local đạt, 43 ca riêng tư/SMTP, 13 provider/lease; công cụ thử
mở rộng còn ở workspace .agent-tools, không coi tất cả đã được đóng gói vào
bảy ca chuẩn của repo. RQ03 vẫn chờ phiếu/biên bản GVHD thật, 0/70 ca đã duyệt.
