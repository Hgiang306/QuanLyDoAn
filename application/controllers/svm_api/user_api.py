# import time
# import json as json_load
# import requests
# from sqlalchemy import and_, or_, literal, func, distinct
# from gatco.response import json, text, html
# from application.extensions import apimanager
# from application.extensions import auth
# from application.database import db
# from application.server import app
# from gatco_restapi.helpers import to_dict
# import uuid
# from application.common.constants import STATUS_CODE, ERROR_CODE, ERROR_MSG
# from application.components.base import verify_access, get_current_tenant, pre_filter_by_tenant, pre_post_set_tenant_id,\
#     pre_filter_by_deleted, ACCESS_TOKEN , get_current_user
# from application.common.helpers import now_timestamp
# from application.components import Configuration, User, Permission, Role, Workstation,\
#     Tenant, TenantUserRelation, UserGroup, UserGroupRelation

# user_include_attrs = ['id', 'display_name', 'phone', 'email', 'gender', 'birthday', 'avatar_url']

# @auth.user_loader
# def user_loader(token):
#     if token is not None:
#         if 'exprire' in token:
#             if token['exprire'] < time.time():
#                 return None
#             del(token["exprire"])
#         return token
#     return None

# @app.route('/logout')
# async def logout(request):
#     try:
#         current_user = get_current_user(request)
#         if current_user is not None:
#             user_id = current_user.get('id')
#         auth.logout_user(request)
#         request['session']['current_tenant_id'] = None
#     except:
#         pass
#     return json({})


# @app.route('/current_user')
# async def get_current_user_api(request):
#     # if app.config.get('ENVIRONMENT') == 'development':
#     #     return json({
#     #         "id":"6791cd13-2b27-4f08-b557-c4c8d25821c3",
#     #         "created_at": 1589273357727,
#     #         "created_by": None,
#     #         "display_name": "Thái",
#     #         "phone": "84344956594",
#     #         "email": "thanhthaidev@gmail.com",
#     #         "role": None,
#     #         "birthday": "2021-01-01",
#     #         "gender": "male",
#     #         "avatar_url": "https://upstart.vn/static/upload/accounts/024348669591596314418623.png",
#     #         "department": None,
#     #         "signature": None,
#     #         "address_street": None,
#     #         "address_city": None,
#     #         "address_state": None,
#     #         "address_country": "VN",
#     #         "address_postalcode": None,
#     #         "tz": None,
#     #         "theme": None,
#     #         "language": None,
#     #         "time_zone": None,
#     #         "config_data": {},
#     #          "tenants": [
#     #         {
#     #             "id": "tn8786956760899883",
#     #             "tenant_no": "tn8786956760899883",
#     #             "tenant_name": "Thai test",
#     #             "business_line": "restaurant",
#     #             "phone": None,
#     #             "email": None,
#     #             "image_url": None,
#     #             "address": None,
#     #             "district_code": None,
#     #             "district": None,
#     #             "city_code": None,
#     #             "city": None,
#     #             "country": None,
#     #             "description": None,
#     #             "active": true,
#     #             "extra_data": None,
#     #             "created_at": 1716826025181,
#     #             "created_by": "6791cd13-2b27-4f08-b557-c4c8d25821c3",
#     #             "updated_at": None,
#     #             "deleted_at": None,
#     #             "role": "admin",
#     #             "status": "active"
#     #         }],
#     #         "current_tenant_id": "tn8786956760899883"
#     #     })

#     current_user = auth.current_user(request)
#     if current_user is None:
#         return json({
#             "error_code": 'SESSION_EXPIRED',
#             "error_message": "Phiên làm việc hết hạn"
#         }, status=STATUS_CODE['AUTH'])

#     current_tenant_id = request['session'].get('current_tenant_id', None)
#     current_tenant = get_current_tenant(request)
#     if current_tenant is not None and 'error_code' in current_tenant:
#         return json({
#             'error_code': 'TENANT_UNKNOWN',
#             'error_message': 'Thông tin yêu cầu không xác định'
#         }, status=STATUS_CODE['AUTH'])

#     tenant_list = []
#     print("current_tenant:", current_tenant)
#     response = requests.get(app.config.get('UPGO_ACCOUNT_URL') + '/api/v1/me/tenants',\
#         params={'id': current_user.get('id'), 'access_token': "MhZBy93zMUa5UwpLB3G2qYxFNSAdZpvCwk1UhUhREfMmB1W0SsR8eeDRV1VKggaBo1jtLrbeuNqWDaKlsrkwuLefDXNH1O8dDiwfxxhP9vBCwaLOrT9JvbOWWstN4sQv"})
#     print("params:", {'id': current_user.get('id'), 'access_token': ACCESS_TOKEN})
#     print("url:", app.config.get('UPGO_ACCOUNT_URL'))
#     print("response status_code:", response.status_code)
#     print("response text:", response.text)
#     if response.status_code == 200:
#         tenant_list = response.json()
#         if tenant_list is not None:
#             for _ in tenant_list:
#                 # CHECK EXIST IN CRM
#                 tenant = db.session.query(Tenant).filter(and_(Tenant.id == _.get('id')))
#                 is_exist = db.session.query(literal(True)).filter(tenant.exists()).scalar()
#                 if is_exist == True:
#                     # UPDATE
#                     tenant.update({
#                         "tenant_name": _.get('tenant_name'),
#                         "business_line": _.get('business_line'),
#                         "image": _.get('image_url')
#                     })
#                 else:
#                     # CREATE
#                     new_tenant = Tenant()
#                     new_tenant.id = _.get('id')
#                     new_tenant.tenant_no = _.get('tenant_no')
#                     new_tenant.business_line = _.get('business_line')
#                     new_tenant.tenant_name = _.get('tenant_name')
#                     new_tenant.image = _.get('image_url')
#                     db.session.add(new_tenant)
#                     db.session.flush()
#             db.session.commit()

#     current_user_info = None
#     # CHECK USER EXIST
#     user = db.session.query(User).filter(and_(User.id == current_user.get('id')))
#     is_user_exist = db.session.query(literal(True)).filter(user.exists()).scalar()

#     if is_user_exist is not True:
#         new_user = User()
#         for key in current_user:
#             if hasattr(new_user, key) and key not in ['tenants']:
#                 setattr(new_user, key, current_user[key])

#         db.session.add(new_user)
#         db.session.commit()
#         current_user_info = to_dict(new_user)
#     else:
#         temp_user = User()
#         update_data = {}
#         for key in current_user:
#             if hasattr(temp_user, key) and key not in ['id', 'tenants']:
#                 update_data[key] = current_user[key]
#         user.update(update_data)
#         db.session.commit()
#         current_user_info = to_dict(user.first())

#     current_user_info['current_tenant_id'] = current_tenant_id
#     current_user_info['tenants'] = tenant_list

#     if isinstance(tenant_list, list) and len(tenant_list) > 0:
#         try:
#             for _ in tenant_list:
#                 checking_tenant_id = _.get('id')
#                 # CHECK ROLE
#                 role = db.session.query(Role).filter(and_(Role.role_code == _.get('role'), Role.tenant_id == checking_tenant_id)).first()
#                 if role is None:
#                     role = Role()
#                     role.role_code = _.get('role')
#                     role.role_name = _.get('role')
#                     role.tenant_id = checking_tenant_id
#                     db.session.add(role)
#                     db.session.commit()

#                 # CHECK TENANT USER
#                 tenant_user = db.session.query(TenantUserRelation).filter(and_(TenantUserRelation.tenant_id == checking_tenant_id,\
#                     TenantUserRelation.user_id == current_user_info.get('id')))
#                 is_tenant_user_exist = db.session.query(literal(True)).filter(tenant_user.exists()).scalar()
#                 if is_tenant_user_exist is not True:
#                     new_tenant_user = TenantUserRelation()
#                     new_tenant_user.tenant_id = checking_tenant_id
#                     new_tenant_user.user_id = current_user_info.get('id')
#                     new_tenant_user.role_id = role.id
#                     new_tenant_user.status = 'active'
#                     db.session.add(new_tenant_user)
#                     db.session.flush()
#                 else:
#                     tenant_user.update({
#                         'role_id': role.id
#                     })
#                     db.session.flush()
#             db.session.commit()
#         except:
#             pass

#     return json(current_user_info)


# @app.route("/api/v1/user/attrs", methods=["PUT"])
# async def update_properties(request):
#     verify_access(request)

#     if request.method == "OPTIONS":
#         return json(None)
#     try:
#         data = request.json
#         if data is None or 'id' not in data or data['id'] is None:
#             return json({"error_code": ERROR_CODE['DATA_FORMAT'], "error_message": ERROR_MSG['DATA_FORMAT']}, status=STATUS_CODE['ERROR'])

#         contact = User.query.get(data['id'])
#         if contact is not None:
#             for name, value in data.items():
#                 if name != 'id':
#                     setattr(contact, name, value)

#             db.session.add(contact)
#             db.session.commit()

#             return json({"message": "success"})
#     except:
#         return json({"error_code": ERROR_CODE['EXCEPTION'], "error_message": ERROR_MSG['EXCEPTION']}, status=STATUS_CODE['ERROR'])


# @app.route("/api/v1/verify-info", methods=["OPTIONS", "GET"])
# async def verify_info(request):
#     if request.method == "OPTIONS":
#         return "OK"

#     configuration = Configuration.query.filter().first()

#     if configuration is not None and (configuration.app_key is None or configuration.app_secret is None):
#         return json({
#             "error_code": ERROR_CODE['NOT_FOUND'],
#             "error_message": ERROR_MSG['NOT_FOUND']
#         }, status=STATUS_CODE['ERROR'])

#     else:
#         # PING ACCOUNT TO UPDATE SOME CHANGES
#         pass

#     return json({
#         "message": "OK"
#     }, status=STATUS_CODE['OK'])



# @app.route('/api/v1/user/filters', methods=['POST', 'GET'])
# async def user_filters(request):
#     params = request.args.get('params')
#     if params is not None:
#         result = []
#         user = db.session.query(User).filter(or_(User.display_name.like(params + "%"), \
#         User.email.like(params + "%"), \
#         User.phone.like(params + "%"))).all()

#         if user is not None:
#             for u in user:
#                 result.append(to_dict(u))

#         return json(result)

#     return json({})


# @app.route('/api/v1/user_tenant_relation/get', methods=['GET'])
# async def get_user_tenant_relation(request):
#     verify_access(request)
#     current_tenant = get_current_tenant(request)
#     if current_tenant is None or 'error_code' in current_tenant:
#         return json({
#             'error_code': 'TENANT_UNKNOWN',
#             'error_message': 'Không thể truy xuất dữ liệu'
#         }, status=523)
#     current_user = get_current_user(request)
#     tenant_id = current_tenant.get('id')
#     page = int(request.args.get('page', 1))
#     results_per_page = int(request.args.get('results_per_page', 25))
#     # order_by = request.args.get('order_by')
#     total = db.session.query(User).filter(and_(User.id == TenantUserRelation.user_id,\
#                                                                         TenantUserRelation.tenant_id == tenant_id)).distinct(User.id).count()
#     tenant_users = db.session.query(User, TenantUserRelation).filter(and_(User.id == TenantUserRelation.user_id,\
#                                                                   TenantUserRelation.tenant_id == tenant_id)).limit(results_per_page).offset(results_per_page * (page - 1)).all()
#     if tenant_users is None:
#         return json([])
#     results = []
#     for user, tenant_user in tenant_users:
#         user_dict = to_dict(user)
#         user_dict['id'] = str(user_dict['id'])
#         user_info = {}
#         for key in user_include_attrs:
#             if key in user_include_attrs:
#                 user_info[key] = user_dict[key]
#         user_info['role'] = tenant_user.role
#         user_info['status'] = tenant_user.status
#         user_info['created_at'] = tenant_user.created_at
#         user_info['extra_data'] = tenant_user.extra_data
#         results.append(user_info)
    
#     return json({
#         'objects': results,
#         'page': page,
#         'results_per_page': results_per_page,
#         'total': total
#     })


# @app.route('/api/v1/user_group_relation/get', methods=['POST', 'GET'])
# async def user_group_relation(request):
#     current_user = auth.current_user(request)
#     if app.config.get('ENVIRONMENT') == 'development':
#         current_user = {
#             "id":"b5920033-e7ad-4545-b1d5-41a9e923b69a",
#             "display_name": "ha toan",
#             "phone": "0348625050",
#             "phone_country_prefix": None,
#             "phone_national_number": None,
#             "email": "thahuy920@gmail.com",
#             "address": None,
#             "role":"admin",
#             "status":"active"
#         }
#     data = request.json
#     user_id = data.get('user_id', None)
#     group_id = data.get('group_id', None)

#     usergrouprelation = db.session.query(UserGroupRelation).filter(and_(UserGroupRelation.user_id==user_id, UserGroupRelation.group_id==group_id)).first()

#     return json(to_dict(usergrouprelation))


# @app.route('/api/v1/get_user_group_relation_add' , methods=['POST' , 'GET'])
# async def get_user_group_relation_add(request):
#     data = request.json
#     current_tenant = get_current_tenant(request)
#     tenant_id = current_tenant.get('id', None)

#     group_id = data.get('group_id')
#     User_groups = db.session.query(UserGroupRelation.user_id).filter(and_(UserGroupRelation.group_id == group_id, UserGroupRelation.tenant_id == tenant_id)).all()

#     if User_groups is not None:
#         user_id_group = []
#         for id in User_groups:
#            user_id_group.append(str(id[0]))

#     users = db.session.query(User).filter(~User.id.in_(user_id_group)).all()
    
#     count = len(users)
#     if users is not None:
#         user = []
#         for u in users:
#             user.append(to_dict(u))
            
#     return json({
#         "num_results": count,
#         "objects" : user ,
#     })


# @app.route('/api/v1/user_group_relation/update', methods=['POST', 'GET'])
# async def get_user_group_relation(request):

#     current_tenant = get_current_tenant(request)
#     tenant_id = current_tenant.get('id')
    
#     data = request.json
#     members = data.get('members')
#     group_id = data.get('group_id')

#     if data.get('type') == 'update':
#         ids_in_relation = []
#         for member in members:
#             ids_in_relation.append(member.get('id'))
#             user_relation = db.session.query(UserGroupRelation).filter(and_(UserGroupRelation.user_id == member.get('id'),\
#                                                                             UserGroupRelation.group_id == group_id),\
#                                                                             UserGroupRelation.tenant_id == tenant_id).first()

#             if user_relation is not None:
#                 user_relation.role = member.get('member_role')
#                 user_relation.tenant_id = tenant_id
#                 db.session.commit()

#             if user_relation is None:
#                 new_user_group_relation = UserGroupRelation()
#                 new_user_group_relation.user_id = member.get('id')
#                 new_user_group_relation.group_id = group_id
#                 new_user_group_relation.role = 'member'
#                 new_user_group_relation.status = 'active'
#                 new_user_group_relation.tenant_id = tenant_id

#                 db.session.add(new_user_group_relation)
#                 db.session.commit()
#                 ids_in_relation.append(new_user_group_relation.id)
#         # db.session.query(UserGroupRelation).filter(~UserGroupRelation.user_id.in_(ids_in_relation), UserGroupRelation.group_id == group_id).delete(synchronize_session=False)  
#         db.session.commit()

#     if data.get('type') == 'delete':
#         id_user = data.get('id')
#         db.session.query(UserGroupRelation).filter(and_(UserGroupRelation.user_id == id_user, UserGroupRelation.group_id == group_id)).delete(synchronize_session=False)  
#         db.session.commit()

#     #Load list member of group
#     # members 
#     list_user_group = db.session.query(User, UserGroupRelation).filter(and_(UserGroupRelation.group_id == group_id , User.id == UserGroupRelation.user_id, UserGroupRelation.tenant_id == tenant_id)).all()
    
#     count = len(list_user_group)
#     list_user_groups = []
#     if list_user_group is not None:
#         for u , g in list_user_group:
#             user_group = to_dict(u)
#             user_group['member_role'] = g.role
#             user_group['group_id'] = str(g.group_id)
#             user_group['tenant_id'] = g.tenant_id
#             list_user_groups.append(user_group)

#     return json({
#         "num_results": count,
#         "object": list_user_groups
#     })

# @app.route('/api/v1/group_user/create', methods=['POST', 'GET'])
# async def group_user_created(request):
#     data = request.json
#     current_tenant = get_current_tenant(request)
#     tenant_id = current_tenant.get('id', None)
#     if data is None:
#         return json({
#             'error_code': 'PARAMS_ERROR',
#             'error_message': 'Invalid Request'
#         }, status=520)

#     if request.method == "POST":
#         new_user_group = UserGroup()
#         for key in data:
#             if hasattr(new_user_group, key):
#                 if key == 'members' or key == 'member_role':
#                     pass
#                 else:
#                     setattr(new_user_group, key, data[key])

#         # new_user_group.id = group_id
#         new_user_group.created_at = now_timestamp()
#         new_user_group.deleted = False
#         new_user_group.tenant_id = tenant_id
#         db.session.add(new_user_group)
#         db.session.flush()

#         if data.get('members') is not None and isinstance(data.get('members'), list):
#             for member in data.get('members'):
#                 query_group_relation = db.session.query(UserGroupRelation).filter(and_(UserGroupRelation.user_id == member.get('id', None), UserGroupRelation.group_id == new_user_group.id)).first()
#                 if query_group_relation is None:
#                     user_group_relation = UserGroupRelation()
#                     user_group_relation.user_id = member.get('id', None)
#                     user_group_relation.group_id = new_user_group.id
#                     user_group_relation.tenant_id = tenant_id
#                     user_group_relation.role = 'admin'
#                     user_group_relation.status = 'active'

#                     db.session.add(user_group_relation)
#                     db.session.flush()
#                 else:
#                     query_group_relation.role = 'admin'
#                     db.session.add(query_group_relation)

#         db.session.commit()

#         # dict_user_group = to_dict(new_user_group)
#         # dict_user_group['id'] = str(dict_user_group['id'])

#         return json(to_dict(new_user_group))

#     return json({})

# @app.route('/api/v1/user_group/get_by_user', methods=['POST', 'GET'])
# async def user_group_get_by_user(request):
#     current_user = auth.current_user(request)
#     current_tenant = get_current_tenant(request)
#     result = []
#     user_group = db.session.query(UserGroup).join(UserGroupRelation).filter(and_(UserGroup.tenant_id == current_tenant.get('id'), \
#     UserGroupRelation.user_id == current_user.get('id'))).all()

#     if user_group is not None:
#         for _ in user_group:
#             result.append(to_dict(_))
    
#     return json(result)

# async def get_instance_id_group_user(request=None, instance_id=None, result=None, **kw):
#     if result is not None:
#         members = result.get('members', [])
#         group_id = result.get('id', None)
#         role = 'member' # ROLE DEFAULT
#         for mem in members:
#             user_relation = db.session.query(UserGroupRelation).filter(and_(UserGroupRelation.user_id == mem.get('id'), UserGroupRelation.group_id == group_id)).first()
#             if user_relation is not None:
#                 user_relation.role = role
#                 db.session.commit()

#             if user_relation is None:
#                 user_group_relation = UserGroupRelation()
#                 user_group_relation.user_id = user_id
#                 user_group_relation.group_id = group_id
#                 user_group_relation.role = role

#                 db.session.add(user_group_relation)
#                 db.session.commit()

# async def pre_filter_by_user_group(search_params=None, request=None, **kw):
#     current_tenant = get_current_tenant(request)
#     current_user = auth.current_user(request)
#     if current_tenant is None:
#         return json({
#             'error_code': 'NONE_CURRENT_TENANT',
#             'error_message': 'Current tenant not found'
#         }, status=523)
    
#     if app.config.get('ENVIRONMENT') == 'development':
#         current_tenant = {
#             "id": app.config.get('TENANT')
#         }

#     if search_params is None:
#         search_params = {
#             "filters": {}
#         }

#     if 'filters' not in search_params:
#         search_params['filters'] = {}

#     if search_params['filters'].get('$and') is not None:
#         if isinstance(search_params['filters']['$and'], list) != True:
#             search_params['filters']['$and'] = []
#     user_group = db.session.query(UserGroup).join(UserGroupRelation).filter(and_(UserGroup.tenant_id == current_tenant.get('id'), UserGroupRelation.user_id == current_user.get('id'))).all()
    
#     list_group_id = []
#     for ug in user_group:
#         ug = to_dict(ug)
#         list_group_id.append(ug.get('id', None))

#     search_params['filters']['$and'].append({'id': {"$in": list_group_id}})


# async def preprocess_get_many_user(search_params=None, request=None, **kw):
#     current_tenant = get_current_tenant(request)
#     current_user = auth.current_user(request)
#     if current_tenant is None:
#         return json({
#             'error_code': 'NONE_CURRENT_TENANT',
#             'error_message': 'Current tenant not found'
#         }, status=523)
    
#     tenant_id = current_tenant.get('id')
    
#     users = db.session.query(User, TenantUserRelation).filter(and_(User.id == TenantUserRelation.user_id,\
#         TenantUserRelation.tenant_id == tenant_id)).all()

#     results = []
#     if users is not None:
#         for user, tenant_user in users:
#             user_dict = to_dict(user)
#             user_dict['id'] = str(user_dict['id'])
#             user_dict['role'] = tenant_user.role
#             user_dict['status'] = tenant_user.status
#             user_dict['description'] = tenant_user.description
#             results.append(user_dict)

#     return json({
#         "page": 1,
#         "total_pages": 1,
#         "num_results": 1000,
#         "objects": results
#     })


# async def postprocess_get_single_user(request, instance_id=None, result=None, **kw):
#     if result is not None and result.get('id') is not None:
#         current_tenant = get_current_tenant(request)
#         if current_tenant is None:
#             return json({
#             'error_code': 'NONE_CURRENT_TENANT',
#             'error_message': 'Current tenant not found'
#         }, status=523)
#         tenant_user = db.session.query(TenantUserRelation).filter(and_(TenantUserRelation.user_id == result.get('id'),\
#             TenantUserRelation.tenant_id == current_tenant.get('id'))).first()
        
#         if tenant_user is not None:
#             result['role'] = tenant_user.role
#             result['status'] = tenant_user.status
#             result['description'] = tenant_user.description


# async def preprocess_update_user(request, data=None, **kw):
#     if data is not None:
#         current_tenant = get_current_tenant(request)
#         if current_tenant is None:
#             return json({
#             'error_code': 'NONE_CURRENT_TENANT',
#             'error_message': 'Current tenant not found'
#         }, status=523)

#         status = data.get('status', None)
#         role = data.get('role', None)
#         description = data.get('description', None)

#         current_tenant_user = db.session.query(TenantUserRelation).filter(and_(TenantUserRelation.tenant_id == current_tenant.get("id"),\
#             TenantUserRelation.user_id == data.get('id'))).first()
        
#         if current_tenant_user is not None:
#             current_tenant_user.role = role
#             current_tenant_user.status = status
#             current_tenant_user.description = description
#             db.session.commit()

#         return json({
#             "ok": True
#         })

#     return json({
#         "error_code": "",
#         "error_message": ""
#     })



# apimanager.create_api(User,
#                     methods=['GET', 'POST', 'DELETE', 'PUT'],
#                     url_prefix='/api/v1',
#                     preprocess=dict(
#                         GET_SINGLE=[verify_access],
#                         # GET_MANY=[verify_access,preprocess_get_many_user],
#                         GET_MANY=[verify_access],

#                         POST=[verify_access],
#                         PUT_SINGLE=[verify_access, preprocess_update_user]),
#                     postprocess=dict(
#                         GET_MANY=[],
#                         GET_SINGLE=[postprocess_get_single_user]),
#                     collection_name='user')


# apimanager.create_api(Role,
#                       methods=['GET', 'POST', 'DELETE', 'PUT'],
#                       url_prefix='/api/v1',
#                       preprocess=dict(GET_SINGLE=[verify_access, pre_filter_by_tenant],
#                                       GET_MANY=[verify_access, pre_filter_by_tenant],
#                                       POST=[verify_access, pre_post_set_tenant_id],
#                                       PUT_SINGLE=[verify_access]),
#                       collection_name='role')

# apimanager.create_api(Permission,
#                       methods=['GET', 'POST', 'DELETE', 'PUT'],
#                       url_prefix='/api/v1',
#                       preprocess=dict(GET_SINGLE=[verify_access, pre_filter_by_tenant],
#                                       GET_MANY=[verify_access, pre_filter_by_tenant],
#                                       POST=[verify_access, pre_post_set_tenant_id],
#                                       PUT_SINGLE=[verify_access]),
#                       collection_name='permission')

# apimanager.create_api(UserGroup,
#                       methods=['GET', 'POST', 'DELETE', 'PUT'],
#                       url_prefix='/api/v1',
#                       preprocess=dict(GET_SINGLE=[verify_access, pre_filter_by_tenant],
#                                       GET_MANY=[verify_access, pre_filter_by_tenant],
#                                       POST=[verify_access, pre_post_set_tenant_id],
#                                       PUT_SINGLE=[verify_access]),
#                       postprocess=dict(
#                           GET_SINGLE=[],
#                           POST=[get_instance_id_group_user],
#                       ),
#                       collection_name='usergroup')

# apimanager.create_api(UserGroupRelation,
#                       methods=['GET', 'POST', 'DELETE', 'PUT'],
#                       url_prefix='/api/v1',
#                       preprocess=dict(GET_SINGLE=[verify_access, pre_filter_by_tenant],
#                                       GET_MANY=[verify_access, pre_filter_by_tenant],
#                                       POST=[verify_access, pre_post_set_tenant_id],
#                                       PUT_SINGLE=[verify_access]),
#                       collection_name='usergrouprelation')





# # https://crm.upgo.vn/api/scan_users
# @app.route('/api/scan_users')
# async def scan_tenants_users_from_accounts(request):

#     headers = {
#         'Content-Type': 'application/json',
#         'access_token': 'HuMs7KqxvSavVLhf8ZB0a3R3PhjHZ6mxpWNmx2JSKHevijyg8Y68RMZwR74E1eZg'
#     }
#     TENANT_API = "https://account.upgo.vn/api/v1/tenant"
#     tenant_page = 1

#     tenant_count = 0
#     tenant_flag = True
#     while tenant_flag == True:

#         tenant_params = {
#             'page': tenant_page
#         }
#         tenant_response = requests.get(TENANT_API, params=tenant_params, headers=headers)
#         if tenant_response.status_code == 200:
#             tenant_result = tenant_response.json()
#             tenants = tenant_result.get('objects')
#             if tenants is not None and isinstance(tenants, list) and len(tenants) > 0:
#                 tenant_page += 1
#                 for tenant in tenants:
#                     tenant_count += 1
#                     response = requests.get("https://crm.upgo.vn/api/tenant/scan_users", params={"tid": tenant.get('id')}, headers=headers)

#             else:
#                 tenant_flag = False
#         else:
#             tenant_flag = False

#     return json({
#         "tenant_count": tenant_count
#     })


# # https://crm.upgo.vn/api/tenant/scan_users?tid=demo
# @app.route('/api/tenant/scan_users')
# async def scan_tenant_user_from_accounts(request):
#     tenant_id =  request.args.get('tid')

#     headers = {
#         'Content-Type': 'application/json',
#         'access_token': 'HuMs7KqxvSavVLhf8ZB0a3R3PhjHZ6mxpWNmx2JSKHevijyg8Y68RMZwR74E1eZg'
#     }
#     TENANT_API = "https://account.upgo.vn/api/v1/tenant/" + tenant_id
#     TENANT_USERS_API = "https://account.upgo.vn/api/v1/tenant/users"
#     tenant_response = requests.get(TENANT_API, params={}, headers=headers)
#     tenant_result = None
#     if tenant_response.status_code == 200:
#         tenant_result = tenant_response.json()
#         if tenant_result is not None and tenant_result.get('id') is not None:
#             # CHECK TENANT EXIST IN CRM
#             checking_tenant = db.session.query(Tenant).filter(Tenant.id == tenant_result.get('id')).first()
#             if checking_tenant is None:
#                 new_tenant = Tenant()
#                 new_tenant.id = tenant_result.get('id')
#                 new_tenant.tenant_no = tenant_result.get('tenant_no')
#                 new_tenant.tenant_name = tenant_result.get('tenant_name')
#                 if tenant_result.get('business_line', None) is not None and len(tenant_result.get('business_line')) < 50:
#                     new_tenant.business_line = tenant_result.get('business_line')
#                 else:
#                     new_tenant.business_line = None
#                 new_tenant.image = tenant_result.get('image_url')
#                 db.session.add(new_tenant)
#                 db.session.flush()

#             tenant_users_response = requests.get(TENANT_USERS_API, params={'tid': tenant_result.get('id')}, headers=headers)
#             if tenant_users_response.status_code == 200:
#                 account_tenant_users = tenant_users_response.json()
#                 if account_tenant_users is not None:
#                     for tenant_user in account_tenant_users:
#                         # CHECK USER EXIST
#                         checking_user = db.session.query(User).filter(User.id == tenant_user.get('id')).first()
#                         if checking_user is None:
#                             # CREATE NEW USER
#                             new_user = User()
#                             for key in tenant_user:
#                                 if hasattr(new_user, key):
#                                     setattr(new_user, key, tenant_user[key])

#                             db.session.add(new_user)
#                             db.session.flush()
#                             # NEW TENANT USER RELATION
#                             new_tenant_user_relation = TenantUserRelation()
#                             new_tenant_user_relation.user_id = new_user.id
#                             new_tenant_user_relation.tenant_id = tenant_result.get('id')
#                             new_tenant_user_relation.phone = tenant_user.get('phone')
#                             new_tenant_user_relation.role = "member"
#                             if tenant_user.get("active") == True:
#                                 new_tenant_user_relation.status = 'active'
#                             else:
#                                 new_tenant_user_relation.status = 'deactive'
#                             db.session.add(new_tenant_user_relation)
#                             db.session.flush()

#                         else:
#                             # CHECK RELATION EXIST
#                             checking_tenant_user_relation = db.session.query(TenantUserRelation).filter(and_(TenantUserRelation.tenant_id == tenant_result.get('id'),\
#                                 TenantUserRelation.user_id == checking_user.id)).first()
#                             if checking_tenant_user_relation is None:
#                                 # NEW TENANT USER RELATION
#                                 new_tenant_user_relation = TenantUserRelation()
#                                 new_tenant_user_relation.user_id = checking_user.id
#                                 new_tenant_user_relation.tenant_id = tenant_result.get('id')
#                                 new_tenant_user_relation.phone = tenant_user.get('phone')
#                                 new_tenant_user_relation.role = "admin"
#                                 if tenant_user.get("active") == True:
#                                     new_tenant_user_relation.status = 'active'
#                                 else:
#                                     new_tenant_user_relation.status = 'deactive'
#                                 db.session.add(new_tenant_user_relation)
#                                 db.session.flush()

#                     db.session.commit()

#     return json({
#         "result": tenant_result
#     })
