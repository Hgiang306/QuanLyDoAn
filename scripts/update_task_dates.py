import psycopg2
from datetime import datetime

conn = psycopg2.connect('postgresql://YOUR_DB_USER:YOUR_DB_PASSWORD@localhost:5432/devworkspacedb')
cur = conn.cursor()

student_id = '57642cc1-8328-42eb-8135-f2d2b4b6a544'
student_name = 'Hương Giang'

schedule = {
    'DATNC-1': (datetime(2026, 3, 2, 8, 0), datetime(2026, 3, 8, 23, 59)),
    'DATNC-2': (datetime(2026, 3, 16, 8, 0), datetime(2026, 3, 22, 23, 59)),
    'DATNC-3': (datetime(2026, 3, 30, 8, 0), datetime(2026, 4, 5, 23, 59)),
    'DATNC-4': (datetime(2026, 4, 13, 8, 0), datetime(2026, 4, 19, 23, 59)),
    'DATNC-5': (datetime(2026, 4, 27, 8, 0), datetime(2026, 5, 3, 23, 59)),
    'DATNC-6': (datetime(2026, 5, 11, 8, 0), datetime(2026, 5, 17, 23, 59)),
}

for code, (start_dt, end_dt) in schedule.items():
    start_ts = int(start_dt.timestamp())
    end_ts = int(end_dt.timestamp())
    cur.execute("""
        UPDATE task 
        SET start_time = %s, end_time = %s, assignee_id = %s, assignee_name = %s
        WHERE code = %s;
    """, (start_ts, end_ts, student_id, student_name, code))
    print(f"Updated {code}: start={start_ts}, end={end_ts}")

conn.commit()
cur.close()
conn.close()
print("All tasks updated successfully!")

