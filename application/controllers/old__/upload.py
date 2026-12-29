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
# from application.models.model_file import FileInfo
from application.controllers.helpers.helper_common import current_uid, default_uuid

import uuid
from application.extensions import minioClient
from io import BytesIO
import re


def check_current_uid(request):
    user_token = request.headers.get("TOKEN-R-USER",None)
    if user_token is None:
        user_token = request.args.get("user_token",None)
    if user_token is None:
        cookie = request.headers.get("Cookie",None).split("; ")
        for i in cookie:
            check_token = i.split("=")
            if 'TOKEN-R-USER' in check_token:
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


# @app.route('/image/upload', methods=['POST'])
@app.route('/admin/api/v1/upload_file/image', methods=['POST'])
async def imgupload(request):
    ret = None
    # url = app.config['IMAGE_SERVICE_URL']
    # fsroot = app.config['FS_ROOT']
    uid_current = current_uid(request)
    if uid_current is None:
        return json({"error_code": "SESSION_EXPIRED", "error_message": "Hết phiên làm việc, vui lòng đăng nhập lại"}, status=520)
    print("__________enter_the_upload_func_____")
    if request.method == 'POST':
        file_data = request.files.get('image', None)
        if file_data :
            if not file_data.name.lower().endswith(('.jpg', '.png', 'jpeg')):
               return json({"error_code": "SESSION_EXPIRED", "error_message": "Sai định dạng file ảnh"}, status=520)
            if len(file_data.body) > 10485760:
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Kích thước file không quá 10MB!"}, status=520)
            response = await write_file(file_data,'image/',None, None,"system")
            return json(response, status=200)
    return json(ret)

@app.route('/admin/api/v1/upload_file/avatar', methods=['POST'])
async def imgupload(request):
    ret = None
    # url = app.config['IMAGE_SERVICE_URL']
    # fsroot = app.config['FS_ROOT']
    uid_current = current_uid(request)
    if uid_current is None:
        return json({"error_code": "SESSION_EXPIRED", "error_message": "Hết phiên làm việc, vui lòng đăng nhập lại"}, status=520)
    print("__________enter_the_upload_func_____")
    if request.method == 'POST':
        file_data = request.files.get('image', None)
        if file_data:
            if not file_data.name.lower().endswith(('.jpg', '.png', 'jpeg')):
               return json({"error_code": "SESSION_EXPIRED", "error_message": "Sai định dạng file ảnh"}, status=520)
            if len(file_data.body) > 10485760:
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Kích thước không quá 10MB!"}, status=520)
            response = await write_file(file_data, 'avatar/', None, None, "system")
            return json(response, status=200)
    return json(ret)

@app.route('/admin/api/v1/upload_file/logo', methods=['POST'])
async def imgupload(request):
    ret = None
    # url = app.config['IMAGE_SERVICE_URL']
    # fsroot = app.config['FS_ROOT']
    uid_current = current_uid(request)
    if uid_current is None:
        return json({"error_code": "SESSION_EXPIRED", "error_message": "Hết phiên làm việc, vui lòng đăng nhập lại"}, status=520)
    if request.method == 'POST':
        file_data = request.files.get('image', None)
        print("size=========", len(file_data.body))
        if file_data:
            if not file_data.name.lower().endswith(('.jpg', '.png', 'jpeg')):
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Sai định dạng file ảnh!"}, status=520)
            if len(file_data.body) > 10485760:
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Kích thước file không quá 10MB!"}, status=520)
            response = await write_file(file_data, 'logo/', None, None, "system")
            return json(response, status=200)
    return json(ret)


@app.route('/admin/api/v1/upload_document/<project_id>', methods=['POST'])
async def imgupload(request,type_doc=None, project_id=None):
    ret = None
    # url = app.config['IMAGE_SERVICE_URL']
    # fsroot = app.config['FS_ROOT']
    document_type_id = request.form.get("doc_type_id")
    uid_current = current_uid(request)
    # token = None
    # if uid_current is None:
    #     cookie = request.headers.get("Cookie",None).split("; ")
        
    #     for i in cookie:
    #         check_token = i.split("=")
    #         if (token is None) and 'TOKEN-R-USER' in check_token:
    #             token = check_token[1]

    #     print("cookie", cookie, token)
        
    #     if token is None:
    #         return json({"error_code": "SESSION_EXPIRED", "error_message": "Hết phiên làm việc, vui lòng đăng nhập lại"}, status=520)
    #     uid_current = redisdb.get("sessions:" + token)
    #     if uid_current is not None:
    #         uid_current = uid_current.decode("utf-8")
    if uid_current is None:
        return json({"error_code": "SESSION_EXPIRED", "error_message": "Hết phiên làm việc, vui lòng đăng nhập lại"}, status=520)
    print("__________enter_the_upload_func_pdf_____")
    if request.method == 'POST':
        file_data = request.files.get('file', None)
        if file_data:
            if not file_data.name.lower().endswith(('.pdf', '.xlsx', '.xls', '.doc', '.docx', '.ppt', '.pptx')):
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Sai định dạng file pdf, excel, word"}, status=520)
            if len(file_data.body) > 31457280:
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Kích thước file không quá 30MB!"}, status=520)
            document_type = db.session.query(DocumentType.code).filter(DocumentType.id == document_type_id).first()[0]
            response = await write_file_minio(file_data, project_id + '/document/', "document", project_id, document_type,"system")
            return response
    return json(ret)

@app.route('/admin/api/v1/upload_file/exe/<release_id>', methods=['POST'])
async def imgupload(request,release_id =None):
    ret = None
    # url = app.config['IMAGE_SERVICE_URL']
    # fsroot = app.config['FS_ROOT']
    if release_id is None:
        return json({"error_code": "DATA_INVALID", "error_message": "release_id is None"}, status=520)
    uid_current = current_uid(request)
    if uid_current is None:
        return json({"error_code": "SESSION_EXPIRED", "error_message": "Hết phiên làm việc, vui lòng đăng nhập lại"}, status=520)
    if request.method == 'POST':
        file_data = request.files.get('exe', None)
        if file_data :
            if not file_data.name.lower().endswith('.exe'):
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Sai định dạng file exe"}, status=520)
            if len(file_data.body) > 104857600:
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Kích thước file không quá 100MB!"}, status=520)
            response = await write_file(file_data,release_id +"/"+'exe/',None, None,"system")
            return json(response, status=200)
    return json(ret)

@app.route('/admin/api/v1/upload_file/zip/<project_id>', methods=['POST'])
async def imgupload(request,project_id =None):
    ret = {"message": "none"}
    # url = app.config['IMAGE_SERVICE_URL']
    # fsroot = app.config['FS_ROOT']
    if project_id is None:
        return json({"error_code": "DATA_INVALID", "error_message": "Project_id is None"}, status=520)
    uid_current = check_current_uid(request)
    if uid_current is None:
        return json({"error_code": "SESSION_EXPIRED", "error_message": "Hết phiên làm việc, vui lòng đăng nhập lại"}, status=520)
    if request.method == 'POST':
        print("in_1_______________")
        file_data = request.files.get('file', None)
        print("file_data==========", request)
        if file_data :
            print("in_2_______________")
            if not file_data.name.lower().endswith('.zip'):
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Sai định dạng file zip"}, status=520)
            # if len(file_data.body) > 104857600:
            #     return json({"error_code": "SESSION_EXPIRED", "error_message": "Kích thước file không quá 100MB!"}, status=520)
            response = await write_file(file_data,project_id +"/"+'zip/',None, None,"system")
            # product_file=ProductionFile()
            # product_file.project_id=project_id
            # product_file.type ='deploy_zip'
            # product_file.state_sync =1
            # product_file.production_file_url =response.url
            # db.session.add(product_file)
            # db.session.commit()
            return json(response, status=200)
    return json(ret)


@app.route('/admin/api/v1/upload_file/icon/<release_id>', methods=['POST'])
async def imgupload(request, release_id=None):
    ret = None
    uid_current = check_current_uid(request)
    if uid_current is None:
        return json({"error_code": "SESSION_EXPIRED", "error_message": "Hết phiên làm việc, vui lòng đăng nhập lại"}, status=520)
    if request.method == 'POST':
        file_data = request.files.get('file', None)
        if file_data:
            if not file_data.name.lower().endswith(('.jpg', '.png', 'jpeg', ".JPG", ".PNG", ".JPEG")):
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Sai định dạng file ảnh!"}, status=520)
            if len(file_data.body) > 10485760:
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Kích thước file không quá 10MB!"}, status=520)
            response = await write_file(file_data, 'icon/', None, None, "system")
            old_url = db.session.query(Release.icon_url).filter(Release.id == release_id).first()[0]
            if old_url is not None:
                if os.path.exists(old_url[1:]):
                    os.remove(old_url[1:])
            url = response['url']
            db.session.query(Release).filter(Release.id == release_id).update({Release.icon_url: url})
            db.session.commit()
            return json(response, status=200)
    return json(ret)

@app.route('/admin/api/v1/upload_file/screenshot/<project_id>', methods=['POST'])
async def imgupload(request, release_id=None, project_id=None):
    ret = None
    uid_current = check_current_uid(request)
    if uid_current is None:
        return json({"error_code": "SESSION_EXPIRED", "error_message": "Hết phiên làm việc, vui lòng đăng nhập lại"}, status=520)
    if request.method == 'POST':
        file_data = request.files.get('file', None)
        if file_data:
            if not file_data.name.lower().endswith(('.jpg', '.png', 'jpeg', ".JPG", ".PNG", ".JPEG")):
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Sai định dạng file ảnh!"}, status=520)
            if len(file_data.body) > 10485760:
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Kích thước file không quá 10MB!"}, status=520)
            response = await write_file(file_data, 'sceenshot/' + project_id + "/", None, None, "system")
            screenshot_image = ScreenshotImage()
            screenshot_image.url_image = response['url']
            screenshot_image.project_id = project_id
            db.session.add(screenshot_image)
            db.session.commit()
            id = db.session.query(ScreenshotImage.id).filter(ScreenshotImage.url_image == response['url']).first()
            response['id'] = str(id)
            return json(response, status=200)
    return json(ret)

async def write_file_minio(file, file_path, file_type, project_id, document_type, uid_current):
    # url = app.config['FILE_SERVICE_URL']
    print("write_file_minio", file.name)
    fsroot = app.config['FS_ROOT_FILE']
    if not os.path.exists(fsroot):
        os.makedirs(fsroot)
    container_path = os.path.join(fsroot, file_path)
    if not os.path.exists(container_path):
        os.makedirs(container_path)
         
    type_name = file.name.split(".")[-1]
    name = file.name[0:len(file.name) - len(type_name) - 1]

    BLOCKSIZE = 65536
    sha256 = hashlib.sha256()
    file_data = file.body
    data_length = len(file_data)
    if(data_length<=0):
        return json({"error_code": "Error","error_message": "File không hợp lệ"}, status=520)
    elif (data_length<BLOCKSIZE):
        BLOCKSIZE = data_length
    sha256.update(file_data)        
    str_sha256 = sha256.hexdigest()   
    
    time_now = str(floor(time.time()))
    file_name_upload = f'{name}_{time_now}.{type_name}'
    file_name = f'{name}.{type_name}'

    async with aiofiles.open(f'{container_path}{file_name_upload}' , 'wb+') as f:
        await f.write(file.body)
        # print("ghi file thanh cong path====",container_path + str_sha256 + extname)
    f.close()
    print("project_id==========", project_id, file_name)
    print("minio==========", minioClient.bucket_exists("my-bucket"), file_name)
    

    if not minioClient.bucket_exists(project_id):
        minioClient.make_bucket(project_id)
    minioClient.fput_object( project_id, f'{document_type}/{file_name_upload}', f'{container_path}{file_name_upload}')
    if os.path.exists(f'{container_path}{file_name_upload}'):
        os.remove(f'{container_path}{file_name_upload}')
    # if file_type == 'document':
    #     document_file = DocumentFile()
    #     document_file.document_id = document_id
    #     document_file.name = file_name
    #     document_file.object_file_minio = f'{document_type}/{file_name_upload}'
    #     db.session.add(document_file)
    #     db.session.commit()
    res ={}
    res['file_name'] = file_name
    res['object_file_minio'] = f'{document_type}/{file_name_upload}'
    return json(res, status=200)


async def write_file(file, type_file, fileId, attrs, uid_current):
    # url = app.config['FILE_SERVICE_URL']
    fsroot = app.config['FS_ROOT_FILE']
    if not os.path.exists(fsroot):
        os.makedirs(fsroot)
    container_path = os.path.join(fsroot, type_file)
    if not os.path.exists(container_path):
        os.makedirs(container_path)
    file_name = os.path.splitext(file.name)[0]
    extname = os.path.splitext(file.name)[1]
        
    BLOCKSIZE = 65536
    sha256 = hashlib.sha256()
    file_data = file.body
    data_length = len(file_data)
    if(data_length<=0):
        return json({"error_code": "Error","error_message": "File không hợp lệ"}, status=520)
    elif (data_length<BLOCKSIZE):
        BLOCKSIZE = data_length
    sha256.update(file_data)        
    str_sha256 = sha256.hexdigest()   
    
    time_now = str(floor(time.time()))

    async with aiofiles.open(container_path + time_now + str_sha256 + extname, 'wb+') as f:
        await f.write(file.body)
        print("ghi file thanh cong path====",container_path + str_sha256 + extname)
    f.close()
    res ={}
    url_file = "/"+ container_path + time_now + str_sha256 + extname
    res["url"] = url_file
    return res

@app.route('/admin/api/v1/upload_file/product_file/<project_id>/<release_id>', methods=['POST'])
async def product_file(request, release_id=None, project_id=None):
    ret = None
    # url = app.config['IMAGE_SERVICE_URL']
    # fsroot = app.config['FS_ROOT']
    if release_id is None:
        return json({"error_code": "DATA_INVALID", "error_message": "release_id is None"}, status=520)
    uid_current = current_uid(request)
    if uid_current is None:
        cookie = request.headers.get("Cookie",None).split("; ")
        for i in cookie:
            check_token = i.split("=")
            if 'TOKEN-R-USER' in check_token:
                token = check_token[1]
        if token is None:
            return json({"error_code": "SESSION_EXPIRED", "error_message": "Hết phiên làm việc, vui lòng đăng nhập lại"}, status=520)
        uid_current = redisdb.get("sessions:" + token)
        if uid_current is not None:
            uid_current = uid_current.decode("utf-8")
    if uid_current is None:
        return json({"error_code": "SESSION_EXPIRED", "error_message": "Hết phiên làm việc, vui lòng đăng nhập lại"}, status=520)
    if request.method == 'POST':
        file = request.files.get('file', None)
        if file :
            if not file.name.lower().endswith('.exe'):
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Sai định dạng file exe"}, status=520)
            if len(file.body) > 104857600:
                return json({"error_code": "SESSION_EXPIRED", "error_message": "Kích thước file không quá 100MB!"}, status=520)
            try:
                data = io.BytesIO(file.body)
                file_name = file.name
                release = db.session.query(Release).filter(Release.id == release_id).first()
                exist__minio = release.minio_object
                if exist__minio is not None and exist__minio != 'null' and exist__minio != '':
                    minioClient.remove_object(project_id, exist__minio)
                if not minioClient.bucket_exists(project_id):
                    minioClient.make_bucket(project_id)
                await minioClient.put_object(project_id, f"production_file/{release_id}/{file_name}", data, length=len(file.body))
                release.minio_object == f"production_file/{release_id}/{file_name}"
                db.session.add(release)
                db.session.commit()
                return json({"message": "Success!"}, status=200)
            except Exception  as e:
                raise e
    return json(ret)


@app.route('/admin/api/v1/save_document_file', methods=['POST'])
async def save_document_file(request):
    param = request.json

    document_id = param["document_id"]
    minio_files = param["minio_files"]
    for minio_file in minio_files:
        document_file = DocumentFile()
        document_file.id = default_uuid()
        document_file.document_id = document_id
        document_file.name = minio_file["file_name"]
        document_file.object_file_minio = minio_file['object_file_minio']
        db.session.add(document_file)
        db.session.commit()
    return json({"message": "Success!"}, status=200)