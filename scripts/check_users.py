from application.database import db
from application.models.models import Employee

try:
    emps = db.session.query(Employee).all()
    print("=== EMPLOYEES in DB ===")
    for e in emps:
        print(f"ID: {e.id}, Name: {e.name}, Role: {e.nick_name}, Email: {e.email}, Code: {e.employee_no}")
except Exception as ex:
    print("Error querying Employee:", ex)
