from sanic import response as sanic_response
from application.extensions import jinja

def init_controllers(app):
    from application.controllers.helpers.access_control import require_login

    @app.middleware('request')
    async def authenticate_application_api(request):
        if request.method != 'OPTIONS' and (request.path.startswith('/api/v1/') or request.path in ('/current_user', '/logout')) and request.path not in ('/api/v1/auth/login', '/api/v1/auth/login/otp'):
            await app.session_interface.open(request)
            return require_login(request)

    # APP API
    import application.controllers.api_employee
    import application.controllers.api_ticket
    import application.controllers.api_category
    import application.controllers.api_pinboard
    import application.controllers.api_workflow
    import application.controllers.api_payroll

    # import application.controllers.api_recruit
    # import application.controllers.api_marital_status
    import application.controllers.api_source_of_hire
    import application.controllers.api_employee_type
    import application.controllers.api_location
    import application.controllers.api_org_structure

    import application.controllers.api_user
    import application.controllers.api_auth
    import application.controllers.api_academic_catalog
    import application.controllers.api_registration
    import application.controllers.api_chat
    import application.controllers.api_chat_files
    import application.controllers.api_weekly_report
    import application.controllers.api_meeting
    import application.controllers.api_defense
    import application.controllers.api_milestone
    import application.controllers.api_similarity
    import application.controllers.api_project
    import application.controllers.api_manager
    # import application.controllers.api_group_project
    import application.controllers.api_task  
    import application.controllers.upload 

    import application.controllers.api_report 
    import application.controllers.export_excel 
    import application.controllers.api_activity_log

    # @app.route('/')
    # def index(request):        
    #     return jinja.render('index.html', request)
    #     # # data = {}
    #     # return sanic_response.redirect('/admin')

    # # @app.route('/admin')
    # # def admin_index(request):
    # #     # render AdminPage
    # #     return jinja.render('index.html', request)


    @app.route('/login')
    def login_redirect(request):
        return sanic_response.redirect('/v3/login.html')

    @app.route('/')
    def index(request):
        return sanic_response.redirect('/v3/index.html')
    

    @app.route('/sales')
    def index(request):
        return jinja.render('sales-index.html', request)
