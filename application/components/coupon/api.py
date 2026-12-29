import os, aiofiles
import qrcode
import random, string
import requests, copy, uuid
from datetime import datetime
from sqlalchemy import or_, and_, func
from sqlalchemy.sql.expression import cast
from gatco_restapi.helpers import to_dict
from gatco.response import json, text, html
from application.extensions import auth, apimanager
from application.server import app
from application.database import db
# import common
from application.common.constants import ERROR_CODE, ERROR_MSG, STATUS_CODE, promotion_combine, promotion_status
from application.common.helpers import now_timestamp, get_datetime_now, convert_phone_number, generate_coupon, phone_detector,\
    prepare_data, convert_gender, get_datetime_timezone, get_start_time_of_day, timestamp_to_string
from application.components.base import verify_access
from application.components.base.view import get_contact_code_length, get_contact_code_prefix,\
    allow_promotion_by_contact_info
# import model
from application.components import  Coupon



@app.route('/api/v1/coupon/gift', methods=['GET'])
async def gift_coupon_code(request):
    tenant_id = request.args.get('tid')
    workstation_id = request.args.get('wid', None)
    cid = request.args.get('cid', None)
    phone = request.args.get('phone', None)
    promotion_id = request.args.get('pid')
    days = int(request.args.get('days', 7))
 
    messages = []

    coupon_prefix = get_contact_code_prefix(tenant_id)

    promotion = db.session.query(Promotion).filter(and_(Promotion.tenant_id == tenant_id,\
        Promotion.id == promotion_id,\
        Promotion.status == promotion_status['active'],\
        Promotion.start_at <= now_timestamp(),\
        Promotion.expire_at >= now_timestamp())).first()

    if promotion is not None:
        contact = db.session.query(Contact).filter(Contact.tenant_id == tenant_id)
        if cid is not None:
            contact = contact.filter(Contact.id == cid)
        
        if phone is not None:
            contact = contact.filter(Contact.phone == convert_phone_number(phone))
        
        contact = contact.first()

        if contact is None:
            return json({
                "messages": [
                    {'text': 'Thành viên không tồn tại'}
                ]
            })

        exist_voucher = None
        if contact is not None:
            # CHECK VOUCHER IS EXIST
            exist_voucher = db.session.query(Coupon).filter(and_(Coupon.tenant_id == tenant_id,\
                Coupon.promotion_id == promotion.id,\
                Coupon.contact_id == contact.id,\
                Coupon.status == promotion_status['active'])).first()

        if exist_voucher is not None:
            return json({
                "promotion_id": str(promotion.id),
                "promotion_name": promotion.promotion_name,
                "coupon_code": exist_voucher.coupon_code
            })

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
    else:
        messages = []

    return json({
        "messages": messages
    })


# {'$and': [{'promotion_id': {'$eq': '06e17bc2-ac14-4ca7-b308-cbf0368b1aed'}}]}
@app.route('/api/v1/coupon/export', methods=['POST'])
async def export_coupon(request):
    body_data = request.json

    promotion_id = None
    if body_data.get('$and') is not None and isinstance(body_data['$and'], list):
        for d in body_data['$and']:
            if d.get('promotion_id') is not None and d['promotion_id'].get('$eq') is not None:
                promotion_id = d['promotion_id']['$eq']

    dataFrame = {
        'coupon_code': [],
        'coupon_start_at': [],
        'coupon_expire_at': [],
        'promotion_name': [],
        'contact_name': [],
        'contact_phone': [],
        'status': []
    }

    query_results = db.session.query(Coupon).filter(Coupon.tenant_id == app.config.get('TENANT'))
    if promotion_id is not None:
        query_results = query_results.filter(Coupon.promotion_id == promotion_id)

    query_results = query_results.all()

    folder_name = timestamp_to_string(now_timestamp(), '%Y-%m-%d')
    if folder_name is not None:
        if not os.path.exists('/usr/share/nginx/lalanowstatic/crm/file/coupon_code/' + folder_name):
            os.makedirs('/usr/share/nginx/lalanowstatic/crm/file/coupon_code/' + folder_name)

    if query_results is not None:
        for coupon in query_results:
            path = get_barcode_png(str(coupon.coupon_code), '/usr/share/nginx/lalanowstatic/crm/file/coupon_code/' + folder_name + '/' + str(coupon.coupon_code))
            # qrcode.make(str(coupon.coupon_code))
            dataFrame['coupon_code'].append(str(coupon.coupon_code))
            dataFrame['coupon_start_at'].append(timestamp_to_string(coupon.coupon_start_at, '%d/%m/%Y') if coupon.coupon_start_at is not None else '')
            dataFrame['coupon_expire_at'].append(timestamp_to_string(coupon.coupon_expire_at, '%d/%m/%Y') if coupon.coupon_expire_at is not None else '')
            dataFrame['promotion_name'].append(str(coupon.promotion_name) if coupon.promotion_name is not None else '')
            dataFrame['contact_name'].append(str(coupon.contact_name) if coupon.contact_name is not None else '')
            dataFrame['contact_phone'].append(convert_phone_number(coupon.contact_phone, '84') if coupon.contact_phone is not None else '')
            dataFrame['status'].append(coupon.status if coupon.status is not None else '')

    # HANDLE ZIP DIRECTORY
    # zip_dir(folder_name, '/usr/share/nginx/lalanowstatic/crm/file/coupon_code/' + folder_name)

    file_name = export_excel(dataFrame, 'COUPONCODE-' + timestamp_to_string(now_timestamp(), "%Y-%m-%d-%H-%M-%S"))
    return json({
        'url': app.config.get('FILE_STORAGE_URL') + file_name,
        'zip_coupon': ''
    })
