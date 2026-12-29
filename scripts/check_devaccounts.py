import psycopg2

c = psycopg2.connect('postgresql://YOUR_DB_USER:YOUR_DB_PASSWORD@localhost:5432/devworkspacedb')
cur = c.cursor()
cur.execute("SELECT id, name, email, nick_name FROM employee WHERE email = 'hgiang3625@gmail.com'")
for r in cur.fetchall():
    print(r)
cur.close()
c.close()
