
from application.extensions import  apimanager

# import model
from application.models import Designation
# import view


#
# default generated API
def auth_func(request = None, **kw):
  pass
#
apimanager.create_api(model = Designation,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func],
                    GET_MANY=[auth_func],
                    POST=[auth_func],
                    PUT_SINGLE=[auth_func]),
    collection_name='designation')

