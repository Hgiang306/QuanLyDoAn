import psycopg2
import uuid
import time
import requests

conn = psycopg2.connect('postgresql://YOUR_DB_USER:YOUR_DB_PASSWORD@localhost:5432/devaccountsdb')
cur = conn.cursor()

# Get password hash and salt from the working hgiang user
cur.execute("SELECT password, salt FROM \"user\" WHERE email='hgiang3625@gmail.com';")
pwd_hash, salt = cur.fetchone()
tenant_id = 'tn4808493573760087'
now_ms = int(time.time() * 1000)

users_to_add = [
    {
        'id': '88effa4c-1ff3-4f6f-a188-5f3496d4810b',
        'email': 'gvhd@mydev.local',
        'user_name': 'gvhd',
        'display_name': 'TS. Nguyễn Hoàng Nam (GVHD)',
        'phone': '0988000001',
        'role': 'user'
    },
    {
        'id': '97a827be-c7a9-4640-9035-8be14827b488',
        'email': 'sinhvien@mydev.local',
        'user_name': 'sinhvien',
        'display_name': 'Lê Văn Cường (Sinh viên)',
        'phone': '0988000002',
        'role': 'user'
    },
    {
        'id': '6e878437-d972-42ca-a8b8-b324badec1d5',
        'email': 'admin@mydev.local',
        'user_name': 'admin',
        'display_name': 'Quản trị viên Hệ thống (Admin)',
        'phone': '0988000003',
        'role': 'admin'
    }
]

for u in users_to_add:
    # Check if user already exists
    cur.execute("SELECT id FROM \"user\" WHERE email = %s OR user_name = %s;", (u['email'], u['user_name']))
    existing = cur.fetchone()
    if existing:
        u_id = existing[0]
        cur.execute("""
            UPDATE "user" 
            SET password = %s, salt = %s, active = true, deleted = false, last_login_tenant = %s
            WHERE id = %s;
        """, (pwd_hash, salt, tenant_id, u_id))
    else:
        u_id = u['id']
        cur.execute("""
            INSERT INTO "user" (
                id, created_at, updated_at, deleted, display_name, full_name, user_name,
                phone, email, password, salt, address_country, active, last_login_tenant
            ) VALUES (
                %s, %s, %s, false, %s, %s, %s,
                %s, %s, %s, %s, 'VN', true, %s
            );
        """, (
            u_id, now_ms, now_ms, u['display_name'], u['display_name'], u['user_name'],
            u['phone'], u['email'], pwd_hash, salt, tenant_id
        ))

    # Link to tenant_user
    cur.execute("SELECT id FROM tenant_user WHERE user_id = %s::uuid AND tenant_id = %s;", (u_id, tenant_id))
    tu_existing = cur.fetchone()
    if not tu_existing:
        tu_id = str(uuid.uuid4())
        cur.execute("""
            INSERT INTO tenant_user (
                id, created_at, updated_at, deleted, role, status, confirmed_at, user_id, tenant_id
            ) VALUES (
                %s, %s, %s, false, %s, 'active', %s, %s::uuid, %s
            );
        """, (tu_id, now_ms, now_ms, u['role'], now_ms, u_id, tenant_id))

conn.commit()
cur.close()
conn.close()
print("All users inserted into devaccountsdb!")

# Now test logging in each user via HTTP POST to Account
print("\n--- Testing logins on account.mydev.local (port 9999) ---")
test_credentials = [
    ("gvhd@mydev.local", "123456"),
    ("gvhd", "123456"),
    ("sinhvien@mydev.local", "123456"),
    ("sinhvien", "123456"),
    ("admin@mydev.local", "123456"),
    ("admin", "123456"),
    ("hgiang3625@gmail.com", "123456")
]

for username, pwd in test_credentials:
    res = requests.post("http://127.0.0.1:9999/login", json={"username": username, "password": pwd})
    status = res.status_code
    body = res.json() if status == 200 else res.text[:100]
    is_ok = status == 200 and 'id' in res.json()
    print(f"Login '{username}': {'SUCCESS (200)' if is_ok else 'FAILED (' + str(status) + ')'} -> {body.get('display_name') if is_ok else body}")

