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
from application.common.constants import ERROR_CODE, ERROR_MSG, STATUS_CODE, promotion_combine, promotion_status
from application.common.helpers import now_timestamp, convert_phone_number, phone_detector,\
    prepare_data, convert_gender
from application.components.base.view import get_contact_code_length, get_contact_code_prefix,\
    allow_promotion_by_contact_info
from application.components.base import verify_access, get_current_tenant, pre_filter_by_tenant
# import model
from application.components import Contact, Coupon, CouponLog, RankingLog, Promotion,\
   Tenant, Salesorder, SalesorderItems, Item
# import view
from application.components.tenant.view import get_tenant_info
from application.components.contact.view import calculate_ranking_score, separate_birthday_object
from application.components.ranking.view import get_contact_rank
from application.components.promotion.view import get_valid_promotion, get_available_promotions,\
    get_promotions_by_contact_code
from application.components.promotion.api_v1 import v1_handle_promotions


def format_data_verify(salesorder, input_type=None):
    if input_type == None:
        return {
            "format": copy.deepcopy(salesorder),
            "original": copy.deepcopy(salesorder)
        }
    return None


async def v1_verify_coupon_code(request, data):

    convert_obj = format_data_verify(data)
    original_salesorder = convert_obj.get('original')
    salesorder = convert_obj.get('format')

    print (">>>>>>>>>> ", salesorder)

    salesorder_id = salesorder.get('salesorder_id', None)
    if salesorder_id is None:
        return {
            'error_code': 'ORDER_UNKNOWN',
            'error_message': 'Thông tin đơn không xác định'
        }

    tenant_info = get_tenant_info(salesorder.get('tenant_id', None))
    if tenant_info is None:
        return {
            'error_code': 'UNKNOWN_RECOURCE',
            'error_message': 'Thông tin request không xác định'
        }
    tenant_id = tenant_info.get('id')
    # DELETE PREVIOUS COUPON LOGS
    delete_previous_verify_log(tenant_id, salesorder)

    workstation_id = salesorder.get('workstation_id', None)
    pos_id = salesorder.get('pos_id', None)
    is_delivery = salesorder.get('is_delivery')
    payment_method = salesorder.get('payment_method')

    contact_code_prefix = get_contact_code_prefix(tenant_id) if get_contact_code_prefix(tenant_id) is not None else ""
    contact = None

    coupon_code = salesorder.get('coupon_code')
    code_list = coupon_code.split(',')

    result = copy.deepcopy(data)

    applied_promotions = []
    code_type = None
    picked_promotion = False
    for code in code_list:
        code = code.strip()
        code_paths = seperate_coupon_code(tenant_id, code)
        if code_paths is None:
            continue

        coupon_code = code_paths['code']
        tail = code_paths['tail']

        include_contact_code = False
        if coupon_code.startswith(contact_code_prefix) == True:
            try:
                int(coupon_code[len(contact_code_prefix):])
                include_contact_code = True
            except:
                include_contact_code = False

        # CASE 1: EXPECT A PHONE
        code_to_phone = convert_phone_number(code, "+84")
        if phone_detector(code_to_phone) is not None:
            code_type = "phone"
            print("CASE IS PHONE ", code_to_phone)
            phone = convert_phone_number(code_to_phone, "0")
            if contact is None:
                contact = Contact.query.filter(Contact.phone == phone).first()
                contact = to_dict(contact)

            if allow_promotion_by_contact_info() == True:
                promotions_of_contact = get_promotions_by_contact_code(tenant_id, contact)
                #
                # CONCIDER CASE CUSTOMER HAVE MORE THAN ONE VOUCHER
                # SELECTED FIRST VOUCHER IS NOT SUIT WITH CONDITION OF PROMOTION -> SAVE SCORE
                #
                applied_promotions = [promotions_of_contact[0]] if (promotions_of_contact is not None
                                                                    and isinstance(promotions_of_contact, list) and len(promotions_of_contact) > 0) else []

        elif include_contact_code == True and (tail is None or tail == ""):
            print("CASE CONTACT NO ONLY ", code_to_phone)
            code_type = "contact_no"
            if contact is None:
                contact = Contact.query.filter(and_(Contact.tenant_id == tenant_id,\
                    cast(Contact.contact_no, sqlalchemy.Integer) == int(coupon_code[len(contact_code_prefix):]))).first()

            if contact is not None:
                contact = to_dict(contact)
                print (allow_promotion_by_contact_info())
                if allow_promotion_by_contact_info() == True:
                    promotions_of_contact = get_promotions_by_contact_code(tenant_id, contact)
                    # CONCIDER CASE CUSTOMER HAVE MORE THAN ONE VOUCHER
                    # SELECTED FIRST VOUCHER IS NOT SUIT WITH CONDITION OF PROMOTION -> SAVE SCORE
                    applied_promotions = [promotions_of_contact[0]] if (promotions_of_contact is not None
                                                                        and isinstance(promotions_of_contact, list) and len(promotions_of_contact) > 0) else []

        # CASE 2: EXPECT A CONTACT CODE OR MIXed WITH PROMOTION NO
        elif include_contact_code == True and tail is not None:
            code_type = "promotion_no"
            print("CASE CONTACT CODE ", coupon_code)
            print("TAIL: ", tail)
            if contact is None:
                contact = Contact.query.filter(and_(Contact.tenant_id == tenant_id,\
                    cast(Contact.contact_no, sqlalchemy.Integer) == int(coupon_code[len(contact_code_prefix):]))).first()

            if contact is not None:
                contact = to_dict(contact)
                picked_promotion = True
                promotion_tail = tail
                # GET PROMOTION FROM TAIL/PROMOTION NO
                promotion_of_tail = get_valid_promotion(tenant_id, {
                    'promotion_no': tail,
                    'workstation_id': salesorder['workstation_id']
                })

                if promotion_of_tail is not None:
                    promotion_of_tail['coupon_code'] = code
                    applied_promotions.append(promotion_of_tail)
        # CASE 3: EXPECT A VOUCHER CODE
        else:
            print("IS VOUCHER ", code)
            code_type = "voucher"
            if '*' in code:
                raw_code = code[:code.index("*")]
                for i in range(0, int(code[(code.index("*") + 1):])):
                    promotion_of_each_code = get_promotion_by_coupon_code(tenant_id, raw_code)
                    if contact is None:
                        contact = get_contact_from_coupon_code(tenant_id, raw_code)
                    if promotion_of_each_code is not None:
                        promotion_of_each_code['coupon_code'] = raw_code
                        if check_exist_promotion(applied_promotions, promotion_of_each_code) == False:
                            applied_promotions.append(promotion_of_each_code)
            else:
                promotion_of_each_code = get_promotion_by_coupon_code(tenant_id, code)

                if contact is None:
                    contact = get_contact_from_coupon_code(tenant_id, code)

                if promotion_of_each_code is not None:
                    if check_exist_promotion(applied_promotions, promotion_of_each_code) == False:
                        applied_promotions.append(promotion_of_each_code)
    # END FOR LOOP

    if code_type == 'contact_code' and contact is None:
        return {
            'error_code': 'CONTACT_UNKNOWN',
            'error_message': 'Mã khách hàng không tồn tại'
        }

    # MAKE SALESORDER FROM VERIFY DATA PREPARING TO GO TO PROMOTION HANDLER
    dic_salesorder = make_salesorder_from_verify_request(salesorder)
    dic_salesorder['tenant_id'] = tenant_id
    if contact is not None:
        dic_salesorder['contact_id'] = contact.get('id', None)
        dic_salesorder['contact_name'] = contact.get('contact_name', None)
        dic_salesorder['contact_phone'] = contact.get('phone', None)
        dic_salesorder['contact_email'] = contact.get('email', None)
        dic_salesorder['contact_address'] = contact.get('address', None)

    # IF NO PROMOTION FOUND => CHECKING COUPON IS INVALID
    if len(applied_promotions) == 0:
        if code_type == "voucher":
            # FIND DETAIL INFO FOR INVALID COUPON_CODE
            invalid_coupon_detail = get_invalid_coupon_info(tenant_id, code_list)
            return {
                'error_code': 'INVALID_VOUCHER',
                'error_message': invalid_coupon_detail['description']
            }

        elif picked_promotion == True:
            # CHECK PROMOTION EXPIRED
            invalid_promotion = get_invalid_promotion_info(tenant_id, promotion_tail)
            result['code'] = 0
            result['description'] = invalid_promotion['message']

            return {
                'error_code': 'INVALID_CAMPAIGN',
                'error_message': invalid_promotion['message']
            }
        elif contact is not None and (code_type == 'phone' or code_type == 'contact_no'):
            pass
            # TRƯỜNG HỢP CHỈ TÍCH ĐIỂM

    combine_mode = None
    if isinstance(applied_promotions, list):
        for _ in applied_promotions:
            if _['combine_mode'] == promotion_combine['not_allow']:
                combine_mode = promotion_combine['not_allow']

    auto_applied_promotions = []
    if combine_mode != promotion_combine['not_allow']:
        # FIND ALLOW AUTO APPLIED PROMOTIONS
        auto_applied_promotions = get_available_promotions(tenant_id, {
            'combine_mode': promotion_combine['allow_auto'],
            'workstation_id': workstation_id
        })

    # CHECKING MANUAL APPLIED PROMOTION COMBINATION IS VALID OR NOT
    allow_limited_count = 0
    allow_auto_count = 0
    not_allow_count = 0
    applied_auto_promotions_by_manual = []
    for _ in applied_promotions:
        if _['combine_mode'] == promotion_combine['allow_limit']:
            allow_limited_count += 1
        if _['combine_mode'] == promotion_combine['allow_auto']:
            allow_auto_count += 1
            # BASED ON WHEN APPLYING AUTO PROMOTIONS
            applied_auto_promotions_by_manual.append(_)
        if _['combine_mode'] == promotion_combine['not_allow']:
            not_allow_count += 1

    if not_allow_count > 1 or not_allow_count == 1 and len(applied_promotions) >= 2:
        # INVALID
        return {
            'error_code': "VOUCHERS_CONFLICK",
            'error_message': "Mã không thể kết hợp"
        }
    elif allow_limited_count > 1 or allow_limited_count == 1 and not_allow_count > 0:
        # INVALID
        return {
            'error_code': "VOUCHERS_CONFLICK",
            'error_message': "Không thể kết hợp 2 mã cùng loại"
        }

    # CHECKING DUPLICATED AUTO APPLIED PROMOTIONS
    for x in applied_auto_promotions_by_manual:
        for y in auto_applied_promotions:
            if x['id'] == y['id'] and x.get('promotion_type') != "base_score":
                # DELETED Y
                del auto_applied_promotions[auto_applied_promotions.index(y):(auto_applied_promotions.index(y) + 1)]

    applied_promotions = applied_promotions + auto_applied_promotions
    # SORT PROMOTION BY ORDER
    applied_promotions.sort(key=lambda _: _['apply_piority'], reverse=False)

    result = v1_handle_promotions(applied_promotions, dic_salesorder)
    # print ("<><>>>>>>>>>> v1_handle_promotions ", result)

    # CREATE VERIFY LOG
    if result is not None and isinstance(result.get('promotions'), list):
        log_salesorder = result.get('salesorder')
        for promotion in result['promotions']:
            coupon_info = None
            if promotion.get('coupon_info') is not None:
                coupon_info = {
                    'id': promotion['coupon_info'].get('id'),
                    'coupon_code': promotion['coupon_info'].get('coupon_code')
                }
            make_verify_log(tenant_id, log_salesorder, promotion, coupon_info=coupon_info)

    return result



def seperate_coupon_code(tenant_id, code):
    contact_code_prefix = get_contact_code_prefix(tenant_id) if get_contact_code_prefix(tenant_id) is not None else ""
    contact_no_length = get_contact_code_length(tenant_id) if get_contact_code_length(tenant_id) is not None else 0

    if code is not None:
        if code.find("-") > 0:
            return {
                'code': code[:code.index("-")],
                'tail': code[(code.index("-") + 1):]
            }
        else:
            contact_no_str = code[len(contact_code_prefix):][:contact_no_length]
            try:
                contact_no = int(contact_no_str)
                return {
                    'code': contact_code_prefix + str(contact_no_str),
                    'tail': code[len(contact_code_prefix):][contact_no_length:]
                }
            except:
                return {
                    'code': code,
                    'tail': None
                }

    else:
        return None


# V2
def get_contact_from_coupon_code(tenant_id, coupon_code):
    if coupon_code is not None:
        # CASE 3: EXPECT A VOUCHER
        contact = db.session.query(Contact).filter(and_(Contact.id == Coupon.contact_id,
                                                        Coupon.coupon_code == coupon_code,\
                                                        Coupon.tenant_id == tenant_id,\
                                                        Contact.tenant_id == tenant_id)).order_by(Coupon.created_at.asc()).first()

        if contact is not None:
            return to_dict(contact)

    return None


# {
#   'coupon_info': {} # coupon
# }
# V2
def get_promotion_by_coupon_code(tenant_id, coupon_code, prefix=None):
    timestamp = now_timestamp()
    if coupon_code is not None:
        result = db.session.query(Coupon, Promotion).filter(and_(Coupon.promotion_id == Promotion.id,\
                                                                      Coupon.coupon_code == coupon_code,\
                                                                      Coupon.coupon_start_at <= timestamp,\
                                                                      or_(Coupon.coupon_expire_at > timestamp,\
                                                                          Coupon.coupon_expire_at == None),\
                                                                      Promotion.start_at <= timestamp,\
                                                                      Promotion.expire_at > timestamp),\
                                                                      Promotion.deleted == False,\
                                                                      Promotion.tenant_id == tenant_id,\
                                                                      Coupon.tenant_id == tenant_id,\
                                                                      Coupon.deleted == False,\
                                                                      Coupon.used_at == None,\
                                                                      or_(Coupon.status == promotion_status['active'],\
                                                                          Coupon.status == promotion_status['notified'])).first()
        if result is not None:
            coupon_info = to_dict(result[0])
            promotion = to_dict(result[1])
            promotion['coupon_info'] = coupon_info

            return promotion
    return None


def check_exist_promotion(promotions, promotion):
    flag = False
    if isinstance(promotions, list) == True:
        for _ in promotions:
            if _.get('promotion_type') != "base_score" and _['id'] == promotion['id']:
                flag = True

    return flag

# V2
def get_invalid_promotion_info(tenant_id, promotion_no):
    promotion = Promotion.query.filter(and_(Promotion.tenant_id == tenant_id, Promotion.promotion_no == promotion_no)).order_by(Promotion.expire_at.desc()).first()
    result = {
        'message': 'Chương trình khuyến mãi không tồn tại.'
    }
    if promotion is not None:
        timestamp = now_timestamp()
        promotion = to_dict(promotion)

        if promotion['start_at'] > timestamp:
            result['message'] = 'Chương trình khuyến mãi chưa bắt đầu.'
        elif promotion['expire_at'] < timestamp:
            result['message'] = 'Chương trình khuyến mãi đã hết hạn.'
        elif promotion['deleted'] == True or promotion['status'] == promotion_status['deactive']:
            result['message'] = 'Chương trình khuyến mãi đã dừng.'

    return result


# V2
def get_invalid_coupon_info(tenant_id, coupon_code_list):

    result = {
        'coupon_code': None,
        'description': "Mã không tồn tại"
    }
    timestamp = now_timestamp()
    for coupon_code in coupon_code_list:
        coupon_code = coupon_code.strip()
        result['coupon_code'] = coupon_code
        coupon_info = db.session.query(Coupon, Promotion).filter(and_(
                                                                      Coupon.promotion_id == Promotion.id,\
                                                                      Coupon.tenant_id == tenant_id,\
                                                                      Promotion.tenant_id == tenant_id,\
                                                                      Coupon.coupon_code == coupon_code)).first()

        if coupon_info is not None:
            coupon = to_dict(coupon_info[0])
            promotion = to_dict(coupon_info[1])
            start_at = None
            expire_at = None
            start_at = promotion['start_at']
            expire_at = promotion['expire_at']
            
            coupon_start_at = coupon['coupon_start_at']
            coupon_expire_at = None
            if coupon['coupon_expire_at'] is not None:
                coupon_expire_at = coupon['coupon_expire_at']
            
            if start_at > timestamp or coupon_start_at > timestamp:
                result['description'] = "Chương trình khuyến mãi chưa bắt đầu"
            elif expire_at < timestamp:
                result['description'] = "Chương trình khuyến mãi đã hết hạn"
            elif promotion['deleted'] == True:
                result['description'] = "Chương trình khuyến mãi đã dừng"
            elif coupon_expire_at is not None and coupon_expire_at < timestamp:
                result['description'] = "Mã " + coupon_code + " đã hết hạn"
            elif coupon['used_at'] is not None or coupon['status'] == promotion_status['used']:
                result['description'] = "Mã " + coupon_code + " đã được sử dụng"
            elif coupon['status'] == promotion_status['locked'] or coupon['status'] == promotion_status['canceled'] or coupon['status'] == promotion_status['deactive']:
                result['description'] = "Mã " + coupon_code + " đã bị khoá"
            elif coupon['deleted'] == True:
                result['description'] = "Mã " + coupon_code + " đã bị huỷ bỏ"

    return result




# FORMAT VERIFY ORDER INTO CRM SALESORDER
def make_salesorder_from_verify_request(format_salesorder, code=None):
    dic_salesorder = to_dict(Salesorder())
    salesorderitems = []
    for item in format_salesorder['items']:
        new_item = item
        new_item['id'] = str(uuid.uuid4())
        salesorderitems.append(new_item)

    dic_salesorder['salesorder_id'] = format_salesorder.get('salesorder_id')
    dic_salesorder['salesorder_exid'] = format_salesorder.get('salesorder_id', None)
    dic_salesorder['salesorderitems'] = salesorderitems
    dic_salesorder['net_amount'] = format_salesorder.get('net_amount')
    dic_salesorder['amount'] = format_salesorder.get('amount')
    dic_salesorder['item_discount_amount'] = format_salesorder.get('item_discount_amount', 0)
    dic_salesorder['voucher_discount_amount'] = 0
    dic_salesorder['discount_amount'] = format_salesorder.get('discount_amount', 0)
    dic_salesorder['discount_percent'] = format_salesorder.get('discount_percent', 0)
    dic_salesorder['total_discount_amount'] = format_salesorder.get('total_discount_amount', 0)
    dic_salesorder['total_discount_percent'] = format_salesorder.get('total_discount_percent', 0)
    dic_salesorder['coupon_code'] = format_salesorder.get('coupon_code')
    dic_salesorder['contact_id'] = format_salesorder.get('contact_id', None)
    dic_salesorder['contact_name'] = format_salesorder.get('contact_name', None)
    dic_salesorder['is_delivery'] = format_salesorder.get('is_delivery', None)
    dic_salesorder['payment_method'] = format_salesorder.get('payment_method', None)
    dic_salesorder['pos_id'] = format_salesorder.get('pos_id', None)
    dic_salesorder['workstation_id'] = format_salesorder.get('workstation_id', None)
    dic_salesorder['tenant_id'] = format_salesorder.get('tenant_id', None)

    return dic_salesorder



def make_verify_log(tenant_id, salesorder, promotion, coupon_info=None):
    now = now_timestamp()
    new_coupon_log = CouponLog()
    new_coupon_log.tenant_id = tenant_id
    new_coupon_log.log_type = 'verify'
    new_coupon_log.salesorder_id = salesorder.get('salesorder_exid')
    new_coupon_log.promotion_id = promotion.get('id')
    if promotion.get('coupon_info') is not None and promotion['coupon_info'].get('id') is not None:
        new_coupon_log.coupon_id = promotion['coupon_info'].get('id')
    new_coupon_log.contact_id = salesorder.get('contact_id')
    new_coupon_log.coupon_code = salesorder.get('coupon_code')
    new_coupon_log.timestamp = now
    new_coupon_log.workstation_id = salesorder.get('workstation_id')
    new_coupon_log.log_data = salesorder

    db.session.add(new_coupon_log)
    db.session.commit()


def delete_previous_verify_log(tenant_id, salesorder):
    now = now_timestamp()
    salesorder_id = salesorder.get('salesorder_id')

    pre_coupon_logs = CouponLog.query.filter(and_(CouponLog.tenant_id == tenant_id,\
                                                  CouponLog.salesorder_id == salesorder_id,\
                                                  CouponLog.log_type == 'verify')).all()
    if pre_coupon_logs is not None:
        for _ in pre_coupon_logs:
            db.session.delete(_)
        
        db.session.commit()



# FIND AND DELETE PRIVIOUS SCANNING LOG PROMOTION CONTACTS
# 0.4
def delete_all_scanning_voucher(salesorder_id):

    if salesorder_id is not None:
        previous_coupon_log = Coupon.query.filter(and_(Coupon.salesorder_exid == salesorder_id,\
                                                              Coupon.status == promotion_status['scanning'])).all()
        for _ in previous_coupon_log:
            db.session.delete(_)
            db.session.commit()

        real_coupon = Coupon.query.filter(and_(Coupon.salesorder_exid == salesorder_id,\
                                                      or_(Coupon.status == promotion_status['active'],\
                                                          Coupon.status == promotion_status['notified']))).all()
        # HANDLE CLEAR salesorder_id IN ALL THIS VOUCHER
        for _ in real_coupon:
            _.salesorder_exid = None
            db.session.add(_)
            db.session.commit()



def format_save_data(data):

    order_info = data.get('salesorder_info')
    salesorder = {
        "salesorder_id": order_info.get('salesorder_id'),
        "salesorder_no": order_info.get('salesorder_no'),
        "contact_id": order_info.get('contact_id'),
        "contact_name": order_info.get('contact_name'),
        "pos_id": order_info.get('pos_id'),
        "workstation_id": order_info.get('workstation_id'),
        "tenant_id": order_info.get('tenant_id'),
        "coupon_code": order_info.get('coupon_code'),
        "is_delivery": order_info.get('is_delivery'),
        "delivery_info": order_info.get('delivery_info'),
        "payment_method": order_info.get('payment_method'),
        "net_amount": order_info.get('net_amount'),
        "amount": order_info.get('amount'),
        "discount_amount": order_info.get('discount_amount'),
        "item_discount_amount": order_info.get('item_discount_amount'),
        "voucher_discount_amount": order_info.get('voucher_discount_amount'),
        "total_discount_amount": order_info.get('total_discount_amount'),
        "total_discount_percent": order_info.get('total_discount_percent'),
        "salesorder_items": []
    }

    if order_info.get('items', None) is not None and isinstance(order_info.get('items', None), list):
        for item in order_info['items']:
            salesorderitem = {
                "id": str(uuid.uuid4()),
                "item_id": item.get('item_id'),
                "item_no": item.get('item_no'),
                "item_name": item.get('item_name'),
                "list_price": item.get('list_price'),
                "quantity": item.get('quantity'),
                "net_amount": item.get('net_amount'),
                "amount": item.get('amount'),
                "discount_amount": item.get('discount_amount'),
                "voucher_discount_amount": item.get('voucher_discount_amount')
            }

            salesorder['salesorder_items'].append(salesorderitem)

    return salesorder


def save_salesorder(salesorder):
    salesorder_id = salesorder.get('salesorder_id', None)
    tenant_id = salesorder.get('tenant_id', None)
    if salesorder_id is None or tenant_id is None:
        return {
            'error_code': 'ORDER_UNKNOWN',
            'error_message': 'Thông tin đơn không xác định'
        }
    now = now_timestamp()
    coupon_code = salesorder.get('coupon_code')
    contact_code_prefix = get_contact_code_prefix() if get_contact_code_prefix() is not None else ""
    contact_id = salesorder.get('contact_id')
    contact = None
    if contact_id is not None:
        contact_id = str(contact_id).upper()
        if contact_id.startswith(contact_code_prefix) == True:
            try:
                contact_no = int(contact_id[len(contact_code_prefix):])
                contact = Contact.query.filter(and_(Contact.tenant_id == tenant_id,\
                                                    Contact.contact_no == int(contact_no))).first()

            except:
                pass
        else:
            contact = Contact.query.filter(and_(Contact.tenant_id == tenant_id,\
                                                Contact.phone == convert_phone_number(contact_id))).first()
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
                                                                Coupon.coupon_expire_at > now))).first()

                    if voucher_info is not None and voucher_info.contact_id is not None:
                        contact = Contact.query.get(voucher_info.contact_id)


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
    new_salesorder.salesorder_exid = salesorder_id
    new_salesorder.salesorder_no = salesorder.get('salesorder_no')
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

    new_salesorder.payment_method = salesorder.get('payment_method')
    new_salesorder.payment_status = "paid"
    new_salesorder.is_delivery = salesorder.get('is_delivery')
    new_salesorder.delivery_address = salesorder.get('delivery_address')

    new_salesorder.salesorder_items = []
    if isinstance(salesorder.get('salesorder_items'), list):
        for item in salesorder.get('salesorder_items'):
            # FIND ITEM IN CRM SYSTEM
            current_item = Item.query.filter(and_(Item.tenant_id == tenant_id,\
                                                  Item.item_no == item.get("item_no").upper(),\
                                                  Item.active == True)).first()
            if current_item is not None:
                new_salesorder_item = SalesorderItems()
                new_salesorder_item.item_id = current_item.id
                new_salesorder_item.item_no = item.get('item_no')
                new_salesorder_item.item_name = item.get('item_name')
                new_salesorder_item.list_price = float(item.get('list_price'))
                new_salesorder_item.quantity = float(item.get('quantity'))
                new_salesorder_item.net_amount = float(item.get('list_price')) * float(item.get('quantity'))
                new_salesorder_item.discount_amount = float(item.get('discount_amount', 0))
                new_salesorder_item.voucher_discount_amount = float(item.get('voucher_discount_amount', 0))
                new_salesorder_item.amount = new_salesorder_item.net_amount - (new_salesorder_item.discount_amount + new_salesorder_item.voucher_discount_amount)
                new_salesorder_item.description = item.get('note')
                new_salesorder_item.tenant_id = tenant_id
                new_salesorder.salesorder_items.append(new_salesorder_item)
            else:
                new_item = Item()
                new_item.item_exid = item.get('item_id')
                new_item.item_name = item.get('item_name')
                new_item.item_no = item.get('item_no')
                new_item.list_price = float(item.get('list_price', 0))
                db.session.add(new_item)
                db.session.commit()

                new_salesorder_item = SalesorderItems()
                new_salesorder_item.item_id = new_item.id
                new_salesorder_item.item_no = item.get('item_no')
                new_salesorder_item.item_name = item.get('item_name')
                new_salesorder_item.list_price = float(item.get('list_price'))
                new_salesorder_item.quantity = float(item.get('quantity'))
                new_salesorder_item.net_amount = float(item.get('list_price')) * float(item.get('quantity'))
                new_salesorder_item.discount_amount = float(item.get('discount_amount', 0))
                new_salesorder_item.voucher_discount_amount = float(item.get('voucher_discount_amount', 0))
                new_salesorder_item.amount = new_salesorder_item.net_amount - (new_salesorder_item.discount_amount + new_salesorder_item.voucher_discount_amount)
                new_salesorder_item.description = item.get('note')
                new_salesorder_item.tenant_id = tenant_id
                new_salesorder.salesorder_items.append(new_salesorder_item)

    db.session.add(new_salesorder)
    db.session.commit()
    
    salesorder['id'] = str(new_salesorder.id)

    if coupon_code is not None:
        coupon_code = str(coupon_code).upper()
        code_list = coupon_code.split(',')
        for code in code_list:
            # FIND CHECKING VOUCHER
            exist_conpon_log = db.session.query(CouponLog).filter(and_(CouponLog.tenant_id == tenant_id,\
                                                                    CouponLog.salesorder_id == salesorder_id,\
                                                                    CouponLog.log_type == 'verify',\
                                                                    CouponLog.coupon_code == code))
            workstation_id = salesorder.get('workstation_id', None)
            if workstation_id is not None:
                exist_conpon_log = exist_conpon_log.filter(CouponLog.workstation_id == workstation_id)

            exist_conpon_log = exist_conpon_log.with_for_update().first()
            # MARK VOUCHER IS USED
            if exist_conpon_log is not None:
                exist_conpon_log.log_type = "paid"
                # FIND PROMOTION
                promotion = Promotion.query.filter(and_(Promotion.tenant_id == tenant_id,\
                                                        Promotion.id == exist_conpon_log.promotion_id)).first()

                # FIND COUPON
                exist_coupon = db.session.query(Coupon).filter(and_(Coupon.tenant_id == tenant_id,\
                                                                    Coupon.coupon_code == code,\
                                                                    Coupon.promotion_id == promotion.id)).with_for_update().first()
                if exist_coupon is not None:
                    exist_coupon.used_at = now
                    exist_coupon.promotion_id = promotion.id
                    exist_coupon.promotion_name = promotion.promotion_name
                    exist_coupon.salesorder_id = salesorder.get('id')
                    exist_coupon.salesorder_exid = salesorder.get('salesorder_id')
                    exist_coupon.salesorder_no = salesorder.get('salesorder_no')
                    exist_coupon.status = promotion_status['used']
                    if contact is not None:
                        exist_coupon.contact_id = contact.id
                        exist_coupon.contact_no = contact.contact_no
                        exist_coupon.contact_name = contact.contact_name
                        exist_coupon.contact_phone = contact.phone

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
                    new_coupon.salesorder_exid = salesorder.get('salesorder_id')
                    new_coupon.salesorder_no = salesorder.get('salesorder_no')
                    new_coupon.coupon_type = None
                    new_coupon.value = None
                    new_coupon.coupon_code = code
                    new_coupon.use_times = 1
                    new_coupon.used_at = now
                    new_coupon.status = promotion_status['used']
                    # SET COUPON LIFE TIME
                    new_coupon.coupon_start_at = now
                    new_coupon.coupon_expire_at = now
                    new_coupon.tenant_id = tenant_id
                    
                    if salesorder.get('workstation_id', None) is not None:
                        new_coupon.workstation_id = None
                        pass

                    db.session.add(new_coupon)
        db.session.commit()
    
    if contact is not None:
        # SAVE SCORE FOR CONTACT
        save_contact_score(salesorder, to_dict(contact))

    return {
        'success': True
    }

#
# contact_info: id: uuid, contact_name: string
# V2
def save_contact_score(salesorder, contact_info):
    print ("==========save contact score============")
    tenant_id = salesorder.get('tenant_id', None)
    if tenant_id is None:
        return
    if contact_info is None:
        return

    contact = db.session.query(Contact).filter(and_(Contact.tenant_id == tenant_id, Contact.id == contact_info.get('id'))).first()
    if contact is None:
        return

    current_contact_ranking = get_contact_rank(tenant_id, to_dict(contact))
    if current_contact_ranking is None:
        return

    effect_score = calculate_ranking_score(to_dict(contact), salesorder)

    # check log_type (PAY, GIFT, GIVEN) for cases being add or minus points of membership
    contact.score = float(contact.score) + effect_score
    contact.used_times += 1
    contact.last_order_date = now_timestamp()
    if contact.deleted == True:
        contact.deleted = False

    db.session.commit()

    # CREATE RANKING LOG: PLUS SOME SCORE
    ranking_log = RankingLog()
    ranking_log.contact_id = contact.id
    ranking_log.contact_ranking_id = current_contact_ranking.get('id')
    ranking_log.contact_ranking = current_contact_ranking
    ranking_log.verb = "plus"
    ranking_log.score = float(effect_score)
    ranking_log.log_data = salesorder
    ranking_log.tenant_id = tenant_id
    db.session.add(ranking_log)
    db.session.commit()
