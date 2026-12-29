import psycopg2

conn = psycopg2.connect('postgresql://YOUR_DB_USER:YOUR_DB_PASSWORD@localhost:5432/devaccountsdb')
cur = conn.cursor()
cur.execute('SELECT id, user_name, email, phone, display_name, active, password FROM "user";')
rows = cur.fetchall()
print(f"Total users in devaccountsdb: {len(rows)}")
for r in rows:
    print("User:", r[0], r[1], r[2], r[3], r[4], r[5], "hash:", r[6][:25] if r[6] else None)

cur.execute('SELECT user_id, tenant_id FROM tenant_user;')
t_users = cur.fetchall()
print("\nTenant users:")
for tu in t_users:
    print(tu)

cur.close()
conn.close()

