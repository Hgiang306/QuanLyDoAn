import os, requests, ujson
import random, string, aiofiles
from datetime import datetime
from sqlalchemy import and_, or_
from gatco.response import json
from gatco import Blueprint
from gatco.response import json, text, html
from gatco_restapi.helpers import to_dict
from application.extensions import apimanager
from application.extensions import auth
from application.database import db
from application.server import app
from .model import Configuration, ConnectionApp
from application.common.constants import ERROR_CODE, ERROR_MSG, STATUS_CODE
from application.common.helpers import get_local_today
from application.components.base import verify_access, pre_post_set_tenant_id, pre_filter_by_tenant


def get_3nd_auth(app_key, **kw):
    today = datetime.now()
    connected_app = ConnectionApp.query.filter(and_(or_(ConnectionApp.expired_at == None,
                                                        ConnectionApp.app_id == str(
                                                            app_key),
                                                        ConnectionApp.expired_at >= today),
                                                    ConnectionApp.deleted == False)).first()

    return to_dict(connected_app)


def generate_number_id(num=16):
    code = ''.join(random.choice(string.digits) for _ in range(num))
    return code


def generate_hash_key(num=64, uppercase=True):
    code = ""

    if uppercase == True:
        code = ''.join(random.choice(string.ascii_uppercase +
                                     string.digits) for _ in range(num))
    else:
        code = ''.join(random.choice(string.ascii_lowercase +
                                     string.digits) for _ in range(num))

    return code


def veridy_app_data(data=None, **kw):
    if data is not None:
        if 'app_id' in data and data['app_id'] is None:
            data['app_id'] = generate_number_id(16)
        if 'secret_key' in data and data['secret_key'] is None:
            data['secret_key'] = generate_hash_key(64, True)


def get_contact_code_prefix(tenant_id=None, **kw):
    try:
        config = db.session.query(Configuration.data['contact_code_prefix']).filter(Configuration.tenant_id == tenant_id).first()
        return to_dict(config)[0]
    except:
        return None

def get_contact_code_length(tenant_id=None, **kw):
    try:
        config = db.session.query(Configuration.data['contact_code_length']).filter(Configuration.tenant_id == tenant_id).first()
        return to_dict(config)[0]
    except:
        return None


def get_card_id_length(tenant_id=None, **kw):
    try:
        config = db.session.query(Configuration.data['contact_card_id_len']).filter(Configuration.tenant_id == tenant_id).first()
        return to_dict(config)[0]
    except:
        return None

def get_score_config(tenant_id=None, **kw):
    try:
        config = db.session.query(Configuration.data['score']).filter(Configuration.tenant_id == tenant_id).first()
        return to_dict(config)[0]
    except:
        return None

def allow_promotion_by_contact_info(tenant_id=None, **kw):
    try:
        config = db.session.query(Configuration.data['promotion_by_contact_info']).filter(Configuration.tenant_id == tenant_id).first()
        return to_dict(config)[0]
    except:
        return False

def get_chatbot_integrating_info(tenant_id=None, **kw):
    try:
        config = db.session.query(Configuration.data['chatbot']).filter(Configuration.tenant_id == tenant_id).first()
        return to_dict(config)[0]
    except:
        return None

def get_ipos_integrating_info(tenant_id=None, **kw):
    try:
        config = db.session.query(Configuration.data['ipos']).filter(Configuration.tenant_id == tenant_id).first()
        return to_dict(config)[0]
    except:
        return None

def get_stringee_integrating_info(tenant_id=None, **kw):
    try:
        config = db.session.query(Configuration.data['stringee']).filter(Configuration.tenant_id == tenant_id).first()
        return to_dict(config)[0]
    except:
        return None


@app.route("/api/v1/configuration/save", methods=["OPTIONS", "POST"])
async def save_config(request):
    data = request.json
#     try:
    if data is None:
        return json({
            "error_code": ERROR_CODE['NULL_ERROR'],
            "error_message": ERROR_MSG['NULL_ERROR']
        }, status=STATUS_CODE['ERROR'])

    config = Configuration.query.filter().first()
    if config is None:
        config = Configuration()

    if config is not None and (config.app_key is None or (data.get('app_key') is not None and config.app_key == data.get('app_key'))):
        if config.app_key is None and data.get('app_key') is not None:
            config.app_key = data['app_key']
        if 'app_secret' in data and data['app_secret'] is not None:
            config.app_secret = data['app_secret']

    if 'category' in data and data['category'] is not None:
        config.category = data['category']
    if 'token' in data and data['token'] is not None:
        config.token = data['token']
    if 'data' in data:
        config.data = data['data']

    db.session.add(config)
    db.session.commit()

    return json({
        "message": "success"
    }, status=STATUS_CODE['OK'])
#     except:
#         return json({
#             "error_code": ERROR_CODE['EXCEPTION'],
#             "error_message": ERROR_MSG['EXCEPTION']
#         }, status=STATUS_CODE['ERROR'])


apimanager.create_api(Configuration,
                      methods=['GET', 'POST', 'DELETE', 'PUT'],
                      url_prefix='/api/v1',
                      preprocess=dict(GET_SINGLE=[verify_access, pre_filter_by_tenant],
                                      GET_MANY=[verify_access, pre_filter_by_tenant],
                                      POST=[verify_access, pre_post_set_tenant_id],
                                      PUT_SINGLE=[verify_access, pre_post_set_tenant_id]),
                      collection_name='configuration')


apimanager.create_api(ConnectionApp,
                      methods=['GET', 'POST', 'DELETE', 'PUT'],
                      url_prefix='/api/v1',
                      preprocess=dict(GET_SINGLE=[verify_access, pre_filter_by_tenant],
                                      GET_MANY=[verify_access, pre_filter_by_tenant],
                                      POST=[veridy_app_data, pre_post_set_tenant_id],
                                      PUT_SINGLE=[veridy_app_data]),
                      collection_name='connection_app')
