# Xuất lại bộ bàn giao

Dùng Python môi trường công cụ riêng; cài `requirements.txt` trong thư mục
này, không thay requirements runtime của ứng dụng. Bản xuất hiện tại dùng
Python 3.8 và thư viện cài tách tại `/tmp/datn-delivery-libs`.

Trên máy hiện tại, từ repo chạy:

```powershell
wsl /mnt/d/QuanLyDoAn/bin/python -m pip install --target /tmp/datn-delivery-libs -r tools/handover/requirements.txt
$env:NODE_PATH = 'C:\Users\hgiang\AppData\Roaming\npm\node_modules'
```

Các lệnh xuất/kiểm tra Python cần `PYTHONPATH=/tmp/datn-delivery-libs`.
Không thêm thư viện công cụ vào runtime ứng dụng. Đường dẫn trên dành cho
máy hiện tại; máy khác dùng môi trường công cụ riêng tương đương.

1. Chạy `build_documents.py --stage diagrams`.
2. Chạy `node tools/handover/render_artifacts.cjs --diagrams` để render PNG.
3. Chạy `build_documents.py --stage documents` để xuất Word, PPTX và HTML.
4. Chạy `node tools/handover/render_artifacts.cjs` để xuất PDF.
5. Quay lại demo bằng `record_demo.py`, rồi kiểm tra và tạo manifest bằng
   `verify_handover.py`.

Node cần Playwright và Chromium đã cài trên máy. Mỗi tệp có nguồn tương ứng
trong `handover/`; không cần công cụ cloud hoặc tải tài liệu người dùng lên
dịch vụ ngoài để xuất. Video dùng backend thử riêng, đợt/settings/tài khoản
tổng hợp và tắt SMTP/Groq. Cần có PostgreSQL/Redis local và Python runtime
của dự án để thực hiện phần quay thao tác thật.

Kịch bản hiện tại thao tác lịch mốc tại Cài đặt, nộp file/link không có ô
nội dung/kết quả. Runner tự tạo tài khoản/đợt tạm, tắt Groq/SMTP và dọn sau
khi nhận `.demo-done.json`; nếu trình duyệt báo lỗi, chờ runner dọn xong
trước khi chạy lại. Không chạy song song hai runner hoặc dùng dữ liệu thật.
