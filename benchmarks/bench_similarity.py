# -*- coding: utf-8 -*-
"""Quantitative Evaluation of Vietnamese Thesis Duplicate Detection (TF-IDF + 1-2 Gram + Cosine).

Separates single-target retrieval hit rates from provisional query-warning
confusion matrices against active PostgreSQL topics, writes CSV + JSON results, and
generates a PNG summary chart using Pillow (no matplotlib dependency required).
"""

import csv
import json
import os
import sys
import time
import hashlib
from datetime import datetime, timezone, timedelta
from types import SimpleNamespace

from PIL import Image, ImageDraw, ImageFont

REPO_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if REPO_DIR not in sys.path:
    sys.path.insert(0, REPO_DIR)

from application.database import db
from application.models import Project
from application.controllers.api_similarity import (
    _build_tfidf_corpus,
    _score_query_against_corpus,
    _similarity_level,
    SIMILARITY_POLICY,
)

RESULTS_DIR = os.path.join(os.path.dirname(__file__), "results")
CHARTS_DIR = os.path.join(os.path.dirname(__file__), "charts")

    # 20 Positive query-target pairs mapped directly to real topics in PostgreSQL
# plus 4 synonym anchors (reused from the DB or added in memory).
POSITIVE_CASES = [
    ("DATN-012", "Ứng dụng trí tuệ nhân tạo nhận dạng gương mặt kiểm soát ra vào ký túc xá", "Synonym AI + paraphrase"),
    ("DATN-003", "Ứng dụng Deep Learning phát hiện xâm nhập và bất thường mạng Internet vạn vật", "Synonym Deep Learning & IoT"),
    ("DATN-010", "Phát triển giải pháp Deep Learning nhận diện giọng nói giả mạo", "Synonym Deep Learning"),
    ("DATN-011", "Website đề xuất quần áo thời trang dựa trên truy vấn hình ảnh tương tự", "Paraphrase image search"),
    ("DATN-013", "Sử dụng Machine Learning dự báo rời mạng viễn thông kết hợp tối ưu tham số", "Synonym Machine Learning"),
    ("DATN-015", "Nhận dạng tiếng ồn môi trường áp dụng mô hình YAMNet học chuyển giao", "Paraphrase YAMNet transfer"),
    ("DATN-017", "Đánh giá mô hình YOLO và Transformer nhận diện sâu bệnh lá cây trồng", "Paraphrase YOLO plant"),
    ("DATN-018", "So sánh VGG16, MobileNetV2, EfficientNet phân loại ảnh X-quang phổi", "Direct paraphrase CNN X-ray"),
    ("DATN-019", "Phát hiện giao dịch thẻ tín dụng gian lận với xử lý mất cân bằng dữ liệu", "Word-order paraphrase"),
    ("DATN-020", "Phần mềm web quản lý tồn kho hàng hóa bằng mã QR", "Paraphrase QR warehouse"),
    ("DATN-022", "Phân tích nhận dạng cảm xúc khuôn mặt dùng kiến trúc Deep Learning", "Synonym Deep Learning"),
    ("DATN-024", "Hệ thống điểm danh thông minh bằng trí tuệ nhân tạo nhận dạng khuôn mặt", "Synonym AI + nhan dien/nhan dang"),
    ("DATN-026", "Ứng dụng Machine Learning phát hiện tấn công xâm nhập mạng Internet vạn vật", "Synonym ML + IoT"),
    ("DATN-042", "Nhà thông minh tích hợp trí tuệ nhân tạo và Internet vạn vật học hành vi người dùng", "Synonym AI + IoT"),
    ("DATN-065", "Nền tảng Smart Locker cấp phát thiết bị qua Internet vạn vật tại Đại học Đại Nam", "Synonym IoT + paraphrase"),
    ("DATN-066", "Ứng dụng mua bán ô tô cũ tích hợp trí tuệ nhân tạo định giá và gợi ý", "Synonym AI + paraphrase"),
    ("DATN-072", "Hệ thống trí tuệ nhân tạo phát hiện lỗ hổng kiến thức và gợi ý ôn tập cho học sinh", "Synonym AI + paraphrase"),
    ("DATN-080", "Phần mềm quản lý bán hàng và kho hàng tích hợp quét hóa đơn OCR và chatbot AI", "Paraphrase OCR + AI"),
    ("DATN-101", "Nhận dạng phân loại biển báo giao thông tại Việt Nam", "Synonym nhan dien + paraphrase"),
    ("DATN-103", "Hệ thống quản trị server và tài khoản phòng Lab AIoT Đại học Đại Nam", "Paraphrase AIoT Lab"),
]

# Additional in-memory synonym & paraphrase anchors matching Cam nang #356 Question #1
SYNTHETIC_ANCHOR_TOPICS = [
    {
        "id": "SYN-EDGE-AI",
        "code": "SYN-001",
        "name": "Hệ thống chấm công nhận diện khuôn mặt Edge AI",
        "description": "Nhận diện khuôn mặt thời gian thực trên thiết bị biên cho doanh nghiệp.",
        "query": "Ứng dụng trí tuệ nhân tạo tại biên điểm danh nhân sự qua camera",
        "note": "Cam nang #356 Câu 1 (Edge AI <-> trí tuệ nhân tạo tại biên)",
    },
    {
        "id": "SYN-NLP-CHAT",
        "code": "SYN-002",
        "name": "Xây dựng trợ lý ảo giải đáp học vụ sinh viên bằng xử lý ngôn ngữ tự nhiên",
        "description": "Tư vấn quy chế đào tạo đại học bằng mô hình ngôn ngữ.",
        "query": "Phát triển chatbot hỏi đáp quy chế sinh viên ứng dụng NLP",
        "note": "Synonym NLP <-> xử lý ngôn ngữ tự nhiên",
    },
    {
        "id": "SYN-BC-TRACE",
        "code": "SYN-003",
        "name": "Ứng dụng chuỗi khối truy xuất nguồn gốc nông sản sạch",
        "description": "Lưu vết chuỗi cung ứng nông sản minh bạch không thể sửa đổi.",
        "query": "Hệ thống Blockchain theo dõi nguồn gốc thực phẩm và nông sản",
        "note": "Synonym Blockchain <-> chuỗi khối",
    },
    {
        "id": "SYN-CV-TRAFFIC",
        "code": "SYN-004",
        "name": "Ứng dụng thị giác máy tính đếm lưu lượng phương tiện giao thông",
        "description": "Theo dõi camera ngã tư đo mật độ xe cộ thời gian thực.",
        "query": "Phát triển phần mềm Computer Vision giám sát và đếm xe giao thông",
        "note": "Synonym Computer Vision <-> thị giác máy tính",
    },
]

# Provisional negative labels. These have NOT been independently adjudicated
# against every topic in the corpus; related-domain matches need human review.
NEGATIVE_CASES = [
    ("Ứng dụng thực tế ảo tăng cường AR tham quan bảo tàng lịch sử Việt Nam", "Unrelated VR/AR museum", False),
    ("Phần mềm quản lý sân cầu lông và đặt lịch thuê sân trực tuyến", "Unrelated sports booking", False),
    ("Hệ thống mô phỏng phản ứng hóa học 3D cho học sinh trung học phổ thông", "Unrelated 3D chemistry", False),
    ("Website quản lý phòng khám nha khoa và đặt lịch hẹn bệnh nhân sử dụng thanh toán VNPay", "Distinct domain dental clinic", False),
    ("Xây dựng ứng dụng Web quản lý cửa hàng thú cưng và bán đồ ăn vật nuôi", "Distinct domain pet shop", False),
]


def threshold_metrics(rows, threshold):
    positives = [row for row in rows if row["expected_label"] == 1]
    negatives = [row for row in rows if row["expected_label"] == 0]
    tp = sum(row["top1_score_pct"] >= threshold for row in positives)
    fp = sum(row["top1_score_pct"] >= threshold for row in negatives)
    fn, tn = len(positives) - tp, len(negatives) - fp
    target_hits = sum(str(row["rank_found"]) in ("1", "2", "3") and row["target_similarity_pct"] >= threshold for row in positives)
    percent = lambda n, d: round(100.0 * n / d, 2) if d else None
    return {
        "threshold_pct": threshold, "tp": tp, "fp": fp, "fn": fn, "tn": tn,
        "precision_pct": percent(tp, tp + fp), "recall_pct": percent(tp, tp + fn),
        "f1_pct": percent(2 * tp, 2 * tp + fp + fn),
        "false_positive_rate_pct": percent(fp, fp + tn),
        "target_warning_at_3_count": target_hits,
        "target_warning_at_3_pct": percent(target_hits, len(positives)),
    }


def _write_threshold_report(summary, rows, sweep):
    path = os.path.join(os.path.dirname(__file__), "SIMILARITY_THRESHOLD_REPORT.md")
    p = summary["classification"]["yellow"]
    lines = [
        "# Đánh giá ngưỡng cảnh báo tương đồng đề tài",
        "", f"Đo lúc: {summary['measured_at']}.",
        f"Kho so khớp: {summary['augmented_corpus_size']} đề tài; {summary['total_positive_queries']} truy vấn dương tính và {summary['total_negative_queries']} nhãn âm tính tạm thời.",
        f"Dấu vân tay dữ liệu/cấu hình: `{summary['dataset_fingerprint']}`.", "",
        "## Phân biệt các kết quả", "",
        f"- Tìm đúng đích Top-1: {summary['hits_top1']}/{summary['total_positive_queries']} ({summary['top1_accuracy_pct']}%).",
        f"- Tìm đúng đích Top-3: {summary['hits_top3']}/{summary['total_positive_queries']} ({summary['recall_at_3_pct']}%). Đây là tỷ lệ có đích được gán nhãn trong Top-3, chưa xét ngưỡng cảnh báo.",
        f"- Có cảnh báo ở bất kỳ ứng viên nào tại {p['threshold_pct']}%: {p['tp']}/{summary['total_positive_queries']} ({p['recall_pct']}%).",
        f"- Đúng đích Top-3 VÀ đích vượt ngưỡng {p['threshold_pct']}%: {p['target_warning_at_3_count']}/{summary['total_positive_queries']} ({p['target_warning_at_3_pct']}%).",
        "- Điểm TF-IDF/Cosine là độ tương đồng văn bản, không phải xác suất trùng. Mức xanh chỉ có nghĩa là chưa vượt ngưỡng.", "",
        "## So sánh ngưỡng (tham khảo theo nhãn tạm)", "",
        "| Ngưỡng | TP | FP | FN | TN | Precision | Recall cảnh báo truy vấn | F1 | Tỷ lệ báo nhầm trên âm tính | Đúng đích Top-3 và cảnh báo |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for result in sweep:
        if result["threshold_pct"] not in (16, 19, 20, 25, 30, 35, 40, 50, 60):
            continue
        fmt = lambda value: "—" if value is None else f"{value}%"
        lines.append("| " + " | ".join(str(result[key]) for key in ("threshold_pct", "tp", "fp", "fn", "tn")) + " | " + " | ".join(fmt(result[key]) for key in ("precision_pct", "recall_pct", "f1_pct", "false_positive_rate_pct", "target_warning_at_3_pct")) + " |")
    lines += ["", "TP/FP/FN/TN ở bảng trên được tính ở cấp truy vấn: chỉ cần một ứng viên vượt ngưỡng là có cảnh báo. Cột cuối yêu cầu chính đích được gán nhãn nằm trong Top-3 và vượt ngưỡng; không đánh đồng hai phép đo.",
        "Bộ nhãn chưa phân biệt trùng rõ / giao thoa / khác biệt, nên đây là các phép lọc nhị phân tham khảo theo ngưỡng; chưa phải đánh giá đúng/sai của cả ba màu.",
        "", "## Các ca dương tính còn xanh", "",
        "| Đích | Hạng trong Top-5 | Điểm đích | Điểm lớn nhất của truy vấn |",
        "| --- | --- | --- | --- |"]
    for row in rows:
        if row["expected_label"] == 1 and row["level"] == "green":
            lines.append(f"| {row['target_code']} | {row['rank_found']} | {row['target_similarity_pct']}% | {row['top1_score_pct']}% |")
    lines += ["", "## Nhãn cần kiểm chứng", "",
        "| Truy vấn đang giả định âm tính | Ứng viên gần nhất | Điểm |",
        "| --- | --- | --- |"]
    for row in rows:
        if row["expected_label"] == 0:
            title = row["query_title"].replace("|", "/")
            top = (row["top1_code"] + " — " + row["top1_title"]).replace("|", "/")
            lines.append(f"| {title} | {top} | {row['top1_score_pct']}% |")
    lines += ["", "Các nhãn hiện tại là nhãn dự kiến, chưa có biên bản thẩm định độc lập. Ví dụ truy vấn phòng khám nha khoa có thể giao thoa với đề tài quản lý phòng khám đang có; không mặc định coi mọi cảnh báo ở truy vấn này là báo nhầm.",
        "Chỉ có một đích kỳ vọng cho mỗi truy vấn dương tính, nên một ứng viên cùng nghiệp vụ khác đích chưa chắc là kết quả sai. Đích không có trong Top-5 vẫn được tính điểm riêng, không gán nhầm điểm 0.",
        "", "## Quyết định triển khai", "",
        f"Giữ ngưỡng rà soát {SIMILARITY_POLICY['yellow_min_pct']}% và tương đồng cao {SIMILARITY_POLICY['red_min_pct']}%. Đây là chính sách tạm thời `{SIMILARITY_POLICY['version']}`, chưa phải ngưỡng đã hiệu chỉnh và xác nhận trên dữ liệu độc lập.",
        "Chưa tự động chọn ngưỡng tối ưu từ chính bộ đang đánh giá. Hạ ngưỡng đơn thuần không tách được các ca dương/âm có điểm chồng lấn; 5 nhãn âm tính cũng quá ít để khẳng định độ tin cậy.",
        "Cần giảng viên xác nhận nhãn cặp đề tài, gồm ca cùng công nghệ nhưng khác bài toán và ca diễn đạt khác nhưng cùng bài toán; tách tập hiệu chỉnh với tập đánh giá độc lập trước khi thay ngưỡng vận hành.",
        "", "## Tệp kết quả và chạy lại", "",
        "- `results/similarity_eval.csv`: điểm truy vấn, điểm đích, nhãn tạm và mức cảnh báo riêng.",
        "- `results/similarity_threshold_sweep.csv`: ma trận nhầm lẫn và chỉ số cho ngưỡng 0–100%.",
        "- `results/similarity_label_review.csv`: những ca cần kiểm chứng nhãn hoặc còn bỏ sót.",
        "- Chạy `python benchmarks/bench_similarity.py` trong môi trường dự án đã nạp cấu hình DB. Chỉ đọc DB; các đề tài bổ sung chỉ nằm trong RAM.",
        "- Kết quả phụ thuộc kho DB tại thời điểm đo; dấu vân tay giúp nhận biết khi dữ liệu hoặc truy vấn đã đổi. Không coi đây là đánh giá độc lập trên tập dữ liệu đóng băng.", ""]
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    return path


def _load_font(size, bold=False):
    candidates = [
        f"/usr/share/fonts/truetype/dejavu/DejaVuSans{'-Bold' if bold else ''}.ttf",
        f"/usr/share/fonts/truetype/liberation/LiberationSans{'-Bold' if bold else '-Regular'}.ttf",
    ]
    for p in candidates:
        if os.path.exists(p):
            return ImageFont.truetype(p, size=size)
    return ImageFont.load_default()


def _draw_similarity_chart(summary, out_png):
    w, h = 1100, 480
    img = Image.new("RGB", (w, h), "#ffffff")
    draw = ImageDraw.Draw(img)
    f_title = _load_font(20, bold=True)
    f_sub = _load_font(13)
    f_lbl = _load_font(13, bold=True)
    f_val = _load_font(14, bold=True)

    draw.text((36, 24), "Đánh giá Độ chính xác Phát hiện Trùng Đề tài (TF-IDF 1-2 gram + Cosine)", fill="#0f172a", font=f_title)
    draw.text(
        (36, 54),
        f"Kho dữ liệu thật PostgreSQL: {summary['real_corpus_size']} đề tài • Tổng truy vấn dương tính: {summary['total_positive_queries']} cặp paraphrase & từ đồng nghĩa",
        fill="#475569",
        font=f_sub,
    )

    metrics = [
        ("Tìm đúng đích Top-1", summary["top1_accuracy_pct"], "#2563eb"),
        ("Tìm đúng đích Top-3", summary["recall_at_3_pct"], "#0ea5e9"),
        ("Cảnh báo truy vấn (ngưỡng vàng)", summary["classification"]["yellow"]["recall_pct"], "#d97706"),
        ("Đúng đích Top-3 và cảnh báo", summary["classification"]["yellow"]["target_warning_at_3_pct"], "#8b5cf6"),
        ("Báo nhầm / âm tính tạm", summary["classification"]["yellow"]["false_positive_rate_pct"], "#dc2626"),
    ]

    chart_x0, chart_y0 = 320, 105
    chart_w = 560
    bar_h = 40
    gap = 26

    for idx, (label, val, color) in enumerate(metrics):
        y = chart_y0 + idx * (bar_h + gap)
        draw.text((36, y + 10), label, fill="#1e293b", font=f_lbl)
        draw.rectangle([chart_x0, y, chart_x0 + chart_w, y + bar_h], fill="#f1f5f9", outline="#e2e8f0")
        fill_w = int((min(100.0, val) / 100.0) * chart_w)
        if fill_w:
            draw.rectangle([chart_x0, y, chart_x0 + fill_w, y + bar_h], fill=color)
        draw.text((chart_x0 + fill_w + 10, y + 10), f"{val:.2f}%", fill="#0f172a", font=f_val)

    draw.text(
        (36, h - 32),
        "Top-3 đạt 90% không có nghĩa là cảnh báo đúng 90%. Nhãn âm tính chưa được kiểm chứng độc lập.",
        fill="#64748b",
        font=f_sub,
    )
    os.makedirs(os.path.dirname(out_png), exist_ok=True)
    img.save(out_png)


def run_benchmark():
    os.makedirs(RESULTS_DIR, exist_ok=True)
    os.makedirs(CHARTS_DIR, exist_ok=True)

    real_projs = db.session.query(Project).filter(Project.deleted == False, Project.status != 4).all()
    code_to_proj = {str(p.code or "").strip(): p for p in real_projs}
    name_to_proj = {str(p.name or "").strip().lower(): p for p in real_projs}

    # Add synthetic anchor topics in-memory only if not already present in PostgreSQL
    aug_projs = list(real_projs)
    mapped_anchors = []
    for syn in SYNTHETIC_ANCHOR_TOPICS:
        existing_match = name_to_proj.get(syn["name"].strip().lower())
        if existing_match:
            mapped_anchors.append((str(existing_match.id), str(existing_match.code or syn["code"]), existing_match.name, syn["query"], syn["note"], "DB_REAL_K15"))
        else:
            aug_projs.append(SimpleNamespace(
                id=syn["id"],
                code=syn["code"],
                name=syn["name"],
                description=syn["description"],
                client_name="K15",
                client_no="đợt 1",
                manager="GV Mẫu",
                status=1,
            ))
            mapped_anchors.append((syn["id"], syn["code"], syn["name"], syn["query"], syn["note"], "SYNONYM_ANCHOR"))

    n_docs, idf, vectors = _build_tfidf_corpus(aug_projs)

    rows = []
    hits_top1 = 0
    hits_top3 = 0
    hits_top5 = 0
    mrr_sum = 0.0
    total_pos = 0
    query_times_ms = []

    # Build unified list of positive test cases (20 real DB + 4 synonym anchors)
    all_pos = []
    for code, query, note in POSITIVE_CASES:
        target = code_to_proj.get(code)
        if not target:
            raise ValueError("Thiếu đích benchmark trong DB: " + code)
        all_pos.append((str(target.id), code, target.name, query, note, "DB_REAL"))
    for syn_tuple in mapped_anchors:
        all_pos.append(syn_tuple)
    vector_by_id = {str(v[0].id): v for v in vectors}

    for target_id, target_code, target_name, query_title, note, source_type in all_pos:
        total_pos += 1
        t0 = time.perf_counter()
        max_pct, level, matches = _score_query_against_corpus(
            query_title, "", n_docs, idf, vectors, exclude_id="", top_k=5
        )
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 3)
        query_times_ms.append(elapsed_ms)

        match_codes = [m["code"] for m in matches]
        rank = 0
        target_vector = vector_by_id.get(target_id)
        if target_vector is None:
            raise ValueError("Đích benchmark không có vector: " + target_code)
        target_score, _, _ = _score_query_against_corpus(query_title, "", n_docs, idf, [target_vector])
        for idx, m in enumerate(matches, 1):
            if m["project_id"] == target_id or m["code"] == target_code:
                rank = idx
                break

        if rank == 1:
            hits_top1 += 1
        if 1 <= rank <= 3:
            hits_top3 += 1
        if 1 <= rank <= 5:
            hits_top5 += 1
        if rank > 0:
            mrr_sum += 1.0 / rank

        rows.append({
            "expected_label": 1,
            "label_status": "provisional_single_target",
            "source": source_type,
            "target_code": target_code,
            "target_title": target_name,
            "query_title": query_title,
            "case_type": note,
            "rank_found": rank if rank > 0 else "MISS",
            "target_similarity_pct": target_score,
            "top1_code": matches[0]["code"] if matches else "",
            "top1_title": matches[0]["name"] if matches else "",
            "top1_score_pct": max_pct,
            "level": level,
            "target_level": _similarity_level(target_score),
            "target_warning_at_3": bool(1 <= rank <= 3 and target_score >= SIMILARITY_POLICY["yellow_min_pct"]),
            "top5_codes": "|".join(match_codes),
            "elapsed_ms": elapsed_ms,
        })

    neg_passed = 0
    neg_rows = []
    for neg_title, note, _ in NEGATIVE_CASES:
        t0 = time.perf_counter()
        max_pct, level, matches = _score_query_against_corpus(neg_title, "", n_docs, idf, vectors, top_k=5)
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 3)
        is_ok = max_pct < SIMILARITY_POLICY["red_min_pct"]
        if is_ok:
            neg_passed += 1
        neg_rows.append({
            "expected_label": 0,
            "label_status": "provisional_negative_requires_review",
            "source": "NEGATIVE",
            "target_code": "NONE",
            "target_title": "Không trùng (Đề tài độc lập)",
            "query_title": neg_title,
            "case_type": note,
            "rank_found": "NOT_APPLICABLE",
            "target_similarity_pct": None,
            "top1_code": matches[0]["code"] if matches else "",
            "top1_title": matches[0]["name"] if matches else "",
            "top1_score_pct": max_pct,
            "level": level,
            "target_level": "NOT_APPLICABLE",
            "target_warning_at_3": False,
            "top5_codes": "|".join(m["code"] for m in matches),
            "elapsed_ms": elapsed_ms,
        })

    csv_path = os.path.join(RESULTS_DIR, "similarity_eval.csv")
    all_csv_rows = rows + neg_rows
    with open(csv_path, "w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(all_csv_rows[0].keys()))
        writer.writeheader()
        writer.writerows(all_csv_rows)

    top1_pct = round(100.0 * hits_top1 / max(1, total_pos), 2)
    recall3_pct = round(100.0 * hits_top3 / max(1, total_pos), 2)
    recall5_pct = round(100.0 * hits_top5 / max(1, total_pos), 2)
    mrr_val = round(mrr_sum / max(1, total_pos), 4)
    neg_pct = round(100.0 * neg_passed / max(1, len(NEGATIVE_CASES)), 2)
    avg_ms = round(sum(query_times_ms) / max(1, len(query_times_ms)), 3)

    summary = {
        "measured_at": datetime.now(timezone(timedelta(hours=7))).isoformat(timespec="seconds"),
        "policy": dict(SIMILARITY_POLICY),
        "label_status": "provisional_not_independently_adjudicated",
        "labels_have_severity": False,
        "real_corpus_size": len(real_projs),
        "augmented_corpus_size": n_docs,
        "total_positive_queries": total_pos,
        "total_negative_queries": len(NEGATIVE_CASES),
        "hits_top1": hits_top1,
        "hits_top3": hits_top3,
        "hits_top5": hits_top5,
        "top1_accuracy_pct": top1_pct,
        "recall_at_3_pct": recall3_pct,
        "recall_at_5_pct": recall5_pct,
        "mrr": mrr_val,
        "negative_passed": neg_passed,
        "negative_pass_rate_pct": neg_pct,
        "avg_query_ms": avg_ms,
        "csv_path": csv_path,
    }
    fingerprint_data = {
        "corpus": sorted((str(p.id), p.name or "", p.description or "") for p in aug_projs),
        "positive_cases": all_pos, "negative_cases": NEGATIVE_CASES, "policy": SIMILARITY_POLICY,
    }
    summary["dataset_fingerprint"] = hashlib.sha256(json.dumps(fingerprint_data, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()
    sweep = [threshold_metrics(all_csv_rows, threshold) for threshold in range(101)]
    summary["classification"] = {
        "yellow": sweep[SIMILARITY_POLICY["yellow_min_pct"]],
        "red": sweep[SIMILARITY_POLICY["red_min_pct"]],
    }
    summary["positive_green_count"] = sum(row["level"] == "green" for row in rows)
    summary["threshold_decision"] = "retain_policy_pending_independent_labels"
    sweep_path = os.path.join(RESULTS_DIR, "similarity_threshold_sweep.csv")
    with open(sweep_path, "w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(sweep[0]))
        writer.writeheader(); writer.writerows(sweep)
    review_rows = [dict(row, review_reason="verify_negative_label_against_corpus" if row["expected_label"] == 0 else "positive_below_warning_or_target_outside_top3") for row in all_csv_rows if row["expected_label"] == 0 or row["level"] == "green" or str(row["rank_found"]) not in ("1", "2", "3")]
    review_path = os.path.join(RESULTS_DIR, "similarity_label_review.csv")
    with open(review_path, "w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(all_csv_rows[0]) + ["review_reason"])
        writer.writeheader(); writer.writerows(review_rows)
    summary["threshold_report_path"] = _write_threshold_report(summary, all_csv_rows, sweep)
    summary["threshold_sweep_path"] = sweep_path
    summary["label_review_path"] = review_path
    summary["negative_pass_rate_definition"] = "Legacy field: fraction of provisional negatives below red threshold; NOT absence of all warnings."
    chart_path = os.path.join(CHARTS_DIR, "similarity_recall_chart.png")
    summary["chart_path"] = chart_path
    json_path = os.path.join(RESULTS_DIR, "similarity_summary.json")
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)

    _draw_similarity_chart(summary, chart_path)
    return summary


if __name__ == "__main__":
    res = run_benchmark()
    print(json.dumps(res, ensure_ascii=False, indent=2))

