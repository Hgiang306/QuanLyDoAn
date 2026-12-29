
# from application.controllers.helpers.helper_common import (default_uuid, current_uid)
# from gatco.response import json
# from application.database import db




# def auth_func_task(request=None,data = None, instance_id =None, **kw):
#     uid = current_uid(request)
#     if uid is None:
#         return json({"error_message": "SESSION_EXPIRED.", "error_code": "SESSION_EXPIRED"}, status=520)
#     task_data = db.session.query(Task).filter(Task.id == instance_id).first()
#     assignee_id = None
#     if len(task_data.assignee) > 0:
#         assignee_id = task_data.assignee[0].id
#     if task_data is not None and assignee_id is not None:
#         if str(uid) != str(task_data.creator_user_id) and str(uid) != str(task_data.report_to) and str(uid) != str(assignee_id):
#             return json({"error_message": "Bạn không có quyền thay đổi", "error_code": "PERMISSION_DENY"}, status=520)
        

# async def pre_deny_put_many(request=None, data=None, Model=None, **kw):
#     return json({'error_code': 'DENY_REQUEST', 'error_message': 'request not found'}, status=401)

# # project_id

# def deny_request(request, **kw):
#     return json({'error_code':'ERROR_PERMISSION', 'error_message':'Permission deny!'}, status=403)

# async def test_put(request=None, data=None, Model=None, **kw):
#     print("prepro_post_document============", request, Model, data)
# ########


# async def prepro_post_document(request=None, data=None, Model=None, **kw):
#     print("prepro_post_document============", request,
#           Model, data)  # search_params,request,Model,result
#     if 'id' in data and data['id'] is None:
#         uuid_document = default_uuid()
#         data['id'] = uuid_document
#         data['title'] = data['title'].replace("<", "&lt;").replace(">", "&gt;")
#         data['excerpt'] = data['excerpt'].replace(
#             "<", "&lt;").replace(">", "&gt;")
#         if 'handle' in data:
#             data['handle'] = "document/view?id=" + uuid_document


# async def prepro_post_tag(request=None, data=None, Model=None, **kw):
#     # search_params,request,Model,result
#     print("prepro_post_tag============", request, Model, data)
#     uuid_tag = default_uuid()
#     data['id'] = uuid_tag
#     data['handle'] = "blogs/view?tag_id=" + uuid_tag


# async def postpro_gets_document(request=None, Model=None, result=None, **kw):
#     if 'image_id' in result and result["image_id"] is not None:
#         image = db.session.query(Image).filter(
#             Image.id == result["image_id"]).first()
#         if image is not None:
#             result["image_full"] = to_dict(image)



# async def postprocess_sync_user(request=None, Model=None, result=None, **kw):
#     # print("result========",result)
#     user_info = db.session.query(User).filter(User.id == result["id"]).first()
#     if user_info is None:
#         user_info = User()
#         user_info.id = result["id"]

#     user_info.name = result["name"]
#     user_info.name_for_search = result["name_for_search"]
#     user_info.email = result["email"]
#     user_info.phone = result["phone_number"]
#     user_info.avatar = result["avatar_url"]
#     user_info.active = result["active"]
#     db.session.add(user_info)
#     db.session.commit()
# # ----------task


