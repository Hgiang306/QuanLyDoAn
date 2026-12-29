# Công cụ và skill hỗ trợ dự án

Cài ngày 24/12/2026 trên Windows, theo yêu cầu người dùng. Bản cài này phục vụ
agent lập trình; không thay thế chatbot Groq của ứng dụng.

## Những gì đã cài

| Thành phần | Phiên bản | Cách dùng trong PowerShell |
|---|---|---|
| Playwright CLI | 0.1.27 | `playwright-cli.cmd --help` |
| Ponytail | commit trong lock | Đọc `.agents/skills/ponytail/SKILL.md` và skill con theo tác vụ |
| OmniRoute | 3.8.55 | `omniroute.cmd --help` |
| Graphify | graphifyy 0.9.132 | `graphify.cmd --help` |
| uv | 0.14.0 | `& "$env:USERPROFILE/.local/bin/uv.exe" --version` |
| Anthropic Skills | commit trong lock | 19 skill trong `.agents/skills/` |
| AgentSkills.io | 9 trang tài liệu | `.agents/references/agent-skills/llms.txt` |

Tổng cộng **74 skill**: 1 Playwright, 7 Ponytail, 46 OmniRoute, 1 Graphify,
19 Anthropic. Danh mục kèm mô tả nằm trong [skill-catalog.md](skill-catalog.md).
Nguồn, commit, checksum và các mục loại trừ nằm trong [tooling-lock.json](tooling-lock.json).
Không sao chép skill dành cho phát triển nội bộ Playwright, fixture kiểm thử
OmniRoute, bản adapter OpenClaw lặp lại của Ponytail hoặc template Anthropic.

Ponytail cài theo phương án skill được tài liệu INSTALL.md hỗ trợ; không cần
plugin lifecycle hook để đọc và áp dụng các skill này. Bản Ponytail đi kèm
OmniRoute đặt tên `omniroute-ponytail` để phân biệt với bản gốc. Mặc định dùng
bản gốc cho tác vụ lập trình thông thường.

## Chọn skill và tuân thủ

1. Đọc yêu cầu hiện tại và quy tắc dự án trước; tra tên/mô tả trong danh mục.
2. Đọc đầy đủ `SKILL.md` của các skill phù hợp, sau đó mở đúng references cần dùng.
3. Áp dụng hết phần hướng dẫn liên quan và tương thích; kiểm tra kết quả theo tác vụ.
4. Khi xung đột, quy tắc dự án và yêu cầu người dùng được ưu tiên hơn skill bên ngoài;
   thông báo giới hạn nếu xung đột ảnh hưởng kết quả.

Gợi ý định tuyến:

- Viết/sửa code: `ponytail`; review: `ponytail-review`; rà soát: `ponytail-audit`.
- Trình duyệt: `playwright-cli`; kiểm tra web: `webapp-testing`.
- Word/PDF/slide/Excel: lần lượt `docx`, `pdf`, `pptx`, `xlsx`.
- Thiết kế: `frontend-design` cho thẩm mỹ, nhưng vẫn dùng GonrinJS/staticv3;
  không chuyển sang React/Tailwind theo ví dụ generic của skill khác.
- Kiến trúc/call graph: `graphify`, ưu tiên graph đã có; nếu chưa có và chỉ cần
  một tra cứu nhỏ, dùng `rg` và đọc file phù hợp.
- OmniRoute: chọn đúng nhóm `cli-*` hoặc `omni-*` theo chức năng đang thao tác.
- Tạo skill mới: phân biệt skill `skill-creator` của Anthropic trong dự án với
  skill hệ thống cùng tên; gọi bằng đường dẫn rõ ràng khi cần.

Không đọc mọi skill trong mọi lượt hoặc chạy mọi script sau cài đặt. Những skill
đòi hỏi công cụ, API hoặc thư viện riêng cần kiểm tra dependency trước khi dùng.
Danh mục này là tri thức lưu bằng file, không phải huấn luyện lại mô hình.

## Môi trường Windows

Hai CLI Node được cài vào `%APPDATA%/npm`. Dùng đuôi `.cmd` trong PowerShell
vì chính sách hiện tại chặn shim `.ps1`; không cần đổi execution policy.

Graphify dùng Python 3.12 riêng do uv quản lý, tại:
`%APPDATA%/uv/tools/graphifyy/Scripts/python.exe`.
Đã cài thêm extras `pdf`, `office`, `mcp`. Không thay đổi Python 3.8 của ứng dụng.
Windows Application Control chặn launcher `graphify.exe` do uv tạo; `graphify.cmd`
trong `%APPDATA%/npm` chạy module Python đã được kiểm tra thành công:

```powershell
& "$env:APPDATA/uv/tools/graphifyy/Scripts/python.exe" -m graphify --version
```

`graphify-mcp.cmd` khởi chạy MCP stdio khi client được cấu hình sử dụng nó.
Cài executable không đồng nghĩa đã đăng ký kết nối MCP trong IDE.
Đã thêm `%USERPROFILE%/.local/bin` vào user PATH cho uv; mở terminal/IDE mới
để các tiến trình mới nhận PATH. Skills mới có thể được khám phá từ lượt tiếp theo;
nếu client lưu cache danh mục thì mở phiên làm việc mới.

## Graphify: dùng cục bộ

Ví dụ phân tích mã nguồn không gọi LLM:

```powershell
graphify.cmd extract <thu-muc-ma-nguon> --code-only --max-workers 1 --no-cluster --out <thu-muc-ket-qua>
graphify.cmd query "ten_ham" --graph <thu-muc-ket-qua>/graphify-out/graph.json
```

Giới hạn phạm vi vào mã nguồn cần khảo sát. Loại trừ `env/`, `.env*`, credentials,
khóa, database dump, uploads/private_uploads, log, venv, node_modules và nội dung
người dùng. Phân tích semantic của tài liệu/ảnh có thể gửi dữ liệu đến nhà cung cấp
LLM, vì vậy cần xác định rõ phạm vi được phép trước khi dùng. Không tự cài Git hook,
thay đổi cấu hình provider của IDE hoặc bật chế độ chạy nền chỉ vì skill đề nghị.

## OmniRoute: bắt đầu sử dụng

```powershell
omniroute.cmd serve --no-open --no-tray
```

Dashboard mặc định: `http://localhost:20128`. Lần đầu thiết lập tài khoản quản trị
theo dashboard, kết nối nhà cung cấp AI và tạo API key riêng cho OmniRoute.
Không chép API key của ứng dụng vào file hướng dẫn/skill. Chưa cấu hình nhà cung cấp
thì không thể kết luận gọi model đã hoạt động. Ứng dụng ĐATN vẫn dùng cấu hình
Groq hiện có; cài router không tự chuyển các cuộc gọi AI sang router.

Không tự bật tunnel, đồng bộ cloud, autostart hoặc xuất credentials dạng rõ.

## Nguồn

- https://github.com/microsoft/playwright-cli
- https://github.com/DietrichGebert/ponytail/blob/main/INSTALL.md
- https://github.com/cheaper-inference/OmniRoute (repo cũ chuyển hướng tới đây)
- https://github.com/Graphify-Labs/graphify
- https://github.com/anthropics/skills
- https://agentskills.io

Kết quả kiểm tra thực tế được ghi trong [tooling-verification.json](tooling-verification.json).
