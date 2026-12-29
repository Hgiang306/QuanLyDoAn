from sqlalchemy import (
     String, Integer, BigInteger
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import *
from application.database import db
from application.database.model import CommonModel
from application.common.helpers import now_timestamp


class Coupon(CommonModel):
    __tablename__ = 'coupon'
    coupon_code = db.Column(String(50), index=True, unique=True)  # AA0001KM1, GAH3MJS9
    coupon_start_at = db.Column(BigInteger, nullable=False)
    coupon_expire_at = db.Column(BigInteger, nullable=True)
    coupon_type = db.Column(String(10), default=None) # value,...
    # tenant_id = db.Column(String(10))

    # thoi gian suw dung
    use_times = db.Column(Integer(), default=1)
    used_at = db.Column(BigInteger)

    # gia tri giam - fix tien hay %
    reduced_value =  db.Column(String(50))
    # donvi giam =- VND hay %
    reduced_units =  db.Column(Integer(), default=1)
    # gia tri toi da.
    maximum_value =  db.Column(String(50))
    # Ma don hang.
    order_id = db.Column(String(50), index=True, unique=True)

    # Thoi gian Huy
    cancellation_period = db.Column(BigInteger, nullable=True)

    # Ly do Huy
    cancellation_reason = db.Column(String(512))
    # trang thai
    status = db.Column(String(50), index=True) # active, used, canceled, notified, scanning, log

    

# class CouponLog(CommonModel):
#     __tablename__ = 'coupon_log'
#     timestamp = db.Column(BigInteger, default=now_timestamp)
#     log_type = db.Column(String(30), index=True)  # verify
#     coupon_id = db.Column(String(255), index = True)
#     coupon_code = db.Column(String(30))
#     salesorder_id = db.Column(String(128), index=True)
#     contact_id = db.Column(String(255), index =True)
#     promotion_id = db.Column(String(255), index = True)
#     promotion_name = db.Column(String(255))
#     promotion_type = db.Column(String(30)) # default, base_score, base_rank,...
#     discount_amount = db.Column(FLOAT(25,8), default=0)
#     log_data = db.Column(JSONB())
#     extra_data = db.Column(JSONB())
#     workstation_id = db.Column(String(255), index =True)
#     tenant_id = db.Column(String(), ForeignKey("tenant.id", onupdate="RESTRICT", ondelete="RESTRICT"), nullable=False)
