import psycopg2

conn = psycopg2.connect("postgresql://YOUR_DB_USER:YOUR_DB_PASSWORD@localhost:5432/postgres")
cur = conn.cursor()

cur.execute("SELECT datname FROM pg_database WHERE datistemplate = false;")
dbs = [r[0] for r in cur.fetchall()]
print("Databases:", dbs)

for db in dbs:
    try:
        c = psycopg2.connect(f"postgresql://YOUR_DB_USER:YOUR_DB_PASSWORD@localhost:5432/{db}")
        cr = c.cursor()
        cr.execute("SELECT count(*) FROM information_schema.tables WHERE table_name = 'task';")
        if cr.fetchone()[0] > 0:
            cr.execute("SELECT count(*) FROM task;")
            cnt = cr.fetchone()[0]
            print(f"DB {db} has task table with {cnt} rows!")
            if cnt > 0:
                cr.execute("SELECT code, name FROM task LIMIT 3;")
                print("  Sample tasks:", cr.fetchall())
        cr.execute("SELECT count(*) FROM information_schema.tables WHERE table_name = 'project';")
        if cr.fetchone()[0] > 0:
            cr.execute("SELECT count(*) FROM project;")
            print(f"DB {db} has project table with {cr.fetchone()[0]} rows!")
    except Exception as e:
        print(f"Error checking {db}: {e}")

