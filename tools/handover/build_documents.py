"""Build local handover documents; requires tools/handover/requirements.txt."""
import argparse
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'handover'


def svg_diagram(name, title, subtitle, nodes, edges, height=930):
    pieces = ['<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="%d" viewBox="0 0 1600 %d">' % (height, height),
              '<defs><marker id="arrow" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#376692"/></marker></defs>',
              '<rect width="1600" height="%d" fill="#f5f8fd"/>' % height,
              '<g font-family="Arial,DejaVu Sans,sans-serif">',
              '<text x="65" y="55" font-size="30" font-weight="700" fill="#10365b">%s</text>' % html.escape(title),
              '<text x="65" y="88" font-size="19" fill="#536b83">%s</text>' % html.escape(subtitle)]
    for path, label, x, y, dashed in edges:
        pieces.append('<path d="%s" fill="none" stroke="#376692" stroke-width="3" %s marker-end="url(#arrow)"/>' %
                      (path, 'stroke-dasharray="9 7"' if dashed else ''))
        pieces.append('<text x="%d" y="%d" font-size="17" fill="#334e68">%s</text>' % (x, y, html.escape(label)))
    for x, y, w, h, heading, lines in nodes:
        pieces.extend(['<rect x="%d" y="%d" width="%d" height="%d" rx="15" fill="white" stroke="#c9d7e8" stroke-width="2"/>' % (x,y,w,h),
                       '<rect x="%d" y="%d" width="%d" height="47" rx="12" fill="#123f69"/>' % (x,y,w),
                       '<text x="%d" y="%d" fill="white" font-size="22" font-weight="700">%s</text>' % (x+18,y+31,html.escape(heading))])
        for i, line in enumerate(lines):
            pieces.append('<text x="%d" y="%d" fill="#243e56" font-size="19">%s</text>' % (x+18,y+80+i*29,html.escape(line)))
    pieces.append('</g></svg>')
    (OUT/'diagrams'/('%s.svg'%name)).write_text('\n'.join(pieces), encoding='utf-8')


def diagrams():
    svg_diagram('erd','ERD lõi — khóa ngoại vật lý và tham chiếu nghiệp vụ',
                'Nét liền: FK có trong ORM · Nét đứt: tham chiếu ứng dụng · Rút gọn schema CRM kế thừa', [
        (55,150,400,230,'employee',['PK id : UUID','employee_no · nick_name','tags : JSONB','Tài khoản SV/GV/Admin']),
        (580,150,405,230,'project',['PK id : UUID','FK author_id → employee.id','code · client_name · client_no','status']),
        (1110,150,435,230,'projects_employees',['PK id : UUID','FK project_id → project.id','FK employee_id → employee.id','role_code']),
        (55,545,520,320,'post',['PK id · category_name · tags JSONB','tags.project_id → project (logic)','tags.grader_id → employee (logic)','tags.council_id → Post Hội đồng (logic)','Weekly / Milestone / Dossier / Grade','Chat thread / message']),
        (650,545,365,230,'activity_log',['PK id','project_id · user_id (logic)','action · content_changed','Không có FK ORM tương ứng']),
        (1090,545,455,260,'system_settings.json',['Tệp cấu hình, không phải bảng DB','terms[id, cohort, batch, dates]','defense_config mặc định','Lịch mốc: Post theo term_id','Snapshot Rubric: Post theo đề tài'])
    ], [('M455 240 L580 240','author_id',467,225,False),
        ('M985 240 L1110 240','project_id',995,225,False),
        ('M250 150 L250 120 L1320 120 L1320 150','employee_id',650,113,False),
        ('M310 545 L310 455 L780 455 L780 380','project_id trong tags',370,442,True),
        ('M120 545 L120 380','grader / author ID',130,490,True),
        ('M835 545 L835 380','ID logic',850,510,True),
        ('M1300 805 L1300 890 L310 890 L310 865','term_id / snapshot cấu hình trong JSONB',610,920,True)])
    svg_diagram('architecture','Kiến trúc ứng dụng ĐATN','SPA staticv3 · Backend có phân quyền · Lưu trữ giao dịch và phiên tách biệt',[
        (55,160,370,190,'Người dùng',['Admin · GVHD/GVPB','Hội đồng · Sinh viên','Trình duyệt Web']),
        (565,160,440,190,'Frontend /v3/',['GonrinJS · Backbone · RequireJS','View / HTML template / CSS','Cookie phiên, không có key Groq']),
        (565,470,440,260,'Backend API',['Python · Gatco/Sanic · SQLAlchemy','Middleware + quyền theo đề tài','Khóa giao dịch · revision','Nghiệp vụ G1–G3 và Hội đồng','Local knowledge / Groq adapter']),
        (1160,140,385,175,'PostgreSQL',['Dữ liệu nghiệp vụ và JSONB','Phiên bản · phiếu · snapshot','Nguồn dữ liệu bền vững']),
        (1160,390,385,145,'Redis',['Session và lease lượt AI','Không thay thế bản sao DB']),
        (1160,615,385,175,'Tệp hồ sơ',['uploads/datn_defense/','Tải qua API kiểm tra quyền','Sao lưu cùng metadata']),
        (55,520,370,170,'Groq (tùy chọn)',['HTTPS từ backend','Key trong biến môi trường','Giới hạn dữ liệu gửi ngoài'])
    ],[('M425 250 L565 250','Web',455,230,False),('M785 350 L785 470','API + cookie',805,414,False),
        ('M1005 510 L1080 510 L1080 230 L1160 230','ORM',1090,210,False),
        ('M1005 565 L1110 565 L1110 465 L1160 465','Session',1070,451,False),
        ('M1005 650 L1160 695','Tệp',1060,653,False),
        ('M565 605 L425 605','HTTPS',465,590,True)])
    svg_diagram('workflow','Luồng mốc và bảo vệ','Bắt buộc đủ ba mốc · Không có bỏ qua mốc cho Admin · Mọi gia hạn có lý do',[
        (55,180,270,210,'G1 · Đề cương',['SV nộp file hoặc link','GVHD nhận xét/duyệt','Bản cũ + review giữ lại']),
        (450,180,270,210,'G2 · Giữa kỳ',['Chỉ nộp khi G1 đạt','Kiểm tra kết quả kỹ thuật','Duyệt hoặc yêu cầu sửa']),
        (845,180,270,210,'G3 · Nộp quyển',['Chỉ nộp khi G2 đạt','Tài liệu kiểm soát chất lượng','Duyệt hoặc yêu cầu sửa']),
        (1240,180,300,210,'Hồ sơ bảo vệ',['Đủ G1/G2/G3 mới xét đạt','Hồ sơ có lịch sử phiên bản','GVHD xác nhận điều kiện']),
        (55,570,460,190,'Chu trình mỗi mốc',['Chưa nộp → Chờ duyệt → Đã đạt','Cần bổ sung → nộp revision mới','Hạn theo đợt + gia hạn theo đề tài']),
        (650,570,460,190,'G4 · Hội đồng',['Phản biện khác GVHD · lịch HĐ','Mỗi thành viên chấm phiếu riêng','Đủ phiếu → tổng hợp → công bố']),
        (1240,570,300,190,'Chốt kết quả',['Công bố đồng thời khóa','Mở khóa cần lý do','Xuất Excel / PDF'])
    ],[('M325 280 L450 280','đã đạt',350,262,False),('M720 280 L845 280','đã đạt',747,262,False),
        ('M1115 280 L1240 280','đủ 3 mốc',1130,262,False),
        ('M1390 390 L1390 480 L880 480 L880 570','đủ điều kiện',1020,464,False),
        ('M1110 660 L1240 660','đủ phiếu',1130,643,False),
        ('M285 390 L285 570','yêu cầu bổ sung / gia hạn',305,510,True)])


def report():
    import markdown
    from lxml import html as lx
    from docx import Document
    from docx.shared import Cm, Pt
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    source = OUT/'report/bao-cao-datn.md'
    rendered = markdown.markdown(source.read_text(encoding='utf-8'), extensions=['tables','fenced_code'])
    style = '''@page{size:A4;margin:22mm 20mm 22mm 28mm}body{font:12.5pt "Times New Roman",serif;line-height:1.52;color:#172b40}h1{font-size:20pt;color:#103e66;break-before:page}h1:first-child{font-size:23pt;break-before:auto;margin-top:35mm}h2{font-size:16pt;color:#103e66;margin-top:22px;break-after:avoid}h3{font-size:14pt;break-after:avoid}p{text-align:justify}table{border-collapse:collapse;width:100%;font-size:10.5pt;margin:16px 0}th,td{border:1px solid #cad5e4;padding:7px;vertical-align:top}th{background:#eaf1fa}tr{break-inside:avoid}img{width:100%;max-height:220mm;object-fit:contain}code{font:10.5pt Consolas,monospace;overflow-wrap:anywhere}a{color:#1d4ed8}h2:first-of-type{break-before:page}'''
    source.with_suffix('.css').write_text(style, encoding='utf-8')
    (source.with_suffix('.html')).write_text('<!doctype html><html lang="vi"><meta charset="utf-8"><title>Báo cáo ĐATN</title><link rel="stylesheet" href="bao-cao-datn.css"><body>'+rendered+'</body></html>',encoding='utf-8')
    document = Document()
    section = document.sections[0]
    section.page_height, section.page_width = Cm(29.7), Cm(21)
    section.left_margin, section.right_margin = Cm(3), Cm(2)
    section.top_margin = section.bottom_margin = Cm(2)
    normal = document.styles['Normal']
    normal.font.name, normal.font.size = 'Times New Roman', Pt(13)
    normal.paragraph_format.line_spacing = 1.35
    normal.paragraph_format.space_after = Pt(7)
    for level in (1,2,3):
        document.styles['Heading %d'%level].font.name = 'Times New Roman'
    footer = section.footer.paragraphs[0]
    footer.alignment = 2
    footer.add_run('Nguyễn Hương Giang · 1771020234 | ')
    field = OxmlElement('w:fldSimple'); field.set(qn('w:instr'),'PAGE'); footer._p.append(field)
    for element in lx.fragment_fromstring(rendered, create_parent='div'):
        text = ''.join(element.itertext()).strip()
        if element.tag in ('h1','h2','h3'):
            if text.startswith('CHƯƠNG'):
                document.add_page_break()
            document.add_heading(text, level=int(element.tag[1]))
        elif element.tag == 'table':
            rows = element.findall('.//tr')
            table = document.add_table(rows=0,cols=len(rows[0]))
            table.style = 'Table Grid'
            for row in rows:
                cells = table.add_row().cells
                for cell, source_cell in zip(cells,row):
                    cell.text = ''.join(source_cell.itertext())
        elif element.tag == 'p' and element.find('img') is not None:
            image = source.parent / element.find('img').get('src')
            if image.exists():
                document.add_picture(str(image.resolve()),width=Cm(15.5))
        else:
            document.add_paragraph(text)
    document.save(str(source.with_suffix('.docx')))


def slides():
    from pptx import Presentation
    from pptx.util import Inches, Pt
    from pptx.dml.color import RGBColor
    from pptx.enum.shapes import MSO_SHAPE
    from PIL import Image
    source = OUT/'slides/slides.json'
    data = json.loads(source.read_text(encoding='utf-8'))
    presentation = Presentation()
    presentation.slide_width, presentation.slide_height = Inches(13.333), Inches(7.5)
    pages = []
    for i, item in enumerate(data,1):
        slide = presentation.slides.add_slide(presentation.slide_layouts[6])
        slide.background.fill.solid(); slide.background.fill.fore_color.rgb = RGBColor.from_string('F5F8FD')

        def text_box(text,x,y,w,h,size,color='123F69',bold=False):
            shape = slide.shapes.add_textbox(Inches(x),Inches(y),Inches(w),Inches(h))
            frame = shape.text_frame; frame.word_wrap=True
            for n,line in enumerate(text.split('\n')):
                p = frame.paragraphs[0] if n==0 else frame.add_paragraph()
                p.text = line; p.font.name='Arial'; p.font.size=Pt(size); p.font.bold=bold
                p.font.color.rgb=RGBColor.from_string(color)
                p.space_after=Pt(14)
            return shape

        bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE,Inches(.55),Inches(.6),Inches(.08),Inches(.32))
        bar.fill.solid(); bar.fill.fore_color.rgb=RGBColor.from_string('2468DD'); bar.line.fill.background()
        text_box(item['tag'],.8,.55,11,.4,13,'2468DD',True)
        text_box(item['title'],.75,1.08,11.85,1.1,30,bold=True)
        content_html = ''
        if item.get('image'):
            path = (source.parent/item['image']).resolve()
            with Image.open(path) as im: ratio=im.width/im.height
            width=min(11.8,4.65*ratio); height=width/ratio
            slide.shapes.add_picture(str(path),Inches((13.333-width)/2),Inches(2.15),width=Inches(width),height=Inches(height))
            content_html='<img src="'+html.escape(item['image'])+'">'
        else:
            for j, bullet in enumerate(item['body']):
                text_box('%02d'%(j+1),.85,2.4+j*.86,.7,.45,17,'2468DD',True)
                text_box(bullet,1.7,2.36+j*.86,10.6,.72,22,'243E56')
            content_html='<ol>'+''.join('<li>'+html.escape(b)+'</li>' for b in item['body'])+'</ol>'
        text_box('ĐATN · Nguyễn Hương Giang · 1771020234',.8,7.05,10,.25,10,'6B7F94')
        text_box('%02d / %02d'%(i,len(data)),11.5,7.01,1.2,.3,11,'6B7F94')
        slide.notes_slide.notes_text_frame.text = item['note']
        pages.append('<section><div class="tag">'+html.escape(item['tag'])+'</div><h1>'+html.escape(item['title'])+'</h1>'+content_html+'<footer>ĐATN · Nguyễn Hương Giang · 1771020234 <span>%02d / %02d</span></footer></section>'%(i,len(data)))
    presentation.save(str(source.parent/'bao-ve-datn.pptx'))
    css='''@page{size:13.333in 7.5in;margin:0}*{box-sizing:border-box}body{margin:0;background:#f5f8fd;color:#123f69;font:22px Arial}section{height:720px;width:1280px;padding:55px 75px;position:relative;break-after:page}.tag{font-size:15px;font-weight:bold;color:#2468dd;border-left:7px solid #2468dd;padding-left:16px;letter-spacing:1px}h1{font-size:38px;margin:25px 0 42px;line-height:1.15}li{padding:18px 0 18px 14px;line-height:1.3;color:#243e56}li::marker{color:#2468dd;font-weight:bold}ol{padding-left:40px}img{width:100%;height:440px;object-fit:contain}footer{position:absolute;bottom:25px;left:75px;right:75px;font-size:13px;color:#6b7f94}footer span{float:right}'''
    (source.parent/'bao-ve-datn.css').write_text(css,encoding='utf-8')
    (source.parent/'bao-ve-datn.html').write_text('<!doctype html><html lang="vi"><meta charset="utf-8"><title>Slide bảo vệ ĐATN</title><link rel="stylesheet" href="bao-ve-datn.css"><body>'+''.join(pages)+'</body></html>',encoding='utf-8')


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--stage',choices=['diagrams','documents'],default='documents')
    args=parser.parse_args()
    if args.stage=='diagrams': diagrams()
    else: report(); slides()
    print('Built',args.stage)
