"""Run the business suite with two local workers, copied settings and SMTP disabled.

From repo: <project-python> tests/run_business_checks.py [--alternate-rubric]
Uses temporary database records, cleaned by the suite; never start against a remote DB.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.chdir(str(ROOT))


def configure():
    import manage  # Load the project's environment without printing credentials.
    from application.controllers import api_auth, mail_helper
    api_auth.SETTINGS_FILE = os.environ['DATN_TEST_SETTINGS']
    mail_helper.get_smtp_config = lambda: ('', 0, '', '')


def serve():
    configure()
    from application.server import app
    app.run(host='127.0.0.1', port=int(os.environ['DATN_TEST_PORT']), workers=2,
            debug=False, access_log=False)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--alternate-rubric', action='store_true')
    args = parser.parse_args()
    # Reserve an available local port before starting the isolated backend.
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    original = ROOT / 'application/controllers/system_settings.json'
    original_digest = hashlib.sha256(original.read_bytes()).hexdigest()
    with tempfile.TemporaryDirectory(prefix='datn-business-') as temporary:
        temp = Path(temporary)
        settings = json.loads(original.read_text(encoding='utf-8'))
        # Use a private term namespace in the copied settings as well as private records.
        for term in settings.get('terms', []):
            if term.get('cohort') == 'K16':
                term['id'] = 'test-' + temp.name
                term['batch'] = temp.name
                break
        if args.alternate_rubric:
            settings['defense_config'] = {
                'weights': {'gvhd': .2, 'pb': .25, 'hd': .55}, 'discrepancy_threshold': 2.5,
                'rubric_criteria': [
                    {'id': 'analysis', 'clo': 'CLO-A', 'name': 'Phân tích', 'weight': .2},
                    {'id': 'implementation', 'clo': 'CLO-B', 'name': 'Triển khai', 'weight': .5},
                    {'id': 'presentation', 'clo': 'CLO-C', 'name': 'Bảo vệ', 'weight': .3},
                ],
            }
        copied = temp / 'settings.json'
        copied.write_text(json.dumps(settings, ensure_ascii=False), encoding='utf-8')
        os.environ['DATN_TEST_SETTINGS'] = str(copied)
        os.environ['DATN_TEST_PORT'] = str(port)
        os.environ['DATN_BASE_URL'] = 'http://127.0.0.1:' + str(port)
        os.environ['SESSION_REDIS_DB'] = '14'
        configure()
        import requests
        from test_rbac_deadlines_rubric import TestRbacDeadlinesRubric
        with (temp / 'server.log').open('wb') as log:
            server = subprocess.Popen([sys.executable, str(Path(__file__).resolve()), '--serve'],
                                      stdout=log, stderr=log)
            started = time.monotonic()
            try:
                deadline = started + 45
                while True:
                    if server.poll() is not None:
                        raise RuntimeError('Isolated backend exited before becoming ready')
                    try:
                        if requests.get(os.environ['DATN_BASE_URL'] + '/v3/login.html', timeout=1).status_code == 200:
                            break
                    except requests.RequestException:
                        pass
                    if time.monotonic() >= deadline:
                        raise RuntimeError('Isolated backend did not become ready within 45 seconds')
                    time.sleep(.2)
                suite = unittest.defaultTestLoader.loadTestsFromTestCase(TestRbacDeadlinesRubric)
                result = unittest.TextTestRunner(verbosity=2).run(suite)
            finally:
                server.terminate()
                try:
                    server.wait(timeout=8)
                except subprocess.TimeoutExpired:
                    server.kill()
                    server.wait()
        unchanged = hashlib.sha256(original.read_bytes()).hexdigest() == original_digest
        from application.database import db
        from application.models import Employee, Project, Post
        db.session.rollback()
        remaining = {
            'employees': db.session.query(Employee).filter(Employee.id.in_(TestRbacDeadlinesRubric.created_emp_ids)).count(),
            'projects': db.session.query(Project).filter(Project.id.in_(TestRbacDeadlinesRubric.created_proj_ids)).count(),
            'posts': db.session.query(Post).filter(
                Post.tags['project_id'].astext.in_(TestRbacDeadlinesRubric.created_proj_ids)).count(),
            'councils': db.session.query(Post).filter(Post.id.in_(TestRbacDeadlinesRubric.created_post_ids)).count(),
        }
        db.session.rollback()
        report = {
            'measured_at': datetime.now(timezone.utc).isoformat(timespec='seconds'),
            'rubric': 'alternate' if args.alternate_rubric else 'current_copy',
            'tests_run': result.testsRun, 'failures': len(result.failures), 'errors': len(result.errors),
            'skipped': len(result.skipped), 'duration_seconds': round(time.monotonic() - started, 2),
            'workers': 2, 'smtp_enabled': False, 'original_settings_unchanged': unchanged,
            'fixture_remaining': remaining,
            'test_source_sha256': hashlib.sha256((ROOT / 'tests/test_rbac_deadlines_rubric.py').read_bytes()).hexdigest(),
        }
        out = ROOT / 'tests/results'
        out.mkdir(exist_ok=True)
        filename = 'business_alternate.json' if args.alternate_rubric else 'business_current.json'
        (out / filename).write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0 if result.wasSuccessful() and unchanged and not any(remaining.values()) else 1


if __name__ == '__main__':
    if sys.argv[1:] == ['--serve']:
        serve()
    else:
        sys.exit(main())
