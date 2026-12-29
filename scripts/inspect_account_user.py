import psycopg2
import json

conn = psycopg2.connect('postgresql://YOUR_DB_USER:YOUR_DB_PASSWORD@localhost:5432/devaccountsdb')
cur = conn.cursor()
cur.execute("SELECT column_name FROM information_schema.columns WHERE table_name='user' ORDER BY ordinal_position;")
cols = [r[0] for r in cur.fetchall()]
cur.execute("SELECT * FROM \"user\" WHERE email='hgiang3625@gmail.com';")
row = cur.fetchone()
print("User cols and values:")
for c, v in zip(cols, row):
    print(f"  {c}: {v}")

print("\nTenant user cols and values:")
cur.execute("SELECT column_name FROM information_schema.columns WHERE table_name='tenant_user' ORDER BY ordinal_position;")
tu_cols = [r[0] for r in cur.fetchall()]
cur.execute("SELECT * FROM tenant_user WHERE user_id='f6e1e417-8e79-41b3-b6b5-71d8e08e852c';")
tu_row = cur.fetchone()
for c, v in zip(tu_cols, tu_row):
    print(f"  {c}: {v}")

cur.close()
conn.close()

