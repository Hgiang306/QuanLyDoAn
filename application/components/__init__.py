# Register Blueprints/Views.
from application.extensions import jinja
from application.components.base.model import *
from application.components.user.model import *
from application.components.coupon.model import*
from application.components.tenant.model import*
from application.models.models import*




def init_components(app):
    import application.components.user.view
    import application.components.coupon.view
    import application.components.designation.view
    # import application.components.coupon.api_v2   

 


    @app.route('/')
    def index(request):
        return jinja.render('pixel-index.html', request)
    

    @app.route('/sales')
    def index(request):
        return jinja.render('sales-index.html', request)
