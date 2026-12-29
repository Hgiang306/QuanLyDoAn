import sys
sys.path.insert(0, '/mnt/d/Workspace/repo')

from application.server import app, init_database
init_database(app)

from application.extensions import db
from application.models.model_manage import Project, Employee
from gatco_restapi.search import search
import json

search_params = {
    'filters': {
        '$and': [
            {'tenant_id': {'$eq': 'default'}},
            {'$or': [{'is_archive': {'$eq': False}}, {'is_archive': {'$isnull': None}}]}
        ]
    }
}

try:
    q = search(db.session, Project, search_params)
    print("Search query success, count:", q.count())
    objs = q.all()
    print("Objs:", objs)
    from gatco_restapi.helpers import to_dict
    for o in objs:
        d = to_dict(o)
        print("To dict success, id:", d.get('id'), d.get('name'))
    
    # Now test add_project_member
    from application.controllers.api_project import add_project_member
    result = {'objects': [to_dict(o) for o in objs]}
    import asyncio
    asyncio.get_event_loop().run_until_complete(add_project_member(result=result))
    print("add_project_member success!")

except Exception as e:
    import traceback
    traceback.print_exc()
