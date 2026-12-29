from application.extensions import apimanager
from gatco.response import json, text, html
# import model
from application.models.model_workflow import (Workflow,WorkflowItem,WorkflowTask)
# import view
from application.controllers.helpers.helper_common import (deny_request,data_validation,
        gen_name_for_search,add_tenant_id,postprocess_gen_stt,
        cookie_current_uid,filter_tenant_id,cookie_tenant_id)

from application.controllers.api_category import (auth_func)


### Workflow
apimanager.create_api(collection_name='workflow', model=Workflow,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func], 
            POST=[auth_func,gen_name_for_search],
            PUT_SINGLE=[auth_func,gen_name_for_search], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)

### WorkflowItem
apimanager.create_api(collection_name='workflow_item', model=WorkflowItem,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func], 
            POST=[auth_func,gen_name_for_search],
            PUT_SINGLE=[auth_func,gen_name_for_search], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)


### WorkflowTask
apimanager.create_api(collection_name='workflow_task', model=WorkflowTask,
    methods=['GET', 'POST', 'DELETE', 'PUT'],
    url_prefix='/api/v1',
    preprocess=dict(GET_SINGLE=[auth_func], GET_MANY=[auth_func], 
            POST=[auth_func,gen_name_for_search],
            PUT_SINGLE=[auth_func,gen_name_for_search], PUT_MANY=[deny_request], 
            DELETE_MANY=[deny_request], DELETE_SINGLE=[auth_func]),
    postprocess=dict(GET_SINGLE=[], GET_MANY=[postprocess_gen_stt], POST=[], 
            PUT_SINGLE=[],  DELETE_SINGLE=[], DELETE_MANY=[]),)