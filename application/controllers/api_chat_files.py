"""Private chat attachments, authorized through the same conversation guards."""
import hashlib
import io
import uuid
from pathlib import Path
from urllib.parse import quote

from PIL import Image
from gatco.response import json, raw

from application.server import app
from application.database import db
from application.models import Post
from application.controllers.api_chat import (
    ChatError, chat_endpoint, _uuid, _thread_id, _lock_thread, _thread_query, _visible_messages,
)

CATEGORY = 'DATN_CHAT_UPLOAD'
ROOT = Path(__file__).resolve().parents[2] / 'private_uploads' / 'datn_chat'
MAX_BYTES = 25 * 1024 * 1024
IMAGE_TYPES = {'.jpg': ('JPEG', 'image/jpeg'), '.jpeg': ('JPEG', 'image/jpeg'),
               '.png': ('PNG', 'image/png'), '.gif': ('GIF', 'image/gif'), '.webp': ('WEBP', 'image/webp')}
FILE_TYPES = {'.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.csv', '.zip', '.rar'}


def _upload(employee, thread_id, attachment_id):
    return db.session.query(Post).filter(Post.id == _uuid(attachment_id), Post.category_name == CATEGORY,
        Post.tenant_id == employee.tenant_id, Post.code == thread_id.hex, Post.deleted == False).first()


def _path(thread_id, attachment_id):
    return ROOT / thread_id.hex / _uuid(attachment_id).hex


@app.route('/api/v1/datn/chat/contacts/<peer_id>/uploads', methods=['POST'])
@chat_endpoint(file_access=True)
def chat_upload(request, employee, contacts, thread_id):
    if thread_id == _thread_id(employee.tenant_id, employee.id, 'ai'):
        raise ChatError('Chỉ gửi ảnh/tệp trong hội thoại SV/GVHD hoặc nhóm.')
    file = request.files.get('file') if request.files else None
    if not file or not file.body:
        raise ChatError('Chưa chọn tệp hoặc tệp rỗng.')
    if len(file.body) > MAX_BYTES:
        raise ChatError('Mỗi tệp có dung lượng tối đa 25 MB.', 413)
    name = str(file.name or '').replace('\\', '/').split('/')[-1]
    if not name or len(name) > 200 or any(ord(c) < 32 or ord(c) == 127 for c in name):
        raise ChatError('Tên tệp không hợp lệ hoặc dài quá 200 ký tự.')
    extension = Path(name).suffix.lower()
    if extension not in FILE_TYPES and extension not in IMAGE_TYPES:
        raise ChatError('Hỗ trợ ảnh JPG/PNG/GIF/WebP, PDF, Word, Excel, PowerPoint, TXT/CSV và ZIP/RAR.')
    kind, mime = 'file', 'application/octet-stream'
    if extension in IMAGE_TYPES:
        try:
            with Image.open(io.BytesIO(file.body)) as picture:
                if picture.format != IMAGE_TYPES[extension][0] or picture.width * picture.height > 25000000:
                    raise ValueError()
                picture.verify()
        except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
            raise ChatError('Ảnh không hợp lệ, sai định dạng hoặc vượt quá 25 triệu điểm ảnh.')
        kind, mime = 'image', IMAGE_TYPES[extension][1]
    client_id = _uuid(request.form.get('client_id') if request.form else None)
    aid = uuid.uuid5(thread_id, 'upload:%s:%s' % (employee.id, client_id))
    digest = hashlib.sha256(file.body).hexdigest()
    _lock_thread(employee.tenant_id, thread_id)
    existing = _upload(employee, thread_id, aid)
    if existing:
        if existing.tags['digest'] != digest or existing.tags['name'] != name:
            raise ChatError('Mã tải lên đã dùng cho tệp khác.', 409)
        metadata = {k: existing.tags[k] for k in ('id', 'name', 'size', 'mime', 'kind')}
    else:
        metadata = {'id': str(aid), 'name': name, 'size': len(file.body), 'mime': mime, 'kind': kind}
        target = _path(thread_id, aid)
        try:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(file.body)
            db.session.add(Post(id=aid, category_name=CATEGORY, code=thread_id.hex, tenant_id=employee.tenant_id,
                                author_employee_id=employee.id, title=name,
                                tags=dict(metadata, digest=digest)))
            db.session.commit()
        except OSError:
            target.unlink(missing_ok=True)
            raise ChatError('Không ghi được tệp vào hệ thống lưu trữ. Vui lòng thử lại.', 503)
        except Exception:
            target.unlink(missing_ok=True)
            raise
    return json({'object': dict(metadata, url='/api/v1/datn/chat/contacts/%s/attachments/%s' % (request['chat_peer_id'], aid))}, status=201)


@app.route('/api/v1/datn/chat/contacts/<peer_id>/attachments/<attachment_id>', methods=['GET', 'DELETE'])
@chat_endpoint(file_access=True)
def chat_attachment(request, employee, contacts, thread_id, attachment_id=None):
    upload = _upload(employee, thread_id, attachment_id)
    if not upload:
        raise ChatError('Không tìm thấy tệp.', 404)
    owner = str(upload.author_employee_id) == str(employee.id)
    message_id = upload.tags.get('message_id')
    if request.method == 'DELETE':
        _lock_thread(employee.tenant_id, thread_id)
        db.session.refresh(upload)
        if not owner or upload.tags.get('message_id'):
            raise ChatError('Chỉ gỡ tệp chờ gửi của chính mình.', 403)
        upload.deleted = True
        db.session.commit()
        _path(thread_id, upload.id).unlink(missing_ok=True)
        return json({'ok': True})
    if message_id:
        thread = _thread_query(employee.tenant_id, thread_id).first()
        if not _visible_messages(employee, thread_id, thread).filter(
                Post.id == _uuid(message_id), ~Post.tags.contains({'recalled': True})).first():
            raise ChatError('Tệp không còn trong lịch sử bạn được phép xem.', 403)
    elif not owner:
        raise ChatError('Tệp chưa được gửi trong hội thoại.', 403)
    target = _path(thread_id, upload.id)
    if not target.is_file():
        raise ChatError('Tệp không còn trên hệ thống lưu trữ.', 404)
    inline = upload.tags['kind'] == 'image' and request.args.get('download') != '1'
    return raw(target.read_bytes(), headers={
        'Content-Type': upload.tags['mime'], 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Content-Disposition': ('inline' if inline else 'attachment') + '; filename="attachment"; filename*=UTF-8\'\'' + quote(upload.tags['name'], safe=''),
    })
