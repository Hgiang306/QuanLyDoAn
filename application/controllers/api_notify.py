from application.controllers.helpers.helper_common import (data_validation,gen_name_for_search,add_tenant_id,
        postprocess_gen_stt,cookie_current_uid,filter_tenant_id,cookie_tenant_id)
from application.extensions import apimanager
from application.models.models import *
from application.models.model_category import *
from application.models.model_manage import *

# from application.extensions import auth
from application.database import redisdb, db
from gatco_restapi.helpers import to_dict
# from os.path import dirname, basename, isfile, join
# import string
from math import floor
import time
from gatco.response import json, text, html
from application.server import app
from application.controllers.api_manager import (auth_func,auth_func_admin,deny_request)

### Notify
apimanager.create_api(collection_name='notify', model=Notify,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func, gen_name_for_search, add_tenant_id],
            PUT_SINGLE=[auth_func, gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[deny_request]),
        postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)


@app.route('/api/v1/gen_notify_template', methods=["GET"])
async def gen_notify_template(request, user_id = None):
    tenant_id = cookie_tenant_id(request)
    if tenant_id is None:
        return json({"error_code": "TENANT_ID_MISSED", "error_message":"Tenant id is missing"}, status=520)

    print('gen_notify_template=======================================')
    gen_notify_template_uid = redisdb.get("gen_notify_template")
    if gen_notify_template_uid is not None:
        return json({"error_code": "IN_PROGRESS", "error_message":"The process is in progress"}, status=520)
    current_uid = cookie_current_uid(request)
    if current_uid is None:
        return json({"error_code": "SESSION_EXPIRED", "error_msg": "Hết phiên làm việc, vui lòng đăng nhập lại!"}, status=520)
    # if not check_role_or(uid,['dieu_phoi_vien', 'admin']):
    #     return json({"error_code": "ERROR_PERMISSION", "error_message":"Permission deny!"}, status=520)
    
    p = redisdb.pipeline()
    p.set("gen_notify_template",current_uid)
    p.expire("gen_notify_template",600)
    p.execute()
    
    methods = ["post" , "put" , "delete"]
    # methods = ["POST" , "PUT" , "DELETE"]
          
    for cls in [cls for cls in db.Model._decl_class_registry.values() if isinstance(cls, type) and issubclass(cls, db.Model)]:
        class_name = cls.__name__
        table_name = cls.__table__.name
        print('classname: ', class_name, table_name)
        # if not class_name:
        #     continue
        if not table_name:
            continue
        for method in methods:
            notify_no = table_name + "_" + method
            notify_item =  db.session.query(Notify).filter(Notify.notify_no==notify_no).\
                filter(Notify.tenant_id==tenant_id).first()
            if notify_item is not None:
                continue
            notify_ = Notify(tenant_id=tenant_id,notify_no=notify_no,notify_type="email",title=notify_no,
                title_for_search=notify_no,content=notify_no)
            notify_.plan_send_at = floor(time.time())
            notify_.expired_at = floor(time.time())
            db.session.add(notify_)
            db.session.flush()
    db.session.commit()

    return json({}, status=200)
### generate nottification (NotifyUser-notify_user) 
async def gen_nottification(request=None, result=None, data=None, Model=None, instance_id=None, **kw):
    login_user_id = cookie_current_uid(request)
    employee = None
    if login_user_id is not None:
        employee = db.session.query(Employee).filter(Employee.login_user_id==login_user_id).first()
        if employee is None: 
            print("employee is None")

    class_name = Model.__name__
    table_name = Model.__table__.name
    print('classname: ', class_name, table_name)
    # if not class_name:
    #     continue
    if not table_name:     
        return None   
        # return json({"error_code": "DATA_INVALID", "error_message": "Table name is missing"}, status=520)
    # for method in methods:
    #     notify_no = table_name + "_" + method
    
    # notify_user = NotifyUser()
    prev_data = []
    curr_data = []
    if request.method == 'PUT':
        notify_no = table_name + "_put"
        notify = db.session.query(Notify).filter(Notify.notify_no==notify_no).first()
        if notify is None: 
            return None   
            # return json({"error_code": "DATA_INVALID", "error_message": "Notify is not existed"}, status=520)
        for item in data.items():
            if item[0] not in ['created_at', 'updated_at', 'name_for_search'] and type(item[1]) != dict and type(item[1]) != list:
                curr_data.append(item)
            
        for employee in notify.recipient:            
            print("recipient===========",employee)
            notify_user = NotifyUser()
            notify_user.notify_id = str(notify.id)
            notify_user.notify_no = notify.notify_no
            notify_user.notify_type = notify.notify_type
            notify_user.title = notify.title
            notify_user.title_for_search = notify.title_for_search
            notify_user.content = notify.content        
            notify_user.plan_send_at = notify.plan_send_at
            notify_user.expired_at = notify.expired_at
            notify_user.tenant_id = notify.tenant_id            
            notify_user.curr_data = curr_data

            notify_user.user_id = str(employee.id) 
            notify_user.user_phone = employee.work_phone_number
            notify_user.user_email = employee.email
            db.session.add(notify_user)
            db.session.flush()

    elif request.method == 'POST':
        notify_no = table_name + "_post"
        notify = db.session.query(Notify).filter(Notify.notify_no==notify_no).first()
        if notify is None: 
            return None   
        for item in data.items():
            if item[0] not in ['created_at', 'updated_at', 'name_for_search'] and type(item[1]) != dict and type(item[1]) != list:
                curr_data.append(item)
        for employee in notify.recipient:
            print("recipient===========",employee)
                
            notify_user = NotifyUser()
            notify_user.notify_id = str(notify.id)
            notify_user.notify_no = notify.notify_no
            notify_user.notify_type = notify.notify_type
            notify_user.title = notify.title
            notify_user.title_for_search = notify.title_for_search
            notify_user.content = notify.content        
            notify_user.plan_send_at = notify.plan_send_at
            notify_user.expired_at = notify.expired_at
            notify_user.tenant_id = notify.tenant_id            
            notify_user.curr_data = curr_data

            notify_user.user_id = str(employee.id) 
            notify_user.user_phone = employee.work_phone_number
            notify_user.user_email = employee.email
            db.session.add(notify_user)
            db.session.flush()

    elif request.method == 'DELETE':
        notify_no = table_name + "_delete"
        notify = db.session.query(Notify).filter(Notify.notify_no==notify_no).first()
        if notify is None: 
            return None   
        old_result = eval(Model.__name__).query.filter(eval(Model.__name__).id == instance_id).first()
        old_result_dict = to_dict(old_result)
        for item in old_result_dict.items():
            if item[0] not in ['created_at', 'updated_at', 'name_for_search'] and type(item[1]) != dict and type(item[1]) != list:
                prev_data.append(item)
        for employee in notify.recipient:                      
            print("recipient===========",employee)
            notify_user = NotifyUser()
            notify_user.notify_id = str(notify.id)
            notify_user.notify_no = notify.notify_no
            notify_user.notify_type = notify.notify_type
            notify_user.title = notify.title
            notify_user.title_for_search = notify.title_for_search
            notify_user.content = notify.content        
            notify_user.plan_send_at = notify.plan_send_at
            notify_user.expired_at = notify.expired_at
            notify_user.tenant_id = notify.tenant_id            
            notify_user.prev_data = prev_data

            notify_user.user_id = str(employee.id) 
            notify_user.user_phone = employee.work_phone_number
            notify_user.user_email = employee.email
            db.session.add(notify_user)
            db.session.flush()

    db.session.commit()


@app.route('/api/v1/get_list_notify_no', methods=["GET"])
async def get_list_notify_no(request):
    tenant_id = cookie_tenant_id(request)
    if tenant_id is None:
        return json({"error_code": "TENANT_ID_MISSED", "error_message":"Tenant id is missing"}, status=520)

    result = []
    methods = ["post" , "put" , "delete"]
    # methods = ["POST" , "PUT" , "DELETE"]   
    count = 0      
    for cls in [cls for cls in db.Model._decl_class_registry.values() if isinstance(cls, type) and issubclass(cls, db.Model)]:
        count = count + 1
        table_name = cls.__table__.name
        if not table_name:
            continue
        for method in methods:
            notify_no = table_name + "_" + method
            result.append({"notify_no":notify_no})
        if count == 7:
            break

    return json(result, status=200)


# def filter_log_system(request=None,search_params={},**kw):
#     if not "filters" in search_params: 
#             search_params["filters"] = {}   
#     if not "$and" in search_params["filters"]: 
#         search_params["filters"]["$and"] = []
#     type=''
#     # search_params["filters"]["$and"].append({"project_id": {"$in": project_ids}})
#     search_params["filters"]["$and"].append( {
#         "type": {
#             "$isnull":""
#         }
#     })
 
# def filter_log_gitlab (request=None,search_params={},**kw):
#     if not "filters" in search_params: 
#             search_params["filters"] = {}   
#     if not "$and" in search_params["filters"]: 
#         search_params["filters"]["$and"] = []
#     # search_params["filters"]["$and"].append({"project_id": {"$in": project_ids}})
#     search_params["filters"]["$and"].append( {
#         "type": {
#             "$eq": "gitlab"
#         }
#     })


# @app.route('/admin/api/v1/log_delete', methods=["POST"])
# async def log_delete(request):
#     uid = current_uid(request)
#     if not check_role(uid, 'admin'):
#         return json({"error_message": "Tài khoản của bạn không có quyền truy cập!.", "error_code": "Permission deny"}, status=520)

#     data = request.json
#     for id in data:
#         log = Log.query.filter(Log.id == id).first()
#         db.session.delete(log)
#     db.session.commit()
#     return json({})

# @app.route('/admin/api/v1/log_delete_all', methods=["POST"])
# async def log_delete_all(request):
#     uid = current_uid(request)
#     if not check_role(uid, 'admin'):
#         return json({"error_message": "Tài khoản của bạn không có quyền truy cập!.", "error_code": "Permission deny"}, status=520)
#     # data = request.json
#     # for id in data:
#     db.session.query(Log).filter(Log.type ==None).delete()
#     db.session.commit()
#     return json({})


