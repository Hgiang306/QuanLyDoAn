# Đánh giá ngưỡng cảnh báo tương đồng đề tài

Đây là kết quả lịch sử v1 ngày 17/12, giữ nguyên để đối chiếu. Bản v2 và bộ
70 ca K15 ngày 23/12 xem [K15_SIMILARITY_REPORT.md](K15_SIMILARITY_REPORT.md).

Đo lúc: 2026-12-17T14:27:56+07:00.
Kho so khớp: 427 đề tài; 24 truy vấn dương tính và 5 nhãn âm tính tạm thời.
Dấu vân tay dữ liệu/cấu hình: `176cded7ae634e6a483f3e9b38a2bd112ac9bd207fa35ee748c24a7cebed7415`.

## Phân biệt các kết quả

- Tìm đúng đích Top-1: 19/24 (79.17%).
- Tìm đúng đích Top-3: 23/24 (95.83%). Đây là tỷ lệ có đích được gán nhãn trong Top-3, chưa xét ngưỡng cảnh báo.
- Có cảnh báo ở bất kỳ ứng viên nào tại 35%: 19/24 (79.17%).
- Đúng đích Top-3 VÀ đích vượt ngưỡng 35%: 17/24 (70.83%).
- Điểm TF-IDF/Cosine là độ tương đồng văn bản, không phải xác suất trùng. Mức xanh chỉ có nghĩa là chưa vượt ngưỡng.

## So sánh ngưỡng (tham khảo theo nhãn tạm)

| Ngưỡng | TP | FP | FN | TN | Precision | Recall cảnh báo truy vấn | F1 | Tỷ lệ báo nhầm trên âm tính | Đúng đích Top-3 và cảnh báo |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 16 | 24 | 5 | 0 | 0 | 82.76% | 100.0% | 90.57% | 100.0% | 95.83% |
| 19 | 24 | 3 | 0 | 2 | 88.89% | 100.0% | 94.12% | 60.0% | 91.67% |
| 20 | 23 | 3 | 1 | 2 | 88.46% | 95.83% | 92.0% | 60.0% | 91.67% |
| 25 | 22 | 1 | 2 | 4 | 95.65% | 91.67% | 93.62% | 20.0% | 87.5% |
| 30 | 21 | 0 | 3 | 5 | 100.0% | 87.5% | 93.33% | 0.0% | 79.17% |
| 35 | 19 | 0 | 5 | 5 | 100.0% | 79.17% | 88.37% | 0.0% | 70.83% |
| 40 | 17 | 0 | 7 | 5 | 100.0% | 70.83% | 82.93% | 0.0% | 66.67% |
| 50 | 14 | 0 | 10 | 5 | 100.0% | 58.33% | 73.68% | 0.0% | 50.0% |
| 60 | 9 | 0 | 15 | 5 | 100.0% | 37.5% | 54.55% | 0.0% | 33.33% |

TP/FP/FN/TN ở bảng trên được tính ở cấp truy vấn: chỉ cần một ứng viên vượt ngưỡng là có cảnh báo. Cột cuối yêu cầu chính đích được gán nhãn nằm trong Top-3 và vượt ngưỡng; không đánh đồng hai phép đo.
Bộ nhãn chưa phân biệt trùng rõ / giao thoa / khác biệt, nên đây là các phép lọc nhị phân tham khảo theo ngưỡng; chưa phải đánh giá đúng/sai của cả ba màu.

## Các ca dương tính còn xanh

| Đích | Hạng trong Top-5 | Điểm đích | Điểm lớn nhất của truy vấn |
| --- | --- | --- | --- |
| DATN-010 | 1 | 32% | 32% |
| DATN-011 | 3 | 16% | 19% |
| DATN-013 | 1 | 26% | 26% |
| DATN-015 | 2 | 30% | 33% |
| SYN-004 | 1 | 20% | 20% |

## Nhãn cần kiểm chứng

| Truy vấn đang giả định âm tính | Ứng viên gần nhất | Điểm |
| --- | --- | --- |
| Ứng dụng thực tế ảo tăng cường AR tham quan bảo tàng lịch sử Việt Nam | DATN-161 — Nghiên cứu và xây dựng hệ thống mô phỏng gợi ý tuần tự sản phẩm ngân hàng bằng học tăng cường | 17% |
| Phần mềm quản lý sân cầu lông và đặt lịch thuê sân trực tuyến | DATN-027 — Xây dựng hệ thống đặt lịch và quản lý dịch vụ | 21% |
| Hệ thống mô phỏng phản ứng hóa học 3D cho học sinh trung học phổ thông | DATN-126 — Phát triển hệ thống tái tạo và trực quan hóa mô hình 3D dựa trên ảnh đa góc nhìn. | 17% |
| Website quản lý phòng khám nha khoa và đặt lịch hẹn bệnh nhân sử dụng thanh toán VNPay | DATN-036 — Xây dựng hệ thống quản lý đặt lịch dịch vụ khám chữa bệnh cho phòng khám tư nhân | 29% |
| Xây dựng ứng dụng Web quản lý cửa hàng thú cưng và bán đồ ăn vật nuôi | DATN-409 — Xây dựng hệ thống quản lý cửa hàng thực phẩm sạch tích hợp AI hỗ trợ dự báo nhu cầu hàng hóa | 20% |

Các nhãn hiện tại là nhãn dự kiến, chưa có biên bản thẩm định độc lập. Ví dụ truy vấn phòng khám nha khoa có thể giao thoa với đề tài quản lý phòng khám đang có; không mặc định coi mọi cảnh báo ở truy vấn này là báo nhầm.
Chỉ có một đích kỳ vọng cho mỗi truy vấn dương tính, nên một ứng viên cùng nghiệp vụ khác đích chưa chắc là kết quả sai. Đích không có trong Top-5 vẫn được tính điểm riêng, không gán nhầm điểm 0.

## Quyết định triển khai

Giữ ngưỡng rà soát 35% và tương đồng cao 60%. Đây là chính sách tạm thời `tfidf-v1-review-only-35-60`, chưa phải ngưỡng đã hiệu chỉnh và xác nhận trên dữ liệu độc lập.
Chưa tự động chọn ngưỡng tối ưu từ chính bộ đang đánh giá. Hạ ngưỡng đơn thuần không tách được các ca dương/âm có điểm chồng lấn; 5 nhãn âm tính cũng quá ít để khẳng định độ tin cậy.
Cần giảng viên xác nhận nhãn cặp đề tài, gồm ca cùng công nghệ nhưng khác bài toán và ca diễn đạt khác nhưng cùng bài toán; tách tập hiệu chỉnh với tập đánh giá độc lập trước khi thay ngưỡng vận hành.

## Tệp kết quả và chạy lại

- `results/similarity_eval.csv`: điểm truy vấn, điểm đích, nhãn tạm và mức cảnh báo riêng.
- `results/similarity_threshold_sweep.csv`: ma trận nhầm lẫn và chỉ số cho ngưỡng 0–100%.
- `results/similarity_label_review.csv`: những ca cần kiểm chứng nhãn hoặc còn bỏ sót.
- Chạy `python benchmarks/bench_similarity.py` trong môi trường dự án đã nạp cấu hình DB. Chỉ đọc DB; các đề tài bổ sung chỉ nằm trong RAM.
- Kết quả phụ thuộc kho DB tại thời điểm đo; dấu vân tay giúp nhận biết khi dữ liệu hoặc truy vấn đã đổi. Không coi đây là đánh giá độc lập trên tập dữ liệu đóng băng.
