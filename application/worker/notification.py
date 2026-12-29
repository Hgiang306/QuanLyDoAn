import os
import re
from application.models.models import (NotifyUser,Task,Employee)

from application.database import redisdb, db
from math import floor
import time
from gatco.response import json, text, html
from application.server import app
from application.controllers.api_manager import (auth_func,auth_func_admin,deny_request)
#############
import smtplib, ssl
from email import utils
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.utils import formataddr
from datetime import datetime, timezone, timedelta

from application.controllers.api_manager import (gen_nottification, gen_notify_keys_function)
from application.worker.send_mail import (send_mail_aws,is_valid_email)
from jinja2 import Template
import json as json_lib

### SEND EMAIL NOTTIFICATION
def send_email_nottification(**kw):
    print("======send_email_nottification=========================")
    while True:
        print("NotifyUser====================",floor(time.time()))
        time.sleep(30)
        for notify_user in db.session.query(NotifyUser).with_for_update().\
            filter(NotifyUser.send_at == None).all():
            print("NotifyUser send mail====================",notify_user.id,notify_user.user_email)            
            notify_user.send_at = floor(time.time())
            db.session.flush()
            if not is_valid_email(notify_user.user_email):                
                print("NotifyUser email: -",notify_user.user_email,"- is not email")
                continue
            email_data = {}
            email_data["receiver"] = notify_user.user_email
            email_data["subject"] = notify_user.title
            email_data["content"] = notify_user.content
            send_mail_aws(email_data)
        db.session.commit()

### SEND EMAIL NOTTIFICATION
def task_late_notification(**kw):
    time_now = floor(time.time())
    time_check_start = time_now + (24*60*60)
    time_check_end = time_now + (2*24*60*60)

    input_data = {}
    notify_content = ''
    CONSTANT_ROOT = app.config['CONSTANT_ROOT']
    FILE_NAME = "notify_email.json"

    if not os.path.exists(CONSTANT_ROOT):
        os.makedirs(CONSTANT_ROOT)
    file_path = os.path.join(CONSTANT_ROOT, FILE_NAME)
    print('container_path=======================',file_path)

    if os.path.exists(file_path):
        with open(file_path, 'r') as outfile:
            file_data = json_lib.load(outfile)
            print("static_file_path=======================================", outfile, file_data) 
            if "task_late" in file_data: 
                notify_content = file_data["task_late"]   
    print('notify_content=====================================',notify_content)
    
    CONSTANT_ROOT = app.config['CONSTANT_ROOT']
    NOTIFY_KEYS_FILE = app.config['NOTIFY_KEYS_FILE']
    if not os.path.exists(CONSTANT_ROOT):
        os.makedirs(CONSTANT_ROOT)
    file_path = os.path.join(CONSTANT_ROOT, NOTIFY_KEYS_FILE)
    if not os.path.exists(file_path):
        gen_notify_keys_function()
    with open(file_path, 'r') as outfile:
        input_data = json_lib.load(outfile)

    for task_late in db.session.query(Task).filter(Task.status!=5).filter(Task.status!=6).\
        filter(Task.end_time>=time_check_start).filter(Task.end_time<time_check_end).all():
        input_data["name"] = task_late.name
        input_data["date"] = datetime.fromtimestamp(task_late.end_time,tz=timezone(timedelta(hours=7))).strftime('%d/%m/%Y')
        input_data["time"] =datetime.fromtimestamp(task_late.end_time,tz=timezone(timedelta(hours=7))).strftime("%H:%M")
        print("date==========================================18/10 00",input_data["date"],input_data["time"])
        notify_recipient_ids = [] 
        print("task_late send mail====================",task_late.id,task_late.name)  
        notify_recipient_ids.append(task_late.assignee_id)
        notify_recipient_ids.append(task_late.report_to)
        for member_incharge in task_late.members_incharge:      
            notify_recipient_ids.append(member_incharge.id)
        print("notify_recipient_ids============================================",notify_recipient_ids)
        notify_recipient_ids = list(set(notify_recipient_ids))
        for employee_id in notify_recipient_ids: 
            if employee_id is None:
                continue
            employee = Employee.query.get(employee_id)
            if employee is None:
                continue

            if not is_valid_email( employee.email):                
                print("NotifyUser email: -", employee.email,"- is not email")
                continue

            input_data["recipient_name"] = employee.name
            input_data["recipient_phone"] = employee.work_phone_number
            input_data["recipient_email"] = employee.email
                
            email_data = {}
            email_data["receiver"] = input_data["recipient_email"]
            email_data["subject"] = "Task Delay Notification: " +  input_data["name"]
            email_data["content"] = Template(notify_content).render(**input_data)

            print("task_late_input_data=======================================",task_late,input_data)

            send_mail_aws(email_data)
    return None
