import sys
sys.path.insert(0, '/mnt/d/Workspace/repo')
from application.database import db
from application.models.model_manage import Project, ProjectEmployee

proj = db.session.query(Project).get('d259651e-1914-4995-b7f1-e0f639facc35')
if proj:
    proj.author_id = '496c6217-1ebc-411d-b6cd-bdfcc28f26b1' # TS. Nguyen Hoang Nam
    proj.manager = 'TS. Nguyễn Hoàng Nam'
    proj.code = 'DATN-CNTT-01'
    proj.name = 'Xây dựng Hệ thống Quản lý và Theo dõi Đồ án Tốt nghiệp (ĐATN Tracker)'
    
    # Check ProjectEmployee for GVHD
    pe_gv = db.session.query(ProjectEmployee).filter_by(project_id=proj.id, employee_id='496c6217-1ebc-411d-b6cd-bdfcc28f26b1').first()
    if not pe_gv:
        pe_gv = ProjectEmployee(
            project_id=proj.id,
            employee_id='496c6217-1ebc-411d-b6cd-bdfcc28f26b1',
            role_name='Giảng viên hướng dẫn',
            role_code='lecturer',
            tenant_id='default'
        )
        db.session.add(pe_gv)
        
    # Check ProjectEmployee for Sinh vien
    pe_sv1 = db.session.query(ProjectEmployee).filter_by(project_id=proj.id, employee_id='57642cc1-8328-42eb-8135-f2d2b4b6a544').first()
    if not pe_sv1:
        pe_sv1 = ProjectEmployee(
            project_id=proj.id,
            employee_id='57642cc1-8328-42eb-8135-f2d2b4b6a544',
            role_name='Sinh viên thực hiện',
            role_code='student',
            tenant_id='default'
        )
        db.session.add(pe_sv1)

    db.session.commit()
    print("Project 1 updated successfully with GVHD and Student!")

