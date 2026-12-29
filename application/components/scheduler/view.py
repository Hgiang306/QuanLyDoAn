import copy
from sqlalchemy import or_, and_
from gatco.response import json, text, html
from gatco_restapi.helpers import to_dict
from application.extensions import apimanager
from application.server import app
from application.database import db
from application.common.constants import ERROR_CODE, ERROR_MSG
from application.components.base import verify_access, get_current_tenant, pre_filter_by_tenant,\
    pre_post_set_tenant_id
from application.common.helpers import now_timestamp
#MODELS
from application.components import Scheduler


apimanager.create_api(
    Scheduler,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(
        GET_SINGLE=[verify_access, pre_filter_by_tenant],
        GET_MANY=[verify_access, pre_filter_by_tenant],
        POST=[verify_access, pre_post_set_tenant_id],
        PUT_SINGLE=[verify_access]),
    postprocess=dict(
        GET_MANY=[],
        POST=[],
        PUT_SINGLE=[],
        DELETE_SINGLE=[]),
    collection_name='scheduler')
