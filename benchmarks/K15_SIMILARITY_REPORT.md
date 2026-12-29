# Kiểm tra chống trùng K15 — 23/12/2026

**Cập nhật 25/12:** đã có [quy trình và phiếu thẩm định độc lập](TEACHER_REVIEW.md)
trên snapshot toàn kho còn hiệu lực. Phiếu mới không hiện điểm/nhãn đề xuất,
GVHD tự viết ca mới; công cụ kiểm tra phiên bản, độ đầy đủ và khóa nhãn trước
khi lộ điểm. Chưa có nhãn/biên bản thật nên không có kết quả nghiệm thu mới.
Các số bên dưới giữ nguyên là kết quả phát triển tự soạn của ngày 23/12.

Đã sửa thuật toán và tạo 70 tình huống từ các đề tài K15 theo yêu cầu.
Nhãn do trợ lý soạn, **chưa được GVHD thẩm định**. Kết quả không phải chứng
nhận độ chính xác >=90% trên toàn bộ dữ liệu thực tế.

## Thuật toán

- Chuẩn hóa thêm chấm công/điểm danh, gương mặt/khuôn mặt, nhân viên/nhân sự,
  chatbot/trợ lý ảo và các nhóm hỏi đáp, dự đoán, gợi ý, biểu cảm, hình ảnh,
  học chuyển giao, giọng nói.
- Giữ từ mang nghĩa nghiệp vụ như sinh viên, học, khoa, trường, tin, dữ.
- Bỏ phạt bigram chưa có trong kho khi đổi thứ tự từ; vẫn giữ phạt từ đơn mới
  để phân biệt các bài toán khác dùng cùng công nghệ.
- Xếp hạng theo cosine chưa làm tròn; hiển thị hai chữ số thập phân.
- Giữ ngưỡng vàng **35%**, đỏ **60%**, chính sách
  `tfidf-v2-concepts-review-only-35-60`, trạng thái `provisional`.
  Điểm tương đồng không phải xác suất trùng; người dùng quyết định duyệt.

## Dữ liệu và cách đo

Fixture đóng băng 8 đề tài đang hoạt động của K15: 6 đề tài có nội dung thuộc
5 nhóm nghiệp vụ và 2 đề tài demo làm nhiễu. Hai đề tài điểm danh K15-01/02
cùng được chấp nhận là ứng viên liên quan, không ép chỉ đúng một mã.
Không chèn đề tài hoặc câu hỏi giả vào dữ liệu K15 thật.

Ca dương chỉ đạt khi **đúng nhóm liên quan trong Top-3 và chính ứng viên đó
đạt >=35%**. Cảnh báo trên đề tài không liên quan không được tính đúng.
Ca khác bài toán bị tính cảnh báo nhầm nếu có bất kỳ ứng viên nào đạt >=35%.
Ca giao thoa báo riêng, không gộp để tăng chỉ số nhị phân.

| Phần | Ca trùng: đúng nhóm Top-3 và >=35% | Ca khác: cảnh báo nhầm | Giao thoa vượt ngưỡng đúng nhóm |
| --- | --- | --- | --- |
| Hiệu chỉnh, 16 ca | 10/10 | 0/6 | — |
| Kiểm tra trong phát triển, 34 ca | 20/20 | 0/10 | 2/4 |
| Bổ sung sau khi chốt thuật toán, 20 ca | **9/10 (90%)** | **0/10** | — |

Phần 34 ca đã được xem trong phát triển, không phải holdout mù. 20 ca bổ sung
được viết sau khi chốt thuật toán và không điều chỉnh tiếp theo kết quả của
chúng. Tuy nhiên người viết nhãn vẫn là cùng trợ lý, các ca tương quan trong
5 nhóm nghiệp vụ, không phải đánh giá độc lập. Mẫu 10 ca dương còn nhỏ;
đạt 9/10 không chứng minh tỷ lệ tổng thể >=90%.

Ca trùng bỏ sót `h02`: “Chấm công tại doanh nghiệp dùng camera và trí tuệ
nhân tạo tại biên”, 34,46%, dưới ngưỡng 35%. Hai ca giao thoa dưới ngưỡng:
truy xuất nguồn gốc thuốc bằng Blockchain (31,09%) và chatbot lịch thi/đăng ký
học phần (29,70%). Giữ nguyên các ca này trong kết quả.

Các tỷ lệ trên đo trong **kho 8 đề tài K15**, không suy diễn sang kho toàn hệ
thống. API thực tế vẫn so sánh mọi khóa để phát hiện trùng với các năm trước.

## Bộ cũ và API thực tế

Trên cùng snapshot bộ phát triển cũ 24 ca dương/5 ca âm, bản mới tìm đúng
đích Top-3 ở 23/24; đúng đích đồng thời vượt ngưỡng ở **22/24 (91,67%)**, so
với 17/24 (70,83%) trước đây. Đây là bộ đã dùng phát triển, không độc lập.
Có **1/5 ca âm tạm thời bị cảnh báo**, trước đây 0/5: quản lý phòng khám nha
khoa so với quản lý phòng khám, 36,65%. Nhãn cần chuyên môn xác nhận là khác
hay giao thoa; chưa đổi nhãn để cải thiện chỉ số. Giữ báo cáo lịch sử 17/12.

7 kiểm thử hồi quy qua: ngưỡng, từng phần dữ liệu, cùng công nghệ khác bài
toán, xếp hạng trước làm tròn, từ đơn mới, Unicode và loại chính mình.
HTTP trên server thử riêng hai worker:

- Chưa đăng nhập bị từ chối; sinh viên không được kiểm tra hàng loạt.
- Cả 8 đề tài K15 đang hoạt động cho kết quả lẻ/hàng loạt giống nhau, loại
  chính mình. Đề tài từ chối (`status=4`) được loại theo hợp đồng API.
- Xử lý dữ liệu rỗng, dấu câu, `top_k` sai kiểu.
- 100 yêu cầu đăng nhập: 0 lỗi, **p95 199,96 ms**, kho 425 đề tài gồm một
  fixture tạm không liên quan. Đo tuần tự trên máy phát triển, chưa phải tải
  đồng thời. Fixture tạm được dọn sau kiểm tra.

## Minh chứng và tái lập

- [Dữ liệu 70 ca](data/k15_similarity_cases.json).
- [Tổng hợp](results/k15_v2/summary.json), [từng ca](results/k15_v2/cases.csv).
- [Phiếu thẩm định](results/k15_v2/teacher_review.csv): để trống cột nhãn xác
  nhận/người duyệt/ghi chú; không giả lập xác nhận GVHD.
- [Đối chiếu bộ cũ](results/k15_v2/legacy_suite_comparison.json).
- [Kiểm tra HTTP](results/k15_v2/http_checks.json),
  [100 mẫu thời gian](results/k15_v2/http_latency.csv).

Trong Python môi trường dự án, tại thư mục repo:

```python
import manage, runpy, sys
sys.argv = ['benchmarks/bench_similarity_k15.py']
runpy.run_path('benchmarks/bench_similarity_k15.py', run_name='__main__')
```

Hồi quy chạy tương tự với `tests/test_similarity_k15.py`.
Script benchmark chỉ đọc fixture, không ghi DB và không gọi Groq.
Để nghiệm thu cần GVHD duyệt nhãn, thêm cặp thực tế ở nhóm khác, chốt ngưỡng
và phép đo trước khi mở bộ kiểm chứng mới rồi đo trên kho thực tế.
