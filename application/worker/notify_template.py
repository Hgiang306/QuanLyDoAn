import re
from application.models.models import (NotifyUser,Notify)
from application.database import redisdb, db
from math import floor
import time
from gatco.response import json, text, html
from application.server import app
from application.controllers.api_manager import (auth_func,auth_func_admin,deny_request)
#############
### GENERATE NOTTIFICATION TEMPLATE
async def gen_notify_template(request, tenant_id=None, user_id = None):
    print('gen_notify_template=======================================')

   
    return json({}, status=200)
