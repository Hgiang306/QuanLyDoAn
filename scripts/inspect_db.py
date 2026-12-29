import psycopg2

conn = psycopg2.connect('postgresql://YOUR_DB_USER:YOUR_DB_PASSWORD@localhost:5432/devworkspacedb')
cur = conn.cursor()

cur.execute("SELECT id, name, email, nick_name FROM employee;")
for e in cur.fetchall():
    print(e)

cur.close()
conn.close()
