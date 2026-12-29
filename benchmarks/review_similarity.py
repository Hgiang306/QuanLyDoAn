"""Freeze a blind teacher review packet and evaluate completed independent labels.

No database writes, provider calls, threshold tuning or automatic faculty approval.
"""
import argparse
import ast
import csv
import hashlib
import json
import math
import re
import shutil
import sys
import unicodedata
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from application.controllers.api_similarity import (
    SIMILARITY_POLICY, _build_tfidf_corpus, _score_query_against_corpus,
)

ALGORITHM = ROOT / 'application/controllers/api_similarity.py'
LOCAL_TZ = timezone(timedelta(hours=7))
FIELDS = ['case_id', 'title', 'description', 'business_family', 'duplicate_refs',
          'overlap_refs', 'reviewer', 'reviewed_at', 'independent_of_development',
          'review_complete', 'review_note']


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def file_digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def text_key(value):
    value = unicodedata.normalize('NFKC', value).casefold()
    return re.sub(r'[^\w]+', ' ', value).strip()


def development_titles():
    fixture = json.loads((ROOT / 'benchmarks/data/k15_similarity_cases.json').read_text())
    titles = [row['query'] for row in fixture['cases']]
    tree = ast.parse((ROOT / 'benchmarks/bench_similarity.py').read_text(encoding='utf-8-sig'))
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id in (
                'POSITIVE_CASES', 'NEGATIVE_CASES', 'SYNTHETIC_ANCHOR_TOPICS') for t in node.targets):
            for row in ast.literal_eval(node.value):
                titles.append(row['query'] if isinstance(row, dict) else row[1] if node.targets[0].id == 'POSITIVE_CASES' else row[0])
    return sorted({text_key(title) for title in titles})


def write_csv(path, fields, rows):
    with Path(path).open('w', encoding='utf-8-sig', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def prepare_packet(projects, out_dir):
    import xlsxwriter

    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=False)
    corpus = [dict(topic_ref='T%04d' % (i + 1), id=str(p.id), code=p.code or '',
                   name=p.name or '', description=p.description or '',
                   client_name=p.client_name or '', client_no=p.client_no or '', status=int(p.status or 0))
              for i, p in enumerate(projects)]
    if not corpus:
        raise ValueError('Kho đề tài trống.')
    packet_id = uuid.uuid4().hex
    protocol = {
        'version': 'independent-teacher-review-v1',
        'packet_id': packet_id,
        'created_at': datetime.now(LOCAL_TZ).isoformat(),
        'policy': dict(SIMILARITY_POLICY), 'algorithm_sha256': file_digest(ALGORITHM),
        'evaluator_sha256': file_digest(__file__),
        'corpus_sha256': digest(corpus), 'corpus_size': len(corpus),
        'development_titles': development_titles(),
        'case_ids': ['Q-' + packet_id[:8] + '-%03d' % (i + 1) for i in range(70)],
        'minimum_positive_queries': 30, 'minimum_negative_queries': 30,
        'minimum_business_families': 5, 'target_pct': 90,
        'scope': 'All non-deleted, non-rejected projects; teacher authors new queries and complete relevance sets.',
    }
    (out_dir / 'corpus.json').write_text(json.dumps(corpus, ensure_ascii=False, indent=2), encoding='utf-8')
    (out_dir / 'protocol.json').write_text(json.dumps(protocol, ensure_ascii=False, indent=2), encoding='utf-8')
    rows = [dict.fromkeys(FIELDS, '') for _ in protocol['case_ids']]
    for row, case_id in zip(rows, protocol['case_ids']):
        row['case_id'] = case_id
    write_csv(out_dir / 'answers.csv', FIELDS, rows)
    workbook = xlsxwriter.Workbook(str(out_dir / 'PHIEU_GVHD.xlsx'),
                                  {'strings_to_formulas': False, 'strings_to_urls': False})
    header = workbook.add_format({'bold': True, 'bg_color': '#DBEAFE', 'text_wrap': True})
    text_format = workbook.add_format({'num_format': '@'})
    instructions = workbook.add_worksheet('Huong_dan')
    notes = [
        'PHIẾU KIỂM CHỨNG ĐỘC LẬP — chưa có xác nhận GVHD',
        'Thuật toán và kho đề tài đã chốt: ' + protocol['algorithm_sha256'],
        'GVHD tự viết đủ 70 câu hỏi mới ở Cau_hoi; không dùng câu cũ đã hiệu chỉnh hoặc sao chép tên đề tài.',
        'Tra kho Kho_de_tai; điền mọi Txxxx trùng nghiệp vụ vào duplicate_refs, mọi Txxxx giao thoa vào overlap_refs.',
        'Trùng: cùng bài toán/nghiệp vụ và đầu vào/đầu ra tương đương dù đổi tên hoặc công nghệ.',
        'Giao thoa: chỉ chung một phần nghiệp vụ/phạm vi, chưa đủ kết luận trùng toàn bộ.',
        'Khác: khác bài toán; chỉ cùng AI, IoT, Blockchain hoặc ngôn ngữ lập trình không đủ coi là trùng.',
        'Nhiều mã cách nhau bằng dấu ;. Nếu không có điền NONE; không để trống hai cột nhãn.',
        'Đánh giá toàn kho, không chỉ các ứng viên do thuật toán gợi ý. Phiếu không hiện điểm, thứ hạng hoặc nhãn đề xuất.',
        'Sau khi duyệt toàn kho, mọi Txxxx không ghi ở duplicate_refs/overlap_refs được hiểu là khác bài toán.',
        'Điền business_family, reviewer (tên GVHD), reviewed_at (YYYY-MM-DD). Hai cột xác nhận chọn yes sau khi hoàn tất.',
        'business_family là nhóm bài toán (ví dụ điểm danh nhân sự), không phải chỉ tên công nghệ AI/Blockchain.',
        'Cần ít nhất 30 câu có trùng thuộc 5 nhóm nghiệp vụ, 30 câu khác hoàn toàn. Các câu giao thoa báo riêng.',
        'Đây là quy tắc chất lượng bộ thử bổ sung; không thay tiêu chí hoặc chữ ký nghiệm thu của Khoa.',
        'Chỉ chỉnh sheet Cau_hoi. Khi xong chọn Save As → CSV UTF-8 cho sheet này; giữ nguyên bộ packet.',
        'Gửi kèm biên bản GVHD đã duyệt (PDF/Word). Công cụ chỉ ghi nhận tệp minh chứng, không tự xác minh người ký.',
        'Sau lần chấm đầy đủ đầu tiên, bộ nhãn bị chốt; thay nhãn cần bộ kiểm chứng mới và công khai việc đã xem kết quả.',
    ]
    instructions.set_column(0, 0, 125)
    for i, note in enumerate(notes):
        instructions.write_string(i, 0, note)
    sheet = workbook.add_worksheet('Cau_hoi')
    sheet.write_row(0, 0, FIELDS, header)
    for i, row in enumerate(rows, 1):
        sheet.write_string(i, 0, row['case_id'])
    sheet.set_column(0, 0, 20)
    sheet.set_column(1, 2, 55, text_format)
    sheet.set_column(3, 10, 24, text_format)
    sheet.freeze_panes(1, 1)
    sheet.autofilter(0, 0, len(rows), len(FIELDS) - 1)
    sheet.data_validation(1, 8, len(rows), 9, {'validate': 'list', 'source': ['yes', 'no']})
    catalog = workbook.add_worksheet('Kho_de_tai')
    columns = ['topic_ref', 'code', 'name', 'description', 'client_name', 'client_no']
    catalog.write_row(0, 0, columns, header)
    for i, topic in enumerate(corpus, 1):
        for col, field in enumerate(columns):
            catalog.write_string(i, col, str(topic[field]))
    catalog.set_column(0, 1, 16)
    catalog.set_column(2, 3, 85)
    catalog.set_column(4, 5, 18)
    catalog.freeze_panes(1, 2)
    catalog.autofilter(0, 0, len(corpus), len(columns) - 1)
    workbook.close()
    return protocol


def read_labels(path, protocol, corpus):
    with Path(path).open(encoding='utf-8-sig', newline='') as stream:
        reader = csv.DictReader(stream)
        if reader.fieldnames != FIELDS:
            raise ValueError('Cột CSV không đúng mẫu; xuất riêng sheet Cau_hoi thành CSV UTF-8.')
        rows = list(reader)
    expected = set(protocol['case_ids'])
    if len(rows) != len(expected) or {r['case_id'] for r in rows} != expected:
        raise ValueError('Thiếu/lặp/thừa case_id; không được bỏ ca sau khi xem kết quả.')
    refs = {p['topic_ref'] for p in corpus}
    old_titles = set(protocol['development_titles']) | {text_key(p['name']) for p in corpus}
    annotations, pending, issues, seen = [], [], [], set()
    for row in rows:
        if None in row or any(value is None for value in row.values()):
            raise ValueError('CSV thiếu/thừa ô dữ liệu.')
        row = {k: unicodedata.normalize('NFKC', v).strip() for k, v in row.items()}
        case_id = row['case_id']
        if any(not row[field] for field in FIELDS if field not in ('description', 'review_note')):
            pending.append(case_id)
            continue
        if row['review_complete'].lower() != 'yes' or row['independent_of_development'].lower() != 'yes':
            pending.append(case_id)
            continue
        query_key = text_key(row['title'])
        if not query_key or query_key in old_titles or query_key in seen:
            issues.append(case_id + ': câu hỏi rỗng, lặp hoặc đã dùng trong phát triển/sao chép tên kho.')
        seen.add(query_key)
        try:
            reviewed = datetime.fromisoformat(row['reviewed_at']).date()
            if reviewed < datetime.fromisoformat(protocol['created_at']).date() or reviewed > datetime.now(LOCAL_TZ).date():
                raise ValueError()
        except ValueError:
            issues.append(case_id + ': ngày duyệt phải từ ngày chốt packet đến hiện tại, định dạng ISO.')
        sets = []
        for field in ('duplicate_refs', 'overlap_refs'):
            values = set() if row[field].upper() == 'NONE' else {v.strip().upper() for v in re.split('[;,|]', row[field])}
            if not values <= refs:
                issues.append(case_id + ': mã nhãn không thuộc kho đã chốt.')
            sets.append(values)
        if sets[0] & sets[1]:
            issues.append(case_id + ': một đề tài không thể vừa trùng vừa giao thoa.')
        annotations.append(dict(row, duplicate_refs=sorted(sets[0]), overlap_refs=sorted(sets[1])))
    return sorted(annotations, key=lambda r: r['case_id']), pending, issues


def metrics(rows):
    positive = [r for r in rows if r['duplicate_refs']]
    negative = [r for r in rows if not r['duplicate_refs'] and not r['overlap_refs']]
    correct = sum(bool(set(r['duplicate_refs']) & set(r['warned_refs'])) for r in positive)
    tp = fp = fn = overlap_warnings = 0
    for row in rows:
        gold, overlap, warned = map(set, (row['duplicate_refs'], row['overlap_refs'], row['warned_refs']))
        tp += len(gold & warned)
        fp += len(warned - gold - overlap)
        fn += len(gold - warned)
        overlap_warnings += len(overlap & warned)
    percent = lambda a, b: round(100 * a / b, 2) if b else None
    interval = None
    if positive:
        n, p, z = len(positive), correct / len(positive), 1.959963984540054
        center = (p + z*z/(2*n)) / (1 + z*z/n)
        half = z * math.sqrt(p*(1-p)/n + z*z/(4*n*n)) / (1 + z*z/n)
        interval = [round(100*(center-half), 2), round(100*(center+half), 2)]
    return {
        'positive_queries': len(positive), 'negative_queries': len(negative),
        'overlap_only_queries': sum(not r['duplicate_refs'] and bool(r['overlap_refs']) for r in rows),
        'correct_warning_at_3_count': correct,
        'correct_warning_at_3_pct': percent(correct, len(positive)),
        'retrieval_at_3_pct': percent(sum(bool(set(r['duplicate_refs']) & set(r['top3_refs'])) for r in positive), len(positive)),
        'false_warning_rate_on_negative_queries_pct': percent(sum(bool(r['warned_refs']) for r in negative), len(negative)),
        'pair_tp': tp, 'pair_fp': fp, 'pair_fn': fn,
        'pair_precision_pct': percent(tp, tp+fp), 'pair_recall_pct': percent(tp, tp+fn),
        'overlap_pair_warnings_excluded_from_binary_metrics': overlap_warnings,
        'wilson_95_interval_pct_for_query_hit': interval,
    }


def evaluate_packet(packet, labels, out_dir, evidence=None):
    packet, out_dir = Path(packet), Path(out_dir)
    protocol = json.loads((packet / 'protocol.json').read_text(encoding='utf-8'))
    corpus = json.loads((packet / 'corpus.json').read_text(encoding='utf-8'))
    out_dir.mkdir(parents=True, exist_ok=False)
    result = {'status': 'pending_review', 'faculty_acceptance_verified': False,
              'numeric_target_met': None, 'metrics': None, 'human_identity_verified': False,
              'scope': protocol['scope'], 'corpus_size': len(corpus)}
    if file_digest(ALGORITHM) != protocol['algorithm_sha256'] or dict(SIMILARITY_POLICY) != protocol['policy']:
        raise ValueError('Thuật toán/ngưỡng đã đổi sau khi chốt; cần packet kiểm chứng mới.')
    if file_digest(__file__) != protocol['evaluator_sha256']:
        raise ValueError('Công cụ đánh giá đã đổi sau khi chốt; cần packet mới trước khi duyệt.')
    if digest(corpus) != protocol['corpus_sha256']:
        raise ValueError('Kho đề tài đã thay đổi sau khi chốt.')
    annotations, pending, issues = read_labels(labels, protocol, corpus)
    result.update(completed_cases=len(annotations), pending_cases=pending, issues=issues)
    if issues:
        result['status'] = 'invalid_review'
    elif not pending:
        # Seal the complete labels before exposing any prediction; never select only reviewed hits.
        label_hash = digest([{k: v for k, v in row.items() if k != 'review_note'} for row in annotations])
        seal_path = packet / 'evaluation_lock.json'
        seal = {'labels_sha256': label_hash, 'protocol_sha256': file_digest(packet / 'protocol.json'),
                'first_scored_at': datetime.now(timezone.utc).isoformat()}
        if seal_path.exists():
            previous = json.loads(seal_path.read_text())
            if any(previous.get(k) != seal[k] for k in ('labels_sha256', 'protocol_sha256')):
                raise ValueError('Bộ nhãn/protocol đã đổi sau khi xem điểm; không còn là lượt kiểm chứng độc lập.')
        else:
            with seal_path.open('x', encoding='utf-8') as stream:
                json.dump(seal, stream, indent=2)
        ref_by_id = {p['id']: p['topic_ref'] for p in corpus}
        projects = [SimpleNamespace(manager='', **{k: v for k, v in p.items() if k != 'topic_ref'}) for p in corpus]
        built = _build_tfidf_corpus(projects)
        scored = []
        for row in annotations:
            _, _, matches = _score_query_against_corpus(row['title'], row['description'], *built, top_k=3)
            scored.append(dict(row, top3_refs=[ref_by_id[m['project_id']] for m in matches],
                               warned_refs=[ref_by_id[m['project_id']] for m in matches
                                            if m['similarity_pct'] >= protocol['policy']['yellow_min_pct']],
                               top3_scores_pct=[m['similarity_pct'] for m in matches]))
        measured = metrics(scored)
        sample_ready = (measured['positive_queries'] >= protocol['minimum_positive_queries']
                        and measured['negative_queries'] >= protocol['minimum_negative_queries']
                        and len({r['business_family'].casefold() for r in annotations if r['duplicate_refs']}) >= protocol['minimum_business_families'])
        target = (measured['correct_warning_at_3_count'] * 100 >= protocol['target_pct'] * measured['positive_queries']
                  if measured['positive_queries'] else False)
        result.update(metrics=measured, numeric_target_met=target, sample_requirements_met=sample_ready,
                      labels_sha256=label_hash, reviewers=sorted({r['reviewer'] for r in annotations}),
                      evidence_supplied=False)
        if evidence:
            evidence = Path(evidence)
            if not evidence.is_file() or not evidence.stat().st_size or evidence.suffix.lower() not in ('.pdf', '.docx'):
                raise ValueError('Cần biên bản GVHD dạng PDF/Word không trống.')
            result.update(evidence_supplied=True, evidence_sha256=file_digest(evidence), evidence_name=evidence.name)
            shutil.copyfile(evidence, out_dir / ('evidence' + evidence.suffix))
        result['status'] = ('insufficient_sample' if not sample_ready else 'below_target' if not target else
                            'ready_for_supervisor_signoff' if result['evidence_supplied'] else 'awaiting_signed_evidence')
        (out_dir / 'scored-cases.json').write_text(json.dumps(scored, ensure_ascii=False, indent=2), encoding='utf-8')
        shutil.copyfile(labels, out_dir / 'reviewed-labels.csv')
    (out_dir / 'summary.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='action', required=True)
    prepare = sub.add_parser('prepare')
    prepare.add_argument('--out-dir', type=Path, required=True)
    evaluate = sub.add_parser('evaluate')
    evaluate.add_argument('--packet', type=Path, required=True)
    evaluate.add_argument('--labels', type=Path, required=True)
    evaluate.add_argument('--out-dir', type=Path, required=True)
    evaluate.add_argument('--evidence', type=Path)
    args = parser.parse_args()
    try:
        if args.action == 'prepare':
            from application.database import db
            from application.models import Project
            try:
                projects = db.session.query(Project).filter(Project.deleted == False, Project.status != 4).order_by(Project.code, Project.id).all()
                result = prepare_packet(projects, args.out_dir)
            finally:
                db.session.rollback()
            print(json.dumps({'corpus_size': result['corpus_size'], 'new_queries_required': len(result['case_ids']), 'status': 'pending_teacher_review'}))
        else:
            result = evaluate_packet(args.packet, args.labels, args.out_dir, args.evidence)
            print(json.dumps(result, ensure_ascii=False, indent=2))
            if result['status'] != 'ready_for_supervisor_signoff':
                return 1
    except (ValueError, OSError, KeyError, csv.Error) as exc:
        parser.exit(2, str(exc) + '\n')
    return 0


if __name__ == '__main__':
    sys.exit(main())
