"""Authored K15 regression cases. Labels require teacher review before acceptance."""
import json
from pathlib import Path
from types import SimpleNamespace
import unicodedata
import unittest

from application.controllers.api_similarity import (
    _build_tfidf_corpus, _score_query_against_corpus, preprocess_vi_tokens, SIMILARITY_POLICY,
)


class TestK15Similarity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        path = Path(__file__).resolve().parents[1] / 'benchmarks/data/k15_similarity_cases.json'
        cls.fixture = json.loads(path.read_text(encoding='utf-8'))
        cls.projects = [SimpleNamespace(id=p['code'], client_name='K15', client_no='đợt 1', manager='', status=1, **p)
                        for p in cls.fixture['corpus']]
        cls.corpus = _build_tfidf_corpus(cls.projects)

    def test_warning_thresholds_are_not_lowered(self):
        self.assertEqual(SIMILARITY_POLICY['yellow_min_pct'], 35)
        self.assertEqual(SIMILARITY_POLICY['red_min_pct'], 60)
        self.assertEqual(SIMILARITY_POLICY['calibration_status'], 'provisional')

    def test_duplicate_family_warning_recall_by_partition(self):
        for split in ('calibration', 'validation', 'challenge'):
            cases = [c for c in self.fixture['cases'] if c['split'] == split and c['label'] == 'duplicate']
            successful = 0
            for case in cases:
                _, _, matches = _score_query_against_corpus(case['query'], '', *self.corpus, top_k=3)
                accepted = self.fixture['families'][case['family']]
                successful += any(m['code'] in accepted and m['similarity_pct'] >= 35 for m in matches)
            self.assertGreaterEqual(successful / len(cases), 0.9, (split, successful, len(cases)))

    def test_same_technology_different_problem_does_not_warn(self):
        cases = [c for c in self.fixture['cases'] if c['label'] == 'different']
        self.assertEqual(len(cases), 26)
        for case in cases:
            with self.subTest(case=case['id']):
                score, level, _ = _score_query_against_corpus(case['query'], '', *self.corpus)
                self.assertLess(score, 35)
                self.assertEqual(level, 'green')

    def test_raw_similarity_orders_display_ties(self):
        low = SimpleNamespace(id='low', code='AAA', name='Low', client_name='K15', client_no='', manager='', status=1)
        high = SimpleNamespace(id='high', code='ZZZ', name='High', client_name='K15', client_no='', manager='', status=1)
        _, _, matches = _score_query_against_corpus(
            'alpha', '', 2, {'alpha': 1}, [(low, {'alpha': 0.50001}, 1), (high, {'alpha': 0.50002}, 1)],
        )
        self.assertEqual(matches[0]['code'], 'ZZZ')
        self.assertEqual(matches[0]['similarity_pct'], matches[1]['similarity_pct'])
        self.assertNotIn('_rank_score', matches[0])

    def test_unseen_subject_words_still_reduce_similarity(self):
        base, _, _ = _score_query_against_corpus('Chấm công khuôn mặt Edge AI', '', *self.corpus)
        novel, _, _ = _score_query_against_corpus('Chấm công khuôn mặt Edge AI astronomy geology holography', '', *self.corpus)
        self.assertLess(novel, base)

    def test_unicode_and_meaningful_subject_words(self):
        text = 'Trợ lý ảo hỏi đáp học vụ sinh viên'
        self.assertEqual(preprocess_vi_tokens(text), preprocess_vi_tokens(unicodedata.normalize('NFD', text)))
        self.assertIn('tin', preprocess_vi_tokens('phát hiện tin giả'))
        self.assertIn('sinh', preprocess_vi_tokens('quản lý sinh viên'))

    def test_exclude_self_and_keep_other_relevant_topics(self):
        project = self.projects[0]
        _, _, matches = _score_query_against_corpus(project.name, project.description, *self.corpus, exclude_id=project.id)
        self.assertNotIn(project.id, [m['project_id'] for m in matches])
        self.assertTrue(matches)


if __name__ == '__main__':
    unittest.main()
