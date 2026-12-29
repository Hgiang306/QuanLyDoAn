from math import floor
from posixpath import split
# import sys
# import json
# import random
# import string
# from urllib import response
# import uuid
# import sqlalchemy
from sqlalchemy.inspection import inspect
# import json
# import traceback
# import asyncio
# from manager import Manager
# from datetime import datetime, timedelta
# from application import run_app
from application.database import db

from application.extensions import auth

# from sqlalchemy import or_
# from manager import Manager
# from sqlalchemy.inspection import inspect
# from application import run_app
# from application.server import app
from application.database import db

# from application.extensions import auth

# from gatco_restapi.helpers import to_dict
from gatco.response import text
# from gatco_restapi import  ProcessingException
from gatco_restapi.helpers import to_dict

import ujson
import xlrd
import time
from datetime import datetime, timedelta, timezone
# import pandas as pd
# import numpy as np
import os

from application.models.model_category import (Country,Currency)
from application.models.model_payroll import *
from random import randint 
from slugify import slugify


def convert_text_khongdau(text):
    if text is None:
        return None
    ten = slugify(text.lower(), separator=" ")
    ten = ten.strip()
    return ten


# repo\application\workers\import_file\country.json
def do_work_add_danhmuc_country():
    try:
        SITE_ROOT = os.path.realpath(os.path.dirname(__file__))
        path = os.path.join(SITE_ROOT, "import_file", "country.json")
        print("country====", path)
        data_country = ujson.load(open(path))

        count = 0
        for item_country in data_country:

            count = count + 1   
            country_code = item_country.get('iso_codes').split('/')[0].strip()
            check_country = Country.query.filter(Country.code == country_code).first()
            if (check_country is None):
                quocgia_new = Country(code=country_code, name=item_country.get('country_name'),
                    phone_code=item_country.get('phone_code'), iso_codes=item_country.get('iso_codes'))
                quocgia_new.name_for_search=convert_text_khongdau(item_country.get('country_name'))
                db.session.add(quocgia_new)
                db.session.flush()
        db.session.commit()
        print("count==============", count)
    except Exception as e:
        print("country  ERROR", e)

def do_work_add_danhmuc_currencies():
    try:
        SITE_ROOT = os.path.realpath(os.path.dirname(__file__))
        path = os.path.join(SITE_ROOT, "import_file", "currencies.json")
        print("currencies====", path)
        data_currencies = ujson.load(open(path))

        count = 0
        for item_currencie in data_currencies:
            count = count + 1   
            currencie_new = Currency(name=item_currencie.get('name'),code=item_currencie.get('code'))
            currencie_new.name_for_search=convert_text_khongdau(item_currencie.get('name'))
            db.session.add(currencie_new)
            db.session.flush()
        db.session.commit()
        print("count==============", count)
    except Exception as e:
        print("currencies  ERROR", e)


def do_work_add_danhmuc_attendance_status(tenant_id=None):
    try:
        SITE_ROOT = os.path.realpath(os.path.dirname(__file__))
        path = os.path.join(SITE_ROOT, "import_file", "attendance_status.json")
        print("attendance_status====", path)
        data_attendance_status = ujson.load(open(path))
        db.session.query(AttendanceStatus).filter(AttendanceStatus.tenant_id==tenant_id).delete()
        db.session.commit()
        count = 0
        for item_as in data_attendance_status:
            count = count + 1   
            as_new = AttendanceStatus(name=item_as.get('name_vi'),code=item_as.get('code'))
            as_new.name_for_search=convert_text_khongdau(item_as.get('name_vi'))
            as_new.name_en=item_as.get('name_en')
            as_new.ord=count
            as_new.day_factor=item_as.get('day_factor')
            as_new.tenant_id=tenant_id            
            db.session.add(as_new)
            db.session.flush()
        db.session.commit()
        print("count==============", count)
    except Exception as e:
        print("AttendanceStatus  ERROR", e)


