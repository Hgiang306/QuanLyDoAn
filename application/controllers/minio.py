import os, sys
import io
# from PIL import Image
import time
import os.path
# import httplib2
# import base64
# import ujson
# import requests
# from application.models.model_category import *
# from application.models.model_manage import *
# from application.models.models import *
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
from application.controllers.helpers.helper_common import (convert_text_for_search)

async def write_file_minio(file, minio_path, element_type, file_type): 
    print("write_file_minio", file.name)
    bucket_name = app.config['MINIO_BUCKET_NAME']     
    if not bucket_name:
        return json({"error_code": "BUCKET_INVALID","error_message": "bucket is missing"}, status=520) 
    if not minio_path:
        return json({"error_code": "MINIO_PATH_INVALID","error_message": "minio_path is missing"}, status=520)
    
    # file_name_arr = file.name.split(".") 
    file_type = file.name.split(".").pop()   
    data_length = len(file.body)
    # BLOCKSIZE = 65536
    # if(data_length<=0):
    #     return json({"error_code": "Error","error_message": "File không hợp lệ"}, status=520)
    # elif (data_length<BLOCKSIZE):
    #     BLOCKSIZE = data_length

    file_id = str(uuid.uuid4())
    minio_file_name = file_id + "_file"
    minio_path = minio_path + "/" + minio_file_name + "." + file_type
    file_data_upload = io.BytesIO(file.body)
    if not minioClient.bucket_exists(bucket_name):
        minioClient.make_bucket(bucket_name)
    minioClient.put_object(bucket_name,minio_path,file_data_upload,
        length=data_length,metadata={"name": convert_text_for_search(file.name)},)

    res ={}
    res['id'] = file_id
    res['name'] = file.name
    res['type'] = file_type
    res['size'] = data_length
    res['url'] = minio_path
    return res
    # return json(res, status=200)


async def get_file_minio(minio_path,file_path):     
    print("get_file_minio================================")
    return None
 


async def delete_file_minio(minio_path): 
    print("delete_file_minio================================", minio_path)
    bucket_name = app.config['MINIO_BUCKET_NAME']     
    if not bucket_name:
        return json({"error_code": "BUCKET_INVALID","error_message": "bucket is missing"}, status=520) 
    if not minio_path:
        return json({"error_code": "MINIO_PATH_INVALID","error_message": "minio_path is missing"}, status=520)
  
    if not minioClient.bucket_exists(bucket_name):
        minioClient.make_bucket(bucket_name)
    minioClient.remove_object(bucket_name, minio_path)
    # res = {}
    return None



