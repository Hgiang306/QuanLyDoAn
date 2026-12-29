import requests, ujson
from datetime import datetime
from sqlalchemy import or_, and_
from sqlalchemy.sql import func
from gatco.response import json
from application.server import app
from application.database import db, redis_db
from gatco_restapi.helpers import to_dict
from application.common.helpers import now_timestamp
from application.components.base import get_current_tenant, verify_access
from application.common.constants import ERROR_CODE, ERROR_MSG
from application.components.ranking.view import daily_check_ranking
# MODEL
from application.components.scheduler.model import Scheduler



@app.route('/api/v1/scheduler/filter')
async def filter_scheduled_job(request):
    current_tenant = get_current_tenant(request)

    # URL = app.config.get('UPGO_SCHEDULED_STORE_URL') + '/api/v1/task/get'
    # response = requests.get(URL, params={'q': params})
    # if response.status_code == 200:
    #     return json(response.json())
    # query_state = db.session.query(Scheduler).filter(and_(Scheduler.tenant_id == tenant_id))

    return json([])


@app.route('/api/v1/create_schedule', methods=['POST'])
async def create_scheduled_job(request):

    body_data = request.json

    URL = app.config.get('UPGO_SCHEDULED_STORE_URL') + '/api/v1/task/create'
    response = requests.post(URL, json=body_data)
    if response.status_code == 200:
        return json(response.json())

    return json(None)


@app.route('/api/v1/update_schedule/<id>', methods=['PUT'])
async def update_scheduled_job(request, id):
    body_data = request.json
    if id is None:
        return json({
            "error_code": "INVALID_DATA",
            "error_message": "id is required to update"
        }, status=520)

    URL = app.config.get('UPGO_SCHEDULED_STORE_URL') + '/api/v1/task/update/' + id
    response = requests.put(URL, json=body_data)
    if response.status_code == 200:
        return json(response.json())

    return json(None)


@app.route('/api/v1/delete_schedule/<id>', methods=['DELETE'])
async def delete_scheduled_job(request, id):
    if id is None:
        return json({
            "error_code": "INVALID_DATA",
            "error_message": "id is required to delete"
        }, status=520)

    URL = app.config.get('UPGO_SCHEDULED_STORE_URL') + '/api/v1/task/delete/' + id
    response = requests.delete(URL)
    if response.status_code == 200:
        return json(response.json())

    return json(None)


@app.route('/api/v1/scheduler/trigger', methods=['POST'])
async def trigger_schedule(request):
    body_data = request.json

    print ("body_data: ", body_data)
    return json({})



@app.route('/api/v1/daily_schedule/trigger', methods=['POST'])
async def trigger_daily_schedule(request):
    body_data = request.json
    print ("daily_schedule body_data: ", body_data)
    
    tenant_id = 'lalanow'
    # CALCULATE RANKING
    daily_check_ranking(tenant_id, body_data)

    return json({})


# {
#     'interval': '@hourly',
#     'timestamp': 1621936814070.356,
#     'datetime': {
#         'year': 2021,
#         'month': 5,
#         'day': 25,
#         'hour': 17,
#         'minute': 0
#     }
# }
@app.route('/api/v1/hourly_schedule/trigger', methods=['POST'])
async def trigger_daily_schedule(request):
    body_data = request.json
    print ("hourly_schedule body_data: ", body_data)

    nowtime = now_timestamp()
    last_sync_salesorder_time = redis_db.get('sync_salesorder_time')
    if last_sync_salesorder_time is None or str(last_sync_salesorder_time) == "":
        last_sync_salesorder_time = 0
    else:
        last_sync_salesorder_time = int(redis_db.get('sync_salesorder_time'))
    
    print (last_sync_salesorder_time, type(last_sync_salesorder_time))
    if app.config.get('ENVIRONMENT') == 'lalanow':
        # REQUEST TO SYNC SALESORDER
        params = {
            'tid': 'lalanow',
            'timestamp': last_sync_salesorder_time
        }
        print ('CALLING... /lalanow/api/sync/hourly/salesorder')
        requests.get(app.config.get('HOST') + '/lalanow/api/sync/hourly/salesorder', params=params)

    redis_db.set('sync_salesorder_time', str(nowtime))

    return json({})
