import sys
sys.path.insert(0, '/mnt/d/Workspace/repo')

from application.server import app, init_database
init_database(app)

from application.database import db
from application.models.models import Employee
from sqlalchemy import or_

user_email = 'gvhd@mydev.local'
filters = [Employee.email == user_email]
emp = db.session.query(Employee).filter(or_(*filters)).first()
print("Employee found:", emp)
if emp:
    print("Name:", emp.name, "Nick name:", emp.nick_name)

