from copyreg import constructor
from email.policy import default
from itertools import product
from locale import currency
from operator import index
from sqlalchemy import (
    Column, String, Integer, SmallInteger, BigInteger, DateTime, Date, Boolean, DECIMAL,
    Text, ForeignKey, UniqueConstraint, JSON, Index, Float
)
from sqlalchemy.orm import relationship, backref
# from sqlalchemy.orm.collections import attribute_mapped_collection

from sqlalchemy.orm import *
from application.database import db
from application.database.model import CommonModel
from sqlalchemy.dialects.postgresql import UUID, JSONB
# from application.models.model import User, Role
import uuid
from sqlalchemy import event


def default_uuid():
    return str(uuid.uuid4())

class Job(CommonModel):
    __tablename__ = 'job'
    potential_name = db.Column(String()) #Posting Title
    department_id = db.Column(UUID(as_uuid=True), index=True)
    department_name = db.Column(String()) #Department Name
    number_positions = db.Column(Integer())

    hiring_manager_id = db.Column(UUID(as_uuid=True)) #employee_id
    hiring_manager_name = db.Column(String())

    job_designation = db.Column(String()) #Title
    opened_date = db.Column(BigInteger())
    recruiters = db.Column(JSONB()) #employee list
    recruiter_name = db.Column(String())  
    potential_type = db.Column(String())     #Job Type

    closing_date = db.Column(BigInteger()) #Target Date
    work_exp = db.Column(String()) #[ "None", "Fresher", "0-1 year", "1-3 years", "4-5 years", "5+ years" ]
    status = db.Column(Integer()) #"Waiting for approval", "On-Hold", "Filled", "Cancelled", "Declined", "Inactive" ]
    skillsets = db.Column(JSONB()) #Required Skills
    industry = db.Column(String()) 
    upper_salary = db.Column(String())

    #address
    location_id = db.Column(UUID(as_uuid=True))
    location_name = db.Column(String()) #city
    state = db.Column(String()) #province
    country_id = db.Column(UUID(as_uuid=True))
    country_name = db.Column(String())
    zipcode = db.Column(String()) #Postal Code
    is_remote = db.Column(Boolean())

    description = db.Column(Text()) #Job Description
    requirements = db.Column(Text())
    benefits = db.Column(Text())
    tenant_id = db.Column(String(), index=True)

# class Candidate(CommonModel):
#     __tablename__ = 'candidate'
