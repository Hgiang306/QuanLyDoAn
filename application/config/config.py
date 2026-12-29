import os

class Config(object):
    TITLE = 'Workspace'
    TENANT = None
    ENVIRONMENT = os.getenv('ENVIRONMENT')  # production, staging, development, lalanow
    # ENVIRONMENT = 'development'
    APP_TYPE = 'CRM'
    GROQ_API_KEY = os.getenv('GROQ_API_KEY', '').strip()
    GROQ_MODEL = os.getenv('GROQ_MODEL', 'openai/gpt-oss-20b').strip() or 'openai/gpt-oss-20b'
    API_VERSION = 'v1'
    RELEASE_VERSION = '3.1.13'

    #     os.getenv('CRM_DB_PASSWORD'), os.getenv('CRM_DB_ADDR'), os.getenv('CRM_DB_NAME'))
    

    SQLALCHEMY_DATABASE_URI = os.environ["SQLALCHEMY_DATABASE_URI"]

    DOMAIN = 'http://workspace.mydev.local'
    HOST = DOMAIN
    STATIC_URL = 'https://static.upgo.vn/crm/'+RELEASE_VERSION
    WEBSOCKET_URI = 'wss://ws1.upgo.vn/ws'
    IMAGES_STORAGE_URL = 'https://static.upgo.vn/crm/'+RELEASE_VERSION+'/images'
    FILE_STORE_PATH = '/var/www/static/crm/file/'
    FILE_STORAGE_URL = 'https://static.upgo.vn/crm/file/'
    FS_ROOT_FILE = "static/upload/"
    CONSTANT_ROOT = "application/constant"
    CONSTANT_STATIC_ROOT = "static/app/constant"    
    NOTIFY_KEYS_FILE = "notify_keys.json"
    NOTIFY_TEMPLATE_FILE = "notify_template.json"
    
    BARCODE_STORAGE_PATH = 'crm/'+RELEASE_VERSION+'/images/barcodes/'
    BARCODE_TYPE = 'code128'
    # EMAIL_ACCOUNT = os.getenv('EMAIL_ACCOUNT')


    REQUEST_TIMEOUT = 86400
    RESPONSE_TIMEOUT = 86400
    AUTH_LOGIN_ENDPOINT = 'login'
    AUTH_PASSWORD_HASH = 'sha512_crypt'
    AUTH_PASSWORD_SALT = 'add_salt'
    SECRET_KEY = os.environ.get("SECRET_KEY")
    SESSION_COOKIE_SALT = 'salt_key'
    SESSION_COOKIE_DOMAIN = os.getenv('SESSION_COOKIE_DOMAIN', None)

    JWT_ALGORITHMS='HS256'
    JWT_SIGNATURE = os.getenv('JWT_SIGNATURE', None)

    SESSION_REDIS_ADDR = os.getenv('REDIS_ADDRESS_URI') or 'localhost'
    SESSION_REDIS_PORT = 6379
    SESSION_REDIS_DB = int(os.getenv('SESSION_REDIS_DB', 0)) if os.getenv('SESSION_REDIS_DB') else 0
    SESSION_REDIS_URI = "redis://" + \
        str(SESSION_REDIS_ADDR)+":" + \
        str(SESSION_REDIS_PORT)+"/"+str(SESSION_REDIS_DB)

    QUEUE_REDIS_ADDR = os.getenv('QUEUE_REDIS_ADDR')
    QUEUE_REDIS_PORT = 6379
    QUEUE_REDIS_DB = os.getenv('QUEUE_REDIS_DB')
    QUEUE_REDIS_URI = "redis://" + \
        str(QUEUE_REDIS_ADDR)+":" + \
        str(QUEUE_REDIS_PORT)+"/"+str(QUEUE_REDIS_DB)

    WS_REDIS_ADDR = os.getenv('WS_REDIS_ADDR')
    WS_REDIS_PORT = 6379
    WS_REDIS_DB = os.getenv('WS_REDIS_DB')
    WS_REDIS_URI = "redis://" + \
        str(WS_REDIS_ADDR)+":" + \
        str(WS_REDIS_PORT)+"/"+str(WS_REDIS_DB)

    # REDIS_QUEUE_ADDR = 'redis.upgo.local'
    REDIS_QUEUE_ADDR = 'localhost'
    REDIS_QUEUE_PORT = 6379
    REDIS_QUEUE_DB = 7
    REDIS_QUEUE_URI = "redis://" + \
        str(REDIS_QUEUE_ADDR)+":" + \
        str(REDIS_QUEUE_PORT)+"/"+str(REDIS_QUEUE_DB)

    REDIS_DB = 1
    
    MINIO_URL = os.getenv('MINIO_URL')
    MINIO_ACCESS_KEY = os.getenv('MINIO_ACCESS_KEY')
    MINIO_SECRET_KEY = os.getenv('MINIO_SECRET_KEY')
    MINIO_SECURE = os.getenv('MINIO_SECURE')
    MINIO_BUCKET_NAME = os.getenv('MINIO_BUCKET_NAME')
    MINIO_STORED = os.getenv('MINIO_STORED')

    INTERNAL_ACCESS_TOKEN = os.getenv('INTERNAL_ACCESS_TOKEN')
    
    UPGO_COMMON_SERVICE_URL = 'https://service.upgo.vn'
    UPGO_ACCOUNT_URL = 'https://account.upgo.vn'
    UPGO_CRM_URL = 'https://crm.upgo.vn'
    UPGO_WIFI_URL = 'https://wifi.upgo.vn'
    UPGO_CHATBOT_URL = 'https://bot.upgo.vn'
    UPGO_POS_URL = 'https://banhang.upgo.vn'
    UPGO_SITE_URL = 'http://site.upgo.vn'
    UPSTART_MEEUP_URL = 'http://api.meeup.io'
    UPGO_GAME_URL = 'https://game.upgo.vn'
    UPGO_AIRFLOW_LOCAL_URL = 'http://192.168.80.154:8080'
    UPGO_SCHEDULED_STORE_URL = 'http://103.74.122.225:19999'
    UPGO_AIRFLOW_URL = 'https://airflow.upgo.vn'
    ZALO_APP_ID = '3312872401618465480'
    ZALO_GRAPH_VERSION = 'v2.0'
    ZALO_GRAPH_API = 'https://graph.zalo.me'
    INCLUDE_VAT = False

    if ENVIRONMENT == 'staging':
        TENANT = None
        API_VERSION = 'v1'
        RELEASE_VERSION = '3.1.19'
        SQLALCHEMY_DATABASE_URI = 'postgresql://%s:%s@%s:5432/%s' % (os.getenv('CRM_DB_USERNAME'),\
            os.getenv('CRM_DB_PASSWORD'), os.getenv('CRM_DB_ADDR'), os.getenv('CRM_DB_NAME'))

        DOMAIN = 'https://devcrm.upgo.vn'
        HOST = DOMAIN
        STATIC_URL = 'https://devstatic.upgo.vn/crm/'+RELEASE_VERSION
        WEBSOCKET_URI = 'wss://dws1.upgo.vn/ws'
        IMAGES_STORAGE_URL = 'https://devstatic.upgo.vn/crm/'+RELEASE_VERSION+'/images'
        FILE_STORE_PATH = '/var/www/html/static/crm/file/'
        FILE_STORAGE_URL = 'https://devstatic.upgo.vn/crm/file/'

        UPGO_COMMON_SERVICE_URL = 'https://service.upgo.vn'
        UPGO_ACCOUNT_URL = 'https://devaccount.upgo.vn'
        UPGO_CRM_URL = 'https://devcrm.upgo.vn'
        UPGO_WIFI_URL = 'https://devwifi.upgo.vn'
        UPGO_CHATBOT_URL = 'https://bot.upgo.vn'
        UPGO_POS_URL = 'https://pos.upgo.vn'
        UPGO_SITE_URL = 'http://devsite.upgo.vn'
        UPGO_GAME_URL = 'https://devgame.upgo.vn'
        UPSTART_MEEUP_URL = 'http://api.meeup.io'

    elif ENVIRONMENT == 'development':
        TENANT = 'tn8786956760899883'
        # TENANT = 'demo'
        DOMAIN = 'http://workspace.mydev.local'
        # DOMAIN = 'http://account.mydev.local'
        HOST = DOMAIN
        STATIC_URL = 'static37'        
        ACCOUNT_URL = 'http://account.mydev.local'
        CRM_URL = 'http://crm.mydev.local'
        SQLALCHEMY_DATABASE_URI = os.environ["SQLALCHEMY_DATABASE_URI"]
        
        SESSION_COOKIE_DOMAIN = os.getenv('SESSION_COOKIE_DOMAIN', None)
        REDIS_QUEUE_ADDR = "localhost"
        SESSION_REDIS_ADDR = "localhost"
        SESSION_REDIS_DB = 0
        SESSION_REDIS_PORT = 6379
        SESSION_REDIS_URI = "redis://" + \
            str(SESSION_REDIS_ADDR)+":" + \
            str(SESSION_REDIS_PORT)+"/"+str(SESSION_REDIS_DB)
        UPGO_ACCOUNT_URL = 'http://account.mydev.local'
        UPGO_CRM_URL = 'http://crm.mydev.local'
        DEFAULT_ACCESS_TOKEN = os.environ.get("DEFAULT_ACCESS_TOKEN")
        INTERNAL_ACCESS_TOKEN = os.environ.get("INTERNAL_ACCESS_TOKEN")
    
    elif ENVIRONMENT == 'datalake-dev':
        DOMAIN = 'https://dtl-workspace.gonapp.net'
        HOST = DOMAIN
        STATIC_URL = 'static37'        
        ACCOUNT_URL = 'https://dtl-account.gonapp.net'
        CRM_URL = 'https://dtl-crm.gonapp.net'
        
        SESSION_COOKIE_DOMAIN = '.gonapp.net'
        REDIS_QUEUE_ADDR = "localhost"
        SESSION_REDIS_ADDR = "localhost"
        SESSION_REDIS_DB = 0
        SESSION_REDIS_PORT = 6379
        SESSION_REDIS_URI = "redis://" + \
            str(SESSION_REDIS_ADDR)+":" + \
            str(SESSION_REDIS_PORT)+"/"+str(SESSION_REDIS_DB)
        UPGO_ACCOUNT_URL = ACCOUNT_URL
        UPGO_CRM_URL = CRM_URL
        
    elif ENVIRONMENT == 'gonerp':
        TENANT = 'tn8786956760899883'
        # TENANT = 'demo'
        DOMAIN = 'https://people.gonerp.com'
        # DOMAIN = 'http://account.mydev.local'
        HOST = DOMAIN
        STATIC_URL = 'static37'        
        ACCOUNT_URL = 'https://account.gonerp.com'
        CRM_URL = 'https://crm.gonerp.com'

        
        SESSION_COOKIE_DOMAIN = '.gonerp.com'
        REDIS_QUEUE_ADDR = "localhost"
        SESSION_REDIS_ADDR = "localhost"
        SESSION_REDIS_DB = 1
        SESSION_REDIS_PORT = 6379
        SESSION_REDIS_URI = "redis://" + \
            str(SESSION_REDIS_ADDR)+":" + \
            str(SESSION_REDIS_PORT)+"/"+str(SESSION_REDIS_DB)
        UPGO_ACCOUNT_URL = 'https://account.gonerp.com'
        UPGO_CRM_URL = 'https://crm.gonerp.com'
        DEFAULT_ACCESS_TOKEN = os.environ.get("DEFAULT_ACCESS_TOKEN")
        INTERNAL_ACCESS_TOKEN = os.getenv('INTERNAL_ACCESS_TOKEN')

    elif ENVIRONMENT == 'production':
        # TENANT = 'tn8786956760899883'
        # TENANT = 'demo'
        DOMAIN = 'https://workspace.gonplatform.com'
        # DOMAIN = 'http://account.mydev.local'
        HOST = DOMAIN
        STATIC_URL = 'static37'        
        ACCOUNT_URL = 'https://account.gonplatform.com'
        CRM_URL = 'https://crm.gonplatform.com'

        
        SESSION_COOKIE_DOMAIN = '.gonplatform.com'
        # REDIS_QUEUE_ADDR = "localhost"
        # SESSION_REDIS_ADDR = "localhost"
        SESSION_REDIS_DB = 5
        # SESSION_REDIS_PORT = 6379
        # SESSION_REDIS_URI = "redis://" + \
        #     str(SESSION_REDIS_ADDR)+":" + \
        #     str(SESSION_REDIS_PORT)+"/"+str(SESSION_REDIS_DB)
        UPGO_ACCOUNT_URL = ACCOUNT_URL
        UPGO_CRM_URL = CRM_URL
        DEFAULT_ACCESS_TOKEN = os.environ.get("DEFAULT_ACCESS_TOKEN")
        INTERNAL_ACCESS_TOKEN = os.getenv('INTERNAL_ACCESS_TOKEN')


