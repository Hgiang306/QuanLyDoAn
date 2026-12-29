from sqlalchemy import (
    Column, String, Integer, BigInteger,
    Date, Boolean, Text, 
    ForeignKey
)
from sqlalchemy.dialects.postgresql import JSONB

from application.database import db
from application.database.model import CommonModel

class Configuration(CommonModel):
    __tablename__ = 'configuration'
    active_sms = db.Column(Boolean(), default=True)
    sms_data = db.Column(JSONB())
    active_call_center = db.Column(Boolean(), default=True)
    call_center_data = db.Column(JSONB())
    pos_data = db.Column(JSONB())
    data = db.Column(JSONB())
    score_notify_message = db.Column(Text())
    voucher_notify_message = db.Column(Text())
    ranking_notify_message = db.Column(Text())
    # tenant_id = db.Column(String(), ForeignKey("tenant.id", onupdate="CASCADE", ondelete="RESTRICT"), nullable=False)


class ConnectionApp(CommonModel):
    __tablename__ = 'connection_app'
    app_id = db.Column(String(16), unique=True, nullable=False)
    app_name = db.Column(String(100))
    secret_key = db.Column(String(128), nullable=False)
    type = db.Column(String(20)) # wekhook, call-api
    scope = db.Column(JSONB())
    permission = db.Column(JSONB())
    tenant_id = db.Column(String(24))
    tenant_name = db.Column(String(100))
    expired_at = db.Column(BigInteger)
    # tenant_id = db.Column(String(), ForeignKey("tenant.id", onupdate="CASCADE", ondelete="RESTRICT"), nullable=False)



class KeyStore(CommonModel):
    __tablename__ = 'key_store'
    key = db.Column(String(128), index=True)
    target = db.Column(String(100))
    target_info = db.Column(JSONB())
    # tenant_id = db.Column(String(), ForeignKey("tenant.id", onupdate="CASCADE", ondelete="RESTRICT"), nullable=False)


# FROM KEY => INFO OF SUBJECT
