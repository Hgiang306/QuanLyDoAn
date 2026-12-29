"""Prepare a disposable local backend/fixture for record_demo.cjs, then clean it."""
import hashlib
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT), str(ROOT/'tests')]
os.chdir(str(ROOT))
STATE = Path(__file__).with_name('.demo-state.json')
DONE = Path(__file__).with_name('.demo-done.json')


def main():
    from run_business_checks import configure
    from test_rbac_deadlines_rubric import TestRbacDeadlinesRubric as Fixture, TEST_PW
    from application.database import db
    from application.models import Post
    original = ROOT/'application/controllers/system_settings.json'
    digest = hashlib.sha256(original.read_bytes()).hexdigest()
    with tempfile.TemporaryDirectory(prefix='datn-demo-') as temporary:
        temp = Path(temporary)
        data = json.loads(original.read_text(encoding='utf-8'))
        term = next(t for t in data['terms'] if t['cohort']=='K16')
        term.update(id='test-'+temp.name, batch=temp.name)
        settings = temp/'settings.json'
        settings.write_text(json.dumps(data,ensure_ascii=False),encoding='utf-8')
        os.environ['DATN_TEST_SETTINGS'] = str(settings)
        configure()
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0)); port=sock.getsockname()[1]
        os.environ['DATN_TEST_PORT']=str(port)
        os.environ['DATN_BASE_URL']='http://127.0.0.1:'+str(port)
        # The fixture module reads this value at import time.
        import test_rbac_deadlines_rubric as fixture_module
        fixture_module.BASE_URL=os.environ['DATN_BASE_URL']
        import requests
        DONE.unlink(missing_ok=True)
        server_log=(temp/'backend.log').open('wb')
        server=subprocess.Popen([sys.executable,str(ROOT/'tests/run_business_checks.py'),'--serve'],stdout=server_log,stderr=server_log)
        try:
            for _ in range(150):
                if server.poll() is not None: raise RuntimeError('Demo backend exited')
                try:
                    if requests.get(os.environ['DATN_BASE_URL']+'/v3/login.html',timeout=1).status_code==200: break
                except requests.RequestException: pass
                time.sleep(.2)
            else: raise RuntimeError('Demo backend startup timeout')
            Fixture.setUpClass()
            Fixture.proj.name='[DEMO] Hệ thống quản lý học liệu và theo dõi tiến độ'
            db.session.commit()
            state={'base':os.environ['DATN_BASE_URL'],'project_id':Fixture.proj_id,'term_id':Fixture.term_id,
                   'password':TEST_PW,'users':{key:{'email':emp.email,'id':str(emp.id)} for key,emp in
                    [('admin',Fixture.adm_emp),('student',Fixture.stu_emp),('gvhd',Fixture.gvhd_emp),('pb',Fixture.pb_emp),
                     ('hd',Fixture.hd_emp),('secretary',Fixture.secretary_emp),('member',Fixture.member_emp)]}}
            STATE.write_text(json.dumps(state),encoding='utf-8')
            print('Demo fixture ready; run node tools/handover/record_demo.cjs',flush=True)
            deadline=time.monotonic()+1800
            while not DONE.exists():
                if time.monotonic()>deadline: raise RuntimeError('Demo recording timeout')
                time.sleep(.5)
            result=json.loads(DONE.read_text())
            if not result.get('ok'): raise RuntimeError('Browser demo failed: '+result.get('error','unknown'))
        finally:
            db.session.rollback()
            for post in db.session.query(Post).filter(Post.category_name.in_(['DATN_MILESTONE','DATN_COUNCIL'])).all():
                tags=post.tags or {}
                if tags.get('term_id')==term['id'] or str(getattr(Fixture,'proj_id','')) in tags.get('project_ids',[]):
                    Fixture.created_post_ids.append(str(post.id))
            Fixture.doClassCleanups()
            server.terminate()
            try: server.wait(timeout=8)
            except subprocess.TimeoutExpired: server.kill(); server.wait()
            server_log.close()
            STATE.unlink(missing_ok=True); DONE.unlink(missing_ok=True)
            assert hashlib.sha256(original.read_bytes()).hexdigest()==digest
        sys.path.insert(0,'/tmp/datn-delivery-libs')
        import imageio_ffmpeg
        output=ROOT/'handover/demo'
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-y','-i',str(output/'.recording.webm'),
                        '-c:v','libx264','-preset','veryfast','-crf','24','-pix_fmt','yuv420p',
                        '-movflags','+faststart','-an',str(output/'demo-datn.mp4')],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
        (output/'.recording.webm').unlink()
        print('Demo MP4 created; synthetic fixture cleaned; original settings unchanged',flush=True)


if __name__=='__main__':
    os.environ['SESSION_REDIS_DB']='14'
    os.environ['GROQ_API_KEY']=''
    import manage
    main()
