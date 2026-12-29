# Khắc phục thiếu quy trình thẩm định chống trùng

Đã hoàn thiện công cụ và gói để thu nhãn/đánh giá độc lập; **chưa có nhãn hay
biên bản GVHD thật, không có kết quả nghiệm thu ≥90% mới**. Không tự gán xác
nhận người duyệt hoặc sửa ngưỡng/thuật toán để đạt chỉ số.

## Đã làm

- Snapshot đúng phạm vi API: 424 đề tài chưa xóa, không bị từ chối; chỉ thông
  tin đề tài, không có hồ sơ sinh viên/giảng viên, điểm hoặc credential.
- [Excel cho GVHD](../../benchmarks/review_packets/20261225-gvhd/PHIEU_GVHD.xlsx)
  có kho lọc/tìm và 70 dòng ca mới. Không hiện điểm, thứ hạng, nhãn đề xuất;
  mã ca gắn riêng với packet. Ngưỡng vẫn 35/60, policy `provisional`.
- Thu đủ tập liên quan do GVHD xác nhận trên toàn kho; phân biệt trùng,
  giao thoa và khác nghiệp vụ. Yêu cầu mới tối thiểu 30 ca dương thuộc năm
  nhóm nghiệp vụ và 30 ca âm, là quy tắc chất lượng bộ thử đã chốt, không tự
  nhận là quy định của Khoa. Không tái dùng các ca cũ đã hiệu chỉnh.
- Công cụ đánh giá kiểm tra hash kho, thuật toán, evaluator, bộ nhãn; khóa
  nhãn đầy đủ trước khi công bố dự đoán. Không tính chỉ số từ tập chỉ điền
  những ca đúng, không đè lên kết quả/phiếu cũ. Legacy K15 cũng bảo vệ phiếu
  đã có nhãn/người duyệt.
- Chỉ số đúng theo định nghĩa: tìm đúng ứng viên trùng Top-3 và chính nó
  vượt 35%; Precision/Recall theo cặp, FPR trên ca âm và giao thoa báo riêng.
  Không gộp cảnh báo sai đích thành TP. Báo Wilson 95% để tránh suy diễn từ
  mẫu nhỏ, không coi các cặp tương quan là bằng chứng cho mọi dữ liệu thực.

## Kiểm tra

22 ca công cụ bằng fixture tạm đạt: tính đúng ma trận TP/FP/FN theo phép tính
độc lập; nhãn thiếu/sai, câu cũ/lặp, nguồn dữ liệu thay đổi, mã không tồn tại,
nhãn mâu thuẫn, ghi đè phiếu, trộn hai packet, sửa nhãn sau khi xem điểm,
thiếu biên bản và phân biệt minh chứng có mặt với xác minh danh tính.

Các tên người duyệt/biên bản giả chỉ dùng trong thư mục tạm của kiểm tra,
được dọn khi kết thúc, không đưa vào packet thật hoặc dùng để tuyên bố độ
chính xác. File [tool-checks.json](reports/tool-checks.json) ghi rõ synthetic.

7/7 hồi quy thuật toán K15 đạt; chạy lại benchmark cũ ngoài thư mục kết quả
lịch sử giữ 9/10 ca challenge đúng nhóm và vượt ngưỡng, 0/10 ca âm bị cảnh
báo. Đây vẫn là nhãn tự soạn, không đổi thành kết quả độc lập sau lần rà này.

Excel ZIP/XML hợp lệ, 70 hàng nhập mới để trống, 424 hàng đề tài, có lọc và
freeze, không có ô công thức; mô tả dài nhất 104 ký tự nên không bị cắt bởi
giới hạn Excel. Không ghi DB, không gọi Groq, không đổi ứng dụng hoặc cần
khởi động lại backend. Mọi kiểm tra chạy trên máy local.

## Bước còn cần người thật

GVHD tự viết/duyệt phiếu theo [hướng dẫn](../../benchmarks/TEACHER_REVIEW.md),
trả CSV và biên bản. Sau đó chạy evaluator trên đúng packet. Công cụ ghi
nhận metadata/tệp minh chứng, không tự xác minh người ký; trạng thái cao nhất
chỉ là `ready_for_supervisor_signoff`, không phải nghiệm thu của Khoa.

Hiện trạng thật: `pending_review`, 0/70 ca hoàn tất, `metrics=null`,
`numeric_target_met=null`, `faculty_acceptance_verified=false`.
Phát hiện thiếu xác nhận GVHD vẫn cần bước này để đóng hoàn toàn.
