from application.extensions import apimanager
from gatco.response import json, text, html, file_stream
# import model
from application.models.models import (Banner,PostCategory,Post,PostComment,PostReact)
# from application.models.models import (PostCommentReact)
from application.models.models import (Employee)
# import view
from application.controllers.api_manager import gen_nottification
from application.controllers.helpers.helper_common import (deny_request,data_validation,
        gen_name_for_search,add_tenant_id,postprocess_gen_stt,
        cookie_current_uid,filter_tenant_id,cookie_tenant_id)
from application.controllers.api_category import (auth_func)

from application.server import app
import time
from sqlalchemy import or_, func
from math import floor
import base64
from io import BytesIO
from application.database import redisdb, db
from gatco_restapi.helpers import to_dict
import os, shutil
import os.path   
# from jinja2 import Template
# import json as json_lib
# from datetime import datetime, timezone, timedelta
from application.controllers.minio import (delete_file_minio)
import copy
from application.extensions import minioClient 

PRIVATE_DEFENSE_CATEGORIES = ("DATN_DEFENSE_RECORD", "DATN_DEFENSE_GRADE", "DATN_COUNCIL", "DATN_MILESTONE")
PRIVATE_CHAT_CATEGORIES = ("DATN_CHAT_THREAD", "DATN_CHAT_MESSAGE", "DATN_CHAT_UPLOAD")
PRIVATE_POST_CATEGORIES = PRIVATE_DEFENSE_CATEGORIES + PRIVATE_CHAT_CATEGORIES + ('DATN_WEEKLY_REPORT',)
PRIVATE_POST_KINDS = ('datn_defense_record', 'datn_defense_grade', 'datn_council',
                      'datn_milestone', 'datn_milestone_config', 'datn_weekly_report')


def private_post_ids():
    return db.session.query(Post.id).filter(or_(
        Post.category_name.in_(PRIVATE_POST_CATEGORIES),
        func.lower(Post.tags['kind'].astext).in_(PRIVATE_POST_KINDS),
    ))


def is_private_post(post):
    if post is None:
        return False
    tags = post.tags if isinstance(post.tags, dict) else {}
    return post.category_name in PRIVATE_POST_CATEGORIES or str(tags.get('kind') or '').lower() in PRIVATE_POST_KINDS


def protect_private_posts(request=None, search_params=None, instance_id=None, data=None, **kw):
    """Internal records use their scoped APIs, including legacy kind-only reports."""
    if search_params is not None:
        filters = search_params.get('filters') or {}
        if not isinstance(filters, dict):
            return json({'error_code': 'PARAM_ERROR', 'error_message': 'Bộ lọc không hợp lệ.'}, status=400)
        search_params['filters'] = {'$and': ([filters] if filters else []) + [{'id': {'$nin': private_post_ids()}}]}
    tags = data.get('tags') if isinstance(data, dict) and isinstance(data.get('tags'), dict) else {}
    if isinstance(data, dict) and (data.get('category_name') in PRIVATE_POST_CATEGORIES
                                 or str(tags.get('kind') or '').lower() in PRIVATE_POST_KINDS):
        return json({'error_code': 'FORBIDDEN', 'error_message': 'Dữ liệu nội bộ chỉ được xử lý qua chức năng tương ứng.'}, status=403)
    if instance_id:
        post = db.session.query(Post).filter(Post.id == instance_id).first()
        if is_private_post(post):
            return json({'error_code': 'FORBIDDEN', 'error_message': 'Dữ liệu nội bộ chỉ được truy cập qua chức năng tương ứng.'}, status=403)

### Banner
apimanager.create_api(collection_name='banner', model=Banner,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func,gen_name_for_search, add_tenant_id],
            PUT_SINGLE=[auth_func,gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[deny_request]),
        postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)
### PostCategory
apimanager.create_api(collection_name='post_category', model=PostCategory,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func,gen_name_for_search, add_tenant_id],
            PUT_SINGLE=[auth_func,gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[deny_request]),
        postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

def post_add_author(request=None, data=None, Model=None, **kw):
    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return None
    employee_ = db.session.query(Employee).filter(Employee.login_user_id==login_user_id).first()
    if employee_ is None:        
        return None
    # if author_employee_id in data:
    data["author_employee_id"] = employee_.id
    data["author_profile_url"] = None
    data["author_name"] = employee_.name 

### Post
apimanager.create_api(collection_name='post', model=Post,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func,protect_private_posts], GET_MANY=[auth_func,protect_private_posts,filter_tenant_id],
            POST=[auth_func,protect_private_posts,gen_name_for_search,add_tenant_id,post_add_author],
            PUT_SINGLE=[auth_func,protect_private_posts,gen_name_for_search,add_tenant_id],
            PUT_MANY=[deny_request],DELETE_MANY=[deny_request], DELETE_SINGLE=[deny_request]),
        postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

async def post_getm_comment(request=None, Model=None, result=None, **kw):
    # curr_user_id = current_uid(request)
    curr_user_id = None
    for obj in result["objects"]:
        # if obj["author_id"] is not None:
        #     author_data = db.session.query(Employee.employee_no,Employee.avatar_url,Employee.name).\
        #         filter(Employee.id==obj["author_id"]).first()
        #     obj["author_name"] = author_data[0] if author_data[0] is not None else author_data[2]
        #     obj["author_avatar"] = author_data[1]
        # obj["liked_status"] = 0
        # liked_value = db.session.query(PostCommentReact.liked_status).filter(PostCommentReact.comment_id==obj["id"]).\
        #     filter(PostCommentReact.employee_id==curr_user_id).first()
        # if liked_value is not None:
        #     obj["liked_status"] = liked_value[0]
        # obj["num_likes"] = db.session.query(PostCommentReact).filter(PostCommentReact.comment_id==obj["id"]).\
        #     filter(PostCommentReact.liked_status==1).count()
        obj["num_sub_cmts"] = db.session.query(PostComment).filter(PostComment.parent_comment_id==obj["id"]).count()
        sub_comments = db.session.query(PostComment).filter(PostComment.parent_comment_id==obj["id"]).all()
        if len(sub_comments) > 0:
            for sub_comment in sub_comments:
                sub_obj = to_dict(sub_comment)
                # if sub_obj["author_id"] is not None:
                #     author_data = db.session.query(Employee.employee_no,Employee.avatar_url).\
                #         filter(Employee.id==sub_obj["author_id"]).first()
                #     sub_obj["author_name"] = author_data[0]
                #     sub_obj["author_avatar"] = author_data[1]
                # sub_obj["liked_status"] = 0
                # liked_value = db.session.query(PostCommentReact.liked_status).filter(PostCommentReact.comment_id==sub_obj["id"]).\
                #     filter(PostCommentReact.employee_id==curr_user_id).first()
                # if liked_value is not None:
                #     sub_obj["liked_status"] = liked_value[0]
                result["objects"].append(sub_obj)
                  

def post_comment_add_tenant_id(request=None, data=None, Model=None, **kw):
    tenant_id = cookie_tenant_id(request)
    data['tenant_id'] = tenant_id
### PostComment
apimanager.create_api(collection_name='post_comment', model=PostComment,
        methods=['GET', 'POST', 'DELETE', 'PUT'],
        url_prefix='/api/v1',
        preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func,gen_name_for_search,post_comment_add_tenant_id,post_add_author],
            PUT_SINGLE=[auth_func,gen_name_for_search,post_comment_add_tenant_id], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[deny_request]),
        postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt,post_getm_comment], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

# ### PostReact
# apimanager.create_api(collection_name='post_react', model=PostReact,
#         methods=['GET', 'POST', 'DELETE', 'PUT'],
#         url_prefix='/api/v1',
#         preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
#             POST=[auth_func,gen_name_for_search, add_tenant_id],
#             PUT_SINGLE=[auth_func,gen_name_for_search,add_tenant_id], PUT_MANY=[deny_request], 
#             DELETE_MANY=[deny_request], DELETE_SINGLE=[deny_request]),
#         postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
#             PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)



@app.route('/api/v1/pinboard/posts', methods=["GET"])
async def pinboard_posts(request):
    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_code": "PERMISSION_DENY", "error_message":"Permission deny"}, status=520)
    
    tenant_id = cookie_tenant_id(request) 
    if tenant_id is None:
        return json({"error_message": "TENANT NOT FOUND", "error_code": "TENANT_NOT_FOUND"}, status=520)   
   
    post_category_id = request.args.get('post_category_id',None)     

    resp_data = {
        "page": 1,
        "objects": [],
        "total_pages": 1,
        "num_results": 0
    }
    resp_data["posts"] = []

    time_now = floor(time.time())
    start_time = time_now - (7 * 24 * 60 * 60 ) ### 7 days ago
    post_query = db.session.query(Post).filter(Post.tenant_id==tenant_id).\
        filter(Post.publish_at>=start_time).filter(Post.publish_at<time_now)
    post_query = post_query.filter(Post.id.notin_(private_post_ids()))
    if post_category_id is not None:
        post_query = post_query.filter(Post.category_id==post_category_id)
    for post_ in post_query.order_by(Post.publish_at.desc()).all():
        print("post_=============================",post_)
        obj = {}
        obj["id"] = str(post_.id)
        obj["title"] = post_.title
        obj["category_id"] = str(post_.category_id)
        obj["category_name"] = post_.category_name
        obj["description"] = post_.description
        obj["author_profile_url"] = post_.author_profile_url
        obj["author_name"] = post_.author_name
        obj["publish_at"] = post_.publish_at
        # obj["picture_url"] = post_.picture_url
        obj["picture_urls"] = post_.picture_urls        
        obj["count_like"]  = db.session.query(PostReact).filter(PostReact.post_id==post_.id).\
            filter(PostReact.react_status==1).count()
        obj["count_dislike"] = db.session.query(PostReact).filter(PostReact.post_id==post_.id).\
            filter(PostReact.react_status==-1).count()
        obj["count_comment"] = db.session.query(PostComment).filter(PostComment.post_id==post_.id).count()
        
        obj["self_post_react"] = 0
        self_post_react = db.session.query(PostReact).filter(PostReact.post_id==post_.id).\
            filter(PostReact.author_user_id==login_user_id).first()
        if self_post_react is not None:
            obj["self_post_react"] = self_post_react.react_status

        resp_data["objects"].append(obj)

    return json(resp_data, status=200)


@app.route('/api/v1/pinboard/post/detail/<post_id>', methods=["GET"])
async def pinboard_post_detail(request,post_id=None):
    
    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_code": "PERMISSION_DENY", "error_message":"Permission deny"}, status=520)
    
    tenant_id = cookie_tenant_id(request) 
    if tenant_id is None:
        return json({"error_message": "TENANT NOT FOUND", "error_code": "TENANT_NOT_FOUND"}, status=520)   
    
    if post_id is None:
        return json({"error_message": "TENANT NOT FOUND", "error_code": "TENANT_NOT_FOUND"}, status=520)   

    resp_data = {}
    post_ = db.session.query(Post).filter(Post.tenant_id==tenant_id).filter(Post.id==post_id).first()
    if is_private_post(post_):
        return json({'error_code': 'FORBIDDEN', 'error_message': 'Dữ liệu nội bộ không phải thông báo.'}, status=403)
    if post_ is not None:
        print("post_=============================",post_)
        resp_data["id"] = str(post_.id)
        resp_data["title"] = post_.title
        resp_data["content"] = post_.content
        resp_data["category_id"] = str(post_.category_id)
        resp_data["category_name"] = post_.category_name
        resp_data["description"] = post_.description
        resp_data["author_profile_url"] = post_.author_profile_url
        resp_data["author_name"] = post_.author_name
        resp_data["publish_at"] = post_.publish_at
        # resp_data["picture_url"] = post_.picture_url
        resp_data["picture_urls"] = post_.picture_urls
        resp_data["count_like"]  = db.session.query(PostReact).filter(PostReact.post_id==post_.id).\
            filter(PostReact.react_status==1).count()
        resp_data["count_dislike"] = db.session.query(PostReact).filter(PostReact.post_id==post_.id).\
            filter(PostReact.react_status==-1).count()
        resp_data["count_comment"] = db.session.query(PostComment).filter(PostComment.post_id==post_.id).count()
        resp_data["self_post_react"] = 0
        self_post_react = db.session.query(PostReact).filter(PostReact.post_id==post_.id).\
            filter(PostReact.author_user_id==login_user_id).first()
        if self_post_react is not None:
            resp_data["self_post_react"] = self_post_react.react_status
            
    return json(resp_data, status=200)


@app.route('/api/v1/post_react', methods=['POST'])
async def post_react(request):

    data = request.json
    resp_data = None
    post_id = data.get("post_id",None)
    author_user_id = data.get("author_user_id",None)
    # author_employee_id = data.get("author_employee_id",None)
    react_status = data.get("react_status",None)
    # print()
    if post_id is None or author_user_id is None:
        return json({"error_code": "DATA_IS_WRONG", "error_msg": "DATA IS WRONG"}, status=520)
    post_ = db.session.query(Post).filter(Post.id==post_id).first()
    if is_private_post(post_):
        return json({'error_code': 'FORBIDDEN', 'error_message': 'Dữ liệu nội bộ không phải thông báo.'}, status=403)
    if post_ is None:
        return json({"error_code": "POST_IS_NONE", "error_msg": "POST IS NONE"}, status=520)
    # public_user = db.session.query(Employee).filter(Employee.id==employee_id).first()
    # if public_user is None:
    #     return json({"error_code": "Employee IS NONE", "error_msg": "Dữ liệu chưa đúng!"}, status=520)
    post_react = db.session.query(PostReact).filter(PostReact.post_id==post_id).\
        filter(PostReact.author_user_id==author_user_id).first()
    if post_react is None:
        post_react = PostReact()
        post_react.created_at = time.time()
        post_react.post_id = post_id
        post_react.author_user_id = author_user_id
    if react_status is not None:
        post_react.react_status = react_status
    post_react.updated_at = time.time()
    db.session.add(post_react)
    db.session.commit()
    resp_data = to_dict(post_react)
    resp_data["count_like"]  = db.session.query(PostReact).filter(PostReact.post_id==post_.id).\
        filter(PostReact.react_status==1).count()
    resp_data["count_dislike"] = db.session.query(PostReact).filter(PostReact.post_id==post_.id).\
        filter(PostReact.react_status==-1).count()
    
    return json(resp_data, status=200)


@app.route('/api/v1/count_comments_reacts_post/<post_id>', methods=["GET"])
async def count_comments_reacts_post(request,post_id=None):
    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_code": "PERMISSION_DENY", "error_message":"Permission deny"}, status=520)
    
    tenant_id = cookie_tenant_id(request) 
    if tenant_id is None:
        return json({"error_message": "TENANT NOT FOUND", "error_code": "TENANT_NOT_FOUND"}, status=520)   
    
    if post_id is None:
        return json({"error_message": "TENANT NOT FOUND", "error_code": "TENANT_NOT_FOUND"}, status=520)   
 

    resp_data = {
        "count_like": 0,
        "count_dislike": 0,
        "count_comment": 0
    }
 
    resp_data["count_like"]  = db.session.query(PostReact).filter(PostReact.post_id==post_id).\
        filter(PostReact.react_status==1).count()
    resp_data["count_dislike"] = db.session.query(PostReact).filter(PostReact.post_id==post_id).\
        filter(PostReact.react_status==-1).count()
    resp_data["count_comment"] = db.session.query(PostComment).filter(PostComment.post_id==post_id).count()
       

    return json(resp_data, status=200)



# @app.route('/api/v1/post_comment_react', methods=['POST'])
# async def post_comment_react(request):
#     # if not check_content_json(request):
#     #     return json({"error_message": "content type is not application-json", "error_code": "PARAM_ERROR"}, status=520)

#     # user_token = request.headers.get("TOKEN-R-PUSER", None)
#     # if user_token is None:
#     #     return None
#     # uid = redisdb.get("sessions:" + user_token)
#     # currentUser = db.session.query(Employee).filter(Employee.id == uid.decode('utf8')).filter(Employee.deleted == False).first()
#     # if (currentUser is  None):
#     #     return json({"error_code": "Employee IS INVALID", "error_msg": "Employee không tồn tại!"}, status=520)
#     # auth_func()

#     data = request.json
#     comment_id = data.get("comment_id",None)
#     author_user_id = data.get("author_user_id",None)
#     # author_employee_id = data.get("author_employee_id",None)
#     react_status = data.get("react_status",None)
#     # print()
#     if comment_id is None or author_user_id is None:
#         return json({"error_code": "DATA IS WRONG", "error_msg": "Dữ liệu chưa đúng!"}, status=520)
#     comment = db.session.query(PostComment).filter(PostComment.id==comment_id).first()
#     if comment is None:
#         return json({"error_code": "COMMENT IS NONE", "error_msg": "Dữ liệu chưa đúng!"}, status=520)
#     # public_user = db.session.query(Employee).filter(Employee.id==employee_id).first()
#     # if public_user is None:
#     #     return json({"error_code": "Employee IS NONE", "error_msg": "Dữ liệu chưa đúng!"}, status=520)
#     comment_react = db.session.query(PostCommentReact).filter(PostCommentReact.id==comment_id).\
#         filter(PostCommentReact.employee_id==author_user_id).first()
#     if comment_react is None:
#         comment_react = PostCommentReact()
#         comment_react.created_at = time.time()
#         comment_react.comment_id = comment_id
#         comment_react.author_user_id = author_user_id
#     if react_status is not None:
#         comment_react.react_status = react_status
#     comment_react.updated_at = time.time()
#     db.session.add(comment_react)
#     db.session.commit()
#     return json(to_dict(comment_react), status=200)

# @app.route('/api/v1/upload/post/picture/<post_id>', methods=['POST'])
# async def upload_post_picture(request, post_id=None):

# @app.route('/api/v1/picture/post/<post_id>', methods=["DELETE","GET"])
# async def post_picture(request,post_id=None):         
#     if post_id is None:            
#         return json({"error_message": "Post ID IS MISSING", "error_code": "DATA_MISSING"}, status=520)
#     login_user_id = cookie_current_uid(request)
#     if login_user_id is None:
#         return json({"error_message": "SESSION_EXPIRED", "error_code": "SESSION_EXPIRED"}, status=520)
#     post_ = db.session.query(Post).filter(Post.id==post_id).first()
#     if post_ is None:            
#         return json({"error_message": "Post doesn't exist", "error_code": "DATA_INVALID"}, status=520)
#     post_picture_url = post_.picture_url
#     if post_picture_url is None:            
#         return json({"error_message": "Post picture url doesn't exist", "error_code": "DATA_INVALID"}, status=520)

#     # post_picture_urls = post_.picture_urls
#     # if post_picture_urls is None:            
#     #     return json({"error_message": "Post picture url doesn't exist", "error_code": "DATA_INVALID"}, status=520)

#     if request.method == 'GET': 
#         try:                    
#             response = minioClient.get_object(app.config['MINIO_BUCKET_NAME'], post_picture_url)
#             print("type_response",type(response))
#             picture_bytes = response.read()
#             print("type_picture_bytes",type(picture_bytes))
#             binary_file = BytesIO(picture_bytes)
#             print("type_binary_file",type(binary_file))
#             binary_file.seek(0)
#             picture_base64_str = base64.b64encode(binary_file.read()).decode('utf-8')

#             return json({"picture_base64": picture_base64_str}, status=200) 
#         except Exception as err:
#             print(err)               
#         return json({}, status=200) 

#     if request.method == 'DELETE':  
#         resp = await delete_file_minio(post_picture_url)
#         if resp is None:    
#             post_.picture_url = None
#             db.session.flush() 
#             db.session.commit()

#             return json({}, status=200)  
#         else:
#             return json({"error_message": "Delete picture of post error", "error_code": "ERROR"}, status=520)
    


@app.route('/api/v1/picture/post/<post_id>', methods=["DELETE","GET"])
async def post_picture(request,post_id=None):         
    if post_id is None:            
        return json({"error_message": "Post ID IS MISSING", "error_code": "DATA_MISSING"}, status=520)
    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_message": "SESSION_EXPIRED", "error_code": "SESSION_EXPIRED"}, status=520)
    post_ = db.session.query(Post).filter(Post.id==post_id).first()
    if is_private_post(post_):
        return json({'error_code': 'FORBIDDEN', 'error_message': 'Dữ liệu nội bộ không phải thông báo.'}, status=403)
    if post_ is None:            
        return json({"error_message": "Post doesn't exist", "error_code": "DATA_INVALID"}, status=520)
    post_picture_urls = post_.picture_urls
    if post_picture_urls is None:            
        return json({"error_message": "Post picture url doesn't exist", "error_code": "DATA_INVALID"}, status=520)

    if request.method == 'GET': 
        try:            
            list_picture_base64 = []  
            for post_picture_url in post_picture_urls:      
                response = minioClient.get_object(app.config['MINIO_BUCKET_NAME'], post_picture_url)
                print("type_response",type(response))
                picture_bytes = response.read()
                print("type_picture_bytes",type(picture_bytes))
                binary_file = BytesIO(picture_bytes)
                print("type_binary_file",type(binary_file))
                binary_file.seek(0)
                picture_base64_str = base64.b64encode(binary_file.read()).decode('utf-8')

            list_picture_base64.append(picture_base64_str)
            return json({"picture_base64": list_picture_base64}, status=200) 
        except Exception as err:
            print(err)               
        return json({}, status=200) 

    if request.method == 'DELETE':  
        resp = await delete_file_minio(post_picture_url)
        if resp is None:    
            post_.picture_url = None
            db.session.flush() 
            db.session.commit()

            return json({}, status=200)  
        else:
            return json({"error_message": "Delete picture of post error", "error_code": "ERROR"}, status=520)


# ==================== DATN TARGETED ANNOUNCEMENTS API ====================

import threading
import ujson as _ujson
from datetime import datetime as _dt, timezone as _tz, timedelta as _td
from application.extensions import auth as _auth_ext
from application.models import Project, ProjectEmployee
from application.controllers.mail_helper import EMAIL_REGEX, send_announcement_email

AUDIENCE_LABELS = {
    "all": "Tất cả (GVHD & Sinh viên)",
    "lecturer": "Chỉ Giảng viên hướng dẫn",
    "student": "Chỉ Sinh viên thực hiện",
    "my_students": "Sinh viên tôi đang hướng dẫn",
}


def _ann_session_user(request):
    user = None
    try:
        user = _auth_ext.current_user(request)
    except Exception:
        pass
    if not user:
        try:
            user = request['session'].get('current_user') or request['session'].get('_auth')
        except Exception:
            pass
    return user if isinstance(user, dict) else {}


def _ann_read_body(request):
    data = None
    try:
        data = request.json
    except Exception:
        pass
    if not data and hasattr(request, 'body') and request.body:
        try:
            data = _ujson.loads(request.body)
        except Exception:
            try:
                import json as pyjson
                data = pyjson.loads(request.body.decode('utf-8'))
            except Exception:
                data = {}
    return data if isinstance(data, dict) else {}


def _parse_iso_datetime_vn(raw_val):
    """Parse 'YYYY-MM-DDTHH:MM' or 'YYYY-MM-DD' in GMT+7 to Unix timestamp (int) or None."""
    s = str(raw_val or "").strip()
    if not s:
        return None
    tz_vn = _tz(_td(hours=7))
    for fmt in ("%Y-%m-%dT%H:%M", "%Y-%m-%d %H:%M", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d"):
        try:
            parsed = _dt.strptime(s[:19], fmt)
            return int(parsed.replace(tzinfo=tz_vn).timestamp())
        except Exception:
            continue
    return None


def _format_event_time_vn(raw_val):
    s = str(raw_val or "").strip()
    if not s:
        return ""
    for fmt in ("%Y-%m-%dT%H:%M", "%Y-%m-%d %H:%M", "%Y-%m-%d"):
        try:
            parsed = _dt.strptime(s[:16], fmt)
            return parsed.strftime("%H:%M %d/%m/%Y") if "H" in fmt else parsed.strftime("%d/%m/%Y")
        except Exception:
            continue
    return s


def _get_student_scope_info(student_id):
    """Return (gvhd_id_str, cohort_str, batch_str) for a student Employee."""
    if not student_id:
        return None, "", ""
    stu = db.session.query(Employee).filter(Employee.id == student_id, Employee.deleted == False).first()
    if not stu:
        return None, "", ""
    gvhd_id = None
    cohort = ""
    batch = ""
    tags = stu.tags if isinstance(stu.tags, dict) else {}
    reg = tags.get("registration") if isinstance(tags.get("registration"), dict) else None
    if reg and reg.get("status") == "approved" and reg.get("lecturer_id"):
        gvhd_id = str(reg.get("lecturer_id"))
    pe = db.session.query(ProjectEmployee).filter(ProjectEmployee.employee_id == stu.id).first()
    if pe:
        proj = db.session.query(Project).filter(Project.id == pe.project_id, Project.deleted == False).first()
        if proj:
            cohort = str(proj.client_name or "").strip().upper()
            batch = str(proj.client_no or "").strip()
            if not gvhd_id:
                gvhd_pe = db.session.query(ProjectEmployee).filter(
                    ProjectEmployee.project_id == proj.id,
                    ProjectEmployee.role_code == "lecturer"
                ).first()
                if gvhd_pe:
                    gvhd_id = str(gvhd_pe.employee_id)
                elif proj.author_id:
                    gvhd_id = str(proj.author_id)
    return gvhd_id, cohort, batch


def announcement_visible_for_user(post, sess_user, now_ts=None, student_scope=None):
    """Check whether a Post announcement is visible to sess_user based on role, audience, cohort/batch and publish_at."""
    if now_ts is None:
        now_ts = floor(time.time())
    role = (sess_user or {}).get("role") or "admin"
    uid = str((sess_user or {}).get("employee_id") or (sess_user or {}).get("id") or "")
    tags = post.tags if isinstance(post.tags, dict) else {}
    if is_private_post(post):
        return False
    kind_val = str(tags.get("kind") or "").lower()
    if kind_val in ("datn_ticket", "datn_weekly_report", "datn_meeting", "datn_reminder", "datn_defense_record", "datn_defense_grade", "datn_council") or (post.category_name or "") in ("DATN_TICKET", "DATN_WEEKLY_REPORT", "DATN_MEETING", "DATN_REMINDER", "DATN_DEFENSE_RECORD", "DATN_DEFENSE_GRADE", "DATN_COUNCIL"):
        return False
    audience = str(tags.get("target_audience") or "all").strip().lower()
    is_author = bool(uid and post.author_employee_id and str(post.author_employee_id) == uid)

    if role == "admin":
        return True

    pub_at = post.publish_at or post.created_at or 0
    if pub_at > now_ts and not is_author:
        return False

    if role == "lecturer":
        if is_author:
            return True
        return audience in ("all", "lecturer")

    # role == "student"
    if audience == "lecturer":
        return False
    stu_gvhd_id, stu_cohort, stu_batch = student_scope or (None, "", "")
    target_student_ids = [str(x).strip() for x in (tags.get("target_student_ids") or []) if str(x or "").strip()]
    if target_student_ids:
        return bool(uid and uid in target_student_ids)
    if audience == "my_students":
        if not stu_gvhd_id or not post.author_employee_id or str(post.author_employee_id) != str(stu_gvhd_id):
            return False

    post_cohort = str(tags.get("cohort") or "").strip().upper()
    post_batch = str(tags.get("batch") or "").strip()
    if stu_cohort and post_cohort != stu_cohort:
        return False
    if stu_batch and post_batch.lower() != stu_batch.lower():
        return False
    return True


def _serialize_announcement(po, sess_user, now_ts):
    tags = po.tags if isinstance(po.tags, dict) else {}
    audience = str(tags.get("target_audience") or "all").strip().lower()
    role = (sess_user or {}).get("role") or ""
    uid = str((sess_user or {}).get("employee_id") or (sess_user or {}).get("id") or "")
    is_author = bool(uid and po.author_employee_id and str(po.author_employee_id) == uid)
    pub_at = po.publish_at or po.created_at or now_ts
    return {
        "id": str(po.id),
        "title": po.title or "",
        "content": po.content or "",
        "category_name": po.category_name or "Thông báo chung",
        "author_name": po.author_name or "Quản trị hệ thống",
        "author_role": tags.get("author_role") or "admin",
        "target_audience": audience,
        "target_label": tags.get("target_label") or AUDIENCE_LABELS.get(audience, "Tất cả"),
        "target_student_ids": tags.get("target_student_ids") or [],
        "target_student_names": tags.get("target_student_names") or [],
        "academic_year": tags.get("academic_year") or "",
        "cohort": tags.get("cohort") or "",
        "batch": tags.get("batch") or "",
        "event_time": tags.get("event_time") or "",
        "event_time_display": _format_event_time_vn(tags.get("event_time")),
        "event_location": tags.get("event_location") or "",
        "is_pinned": bool(po.is_feature),
        "publish_at": pub_at,
        "created_at": po.created_at or pub_at,
        "is_scheduled": bool(pub_at > now_ts),
        "send_email": bool(tags.get("send_email")),
        "email_recipient_count": int(tags.get("email_recipient_count") or 0),
        "can_delete": bool(role == "admin" or is_author),
    }


def _collect_announcement_email_recipients(audience, author_emp_id, cohort="", batch="", target_student_ids=None):
    """Collect deduplicated [(name, email)] matching announcement audience, target students, and optional cohort/batch."""
    all_emps = db.session.query(Employee).filter(Employee.deleted == False).all()
    cohort_u = str(cohort or "").strip().upper()
    batch_l = str(batch or "").strip().lower()
    target_stu_set = set(str(x).strip() for x in (target_student_ids or []) if str(x or "").strip())

    scoped_emp_ids = None
    if not target_stu_set and (cohort_u or batch_l):
        projs = db.session.query(Project).filter(Project.deleted == False).all()
        matching_pids = set()
        for p in projs:
            p_coh = str(p.client_name or "").strip().upper()
            p_bat = str(p.client_no or "").strip().lower()
            if cohort_u and p_coh != cohort_u:
                continue
            if batch_l and p_bat != batch_l:
                continue
            matching_pids.add(str(p.id))
        scoped_emp_ids = set()
        if matching_pids:
            for pe in db.session.query(ProjectEmployee).filter(ProjectEmployee.project_id.in_(list(matching_pids))).all():
                scoped_emp_ids.add(str(pe.employee_id))

    my_stu_ids = None
    if audience == "my_students" and author_emp_id:
        my_stu_ids = set()
        for emp in all_emps:
            t = emp.tags if isinstance(emp.tags, dict) else {}
            reg = t.get("registration") if isinstance(t.get("registration"), dict) else None
            if reg and reg.get("status") == "approved" and str(reg.get("lecturer_id")) == str(author_emp_id):
                my_stu_ids.add(str(emp.id))
        lec_pids = set(
            str(pe.project_id) for pe in db.session.query(ProjectEmployee).filter(
                ProjectEmployee.employee_id == author_emp_id,
                ProjectEmployee.role_code == "lecturer"
            ).all()
        )
        for p_own in db.session.query(Project).filter(Project.author_id == author_emp_id, Project.deleted == False).all():
            lec_pids.add(str(p_own.id))
        if lec_pids:
            for pe in db.session.query(ProjectEmployee).filter(
                ProjectEmployee.project_id.in_(list(lec_pids)),
                ProjectEmployee.role_code == "student"
            ).all():
                my_stu_ids.add(str(pe.employee_id))

    recipients = []
    seen = set()
    for emp in all_emps:
        nick = (emp.nick_name or "").lower()
        desc = (emp.description or "").lower()
        is_lec = (nick == "lecturer" or "giảng viên" in desc)
        is_adm = (nick == "admin" or "quản trị" in desc)
        is_stu = (not is_lec and not is_adm)

        if target_stu_set:
            if not is_stu or str(emp.id) not in target_stu_set:
                continue
            if audience == "my_students" and my_stu_ids is not None and str(emp.id) not in my_stu_ids:
                continue
        else:
            if audience == "lecturer" and not is_lec:
                continue
            if audience == "student" and not is_stu:
                continue
            if audience == "all" and is_adm:
                continue
            if audience == "my_students":
                if my_stu_ids is None or str(emp.id) not in my_stu_ids:
                    continue
        if scoped_emp_ids is not None and str(emp.id) not in scoped_emp_ids:
            continue

        tags = emp.tags if isinstance(emp.tags, dict) else {}
        prof = tags.get("profile") if isinstance(tags.get("profile"), dict) else {}
        email = (emp.email or prof.get("student_email") or emp.other_email or "").strip()
        if not email or not EMAIL_REGEX.match(email):
            continue
        low = email.lower()
        if low in seen:
            continue
        seen.add(low)
        recipients.append((emp.name or "Thành viên", email))
    return recipients


@app.route('/api/v1/datn/announcements', methods=['GET', 'POST'])
async def datn_announcements_endpoint(request):
    """List role-filtered announcements or create a targeted announcement with schedule & optional email."""
    sess_user = _ann_session_user(request)
    role = sess_user.get("role") or "admin"
    uid = sess_user.get("employee_id") or sess_user.get("id")
    now_ts = floor(time.time())

    if request.method == 'GET':
        from sqlalchemy import or_
        student_scope = _get_student_scope_info(uid) if role == "student" else None
        all_posts = (
            db.session.query(Post)
            .filter(
                Post.deleted == False,
                or_(
                    Post.category_name.is_(None),
                    Post.category_name.notin_(("DATN_TICKET", "DATN_WEEKLY_REPORT", "DATN_MEETING", "DATN_REMINDER") + PRIVATE_DEFENSE_CATEGORIES + PRIVATE_CHAT_CATEGORIES),
                ),
            )
            .order_by(Post.created_at.desc())
            .limit(200)
            .all()
        )
        visible = []
        for po in all_posts:
            if announcement_visible_for_user(po, sess_user, now_ts, student_scope):
                visible.append(_serialize_announcement(po, sess_user, now_ts))
        visible.sort(key=lambda x: (0 if x["is_pinned"] else 1, -(x["publish_at"] or x["created_at"] or 0)))
        return json({"error_code": 0, "objects": visible, "total": len(visible)})

    if role == "student":
        return json({
            "error_code": "FORBIDDEN",
            "error_message": "Sinh viên không có quyền đăng thông báo hệ thống."
        }, status=403)

    body = _ann_read_body(request)
    title = str(body.get("title") or "").strip()
    content = str(body.get("content") or "").strip()
    category_name = str(body.get("category_name") or body.get("category") or "Thông báo chung").strip()
    if category_name in PRIVATE_POST_CATEGORIES:
        return json({'error_code': 'FORBIDDEN', 'error_message': 'Dữ liệu nội bộ không phải thông báo.'}, status=403)
    if not title or not content:
        return json({
            "error_code": "PARAM_ERROR",
            "error_message": "Vui lòng nhập đầy đủ Tiêu đề và Nội dung thông báo."
        }, status=400)

    if role == "lecturer":
        audience = "my_students"
    else:
        audience = str(body.get("target_audience") or "all").strip().lower()
        if audience not in ("all", "lecturer", "student"):
            audience = "all"

    raw_stu_ids = body.get("target_student_ids")
    target_student_ids = []
    target_student_names = []
    if isinstance(raw_stu_ids, list) and audience in ("my_students", "student"):
        seen_sids = set()
        cleaned_ids = []
        for x in raw_stu_ids:
            s_val = str(x or "").strip()
            if s_val and s_val not in seen_sids:
                seen_sids.add(s_val)
                cleaned_ids.append(s_val)
        if cleaned_ids:
            stu_rows = db.session.query(Employee).filter(
                Employee.id.in_(cleaned_ids),
                Employee.deleted == False
            ).all()
            stu_by_id = {str(s.id): s for s in stu_rows}
            for s_id in cleaned_ids:
                s_obj = stu_by_id.get(s_id)
                if s_obj:
                    target_student_ids.append(s_id)
                    target_student_names.append(s_obj.name or "Sinh viên")

    academic_year = str(body.get("academic_year") or "").strip()
    cohort = str(body.get("cohort") or "").strip().upper()
    batch = str(body.get("batch") or "").strip()
    if not (academic_year or cohort or batch) and target_student_ids:
        _, inferred_cohort, inferred_batch = _get_student_scope_info(target_student_ids[0])
        cohort = cohort or inferred_cohort
        batch = batch or inferred_batch
    if not (academic_year or cohort or batch):
        return json({
            "error_code": "PARAM_ERROR",
            "error_message": "Vui lòng xác định rõ Khóa / Đợt áp dụng cho thông báo."
        }, status=400)
    event_time = str(body.get("event_time") or "").strip()
    event_location = str(body.get("event_location") or "").strip()
    is_pinned = bool(body.get("is_pinned", False))
    send_email_flag = bool(body.get("send_email", False))

    publish_mode = str(body.get("publish_mode") or "now").strip().lower()
    publish_at_raw = body.get("publish_at")
    publish_ts = now_ts
    if publish_mode == "schedule" and publish_at_raw:
        parsed_pub = _parse_iso_datetime_vn(publish_at_raw)
        if not parsed_pub:
            return json({
                "error_code": "PARAM_ERROR",
                "error_message": "Thời gian hẹn đăng không hợp lệ."
            }, status=400)
        publish_ts = parsed_pub

    base_target_label = AUDIENCE_LABELS.get(audience, "Tất cả")
    scope_parts = [p for p in (academic_year, cohort, batch) if p]
    if target_student_ids:
        if len(target_student_ids) == 1:
            target_label = f"SV: {target_student_names[0]}"
        else:
            preview = ", ".join(target_student_names[:2])
            if len(target_student_names) > 2:
                preview += f" (+{len(target_student_names) - 2})"
            target_label = f"{len(target_student_ids)} SV: {preview}"
    else:
        target_label = base_target_label + (" • " + " / ".join(scope_parts) if scope_parts else "")

    author_name = sess_user.get("name") or sess_user.get("display_name") or ("Quản trị hệ thống" if role == "admin" else "Giảng viên hướng dẫn")
    author_emp_id = None
    if uid:
        emp_check = db.session.query(Employee).filter(Employee.id == uid, Employee.deleted == False).first()
        if emp_check:
            author_emp_id = emp_check.id
            author_name = emp_check.name or author_name

    recipients = []
    if send_email_flag and publish_ts <= now_ts + 60:
        recipients = _collect_announcement_email_recipients(
            audience,
            author_emp_id,
            cohort,
            batch,
            target_student_ids=target_student_ids,
        )

    post_tags = {
        "target_audience": audience,
        "target_label": target_label,
        "target_student_ids": target_student_ids,
        "target_student_names": target_student_names,
        "academic_year": academic_year,
        "cohort": cohort,
        "batch": batch,
        "event_time": event_time,
        "event_location": event_location,
        "send_email": send_email_flag,
        "email_recipient_count": len(recipients),
        "author_role": role,
    }

    po = Post(
        title=title,
        content=content,
        description=content[:180],
        category_name=category_name,
        author_name=author_name,
        author_employee_id=author_emp_id,
        publish_at=publish_ts,
        is_feature=is_pinned,
        tags=post_tags,
        tenant_id="default",
    )
    db.session.add(po)
    db.session.commit()

    from application.controllers.api_activity_log import record_activity_log
    record_activity_log(
        request=request,
        action='CREATE',
        subject='Announcement',
        record_id=str(po.id),
        summary=f"Đăng thông báo: {title[:100]} ({target_label})",
        content={'title': title, 'category': category_name, 'target_label': target_label, 'is_pinned': is_pinned, 'send_email': send_email_flag},
    )

    if recipients:
        ev_display = _format_event_time_vn(event_time)

        def _send_bulk(rec_list, t_val, c_val, cat_val, auth_val, lbl_val, ev_val, loc_val):
            for r_name, r_email in rec_list:
                send_announcement_email(
                    recipient_name=r_name,
                    recipient_email=r_email,
                    title=t_val,
                    content=c_val,
                    category=cat_val,
                    author_name=auth_val,
                    target_label=lbl_val,
                    event_time=ev_val,
                    event_location=loc_val,
                )

        threading.Thread(
            target=_send_bulk,
            args=(list(recipients), title, content, category_name, author_name, target_label, ev_display, event_location),
            daemon=True,
        ).start()

    serialized = _serialize_announcement(po, sess_user, now_ts)
    msg = (
        f"Đã hẹn lịch đăng thông báo lúc {_format_event_time_vn(publish_at_raw)} cho {target_label}!"
        if publish_ts > now_ts else
        f"Đã đăng thông báo tới {target_label}!" + (f" Đang gửi email tới {len(recipients)} người nhận." if recipients else "")
    )
    return json({
        "error_code": 0,
        "announcement": serialized,
        "email_queued_count": len(recipients),
        "message": msg,
    })


@app.route('/api/v1/datn/announcements/<post_id>', methods=['DELETE'])
async def datn_delete_announcement(request, post_id):
    """Delete an announcement (Admin or original author)."""
    sess_user = _ann_session_user(request)
    role = sess_user.get("role") or ""
    uid = str(sess_user.get("employee_id") or sess_user.get("id") or "")
    po = db.session.query(Post).filter(Post.id == post_id, Post.deleted == False).first()
    if is_private_post(po):
        return json({'error_code': 'FORBIDDEN', 'error_message': 'Dữ liệu nội bộ không phải thông báo.'}, status=403)
    if not po:
        return json({"error_code": "NOT_FOUND", "error_message": "Không tìm thấy thông báo."}, status=404)
    is_author = bool(uid and po.author_employee_id and str(po.author_employee_id) == uid)
    if role != "admin" and not is_author:
        return json({"error_code": "FORBIDDEN", "error_message": "Bạn không có quyền xóa thông báo này."}, status=403)
    po.deleted = True
    po.deleted_at = floor(time.time())
    db.session.commit()
    from application.controllers.api_activity_log import record_activity_log
    record_activity_log(
        request=request,
        action='DELETE',
        subject='Announcement',
        record_id=str(po.id),
        summary=f"Xóa thông báo: {(po.title or '')[:100]}",
        content={'id': str(po.id), 'title': po.title or '', 'category': po.category_name or ''},
    )
    return json({"error_code": 0, "message": "Đã xóa thông báo thành công."})
    
