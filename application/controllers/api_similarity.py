# -*- coding: utf-8 -*-
"""Vietnamese Topic Duplicate Detection API (TF-IDF + 1-2 Gram + Cosine Similarity).

Preprocesses Vietnamese thesis titles and descriptions (canonicalizing domain
synonyms such as 'Edge AI' <-> 'trí tuệ nhân tạo tại biên', removing common
academic boilerplate & stopwords), extracts 1-2 gram TF-IDF vectors, and ranks
similar topics in PostgreSQL with Cosine Similarity.
"""

import math
import re
import time
import unicodedata
from collections import Counter

from gatco.response import json

from application.server import app
from application.database import db
from application.extensions import auth as _auth_ext
from application.models import Project

SIMILARITY_POLICY = {
    "version": "tfidf-v2-concepts-review-only-35-60",
    "yellow_min_pct": 35,
    "red_min_pct": 60,
    "calibration_status": "provisional",
    "score_kind": "text_similarity_not_probability",
    "score_precision_decimals": 2,
}


def _sim_read_body(request):
    data = None
    try:
        data = request.json
    except Exception:
        pass
    if not data and hasattr(request, "body") and request.body:
        try:
            import ujson as _ujson
            data = _ujson.loads(request.body.decode("utf-8"))
        except Exception:
            data = {}
    return data if isinstance(data, dict) else {}


def _sim_session_user(request):
    user = None
    try:
        user = _auth_ext.current_user(request)
    except Exception:
        pass
    if not user:
        try:
            user = request["session"].get("current_user") or request["session"].get("_auth")
        except Exception:
            pass
    return user if isinstance(user, dict) else {}


# Domain synonym canonicalization rules (applied longest-first after lowercasing)
_SYNONYM_PATTERNS = [
    (re.compile(r"\btrí\s+tuệ\s+nhân\s+tạo\s+tại\s+biên\b"), " edge_ai "),
    (re.compile(r"\bedge[\s\-]+ai\b"), " edge_ai "),
    (re.compile(r"\btrí\s+tuệ\s+nhân\s+tạo\b"), " tri_tue_nhan_tao "),
    (re.compile(r"\bai\b"), " tri_tue_nhan_tao "),
    (re.compile(r"\bhọc\s+máy\b"), " hoc_may "),
    (re.compile(r"\bmachine\s+learning\b"), " hoc_may "),
    (re.compile(r"\bhọc\s+sâu\b"), " hoc_sau "),
    (re.compile(r"\bdeep\s+learning\b"), " hoc_sau "),
    (re.compile(r"\bthị\s+giác\s+máy\s+tính\b"), " thi_giac_may_tinh "),
    (re.compile(r"\bcomputer\s+vision\b"), " thi_giac_may_tinh "),
    (re.compile(r"\bxử\s+lý\s+ngôn\s+ngữ\s+tự\s+nhiên\b"), " xu_ly_ngon_ngu "),
    (re.compile(r"\bnlp\b"), " xu_ly_ngon_ngu "),
    (re.compile(r"\binternet\s+vạn\s+vật\b"), " internet_van_vat "),
    (re.compile(r"\biot\b"), " internet_van_vat "),
    (re.compile(r"\bthương\s+mại\s+điện\s+tử\b"), " thuong_mai_dien_tu "),
    (re.compile(r"\be[\s\-]?commerce\b"), " thuong_mai_dien_tu "),
    (re.compile(r"\bchuỗi\s+khối\b"), " blockchain "),
    (re.compile(r"\bblockchain\b"), " blockchain "),
    (re.compile(r"\bcơ\s+sở\s+dữ\s+liệu\b"), " co_so_du_lieu "),
    (re.compile(r"\bcsdl\b"), " co_so_du_lieu "),
    (re.compile(r"\ban\s+toàn\s+thông\s+tin\b"), " an_toan_thong_tin "),
    (re.compile(r"\bbảo\s+mật\s+thông\s+tin\b"), " an_toan_thong_tin "),
    (re.compile(r"\bnhận\s+dạng\b"), " nhan_dien "),
    (re.compile(r"\bnhận\s+diện\b"), " nhan_dien "),
    (re.compile(r"\bđiện\s+toán\s+đám\s+mây\b"), " cloud_computing "),
    (re.compile(r"\bcloud\s+computing\b"), " cloud_computing "),
    (re.compile(r"\b(?:gương\s+mặt|khuôn\s+mặt)\b"), " khuon_mat "),
    (re.compile(r"\b(?:chấm\s+công|điểm\s+danh)\b"), " diem_danh "),
    (re.compile(r"\b(?:nhân\s+viên|nhân\s+sự)\b"), " nhan_su "),
    (re.compile(r"\b(?:trợ\s+lý\s+ảo|chatbot)\b"), " chatbot "),
    (re.compile(r"\b(?:hỏi\s+đáp|giải\s+đáp)\b"), " hoi_dap "),
    (re.compile(r"\b(?:cảm\s+xúc|biểu\s+cảm)\b"), " bieu_cam "),
    (re.compile(r"\b(?:gợi\s+ý|đề\s+xuất|khuyến\s+nghị)\b"), " goi_y "),
    (re.compile(r"\b(?:dự\s+báo|dự\s+đoán)\b"), " du_doan "),
    (re.compile(r"\b(?:hình\s+ảnh|ảnh)\b"), " hinh_anh "),
    (re.compile(r"\b(?:học\s+chuyển\s+giao|transfer\s+learning)\b"), " hoc_chuyen_giao "),
    (re.compile(r"\b(?:giọng\s+nói|tiếng\s+nói)\b"), " giong_noi "),
    (re.compile(r"\bđồ\s+án\s+tốt\s+nghiệp\b"), " "),
    (re.compile(r"\bđatn\b"), " "),
]

_BOILERPLATE_PHRASES = [
    re.compile(r"\bnghiên\s+cứu\s+và\s+(xây\s+dựng|phát\s+triển|ứng\s+dụng)\b"),
    re.compile(r"\bthiết\s+kế\s+và\s+(xây\s+dựng|phát\s+triển|triển\s+khai)\b"),
    re.compile(r"\bxây\s+dựng\s+(hệ\s+thống|ứng\s+dụng|website|phần\s+mềm|nền\s+tảng|công\s+cụ)\b"),
    re.compile(r"\bphát\s+triển\s+(hệ\s+thống|ứng\s+dụng|website|phần\s+mềm|nền\s+tảng)\b"),
    re.compile(r"\bứng\s+dụng\s+(công\s+nghệ|kỹ\s+thuật|mô\s+hình)\b"),
]

_STOPWORDS = {
    "và", "của", "cho", "tại", "trong", "trên", "với", "bằng", "theo", "từ", "đến",
    "các", "những", "một", "hai", "này", "đó", "nhằm", "giúp", "qua", "về", "là",
    "được", "có", "làm", "dựa", "vào", "ra", "sử", "dụng", "hệ", "thống", "ứng",
    "xây", "dựng", "phát", "triển", "nghiên", "cứu", "thiết", "kế", "triển", "khai",
    "website", "web", "app", "phần", "mềm", "công", "cụ", "hỗ", "trợ", "giải", "pháp",
    "mô", "hình", "đề", "tài",
    "cntt", "công", "nghệ", "hiện", "nay", "thực", "tiễn",
}


def preprocess_vi_tokens(text):
    """Return list of normalized domain unigrams + bigrams for Vietnamese text."""
    s = unicodedata.normalize("NFC", str(text or "").lower())
    s = re.sub(r"[^\w\s\-]", " ", s, flags=re.UNICODE)
    for pat, repl in _SYNONYM_PATTERNS:
        s = pat.sub(repl, s)
    for pat in _BOILERPLATE_PHRASES:
        s = pat.sub(" ", s)
    s = s.replace("-", " ")

    raw_words = [w for w in s.split() if len(w) >= 2 and not w.isdigit()]
    words = [w for w in raw_words if w not in _STOPWORDS]
    if not words:
        words = raw_words

    tokens = list(words)
    for i in range(len(words) - 1):
        tokens.append(words[i] + " " + words[i + 1])
    return tokens


def _doc_term_counts(title, description):
    title_toks = preprocess_vi_tokens(title)
    desc_toks = preprocess_vi_tokens(description)
    counts = Counter()
    for t in title_toks:
        counts[t] += 2
    for t in desc_toks:
        counts[t] += 1
    return counts


def _human_term(tok):
    mapping = {
        "edge_ai": "Edge AI",
        "tri_tue_nhan_tao": "Trí tuệ nhân tạo (AI)",
        "hoc_may": "Học máy (ML)",
        "hoc_sau": "Deep Learning",
        "thi_giac_may_tinh": "Thị giác máy tính",
        "xu_ly_ngon_ngu": "Xử lý ngôn ngữ (NLP)",
        "internet_van_vat": "IoT",
        "thuong_mai_dien_tu": "Thương mại điện tử",
        "co_so_du_lieu": "Cơ sở dữ liệu",
        "an_toan_thong_tin": "An toàn thông tin",
        "nhan_dien": "Nhận diện / Nhận dạng",
        "cloud_computing": "Điện toán đám mây",
        "khuon_mat": "Khuôn mặt / gương mặt",
        "diem_danh": "Điểm danh / chấm công",
        "nhan_su": "Nhân sự / nhân viên",
        "chatbot": "Chatbot / trợ lý ảo",
        "hoi_dap": "Hỏi đáp / giải đáp",
        "bieu_cam": "Biểu cảm / cảm xúc",
        "goi_y": "Gợi ý / đề xuất",
        "du_doan": "Dự đoán / dự báo",
        "hinh_anh": "Hình ảnh",
        "hoc_chuyen_giao": "Học chuyển giao",
        "giong_noi": "Giọng nói",
    }
    if tok in mapping:
        return mapping[tok]
    for k, v in mapping.items():
        if k in tok:
            tok = tok.replace(k, v)
    return tok.replace("_", " ")


def _similarity_level(pct):
    if pct >= SIMILARITY_POLICY["red_min_pct"]:
        return "red"
    if pct >= SIMILARITY_POLICY["yellow_min_pct"]:
        return "yellow"
    return "green"


def _build_tfidf_corpus(projects):
    """Precompute per-project token counts and IDF table over active topics."""
    docs = []
    df = Counter()
    for p in projects:
        tc = _doc_term_counts(p.name or "", p.description or "")
        if not tc:
            continue
        docs.append((p, tc))
        for term in tc.keys():
            df[term] += 1

    n_docs = len(docs)
    idf = {}
    for term, freq in df.items():
        idf[term] = math.log((1.0 + n_docs) / (1.0 + freq)) + 1.0

    vectors = []
    for p, tc in docs:
        vec = {}
        sq_sum = 0.0
        for term, tf in tc.items():
            w = (1.0 + math.log(tf)) * idf.get(term, 1.0)
            vec[term] = w
            sq_sum += w * w
        norm = math.sqrt(sq_sum) if sq_sum > 0 else 1.0
        vectors.append((p, vec, norm))
    return n_docs, idf, vectors


def _score_query_against_corpus(title, description, n_docs, idf, vectors, exclude_id="", top_k=5):
    q_tc = _doc_term_counts(title, description)
    if not q_tc or n_docs == 0:
        return 0, "green", []

    q_vec = {}
    q_sq = 0.0
    default_idf = math.log(1.0 + n_docs) + 1.0
    for term, tf in q_tc.items():
        # New word order creates unseen bigrams, not a second set of novel concepts.
        # Keep unseen unigrams to penalize genuinely new subject matter.
        if term not in idf and " " in term:
            continue
        w = (1.0 + math.log(tf)) * idf.get(term, default_idf)
        q_vec[term] = w
        q_sq += w * w
    q_norm = math.sqrt(q_sq) if q_sq > 0 else 1.0

    scored = []
    excl_s = str(exclude_id or "").strip()
    for p, d_vec, d_norm in vectors:
        pid = str(p.id)
        if excl_s and pid == excl_s:
            continue
        dot = 0.0
        common = []
        for term, qw in q_vec.items():
            dw = d_vec.get(term)
            if dw:
                contrib = qw * dw
                dot += contrib
                common.append((contrib, term))
        if dot <= 0.0:
            continue
        cos_sim = min(1.0, max(0.0, dot / (q_norm * d_norm)))
        pct = round(cos_sim * 100, SIMILARITY_POLICY['score_precision_decimals'])
        if pct <= 0:
            continue
        common.sort(key=lambda x: -x[0])
        shared_labels = []
        for _, term in common:
            lbl = _human_term(term)
            if lbl not in shared_labels:
                shared_labels.append(lbl)
            if len(shared_labels) >= 5:
                break

        term_lbl = " • ".join([x for x in [str(p.client_name or "").strip(), str(p.client_no or "").strip()] if x]) or "—"
        scored.append({
            "project_id": pid,
            "code": str(p.code or "ĐATN"),
            "name": str(p.name or ""),
            "term_label": term_lbl,
            "manager": str(p.manager or "Chưa phân công"),
            "status": int(p.status or 0),
            "similarity_pct": pct,
            "level": _similarity_level(pct),
            "shared_terms": shared_labels,
            "_rank_score": cos_sim,
        })

    scored.sort(key=lambda x: (-x["_rank_score"], x["code"], x["project_id"]))
    top_matches = scored[:max(1, min(10, int(top_k or 5)))]
    for match in top_matches:
        match.pop('_rank_score')
    max_pct = top_matches[0]["similarity_pct"] if top_matches else 0
    return max_pct, _similarity_level(max_pct), top_matches


@app.route("/api/v1/datn/projects/check-similarity", methods=["POST"])
async def datn_check_project_similarity(request):
    sess_user = _sim_session_user(request)
    if not sess_user or not sess_user.get("id"):
        return json({"error_code": "UNAUTHORIZED", "error_message": "Vui lòng đăng nhập lại."}, status=401)

    t0 = time.perf_counter()
    body = _sim_read_body(request)
    title = str(body.get("title") or "").strip()
    description = str(body.get("description") or "").strip()
    exclude_id = str(body.get("exclude_project_id") or "").strip()
    try:
        top_k = max(1, min(10, int(body.get("top_k") or 5)))
    except Exception:
        top_k = 5

    if not title and not description:
        return json({
            "error_code": 0,
            "elapsed_ms": 0.0,
            "corpus_size": 0,
            "max_score_pct": 0,
            "level": "green",
            "matches": [],
            "thresholds": dict(SIMILARITY_POLICY),
            "analysis_status": "empty_input",
        })

    all_projs = (
        db.session.query(Project)
        .filter(Project.deleted == False, Project.status != 4)
        .all()
    )
    n_docs, idf, vectors = _build_tfidf_corpus(all_projs)
    max_pct, level, matches = _score_query_against_corpus(
        title, description, n_docs, idf, vectors, exclude_id=exclude_id, top_k=top_k
    )
    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    return json({
        "error_code": 0,
        "elapsed_ms": elapsed_ms,
        "corpus_size": n_docs,
        "max_score_pct": max_pct,
        "level": level,
        "matches": matches,
        "thresholds": dict(SIMILARITY_POLICY),
        "analysis_status": "evaluated",
    })


@app.route("/api/v1/datn/projects/batch-similarity", methods=["POST"])
async def datn_batch_project_similarity(request):
    sess_user = _sim_session_user(request)
    if not sess_user or not sess_user.get("id"):
        return json({"error_code": "UNAUTHORIZED", "error_message": "Vui lòng đăng nhập lại."}, status=401)
    if str(sess_user.get("role") or "").lower() == "student":
        return json({"error_code": "FORBIDDEN", "error_message": "Sinh viên không có quyền quét hàng loạt danh sách phê duyệt đề tài."}, status=403)

    t0 = time.perf_counter()
    body = _sim_read_body(request)
    req_ids = [str(x) for x in (body.get("project_ids") or []) if x]

    all_projs = (
        db.session.query(Project)
        .filter(Project.deleted == False, Project.status != 4)
        .all()
    )
    n_docs, idf, vectors = _build_tfidf_corpus(all_projs)

    proj_map = {str(p.id): p for p in all_projs}
    target_ids = req_ids or [str(p.id) for p in all_projs if p.status == 0]

    results = {}
    for pid in target_ids:
        p = proj_map.get(pid)
        if not p:
            continue
        max_pct, level, matches = _score_query_against_corpus(
            p.name or "", p.description or "", n_docs, idf, vectors, exclude_id=pid, top_k=3
        )
        results[pid] = {
            "max_score_pct": max_pct,
            "level": level,
            "top_match": matches[0] if matches else None,
            "matches": matches,
        }

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    return json({
        "error_code": 0,
        "elapsed_ms": elapsed_ms,
        "corpus_size": n_docs,
        "results": results,
        "thresholds": dict(SIMILARITY_POLICY),
    })
