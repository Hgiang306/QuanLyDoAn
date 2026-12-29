# Báo Cáo Thực Nghiệm Định Lượng & Kiểm Thử Tự Động (Đề tài #356)

> Ca Hội đồng đã được cập nhật theo phiếu cá nhân và đo lại ngày 23/12:
> [kết quả 5/5 trên hai cấu hình Rubric](../docs/council-testing.md).
> Các số liệu ngày 15/12 bên dưới giữ làm lịch sử.

> Đối chiếu ngưỡng mới: [Đánh giá riêng ngày 17/12/2026](SIMILARITY_THRESHOLD_REPORT.md). Các số liệu bên dưới là lần đo lịch sử ngày 15/12; Top-3 không phải Recall cảnh báo. “Âm tính < 60%” chỉ kiểm tra không đỏ, chưa chứng minh không báo nhầm hoặc không có cảnh báo vàng.

> Thời gian chạy đo thực tế: `2026-12-15 16:24:45 +07:00`  
> Môi trường đo: `Linux-6.18.33.2-microsoft-standard-WSL2-x86_64-with-glibc2.38` • `Python 3.8.20` • `8 CPU cores` • `RAM 3.67 GB` • Server `http://127.0.0.1:9035`

---

## 1. Kiểm Thử Phân Quyền 4 Vai Trò (RBAC), Khóa Cổng Tuần & Rubric OBE
- **Bộ test**: [`tests/test_rbac_deadlines_rubric.py`](../tests/test_rbac_deadlines_rubric.py)
- **Kết quả thực thi**: `5` ca kiểm thử — Thành công: `5` • Thất bại: `0` • Lỗi: `0`

Các kịch bản đã kiểm chứng trực tiếp qua HTTP API trên server sống:
1. `test_01_unauthenticated_blocked`: Chặn `401 UNAUTHORIZED` khi chưa đăng nhập.
2. `test_02_rbac_privilege_isolation`: Sinh viên & Giảng viên nhận `403 FORBIDDEN` khi gọi API vượt vai trò hoặc ghi chéo đề tài khác.
3. `test_03_weekly_portal_locks_and_extension`: Chặn `403 DEADLINE_LOCKED` (tuần quá hạn), `403 WEEK_NOT_OPEN` (tuần tương lai chưa tới hạn mở), mở lại được khi GVHD gia hạn có lưu vết (`submitted_under_extension = True`), và chặn `409` sau khi đã duyệt `passed`.
4. `test_04_defense_reviewer_conflict_blind_grading_and_publish`: Chặn trùng GVPB = GVHD (`400 CONFLICT_GVHD`), xác thực **Blind Grading** ẩn chéo điểm `gvhd`/`pb`/`hd`/`final_score` trước công bố, phát hiện lệch điểm QA (`spread = 3.0 >= 2.0`), công bố & khóa điểm (`400 SCORES_LOCKED`).
5. `test_05_rubric_formula_boundaries_and_historical_invariance`: Khớp 100% công thức trọng số `CLO1..CLO4` & 6 ngưỡng xếp loại (`9.0 / 8.0 / 7.0 / 5.5 / 4.0 / <4.0`), đảm bảo tính bất biến của bảng điểm đã khóa khi thay đổi cấu hình mới.

---

## 2. Đánh Giá Độ Chính Xác Phát Hiện Trùng Đề Tài Tiếng Việt (TF-IDF 1–2 Gram + Cosine)
- **Script**: [`benchmarks/bench_similarity.py`](bench_similarity.py)
- **Dữ liệu chi tiết**: [`benchmarks/results/similarity_eval.csv`](results/similarity_eval.csv)
- **Biểu đồ**: [`benchmarks/charts/similarity_recall_chart.png`](charts/similarity_recall_chart.png)

| Chỉ số | Giá trị đo thực tế | Ghi chú / Mục tiêu Đề cương Mục 8 |
| :--- | :---: | :--- |
| Kho đề tài thật đang hoạt động trong PostgreSQL | `424` đề tài | Sau bổ sung 4 cặp từ đồng nghĩa trong RAM: `427` đề tài |
| Tổng truy vấn dương tính kiểm thử | `24` cặp | 20 cặp từ DB thật + 4 cặp đồng nghĩa Anh–Việt (gồm `Edge AI` ↔ `trí tuệ nhân tạo tại biên`) |
| **Top-1 Accuracy (Precision@1)** | **`79.17%`** (`19/24`) | Đúng đề tài đích ngay vị trí #1 |
| **Recall@3** | **`95.83%`** (`23/24`) | Mục tiêu Đề cương: `>= 90%` |
| **Recall@5** | **`95.83%`** (`23/24`) | Mục tiêu Đề cương: `>= 90%` |
| **MRR (Mean Reciprocal Rank)** | **`0.8542`** | Càng gần `1.0` xếp hạng càng chuẩn |
| Kiểm thử âm tính (đề tài khác miền `< 60%`) | **`100.0%`** (`5/5`) | Không báo động giả mức Đỏ trên đề tài độc lập |
| Thời gian so khớp trung bình/truy vấn | `2.931 ms` | Chấm Cosine trên toàn vector IDF |

---

## 3. Đo Hiệu Năng Độ Trễ Hệ Thống (N = 100 lượt/endpoint)
- **Script**: [`benchmarks/bench_performance.py`](bench_performance.py)
- **Dữ liệu chi tiết**: [`benchmarks/results/latency_n100.csv`](results/latency_n100.csv)
- **Biểu đồ**: [`benchmarks/charts/latency_p50_p95_chart.png`](charts/latency_p50_p95_chart.png)

| Endpoint | Số lượt (N) | Lỗi | Min | p50 (Median) | Mean | **p95** | p99 | Max | Đạt ngưỡng `p95 <= 1.000 ms` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Kiểm tra trùng TF-IDF (POST) | 100 | 0 | 57.91 ms | 69.58 ms | 78.51 ms | **120.29 ms** | 217.8 ms | 247.26 ms | Đạt (`<= 1.000 ms`) |
| Lọc Báo cáo tuần (GET) | 100 | 0 | 12.25 ms | 20.73 ms | 30.1 ms | **68.7 ms** | 223.52 ms | 318.09 ms | Đạt (`<= 1.000 ms`) |
| Tổng hợp Tiến độ & Đợt (GET) | 100 | 0 | 1054.39 ms | 1258.83 ms | 1318.96 ms | **1793.84 ms** | 2152.47 ms | 2291.77 ms | Không đạt |

---

## 4. Lệnh Chạy Lại Đo Đạc Tái Lập
```bash
/mnt/d/QuanLyDoAn/bin/python /mnt/d/QuanLyDoAn/repo/benchmarks/run_all.py
```

<details>
<summary>Nhật ký chạy unittest chi tiết</summary>

```text
test_01_unauthenticated_blocked (test_rbac_deadlines_rubric.TestRbacDeadlinesRubric) ... ok
test_02_rbac_privilege_isolation (test_rbac_deadlines_rubric.TestRbacDeadlinesRubric) ... ok
test_03_weekly_portal_locks_and_extension (test_rbac_deadlines_rubric.TestRbacDeadlinesRubric) ... ok
test_04_defense_reviewer_conflict_blind_grading_and_publish (test_rbac_deadlines_rubric.TestRbacDeadlinesRubric) ... ok
test_05_rubric_formula_boundaries_and_historical_invariance (test_rbac_deadlines_rubric.TestRbacDeadlinesRubric) ... ok

----------------------------------------------------------------------
Ran 5 tests in 2.882s

OK
```
</details>
