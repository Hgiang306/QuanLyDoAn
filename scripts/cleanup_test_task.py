import psycopg2

conn = psycopg2.connect('postgresql://YOUR_DB_USER:YOUR_DB_PASSWORD@localhost:5432/devworkspacedb')
cur = conn.cursor()
cur.execute("DELETE FROM task WHERE code = 'DATNC-7';")
conn.commit()
cur.close()
conn.close()
print("Cleaned up DATNC-7")

