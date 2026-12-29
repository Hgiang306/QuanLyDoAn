import sys
sys.path.insert(0, '/mnt/d/Workspace/repo')
from application.database import db
from application.models.model_manage import Project, ProjectEmployee
from application.models.models import Employee
from application.server import app

projs = db.session.query(Project).all()
print('Total projects:', len(projs))
for p in projs:
    print('Project:', p.id, p.name, p.code, 'author_id:', p.author_id, 'manager:', p.manager)
    for m in p.members:
        emp = db.session.query(Employee).get(m.employee_id) if m.employee_id else None
        print('  Member:', m.employee_id, emp.name if emp else None, m.role_name, m.role_code)

