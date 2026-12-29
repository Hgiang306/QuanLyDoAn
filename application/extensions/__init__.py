from .useragent import GatcoUserAgent
from gatco_auth import Auth
from gatco_restapi import APIManager
from gatco_acl.acl import ACL 
from .jinja import Jinja
from application.database import db
from application.server import app

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, scoped_session
import asyncio
import ujson

from gatco_acl.constants import FULL, ALL


##### Import MinIO library.
from minio import Minio
# from minio.error import (ResponseError, BucketAlreadyOwnedByYou, BucketAlreadyExists)
try:
    minioClient = Minio(app.config['MINIO_URL'],
                        access_key=app.config['MINIO_ACCESS_KEY'],
                        secret_key=app.config['MINIO_SECRET_KEY'],
                        secure=ujson.loads(app.config['MINIO_SECURE']))
    # Make a bucket with the make_bucket API call.
    print("Minio connection")
    # try:
    #     if minioClient.bucket_exists("source-code-management") == False:
    #         minioClient.make_bucket("source-code-management")
    # except BucketAlreadyOwnedByYou as err:
    #     print('BucketAlreadyOwnedByYou====', err)
    # except BucketAlreadyExists as err:
    #     print('BucketAlreadyExists====', err)
    # except ResponseError as err:
    #     print('ResponseError====', err)
    # except:
    #     pass
except:
     print('MinioResponseError====')
     minioClient = None

# minioClient = ''

auth = Auth()
apimanager = APIManager()
jinja = Jinja()
racl = ACL()


def init_extensions(app):
    GatcoUserAgent.init_app(app)
    auth.init_app(app)
    #sqlalchemy or motor
    #with scoped_session() as session:
    apimanager.init_app(app, sqlalchemy_db=db)
    jinja.init_app(app)
    racl.init_app(app)
    
    @racl.user_loader
    def acl_user_loader(request):
        #user = auth.current_user(request)
        #print(user)
        #print("acl_user_loader", user)
        user = {"id": 1, "name": "Hong"}
        return user
        
    @racl.authorization_method
    def acl_authorization_method(user, they):
        they.can(FULL, "Cart")
        
        
        they.cannot("UPDATE", 'Page')
        def if_author(page):
            print("if_author",page.author)
            return page.author == "ABC"

        they.can("EDIT", 'Page', if_author)
        they.can("DELETE", 'Page', lambda a: a.author == "CDE")
    
    