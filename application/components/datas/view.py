from application.models import  EmployeeType
from application.models import  SourceOfHire
from application.models import  MaritalStatus
from application.database import db


async def create_data():
    data_new = []
    data_types = ['Single', 'Married', 'Widowed','Divorced']
    for name in data_types:
        data_new.append(MaritalStatus(name=name))
    db.session.add_all(data_new)
    db.session.commit()