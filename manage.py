import os
import multiprocessing

# Auto-load env/devenv if running directly via python manage.py
if os.path.exists('env/devenv'):
    with open('env/devenv') as _f:
        for _line in _f:
            _line = _line.strip()
            if _line and not _line.startswith('#') and '=' in _line:
                _k, _v = _line.split('=', 1)
                _k = _k.strip()
                _v = _v.strip().strip('"').strip("'")
                if _k not in os.environ:
                    os.environ[_k] = _v

from manager import Manager
from application import run_app

from application.database import db
import asyncio

import sqlalchemy
from sqlalchemy.inspection import inspect
import json
import traceback
from application.models.models import (Notify, NotifyUser)
from application.models.model_category import (Currency,Country)
from gatco_restapi.helpers import to_dict


manager = Manager()

@manager.command
def run():
    ENVIRONMENT = os.getenv('ENVIRONMENT')
    port = int(os.getenv('PORT', 9035))
    if ENVIRONMENT == "gonerp":
        run_app(host="0.0.0.0", port=3023)
    else:
        run_app(host="0.0.0.0", port=port)
    
@manager.command
def create_data():
    from application.components.datas.view import create_data
    loop = asyncio.get_event_loop()
    try:
        loop.run_until_complete(
            asyncio.gather(
                create_data()
            )
        )
    except Exception:
        exept_txt = traceback.format_exc()
        print("exept_txt", exept_txt)
    finally:
        loop.close()


# @manager.command
# def add_notify_template(): #### Notify
#     codes = [
#         "ENOVESTOR_REQUEST_CONFIRM",
#         "ENOVESTOR_REQUEST_",
#         "OTHER_CERTIFY"
#     ]

#     for code in codes:
#         item = db.session.query(Notify).filter(Notify.notify_no == code).first()
#         if item is None:
#             item = Notify()
#             item.notify_no = code
#             item.title = code
#             item.notify_type = "email"
#             db.session.add(item)

#     db.session.commit()




@manager.command
def generate_schema(path = "static/schema", exclude = None, prettyprint = True):
    """ Generate javascript schema static\schema"""
    exclude_list = None

    if not os.path.exists(path):
        os.makedirs(path)
    
    if exclude is not None:
        exclude_list = exclude.split(",")
        
    for cls in [cls for cls in db.Model._decl_class_registry.values() if isinstance(cls, type) and issubclass(cls, db.Model)]:
        classname = cls.__name__
        print('classname: ',classname)
        if (exclude_list is not None) and (classname in exclude_list):
            continue
        schema = {}
        for col in cls.__table__.c:
            col_type = str(col.type)
            schema_type = ''
            if 'DECIMAL' in col_type:
                schema_type = 'number'
            if col_type in ['INTEGER','SMALLINT', 'FLOAT', 'BIGINT' ]:
                schema_type = 'number'
            if col_type == 'DATETIME':
                schema_type = 'datetime'
            if col_type == 'DATE':
                schema_type = 'datetime'
            if 'VARCHAR' in col_type:
                schema_type = 'string'
            if col_type in ['VARCHAR', 'UUID', 'TEXT']:
                schema_type = 'string'
            if col_type in ['JSON', 'JSONB']:
                schema_type = 'json'
            if 'BOOLEAN' in col_type:
                schema_type = 'boolean'
            
            schema[col.name] = {"type": schema_type}
            
            if col.primary_key:
                schema[col.name]["primary"] = True
            #nullabel
            if (not col.nullable) and (not col.primary_key):
                schema[col.name]["required"] = True
                
            if hasattr(col.type, "length") and (col.type.length is not None):
                schema[col.name]["length"] = col.type.length
            
            #default
            if (col.default is not None) and (col.default.arg is not None) \
                and (not callable(col.default.arg)) and not isinstance(col.default.arg, sqlalchemy.sql.functions.GenericFunction):
                #print(col.default, col.default.arg, callable(col.default.arg))
                schema[col.name]["default"] = col.default.arg
                
            #User confirm_password
            if (classname == "User") and ("password" in col.name):
                schema["confirm_password"] = {"type": schema_type}
                schema["confirm_password"]["length"] = col.type.length
                
                
        
        relations = inspect(cls).relationships
        for rel in relations:
            if rel.direction.name in ['MANYTOMANY', 'ONETOMANY']:
                schema[rel.key] = {"type": "list"}
            if rel.direction.name in ['MANYTOONE']:
                schema[rel.key] = {"type": "dict"}
        
        if prettyprint:
            with open(path + '/' + classname + 'Schema.json', 'w') as outfile:
                json.dump(schema,  outfile, indent=4,)
        else:
            with open(path + '/' + classname + 'Schema.json', 'w') as outfile:
                json.dump(schema,  outfile,)


from application.worker.update_database import (generate_task_code_number)
@manager.command
def generate_task_code_number_job(): #### generate_task_code_number    
    print("======generate_task_code_number==================================================")
    generate_task_code_number()

from application.worker.notification import (send_email_nottification)
@manager.command
def send_mail_message(): #### send_email_nottification    
    print("======send_mail_message=========================")
    send_email_nottification()


from application.worker.notification import (task_late_notification)
@manager.command
def task_late_notification_job():
    print("======task_late_notification=========================")
    task_late_notification()

@manager.command
def import_danhmuc():
    from application.worker.import_data_cate import (
        do_work_add_danhmuc_currencies,do_work_add_danhmuc_attendance_status)
    do_work_add_danhmuc_currencies()
    do_work_add_danhmuc_attendance_status()

@manager.command
def import_danhmuc_1():
    from application.worker.import_data_cate import (
        do_work_add_danhmuc_attendance_status)
    do_work_add_danhmuc_attendance_status()

@manager.command
def generate_constant_file(root_path = "static/app/constant/"):
    """ Generate constant file"""

    if not os.path.exists(root_path):
        os.makedirs(root_path)
    schema = {}    

    country_singapore = db.session.query(Country).filter(Country.code=='SG').first()
    if country_singapore is not None:
        schema["country_of_birth"] = to_dict(country_singapore)

    currency_sgd = db.session.query(Currency).filter(Currency.code=='SGD').first()
    if currency_sgd is not None:
        schema["currency"] = to_dict(currency_sgd)

    print('generate_constant_file============')
    with open(root_path + '/' + 'default_selectize.json', 'w') as outfile:
        json.dump(schema,  outfile, indent=4,)

# @manager.command
# def print_router(root_path = "static/app/constant/"):
#     """ print_router"""
#     from application.server import app

#     print("\nAll routes:")
#     for route in app.router.routes_all.values():
#         print(f"  {route.name} -> {route.uri}")

#     print("\nAll route names:")
#     print(list(app.router.routes_names.keys()))




if __name__ == '__main__':
    manager.main()

