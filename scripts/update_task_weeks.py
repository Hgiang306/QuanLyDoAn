import sys
sys.path.insert(0, '/mnt/d/Workspace/repo')
from application.database import db
from application.models.models import Task

tasks = db.session.query(Task).all()
week_map = {
    "DATNC-1": 1,
    "DATNC-2": 3,
    "DATNC-3": 5,
    "DATNC-4": 7,
    "DATNC-5": 9,
    "DATNC-6": 11,
    "DATNC-7": 2
}
for t in tasks:
    w = week_map.get(t.code, 1)
    t.component_name = f"Tuần {w}"
    t.ordinal = w * 10
    t.tags = {"week": w}
    print(f"Task {t.code}: assigned Tuần {w}")

db.session.commit()
print("All tasks updated successfully with week info!")
