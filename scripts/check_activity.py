import psycopg2

conn = psycopg2.connect("postgresql://YOUR_DB_USER:YOUR_DB_PASSWORD@localhost:5432/postgres")
cur = conn.cursor()

cur.execute("""
    SELECT pid, datname, usename, client_port, application_name, state
    FROM pg_stat_activity
    WHERE client_port IS NOT NULL;
""")
rows = cur.fetchall()
for r in rows:
    print(r)

