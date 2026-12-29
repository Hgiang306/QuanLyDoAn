# Kịch bản demo bằng dữ liệu tổng hợp

Video MP4 không có lời thuyết minh thu âm; có chú thích trên hình và phụ đề
SRT. Footage ghi trình duyệt đang sử dụng backend thật tại máy phát triển,
không phải slideshow giả màn hình sản phẩm. Các link `example.com` là minh
chứng mô phỏng, không được truy cập/tải nội dung.

| Cảnh | Vai trò | Thao tác và kết quả cần thấy |
| --- | --- | --- |
| 1 | Admin | Cài đặt → Lịch mốc G1–G3: cấu hình ngày mở/hạn theo đợt thử |
| 2 | Sinh viên | Nộp link G1 trong popup không có nội dung/kết quả; G2/G3 chờ mốc trước |
| 3 | GVHD | Yêu cầu bổ sung G1, ghi nhận xét |
| 4 | Sinh viên | Nộp G1 phiên bản 2; mở lịch sử cho thấy bản cũ và nhận xét |
| 5 | GVHD/SV | Duyệt G1, lần lượt nộp/duyệt G2 và G3 |
| 6 | Sinh viên | Nộp link quyển hồ sơ cuối kỳ |
| 7 | GVHD/Admin | Xét đủ điều kiện sau đủ mốc, phân công phản biện và Hội đồng |
| 8 | Hội đồng | Mở phiếu cá nhân, nhập đủ tiêu chí, lưu; điểm người khác chưa được xem |
| 9 | Admin | Kiểm tra đủ phiếu, công bố/khóa điểm; thấy nút xuất Excel/PDF |
| 10 | Sinh viên | Xem kết quả sau công bố |

Để video tập trung vào luồng và ngắn gọn, thao tác xét điều kiện, phân công,
các phiếu phụ và công bố được chuẩn bị qua API nghiệp vụ có phân quyền trong
script. Không tuyên bố đã quay bấm từng form cấu hình Hội đồng hoặc mọi thành
viên. Phiếu Chủ tịch, luồng mốc và nộp hồ sơ được thao tác trực tiếp trên UI.
Các kiểm tra chặn thiếu mốc/phiếu, sai quyền và số liệu xuất nằm trong bộ test.

Tái lập: chạy `tools/handover/record_demo.py` bằng Python runtime dự án, chờ
thông báo fixture sẵn sàng rồi chạy `node tools/handover/record_demo.cjs` ở
PowerShell. Python nhận kết quả quay, dọn toàn bộ fixture/settings tạm và
chuyển WebM thành MP4. Xem `tools/handover/README.md` cho phụ thuộc công cụ.
