from math import floor
from posixpath import split
from sqlalchemy.inspection import inspect
from application.database import db

from application.extensions import auth

from application.database import db
from gatco.response import text
from gatco_restapi.helpers import to_dict

import ujson
import xlrd
import time
from datetime import datetime, timedelta, timezone
import os

from application.models import (Task)
from random import randint 
from slugify import slugify


# def convert_text_khongdau(text):
#     if text is None:
#         return None
#     ten = slugify(text.lower(), separator=" ")
#     ten = ten.strip()
#     return ten

def generate_task_code_number():
    try:
        count = 0
        for item_task in db.session.query(Task).all():
            if item_task.code is None:
                continue
            count = count + 1   
            if not "-" in item_task.code:
                continue
            task_code_num = item_task.code.split("-")[1]
            if not task_code_num:
                continue
            if not task_code_num.isdigit():
                continue
            item_task.code_num = int(task_code_num)
            db.session.flush()            
            print("count==============", count, item_task.code,"===",item_task.code_num)
        db.session.commit()
    except Exception as e:
        print("task code number  ERROR", e)
