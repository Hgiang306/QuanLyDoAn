# -*- coding: utf-8 -*-
"""One-click Quantitative Evaluation & Verification Runner for DATN #356.

Executes:
  1. tests/test_rbac_deadlines_rubric.py (unittest suite vs live server)
  2. benchmarks/bench_similarity.py (TF-IDF + Cosine Recall@3/Recall@5 & CSV/PNG)
  3. benchmarks/bench_performance.py (N=100 latency p50/p95/p99 & CSV/PNG)
And writes benchmarks/BENCHMARK_REPORT.md strictly from observed numbers.
"""

import datetime
import io
import json
import os
import sys
import unittest

BENCH_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_DIR = os.path.abspath(os.path.join(BENCH_DIR, ".."))
if REPO_DIR not in sys.path:
    sys.path.insert(0, REPO_DIR)
if BENCH_DIR not in sys.path:
    sys.path.insert(0, BENCH_DIR)

import bench_performance
import bench_similarity


def main():
    # 1. Run RBAC / Deadlines / Blind Grading / Rubric unittest suite
    loader = unittest.TestLoader()
    suite = loader.discover(os.path.join(REPO_DIR, "tests"))
    buf = io.StringIO()
    runner = unittest.TextTestRunner(stream=buf, verbosity=2)
    test_res = runner.run(suite)
    test_log = buf.getvalue()

    # 2. Run TF-IDF + Cosine similarity evaluation
    sim_summary = bench_similarity.run_benchmark()

    # 3. Run N=100 endpoint latency benchmark
    perf_summary = bench_performance.run_benchmark()

    # 4. Generate Markdown report strictly from measured metrics
    hw = perf_summary["hardware"]
    now_vn = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))).strftime("%Y-%m-%d %H:%M:%S +07:00")

    ep_rows = []
    for ep in perf_summary["endpoints"]:
        sla = "Đạt (`<= 1.000 ms`)" if ep["passes_1000ms_sla"] else "Không đạt"
        ep_rows.append(
            f"| {ep['label']} | {ep['iterations']} | {ep['errors']} | {ep['min_ms']} ms | "
            f"{ep['p50_ms']} ms | {ep['mean_ms']} ms | **{ep['p95_ms']} ms** | {ep['p99_ms']} ms | {ep['max_ms']} ms | {sla} |"
        )

    md = "\n".join([
        "# Báo Cáo Thực Nghiệm Định Lượng & Kiểm Thử Tự Động (Đề tài #356)",
        "",
        f"> Thời gian chạy đo thực tế: `{now_vn}`  ",
        f"> Môi trường đo: `{hw['os']}` • `Python {hw['python_version']}` • `{hw['cpu_cores']} CPU cores` • `RAM {hw['ram_total']}` • Server `{hw['base_url']}`",
        "",
        "---",
        "",
        "## 1. Kiểm Thử Phân Quyền 4 Vai Trò (RBAC), Khóa Cổng Tuần & Rubric OBE",
        f"- **Bộ test**: [`tests/test_rbac_deadlines_rubric.py`](../tests/test_rbac_deadlines_rubric.py)",
        f"- **Kết quả thực thi**: `{test_res.testsRun}` ca kiểm thử — Thành công: `{test_res.testsRun - len(test_res.failures) - len(test_res.errors)}` • Thất bại: `{len(test_res.failures)}` • Lỗi: `{len(test_res.errors)}`",
        "",
        "Các kịch bản đã kiểm chứng trực tiếp qua HTTP API trên server sống:",
        "1. `test_01_unauthenticated_blocked`: Chặn `401 UNAUTHORIZED` khi chưa đăng nhập.",
        "2. `test_02_rbac_privilege_isolation`: Sinh viên & Giảng viên nhận `403 FORBIDDEN` khi gọi API vượt vai trò hoặc ghi chéo đề tài khác.",
        "3. `test_03_weekly_portal_locks_and_extension`: Chặn `403 DEADLINE_LOCKED` (tuần quá hạn), `403 WEEK_NOT_OPEN` (tuần tương lai chưa tới hạn mở), mở lại được khi GVHD gia hạn có lưu vết (`submitted_under_extension = True`), và chặn `409` sau khi đã duyệt `passed`.",
        "4. `test_04_defense_reviewer_conflict_blind_grading_and_publish`: Chặn trùng GVPB = GVHD (`400 CONFLICT_GVHD`), xác thực **Blind Grading** ẩn chéo điểm `gvhd`/`pb`/`hd`/`final_score` trước công bố, phát hiện lệch điểm QA (`spread = 3.0 >= 2.0`), công bố & khóa điểm (`400 SCORES_LOCKED`).",
        "5. `test_05_rubric_formula_boundaries_and_historical_invariance`: Khớp 100% công thức trọng số `CLO1..CLO4` & 6 ngưỡng xếp loại (`9.0 / 8.0 / 7.0 / 5.5 / 4.0 / <4.0`), đảm bảo tính bất biến của bảng điểm đã khóa khi thay đổi cấu hình mới.",
        "",
        "---",
        "",
        "## 2. Đánh Giá Độ Chính Xác Phát Hiện Trùng Đề Tài Tiếng Việt (TF-IDF 1–2 Gram + Cosine)",
        f"- **Script**: [`benchmarks/bench_similarity.py`](bench_similarity.py)",
        f"- **Dữ liệu chi tiết**: [`benchmarks/results/similarity_eval.csv`](results/similarity_eval.csv)",
        f"- **Biểu đồ**: [`benchmarks/charts/similarity_recall_chart.png`](charts/similarity_recall_chart.png)",
        "",
        "| Chỉ số | Giá trị đo thực tế | Ghi chú / Mục tiêu Đề cương Mục 8 |",
        "| :--- | :---: | :--- |",
        f"| Kho đề tài thật đang hoạt động trong PostgreSQL | `{sim_summary['real_corpus_size']}` đề tài | Sau bổ sung 4 cặp từ đồng nghĩa trong RAM: `{sim_summary['augmented_corpus_size']}` đề tài |",
        f"| Tổng truy vấn dương tính kiểm thử | `{sim_summary['total_positive_queries']}` cặp | 20 cặp từ DB thật + 4 cặp đồng nghĩa Anh–Việt (gồm `Edge AI` ↔ `trí tuệ nhân tạo tại biên`) |",
        f"| **Top-1 Accuracy (Precision@1)** | **`{sim_summary['top1_accuracy_pct']}%`** (`{sim_summary['hits_top1']}/{sim_summary['total_positive_queries']}`) | Đúng đề tài đích ngay vị trí #1 |",
        f"| **Recall@3** | **`{sim_summary['recall_at_3_pct']}%`** (`{sim_summary['hits_top3']}/{sim_summary['total_positive_queries']}`) | Mục tiêu Đề cương: `>= 90%` |",
        f"| **Recall@5** | **`{sim_summary['recall_at_5_pct']}%`** (`{sim_summary['hits_top5']}/{sim_summary['total_positive_queries']}`) | Mục tiêu Đề cương: `>= 90%` |",
        f"| **MRR (Mean Reciprocal Rank)** | **`{sim_summary['mrr']}`** | Càng gần `1.0` xếp hạng càng chuẩn |",
        f"| Recall cảnh báo truy vấn (ngưỡng vàng {sim_summary['policy']['yellow_min_pct']}%) | **`{sim_summary['classification']['yellow']['recall_pct']}%`** | Khác tỷ lệ tìm đúng đích Top-3 |",
        f"| Đúng đích Top-3 và vượt ngưỡng vàng | **`{sim_summary['classification']['yellow']['target_warning_at_3_pct']}%`** | Phải đồng thời đúng đích và có cảnh báo ở đích |",
        f"| Âm tính tạm dưới ngưỡng đỏ | **`{sim_summary['negative_pass_rate_pct']}%`** (`{sim_summary['negative_passed']}/{sim_summary['total_negative_queries']}`) | Chỉ kiểm tra không đỏ; nhãn âm tính chưa được thẩm định độc lập |",
        f"| Thời gian so khớp trung bình/truy vấn | `{sim_summary['avg_query_ms']} ms` | Chấm Cosine trên toàn vector IDF |",
        "",
        "Xem [đánh giá ngưỡng riêng](SIMILARITY_THRESHOLD_REPORT.md) để đối chiếu ma trận nhầm lẫn, Precision/Recall/F1, các ca còn xanh và nhãn cần kiểm chứng. Top-3 cao không chứng minh khả năng cảnh báo cao; không chọn ngưỡng mới trên chính bộ đang báo cáo.",
        "",
        "---",
        "",
        f"## 3. Đo Hiệu Năng Độ Trễ Hệ Thống (N = {hw['iterations']} lượt/endpoint)",
        f"- **Script**: [`benchmarks/bench_performance.py`](bench_performance.py)",
        f"- **Dữ liệu chi tiết**: [`benchmarks/results/latency_n100.csv`](results/latency_n100.csv)",
        f"- **Biểu đồ**: [`benchmarks/charts/latency_p50_p95_chart.png`](charts/latency_p50_p95_chart.png)",
        "",
        "| Endpoint | Số lượt (N) | Lỗi | Min | p50 (Median) | Mean | **p95** | p99 | Max | Đạt ngưỡng `p95 <= 1.000 ms` |",
        "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
        *ep_rows,
        "",
        "---",
        "",
        "## 4. Lệnh Chạy Lại Đo Đạc Tái Lập",
        "```bash",
        "/mnt/d/QuanLyDoAn/bin/python /mnt/d/QuanLyDoAn/repo/benchmarks/run_all.py",
        "```",
        "",
        "<details>",
        "<summary>Nhật ký chạy unittest chi tiết</summary>",
        "",
        "```text",
        test_log.strip(),
        "```",
        "</details>",
        "",
    ])

    report_path = os.path.join(BENCH_DIR, "BENCHMARK_REPORT.md")
    with open(report_path, "w", encoding="utf-8") as f:
        f.write(md)

    out = {
        "unittest": {
            "testsRun": test_res.testsRun,
            "failures": len(test_res.failures),
            "errors": len(test_res.errors),
            "wasSuccessful": test_res.wasSuccessful(),
        },
        "similarity": sim_summary,
        "performance": perf_summary,
        "report_path": report_path,
    }
    print(json.dumps(out, ensure_ascii=False, indent=2))
    if not test_res.wasSuccessful():
        sys.exit(1)


if __name__ == "__main__":
    main()

