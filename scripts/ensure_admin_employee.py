import sys
import os
sys.path.insert(0, '/mnt/d/Workspace/repo')
os.environ['ENVIRONMENT'] = 'development'

from application.database import db
from application.models.models import Employee

admin_emp = db.session.query(Employee).filter(Employee.nick_name == 'admin').first()
if not admin_emp:
    admin_emp = Employee(
        name="Quản trị viên Hệ thống",
        name_for_search="quan tri vien he thong",
        nick_name="admin",
        employee_no="ADMIN01",
        description="Quản trị viên Hệ thống ĐATN",
        email="admin@mydev.local",
        work_location="Phòng Đào tạo / Khoa CNTT",
        tenant_id="default"
    )
    db.session.add(admin_emp)
    db.session.commit()
    print("Created Admin employee successfully!")
else:
    print("Admin employee already exists:", admin_emp.name)

