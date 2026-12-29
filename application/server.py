""" App entry point. """

from application.config.config import Config
from gatco import Gatco
from gatco.sessions import RedisSessionInterface
from gatco.cors import CORS, cross_origin

app = Gatco(name=__name__)
app.config.from_object(Config)
app.session_interface = RedisSessionInterface()

cors = CORS(app, automatic_options=True)


from application.database import init_database
from application.extensions import init_extensions
from application.controllers import init_controllers

import os
if os.path.exists('./static'):
    for entry in ('index.html', 'login.html', 'otp.html', 'app', 'css', 'images', 'lib', 'vendors'):
        app.static('/' + entry, os.path.join('./static', entry))

init_database(app)
init_extensions(app)
init_controllers(app)
