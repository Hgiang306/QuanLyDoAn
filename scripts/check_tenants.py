import psycopg2

conn = psycopg2.connect('postgresql://YOUR_DB_USER:YOUR_DB_PASSWORD@localhost:5432/devaccountsdb')
cur = conn.cursor()
cur.execute('SELECT column_name FROM information_schema.columns WHERE table_name=\'tenant\';')
print([r[0] for r in cur.fetchall()])
cur.execute('SELECT * FROM tenant;')
print(cur.fetchall())
cur.close()
conn.close()
