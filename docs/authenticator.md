# Bảo mật hai lớp tự chọn

Mỗi tài khoản SV/GVHD/Admin tự quyết định bật hoặc tắt. Không bật bắt buộc
cho bất kỳ nhóm nào và không tự liên kết Authenticator cho tài khoản có sẵn.

## Bật và sử dụng

1. Bấm tên/ảnh đại diện góc phải → **Bảo mật hai lớp**.
2. Nhập mật khẩu hiện tại → **Bật bảo mật hai lớp**.
3. Trong Google Authenticator hoặc Microsoft Authenticator, thêm tài khoản
   bằng QR. QR được tạo tại máy chủ ứng dụng, không gửi khóa tới dịch vụ QR ngoài.
   Có thể mở phần khóa thủ công nếu không quét được. Phiên thiết lập có hạn 10 phút.
4. Nhập mã 6 số từ ứng dụng → **Xác nhận và bật**. Chưa xác nhận thì chưa bật.
5. Tải và cất 10 mã dự phòng ở nơi an toàn, tách khỏi điện thoại. Chúng chỉ
   hiển thị ở lần cấp đó; mỗi mã dùng được một lần thay OTP, vẫn cần mật khẩu.

Sau đó đăng xuất và đăng nhập lại: đúng mật khẩu sẽ chuyển sang trang
`/v3/otp.html` riêng, chỉ có ô OTP/mã dự phòng và nút xác nhận,
chưa được vào hệ thống cho đến khi mã hợp lệ. Mỗi OTP chỉ dùng một lần;
nếu vừa bật/xác nhận, cần chờ mã mới trong ứng dụng. Cho phép lệch giờ một
bước 30 giây; đồng bộ giờ tự động trên máy chủ và điện thoại.

Muốn tắt hoặc tạo bộ mã dự phòng mới, mở lại cùng mục, nhập mật khẩu và một
OTP/mã dự phòng chưa dùng, chọn thao tác tương ứng. Tạo bộ mới vô hiệu toàn
bộ mã dự phòng cũ. Mất điện thoại có thể đăng nhập bằng mã dự phòng, rồi tắt
và liên kết lại thiết bị mới. Không có nút bỏ qua OTP bằng quyền Admin.

Bật bảo mật áp dụng ở lần đăng nhập tiếp theo; không tự đăng xuất các phiên
đang mở. Mục này không phải trình quản lý/thu hồi tất cả phiên thiết bị.

## Cấu hình và dữ liệu

- Cài dependencies từ `requirements.txt`: PyOTP 2.9.0, cryptography 47.0.0,
  qrcode/Pillow đã dùng trong repo. Đã kiểm tra runtime Python 3.8 hiện tại;
  khi nâng Python/thư viện cần kiểm tra tương thích lại.
- Biến **`DATN_MFA_ENCRYPTION_KEY`** phải là khóa Fernet hợp lệ, được tạo bằng
  `Fernet.generate_key()`. Máy local đã có khóa riêng trong `env/devenv`;
  không in, đưa vào Git, screenshot hoặc chuyển qua frontend. Máy triển khai
  phải được cấp khóa qua kênh quản trị bí mật. Không tạo khóa mới mỗi lần chạy.
- Sao lưu khóa cùng bản sao DB qua kênh bảo mật riêng. Khi khôi phục DB trên
  máy khác phải dùng lại đúng khóa để đọc bí mật Authenticator. Đổi khóa tùy ý
  sẽ khiến OTP của các tài khoản đã bật không xác minh được.
- Bí mật TOTP mã hóa bằng Fernet tại `Employee.tags.auth.mfa`; mã dự phòng
  ngẫu nhiên chỉ lưu SHA-256, không lưu bản gốc. Mã đã dùng được loại khỏi danh sách.
  Không thêm bảng/ORM hoặc chạy migration.
- QR/khóa thiết lập tạm được trả riêng cho chủ tài khoản sau khi xác nhận mật
  khẩu; Redis lưu bản mã trong khóa riêng gắn với phiên (TTL 600 giây), tránh
  bị lượt tải nền ghi đè session. TTL được kiểm tra lại khi xác nhận. Đổi mật
  khẩu hoặc thay đổi trạng thái MFA làm phiên thiết lập cũ không hợp lệ.
- API Employee chung tiếp tục ẩn `tags.auth`, giữ lại khi cập nhật hồ sơ và
  không cho thay toàn bộ tags bằng null để bỏ MFA. Đổi/cấp lại mật khẩu giữ MFA.
- Khi triển khai ngoài localhost cần HTTPS và cấu hình cookie phiên bảo mật
  theo môi trường; không dùng HTTP để truyền mật khẩu, QR/khóa hay OTP.

## Hợp đồng API và kiểm soát

`GET /api/v1/auth/mfa`: chỉ trạng thái bật và số mã dự phòng còn lại.

`POST /api/v1/auth/mfa`: JSON `{action,password,code}`. Các action:
`start` (trả QR/khóa tạm), `enable` (xác nhận OTP), `disable`, `regenerate`.
Danh tính luôn lấy từ session; không nhận ID tài khoản cần đổi từ trình duyệt.
POST yêu cầu JSON và từ chối Origin khác host.

`POST /api/v1/auth/login`: vẫn nhận email/mật khẩu; nếu đã bật, thiếu OTP trả
`mfa_required: true` và **không** trả user/tạo danh tính đăng nhập. Máy chủ đổi
ID phiên, lưu challenge riêng trong Redis (`mfa-login:<hash SID>`, hạn 5 phút)
và chỉ giữ dấu `mfa_pending` trong phiên chưa xác thực để duy trì cookie.
Challenge gắn tài khoản, mật khẩu/metadata hiện tại, thế hệ MFA và trình duyệt;
không chứa mật khẩu hay khóa TOTP. Trình duyệt xóa ô mật khẩu rồi chuyển trang.

`GET /api/v1/auth/login/otp`: chỉ trả trạng thái chờ và thời hạn còn lại.
`POST /api/v1/auth/login/otp`: nhận JSON `{otp}`; hỗ trợ OTP hoặc mã dự phòng,
không cần gửi lại email/mật khẩu. JSON `{cancel:true}` hủy bước đang chờ.
Không có challenge/hết hạn/đã dùng hoặc tài khoản thay đổi thì phải đăng nhập lại.
POST từ chối Origin khác host. Challenge chỉ được dùng một lần; tạo danh tính
và đổi ID phiên lần nữa sau khi cả hai yếu tố hợp lệ. Đăng xuất cũng hủy challenge.
Client cũ gửi đủ email/mật khẩu/OTP vào `/auth/login` vẫn tương thích.

Mỗi thông tin xác thực được khóa theo hàng Employee trong giao dịch. Bộ đếm
TOTP đã chấp nhận được lưu chung DB để chống dùng lại giữa nhiều worker.
Sau 5 lần sai mã/xác nhận bảo mật trong 5 phút, tạm khóa xác nhận 5 phút.
Đây là giới hạn riêng bước MFA; không thay thế giới hạn đoán mật khẩu toàn
hệ thống. Các phản hồi MFA có `Cache-Control: no-store`; log chỉ ghi loại
thao tác, không ghi QR, khóa, OTP, mật khẩu hay mã dự phòng.

Thư viện và hướng dẫn nền tảng: [PyOTP](https://pyauth.github.io/pyotp/),
[Fernet](https://cryptography.io/en/latest/fernet/).

## Kết quả kiểm tra 24/12/2026

Cập nhật 25/12: nếu tài khoản bắt buộc đổi mật khẩu/hết hạn, vẫn phải qua
Authenticator khi đăng nhập; xác thực OTP xong chuyển tới trang đổi mật khẩu.
Các API nghiệp vụ và bật/tắt MFA chỉ dùng sau khi đổi thành công. Bước đọc
trạng thái phiên để hiển thị trang đổi mật khẩu không cấp quyền nghiệp vụ.
Đã kiểm tra lại 68 lượt HTTP và Chromium của bộ MFA, cùng ca mới về OTP trước
bước đổi mật khẩu; xem [sửa lỗi xác thực](audit-fixes.md).

Backend riêng, settings sao chép, SMTP tắt và hai worker đạt **8/8 ca**:
7 ca nghiệp vụ hiện có và ca MFA bổ sung tạm thời. Mã test trong repo giữ
nguyên; kết quả runner mới nhất ở `tests/results/business_current.json`.

Ca MFA có 68 lượt HTTP, kiểm tra bật tự chọn, xác nhận mới bật, sai/thiếu mã,
OTP cũ và dùng lại, khóa sau 5 lần sai, mã dự phòng một lần, cấp bộ mới/tắt,
đổi/cấp lại mật khẩu giữ bảo mật, profile không bỏ MFA, không lộ auth qua API
Employee, Origin khác bị chặn và phiên thiết lập bị vô hiệu khi đổi mật khẩu.
Hai yêu cầu đồng thời dùng cùng OTP chỉ một yêu cầu được chấp nhận.
Đã kiểm tra challenge gắn trình duyệt, hủy/hết hạn, đổi mật khẩu làm vô hiệu,
và hai yêu cầu đồng thời dùng cùng challenge chỉ một yêu cầu được chấp nhận.
Đã mô phỏng ghi đè snapshot phiên cũ để xác minh thiết lập QR vẫn còn hiệu lực.

Chromium với API thật: menu tài khoản, tạo QR tại chỗ/xác nhận, tải mã dự phòng,
đăng xuất, chuyển tới trang OTP riêng, tải lại trang vẫn giữ bước xác thực,
chưa nhập đúng mã thì chưa được vào API, đăng nhập bằng mã dự phòng, tắt tự chọn
và màn hình 390px. Không lỗi JS; tài khoản/settings/dữ liệu thử được dọn.
Chưa quét bằng điện thoại vật lý trong lượt kiểm tra tự động này.
