import redis
from gatco_sqlalchemy import SQLAlchemy
try:
    from application.libs.gatco_motor import Motor
except Exception:
    Motor = None
from application.server import app

db = SQLAlchemy()
redisdb = None

# redis_db = redis.StrictRedis(host=app.config.get('SESSION_REDIS_ADDR'),\
#                              port=app.config.get('SESSION_REDIS_PORT'),\
#                              db=app.config.get('SESSION_REDIS_DB'),\
#                              password=None)

# wsdb = redis.StrictRedis(host=app.config.get('WS_REDIS_ADDR'),\
#                          port=app.config.get('WS_REDIS_PORT'),\
#                          db=app.config.get('WS_REDIS_DB'),\
#                          password=None)

# queue_db = redis.StrictRedis(host=app.config.get('QUEUE_REDIS_ADDR'),\
#                          port=app.config.get('QUEUE_REDIS_PORT'),\
#                          db=app.config.get('QUEUE_REDIS_DB'),\
#                          password=None)
# redisdb = redis.StrictRedis(host='0.0.0.0', port=6379, db=0)



def init_database(app):
    db.init_app(app)
    global redisdb
    redisdb = redis.StrictRedis(host=app.config.get('SESSION_REDIS_ADDR'),\
                            port=app.config.get('SESSION_REDIS_PORT'),\
                            db=app.config.get('SESSION_REDIS_DB'),\
                            password=None)
