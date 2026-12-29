
from sqlalchemy import (
    Column, String, Integer, BigInteger,
    DateTime, Date, Boolean, FLOAT, Text,
    ForeignKey, UniqueConstraint
)
from sqlalchemy.orm import *
from sqlalchemy.dialects.postgresql import UUID, JSONB
from application.database import db
from application.database.model import CommonModel


class Scheduler(CommonModel):
    __tablename__ = "scheduler"
    title = db.Column(String(100), nullable=False)
    description = db.Column(String(255), nullable=True)
    schedule_interval = db.Column(String(20)) # None, @daily, @monthly, @yearly
    notify_url = db.Column(String(255)) # TRIGGER URL BY POST METHOD
    task_data = db.Column(JSONB()) # TRIGGER BODY DATA
    year = db.Column(Integer())
    month = db.Column(Integer())
    day = db.Column(Integer())
    hour = db.Column(Integer())
    minute = db.Column(Integer())
    timestamp = db.Column(BigInteger())

    tenant_id = db.Column(String(), ForeignKey("tenant.id", onupdate="RESTRICT", ondelete="RESTRICT"), nullable=False)

# {
#     "title": "Daily Report (1')",
#     "description": "Some description here",
#     "schedule_interval": "@daily",
#     "notify_url": "https://service.upgo.vn/api/email/send",
#     "task_data": {
#         "to": [
#             "hungnv.upstart@gmail.com",
#             "hungnv@upgo.vn",
#             "nhungnth@upgo.vn",
#             "hongnhungvananh@gmail.com",
#             "huekiet.chung@gmail.com",
#             "duchau.it.kma@gmail.com",
#             "cuongnc.coder@gmail.com"
#         ],
#         "message": "Hí hí...",
#         "body_html": "Hí hí...",
#         "subject": "[UPGO.vn][DAILY REPORT] 1' ĐI ANH/CHỊ/EM ƠI!"
#     },
#     "year": 2020,
#     "month": 11,
#     "day": 2,
#     "hour": 9,
#     "minute": 0,
#     "timestamp": 1604237030791,
#     "service_id": "crm",
#     "tenant_id": "upgovn"
# }