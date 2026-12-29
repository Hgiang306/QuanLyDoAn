from sqlalchemy import (
    Column, String, Text, BigInteger, Boolean,
    ForeignKey, UniqueConstraint
)
from sqlalchemy.dialects.postgresql import UUID, JSONB

from application.server import app
from application.database import db
from application.database.model import CommonModel
from application.common.helpers import now_timestamp

class Tenant(db.Model):
    __tablename__ = 'tenant'
    id = db.Column(String(32), primary_key=True, index=True)
    tenant_name = db.Column(String(255))
    image = db.Column(Text())
    phone = db.Column(String(15))
    address = db.Column(Text())
    description = db.Column(String(100))
    business_line = db.Column(String(50))
    status = db.Column(String(50), index=True)
    extra_data = db.Column(JSONB())
    created_at = db.Column(BigInteger, index=True, default=now_timestamp)
    created_by = db.Column(UUID(as_uuid=True))
    created_by_name = db.Column(String())
    updated_at = db.Column(BigInteger)
    updated_by = db.Column(UUID(as_uuid=True))
    updated_by_name = db.Column(String())
    deleted = db.Column(Boolean, default=False)
    deleted_at = db.Column(BigInteger)
    deleted_by = db.Column(UUID(as_uuid=True))
    deleted_by_name = db.Column(String())


class TenantUserRelation(CommonModel):
    __tablename__ = 'tenant_user_relation'
    user_id = db.Column(UUID(as_uuid=True), ForeignKey('user.id', onupdate='CASCADE', ondelete='CASCADE'), index=True, nullable=False)
    tenant_id = db.Column(String(), ForeignKey("tenant.id", onupdate="RESTRICT", ondelete="RESTRICT"), index=True, nullable=False)
    avatar = db.Column(Text())
    phone = db.Column(String(20), index=True)
    email = db.Column(String(255), index=True)
    role = db.Column(String(50)) # admin/member
    status = db.Column(String(30), default='active', index=True) # active/locked/banned/deactive
    description = db.Column(Text())
    extra_data = db.Column(JSONB())
    __table_args__ = (UniqueConstraint('tenant_id', 'user_id', name='uq_tenant_user_relation_tenant_id_user_id'),)
