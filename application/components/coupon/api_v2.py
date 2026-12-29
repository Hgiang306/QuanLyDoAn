from application.redis_queue import enqueue_salesorder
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
    prepare_data, convert_gender, get_datetime_timezone, get_start_time_of_day, timestamp_to_string
from application.components.base.view import get_contact_code_length, get_contact_code_prefix,\
    allow_promotion_by_contact_info
from application.components.base import verify_access, get_current_tenant, pre_filter_by_tenant
# import model
from application.components import Contact, Coupon, CouponLog, RankingLog, Promotion,\
    Workstation, Tenant, Salesorder, SalesorderItems, Item
# import view
from application.components.tenant.view import get_tenant_info
from application.components.contact.view import get_next_contact_no, get_contact_card_id, separate_birthday_object
from application.components.ranking.view import get_contact_rank

from .voucher_flow.event_1 import verify_coupon_code, verify_out_data_format
from .voucher_flow.event_7 import save_used_voucher_v2

####################################################################################
# BELOW IS MANAGE APIs
####################################################################################
# VERIFY AT PRE-PROCESS
def verify_coupon_data(data=None, **kw):
    if data is not None:
        if ('status' in data and data['status'] is None) or ('status' not in data):
            data['status'] = promotion_status['active']

        if 'coupon_start_at' in data and data['coupon_start_at'] is None or 'coupon_start_at' not in data:
            data['coupon_start_at'] = now_timestamp()

        if 'promotion_id' in data and data['promotion_id'] is not None:
            promotion = Promotion.query.get(data['promotion_id'])
            if promotion is not None:
                data['promotion_name'] = promotion.promotion_name

        if 'coupon_code' in data and data['coupon_code'] is None:
            data['coupon_code'] = generate_coupon(10)


#
# default generated API
#
apimanager.create_api(Coupon,
                      methods=['GET', 'POST', 'DELETE', 'PUT'],
                      url_prefix='/api/v2',
                      preprocess=dict(GET_SINGLE=[verify_access, pre_filter_by_tenant],
                                      GET_MANY=[verify_access,
                                                pre_filter_by_tenant],
                                      POST=[
                          verify_access,
                          verify_coupon_data
                      ],
                          PUT_SINGLE=[verify_access]),
                      collection_name='coupon')



####################################################################################
# ABOVE IS MANAGE APIs
####################################################################################

# COUPON/VOUCHER SUPPORT: 0001499KM, 84987654321, 87543213456789981, KKA94J5ND
# WITH PREFIX SUPPORT: PRE00001KM, PRE84987654321, PREKKA94J5ND
@app.route('/api/v1/coupon/check', methods=['POST'])
@app.route('/api/v2/coupon/check', methods=['POST'])
async def check_coupon(request):
    body_data = request.json
    print ("v2/coupon/check ", body_data)

    if body_data is None:
        return json({
            'error_code': 'E201',
            'error_message': 'Body data is required'
        }, status=520)

    if body_data.get('event_id', None) == 1:
        tenant_id = body_data.get('tenant_id') if body_data.get('tenant_id') is not None else body_data['salesorder_info'].get('tenant_id')
        verify_result = await verify_coupon_code(request, tenant_id, body_data)
        if 'error_code' in verify_result:
            return json({
                "error_code": "INVALID_VOUCHER",
                "error_message": verify_result.get("error_message") if verify_result.get("error_message") is not None else "Mã voucher không hợp lệ"
            })
        else:
            return json(verify_result)

    elif body_data.get('event_id', None) == 7:
        if body_data is None or body_data.get('salesorder_info', None) is None:
            return json({
                'error_code': 'E201',
                'error_message': 'Body data is required'
            }, status=520)

        # PUSH TO QUEUE
        enqueue_salesorder(body_data)

        # result = save_used_voucher_v2(body_data)

        # if 'error_code' in result:
        #     return json(result, status=520)
        return json({
            'ok': True,
            'message': 'success'
        })

    return json({
        'error_code': 'E204',
        'error_message': 'Unknown Event'
    }, status=520)



####################################################################################
# CUSTOM APIs
####################################################################################

# RELEASE VOUCHER
# V2
@app.route("/api/v2/voucher/generate", methods=["POST"])
async def generate_voucher(request):

    data = request.json
    if data is None:
        return json({
            "error_code": ERROR_CODE['INPUT_DATA_ERROR'],
            "error_message": ERROR_MSG['INPUT_DATA_ERROR']
        }, status=STATUS_CODE['ERROR'])

    current_tenant = get_current_tenant(request)
    if current_tenant is None or 'error_code' in current_tenant:
        tenant_id = data.get('tenant_id', None)
        if tenant_id is None:
            return json({
                'error_code': 'TENANT_UNKNOWN',
                'error_message': 'Tenant not found'
            }, status=520)
    else:
        tenant_id = current_tenant.get('id')

    coupon_type = data.get('coupon_type', None)
    if coupon_type is None or coupon_type == '':
        coupon_type = None

    if coupon_type == "value" and float(data.get('value', None)) <= 0:
        return json({
            "error_code": ERROR_CODE['ARGS_ERROR'],
            "error_message": "Giá trị của voucher cần lớn hơn 0"
        }, status=STATUS_CODE['ERROR'])

    if data.get('expired_time', None) is not None and float(data.get('expired_time', 0)) <= now_timestamp():
        return json({
            "error_code": ERROR_CODE['ARGS_ERROR'],
            "error_message": "Ngày hết hạn cần lớn hơn thời gian hiện tại"
        }, status=STATUS_CODE['ERROR'])

    promotion = None
    if data.get('referal_code', None):
        promotion = Promotion.query.filter(and_(
            Promotion.tenant_id == tenant_id,
            Promotion.promotion_no == data['referal_code']
        )).first()
        if not promotion:
            return json({
                "error_code": ERROR_CODE['NOT_FOUND'],
                "error_message": "Mã chương trình không chính xác"
            }, status=STATUS_CODE['ERROR'])

    promotion = Promotion.query.filter(and_(
        Promotion.tenant_id == tenant_id,
        Promotion.id == data.get('promotion_id', None)
    )).first()
    if promotion is None:
        return json({
            "error_code": ERROR_CODE['NULL_ERROR'],
            "error_message": "Chọn chương trình chuyến mãi"
        }, status=STATUS_CODE['ERROR'])
    
    workstation_info = None
    if data.get('workstation_id', None) is not None and data.get('workstation_id', '') != '':
        workstation_info = Workstation.query.get(data.get('workstation_id', None))

    contact = None
    if data.get('contact_id', None) is not None and data.get('contact_id', '') != '':
        contact = db.session.query(Contact).filter(and_(Contact.tenant_id == tenant_id,\
            Contact.id == data.get('contact_id', None))).first()

    now = now_timestamp()
    try:
        coupon_prefix = data.get('coupon_prefix', '') if data.get('coupon_prefix', None) is not None else ''
        limit = data['limit']
        voucherMap = {}
        voucherList = []
        i = 0
        while i < int(limit):
            voucher = coupon_prefix.upper() + generate_coupon(8 - len(coupon_prefix))
            if coupon_prefix is not None and len(coupon_prefix) > 2:
                voucher = coupon_prefix.upper() + generate_coupon(10 - len(coupon_prefix))

            if voucher not in voucherMap:
                i += 1
                voucherMap[voucher] = voucher
                voucherList.append(voucher)

        for index, v  in enumerate(voucherList):
            new_coupon = Coupon()
            new_coupon.promotion_id = promotion.id
            new_coupon.promotion_name = promotion.promotion_name
            new_coupon.coupon_type = data['coupon_type'] if (data.get('coupon_type', None) is not None and data.get('coupon_type', '') != '') else None
            new_coupon.coupon_code = v
            new_coupon.value = float(data.get('value', 0))
            new_coupon.vat = float(data.get('vat')) if data.get('vat') is not None else 0
            new_coupon.use_times = int(data.get('use_times', 1))
            new_coupon.status = promotion_status['active']
            # SET COUPON LIFE TIME
            new_coupon.coupon_start_at = now
            if data.get('expired_time') is not None:
                try:
                    expired_time = float(data.get('expired_time'))
                    new_coupon.coupon_expire_at = float(data.get('expired_time', 0))
                except:
                    pass
            new_coupon.without_condition = data.get('without_condition', False)

            new_coupon.contact_id = contact.id if contact is not None else None
            new_coupon.contact_no = contact.contact_no if contact is not None else None
            new_coupon.contact_name = contact.contact_name if contact is not None else None
            new_coupon.contact_phone = contact.phone if contact is not None else None

            new_coupon.tenant_id = tenant_id

            if workstation_info is not None:
                new_coupon.workstation_id = workstation_info.id
            
            db.session.add(new_coupon)
            db.session.flush()
            if (index + 1) % 1000 == 0:
                db.session.commit()

        db.session.commit()
        print (datetime.now())

        return json({
            "timestamp": now,
            "vouchers": voucherList,
            "promotion_id": str(promotion.id),
            "promotion_name": promotion.promotion_name,
            "start_at": now,
            "expire_at": float(data.get('expired_time', 0)),
            "status": promotion_status['active']
        }, status=STATUS_CODE['OK'])
    except:
        return json({
            "error_code": ERROR_CODE['EXCEPTION'],
            "error_message": ERROR_MSG['EXCEPTION']
        }, status=STATUS_CODE['ERROR'])


@app.route('/api/v1/coupon/send_invite_code', methods=['GET', 'POST'])
async def send_invite_code(request):
    
    invite_code = request.args.get('invite_code')
    return json({
        "messages": [
            {'text': 'Mã Tham Gia: ' + invite_code}
        ]
    })


@app.route('/api/v1/coupon/generate_via_invite_code', methods=['GET', 'POST'])
async def generate_coupon_via_invite_code(request):
    tenant_id = request.args.get('tid')
    workstation_id = request.args.get('wid', None)
    promotion_id = request.args.get('pid')
    days = int(request.args.get('days', 7))
    body_data = request.json

    # print ("tenant_id ", tenant_id)
    # print ("promotion_id ", promotion_id)
    print ("body_data ", body_data)

    if body_data is None or body_data.get('phone') is None or body_data.get('name') is None:
        return json({
            "messages": [
                {"text": "[ERROR] Dữ liệu không chính xác"}
            ]
        })
 
    messages = []

    coupon_prefix = get_contact_code_prefix(tenant_id)
    if coupon_prefix is None:
        coupon_prefix = db.session.query(Coupon).filter(and_(Coupon.tenant_id == tenant_id,\
            Coupon.promotion_id == promotion_id, Coupon.coupon_code == coupon_code)).first()

    # invite_code = str(body_data.get('invite_code')).strip().upper()
    promotion = db.session.query(Promotion).filter(and_(Promotion.tenant_id == tenant_id, Promotion.id == promotion_id)).first()
    if promotion is not None:
        contact_phone = body_data.get('phone')
        contact = db.session.query(Contact).filter(and_(Contact.tenant_id == tenant_id,\
            Contact.phone == convert_phone_number(contact_phone, 0))).first()
        if contact is None:
            contact = Contact()
            contact.contact_name = body_data.get('name')
            contact.contact_no = get_next_contact_no(tenant_id)
            contact.contact_card_id = get_contact_card_id(tenant_id)
            contact.phone = convert_phone_number(contact_phone, 0)
            contact.gender = convert_gender(body_data.get('gender'))
            contact.birthday = body_data.get('birthday')
            separate_birthday_object(contact)
            contact.social_info = [body_data]
            contact.tenant_id = tenant_id
            db.session.add(contact)
            db.session.flush()

        exist_voucher = None

        if contact is not None:
            # CHECK VOUCHER IS EXIST
            exist_voucher = db.session.query(Coupon).filter(and_(Coupon.tenant_id == tenant_id,\
                Coupon.promotion_id == promotion.id,\
                Coupon.contact_id == contact.id,\
                Coupon.status == promotion_status['active'])).first()

        if exist_voucher is not None:
            VOUCHER_MSG = '🎫 MÃ COUPON CỦA BẠN LÀ: ' + exist_voucher.coupon_code
            if exist_voucher.coupon_expire_at  is not None:
                VOUCHER_MSG = VOUCHER_MSG + ' HẠN SỬ DỤNG ĐẾN ' + timestamp_to_string(exist_voucher.coupon_expire_at)
            messages = [
                {'text': 'BẠN CÓ 1 MÃ COUPON CỦA CHƯƠNG TRÌNH:\n' + promotion.promotion_name},
                {'text': VOUCHER_MSG }
            ]
        else:
            # GENERATE VOUCHER
            coupon_code = None
            retry_count = 0
            coupon_code_default_len = 7
            while True:
                retry_count += 1
                coupon_code = coupon_prefix + generate_coupon(coupon_code_default_len)
                if retry_count >= 10:
                    retry_count = 0
                    coupon_code_default_len += 1
                    coupon_code = coupon_prefix + generate_coupon(coupon_code_default_len)
                    
                # CHECK COUPON CODE EXIST?
                exist_coupon = db.session.query(Coupon).filter(and_(Coupon.tenant_id == tenant_id,\
                    Coupon.promotion_id == promotion_id, Coupon.coupon_code == coupon_code)).first()
                if exist_coupon is None:
                    break

            now = now_timestamp()
            start_time_date = get_start_time_of_day()
            expire_time = (start_time_date.timestamp() * 1000) + (86400000 * days) - 999

            new_coupon = Coupon()
            new_coupon.promotion_id = promotion.id
            new_coupon.promotion_name = promotion.promotion_name
            new_coupon.coupon_type = None
            new_coupon.value = 0
            new_coupon.coupon_code = coupon_code
            new_coupon.use_times = 1
            new_coupon.status = promotion_status['active']
            # SET COUPON LIFE TIME
            new_coupon.coupon_start_at = now
            new_coupon.coupon_expire_at = expire_time
            new_coupon.without_condition = False

            new_coupon.contact_id = contact.id if contact is not None else None
            new_coupon.contact_no = contact.contact_no if contact is not None else None
            new_coupon.contact_name = contact.contact_name if contact is not None else None
            new_coupon.contact_phone = contact.phone if contact is not None else None
            new_coupon.tenant_id = tenant_id

            db.session.add(new_coupon)
            db.session.commit()

            result = to_dict(new_coupon)
            result['id'] = str(result['id'])

            VOUCHER_MSG = '🎫 MÃ COUPON CỦA BẠN LÀ: ' + new_coupon.coupon_code + ' HẠN SỬ DỤNG ĐẾN ' + timestamp_to_string(expire_time)
            messages = [
                {'text': 'Chúc mừng bạn nhận được 1 mã COUPON của chương trình: ' + promotion.promotion_name},
                {'text': VOUCHER_MSG }
            ]
        # else:
        #     messages = [
        #         {
        #             "attachment":{
        #                 "type":"template",
        #                 "payload":{
        #                     "template_type":"button",
        #                     "text":"Mã giới thiệu không đúng",
        #                     "buttons":[
        #                         {
        #                             "type": "postback",
        #                             "title": "Thử lại",
        #                             "payload": str(retry)
        #                         }
        #                     ]
        #                 }
        #             }
        #         }
        #     ]
    else:
        messages = []

    return json({
        "messages": messages
    })


@app.route("/api/v2/voucher/exchange_point", methods=["POST"])
async def generate_voucher(request):
    data = request.json
    if data is None:
        return json({
            "error_code": ERROR_CODE['INPUT_DATA_ERROR'],
            "error_message": ERROR_MSG['INPUT_DATA_ERROR']
        }, status=STATUS_CODE['ERROR'])

    current_tenant = get_current_tenant(request)
    tenant_id = None
    if current_tenant is None or 'error_code' in current_tenant:
        tenant_id = data.get('tenant_id', None)
        if tenant_id is None:
            return json({
                'error_code': 'TENANT_UNKNOWN',
                'error_message': 'Tenant not found'
            }, status=520)
    else:
        tenant_id = current_tenant.get('id')
    
    if tenant_id is None:
        return json({
            'error_code': 'TENANT_UNKNOWN',
            'error_message': 'Tenant not found'
        }, status=520)
    
    promotion = Promotion.query.filter(and_(Promotion.tenant_id == tenant_id,\
                                            Promotion.id == data.get('promotion_id', None))).first()
    if promotion is None:
        return json({
            "error_code": ERROR_CODE['NULL_ERROR'],
            "error_message": "Chọn chương trình chuyến mãi"
        }, status=STATUS_CODE['ERROR'])

    coupon_type = data.get('coupon_type', None)
    if coupon_type is None or coupon_type == '':
        coupon_type = None

    if coupon_type == "value" and float(data.get('value', None)) <= 0:
        return json({
            "error_code": ERROR_CODE['ARGS_ERROR'],
            "error_message": "Giá trị của voucher cần lớn hơn 0"
        }, status=STATUS_CODE['ERROR'])

    # if data.get('expired_time', None) is not None and float(data.get('expired_time', 0)) <= now_timestamp():
    #     return json({
    #         "error_code": ERROR_CODE['ARGS_ERROR'],
    #         "error_message": "Ngày hết hạn cần lớn hơn thời gian hiện tại"
    #     }, status=STATUS_CODE['ERROR'])

    workstation_info = None
    if data.get('workstation_id', None) is not None and data.get('workstation_id', '') != '':
        workstation_info = Workstation.query.get(data.get('workstation_id', None))

    contact = None
    if data.get('contact_id', None) is not None and data.get('contact_id', '') != '':
        contact = db.session.query(Contact).filter(and_(Contact.tenant_id == tenant_id,\
            Contact.id == data.get('contact_id', None))).first()
               
    effect_score = 0
    if contact.id is not None and promotion.promotion_type == 'base_score':
        effect_score = float(promotion.promotion_cost)

        if float(contact.score) < effect_score:
            return json({
                "error_code": ERROR_CODE['ARGS_ERROR'],
                "error_message": 'Bạn không đủ điểm để đổi'
            }, status=STATUS_CODE['ERROR'])

    
    now = now_timestamp()
    try:
        coupon_prefix = data.get('coupon_prefix', '') if data.get('coupon_prefix', None) is not None else ''
        limit = data['limit']
        voucherMap = {}
        voucherList = []
        i = 0
        while i < int(limit):
            voucher = coupon_prefix.upper() + generate_coupon(8 - len(coupon_prefix))
            if coupon_prefix is not None and len(coupon_prefix) > 2:
                voucher = coupon_prefix.upper() + generate_coupon(10 - len(coupon_prefix))

            if voucher not in voucherMap:
                i += 1
                voucherMap[voucher] = voucher
                voucherList.append(voucher)

        for v in voucherList:
            new_coupon = Coupon()
            new_coupon.promotion_id = promotion.id
            new_coupon.promotion_name = promotion.promotion_name
            new_coupon.coupon_type = data['coupon_type'] if (data.get('coupon_type', None) is not None and data.get('coupon_type', '') != '') else None
            new_coupon.value = float(data.get('value', 0))
            new_coupon.coupon_code = v
            new_coupon.use_times = int(data.get('use_times', 1))
            new_coupon.status = promotion_status['active']
            # SET COUPON LIFE TIME
            new_coupon.coupon_start_at = now
            new_coupon.coupon_expire_at = float(promotion.expire_at)
            # new_coupon.coupon_expire_at = promotion.expire_at
            new_coupon.without_condition = data.get('without_condition', False)

            new_coupon.contact_id = contact.id if contact is not None else None
            new_coupon.contact_no = contact.contact_no if contact is not None else None
            new_coupon.contact_name = contact.contact_name if contact is not None else None
            new_coupon.contact_phone = contact.phone if contact is not None else None

            new_coupon.tenant_id = tenant_id

            if workstation_info is not None:
                new_coupon.workstation_id = workstation_info.id

            db.session.add(new_coupon)
            # minus points of member
            current_contact_ranking = get_contact_rank(tenant_id, to_dict(contact))
            if current_contact_ranking is None:
                return

            contact.score = float(contact.score) - effect_score
            contact.used_times += 1
            # contact.last_order_date = now_timestamp()
            if contact.deleted == True:
                contact.deleted = False
            db.session.add(contact)
            db.session.flush()
            # CREATE RANKING LOG: MINUS SOME SCORE
            ranking_log = RankingLog()
            ranking_log.contact_id = contact.id
            ranking_log.contact_ranking_id = current_contact_ranking.get('id')
            ranking_log.contact_ranking = current_contact_ranking
            ranking_log.verb = "minus"
            ranking_log.score = float(effect_score)
            ranking_log.log_data = to_dict(new_coupon)
            ranking_log.tenant_id = tenant_id
            db.session.add(ranking_log)
        db.session.commit()
        return json({
            "timestamp": now,
            "vouchers": voucherList,
            "promotion_id": str(promotion.id),
            "promotion_name": promotion.promotion_name,
            "start_at": now,
            "expire_at": float(data.get('expired_time', 0)),
            "status": promotion_status['active'],
            "coupon_id" : str(new_coupon.id)
        }, status=STATUS_CODE['OK'])
    except:
        return json({
            "error_code": ERROR_CODE['EXCEPTION'],
            "error_message": ERROR_MSG['EXCEPTION']
        }, status=STATUS_CODE['ERROR'])



@app.route('/api/v1/coupon/my_coupon')
async def get_my_coupons(request):
    tenant_id = request.args.get('tid', None)
    contact_id = request.args.get('contact_id', None)
    page = int(request.args.get('page')) if request.args.get('page', 1) is not None else 1
    page_size = int(request.args.get('page_size')) if request.args.get('page_size') is not None else 10
    status = request.args.get('status', None)

    if tenant_id is None or contact_id is None:
        return json([])

    query_state = db.session.query(Coupon).filter(and_(Coupon.tenant_id == tenant_id,\
        Coupon.contact_id == contact_id,\
        Coupon.deleted == False))
    
    if status is not None:
        query_state = query_state.filter(Coupon.status == status)
    
    query_state = query_state.order_by(Coupon.created_at.desc())
    if page is not None:
        query_state = query_state.limit(page_size).offset((page - 1) * page_size)
    
    count = query_state.count()
    query_results = query_state.all()
    results = []
    for doc in query_results:
        doc = to_dict(doc)
        doc['id'] = str(doc.get('id'))
        results.append(doc)
    
    return json({
        'total': count,
        'data': results
    })


@app.route('/api/v1/coupon/exchange_point')
async def api_exchange_point_coupon(request):
    tid = request.args.get('tid')
    contact_id = request.args.get('contact_id')
    promotion_id = request.args.get('promotion_id')
    without_condition = request.args.get('without_condition')

    print ('without_condition ', without_condition, type (without_condition))

    now_time = now_timestamp()
    promotion = db.session.query(Promotion).filter(and_(Promotion.tenant_id == tid,\
        Promotion.id == promotion_id,\
        Promotion.promotion_type == 'base_score',\
        Promotion.start_at <= now_time,\
        Promotion.expire_at >= now_time,\
        Promotion.status == 'active',\
        Promotion.deleted == False)).first()

    if promotion is None:
        return json({
            'error_code': '404',
            'error_message': 'Chương trình không tồn tại'
        }, status=STATUS_CODE['ERROR'])

    contact = db.session.query(Contact).filter(and_(Contact.tenant_id == tid,\
        Contact.id == contact_id)).first()
    if contact is None:
        return json({
            'error_code': '404',
            'error_message': 'Khách hàng không tồn tại'
        }, status=STATUS_CODE['ERROR'])

    # check contact rank score
    contact_score = caculate_score_contact(tid, contact_id)
    if promotion.promotion_cost > contact_score:
        return json({
            'error_code': '520',
            'error_message': 'Không đủ điểm để đổi phiếu này.'
        }, status=STATUS_CODE['ERROR'])

    try:
        # generate voucher
        exchange_voucher = Coupon()
        exchange_voucher.promotion_id = promotion.id
        exchange_voucher.promotion_name = promotion.promotion_name
        exchange_voucher.coupon_code = generate_coupon(12)
        exchange_voucher.coupon_type = None
        exchange_voucher.value = 0
        exchange_voucher.use_times = 1
        exchange_voucher.status = promotion_status['active']
        #exchange_voucher.include_vat = True
        exchange_voucher.vat = 10
        # SET COUPON LIFE TIME
        exchange_voucher.coupon_start_at = now_time
        exchange_voucher.coupon_expire_at = now_time + (30 * 86400000)
        exchange_voucher.without_condition = True if without_condition == '1' else False

        exchange_voucher.contact_id = contact.id if contact is not None else None
        exchange_voucher.contact_no = contact.contact_no if contact is not None else None
        exchange_voucher.contact_name = contact.contact_name if contact is not None else None
        exchange_voucher.contact_phone = contact.phone if contact is not None else None
        exchange_voucher.tenant_id = tid
        db.session.add(exchange_voucher)

        ## rank score log
        add_ranking_log = RankingLog()
        add_ranking_log.verb = 'minus'
        add_ranking_log.score = promotion.promotion_cost
        add_ranking_log.contact_id = contact.id
        add_ranking_log.source = 'exchange_point'
        add_ranking_log.log_type = 'PAY'
        add_ranking_log.log_data = to_dict(exchange_voucher)
        add_ranking_log.description = 'Đổi điểm'
        add_ranking_log.tenant_id = tid
        db.session.add(add_ranking_log)
        db.session.commit()

        response = to_dict(exchange_voucher)
        response['id'] = str(response['id'])
        return json(response)

    except:
        db.session.rollback()

    return json({
        'error_code': '500',
        'error_message': 'Internal Error'
    })

