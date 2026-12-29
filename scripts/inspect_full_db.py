from application.server import app
from application.database import db
from application.models.model_manage import Project
from application.models.models import Task, Employee, Post, TaskWorkLog

print("=== PROJECTS ===")
projects = Project.query.limit(12).all()
for p in projects:
    print(f"ID={p.id}, Code={p.code}, Name={p.name}, Status={p.status}, Start={p.start_date}, End={p.end_date}")

print("\n=== EMPLOYEES ===")
employees = Employee.query.limit(10).all()
for e in employees:
    print(f"ID={e.id}, No={e.employee_no}, Name={e.name}, Email={e.email}, Phone={e.mobile_phone_number}")

print("\n=== TASKS (SAMPLE 10) ===")
tasks = Task.query.filter(~Task.code.like('TK-%')).limit(10).all()
for t in tasks:
    print(f"ID={t.id}, Code={t.code}, Name={t.name}, Status={t.status}, Priority={t.priority}, Start={t.start_time}, End={t.end_time}, Tags={t.tags}, Assignee={t.assignee_id}")

print("\n=== POSTS ===")
posts = Post.query.limit(5).all()
for post in posts:
    print(f"ID={post.id}, Title={post.title}, Created={post.created_at}")

print("\n=== TICKETS (Tasks starting with TK-) ===")
tickets = Task.query.filter(Task.code.like('TK-%')).all()
for tk in tickets:
    print(f"ID={tk.id}, Code={tk.code}, Name={tk.name}, Status={tk.status}, Created={tk.created_at}")

print("\n=== WORK LOGS (SAMPLE 5) ===")
logs = TaskWorkLog.query.limit(5).all()
for l in logs:
    print(f"ID={l.id}, TaskID={l.task_id}, Time={l.time_spent}, Content={l.content}")
