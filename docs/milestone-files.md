# Nộp tệp cho các mốc G1–G3

## Dữ liệu demo G1 đã bổ sung ngày 25/12/2026

Theo yêu cầu người dùng, bổ sung 254 bài mẫu G1 cho các đề tài có sinh viên
còn thiếu ở **K17 · Đợt 1**, trạng thái **Chờ duyệt**. Mỗi bài có tệp Word
riêng với tên `DEMO_G1_<mã đề tài>_DeCuong.docx`, ghi rõ dữ liệu mẫu trong
nội dung. Không dùng các tệp này làm minh chứng nộp bài thật.

Hai bài G1 có sẵn và cấu hình lịch được giữ nguyên. Sau bổ sung: 256 đề tài
có G1 (255 chờ duyệt, 1 đã đạt từ trước); không tạo bài G2/G3, không tự duyệt,
không thay hạn hay dữ liệu báo cáo tuần. Đã kiểm tra đọc 254 DOCX và đối chiếu
checksum toàn bộ tệp sau khi lưu. Backup và danh sách ID thêm mới nằm tại
`D:/QuanLyDoAn/.agent-tools/g1-seed/backup-before.json` và `receipt.json`.

Theo yêu cầu tiếp theo, thời gian nộp mô phỏng của 254 bản DEMO được phân bổ
trong cửa sổ G1 **19–24/12/2026**. Đây là thời gian kịch bản demo; thời gian tạo
dữ liệu/tải tệp và dấu vết điều chỉnh vẫn giữ ngày thực hiện 25/12/2026.
Không sửa hạn nộp, trạng thái duyệt hoặc hai bài có sẵn. Snapshot và đối chiếu
từng bản nằm trong `timestamp-backup-*.json` / `timestamp-changes-*.json`
của cùng thư mục công cụ.

Theo yêu cầu **“duyệt hết”** tiếp theo, đã duyệt đạt 255 bài G1 đang chờ
(254 DEMO và 1 bài có sẵn) ở K17 · Đợt 1. Hiện đủ **256/256 G1 đã đạt**;
bài đã đạt trước đó giữ nguyên. Mỗi thay đổi có nhận xét ghi rõ duyệt hàng
loạt và nhật ký hoạt động; bản DEMO giữ nhãn mô phỏng. Không sửa tệp,
thời gian nộp, phiên bản, lịch hoặc G2/G3. Backup và danh sách cập nhật ở
`D:/QuanLyDoAn/.agent-tools/g1-seed/bulk-approve-g1/`.

## Dữ liệu demo K15 G1–G3 ngày 25/12/2026

Theo yêu cầu bổ sung K15 và tự chia giai đoạn, tạo cấu hình lịch riêng cho
**K15 · đợt 1** (`term_ad0b455fdc`, 01/06–23/08/2026):

- G1 – Đề cương: 01–14/06/2026.
- G2 – Kiểm tra giữa kỳ: 06–19/07/2026.
- G3 – Nộp quyển: 10–23/08/2026.

Đã thêm 24 bài/tệp Word có nhãn **DEMO** cho 8 đề tài hợp lệ, bao gồm
DATN-418 và DATN-419 chưa gắn sinh viên (tệp ghi rõ mô phỏng, không tạo tài khoản
hay phân công sinh viên giả). Bỏ qua đề tài bị từ chối DATN-420.
G1/G2 đều đã đạt. G3: 4 đã đạt theo hồ sơ đủ điều kiện/đã hoàn thành có sẵn,
2 cần bổ sung theo hồ sơ chưa đạt, 2 chờ duyệt ở đề tài test; tương ứng
4 đề tài đạt 3/3 và 4 đề tài đạt 2/3 mốc.

Ngày nộp/nhận xét thuộc kịch bản mô phỏng và nằm trong lịch từng mốc;
`seeded_at`, `uploaded_at` và sự kiện tạo demo giữ thời gian thực hiện.
Đã kiểm tra đọc 24 DOCX, checksum tệp và tuần tự mốc qua bộ serialize thật.
Các bản ghi mốc có sẵn, K17 và hồ sơ/điểm bảo vệ giữ nguyên theo checksum.
Backup, lịch và danh sách ID mới nằm tại
`D:/QuanLyDoAn/.agent-tools/k15-milestones/`.

## Cách nộp tài liệu

Mở **Mốc đồ án → Nộp tài liệu**. Chọn một tệp từ máy hoặc nhập link
HTTP/HTTPS rồi bấm **Lưu**; không cần nhập nội dung/kết quả. Tệp chỉ được tải lên khi lưu.
Hỗ trợ PDF, DOC/DOCX, PPT/PPTX, ZIP/RAR; tối đa 25 MB/tệp.

Sinh viên mở trực tiếp các mốc của đề tài trong phạm vi tài khoản, không hiện
thanh chọn đề tài. Giảng viên và Admin vẫn có thanh chọn để chuyển đề tài.
Mở danh sách rồi gõ mã hoặc tên vào ô tìm kiếm để lọc ngay, hỗ trợ tiếng Việt
không dấu. Dùng chuột hoặc phím lên/xuống và Enter để chọn; Escape đóng danh sách.

Khung đính kèm dùng viền nét đứt và biểu tượng tải lên: bấm để chọn hoặc
kéo thả một tệp. Hiện tên/dung lượng, hỗ trợ bỏ/đổi tệp trước khi lưu;
tệp rỗng, sai định dạng hoặc quá dung lượng được báo ngay. Nút Hủy/Lưu
đặt ở chân popup. Đã kiểm tra chọn tệp, kéo thả, bỏ tệp, lưu và tải lại bằng
Chromium với API thật trên desktop/390px; bộ xác minh 8/8 ca đạt.

Khi đang chờ duyệt và còn hạn, sinh viên có thể tự bấm **Nộp lại tài liệu**
để thay bản mới, không cần GVHD yêu cầu bổ sung. Bản mới tăng phiên bản, giữ
trạng thái chờ duyệt; bản cũ và nhận xét cũ vẫn nằm trong lịch sử. Mốc đã
duyệt đạt bị khóa; hết hạn cần GVHD gia hạn trước khi nộp lại.

Khi nộp lại hoặc được yêu cầu bổ sung, có thể giữ tệp hiện tại, chọn tệp thay thế hoặc bỏ
tệp khỏi lần nộp mới và dùng link. Tệp cũ vẫn có trong lịch sử phiên bản.
GVHD mở tên tệp trong nội dung mốc/lịch sử để tải về. Có thể tiếp tục nộp bằng
link như trước; không cần điền link nếu đã chọn/giữ tệp.

## Lưu trữ và truy cập

- `POST /api/v1/datn/milestones/action` giữ hợp đồng JSON cho link/duyệt/gia hạn.
  Khi có tệp, gửi multipart với `payload` là JSON và `file` là tệp.
- `keep_file: true` chỉ giữ metadata tệp của chính phiên bản hiện tại phía máy
  chủ. Không nhận metadata hoặc đường dẫn tệp do trình duyệt tự khai.
- Kiểm tra quyền SV, lịch mở/hạn, thứ tự mốc và revision trước khi ghi tệp.
  Tệp rỗng, sai phần mở rộng, vượt dung lượng hoặc thiếu cả tệp lẫn link bị từ chối.
  Nộp tài liệu không bắt buộc ghi chú; duyệt và gia hạn vẫn bắt buộc nhận xét/lý do.
- Binary nằm trong `private_uploads/datn_milestones/<project_id>/<file_id>`;
  metadata ở `submission.document_file` của Post `DATN_MILESTONE`. Lịch sử
  `revisions` giữ metadata từng bản. Không có thay đổi ORM/migration.
- `GET /api/v1/datn/milestones/file/<project_id>/<file_id>` kiểm tra lại quyền
  của SV/GVHD/Admin với đề tài và tham chiếu trong bản hiện tại/lịch sử.
  Chỉ biết URL không đủ quyền tải. Giảng viên phản biện/Hội đồng không được
  dùng quyền chấm để đọc tài liệu mốc khi không phải GVHD.
- Tệp tải về dưới dạng attachment, `nosniff`, `no-store`; thư mục không có
  route static công khai. API Post chung tiếp tục chặn bản ghi mốc.
- Ghi tệp và commit diễn ra cùng thao tác nộp; lỗi ghi/commit dọn tệp mới.
  Không có upload nháp riêng khi chỉ chọn tệp rồi hủy popup.

Khi chuyển máy, sao lưu/phục hồi cả DB và thư mục
`private_uploads/datn_milestones/`, cùng các thư mục upload hiện có. Cấp quyền
đọc/ghi cho tiến trình backend; không đưa thư mục này vào Git.

## Kiểm tra ngày 24/12/2026

Backend thử riêng, hai worker, settings sao chép và SMTP tắt: **8/8 ca đạt**
(7 ca nghiệp vụ hiện có và ca upload tạm thời; không sửa mã bộ test trong repo).
Ca upload kiểm tra tệp rỗng/sai loại/quá 25 MB, thiếu tài liệu, quyền
nộp/tải, mốc chưa mở/sai revision, giữ tệp, thay tệp và tải lại bản cũ.
Chromium nộp tệp không cần link, xác minh byte tải về cho SV/GVHD, tải lại
trang và bố cục popup ở desktop/390px; không lỗi JavaScript.
Cấu hình gốc giữ nguyên; dữ liệu và binary thử đã dọn.
Kết quả runner mới nhất: `tests/results/business_current.json`.
