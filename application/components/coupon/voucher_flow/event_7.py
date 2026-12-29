from application.components.ranking.view import log_ranking_sale_transaction
import random
import string
import requests
import copy
import uuid
from datetime import datetime
import sqlalchemy
from sqlalchemy import or_, and_, func
from sqlalchemy.sql.expression import cast
from gatco_restapi.helpers import to_dict
from gatco.response import json, text, html
from application.extensions import auth, apimanager
from application.server import app
from application.database import db
# import common
from application.common.constants import ERROR_CODE, ERROR_MSG, PAYMENT_METHOD_TYPE, PAYMENT_STATUS, SALESORDER_STATUS, STATUS_CODE, promotion_combine, promotion_status
from application.common.helpers import now_timestamp, convert_phone_number, generate_coupon, phone_detector,\
    prepare_data, convert_gender, get_datetime_timezone, validate_phone
from application.components.base.view import get_contact_code_length, get_contact_code_prefix,\
    allow_promotion_by_contact_info
from application.components.base import verify_access, get_current_tenant, pre_filter_by_tenant
# import model
from application.components import Contact, Coupon, CouponLog, RankingLog, Promotion,\
    Workstation, Tenant, Salesorder, SalesorderItems, Item, PaymentMethod, SalesorderPaymentMethod
# import view
from application.components.tenant.view import get_tenant_info
from application.components.contact.view import calculate_ranking_score



def format_save_used_voucher(data):
    timestamp = now_timestamp()
    if data.get("timestamp") is not None:
        try:
            timestamp = int(data.get("timestamp"))
        except:
            pass

    order_info = data.get('salesorder_info')
    salesorder = copy.deepcopy(order_info)
    salesorder['id'] = order_info.get('salesorder_id')
    salesorder['salesorder_id'] = order_info.get('salesorder_id')
    salesorder['salesorder_exid'] = order_info.get('salesorder_id')
    if salesorder.get('order_time') is None:
        salesorder['order_time'] = timestamp

    return salesorder



def save_used_voucher_v2(data):
    salesorder = format_save_used_voucher(data)

    print ('..... AFTER FORMAT ', salesorder)

    tenant_id = salesorder.get('tenant_id', None)
    salesorder_id = salesorder.get('salesorder_id', None)
    salesorder_exid = salesorder.get('salesorder_exid', None)
    if salesorder_id is None or tenant_id is None:
        return {
            'error_code': 'ORDER_UNKNOWN',
            'error_message': 'Thông tin đơn không xác định'
        }

    now = now_timestamp()
    coupon_code = salesorder.get('coupon_code')
    contact_code_prefix = get_contact_code_prefix(tenant_id) if get_contact_code_prefix(tenant_id) is not None else ""
    contact_id = salesorder.get('contact_id')
    print ("COUPON CODE ", coupon_code)
    # print ("contact_code_prefix ", contact_code_prefix)
    contact = None
    if contact_id is not None:
        if contact_code_prefix is not None and contact_code_prefix != "" and str(contact_id).startswith(contact_code_prefix) == True:
            try:
                # CONTACT ID IS CONTACT NO
                contact_no = int(contact_id[len(contact_code_prefix):])
                contact = Contact.query.filter(and_(Contact.tenant_id == tenant_id,\
                                                    Contact.contact_no == int(contact_no))).first()
            except:
                # CONTACT ID IS CONTACT PHONE
                contact_phone = contact_id[len(contact_code_prefix):]
                if phone_detector(contact_phone) == True:
                    contact = Contact.query.filter(and_(Contact.tenant_id == tenant_id,\
                                                    Contact.phone ==  convert_phone_number(contact_phone) )).first()

        elif validate_phone(contact_id) == True:
            contact = Contact.query.filter(and_(Contact.tenant_id == tenant_id,\
                                                Contact.phone == convert_phone_number(contact_id))).first()
        else:
            contact = db.session.query(Contact).filter(Contact.id == contact_id).first()

    # print ("CONTACT INFO ", to_dict(contact))
    if contact is None:
        # CHECK CONTACT INFO FROM VOUCHER
        if coupon_code is not None:
            coupon_code = str(coupon_code).upper()
            voucher_splits = coupon_code.split(",")
            for voucher in voucher_splits:
                if contact is None:
                    voucher_info = Coupon.query.filter(and_(Coupon.tenant_id == tenant_id,\
                                                            Coupon.coupon_code == voucher,\
                                                            Coupon.status == promotion_status['active'],\
                                                            Coupon.coupon_start_at <= now,\
                                                            or_(Coupon.coupon_expire_at == None,\
                                                                Coupon.coupon_expire_at >= now))).first()

                    if voucher_info is not None and voucher_info.contact_id is not None:
                        contact = db.session.query(Contact).filter(Contact.id == voucher_info.contact_id).first()
                        # contact = Contact.query.get(voucher_info.contact_id)

    # CHECK SALESORDER EXIST
    exist_salesorder = Salesorder.query.filter(and_(Salesorder.tenant_id == tenant_id,\
        Salesorder.salesorder_exid == salesorder_id)).first()

    if exist_salesorder is not None:
        return {
            'error_code': 'ORDER_EXIST',
            'error_message': 'Đơn hàng đã tồn tại'
        }

    # SAVE SALESORDER INFO
    new_salesorder = Salesorder()
    try:
        new_salesorder.id = uuid.UUID(salesorder.get('id'))
    except:
        pass
    new_salesorder.tenant_id = tenant_id
    new_salesorder.salesorder_exid = salesorder_id
    new_salesorder.salesorder_no = salesorder.get('salesorder_no')
    new_salesorder.order_time = salesorder.get('order_time')
    order_time_obj = get_datetime_timezone(salesorder.get('order_time'))
    new_salesorder.order_year = order_time_obj.year
    new_salesorder.order_month = order_time_obj.month
    new_salesorder.order_day = order_time_obj.day
    new_salesorder.order_hour = order_time_obj.hour
    new_salesorder.order_minute = order_time_obj.minute
    new_salesorder.order_day_of_week = order_time_obj.weekday()

    if contact is not None:
        new_salesorder.contact_id = contact.id
        new_salesorder.contact_name = contact.contact_name
        new_salesorder.contact_phone = contact.phone
        new_salesorder.contact_email = contact.email

    new_salesorder.tenant_id = tenant_id

    new_salesorder.net_amount = float(salesorder.get('net_amount'))
    new_salesorder.amount = float(salesorder.get('amount'))
    new_salesorder.discount_amount = salesorder.get('discount_amount')
    new_salesorder.voucher_discount_amount = salesorder.get('voucher_discount_amount')

    new_salesorder.vat_amount = salesorder.get('vat_amount')

    new_salesorder.is_delivery = salesorder.get('is_delivery')
    new_salesorder.delivery_info = salesorder.get('delivery_info')
    if new_salesorder.is_delivery == True:
        delivery_info = salesorder.get('delivery_info')
        if delivery_info is not None:
            delivery_fee = delivery_info.get('fee') if delivery_info.get('fee') is not None else 0
            delivery_discount = delivery_info.get('delivery_discount') if delivery_info.get('delivery_discount') is not None else 0
            new_salesorder.delivery_fee = delivery_fee
            new_salesorder.delivery_discount = delivery_discount

    new_salesorder.payment_status = PAYMENT_STATUS.PAID
    new_salesorder.payment_info = salesorder.get('payment_info')
    new_salesorder.salesorder_status = SALESORDER_STATUS.COMPLETED

    # WORKSTATION
    if salesorder.get('workstation_id') is not None:
        workstation_id = salesorder.get('workstation_id')
        
        # CHECK EXISTS WORKSTATION
        workstation = db.session.query(Workstation).get(salesorder.get('workstation_id'))
        if workstation is None:
            workstation = Workstation()
            workstation.tenant_id = tenant_id
            workstation.id = salesorder.get('workstation_id')
            workstation.workstation_name = salesorder.get('workstation_name')
            workstation.active = True
            db.session.add(workstation)
            db.session.flush()

        if workstation is not None:
            new_salesorder.workstation_id = workstation.id
            new_salesorder.workstation_name = salesorder.get('workstation_name')\
                if salesorder.get('workstation_name') is not None else workstation.workstation_name

    new_salesorder.items = []
    if isinstance(salesorder.get('items'), list):
        for item in salesorder.get('items'):
            # FIND ITEM IN CRM SYSTEM
            current_item = Item.query.filter(and_(Item.tenant_id == tenant_id,\
                                                  Item.item_no == item.get("item_no").upper(),\
                                                  Item.active == True)).first()
            if current_item is not None:
                new_salesorder_item = SalesorderItems()
                new_salesorder_item.item_id = current_item.id
                new_salesorder_item.item_no = item.get('item_no')
                new_salesorder_item.item_name = item.get('item_name')
                new_salesorder_item.list_price = float(item.get('list_price')) if item.get('list_price') is not None else 0
                new_salesorder_item.quantity = float(item.get('quantity'))
                new_salesorder_item.net_amount = float(item.get('list_price')) * float(item.get('quantity'))
                new_salesorder_item.discount_amount = float(item.get('discount_amount')) if item.get('discount_amount') is not None else 0
                new_salesorder_item.voucher_discount_amount = float(item.get('voucher_discount_amount', 0)) if item.get('voucher_discount_amount') is not None else 0
                new_salesorder_item.vat = item.get('vat')
                new_salesorder_item.vat_amount = item.get('vat_amount')
                new_salesorder_item.amount = new_salesorder_item.net_amount - (new_salesorder_item.discount_amount + new_salesorder_item.voucher_discount_amount)
                new_salesorder_item.description = item.get('note')
                new_salesorder_item.tenant_id = tenant_id
                new_salesorder.items.append(new_salesorder_item)
            else:
                new_item = Item()
                new_item.item_exid = item.get('item_id')
                new_item.item_name = item.get('item_name')
                new_item.item_no = item.get('item_no')
                new_item.list_price = float(item.get('list_price', 0))
                new_item.tenant_id = tenant_id
                db.session.add(new_item)
                db.session.flush()

                new_salesorder_item = SalesorderItems()
                new_salesorder_item.item_id = new_item.id
                new_salesorder_item.item_no = item.get('item_no')
                new_salesorder_item.item_name = item.get('item_name')
                new_salesorder_item.list_price = float(item.get('list_price')) if item.get('list_price') is not None else 0
                new_salesorder_item.quantity = float(item.get('quantity'))
                new_salesorder_item.net_amount = float(item.get('list_price')) * float(item.get('quantity'))
                new_salesorder_item.discount_amount = float(item.get('discount_amount')) if item.get('discount_amount') is not None else 0
                new_salesorder_item.voucher_discount_amount = float(item.get('voucher_discount_amount', 0))
                new_salesorder_item.vat = item.get('vat')
                new_salesorder_item.vat_amount = item.get('vat_amount')
                new_salesorder_item.amount = new_salesorder_item.net_amount - (new_salesorder_item.discount_amount + new_salesorder_item.voucher_discount_amount)
                new_salesorder_item.description = item.get('note')
                new_salesorder_item.tenant_id = tenant_id
                new_salesorder.items.append(new_salesorder_item)

    db.session.add(new_salesorder)
    db.session.commit()

    if isinstance(salesorder.get('payment_info'), list):
        for payment in salesorder.get('payment_info'):
            payment_method_info = db.session.query(PaymentMethod).filter(and_(\
                PaymentMethod.tenant_id == tenant_id,\
                PaymentMethod.payment_method_no == payment.get('payment_method_id'))).first()
            if payment_method_info is None:
                payment_method_info = PaymentMethod()
                payment_method_info.tenant_id = tenant_id
                payment_method_info.payment_method_no = payment.get('payment_method_id')
                payment_method_info.payment_method_name = payment.get('payment_method_name')
                payment_method_info.payment_method_type = payment.get('payment_method_type')
                db.session.add(payment_method_info)
                db.session.flush()

            new_salesorder_payment = SalesorderPaymentMethod()
            new_salesorder_payment.salesorder_id = new_salesorder.id
            new_salesorder_payment.payment_method_id = payment_method_info.id
            new_salesorder_payment.amount = payment.get('amount')
            db.session.add(new_salesorder_payment)
            db.session.flush()

    db.session.commit()
    
    salesorder_id = str(new_salesorder.id)
    salesorder['id'] = salesorder_id

    if salesorder_id is not None:
        # FIND CHECKING VOUCHER
        exist_conpon_logs = db.session.query(CouponLog).filter(and_(CouponLog.tenant_id == tenant_id,\
            CouponLog.salesorder_id == salesorder_exid, CouponLog.log_type == 'verify')).with_for_update().all()

        # MARK VOUCHER IS USED
        for coupon_log in exist_conpon_logs:
            coupon_log.log_type = "completed"
            db.session.add(coupon_log)
            db.session.flush()
            # FIND PROMOTION
            promotion = Promotion.query.filter(and_(Promotion.tenant_id == tenant_id,\
                Promotion.id == coupon_log.promotion_id)).first()
            # FIND COUPON
            exist_coupon = db.session.query(Coupon).filter(and_(Coupon.tenant_id == tenant_id,\
                Coupon.coupon_code == coupon_log.coupon_code, Coupon.promotion_id == promotion.id)).with_for_update().first()

            if exist_coupon is not None:
                exist_coupon.used_at = now
                exist_coupon.promotion_id = promotion.id
                exist_coupon.promotion_name = promotion.promotion_name
                exist_coupon.salesorder_id = salesorder.get('id')
                exist_coupon.salesorder_exid = salesorder_exid
                exist_coupon.salesorder_no = salesorder.get('salesorder_no')
                exist_coupon.status = promotion_status['used']
                if contact is not None:
                    exist_coupon.contact_id = contact.id
                    exist_coupon.contact_no = contact.contact_no
                    exist_coupon.contact_name = contact.contact_name
                    exist_coupon.contact_phone = contact.phone

                db.session.add(exist_coupon)
                db.session.flush()

            else:
                # CREATE NEW COUPON
                new_coupon = Coupon()
                new_coupon.promotion_id = promotion.id
                new_coupon.promotion_name = promotion.promotion_name
                if contact is not None:
                    new_coupon.contact_id = contact.id
                    new_coupon.contact_no = contact.contact_no
                    new_coupon.contact_name = contact.contact_name

                new_coupon.salesorder_id = salesorder.get('id')
                new_coupon.salesorder_exid = salesorder_exid
                new_coupon.salesorder_no = salesorder.get('salesorder_no')
                new_coupon.coupon_type = None
                new_coupon.coupon_code = coupon_log.coupon_code if coupon_log.coupon_code is not None else generate_coupon(16)
                new_coupon.use_times = 1
                new_coupon.used_at = now
                new_coupon.status = promotion_status['used']
                # SET COUPON LIFE TIME
                new_coupon.coupon_start_at = now
                new_coupon.coupon_expire_at = now
                new_coupon.tenant_id = tenant_id
                new_coupon.workstation_id = salesorder.get('workstation_id', None)
                db.session.add(new_coupon)
                db.session.flush()

        db.session.commit()
    
    if contact is not None:
        # SAVE SCORE FOR CONTACT
        save_contact_score(tenant_id, salesorder, to_dict(contact))

    return {
        'success': True
    }



#
# contact_info: id: uuid, contact_name: string
# V2
def save_contact_score(tenant_id, salesorder, contact_info):
    print ("==========save contact score============")
    print ('tenant_id ', tenant_id)
    print ('contact_info ', contact_info)
    if tenant_id is None or contact_info is None:
        return

    result = log_ranking_sale_transaction(tenant_id, contact_info, salesorder)
    print("log_ranking_sale_transaction ", result)
    # effect_score = calculate_ranking_score(contact_info, salesorder)

    # return effect_score
