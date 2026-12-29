# Kiểm chứng chống trùng có thẩm định GVHD

Không thể thay xác nhận chuyên môn bằng việc trợ lý tự viết thêm nhãn rồi
chạy lại cho đủ 90%. Kết quả 9/10 trên bộ K15 cũ vẫn là thử nội bộ đã được xem
trong phát triển. Thuật toán/ngưỡng ứng dụng giữ nguyên: vàng 35%, đỏ 60%,
trạng thái `provisional`; không hạ ngưỡng để làm đẹp số.

## Bộ đã chuẩn bị

- [Phiếu Excel cho GVHD](review_packets/20261225-gvhd/PHIEU_GVHD.xlsx).
- [Mẫu câu trả lời CSV](review_packets/20261225-gvhd/answers.csv).
- [Phiên bản và quy tắc đã chốt](review_packets/20261225-gvhd/protocol.json),
  [kho đề tài](review_packets/20261225-gvhd/corpus.json).

Kho đọc từ DB gồm mọi đề tài chưa xóa và không bị từ chối, đúng phạm vi API,
không chỉ tám đề tài K15. Gói chỉ có mã/tên/mô tả/đợt và ID đề tài, không xuất
hồ sơ sinh viên, GVHD, email, điểm hoặc credential. Không ghi dữ liệu vào DB
và không gửi gì cho Groq hay bên ngoài.

## GVHD làm gì

1. Mở Excel, đọc **Huong_dan** và tra cứu bằng bộ lọc trong **Kho_de_tai**.
2. Trong **Cau_hoi**, tự viết đủ 70 câu mới, không lấy lại ca cũ hoặc chép
   nguyên tên trong kho. Với mỗi câu, điền mọi mã `Txxxx` trùng vào
   `duplicate_refs`, mã giao thoa vào `overlap_refs`; nhiều mã ngăn bằng `;`,
   không có thì ghi `NONE`. Không gán nhãn chỉ từ Top-3 mà thuật toán trả về.
3. Điền nhóm nghiệp vụ, tên người duyệt và ngày duyệt; chọn `yes` cho hai cột
   xác nhận độc lập/hoàn tất sau khi đã xét toàn kho. Mọi mã không liệt kê
   được hiểu là khác nghiệp vụ khi GVHD xác nhận đã hoàn tất.
4. Chọn riêng sheet **Cau_hoi**, **Save As → CSV UTF-8** thành một tệp mới;
   gửi kèm biên bản GVHD duyệt bộ nhãn dạng PDF/Word. Giữ bản Excel gốc.

Phiếu không hiện điểm, thứ hạng hoặc nhãn do trợ lý đề xuất. Tối thiểu 30
câu có trùng thuộc năm nhóm nghiệp vụ và 30 câu khác hoàn toàn; các câu
giao thoa báo riêng. Đây là quy tắc chất lượng bộ thử bổ sung đã chốt trước
khi chấm, không phải tự nhận là quy định mới của Khoa. 70 dòng đều phải được
duyệt, không được chỉ chọn những ca chạy đúng để tính điểm.
Mã ca có tiền tố riêng của packet; không trộn câu trả lời từ phiếu của gói
khác dù số dòng hoặc số thứ tự trông giống nhau.

## Chạy đánh giá

Trong Python môi trường dự án đã nạp `manage`, tại thư mục repo:

```python
import manage
from pathlib import Path
from benchmarks.review_similarity import evaluate_packet

summary = evaluate_packet(
    Path('benchmarks/review_packets/20261225-gvhd'),
    Path('DUONG_DAN/nhan-gvhd.csv'),
    Path('benchmarks/results/teacher-reviewed-lan-1'),
    evidence=Path('DUONG_DAN/bien-ban-gvhd.pdf'),
)
print(summary)
```

Thư mục kết quả phải mới để tránh ghi đè. Có thể chạy CLI qua `runpy` giống
các benchmark hiện có, với subcommand `evaluate` và các cờ `--packet`,
`--labels`, `--out-dir`, `--evidence`. Để chuẩn bị gói mới dùng subcommand
`prepare --out-dir THU_MUC_MOI`. Gói mới phải được chốt trước khi GVHD viết
ca mới; không đổi phiên bản rồi tái sử dụng ca đã thấy kết quả như holdout.

Mã thoát CLI: `0` chỉ khi đủ hồ sơ số liệu để trình người nghiệm thu; `1`
khi thiếu thẩm định/mẫu/minh chứng hoặc dưới mục tiêu; `2` khi dữ liệu, hash,
đường dẫn hoặc định dạng không hợp lệ. **Mã 0 không phải chữ ký nghiệm thu.**

## Chỉ số và điều kiện

- Chỉ tính đúng tiêu chí 90% khi **ứng viên được GVHD gán trùng nằm trong
  Top-3 và chính ứng viên ấy đạt ≥35%**. Cảnh báo nhầm sang đề tài khác không
  cứu được ca bỏ sót; lấy số đếm chưa làm tròn để so với mục tiêu.
- Báo riêng Top-3 chưa xét ngưỡng, Precision/Recall theo cặp, tỷ lệ cảnh báo
  nhầm trên các câu khác hoàn toàn, ca giao thoa và khoảng Wilson 95% của
  tỷ lệ tìm đúng truy vấn. Các ca giao thoa không tự biến thành dương tính.
- Với nhãn đầy đủ theo kho, cặp trùng bị bỏ ngoài Top-3 là FN; ứng viên cảnh
  báo nhưng được gán khác là FP, kể cả khi cùng câu đã tìm đúng một đề tài
  khác. Không dùng công thức cũ `TP truy vấn/(TP truy vấn + FP ở ca âm)` để
  gọi là Precision theo cặp.
- Không tính chỉ số chính thức khi còn ô nhãn trống. Không suy diễn 90% từ
  bộ trống, mẫu quá ít, bộ đã dùng hiệu chỉnh hoặc bộ chỉ có ca dương tính.
- Trước lần chấm đầy đủ đầu tiên, tool khóa hash nhãn trong
  `evaluation_lock.json`; thay nội dung nhãn/ngưỡng/kho/phiên bản sau đó bị
  từ chối. Hash dùng để phát hiện thay đổi trong quy trình, không xác thực
  danh tính hoặc bảo đảm không ai cố tình sửa cả bộ tệp.

`numeric_target_met` chỉ nói tiêu chí số trên bộ đã nhập. Trạng thái cao nhất
là `ready_for_supervisor_signoff`; người có thẩm quyền vẫn cần đọc Precision,
Recall, ca sai, độ đa dạng, biên bản và xác nhận. Các trường
`human_identity_verified` và `faculty_acceptance_verified` luôn là `false`:
CLI ghi nhận tên/tệp minh chứng người dùng cung cấp, không giả lập đăng nhập,
chữ ký hoặc xác minh người duyệt. Khoảng tin cậy trên mẫu tương quan không
chứng minh chính xác ≥90% ở mọi dữ liệu thực tế.

## Hiện trạng

Kiểm tra lại ngày 25/12 sau các sửa hiệu năng: 7/7 ca hồi quy thuật toán và
22 ca kiểm tra công cụ thẩm định đều đạt. Chạy phiếu hiện có trả đúng
`pending_review`: 424 đề tài trong snapshot, 0/70 ca được duyệt,
`numeric_target_met=null`, không sinh tỷ lệ hoặc xác nhận giả. Không đổi
thuật toán/ngưỡng hoặc điền thay nhãn GVHD. Snapshot này được chốt trước
khi người duyệt viết câu mới; không tự thay bằng kho hiện tại khi chấm.

Việc cần người thực hiện tiếp: chuyển `PHIEU_GVHD.xlsx` cho GVHD, nhận lại
sheet `Cau_hoi` dạng CSV UTF-8 và biên bản duyệt. Sau đó chạy `evaluate` theo
hướng dẫn trên để tính kết quả trên nhãn thật. Có thể gửi lại hai tệp đó
trong workspace để chạy đánh giá; chưa có chúng thì mục nghiệm thu vẫn mở.

Chưa nhận được câu hỏi/nhãn độc lập và biên bản GVHD. Gói hiện tại để trống
70 ca, trạng thái `pending_review`; **không có kết quả nghiệm thu ≥90% mới**.
Phần đã hoàn thiện là cách thu nhãn, chốt phiên bản, tính chỉ số và chặn kết
luận sai. Khi có bộ nhãn thật mới có thể tính kết quả và xác định có cần sửa
thuật toán; nếu sửa phải dùng bộ kiểm chứng mới để đánh giá tiếp.
