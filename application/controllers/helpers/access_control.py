"""Session identity and project authorization shared by application APIs."""

import uuid
import time
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from gatco.response import json
from application.extensions import auth


def session_user(request):
    try:
        user = auth.current_user(request)
    except Exception:
        user = None
    if not user:
        user = request.get('session', {}).get('current_user') or request.get('session', {}).get('_auth')
    return user if isinstance(user, dict) else {}


def require_login(request=None, **kw):
    user = session_user(request)
    if not user.get('id'):
        return json({'error_code': 'UNAUTHORIZED', 'error_message': 'Vui lòng đăng nhập lại.'}, status=401)
    if user.get('role') not in ('admin', 'lecturer', 'student'):
        return json({'error_code': 'FORBIDDEN', 'error_message': 'Tài khoản không có quyền truy cập.'}, status=403)
    action = (request.method, request.path)
    if action in (('GET', '/api/v1/auth/logout'), ('POST', '/api/v1/auth/logout'),
                  ('GET', '/logout'), ('POST', '/logout')):
        return None
    if '_password_change_required' not in request:
        from application.database import db
        from application.models import Employee
        try:
            employee_id = uuid.UUID(str(user.get('employee_id') or user['id']))
        except (ValueError, TypeError):
            return json({'error_code': 'UNAUTHORIZED', 'error_message': 'Vui lòng đăng nhập lại.'}, status=401)
        try:
            # Close this read independently of a handler's ORM transaction.
            with db.engine.connect() as connection:
                row = connection.execute(select([Employee.tags]).where(
                    Employee.id == employee_id).where(Employee.deleted == False)).first()
        except SQLAlchemyError:
            return json({'error_code': 'AUTH_UNAVAILABLE', 'error_message': 'Chưa kiểm tra được tài khoản. Vui lòng thử lại.'}, status=503)
        if row is None:
            return json({'error_code': 'UNAUTHORIZED', 'error_message': 'Tài khoản không còn hoạt động. Vui lòng đăng nhập lại.'}, status=401)
        tags = row[0] if isinstance(row[0], dict) else {}
        metadata = tags.get('auth') if isinstance(tags.get('auth'), dict) else {}
        expires = metadata.get('passwd_expired_date')
        try:
            expired = expires is not None and int(expires) <= int(time.time())
        except (ValueError, TypeError, OverflowError):
            expired = True
        request['_password_change_required'] = bool(metadata.get('must_change_password') or expired)
        if bool(user.get('require_change_passwd')) != request['_password_change_required']:
            user = dict(user, require_change_passwd=request['_password_change_required'])
            request['session']['current_user'] = user
            request['session']['_auth'] = user
    if request['_password_change_required'] and action not in (
            ('POST', '/api/v1/auth/change_password'),
            ('GET', '/api/v1/auth/me'), ('GET', '/current_user')):
        return json({'error_code': 'PASSWORD_CHANGE_REQUIRED', 'require_change_passwd': True,
                     'error_message': 'Bạn cần đổi mật khẩu trước khi sử dụng chức năng này.'},
                    status=403, headers={'Cache-Control': 'no-store'})
    return None


def require_admin(request=None, **kw):
    error = require_login(request)
    if error is not None:
        return error
    if session_user(request).get('role') != 'admin':
        return json({'error_code': 'FORBIDDEN', 'error_message': 'Chỉ Quản trị viên được thực hiện thao tác này.'}, status=403)
    return None


def accessible_project_ids(user):
    """None means administrator access; other roles get explicit project IDs."""
    if user.get('role') == 'admin':
        return None
    from application.database import db
    from application.models import Project, ProjectEmployee, Employee
    try:
        uid = uuid.UUID(str(user.get('employee_id') or user.get('id') or ''))
    except (ValueError, TypeError):
        return []
    ids = {str(pid) for (pid,) in db.session.query(ProjectEmployee.project_id).filter(ProjectEmployee.employee_id == uid).all()}
    if user.get('role') == 'lecturer':
        ids.update(str(pid) for (pid,) in db.session.query(Project.id).filter(Project.author_id == uid, Project.deleted == False).all())
    elif user.get('role') == 'student':
        emp = db.session.query(Employee).filter(Employee.id == uid, Employee.deleted == False).first()
        tags = emp.tags if emp and isinstance(emp.tags, dict) else {}
        registration = tags.get('registration') if isinstance(tags.get('registration'), dict) else {}
        if registration.get('status') == 'approved' and registration.get('project_id'):
            ids.add(str(registration['project_id']))
    return list(ids)


def require_project_access(request, project_id):
    error = require_login(request)
    if error is not None:
        return error
    from application.database import db
    from application.models import Project
    try:
        parsed_id = uuid.UUID(str(project_id))
    except (ValueError, TypeError):
        return json({'error_code': 'PARAM_ERROR', 'error_message': 'Mã đề tài không hợp lệ.'}, status=400)
    if db.session.query(Project.id).filter(Project.id == parsed_id, Project.deleted == False).first() is None:
        return json({'error_code': 'NOT_FOUND', 'error_message': 'Không tìm thấy đề tài.'}, status=404)
    ids = accessible_project_ids(session_user(request))
    if ids is not None and str(project_id) not in ids:
        return json({'error_code': 'FORBIDDEN', 'error_message': 'Bạn không có quyền truy cập đề tài này.'}, status=403)
    return None


def filter_project_records(request=None, search_params=None, Model=None, **kw):
    ids = accessible_project_ids(session_user(request))
    if ids is not None:
        from application.database import db
        from application.models import Task, TaskComment
        if Model.__tablename__ == 'project':
            field = 'id'
        elif hasattr(Model, 'project_id'):
            field = 'project_id'
        elif hasattr(Model, 'task_id'):
            field = 'task_id'
            ids = [str(task_id) for (task_id,) in db.session.query(Task.id).filter(Task.project_id.in_(ids)).all()]
        elif hasattr(Model, 'comment_id'):
            field = 'comment_id'
            ids = [str(comment_id) for (comment_id,) in db.session.query(TaskComment.id).join(Task, TaskComment.task_id == Task.id).filter(Task.project_id.in_(ids)).all()]
        else:
            return json({'error_code': 'FORBIDDEN', 'error_message': 'Không xác định được phạm vi dữ liệu.'}, status=403)
        search_params.setdefault('filters', {}).setdefault('$and', []).append({field: {'$in': ids}})


def require_model_project_access(request=None, Model=None, instance_id=None, data=None, **kw):
    from application.database import db
    user = session_user(request)
    if user.get('role') == 'admin':
        return None
    if Model.__tablename__ == 'project' and request.method == 'POST':
        if user.get('role') != 'lecturer':
            return json({'error_code': 'FORBIDDEN', 'error_message': 'Chỉ giảng viên và quản trị viên được tạo đề tài.'}, status=403)
        data['author_id'] = user.get('employee_id') or user['id']
        data['status'] = 0
        return None
    row = db.session.query(Model).filter(Model.id == instance_id).first() if instance_id else None
    if row is not None and Model.__tablename__ == 'project' and request.method == 'GET' and user.get('role') == 'student' and row.status == 1:
        return None
    project_id = (row.id if Model.__tablename__ == 'project' else getattr(row, 'project_id', None)) if row else None
    if not project_id and isinstance(data, dict):
        project_id = data.get('project_id')
    if not project_id:
        from application.models import Task, TaskComment
        task_id = getattr(row, 'task_id', None) if row else None
        comment_id = getattr(row, 'comment_id', None) if row else None
        if isinstance(data, dict):
            task_id = data.get('task_id') or task_id
            comment_id = data.get('comment_id') or comment_id
        if comment_id:
            comment = db.session.query(TaskComment).filter(TaskComment.id == comment_id).first()
            task_id = comment.task_id if comment else None
        task = db.session.query(Task).filter(Task.id == task_id).first() if task_id else None
        project_id = task.project_id if task else None
    error = require_project_access(request, project_id)
    if error is not None:
        return error
    if isinstance(data, dict) and data.get('project_id') and str(data['project_id']) != str(project_id):
        error = require_project_access(request, data['project_id'])
        if error is not None:
            return error
    if Model.__tablename__ == 'project' and request.method != 'GET':
        if user.get('role') != 'lecturer':
            return json({'error_code': 'FORBIDDEN', 'error_message': 'Sinh viên không có quyền sửa hoặc xóa đề tài.'}, status=403)
        if isinstance(data, dict):
            data.pop('author_id', None)
            data.pop('members', None)
            if row and 'status' in data and int(data['status']) != row.status and (row.status in (0, 4) or int(data['status']) == 4):
                return json({'error_code': 'FORBIDDEN', 'error_message': 'Chỉ Quản trị viên được duyệt hoặc từ chối đề tài.'}, status=403)
    return None
