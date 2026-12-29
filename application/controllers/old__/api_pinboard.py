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
        preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func,filter_tenant_id], 
            POST=[auth_func,gen_name_for_search,add_tenant_id,post_add_author],
            PUT_SINGLE=[auth_func,gen_name_for_search,add_tenant_id], 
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
    if post_category_id is not None:
        post_query = post_query.filter(Post.category_id==post_category_id)
    for post_ in post_query.order_by(Post.publish_at.asc()).all():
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
        obj["picture_url"] = post_.picture_url
        obj["count_like"]  = db.session.query(PostReact).filter(PostReact.post_id==post_.id).\
            filter(PostReact.react_status==1).count()
        obj["count_dislike"] = db.session.query(PostReact).filter(PostReact.post_id==post_.id).\
            filter(PostReact.react_status==-1).count()
        obj["count_comment"] = db.session.query(PostComment).filter(PostComment.post_id==post_.id).count()
        
        obj["self_post_react"] = 0
        self_post_react = db.session.query(PostReact).filter(PostReact.post_id==post_.id).first()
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
        resp_data["picture_url"] = post_.picture_url
        resp_data["count_like"]  = db.session.query(PostReact).filter(PostReact.post_id==post_.id).\
            filter(PostReact.react_status==1).count()
        resp_data["count_dislike"] = db.session.query(PostReact).filter(PostReact.post_id==post_.id).\
            filter(PostReact.react_status==-1).count()
        resp_data["count_comment"] = db.session.query(PostComment).filter(PostComment.post_id==post_.id).count()
        resp_data["self_post_react"] = 0
        self_post_react = db.session.query(PostReact).filter(PostReact.post_id==post_.id).first()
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

@app.route('/api/v1/picture/post/<post_id>', methods=["DELETE","GET"])
async def post_picture(request,post_id=None):         
    if post_id is None:            
        return json({"error_message": "Post ID IS MISSING", "error_code": "DATA_MISSING"}, status=520)
    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_message": "SESSION_EXPIRED", "error_code": "SESSION_EXPIRED"}, status=520)
    post_ = db.session.query(Post).filter(Post.id==post_id).first()
    if post_ is None:            
        return json({"error_message": "Post doesn't exist", "error_code": "DATA_INVALID"}, status=520)
    post_picture_url = post_.picture_url
    if post_picture_url is None:            
        return json({"error_message": "Post picture url doesn't exist", "error_code": "DATA_INVALID"}, status=520)
    # if request.method == 'GET': 
    #     try:                    
    #         response = minioClient.get_object(app.config['MINIO_BUCKET_NAME'], post_picture_url)
    #         picture_bytes = response.read()
    #         picture_base64_str = ''

    #         fsroot = app.config['MINIO_STORED']              
    #         file_path_ = os.path.join(fsroot, 'picture_.png')
    #         with open(file_path_, 'wb') as fd:
    #             fd.write(picture_bytes)

    #         with open(file_path_, 'rb') as binary_file2:
    #             print("Content====----------------------------------:", binary_file2.read())

    #         with open(file_path_, 'rb') as binary_file:
    #             picture_base64_str = base64.b64encode(binary_file.read()).decode('utf-8')

    #         return json({"picture_base64": picture_base64_str}, status=200) 
    #     except Exception as err:
    #         print(err)               
    #     return json({}, status=200) 

    if request.method == 'GET': 
        try:                    
            response = minioClient.get_object(app.config['MINIO_BUCKET_NAME'], post_picture_url)
            print("response===",type(response))
            print("response===",response)
            picture_bytes = response.read()
            binary_file = BytesIO(picture_bytes)
            binary_file.seek(0)
            picture_base64_str = base64.b64encode(binary_file.read()).decode('utf-8')

            return json({"picture_base64": picture_base64_str}, status=200) 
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
    

