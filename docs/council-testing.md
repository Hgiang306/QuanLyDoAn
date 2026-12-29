# Kiểm thử Hội đồng theo luồng phiếu cá nhân — 23/12/2026

Cập nhật bàn giao cùng ngày: suite mở rộng từ 5 lên **7 ca**, thêm cổng mốc
G1–G3 và lịch sử hồ sơ cuối kỳ. Đã chạy **7/7 ở cả hai cấu hình**. Tệp JSON
được liên kết bên dưới là kết quả mới nhất; số 5/5 trong lịch sử cập nhật
trước đó không dùng thay kết quả 7 ca. Runner dùng namespace đợt riêng trong
settings sao chép để không đổi lịch của đợt thật.

Đã thay ca 04 cũ trong `tests/test_rbac_deadlines_rubric.py` bằng luồng
phiếu riêng cho Chủ tịch, Thư ký và Ủy viên. Ba tài khoản Hội đồng tách khỏi
GVHD và GVPB. Các kiểm tra được lưu trong repo và có lệnh chạy lại.

## Phạm vi kiểm tra

| Nhóm | Kiểm tra thực hiện |
| --- | --- |
| Xác thực, phân quyền | Chặn chưa đăng nhập, SV vượt quyền, GV vượt vai trò, SV ghi vào đề tài khác |
| Báo cáo tuần | Các nhánh quá hạn/gia hạn, chưa mở, nộp tuần mở và khóa sau duyệt theo lịch đợt thử |
| Xung đột phản biện | Từ chối phân công GVHD làm GVPB cùng đề tài |
| Phiếu cá nhân | Ba người chấm bằng tiêu chí Rubric; một/hai phiếu chưa có điểm HĐ và chưa công bố được |
| Dữ liệu đầu vào | Chặn phiếu chỉ có điểm chung, thiếu tiêu chí, sai phiên bản, boolean/rỗng/ngoài 0–10/NaN/Infinity |
| Chấm kín | SV không xem điểm trước công bố; GV chỉ xem phần của mình; thành viên không thấy điểm/tiêu chí/nhận xét người khác |
| Tính toàn vẹn | Gửi giả ID không sửa phiếu người khác; hai người ghi đồng thời trên server hai worker; sửa phiếu giữ lịch sử và không tăng số phiếu |
| Rubric động | Tính theo tiêu chí/trọng số từ cấu hình; thay cấu hình mặc định sau phiếu đầu không đổi snapshot bảng điểm cũ; từ chối form sai phiên bản |
| Dữ liệu cũ | Điểm HĐ chung cũ được giữ trong lịch sử, không suy diễn thành phiếu cá nhân |
| Bảo vệ dữ liệu | Post CRUD/list không lộ phiếu kín; chặn đổi thành viên/xóa Hội đồng đã có phiếu |
| Công thức và xuất | So sánh điểm tiêu chí, trung bình HĐ, tổng kết với phép tính Decimal độc lập; đọc các ô điểm Excel, số dòng tiêu chí và sheet snapshot; PDF trả tệp hợp lệ |
| Công bố, khóa, mở khóa | Công bố nhiều ID phải nguyên tử; đủ phiếu mới công bố; chặn sửa điểm các vai trò sau khóa; mở khóa có lý do và thu hồi quyền xem của SV |

Đối chiếu Excel theo độ chính xác hai chữ số thập phân. Chỉ chấp nhận sai
khác biểu diễn IEEE-754 dưới `10^-12` (ví dụ `8.029999999999999` thay `8.03`),
không bỏ qua sai khác một phần trăm điểm. Kiểm tra PDF xác nhận định dạng
tệp, chưa phải đối chiếu mọi dòng văn bản/bố cục PDF.

## Chạy lại

Tại thư mục repo, dùng Python của môi trường dự án:

```text
<project-python> tests/run_business_checks.py
<project-python> tests/run_business_checks.py --alternate-rubric
```

Với máy hiện tại, từ PowerShell:

```powershell
wsl --cd /mnt/d/QuanLyDoAn/repo --exec /mnt/d/QuanLyDoAn/bin/python tests/run_business_checks.py
wsl --cd /mnt/d/QuanLyDoAn/repo --exec /mnt/d/QuanLyDoAn/bin/python tests/run_business_checks.py --alternate-rubric
```

Runner khởi động hai worker ở cổng local trống, sao chép settings vào thư mục
tạm, tắt SMTP và dùng phiên Redis DB14. Bài thử ghi các tài khoản/đề tài/Post
tạm trong DB dự án rồi dọn bằng ID; không dùng đề tài thật để chấm thử.
Cleanup được đăng ký ngay từ đầu để vẫn chạy khi setup/test thất bại.
Cuối lượt chạy đếm lại fixture và kiểm tra checksum settings gốc.

## Kết quả

- Cấu hình hiện tại sao chép: **7/7 đạt**, không lỗi, không bỏ qua test.
- Cấu hình thay thế: **7/7 đạt**, không lỗi, không bỏ qua test; trọng số
  GVHD/GVPB/HĐ là `20%/25%/55%`, ba tiêu chí `20%/50%/30%` và ngưỡng lệch `2,5`.
- Cả hai lượt có bước đổi Rubric mặc định sau khi bắt đầu chấm để kiểm tra
  snapshot. Settings thật giữ nguyên, fixture sau dọn còn 0 bản ghi.
- Minh chứng máy đọc được: [cấu hình hiện tại](../tests/results/business_current.json)
  và [cấu hình thay thế](../tests/results/business_alternate.json), kèm hash mã test.

Đây là bảy phương thức kiểm thử với nhiều bước kiểm tra, không phải bảy
thao tác đơn lẻ. Kết quả xác nhận các nhánh được liệt kê, chưa thay thế kiểm
thử tải, mọi tổ hợp phân công hoặc toàn bộ E2E giao diện. Bài tuần chạy các
nhánh có trong lịch của đợt thử; không suy diễn sang mọi cấu hình lịch.
