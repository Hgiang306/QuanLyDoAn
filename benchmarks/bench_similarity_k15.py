"""Reproducible, authored K15 scenarios; no DB writes and no provider calls."""
import argparse
import csv
import hashlib
import json
import sys
from datetime import datetime, timezone, timedelta
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from application.controllers.api_similarity import _build_tfidf_corpus, _score_query_against_corpus, SIMILARITY_POLICY

DATA_PATH = ROOT / 'benchmarks/data/k15_similarity_cases.json'


def load_fixture():
    return json.loads(DATA_PATH.read_text(encoding='utf-8'))


def make_corpus(fixture):
    return [SimpleNamespace(id=p['code'], client_name='K15', client_no='đợt 1', manager='', status=1, **p)
            for p in fixture['corpus']]


def evaluate(fixture, split='all', build=_build_tfidf_corpus, score=_score_query_against_corpus):
    corpus = make_corpus(fixture)
    n_docs, idf, vectors = build(corpus)
    rows = []
    review_rows = []
    for case in fixture['cases']:
        if split != 'all' and case['split'] != split:
            continue
        maximum, _, matches = score(case['query'], '', n_docs, idf, vectors, top_k=10)
        accepted = fixture['families'].get(case.get('family'), [])
        relevant = [(i, item) for i, item in enumerate(matches, 1) if item['code'] in accepted]
        hit = any(i <= 3 for i, _ in relevant)
        hit_warning = any(i <= 3 and item['similarity_pct'] >= SIMILARITY_POLICY['yellow_min_pct'] for i, item in relevant)
        rows.append({
            'case_id': case['id'], 'split': case['split'], 'proposed_label': case['label'],
            'label_status': fixture['label_status'], 'query': case['query'],
            'accepted_codes': '|'.join(accepted), 'retrieved_at_3': hit, 'target_warning_at_3': hit_warning,
            'any_warning': maximum >= SIMILARITY_POLICY['yellow_min_pct'],
            'top1_code': matches[0]['code'] if matches else '', 'top1_score_pct': maximum,
            'top3_codes': '|'.join(m['code'] for m in matches[:3]),
            'best_target_rank': min((i for i, _ in relevant), default=None),
            'best_target_score_pct': max((item['similarity_pct'] for _, item in relevant), default=None),
        })
        candidates = [m for i, m in enumerate(matches, 1) if i <= 3 or m['code'] in accepted]
        for candidate in candidates:
            review_rows.append({
                'case_id': case['id'], 'split': case['split'], 'query': case['query'],
                'proposed_query_label': case['label'], 'candidate_code': candidate['code'],
                'candidate_title': candidate['name'], 'score_pct': candidate['similarity_pct'],
                'in_proposed_relevant_family': candidate['code'] in accepted,
                'teacher_label_duplicate_overlap_different': '', 'reviewer': '', 'review_note': '',
            })
    summaries = {}
    for subset in ('calibration', 'validation', 'challenge'):
        selected = [r for r in rows if r['split'] == subset]
        if not selected:
            continue
        positives = [r for r in selected if r['proposed_label'] == 'duplicate']
        negatives = [r for r in selected if r['proposed_label'] == 'different']
        overlaps = [r for r in selected if r['proposed_label'] == 'overlap']
        tp = sum(r['target_warning_at_3'] for r in positives)
        fp = sum(r['any_warning'] for r in negatives)
        percent = lambda numerator, denominator: round(100 * numerator / denominator, 2) if denominator else None
        summaries[subset] = {
            'cases': len(selected), 'duplicate_cases': len(positives), 'different_cases': len(negatives),
            'overlap_cases': len(overlaps), 'retrieval_at_3_pct': percent(sum(r['retrieved_at_3'] for r in positives), len(positives)),
            'target_warning_at_3_count': tp, 'target_warning_at_3_pct': percent(tp, len(positives)),
            'false_warnings_count': fp, 'false_warning_rate_pct': percent(fp, len(negatives)),
            'precision_strict_synthetic_pct': percent(tp, tp + fp),
            'overlap_target_reviewed_at_3_count': sum(r['target_warning_at_3'] for r in overlaps),
        }
    summary = {
        'measured_at': datetime.now(timezone(timedelta(hours=7))).isoformat(timespec='seconds'),
        'fixture_version': fixture['version'], 'label_status': fixture['label_status'],
        'policy': dict(SIMILARITY_POLICY), 'corpus_size': n_docs, 'business_families': len(fixture['families']),
        'scope': fixture['scope'], 'adjudicated_acceptance': False,
        'partition_note': fixture['challenge_note'],
        'fingerprint': hashlib.sha256(json.dumps(fixture, sort_keys=True, ensure_ascii=False).encode()).hexdigest(),
        'results': summaries,
    }
    return summary, rows, review_rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--split', choices=('all', 'calibration', 'validation', 'challenge'), default='all')
    parser.add_argument('--out-dir', type=Path, default=ROOT / 'benchmarks/results/k15_v2')
    args = parser.parse_args()
    existing_review = args.out_dir / 'teacher_review.csv'
    if existing_review.exists():
        with existing_review.open(encoding='utf-8-sig', newline='') as source:
            if any(row.get('teacher_label_duplicate_overlap_different') or row.get('reviewer')
                   for row in csv.DictReader(source)):
                parser.error('Phiếu đã có nhãn/người duyệt; dùng --out-dir mới để không ghi đè thẩm định.')
    summary, rows, reviews = evaluate(load_fixture(), args.split)
    args.out_dir.mkdir(parents=True, exist_ok=True)
    (args.out_dir / 'summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    for name, data in [('cases.csv', rows), ('teacher_review.csv', reviews)]:
        with (args.out_dir / name).open('w', encoding='utf-8-sig', newline='') as out:
            writer = csv.DictWriter(out, fieldnames=list(data[0]))
            writer.writeheader()
            writer.writerows(data)
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
