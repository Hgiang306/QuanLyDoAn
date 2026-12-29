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
from application.common.helpers import now_timestamp, convert_phone_number, generate_coupon, phone_detector,\
    prepare_data, convert_gender, get_datetime_timezone, validate_phone
from application.components.base.view import get_contact_code_length, get_contact_code_prefix,\
    allow_promotion_by_contact_info
from application.components.base import verify_access, get_current_tenant, pre_filter_by_tenant
# import model
from application.components import Contact, Coupon, CouponLog, Promotion,\
    Workstation, Tenant, Salesorder, SalesorderItems, Item
# import view
from application.components.tenant.view import get_tenant_info
from application.components.promotion.view import get_valid_promotion, get_available_promotions,\
    get_promotions_by_contact_code, handle_promotions


# FORMAT BEFORE
def format_data_verify(salesorder, input_type=None):
    if input_type == None:
        return copy.deepcopy(salesorder)
    return None



def format_verify_data(salesorder_info):
    salesorder = copy.deepcopy(salesorder_info)
    total_vat_amount = 0
    items = []
    for item in salesorder.get('items'):
        dict_item = {
            "id": str(item.get('id')) if item.get('id') is not None else str(uuid.uuid4()),
            "item_id": item.get('item_id'),
            "item_no": str(item.get('item_no')).upper(),
            "item_name": item.get('item_name'),
            "list_price": float(item.get('list_price')) if item.get('list_price') is not None else 0,
            "quantity": float(item.get('quantity')) if item.get('quantity') is not None else 0,
            "net_amount": float(item.get('net_amount')) if item.get('net_amount') is not None else 0,
            "amount": float(item.get('amount')) if item.get('amount') is not None else 0,
            "discount_amount": float(item.get('discount_amount')) if item.get('discount_amount') is not None else 0,
            "rank_discount": float(item.get('rank_discount')) if item.get('rank_discount') is not None else 0,
            "voucher_discount_amount": 0,
            "vat": 0,
            "vat_amount": 0
        }

        pre_voucher_discount = float(item.get('voucher_discount_amount')) if item.get('voucher_discount_amount') is not None else 0
        dict_item['amount'] = dict_item['amount'] + pre_voucher_discount
        
        vat = float(item.get('vat')) if item.get('vat') is not None else 0
        if vat is not None and vat > 0 and vat < 100:
            dict_item['vat'] = vat
            dict_item['vat_amount'] = round(float(item.get('net_amount')) - float(item.get('net_amount')) / ((100 + vat) / 100))
            total_vat_amount += dict_item['vat_amount']
            items.append(dict_item)
        elif item.get('vat_amount') is not None and int(item.get('vat_amount')) > 0:
            dict_item['vat_amount'] = int(item.get('vat_amount'))
            before_vat_amount = dict_item.get('net_amount') - dict_item['vat_amount']
            dict_item['vat'] = round(dict_item['vat_amount'] / before_vat_amount * 10000) / 100
            items.append(dict_item)
            total_vat_amount += dict_item['vat_amount']
        else:
            dict_item['vat'] = float(0)
            dict_item['vat_amount'] = 0
            items.append(dict_item)

    salesorder['items'] = items
    salesorder['vat_amount'] = total_vat_amount
    salesorder['before_vat_amount'] = salesorder['net_amount'] - total_vat_amount
    pre_salesorder_voucher_discount = float(salesorder['voucher_discount_amount']) if salesorder['voucher_discount_amount'] is not None else 0
    salesorder['amount'] = salesorder['amount'] + pre_salesorder_voucher_discount
    salesorder['voucher_discount_amount'] = 0

    return salesorder



# V2 VERIFY COUPON/VOUCHER
async def verify_coupon_code(request, tenant_id, data):
    timestamp = data.get('timestamp')
    salesorder = format_verify_data(data.get('salesorder_info'))

    salesorder_id = salesorder.get('salesorder_id', None)
    if salesorder_id is None:
        return {
            'error_code': 'ORDER_UNKNOWN',
            'error_message': 'Thông tin đơn hàng không xác định'
        }

    workstation_id = salesorder.get('workstation_id', None)
    pos_id = salesorder.get('pos_id', None)
    is_delivery = salesorder.get('is_delivery')
    delivery_info = salesorder.get('delivery_info')
    payment_info = salesorder.get('payment_info')

    contact_code_prefix = get_contact_code_prefix(tenant_id) if get_contact_code_prefix(tenant_id) is not None else ""

    contact = None
    if salesorder.get("contact_id", None) is not None:
        contact = Contact.query.filter(and_(Contact.tenant_id == tenant_id,\
            Contact.phone == convert_phone_number(salesorder.get("contact_id", None)))).first()
        if contact is not None:
            contact = to_dict(contact)

    org_coupon_code = salesorder.get('coupon_code')

    code_list = []
    if org_coupon_code is not None and str(org_coupon_code).strip() != "":
        code_list = org_coupon_code.split(',')

    result = copy.deepcopy(data)

    applied_promotions = []
    invalid_promotions = []
    code_type = None
    picked_promotion = False
    for code in code_list:
        code = code.strip()
        contact_no = None
        tail = None
        code_paths = seperate_coupon_code(tenant_id, contact_code_prefix, code)
        if code_paths is not None:
            contact_no = code_paths.get('contact_no')
            tail = code_paths.get('tail')

        print ("contact_no ", contact_no)
        print ("tail ", tail)

        # CASE 1: EXPECT A PHONE
        code_to_phone = convert_phone_number(code, "+84")
        if str(code).startswith(contact_code_prefix) == True:
            code_to_phone = convert_phone_number(code[len(contact_code_prefix):], "+84")

        if validate_phone(code_to_phone) == True:
            code_type = "is_contact"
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
                if promotions_of_contact is not None and isinstance(promotions_of_contact, list) and len(promotions_of_contact) > 0:
                    base_contact_promotion = promotions_of_contact[0]
                    base_contact_promotion['is_voucher'] = True
                    applied_promotions = [base_contact_promotion]

        elif contact_no is not None and (tail is None or tail == ""):
            print("CASE CONTACT NO ONLY ", code_to_phone)
            code_type = "is_contact"
            if contact is None:
                contact = Contact.query.filter(and_(Contact.tenant_id == tenant_id,\
                    cast(Contact.contact_no, sqlalchemy.Integer) == int(contact_no))).first()

            if contact is not None:
                contact = to_dict(contact)
                # print (allow_promotion_by_contact_info())
                # if allow_promotion_by_contact_info() == True:
                promotions_of_contact = get_promotions_by_contact_code(tenant_id, contact)
                # CONCIDER CASE CUSTOMER HAVE MORE THAN ONE VOUCHER
                # SELECTED FIRST VOUCHER IS NOT SUIT WITH CONDITION OF PROMOTION -> SAVE SCORE
                applied_promotions = [promotions_of_contact[0]] if (promotions_of_contact is not None and\
                    isinstance(promotions_of_contact, list) and len(promotions_of_contact) > 0) else []

        # CASE 2: EXPECT A CONTACT CODE OR MIXed WITH PROMOTION NO
        elif contact_no is not None and tail is not None:
            code_type = "promotion_no"
            print("CASE CONTACT CODE ", contact_no)
            print("TAIL: ", tail)
            if contact is None:
                contact = Contact.query.filter(and_(Contact.tenant_id == tenant_id,\
                    cast(Contact.contact_no, sqlalchemy.Integer) == int(contact_no))).first()

            if contact is not None:
                contact = to_dict(contact)
                picked_promotion = True
                promotion_tail = tail
                # GET PROMOTION FROM TAIL/PROMOTION NO
                promotion_of_tail = get_valid_promotion(tenant_id, {
                    'promotion_no': tail,
                    'workstation_id': salesorder['workstation_id']
                })

                # promotion_of_tail['coupon_code'] = code
                if promotion_of_tail is not None:
                    promotion_of_tail['is_voucher'] = False
                    promotion_of_tail['coupon_code'] = code
                    applied_promotions.append(promotion_of_tail)
        # CASE 3: EXPECT A VOUCHER CODE
        else:
            # CHECK IS PROMOTION NO
            promotion = db.session.query(Promotion).filter(and_(Promotion.tenant_id == tenant_id,\
                Promotion.promotion_no == code, Promotion.status == 'active', Promotion.deleted == False)).first()
            if promotion is not None:
                print("IS PROMOTION NO ", code)
                code_type = "promotion_no"
                if promotion.status == 'active' and promotion.is_private == False and\
                    promotion.start_at <= timestamp and promotion.expire_at >= timestamp:
                    applied_promotions.append(to_dict(promotion))

                else:
                    error = None
                    if promotion.start_at > timestamp:
                        error = {
                            'error_code': 'INVALID_PROMOTION',
                            'error_message': 'Chương trình khuyến mãi chưa bắt đầu'
                        }
                    elif promotion.expire_at < timestamp:
                        error = {
                            'error_code': 'INVALID_PROMOTION',
                            'error_message': 'Chương trình khuyến mãi đã hết hạn'
                        }
                    elif promotion.deleted == True or promotion.status != promotion_status['active']:
                        error = {
                            'error_code': 'INVALID_PROMOTION',
                            'error_message': 'Chương trình khuyến mãi đã kết thúc'
                        }
                    else:
                        error = {
                            'error_code': 'INVALID_PROMOTION',
                            'error_message': 'Chương trình khuyến mãi không hợp lệ'
                        }

                    invalid_promotions.append({
                        "id": str(promotion.id),
                        "promotion_name": promotion.promotion_name,
                        "valid": False,
                        "error": error
                    })

            else:
                # CASE 3: EXPECT A VOUCHER CODE
                print("IS VOUCHER ", code)
                code_type = "voucher"
                promotion_of_each_code = get_promotion_by_coupon_code(tenant_id, code)
                if contact is None:
                    contact = get_contact_from_coupon_code(tenant_id, code)

                if promotion_of_each_code is not None:
                    if check_exist_promotion(applied_promotions, promotion_of_each_code) == False:
                        promotion_of_each_code['is_voucher'] = True
                        promotion_of_each_code['coupon_code'] = code
                        applied_promotions.append(promotion_of_each_code)
            
            # print("IS VOUCHER ", code)
            # code_type = "voucher"
            # promotion_of_each_code = get_promotion_by_coupon_code(tenant_id, code)
            # if contact is None:
            #     contact = get_contact_from_coupon_code(tenant_id, code)

            # if promotion_of_each_code is not None:
            #     if check_exist_promotion(applied_promotions, promotion_of_each_code) == False:
            #         promotion_of_each_code['is_voucher'] = True
            #         promotion_of_each_code['coupon_code'] = code
            #         applied_promotions.append(promotion_of_each_code)
    # END FOR LOOP

    if code_type == 'contact_code' and contact is None:
        return {
            'error_code': 'CONTACT_UNKNOWN',
            'error_message': 'Mã khách hàng không tồn tại'
        }

    # MAKE SALESORDER FROM VERIFY DATA PREPARING TO GO TO PROMOTION HANDLER
    salesorder['tenant_id'] = tenant_id
    salesorder['coupon_code'] = org_coupon_code
    if salesorder.get('order_time') is None:
        salesorder['order_time'] = timestamp
    if contact is not None:
        salesorder['contact_id'] = contact.get('id', None)
        salesorder['contact_name'] = contact.get('contact_name', None)
        salesorder['contact_phone'] = contact.get('phone', None)
        salesorder['contact_email'] = contact.get('email', None)
        salesorder['contact_address'] = contact.get('address', None)
    
    # CHECK WORKSTATION INFO
    workstation = db.session.query(Workstation).get(workstation_id)
    if workstation is None and salesorder.get('workstation_name') is not None:
        workstation = Workstation()
        workstation.id = workstation_id
        workstation.workstation_name = salesorder.get('workstation_name')
        workstation.tenant_id = tenant_id
        db.session.add(workstation)
        db.session.commit()

    print (">>>>>> salesorder ", salesorder)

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
        elif contact is not None and code_type == 'is_contact':
            pass
            print ('SAVE SCORE ONLY')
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
    result = handle_promotions(applied_promotions, salesorder)

    print ('HANDLE PROMOTIONS RESULTS ', result)

    # DELETE PREVIOUS COUPON LOGS
    delete_previous_verify_log(tenant_id, salesorder)
    if result is not None and result.get('salesorder') is not None:
        if result['salesorder'].get('voucher_discount_amount') is not None:
            salesorder_items = copy.deepcopy(salesorder['items'])
            salesorder['items'] = []
            for item in salesorder_items:
                for applied_item in result['salesorder']['items']:
                    if item.get('id') == applied_item.get('id'):
                        item['voucher_discount_amount'] = float(applied_item.get('voucher_discount_amount'))
                        item['amount'] = float(item['amount']) - float(item['voucher_discount_amount'])

                salesorder['items'].append(item)

            salesorder['voucher_discount_amount'] = float(result['salesorder'].get('voucher_discount_amount'))
            salesorder['amount'] = float(salesorder['amount']) - float(salesorder['voucher_discount_amount'])
            salesorder['promotions'] = []
            if result.get('promotions') is not None and isinstance(result.get('promotions'), list):
                for promotion in result.get('promotions'):
                    salesorder['promotions'].append({
                        'id': promotion.get('id'),
                        'promotion_no': promotion.get('promotion_no'),
                        'promotion_name': promotion.get('promotion_name'),
                        'promotion_type': promotion.get('promotion_type'),
                        'piority': promotion.get('apply_piority'),
                        'discount_amount': promotion.get('voucher_discount_amount')
                    })

            # CREATE VERIFY LOG
            if result is not None and isinstance(result.get('promotions'), list):
                log_salesorder = copy.deepcopy(salesorder)
                for promotion in result['promotions']:
                    is_voucher = promotion.get('is_voucher')
                    coupon_info = promotion.get("coupon_info")
                    make_verify_log(tenant_id, log_salesorder, promotion, coupon_info=coupon_info)

        return salesorder
    else:
        return result



# FORMAT VERIFY ORDER INTO CRM SALESORDER
def make_salesorder_from_verify_request(format_salesorder, timestamp):
    exclude_attrs = ['created_at', 'created_by_name', 'updated_at', 'updated_by_name', 'deleted_at', 'deleted_by', 'deleted_by_name']
    dic_salesorder = to_dict(Salesorder())
    salesorder_items = []
    for item in format_salesorder['items']:
        new_item = item
        new_item['id'] = str(uuid.uuid4())
        salesorder_items.append(new_item)

    dic_salesorder['salesorder_exid'] = format_salesorder.get('salesorder_id', None)
    dic_salesorder['salesorder_no'] = format_salesorder.get('salesorder_no', None)
    # dic_salesorder['salesorder_items'] = salesorder_items
    dic_salesorder['items'] = format_salesorder.get("items")
    dic_salesorder['order_time'] = timestamp # USING TO CHECK TIME CONDITIONS
    dic_salesorder['net_amount'] = format_salesorder.get('net_amount')
    dic_salesorder['amount'] = format_salesorder.get('amount')
    dic_salesorder['voucher_discount_amount'] = 0
    dic_salesorder['discount_amount'] = format_salesorder.get('discount_amount', 0)
    dic_salesorder['discount_percent'] = format_salesorder.get('discount_percent', 0)
    dic_salesorder['tax_amount'] = format_salesorder.get('tax_amount', 0)
    dic_salesorder['tax_percent'] = format_salesorder.get('tax_percent', 0)
    dic_salesorder['contact_id'] = format_salesorder.get('contact_id', None)
    dic_salesorder['contact_name'] = format_salesorder.get('contact_name', None)
    dic_salesorder['contact_phone'] = format_salesorder.get('contact_phone', None)
    dic_salesorder['is_delivery'] = format_salesorder.get('is_delivery', None)
    dic_salesorder['delivery_info'] = format_salesorder.get('delivery_info', None)
    dic_salesorder['payment_status'] = format_salesorder.get('payment_status', None)
    dic_salesorder['payment_info'] = format_salesorder.get('payment_info', None)
    dic_salesorder['pos_id'] = format_salesorder.get('pos_id', None)
    dic_salesorder['workstation_id'] = format_salesorder.get('workstation_id', None)
    dic_salesorder['tenant_id'] = format_salesorder.get('tenant_id', None)

    for attr in exclude_attrs:
        if attr in dic_salesorder:
            del dic_salesorder[attr]

    return dic_salesorder



def verify_out_data_format(verify_result, timestamp):

    salesorder = verify_result.get('salesorder')
    result = {
        'timestamp': timestamp,
        'salesorder_id': salesorder.get('salesorder_exid'),
        'salesorder_no': salesorder.get('salesorder_no'),
        'contact_id': salesorder.get('contact_id'),
        'contact_name': salesorder.get('contact_name'),
        'is_delivery': salesorder.get('is_delivery'),
        'delivery_info': salesorder.get('delivery_info', None),
        'payment_info': salesorder.get('payment_info'),
        'coupon_code': salesorder.get('coupon_code'),
        'net_amount': salesorder.get('net_amount'),
        'amount': salesorder.get('amount'),
        'discount_amount': salesorder.get('discount_amount'),
        'voucher_discount_amount': salesorder.get('voucher_discount_amount'),
        'pos_id': salesorder.get('pos_id'),
        'workstation_id': salesorder.get('workstation_id'),
        'tenant_id': salesorder.get('tenant_id'),
        'items': []
    }
    for item in salesorder.get('items'):
        result['items'].append(item)
    
    result['promotions'] = []
    if isinstance(verify_result.get('promotions'), list) and len(verify_result.get('promotions')) > 0:
        for promotion in verify_result.get('promotions'):
            result['promotions'].append({
                'id': promotion.get('id'),
                'promotion_no': promotion.get('promotion_no'),
                'promotion_name': promotion.get('promotion_name'),
                'promotion_type': promotion.get('promotion_type')
            })

    return result




def seperate_coupon_code(tenant_id, contact_code_prefix, code):
    contact_no_length = get_contact_code_length(tenant_id) if get_contact_code_length(tenant_id) is not None else 0

    if code is not None:
        if code.find("-") > 0:
            contact_no = None
            tail = None
            try:
                contact_no = int(code[:code.index("-")][len(contact_code_prefix):])
                tail = code[(code.index("-") + 1):]
            except:
                pass
            return {
                'prefix': contact_code_prefix,
                'contact_no': contact_no,
                'tail': tail
            }
        else:
            if str(code).startswith(contact_code_prefix) == True:
                contact_no = None
                tail = None
                try:
                    contact_no = int(code[len(contact_code_prefix):][:contact_no_length])
                    tail = code[len(contact_code_prefix):][contact_no_length:]
                except:
                    pass
                return {
                    'prefix': contact_code_prefix,
                    'contact_no': contact_no,
                    'tail': tail
                }
            else:
                return {
                    'prefix': contact_code_prefix,
                    'contact_no': None,
                    'tail': code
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
            Coupon.coupon_code == coupon_code, Coupon.coupon_start_at <= timestamp,\
            or_(Coupon.coupon_expire_at > timestamp,\
                Coupon.coupon_expire_at == None),\
            Promotion.start_at <= timestamp, Promotion.expire_at > timestamp),\
            Promotion.deleted == False, Promotion.tenant_id == tenant_id,\
            Coupon.tenant_id == tenant_id, Coupon.deleted == False, Coupon.used_at == None,\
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




def make_verify_log(tenant_id, salesorder, promotion, coupon_info=None):
    now = now_timestamp()
    new_coupon_log = CouponLog()
    new_coupon_log.tenant_id = tenant_id
    new_coupon_log.log_type = 'verify'
    new_coupon_log.salesorder_id = salesorder.get('salesorder_exid')
    new_coupon_log.promotion_id = promotion.get('id')
    new_coupon_log.contact_id = salesorder.get('contact_id')
    # if promotion.get('coupon_code') is not None:
    #     new_coupon_log.coupon_code = promotion.get('coupon_code')
    # else:
    #     new_coupon_log.coupon_code = generate_coupon(16)

    if coupon_info is not None:
        new_coupon_log.coupon_id = coupon_info.get('id')
        new_coupon_log.coupon_code = coupon_info.get('coupon_code')
    else:
        new_coupon_log.coupon_code = generate_coupon(16)

    new_coupon_log.timestamp = salesorder.get('order_time')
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
