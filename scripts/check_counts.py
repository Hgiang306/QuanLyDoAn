import psycopg2

conn = psycopg2.connect("postgresql://YOUR_DB_USER:YOUR_DB_PASSWORD@localhost:5432/devworkspacedb")
cur = conn.cursor()

cur.execute("SELECT count(*) FROM project;")
print("Projects count:", cur.fetchone()[0])

cur.execute("SELECT count(*) FROM employee;")
print("Employees count:", cur.fetchone()[0])

cur.execute("SELECT count(*) FROM post;")
print("Posts count:", cur.fetchone()[0])

cur.execute("SELECT status, count(*) FROM task GROUP BY status;")
print("Tasks by status:", cur.fetchall())

cur.execute("SELECT count(*) FROM task WHERE code LIKE 'TK%';")
print("Tickets in task:", cur.fetchone()[0])

cur.execute("SELECT count(*) FROM task_work_log;")
print("Worklogs count:", cur.fetchone()[0])

# Check supervisor in employee
cur.execute("SELECT id, employee_no, name, email FROM employee WHERE employee_no LIKE 'GV%';")
print("Supervisors:", cur.fetchall())

