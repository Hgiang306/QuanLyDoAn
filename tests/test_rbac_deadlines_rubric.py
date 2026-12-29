# -*- coding: utf-8 -*-
"""Automated End-to-End & Unit Tests for RBAC (4 roles), Week Portal Locks,
Blind Grading, Reviewer Conflict Prevention, and Rubric OBE Formula Integrity.

Runs against the live server (default http://127.0.0.1:9035) using temporary
isolated records that are completely cleaned up in tearDownClass.
"""

import math
import io
import copy
import os
import sys
import time
import unittest
import uuid
import zipfile
from datetime import datetime, timedelta, timezone
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal, ROUND_HALF_UP
from xml.etree import ElementTree as ET

import requests
from sqlalchemy.orm.attributes import flag_modified

REPO_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if REPO_DIR not in sys.path:
    sys.path.insert(0, REPO_DIR)

from application.database import db
from application.models import Employee, Post, Project, ProjectEmployee
from application.models.model_category import ActivityLog
from application.controllers.mail_helper import generate_salt, hash_password
from application.controllers.api_auth import compute_term_weeks, ensure_terms_seeded, load_system_settings
from application.controllers.api_defense import (
    _calc_rank, _normalize_defense_config, _recompute_defense_scores,
    _find_defense_post, _council_grade_posts,
)

BASE_URL = os.environ.get("DATN_BASE_URL", "http://127.0.0.1:9035").rstrip("/")
TEST_PW = "DatnTest@2026"


class TestRbacDeadlinesRubric(unittest.TestCase):
    created_emp_ids = []
    created_proj_ids = []
    created_post_ids = []
    sessions = {}

    @classmethod
    def setUpClass(cls):
        if not os.environ.get('DATN_TEST_SETTINGS'):
            raise RuntimeError('Run tests/run_business_checks.py to use copied settings and an isolated term.')
        cls.created_emp_ids = []
        cls.created_proj_ids = []
        cls.created_post_ids = []
        cls.sessions = {}
        cls.addClassCleanup(cls._cleanup)
        cls.run_tag = uuid.uuid4().hex[:8]
        cls.now_ts = int(time.time())

        sett = ensure_terms_seeded(load_system_settings())
        terms = sett.get("terms") or []
        # Strictly avoid K17 • Đợt 1 (term_892c59d2a7); prefer K16 demo term (which has past/open/future weeks)
        term = next((t for t in terms if t.get("cohort") == "K16"), None) or next((t for t in terms if t.get("id") != "term_892c59d2a7"), {})
        cls.term_id = str(term.get("id") or "")
        cls.cohort = str(term.get("cohort") or "K17")
        cls.batch = str(term.get("batch") or "Đợt 1")
        cls.academic_year = str(term.get("academic_year") or "2026-2027")
        weeks = compute_term_weeks(term.get("start_date") or "", term.get("end_date") or "")

        from datetime import datetime, timedelta, timezone
        vn_tz = timezone(timedelta(hours=7))
        cls.past_week = None
        cls.open_week = None
        cls.future_week = None
        for w in weeks:
            sd = datetime.strptime(w["start_date"], "%Y-%m-%d").date()
            ed = datetime.strptime(w["end_date"], "%Y-%m-%d").date()
            st_ts = int(datetime(sd.year, sd.month, sd.day, 0, 0, 0, tzinfo=vn_tz).timestamp())
            dl_ts = int(datetime(ed.year, ed.month, ed.day, 23, 59, 59, tzinfo=vn_tz).timestamp())
            if cls.now_ts > dl_ts and cls.past_week is None:
                cls.past_week = int(w["week"])
            elif st_ts <= cls.now_ts <= dl_ts and cls.open_week is None:
                cls.open_week = int(w["week"])
            elif cls.now_ts < st_ts and cls.future_week is None:
                cls.future_week = int(w["week"])

        def _make_emp(name, role_nick, emp_no_prefix, extra_tags=None):
            eid = str(uuid.uuid4())
            salt = generate_salt()
            tags = {
                "auth": {
                    "password_hash": hash_password(TEST_PW, salt),
                    "salt": salt,
                    "must_change_password": False,
                    "passwd_expired_date": cls.now_ts + 86400 * 30,
                },
                "datn_term_id": cls.term_id,
            }
            if extra_tags:
                tags.update(extra_tags)
            emp = Employee(
                id=eid,
                name=f"[TEST-{cls.run_tag}] {name}",
                employee_no=f"TST{cls.run_tag}{emp_no_prefix}",
                email=f"test_{cls.run_tag}_{emp_no_prefix.lower()}@datn.local",
                nick_name=role_nick,
                work_location=cls.cohort,
                tags=tags,
                tenant_id="default",
            )
            db.session.add(emp)
            cls.created_emp_ids.append(eid)
            return emp

        cls.adm_emp = _make_emp("Admin Test", "admin", "ADM")
        cls.gvhd_emp = _make_emp("GVHD Test", "lecturer", "GV1", {"employment_status": "ACTIVE"})
        cls.pb_emp = _make_emp("GVPB Test", "lecturer", "GV2", {"employment_status": "ACTIVE"})
        cls.hd_emp = _make_emp("HD Test", "lecturer", "GV3", {"employment_status": "ACTIVE"})
        cls.secretary_emp = _make_emp("Thu Ky Test", "lecturer", "GV4", {"employment_status": "ACTIVE"})
        cls.member_emp = _make_emp("Uy Vien Test", "lecturer", "GV5", {"employment_status": "ACTIVE"})
        cls.stu_emp = _make_emp("Sinh Vien Test", "student", "SV1")
        cls.stu_other_emp = _make_emp("Sinh Vien Khac", "student", "SV2")
        db.session.flush()

        cls.proj_id = str(uuid.uuid4())
        cls.proj = Project(
            id=cls.proj_id,
            code=f"TST-{cls.run_tag.upper()}",
            name=f"[TEST] Hệ thống kiểm thử phân quyền & tiến độ {cls.run_tag}",
            description="Đề tài phục vụ kiểm thử tự động RBAC và Rubric OBE.",
            author_id=cls.gvhd_emp.id,
            manager=cls.gvhd_emp.name,
            client_name=cls.cohort,
            client_no=cls.batch,
            status=1,
            tenant_id="default",
        )
        db.session.add(cls.proj)
        cls.created_proj_ids.append(cls.proj_id)
        db.session.flush()

        db.session.add(ProjectEmployee(
            project_id=cls.proj.id,
            employee_id=cls.gvhd_emp.id,
            role_code="lecturer",
            role_name="Giảng viên hướng dẫn",
        ))
        db.session.add(ProjectEmployee(
            project_id=cls.proj.id,
            employee_id=cls.stu_emp.id,
            role_code="student",
            role_name="Sinh viên thực hiện",
        ))

        stu_tags = dict(cls.stu_emp.tags or {})
        stu_tags["registration"] = {
            "status": "approved",
            "project_id": cls.proj_id,
            "project_code": cls.proj.code,
            "project_name": cls.proj.name,
            "lecturer_id": str(cls.gvhd_emp.id),
            "lecturer_name": cls.gvhd_emp.name,
        }
        cls.stu_emp.tags = stu_tags
        flag_modified(cls.stu_emp, "tags")
        db.session.commit()

        for key, emp in [
            ("admin", cls.adm_emp),
            ("gvhd", cls.gvhd_emp),
            ("pb", cls.pb_emp),
            ("hd", cls.hd_emp),
            ("secretary", cls.secretary_emp),
            ("member", cls.member_emp),
            ("student", cls.stu_emp),
            ("other_student", cls.stu_other_emp),
        ]:
            s = requests.Session()
            r = s.post(f"{BASE_URL}/api/v1/auth/login", json={"email": emp.email, "password": TEST_PW}, timeout=10)
            if r.status_code != 200 or r.json().get("error_code") != 0:
                raise RuntimeError(f"Login failed for {key}: {r.status_code} {r.text}")
            cls.sessions[key] = s

    @classmethod
    def _cleanup(cls):
        for session in cls.sessions.values():
            try:
                session.post(f"{BASE_URL}/api/v1/auth/logout", timeout=5)
            except requests.RequestException:
                pass
            finally:
                session.close()
        try:
            db.session.rollback()
            for pid in cls.created_proj_ids:
                db.session.query(Post).filter(Post.tags["project_id"].astext == pid).delete(synchronize_session=False)
                db.session.query(ActivityLog).filter(ActivityLog.project_id == pid).delete(synchronize_session=False)
                db.session.query(ProjectEmployee).filter(ProjectEmployee.project_id == pid).delete(synchronize_session=False)
            for poid in cls.created_post_ids:
                db.session.query(Post).filter(Post.id == poid).delete(synchronize_session=False)
            for eid in cls.created_emp_ids:
                db.session.query(ActivityLog).filter(ActivityLog.user_id == eid).delete(synchronize_session=False)
                db.session.query(ProjectEmployee).filter(ProjectEmployee.employee_id == eid).delete(synchronize_session=False)
            for pid in cls.created_proj_ids:
                db.session.query(Project).filter(Project.id == pid).delete(synchronize_session=False)
            for eid in cls.created_emp_ids:
                db.session.query(Employee).filter(Employee.id == eid).delete(synchronize_session=False)
            db.session.commit()
        except Exception:
            db.session.rollback()
            raise

    def test_01_unauthenticated_blocked(self):
        anon = requests.Session()
        for method, path in [
            ("GET", "/api/v1/datn/weekly-reports"),
            ("POST", "/api/v1/datn/projects/check-similarity"),
            ("GET", "/api/v1/datn/defense/records"),
            ("GET", "/api/v1/datn/activity-logs"),
        ]:
            res = anon.request(method, f"{BASE_URL}{path}", json={}, timeout=10)
            self.assertEqual(res.status_code, 401, f"Expected 401 on {method} {path}, got {res.status_code}")

    def test_02_rbac_privilege_isolation(self):
        stu = self.sessions["student"]
        gvhd = self.sessions["gvhd"]
        other_stu = self.sessions["other_student"]

        stu_forbidden = [
            ("POST", "/api/v1/datn/projects/batch-similarity", {"project_ids": [self.proj_id]}),
            ("POST", "/api/v1/datn/weekly-reports/evaluate", {"project_id": self.proj_id, "week": 1, "evalStatus": "passed"}),
            ("POST", "/api/v1/datn/weekly-reports/extend", {"project_id": self.proj_id, "week": 1, "reason": "hack", "extended_until": "2027-01-01"}),
            ("POST", "/api/v1/datn/defense/assign-reviewer", {"project_id": self.proj_id, "reviewer_id": str(self.pb_emp.id)}),
            ("POST", "/api/v1/datn/councils", {"name": "Fake"}),
            ("POST", "/api/v1/datn/defense/publish", {"project_id": self.proj_id}),
            ("GET", "/api/v1/datn/activity-logs", None),
            ("POST", "/api/v1/employee", {"name": "Unauthorized"}),
        ]
        for method, path, payload in stu_forbidden:
            res = stu.request(method, f"{BASE_URL}{path}", json=payload, timeout=10)
            self.assertEqual(res.status_code, 403, f"Student should get 403 on {method} {path}, got {res.status_code}: {res.text}")

        lec_forbidden = [
            ("POST", "/api/v1/datn/defense/assign-reviewer", {"project_id": self.proj_id, "reviewer_id": str(self.pb_emp.id)}),
            ("POST", "/api/v1/datn/councils", {"name": "Fake Council"}),
            ("POST", "/api/v1/datn/defense/publish", {"project_id": self.proj_id}),
            ("GET", "/api/v1/datn/activity-logs", None),
            ("POST", "/api/v1/employee", {"name": "Lec Unauthorized"}),
        ]
        for method, path, payload in lec_forbidden:
            res = gvhd.request(method, f"{BASE_URL}{path}", json=payload, timeout=10)
            self.assertEqual(res.status_code, 403, f"Lecturer should get 403 on {method} {path}, got {res.status_code}")

        target_wk = self.open_week or 2
        res_cross = other_stu.post(
            f"{BASE_URL}/api/v1/datn/weekly-reports",
            json={"project_id": self.proj_id, "week": target_wk, "goal": "Unauthorized cross write"},
            timeout=10,
        )
        self.assertEqual(res_cross.status_code, 403, f"Other student cross-project write should be 403, got {res_cross.status_code}")

    def test_03_weekly_portal_locks_and_extension(self):
        stu = self.sessions["student"]
        gvhd = self.sessions["gvhd"]

        if self.past_week is not None:
            r_late = stu.post(
                f"{BASE_URL}/api/v1/datn/weekly-reports",
                json={"project_id": self.proj_id, "week": self.past_week, "goal": "Nộp trễ chưa gia hạn"},
                timeout=10,
            )
            self.assertEqual(r_late.status_code, 403)
            self.assertEqual(r_late.json().get("error_code"), "DEADLINE_LOCKED")

            ext_ts = self.now_ts + 3600
            r_ext = gvhd.post(
                f"{BASE_URL}/api/v1/datn/weekly-reports/extend",
                json={
                    "project_id": self.proj_id,
                    "week": self.past_week,
                    "extended_until": ext_ts,
                    "reason": "Kiểm thử gia hạn hợp lệ",
                },
                timeout=10,
            )
            self.assertEqual(r_ext.status_code, 200, r_ext.text)

            r_ext_sub = stu.post(
                f"{BASE_URL}/api/v1/datn/weekly-reports",
                json={"project_id": self.proj_id, "week": self.past_week, "goal": "Nộp trong hạn gia hạn", "github": "https://github.com/demo/repo"},
                timeout=10,
            )
            self.assertEqual(r_ext_sub.status_code, 200, r_ext_sub.text)
            self.assertTrue(r_ext_sub.json()["data"]["submitted_under_extension"])

        if self.future_week is not None:
            r_early = stu.post(
                f"{BASE_URL}/api/v1/datn/weekly-reports",
                json={"project_id": self.proj_id, "week": self.future_week, "goal": "Nộp trước hạn mở"},
                timeout=10,
            )
            self.assertEqual(r_early.status_code, 403)
            self.assertEqual(r_early.json().get("error_code"), "WEEK_NOT_OPEN")

        if self.open_week is not None:
            r_open = stu.post(
                f"{BASE_URL}/api/v1/datn/weekly-reports",
                json={"project_id": self.proj_id, "week": self.open_week, "goal": "Mục tiêu tuần hiện tại", "github": "https://github.com/demo/app"},
                timeout=10,
            )
            self.assertEqual(r_open.status_code, 200, r_open.text)

            r_eval = gvhd.post(
                f"{BASE_URL}/api/v1/datn/weekly-reports/evaluate",
                json={"project_id": self.proj_id, "week": self.open_week, "evalStatus": "passed", "evalFeedback": "Đạt yêu cầu"},
                timeout=10,
            )
            self.assertEqual(r_eval.status_code, 200, r_eval.text)

            r_locked_after_pass = stu.post(
                f"{BASE_URL}/api/v1/datn/weekly-reports",
                json={"project_id": self.proj_id, "week": self.open_week, "goal": "Cố sửa sau khi duyệt"},
                timeout=10,
            )
            self.assertEqual(r_locked_after_pass.status_code, 409)

    def _new_project(self, suffix):
        project = Project(id=str(uuid.uuid4()), code='TST-' + self.run_tag + suffix,
                          name='[TEST] ' + suffix, author_id=self.gvhd_emp.id, manager=self.gvhd_emp.name,
                          client_name=self.cohort, client_no=self.batch, status=1, tenant_id='default')
        db.session.add(project)
        self.created_proj_ids.append(str(project.id))
        db.session.flush()
        for employee, role in [(self.gvhd_emp, 'lecturer'), (self.stu_emp, 'student')]:
            db.session.add(ProjectEmployee(project_id=project.id, employee_id=employee.id, role_code=role))
        db.session.commit()
        return str(project.id)

    def _gate_config(self, project_id, expired=False):
        base = BASE_URL + '/api/v1/datn/milestones'
        admin = self.sessions['admin']
        state = admin.get(base, params={'project_id': project_id}, timeout=10).json()['data']
        today = datetime.now(timezone(timedelta(hours=7))).date()
        gates = [{'code': code, 'start_date': str(today - timedelta(days=4)),
                  'deadline_date': str(today + timedelta(days=-1 if expired else 3))} for code in ('G1', 'G2', 'G3')]
        response = admin.post(base + '/config', json={'project_id': project_id, 'config_revision': state['config_revision'],
                                                     'gates': gates, 'reason': 'Test schedule'}, timeout=10)
        self.assertEqual(response.status_code, 200, response.text)
        cid = response.json()['data']['config_id']
        if cid not in self.created_post_ids:
            self.created_post_ids.append(cid)

    def _pass_gates(self, project_id):
        self._gate_config(project_id)
        url = BASE_URL + '/api/v1/datn/milestones/action'
        for gate in ('G1', 'G2', 'G3'):
            payload = {'project_id': project_id, 'gate': gate, 'revision': 0, 'action': 'submit',
                       'document_url': 'https://example.com/' + gate + '.pdf', 'note': 'Synthetic gate evidence'}
            response = self.sessions['student'].post(url, json=payload, timeout=10)
            self.assertEqual(response.status_code, 200, response.text)
            payload.update(action='review', revision=1, status='approved', note='Reviewed synthetic submission')
            response = self.sessions['gvhd'].post(url, json=payload, timeout=10)
            self.assertEqual(response.status_code, 200, response.text)

    def test_04_defense_reviewer_conflict_blind_grading_and_publish(self):
        base = BASE_URL + '/api/v1/datn'
        adm, stu, gvhd, pb, hd = [self.sessions[k] for k in ['admin', 'student', 'gvhd', 'pb', 'hd']]
        secretary, member = self.sessions['secretary'], self.sessions['member']
        pid = self.proj_id
        def post(session, path, body):
            r = session.post(base + path, json=body, timeout=20)
            return r
        def ok(r):
            self.assertEqual(r.status_code, 200, r.text[:500]); return r.json()
        def rec(session):
            data = ok(session.get(base + '/defense/records', params={'term_id': self.term_id}, timeout=15))
            return next(r for r in data['objects'] if r['project_id'] == pid)
        ok(post(stu, '/defense/submission', {'project_id': pid, 'report_url': 'https://example.com/test.pdf'}))
        self._pass_gates(pid)
        ok(post(gvhd, '/defense/eligibility', {'project_id': pid, 'eligibility': 'eligible'}))
        conflict = post(adm, '/defense/assign-reviewer', {'project_id': pid, 'reviewer_id': str(self.gvhd_emp.id)})
        self.assertEqual(conflict.status_code, 400)
        self.assertEqual(conflict.json()['error_code'], 'CONFLICT_GVHD')
        ok(post(adm, '/defense/assign-reviewer', {'project_id': pid, 'reviewer_id': str(self.pb_emp.id)}))
        council_body = {'name': 'Council fixture ' + self.run_tag, 'term_id': self.term_id, 'defense_date': '2027-03-05', 'start_time': '08:00', 'slot_minutes': 30, 'room': 'TEST', 'chair_id': str(self.hd_emp.id), 'secretary_id': str(self.secretary_emp.id), 'member_ids': [str(self.member_emp.id)], 'project_ids': [pid]}
        cid = ok(post(adm, '/councils', council_body))['data']['id']
        self.created_post_ids.append(cid)
        config_response = ok(adm.get(base + '/defense/config', timeout=10))
        cfg = config_response['config']
        version = config_response['config_version']
        criteria = cfg['rubric_criteria']

        def rounded(value):
            return float(value.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))

        def expected_final(hd_score):
            return rounded(sum(Decimal(str(score)) * Decimal(str(cfg['weights'][slot]))
                               for slot, score in [('gvhd', 8.5), ('pb', 9), ('hd', hd_score)]))

        def grade(session, value, **extra):
            return post(session, '/defense/grade', dict({'project_id': pid, 'role_slot': 'hd', 'rubric_version': version, 'criteria_scores': {cr['id']: value for cr in criteria}, 'comment': 'Member comment'}, **extra))
        self.assertEqual(grade(adm, 8).status_code, 403, 'Admin outside roster cannot create someone else\'s vote')
        self.assertEqual(grade(stu, 8).status_code, 403)
        self.assertEqual(grade(gvhd, 8).status_code, 403)
        wrong_slot = post(gvhd, '/defense/grade', {'project_id': pid, 'role_slot': 'pb', 'score': 8})
        self.assertEqual(wrong_slot.status_code, 403)
        stale = grade(hd, 8, rubric_version='stale-version')
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.json()['error_code'], 'RUBRIC_CHANGED')
        self.assertEqual(post(hd, '/defense/grade', {'project_id': pid, 'role_slot': 'hd', 'score': 8}).status_code, 400)
        incomplete = grade(hd, 8, criteria_scores={cr['id']: 8 for cr in criteria[:-1]})
        self.assertEqual(incomplete.status_code, 400)
        self.assertEqual(incomplete.json()['error_code'], 'INCOMPLETE_RUBRIC')
        for invalid in [-1, 11, None, False, 'not-a-number', 'NaN', 'Infinity']:
            self.assertEqual(grade(hd, invalid).status_code, 400, str(invalid))
        self.assertEqual(rec(adm)['hd_submitted_count'], 0)
        legacy_po = _find_defense_post(pid)
        legacy_tags = dict(legacy_po.tags)
        legacy_tags.update(score_hd=9.5, rubric_hd={cr['id']: 9.5 for cr in criteria}, comment_hd='Historical shared grade', final_score=9.5)
        legacy_po.tags = legacy_tags
        flag_modified(legacy_po, 'tags')
        db.session.commit()
        ok(post(gvhd, '/defense/grade', {'project_id': pid, 'role_slot': 'gvhd', 'score': 8.5}))
        self.assertEqual(rec(adm)['legacy_hd_grade']['score'], 9.5)
        self.assertIsNone(rec(adm)['score_hd'])
        # The runner supplies a disposable settings copy; never mutate live settings.
        if os.environ.get('DATN_TEST_SETTINGS'):
            from application.controllers import api_auth
            self.assertEqual(os.path.realpath(api_auth.SETTINGS_FILE), os.path.realpath(os.environ['DATN_TEST_SETTINGS']))
            self.assertNotEqual(os.path.realpath(api_auth.SETTINGS_FILE),
                                os.path.join(REPO_DIR, 'application', 'controllers', 'system_settings.json'))
            replacement = copy.deepcopy(cfg)
            replacement['weights'] = {'gvhd': .6, 'pb': .2, 'hd': .2}
            replacement['rubric_criteria'] = [
                {'id': 'replacement', 'clo': 'NEW', 'name': 'Rubric mới chỉ áp dụng bảng điểm mới', 'weight': 1},
            ]
            changed = ok(post(adm, '/defense/config', replacement))
            self.assertNotEqual(changed['config_version'], version)
            self.assertEqual(rec(adm)['grading_config'], cfg)
            self.assertEqual(rec(adm)['score_gvhd'], 8.5)
            # Existing record rejects the new form and accepts its original version.
            response = grade(hd, 8, rubric_version=changed['config_version'])
            self.assertEqual(response.status_code, 409)
            self.assertEqual(response.json()['error_code'], 'RUBRIC_CHANGED')
        ok(post(pb, '/defense/grade', {'project_id': pid, 'role_slot': 'pb', 'score': 9}))
        ok(grade(hd, 4, grader_id=str(self.secretary_emp.id)))
        r = rec(adm)
        self.assertEqual((r['hd_submitted_count'], r['hd_required_count']), (1, 3))
        self.assertIsNone(r['score_hd']); self.assertIsNone(r['final_score'])
        self.assertEqual(rec(hd)['my_hd_grade']['score'], 4)
        self.assertIsNone(rec(secretary)['my_hd_grade'])
        self.assertIsNone(rec(hd)['score_hd'])
        self.assertEqual(post(adm, '/defense/publish', {'project_ids': [pid]}).status_code, 409)
        # Exercise lock/insert behavior across two actual workers, then repeat the same author.
        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(lambda args: grade(*args), [(hd, 6), (secretary, 9)]))
        for r in responses: ok(r)
        r = rec(gvhd)
        self.assertEqual(r['hd_submitted_count'], 2)
        self.assertIsNone(rec(adm)['final_score'])
        incomplete_publish = post(adm, '/defense/publish', {'project_ids': [pid]})
        self.assertEqual(incomplete_publish.status_code, 409)
        self.assertEqual(incomplete_publish.json()['error_code'], 'INCOMPLETE_GRADES')
        self.assertTrue(all('score' not in g for g in r['hd_members'] if g['grader_id'] != str(self.gvhd_emp.id)))
        member_scores = {cr['id']: 7 + i % 3 for i, cr in enumerate(criteria)}
        weight_sum = sum(Decimal(str(cr['weight'])) for cr in criteria)
        member_score = rounded(sum(Decimal(str(member_scores[cr['id']])) * Decimal(str(cr['weight']))
                                   for cr in criteria) / weight_sum)
        hd_before = rounded((Decimal('6') + Decimal('9') + Decimal(str(member_score))) / 3)
        hd_after = rounded((Decimal('7') + Decimal('9') + Decimal(str(member_score))) / 3)
        ok(grade(member, 0, criteria_scores=member_scores))
        r = rec(adm)
        self.assertEqual(r['score_hd'], hd_before)
        self.assertEqual(r['final_score'], expected_final(hd_before))
        self.assertTrue(r['hd_complete'])
        self.assertEqual(r['hd_has_discrepancy'], 3 >= cfg['discrepancy_threshold'])
        self.assertEqual(r['hd_score_spread'], 3)
        # Students see no grades; lecturers see only their slots/vote before publication.
        for session in (stu, gvhd, pb, hd, secretary, member):
            private = rec(session)
            self.assertIsNone(private['score_hd'])
            self.assertIsNone(private['final_score'])
            self.assertEqual(private['rubric_hd'], {})
            self.assertEqual(private['comment_hd'], '')
            for vote in private['hd_members']:
                own = private['my_hd_grade'] and vote['grader_id'] == private['my_hd_grade']['grader_id']
                if not own:
                    for field in ('score', 'criteria_scores', 'comment', 'rubric_config'):
                        self.assertNotIn(field, vote)
        self.assertIsNone(rec(stu)['score_gvhd'])
        self.assertIsNone(rec(stu)['score_pb'])
        self.assertEqual(rec(gvhd)['score_gvhd'], 8.5)
        self.assertIsNone(rec(gvhd)['score_pb'])
        self.assertEqual(rec(pb)['score_pb'], 9)
        self.assertIsNone(rec(pb)['score_gvhd'])
        before_others = {g['grader_id']: g['score'] for g in r['hd_members'] if g['grader_id'] != str(self.hd_emp.id)}
        ok(grade(hd, 7))
        r = rec(adm)
        self.assertEqual(r['score_hd'], hd_after)
        self.assertEqual(r['final_score'], expected_final(hd_after))
        self.assertEqual(before_others, {g['grader_id']: g['score'] for g in r['hd_members'] if g['grader_id'] != str(self.hd_emp.id)})
        db.session.expire_all()
        grades = _council_grade_posts(pid)
        self.assertEqual(len(grades), 3)
        chair_grade = next(g for g in grades if g.tags['grader_id'] == str(self.hd_emp.id))
        self.assertEqual([v['score'] for v in chair_grade.tags['revisions']], [4, 6])
        for vote in grades:
            self.assertEqual(vote.tags['rubric_config'], cfg)
            self.assertEqual(vote.tags['rubric_config_version'], version)
        # Generic Post CRUD and announcement feeds must not expose raw grading tags.
        private_id = str(grades[0].id)
        self.assertEqual(hd.get(BASE_URL + '/api/v1/post/' + private_id, timeout=10).status_code, 403)
        self.assertEqual(hd.put(BASE_URL + '/api/v1/post/' + private_id, json={'tags': {'score': 10}}, timeout=10).status_code, 403)
        many = hd.get(BASE_URL + '/api/v1/post', timeout=10)
        self.assertEqual(many.status_code, 200, many.text[:500])
        self.assertTrue(all(p.get('category_name') not in ['DATN_DEFENSE_GRADE', 'DATN_DEFENSE_RECORD'] for p in many.json().get('objects', [])))
        changed = dict(council_body, member_ids=[])
        self.assertEqual(adm.put(base + '/councils/' + cid, json=changed, timeout=10).status_code, 409)
        self.assertEqual(adm.delete(base + '/councils/' + cid, timeout=10).status_code, 409)
        # Check serialized exports, not only status codes.
        xlsx = adm.get(base + '/defense/export-scores', params={'project_id': pid}, timeout=20)
        self.assertEqual(xlsx.status_code, 200, xlsx.text[:300] if xlsx.status_code != 200 else '')
        with zipfile.ZipFile(io.BytesIO(xlsx.content)) as z:
            ns = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
            sheet = ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
            cells = {c.attrib['r']: c.find('s:v', ns).text for c in sheet.findall('.//s:c', ns)
                     if c.find('s:v', ns) is not None}
            for cell, expected in [('H5', 8.5), ('I5', 9), ('J5', hd_after), ('K5', expected_final(hd_after))]:
                actual = Decimal(cells[cell])
                reference = Decimal(str(expected))
                # XLSX stores IEEE-754 numbers, e.g. 8.029999999999999 for 8.03.
                self.assertLess(abs(actual - reference), Decimal('0.000000000001'))
                self.assertEqual(actual.quantize(Decimal('0.01')), reference)
            details = ET.fromstring(z.read('xl/worksheets/sheet2.xml'))
            self.assertEqual(len(details.findall('.//s:sheetData/s:row', ns)) - 1, 3 * len(criteria))
            self.assertIn('xl/worksheets/sheet3.xml', z.namelist())
        pdf = adm.get(base + '/defense/export-pdf', params={'project_id': pid}, timeout=20)
        self.assertEqual(pdf.status_code, 200, pdf.text[:300] if pdf.status_code != 200 else '')
        self.assertTrue(pdf.content.startswith(b'%PDF'))
        # All-or-nothing publish; then locked grades and reasoned unlock.
        self.assertEqual(post(adm, '/defense/publish', {'project_ids': [pid, '00000000-0000-0000-0000-000000000000']}).status_code, 404)
        self.assertFalse(rec(adm)['scores_published'])
        ok(post(adm, '/defense/publish', {'project_ids': [pid]}))
        self.assertEqual(rec(stu)['score_hd'], hd_after)
        self.assertEqual(rec(stu)['final_score'], expected_final(hd_after))
        self.assertTrue(rec(stu)['scores_locked'])
        self.assertEqual(len([g for g in rec(stu)['hd_members'] if 'score' in g]), 3)
        self.assertEqual(grade(hd, 9).status_code, 400)
        for session, slot in [(gvhd, 'gvhd'), (pb, 'pb')]:
            locked = post(session, '/defense/grade', {'project_id': pid, 'role_slot': slot, 'score': 10})
            self.assertEqual(locked.status_code, 400)
            self.assertEqual(locked.json()['error_code'], 'SCORES_LOCKED')
        self.assertEqual(post(adm, '/defense/publish', {'project_ids': [pid], 'scores_published': False, 'scores_locked': False}).status_code, 400)
        ok(post(adm, '/defense/publish', {'project_ids': [pid], 'scores_published': False, 'scores_locked': False, 'reason': 'Review individual grades'}))
        self.assertIsNone(rec(stu)['score_hd'])
        ok(grade(hd, 7))
        # The stored rubric survives publication/unlock without changing shared settings.
        db.session.expire_all()
        snapshot = _find_defense_post(pid).tags['grading_config']
        self.assertEqual(snapshot, _normalize_defense_config(cfg))
        self.assertEqual(rec(adm)['grading_config_version'], version)
        self.assertEqual(rec(adm)['final_score'], expected_final(hd_after))

    def test_05_rubric_formula_boundaries_and_historical_invariance(self):
        cfg = _normalize_defense_config({
            "weights": {"gvhd": 0.3, "pb": 0.3, "hd": 0.4},
            "discrepancy_threshold": 2.0,
            "rubric_criteria": [
                {"id": "clo1", "clo": "CLO1", "name": "Phân tích", "weight": 0.25},
                {"id": "clo2", "clo": "CLO2", "name": "Thiết kế", "weight": 0.35},
                {"id": "clo3", "clo": "CLO3", "name": "Triển khai", "weight": 0.20},
                {"id": "clo4", "clo": "CLO4", "name": "Báo cáo", "weight": 0.20},
            ],
        })
        tags = {"score_gvhd": 9.25, "score_pb": 8.75, "score_hd": 9.10}
        _recompute_defense_scores(tags, cfg)
        expected = round(9.25 * 0.3 + 8.75 * 0.3 + 9.10 * 0.4, 2)
        self.assertTrue(math.isclose(tags["final_score"], expected, abs_tol=1e-9))
        self.assertEqual(tags["grade_letter"], "Xuất sắc")
        self.assertFalse(tags["has_discrepancy"])

        for val, expected_rank in [
            (9.0, "Xuất sắc"),
            (8.0, "Giỏi"),
            (7.0, "Khá"),
            (5.5, "Trung bình"),
            (4.0, "Đạt"),
            (3.99, "Không đạt"),
        ]:
            self.assertEqual(_calc_rank(val), expected_rank)

        locked_snapshot = dict(tags, scores_locked=True, scores_published=True)
        _ = _normalize_defense_config({"weights": {"gvhd": 0.5, "pb": 0.25, "hd": 0.25}})
        self.assertEqual(locked_snapshot["final_score"], expected)
        self.assertNotEqual(round(9.25 * 0.5 + 8.75 * 0.25 + 9.10 * 0.25, 2), locked_snapshot["final_score"])


    def test_06_milestone_deadlines_versions_and_defense_gate(self):
        pid = self._new_project('gates')
        base = BASE_URL + '/api/v1/datn/milestones'
        student, advisor, admin = [self.sessions[k] for k in ('student', 'gvhd', 'admin')]

        def action(session, gate='G1', revision=0, expected=200, **extra):
            payload = {'project_id': pid, 'gate': gate, 'revision': revision}
            payload.update(extra)
            response = session.post(base + '/action', json=payload, timeout=10)
            self.assertEqual(response.status_code, expected, response.text)
            return response.json()

        def state():
            response = admin.get(base, params={'project_id': pid}, timeout=10)
            self.assertEqual(response.status_code, 200)
            return response.json()['data']

        evidence = {'action': 'submit', 'document_url': 'https://example.com/outline.pdf', 'note': 'Outline v1'}
        existing = state()
        self.assertTrue(existing['term_id'].startswith('test-'))
        if existing['config_id']:
            db.session.query(Post).filter(Post.id == existing['config_id']).delete(synchronize_session=False)
            db.session.commit()
        self.assertFalse(state()['configured'])
        action(student, expected=409, **evidence)
        self._gate_config(pid, expired=True)
        action(student, expected=409, **evidence)
        today = datetime.now(timezone(timedelta(hours=7))).date()
        action(student, expected=403, action='extend', note='Not permitted', extended_until=str(today + timedelta(days=2)))
        action(advisor, action='extend', note='Approved late submission', extended_until=str(today + timedelta(days=2)))
        action(student, gate='G2', expected=409, **evidence)
        action(student, expected=400, action='submit', document_url='javascript:alert(1)', note='Invalid')
        action(self.sessions['other_student'], expected=403, **evidence)
        action(self.sessions['pb'], expected=403, action='review', status='approved', note='Not advisor')
        action(student, **evidence)
        action(student, expected=409, **evidence)
        action(student, revision=1, expected=403, action='review', status='approved', note='Self approval')
        action(advisor, revision=0, expected=409, action='review', status='approved', note='Old form')
        action(advisor, revision=1, expected=400, action='review', status='needs_revision', note='')
        action(advisor, revision=1, action='review', status='needs_revision', note='Please expand the scope')
        action(student, revision=1, action='submit', document_url='https://example.com/outline-v2.pdf', note='Outline v2')
        gate = state()['gates'][0]
        self.assertEqual(gate['revision'], 2)
        self.assertEqual(len(gate['revisions']), 1)
        self.assertEqual(gate['revisions'][0]['review']['note'], 'Please expand the scope')
        self.assertEqual(gate['revisions'][0]['submission']['document_url'], evidence['document_url'])
        action(advisor, revision=2, action='review', status='approved', note='Approved v2')
        action(student, revision=2, expected=409, **evidence)
        # Extend all schedules, then complete the remaining gates through HTTP.
        self._gate_config(pid)
        for code in ('G2', 'G3'):
            action(student, gate=code, **evidence)
            action(advisor, gate=code, revision=1, action='review', status='approved', note='Approved')
        self.assertTrue(state()['completed'])
        db.session.expire_all()
        po = db.session.query(Post).filter(Post.category_name == 'DATN_MILESTONE',
                                          Post.tags['project_id'].astext == pid).first()
        self.assertEqual(admin.get(BASE_URL + '/api/v1/post/' + str(po.id), timeout=10).status_code, 403)

    def test_07_final_dossier_full_history_and_eligibility(self):
        pid = self._new_project('dossier')
        base = BASE_URL + '/api/v1/datn/defense'
        student, advisor = self.sessions['student'], self.sessions['gvhd']
        for version in range(1, 19):
            response = student.post(base + '/submission', json={'project_id': pid,
                'report_url': 'https://example.com/report-v%d.pdf' % version,
                'slide_url': 'https://example.com/slides-v%d.pdf' % version,
                'student_note': 'Synthetic version %d' % version}, timeout=10)
            self.assertEqual(response.status_code, 200, response.text)
        record = response.json()['data']
        self.assertEqual(record['submission_revision'], 18)
        self.assertEqual(len(record['submission_revisions']), 17)
        self.assertEqual(record['submission_revisions'][0]['report_url'], 'https://example.com/report-v1.pdf')
        response = advisor.post(base + '/eligibility', json={'project_id': pid, 'eligibility': 'eligible'}, timeout=10)
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()['error_code'], 'MILESTONES_INCOMPLETE')
        self._pass_gates(pid)
        response = advisor.post(base + '/eligibility', json={'project_id': pid, 'eligibility': 'eligible'}, timeout=10)
        self.assertEqual(response.status_code, 200, response.text)
        response = student.post(base + '/submission', json={'project_id': pid, 'report_url': 'https://example.com/forbidden.pdf'}, timeout=10)
        self.assertEqual(response.status_code, 400)


if __name__ == "__main__":
    unittest.main(verbosity=2)
