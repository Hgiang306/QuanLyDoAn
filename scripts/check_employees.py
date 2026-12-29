import sys
sys.path.insert(0, '/mnt/d/Workspace/repo')
from application.database import db
from application.models.models import Employee

emps = db.session.query(Employee).all()
print('Total employees:', len(emps))
for e in emps:
    print(f"ID: {e.id} | Name: {e.name} | No: {e.employee_no} | Nick: {e.nick_name} | Location: {e.work_location}")

