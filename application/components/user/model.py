from sqlalchemy import (
    Column, String, Integer, DateTime, Date, Boolean, Text, ForeignKey, UniqueConstraint
)
#from sqlalchemy import *
from sqlalchemy.orm import *
from sqlalchemy.dialects.postgresql import UUID, JSONB

from application.database import db
from application.database.model import CommonModel
from application.components.currency.model import Currency


def default_user_config():
    data = {}
    return data

# workstations_users = db.Table('workstations_users',
#                        db.Column('user_id', UUID(as_uuid=True), db.ForeignKey('user.id', ondelete=None), primary_key=True),
#                        db.Column('workstation_id', UUID(as_uuid=True), db.ForeignKey('workstation.id', ondelete=None), primary_key=True))


class UserGroupRelation(CommonModel):
    __tablename__ = 'user_group_relation'
    user_id = db.Column(UUID(as_uuid=True), ForeignKey("user.id", onupdate="RESTRICT", ondelete="RESTRICT"), nullable=False)
    group_id = db.Column(UUID(as_uuid=True), ForeignKey("user_group.id", onupdate="RESTRICT", ondelete="RESTRICT"), nullable=False)
    role = db.Column(String(50)) # admin/member
    status = db.Column(String(30)) # active/deactive
    tenant_id = db.Column(String(), ForeignKey("tenant.id", onupdate="RESTRICT", ondelete="RESTRICT"), index=True, nullable=True)

class Role(CommonModel):
    __tablename__ = 'role'
    role_code = db.Column(String(20), index=True, nullable=False)
    role_name = db.Column(String(100), nullable=False)
    description = db.Column(String(255))
    permissions = db.relationship("Permission", order_by="Permission.id", cascade="all")
    tenant_id = db.Column(String(), ForeignKey("tenant.id", onupdate="RESTRICT", ondelete="RESTRICT"), index=True, nullable=False)

class User(CommonModel):
    __tablename__ = 'user'
    display_name = db.Column(String(255), nullable=True)
    phone = db.Column(String(50), index=True, nullable=True)
    email = db.Column(String(100), index=True, nullable=True)
    role = db.Column(db.String())
    birthday = db.Column(DateTime())
    gender = db.Column(db.String(20))
    avatar_url = db.Column(db.String(255))
    department = db.Column(String(50), nullable=True)
    signature = db.Column(Text(), nullable=True)
    address_street = db.Column(String(150), nullable=True)
    address_city = db.Column(String(100), nullable=True)
    address_state = db.Column(String(100), nullable=True)
    address_country = db.Column(String(25), nullable=True)
    address_postalcode = db.Column(String(10), nullable=True)
    tz = db.Column(String(30), nullable=True)
    theme = db.Column(String(100), nullable=True)
    language = db.Column(String(36), nullable=True)
    time_zone = db.Column(String(200), nullable=True)
    config_data = db.Column(JSONB(), default=default_user_config)
    currency_id = db.Column(UUID(as_uuid=True), ForeignKey('currency.id'), nullable=True)
    currency = db.relationship("Currency")
    user_groups = db.relationship("UserGroup", secondary="user_group_relation")

    def __repr__(self):
        """ Show user object info. """
        return '<User: {}>'.format(self.id)

    
class Permission(CommonModel):
    __tablename__ = 'permission'
    role_id = db.Column(UUID(as_uuid=True), ForeignKey('role.id'), nullable=True)
    subject = db.Column(String,index=True)
    permission = db.Column(String)
    value = db.Column(Boolean, default=False)
    tenant_id = db.Column(String(), ForeignKey("tenant.id", onupdate="RESTRICT", ondelete="RESTRICT"), index=True, nullable=False)
    __table_args__ = (UniqueConstraint('role_id', 'subject', 'permission', name='uq_permission_role_subject_permission'),)


class UserGroup(CommonModel):
    __tablename__ = 'user_group'
    group_name = db.Column(String(100), nullable=False)
    members = db.relationship("User", secondary="user_group_relation")
    parent_id = db.Column(UUID(as_uuid=True), ForeignKey("user_group.id", onupdate="CASCADE", ondelete="CASCADE"), index=True, nullable=True)
    tenant_id = db.Column(String(), ForeignKey("tenant.id", onupdate="RESTRICT", ondelete="RESTRICT"), index=True, nullable=False)
