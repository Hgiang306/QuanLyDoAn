"""Validate exported handover files and produce a SHA-256 inventory."""
import hashlib
import json
import re
import subprocess
from datetime import datetime, timezone
from pathlib import Path
import zipfile

from docx import Document
from pptx import Presentation
from pypdf import PdfReader
import imageio_ffmpeg

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'handover'
required=['README.md','report/bao-cao-datn.docx','report/bao-cao-datn.pdf','report/bao-cao-datn.md',
          'slides/bao-ve-datn.pptx','slides/bao-ve-datn.pdf','slides/slides.json',
          'diagrams/erd.svg','diagrams/erd.png','diagrams/erd.mmd','diagrams/architecture.svg',
          'diagrams/workflow.svg','demo/demo-datn.mp4','demo/demo-datn.srt','demo/kich-ban.md',
          'huong-dan-van-hanh.md','ma-tran-nghiem-thu.md']
for name in required:
    path=OUT/name
    assert path.is_file() and path.stat().st_size>0, name
    if path.suffix in ('.docx','.pptx'):
        with zipfile.ZipFile(path) as archive: assert archive.testzip() is None
word=Document(str(OUT/'report/bao-cao-datn.docx'))
headings=[p.text for p in word.paragraphs if p.style.name=='Heading 1' and p.text.startswith('CHƯƠNG')]
assert len(headings)==5, headings
pdf=PdfReader(OUT/'report/bao-cao-datn.pdf')
text='\n'.join(p.extract_text() or '' for p in pdf.pages)
assert all('CHƯƠNG '+str(i)+'.' in text for i in range(1,6))
assert len(pdf.pages)>=12
slides=Presentation(str(OUT/'slides/bao-ve-datn.pptx'))
assert len(slides.slides)==15
assert all(s.notes_slide.notes_text_frame.text.strip() for s in slides.slides)
assert len(PdfReader(OUT/'slides/bao-ve-datn.pdf').pages)==15
secret=re.compile(r'gsk_[A-Za-z0-9]{12,}')
for path in OUT.rglob('*'):
    if path.suffix in ('.md','.html','.json','.svg','.mmd','.srt'):
        content=path.read_text(encoding='utf-8')
        assert not secret.search(content), 'Potential secret in '+str(path)
ffmpeg=imageio_ffmpeg.get_ffmpeg_exe()
video=OUT/'demo/demo-datn.mp4'
metadata=subprocess.run([ffmpeg,'-i',str(video)],capture_output=True,text=True).stderr
match=re.search(r'Duration: (\d+):(\d+):(\d+\.\d+)',metadata)
assert match, 'Cannot read video metadata'
duration=int(match[1])*3600+int(match[2])*60+float(match[3])
assert duration>=60, duration
assert 'h264' in metadata
subprocess.run([ffmpeg,'-v','error','-i',str(video),'-f','null','-'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
files=[]
for path in sorted(OUT.rglob('*')):
    if path.is_file() and path.name!='manifest.json' and not path.name.startswith('.'):
        files.append({'path':path.relative_to(OUT).as_posix(),'bytes':path.stat().st_size,
                      'sha256':hashlib.sha256(path.read_bytes()).hexdigest()})
report={'verified_at':datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'report_chapters':5,'report_pdf_pages':len(pdf.pages),'slides':len(slides.slides),
        'video_seconds':duration,'video_decoded':True,'scope':'Local format/content checks, not academic acceptance',
        'files':files}
(OUT/'manifest.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in report.items() if k!='files'},ensure_ascii=False,indent=2))
