import os, sys
import io
# from PIL import Image
import time
import os.path
# import httplib2
# import base64
# import ujson
# import requests
from application.models.model_category import *
from application.models.model_manage import *
from application.models.models import *
# import random,string

from gatco.response import json
# from gatco import Blueprint
from application.server import app
from application.database import db, redisdb
from gatco.response import json, text, html
from gatco_restapi.helpers import to_dict
from math import floor

import aiofiles
import hashlib

import uuid
from application.extensions import minioClient
from io import BytesIO
import re
from application.controllers.minio import (write_file_minio,get_file_minio,delete_file_minio)
from application.controllers.helpers.access_control import require_project_access
from application.controllers.api_pinboard import is_private_post


def check_current_uid(request):
    user_token = request.headers.get("X-USER-TOKEN",None)
    if user_token is None:
        user_token = request.args.get("user_token",None)
    if user_token is None:
        cookie = request.headers.get("Cookie",None).split("; ")
        for i in cookie:
            check_token = i.split("=")
            if 'X-USER-TOKEN' in check_token:
                user_token = check_token[1]

    if user_token is None:
        return None
    uid = redisdb.get("sessions:" + user_token)
    if uid is not None:
        p = redisdb.pipeline()
        p.set("sessions:" + user_token,uid)
        p.expire("sessions:" + user_token,app.config.get("SESSION_EXPIRED",86400))
        p.execute()
        return uid.decode("utf-8")
    return None


def _attachment_record(request, model, instance_id, project_id):
    error = require_project_access(request, project_id)
    if error is not None:
        return None, error
    try:
        record_id = uuid.UUID(str(instance_id))
    except (ValueError, TypeError):
        return None, json({'error_code': 'PARAM_ERROR', 'error_message': 'Mã đối tượng đính kèm không hợp lệ.'}, status=400)
    query = db.session.query(model).filter(model.id == record_id, model.deleted == False)
    if model is TaskComment:
        query = query.join(Task, model.task_id == Task.id).filter(Task.project_id == project_id, Task.deleted == False)
    else:
        query = query.filter(model.project_id == project_id)
    record = query.first()
    if record is None:
        return None, json({'error_code': 'NOT_FOUND', 'error_message': 'Không tìm thấy đối tượng đính kèm trong đề tài này.'}, status=404)
    return record, None


@app.route('/api/v1/upload/attachment/task/<project_id>/<task_id>', methods=['POST'])
async def upload_task_attachment(request, project_id=None,task_id=None):
    ret = None
    task_, error = _attachment_record(request, Task, task_id, project_id)
    if error is not None:
        return error
    if request.method == 'POST':        
        files_data = request.files.getlist('files', None)
        response_list = []
        for  file_data in files_data:
        # if file_data:
            if len(file_data.body) > 10485760:
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Kích thước file không quá 10MB!"}, status=520)
            minio_path = project_id + "/task/" + task_id
            response = await write_file_minio(file_data,minio_path,"task","system")
            if task_.attachments is None:
               task_.attachments = []
            new_attachments = []
            for attach in task_.attachments:
                if attach["id"] == response["id"]:
                    continue
                new_attachments.append(attach)
            new_attachments.append(response)
            task_.attachments = new_attachments
            # db.session.add(task_)   
            db.session.flush()
            response_list.append(response)
        db.session.commit()
        print("response_list============================================",response_list)
        return json(response_list, status=200)
    return json(ret,status=520)
# print(request.files.getlist("files"))

@app.route('/api/v1/upload/attachment/task_comment/<project_id>/<task_comment_id>', methods=['POST'])
async def upload_task_comment_attachment(request, project_id=None,task_comment_id=None):
    ret = None
    task_comment_, error = _attachment_record(request, TaskComment, task_comment_id, project_id)
    if error is not None:
        return error
    if request.method == 'POST':        
        file_data = request.files.get('file', None)
        if file_data:
            # if not file_data.name.lower().endswith(('.jpg', '.png', 'jpeg', ".JPG", ".PNG", ".JPEG")):
            #     return json({"error_code": "SESSION_EXPIRED", "error_message": "Sai định dạng file ảnh!"}, status=520)
            if len(file_data.body) > 10485760:
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Kích thước file không quá 10MB!"}, status=520)
            # minio_path = project_id
            minio_path = project_id + "/task_comment/" + task_comment_id
            response = await write_file_minio(file_data,minio_path,"task_comment","system")
            # print("response=================",response)
            if task_comment_.attachments is None:
               task_comment_.attachments = []
            new_attachments = []
            for attach in task_comment_.attachments:
                if attach["id"] == response["id"]:
                    continue
                new_attachments.append(attach)
            new_attachments.append(response)
            task_comment_.attachments = new_attachments
            # db.session.add(task_)   
            db.session.flush()
            db.session.commit()
            return json(response, status=200)
    return json(ret,status=520)
# print(request.files.getlist("files"))


@app.route('/api/v1/upload/attachment/expense_claim/<project_id>/<expense_claim_id>', methods=['POST'])
async def upload_expense_claim_attachment(request, project_id=None,expense_claim_id=None):
    ret = None
    expense_claim_, error = _attachment_record(request, ExpenseClaim, expense_claim_id, project_id)
    if error is not None:
        return error
    if request.method == 'POST':        
        file_data = request.files.get('file', None)
        if file_data:
            # if not file_data.name.lower().endswith(('.jpg', '.png', 'jpeg', ".JPG", ".PNG", ".JPEG")):
            #     return json({"error_code": "SESSION_EXPIRED", "error_message": "Sai định dạng file ảnh!"}, status=520)
            if len(file_data.body) > 10485760:
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Kích thước file không quá 10MB!"}, status=520)
            # minio_path = project_id
            minio_path = project_id + "/expense_claim/" + expense_claim_id
            response = await write_file_minio(file_data,minio_path,"expense_claim","system")
            # print("response=================",response)
            if expense_claim_.attachments is None:
               expense_claim_.attachments = []
            new_attachments = []
            for attach in expense_claim_.attachments:
                if attach["id"] == response["id"]:
                    continue
                new_attachments.append(attach)
            new_attachments.append(response)
            expense_claim_.attachments = new_attachments
            # db.session.add(task_)   
            db.session.flush()
            db.session.commit()
            return json(response, status=200)
    return json(ret,status=520)
# print(request.files.getlist("files"))


# "upload/" + self.collectionName + "/picture/" + post_id;

@app.route('/api/v1/upload/post/picture/<post_id>', methods=['POST'])
async def upload_post_picture(request, post_id=None):
    ret = None
    if post_id is None:
        return json({"error_code": "DATA_INVALID", "error_message": "Post id is missing"}, status=520)
    post_ = db.session.query(Post).filter(Post.id == post_id).first()
    if is_private_post(post_):
        return json({'error_code': 'FORBIDDEN', 'error_message': 'Dữ liệu nội bộ không hỗ trợ tải ảnh qua Bảng tin.'}, status=403)
    if post_ is None:
        return json({"error_code": "DATA_INVALID", "error_message": "Post is not existed"}, status=520)
    # uid_current = check_current_uid(request)
    # if uid_current is None:
    #     return json({"error_code": "SESSION_EXPIRED", "error_message": "Hết phiên làm việc, vui lòng đăng nhập lại"}, status=520)
    if request.method == 'POST':        
        file_data = request.files.get('file', None)
        if file_data:
            # if not file_data.name.lower().endswith(('.jpg', '.png', 'jpeg', ".JPG", ".PNG", ".JPEG")):
            #     return json({"error_code": "SESSION_EXPIRED", "error_message": "Sai định dạng file ảnh!"}, status=520)
            if len(file_data.body) > 10485760:
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Kích thước file không quá 10MB!"}, status=520)
            # minio_path = project_id
            minio_path = "post/" + post_id + "/picture"
            print("minio_path========",minio_path)
            response = await write_file_minio(file_data,minio_path,"post","system")
            # print("response=================",response)
            # post_.picture_url = response["url"]
            if post_.picture_urls is None:
                post_.picture_urls = []
            post_.picture_urls.append(response["url"]) 
            # db.session.add(post_)   
            db.session.flush()
            db.session.commit()
            return json(response, status=200)
    return json(ret,status=520)
# print(request.files.getlist("files"))
