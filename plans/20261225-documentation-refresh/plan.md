# Đồng bộ tài liệu và bộ bàn giao — 25/12/2026

- [x] Thay `.agents/AGENTS.md` bằng quy tắc đúng workspace/staticv3, giữ ranh
  giới Git/migration/dữ liệu/test và ghi rõ skill frontend thiếu đã được bỏ qua.
- [x] Sửa README, business-flows, hướng dẫn vận hành và đối chiếu hiện trạng;
  phân biệt phần lịch sử với kết quả hiện tại, không sửa số liệu quá khứ.
- [x] Cập nhật báo cáo 5 chương, slide, sơ đồ và nguồn script xuất.
- [x] Cập nhật kịch bản demo: Cài đặt thay nút cũ; bỏ ô note lúc nộp; dùng
  date/dropdown đang hiển thị thay input native ẩn.
- [x] Quay lại trên backend thử, SMTP/Groq tắt, tài khoản/đợt tổng hợp; runner
  báo dọn fixture và settings gốc giữ nguyên. Không đổi dữ liệu K15/K17.
- [x] Xuất DOCX/PDF, PPTX/PDF, SVG/PNG, MP4/SRT và kiểm tra manifest.

Kết quả verifier: báo cáo 5 chương, PDF 20 trang; 15 slide/15 trang; video
107,72 giây, H.264 và giải mã toàn bộ thành công. 18 Markdown trong nhóm
`.agents`/docs/handover kiểm tra link không lỗi; README có liên kết tới các
điểm vào đúng. Tệp xuất được ghi checksum trong `handover/manifest.json`.

Thư viện xuất chỉ cài riêng `/tmp/datn-delivery-libs`, không đổi requirements
runtime. Các lần thử quay đầu lỗi do selector cũ hoặc input native ẩn; runner
đã dọn trước mỗi lần thử lại. Ảnh lỗi được chuyển ra `.agent-tools/docs-refresh`,
không đưa vào bộ bàn giao hoặc coi video thử lỗi là demo thành công.

Không đổi mã ứng dụng trong lượt này. Kiểm tra định dạng không thay nghiệm
thu học thuật, nội dung mọi trang PDF, tải đông người hoặc phục hồi máy sạch.
Các phần còn chờ được giữ rõ, đặc biệt nhãn GVHD 0/70 và biên bản thật.
