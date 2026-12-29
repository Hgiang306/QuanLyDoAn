from application.extensions import apimanager
from gatco.response import json, text, html
# import model
# from application.models.model_category import (Currency,Country,District)
# from application.models.models import (Department,Designation,MaritalStatus)
# from application.models.model_recruit import *
# from application.models import (GroupProject)

# import view
from application.controllers.helpers.helper_common import (deny_request,data_validation,
        gen_name_for_search,add_tenant_id,postprocess_gen_stt,
        cookie_current_uid,filter_tenant_id,cookie_tenant_id)
from application.controllers.export_excel  import category_export_excel

#
# default generated API
def auth_func(request = None, **kw):  
    login_user_id = cookie_current_uid(request)
    if login_user_id is None:
        return json({"error_code": "PERMISSION_DENY", "error_message":"Permission deny"}, status=520)

def auth_func_admin(request=None, **kw):
    pass

async def pogetm_excel_export(request=None, Model=None, result=None, **kw):
    excel_export = request.args.get("excel")
    if excel_export:
        print("excel_export=======================",excel_export)
        return await category_export_excel(result["objects"], Model.__tablename__,Model.__name__)


### generate nottification (NotifyUser-notify_user) 
async def gen_nottification(request=None, result=None, data=None, Model=None, instance_id=None, **kw):
    print("gen_nottification==================================================================")

