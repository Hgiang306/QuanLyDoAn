import psycopg2

conn = psycopg2.connect("postgresql://YOUR_DB_USER:YOUR_DB_PASSWORD@localhost:5432/devworkspacedb")
cur = conn.cursor()

cur.execute("""
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
    ORDER BY table_name;
""")
tables = [r[0] for r in cur.fetchall()]
print("Tables in public schema:")
for t in tables:
    cur.execute(f"SELECT count(*) FROM {t};")
    count = cur.fetchone()[0]
    print(f"  - {t}: {count} rows")

