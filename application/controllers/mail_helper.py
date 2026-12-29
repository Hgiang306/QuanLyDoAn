# -*- coding: utf-8 -*-
"""
Email & Password Security Helper for QuanLyDoAn (ĐATN Tracker)
Mirrors enocloud's SMTP mail delivery (Office365 STARTTLS / SSL),
random 8-character password generation, password hashing, and policy validation.
"""

import html
import os
import re
import ssl
import time
import random
import string
import hashlib
import secrets
import smtplib
import datetime
import traceback
from math import floor
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

# Default SMTP configuration (Gmail STARTTLS; credentials loaded from env/devenv)
DEFAULT_EMAIL_HOST = "smtp.gmail.com"
DEFAULT_EMAIL_PORT = 587
DEFAULT_EMAIL_ACCOUNT = ""
DEFAULT_EMAIL_PASSWORD = ""

EMAIL_REGEX = re.compile(r'^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$')


def generate_random_password(length=8):
    """Generate an 8-character random alphanumeric password (same formula as enocloud)."""
    chars = string.ascii_lowercase + string.ascii_uppercase + string.digits
    return ''.join(random.choice(chars) for _ in range(length))


def generate_salt():
    return secrets.token_hex(16)


def hash_password(plain_password, salt):
    """PBKDF2-HMAC-SHA256 password hashing."""
    dk = hashlib.pbkdf2_hmac(
        'sha256',
        str(plain_password).encode('utf-8'),
        str(salt).encode('utf-8'),
        100000
    )
    return dk.hex()


def verify_password(plain_password, stored_hash, salt):
    if not plain_password or not stored_hash or not salt:
        return False
    computed = hash_password(plain_password, salt)
    return secrets.compare_digest(computed, str(stored_hash))


def check_password_policy(password, min_len=8):
    """Validate password strength (matching enocloud Security Standards)."""
    if not password or len(password) < min_len:
        return False, f"Mật khẩu mới phải có ít nhất {min_len} ký tự."
    if not re.search(r'[A-Z]', password):
        return False, "Mật khẩu mới phải chứa ít nhất 1 chữ cái viết HOA (A-Z)."
    if not re.search(r'[a-z]', password):
        return False, "Mật khẩu mới phải chứa ít nhất 1 chữ cái viết thường (a-z)."
    if not re.search(r'[0-9]', password):
        return False, "Mật khẩu mới phải chứa ít nhất 1 chữ số (0-9)."
    if not re.search(r'[!@#$%^&*?_\-\.]', password):
        return False, "Mật khẩu mới phải chứa ít nhất 1 ký tự đặc biệt (!@#$%^&*?_-)."
    return True, None


def get_smtp_config():
    host = os.environ.get("EMAIL_HOST") or DEFAULT_EMAIL_HOST
    port = int(os.environ.get("EMAIL_PORT") or DEFAULT_EMAIL_PORT)
    account = os.environ.get("EMAIL_ACCOUNT") or DEFAULT_EMAIL_ACCOUNT
    password = os.environ.get("EMAIL_PASSWORD") or DEFAULT_EMAIL_PASSWORD
    return host, port, account, password


def send_mail(to_email, subject, html_content, cc=None):
    """Send an HTML email via SMTP (STARTTLS on 587 or SSL on 465), returning (ok, error_msg)."""
    try:
        email_host, email_port, email_account, email_password = get_smtp_config()

        if not email_account or not email_password:
            return False, (
                f"Chưa cấu hình Mật khẩu ứng dụng (App Password 16 ký tự) cho {email_account or 'Gmail'} "
                "trong file env/devenv (biến EMAIL_PASSWORD)."
            )

        if not to_email or not EMAIL_REGEX.match(str(to_email).strip()):
            return False, "Địa chỉ email người nhận không hợp lệ."

        recipient = str(to_email).strip().lower()
        recipients = [recipient]

        msg = MIMEMultipart('alternative')
        msg['Subject'] = subject
        msg['From'] = email_account
        msg['To'] = recipient
        if cc and EMAIL_REGEX.match(str(cc).strip()):
            msg['Cc'] = str(cc).strip().lower()
            recipients.append(str(cc).strip().lower())

        msg.attach(MIMEText(html_content, "html", "utf-8"))

        context = ssl.create_default_context()
        if email_port == 465:
            mailserver = smtplib.SMTP_SSL(email_host, email_port, context=context, timeout=20)
            mailserver.ehlo()
        else:
            mailserver = smtplib.SMTP(email_host, email_port, timeout=20)
            mailserver.ehlo()
            mailserver.starttls(context=context)
            mailserver.ehlo()

        mailserver.login(email_account, email_password)
        mailserver.sendmail(email_account, recipients, msg.as_string())
        mailserver.quit()
        print(f"[mail_helper] Email sent successfully to {recipient}: {subject}", flush=True)
        return True, None
    except Exception as e:
        print(f"[mail_helper] Send email failed to {to_email}: {type(e).__name__} - {e}", flush=True)
        traceback.print_exc()
        return False, str(e)


def send_account_activation_email(name, email, role_label, employee_no, plain_password, login_url="http://localhost:9035/v3/login.html", is_reset=False):
    """Send initial account activation or password reset email with random password."""
    action_title = "Cấp lại mật khẩu tài khoản" if is_reset else "Thông tin kích hoạt tài khoản"
    subject = f"[ĐATN] {action_title} - {name}"
    now_str = datetime.datetime.now().strftime("%d/%m/%Y %H:%M")

    intro_text = (
        f"Mật khẩu tài khoản của bạn trên hệ thống <strong>ĐATN</strong> vừa được Quản trị viên cấp lại vào lúc {now_str}."
        if is_reset else
        f"Tài khoản của bạn đã được khởi tạo trên hệ thống <strong>ĐATN - Quản lý Đồ án Tốt nghiệp</strong>."
    )

    code_row = (
        f'<tr><td style="padding:8px 0;color:#64748b;font-size:13px;width:150px;">Mã GV / MSSV:</td>'
        f'<td style="padding:8px 0;color:#0f172a;font-size:13px;font-weight:600;">{employee_no}</td></tr>'
        if employee_no else ""
    )

    html_content = f"""
    <div style="font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#f8fafc;padding:32px 16px;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 4px 20px rgba(15,23,42,0.06);">
        <div style="background:linear-gradient(135deg,#ff6b35 0%,#ff5722 100%);padding:26px 32px;color:#ffffff;">
          <div style="font-size:20px;font-weight:800;letter-spacing:-0.3px;">ĐATN</div>
          <div style="font-size:13px;opacity:0.92;margin-top:4px;">{action_title}</div>
        </div>
        <div style="padding:28px 32px;color:#334155;font-size:14px;line-height:1.6;">
          <p style="margin:0 0 14px 0;">Xin chào <strong>{name}</strong>,</p>
          <p style="margin:0 0 18px 0;">{intro_text}</p>

          <div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:18px 20px;margin:20px 0;">
            <table style="width:100%;border-collapse:collapse;">
              <tr>
                <td style="padding:8px 0;color:#64748b;font-size:13px;width:150px;">Tài khoản Email:</td>
                <td style="padding:8px 0;color:#0f172a;font-size:13px;font-weight:700;">{email}</td>
              </tr>
              {code_row}
              <tr>
                <td style="padding:8px 0;color:#64748b;font-size:13px;">Vai trò:</td>
                <td style="padding:8px 0;color:#0f172a;font-size:13px;font-weight:600;">{role_label}</td>
              </tr>
              <tr>
                <td style="padding:10px 0 4px 0;color:#64748b;font-size:13px;">Mật khẩu tạm thời:</td>
                <td style="padding:10px 0 4px 0;">
                  <span style="display:inline-block;background:#ffffff;border:1.5px dashed #ff5722;color:#ff5722;font-family:monospace;font-size:18px;font-weight:800;letter-spacing:2px;padding:6px 14px;border-radius:8px;">{plain_password}</span>
                </td>
              </tr>
            </table>
          </div>

          <div style="background:#f8fafc;border-left:4px solid #ff5722;padding:12px 16px;border-radius:6px;font-size:13px;color:#475569;margin-bottom:22px;">
            <strong>Lưu ý bảo mật:</strong> Vì lý do an toàn, hệ thống sẽ yêu cầu bạn <strong>đổi mật khẩu mới</strong> ngay trong lần đăng nhập đầu tiên bằng mật khẩu tạm thời ở trên.
          </div>

          <div style="text-align:center;margin:24px 0 12px 0;">
            <a href="{login_url}" style="display:inline-block;background:#ff5722;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 28px;border-radius:10px;">
              Đăng nhập vào hệ thống ĐATN
            </a>
          </div>
        </div>
        <div style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 32px;text-align:center;font-size:12px;color:#94a3b8;">
          Email được gửi tự động từ Hệ thống Quản lý Đồ án Tốt nghiệp.
        </div>
      </div>
    </div>
    """
    return send_mail(email, subject, html_content)


def send_password_changed_email(name, email):
    """Send password change confirmation email (matching enocloud CHANGE_PASSWORD)."""
    subject = f"[ĐATN] Đổi mật khẩu thành công - {name}"
    now_str = datetime.datetime.now().strftime("%d/%m/%Y %H:%M")

    html_content = f"""
    <div style="font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#f8fafc;padding:32px 16px;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;">
        <div style="background:linear-gradient(135deg,#10b981 0%,#059669 100%);padding:24px 32px;color:#ffffff;">
          <div style="font-size:20px;font-weight:800;">ĐATN</div>
          <div style="font-size:13px;opacity:0.92;margin-top:4px;">Xác nhận thay đổi mật khẩu thành công</div>
        </div>
        <div style="padding:28px 32px;color:#334155;font-size:14px;line-height:1.6;">
          <p style="margin:0 0 12px 0;">Xin chào <strong>{name}</strong>,</p>
          <p style="margin:0 0 16px 0;">Mật khẩu tài khoản <strong>{email}</strong> của bạn đã được cập nhật thành công vào lúc <strong>{now_str}</strong>.</p>
          <p style="margin:0;font-size:13px;color:#64748b;">Nếu bạn không thực hiện thao tác này, vui lòng liên hệ Quản trị viên ngay lập tức.</p>
        </div>
      </div>
    </div>
    """
    return send_mail(email, subject, html_content)


def send_registration_request_email(
    lecturer_name,
    lecturer_email,
    student_name,
    student_code="",
    student_class="",
    student_email="",
    student_phone="",
    project_name="",
):
    """Send email notification to GVHD when a student submits a registration request."""
    safe_lec_name = html.escape(str(lecturer_name or "Thầy/Cô"))
    safe_stu_name = html.escape(str(student_name or "Sinh viên"))
    safe_stu_code = html.escape(str(student_code or "Chưa cập nhật"))
    safe_stu_class = html.escape(str(student_class or "Chưa cập nhật"))
    safe_stu_email = html.escape(str(student_email or "Chưa cập nhật"))
    safe_stu_phone = html.escape(str(student_phone or "Chưa cập nhật"))
    safe_proj_name = html.escape(str(project_name or ""))
    now_str = datetime.datetime.now().strftime("%d/%m/%Y %H:%M")

    reg_mode_label = (
        f"Đăng ký thực hiện đề tài: <strong>{safe_proj_name}</strong>"
        if safe_proj_name else
        "Đăng ký trực tiếp theo hướng dẫn của GVHD"
    )
    subject = (
        f"[ĐATN] Sinh viên {student_name} ({student_code or 'ĐATN'}) gửi đăng ký đề tài"
        if project_name else
        f"[ĐATN] Sinh viên {student_name} ({student_code or 'ĐATN'}) gửi đăng ký hướng dẫn ĐATN"
    )

    html_content = f"""
    <div style="font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#f8fafc;padding:32px 16px;">
      <div style="max-width:580px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 4px 12px rgba(15,23,42,0.06);">
        <div style="background:linear-gradient(135deg,#f97316 0%,#ea580c 100%);padding:24px 32px;color:#ffffff;">
          <div style="font-size:20px;font-weight:800;letter-spacing:-0.3px;">ĐATN</div>
          <div style="font-size:13px;opacity:0.92;margin-top:4px;">Thông báo có sinh viên đăng ký Đồ án Tốt nghiệp</div>
        </div>
        <div style="padding:28px 32px;color:#334155;font-size:14px;line-height:1.6;">
          <p style="margin:0 0 12px 0;">Kính gửi <strong>{safe_lec_name}</strong>,</p>
          <p style="margin:0 0 16px 0;">Hệ thống <strong>ĐATN</strong> vừa ghi nhận một yêu cầu đăng ký mới gửi tới Thầy/Cô:</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #f97316;border-radius:10px;padding:16px 20px;margin:0 0 20px 0;">
            <div style="margin-bottom:8px;"><strong>Sinh viên:</strong> {safe_stu_name}</div>
            <div style="margin-bottom:8px;"><strong>MSSV:</strong> <code style="background:#e2e8f0;padding:2px 6px;border-radius:4px;">{safe_stu_code}</code></div>
            <div style="margin-bottom:8px;"><strong>Lớp / Khóa:</strong> {safe_stu_class}</div>
            <div style="margin-bottom:8px;"><strong>Email liên hệ:</strong> {safe_stu_email}</div>
            <div style="margin-bottom:8px;"><strong>Số điện thoại:</strong> {safe_stu_phone}</div>
            <div style="margin-bottom:8px;"><strong>Hình thức:</strong> {reg_mode_label}</div>
            <div><strong>Thời gian gửi:</strong> {now_str}</div>
          </div>
          <p style="margin:0;font-size:13px;color:#64748b;">
            Vui lòng đăng nhập vào hệ thống <strong>ĐATN</strong> để xem chi tiết và phê duyệt hoặc từ chối yêu cầu này.
          </p>
        </div>
        <div style="background:#f1f5f9;padding:14px 32px;text-align:center;font-size:11px;color:#94a3b8;">
          Email tự động từ hệ thống Quản lý Đồ án Tốt nghiệp. Vui lòng không trả lời email này.
        </div>
      </div>
    </div>
    """
    return send_mail(lecturer_email, subject, html_content)


def send_registration_review_email(
    student_name,
    student_email,
    lecturer_name,
    approved,
    project_name="",
    reject_reason="",
):
    """Send email notification to student when GVHD approves or rejects a registration."""
    safe_stu_name = html.escape(str(student_name or "Sinh viên"))
    safe_lec_name = html.escape(str(lecturer_name or "Giảng viên hướng dẫn"))
    safe_proj_name = html.escape(str(project_name or ""))
    safe_reason = html.escape(str(reject_reason or "GVHD chưa thể tiếp nhận trong đợt này"))
    now_str = datetime.datetime.now().strftime("%d/%m/%Y %H:%M")

    if approved:
        header_bg = "linear-gradient(135deg,#10b981 0%,#059669 100%)"
        border_color = "#10b981"
        status_title = "Đăng ký đã được phê duyệt"
        subject = f"[ĐATN] Yêu cầu đăng ký GVHD {lecturer_name} đã được phê duyệt"
        detail_html = (
            f"<div><strong>Đề tài:</strong> {safe_proj_name}</div>"
            if safe_proj_name else
            "<div><strong>Hình thức:</strong> Đăng ký theo hướng dẫn của GVHD</div>"
        )
        action_note = "Bạn có thể đăng nhập vào hệ thống ĐATN để theo dõi đề tài, kế hoạch và nhật ký thực hiện."
    else:
        header_bg = "linear-gradient(135deg,#ef4444 0%,#dc2626 100%)"
        border_color = "#ef4444"
        status_title = "Yêu cầu đăng ký chưa được tiếp nhận"
        subject = f"[ĐATN] Thông báo kết quả đăng ký GVHD {lecturer_name}"
        detail_html = f"<div><strong>Lý do:</strong> {safe_reason}</div>"
        action_note = "Bạn có thể đăng nhập vào hệ thống ĐATN để chọn đề tài hoặc GVHD khác phù hợp."

    html_content = f"""
    <div style="font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#f8fafc;padding:32px 16px;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;">
        <div style="background:{header_bg};padding:24px 32px;color:#ffffff;">
          <div style="font-size:20px;font-weight:800;">ĐATN</div>
          <div style="font-size:13px;opacity:0.92;margin-top:4px;">{status_title}</div>
        </div>
        <div style="padding:28px 32px;color:#334155;font-size:14px;line-height:1.6;">
          <p style="margin:0 0 12px 0;">Xin chào <strong>{safe_stu_name}</strong>,</p>
          <p style="margin:0 0 16px 0;">Giảng viên hướng dẫn <strong>{safe_lec_name}</strong> vừa phản hồi yêu cầu đăng ký ĐATN của bạn:</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid {border_color};border-radius:10px;padding:16px 20px;margin:0 0 20px 0;">
            <div style="margin-bottom:8px;"><strong>GVHD:</strong> {safe_lec_name}</div>
            <div style="margin-bottom:8px;"><strong>Thời gian phản hồi:</strong> {now_str}</div>
            {detail_html}
          </div>
          <p style="margin:0;font-size:13px;color:#64748b;">{action_note}</p>
        </div>
      </div>
    </div>
    """
    return send_mail(student_email, subject, html_content)


def send_project_approval_email(
    lecturer_name,
    lecturer_email,
    project_name,
    project_code="",
    approved=True,
    cohort="",
    batch="",
):
    """Send email notification to GVHD when Admin approves or rejects their proposed topic."""
    safe_lec_name = html.escape(str(lecturer_name or "Thầy/Cô"))
    safe_proj_name = html.escape(str(project_name or "Đề tài ĐATN"))
    safe_proj_code = html.escape(str(project_code or ""))
    safe_cohort = html.escape(str(cohort or ""))
    safe_batch = html.escape(str(batch or ""))
    now_str = datetime.datetime.now().strftime("%d/%m/%Y %H:%M")

    if approved:
        header_bg = "linear-gradient(135deg,#10b981 0%,#059669 100%)"
        border_color = "#10b981"
        status_title = "Đề tài ĐATN đã được phê duyệt"
        subject = f"[ĐATN] Đề tài \"{project_name}\" đã được phê duyệt"
        lead_text = "Quản trị viên đã <strong>phê duyệt và công bố</strong> đề tài Đồ án Tốt nghiệp của Thầy/Cô trên hệ thống:"
        action_note = "Đề tài đã sẵn sàng trên danh mục để sinh viên đăng ký và triển khai theo kế hoạch."
    else:
        header_bg = "linear-gradient(135deg,#ef4444 0%,#dc2626 100%)"
        border_color = "#ef4444"
        status_title = "Đề tài ĐATN chưa được phê duyệt"
        subject = f"[ĐATN] Đề tài \"{project_name}\" đã bị từ chối"
        lead_text = "Quản trị viên đã phản hồi <strong>từ chối</strong> đề tài Đồ án Tốt nghiệp sau:"
        action_note = "Thầy/Cô có thể đăng nhập vào hệ thống ĐATN để xem lại hoặc đề xuất đề tài mới phù hợp."

    extra_rows = ""
    if safe_proj_code:
        extra_rows += f'<div style="margin-bottom:8px;"><strong>Mã đề tài:</strong> <code style="background:#e2e8f0;padding:2px 6px;border-radius:4px;">{safe_proj_code}</code></div>'
    if safe_cohort or safe_batch:
        parts = [p for p in [safe_cohort, safe_batch] if p]
        extra_rows += f'<div style="margin-bottom:8px;"><strong>Khóa / Đợt:</strong> {" • ".join(parts)}</div>'

    html_content = f"""
    <div style="font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#f8fafc;padding:32px 16px;">
      <div style="max-width:580px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 4px 12px rgba(15,23,42,0.06);">
        <div style="background:{header_bg};padding:24px 32px;color:#ffffff;">
          <div style="font-size:20px;font-weight:800;letter-spacing:-0.3px;">ĐATN</div>
          <div style="font-size:13px;opacity:0.92;margin-top:4px;">{status_title}</div>
        </div>
        <div style="padding:28px 32px;color:#334155;font-size:14px;line-height:1.6;">
          <p style="margin:0 0 12px 0;">Kính gửi <strong>{safe_lec_name}</strong>,</p>
          <p style="margin:0 0 16px 0;">{lead_text}</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid {border_color};border-radius:10px;padding:16px 20px;margin:0 0 20px 0;">
            <div style="margin-bottom:8px;"><strong>Tên đề tài:</strong> {safe_proj_name}</div>
            {extra_rows}
            <div><strong>Thời gian xét duyệt:</strong> {now_str}</div>
          </div>
          <p style="margin:0;font-size:13px;color:#64748b;">{action_note}</p>
        </div>
        <div style="background:#f1f5f9;padding:14px 32px;text-align:center;font-size:11px;color:#94a3b8;">
          Email tự động từ hệ thống Quản lý Đồ án Tốt nghiệp. Vui lòng không trả lời email này.
        </div>
      </div>
    </div>
    """
    return send_mail(lecturer_email, subject, html_content)


def send_announcement_email(
    recipient_name,
    recipient_email,
    title,
    content,
    category="Thông báo chung",
    author_name="Quản trị hệ thống",
    target_label="Tất cả thành viên",
    event_time="",
    event_location="",
):
    """Send announcement notification email to targeted GVHD / Student recipients."""
    safe_name = html.escape(str(recipient_name or "Bạn"))
    safe_title = html.escape(str(title or "Thông báo mới"))
    safe_content = html.escape(str(content or "")).replace("\n", "<br>")
    safe_cat = html.escape(str(category or "Thông báo chung"))
    safe_author = html.escape(str(author_name or "Quản trị hệ thống"))
    safe_target = html.escape(str(target_label or "Tất cả thành viên"))
    safe_event_time = html.escape(str(event_time or ""))
    safe_event_loc = html.escape(str(event_location or ""))
    now_str = datetime.datetime.now().strftime("%d/%m/%Y %H:%M")

    meta_rows = (
        f'<div style="margin-bottom:6px;"><strong>Chuyên mục:</strong> {safe_cat}</div>'
        f'<div style="margin-bottom:6px;"><strong>Đối tượng nhận:</strong> {safe_target}</div>'
        f'<div style="margin-bottom:6px;"><strong>Người gửi:</strong> {safe_author} • {now_str}</div>'
    )
    if safe_event_time:
        meta_rows += f'<div style="margin-bottom:6px;"><strong>Thời gian diễn ra / Hạn:</strong> {safe_event_time}</div>'
    if safe_event_loc:
        meta_rows += f'<div style="margin-bottom:6px;"><strong>Địa điểm / Liên kết:</strong> {safe_event_loc}</div>'

    subject = f"[ĐATN] {title}"
    html_content = f"""
    <div style="font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#f8fafc;padding:32px 16px;">
      <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 4px 12px rgba(15,23,42,0.06);">
        <div style="background:linear-gradient(135deg,#f97316 0%,#ea580c 100%);padding:24px 32px;color:#ffffff;">
          <div style="font-size:20px;font-weight:800;letter-spacing:-0.3px;">ĐATN</div>
          <div style="font-size:13px;opacity:0.92;margin-top:4px;">Thông báo mới từ hệ thống Quản lý Đồ án Tốt nghiệp</div>
        </div>
        <div style="padding:28px 32px;color:#334155;font-size:14px;line-height:1.6;">
          <p style="margin:0 0 12px 0;">Xin chào <strong>{safe_name}</strong>,</p>
          <h3 style="margin:0 0 14px 0;color:#0f172a;font-size:17px;">{safe_title}</h3>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #f97316;border-radius:10px;padding:14px 18px;margin:0 0 18px 0;font-size:13px;">
            {meta_rows}
          </div>
          <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:16px 18px;color:#1e293b;margin:0 0 18px 0;">
            {safe_content}
          </div>
          <p style="margin:0;font-size:12.5px;color:#64748b;">Vui lòng đăng nhập vào hệ thống ĐATN để xem chi tiết trên Bảng tin thông báo.</p>
        </div>
        <div style="background:#f1f5f9;padding:14px 32px;text-align:center;font-size:11px;color:#94a3b8;">
          Email tự động từ hệ thống Quản lý Đồ án Tốt nghiệp. Vui lòng không trả lời email này.
        </div>
      </div>
    </div>
    """
    return send_mail(recipient_email, subject, html_content)


def send_progress_reminder_email(
    student_name,
    student_email,
    sender_name,
    project_code="",
    project_name="",
    overdue_weeks=None,
    needs_work_weeks=None,
    custom_message="",
    overdue_gates=None,
):
    """Send reminder email to student when weekly reports are overdue or need revision."""
    safe_stu = html.escape(str(student_name or "Sinh viên"))
    safe_sender = html.escape(str(sender_name or "Giảng viên hướng dẫn"))
    safe_pcode = html.escape(str(project_code or ""))
    safe_pname = html.escape(str(project_name or "Đồ án Tốt nghiệp"))
    safe_msg = html.escape(str(custom_message or "")).replace("\n", "<br>")
    now_str = datetime.datetime.now().strftime("%d/%m/%Y %H:%M")

    ov_list = [f"Tuần {w}" for w in (overdue_weeks or [])]
    nw_list = [f"Tuần {w}" for w in (needs_work_weeks or [])]

    detail_rows = (
        f'<div style="margin-bottom:8px;"><strong>Đề tài:</strong> '
        f'{(safe_pcode + " — ") if safe_pcode else ""}{safe_pname}</div>'
        f'<div style="margin-bottom:8px;"><strong>Người nhắc:</strong> {safe_sender} • {now_str}</div>'
    )
    if ov_list:
        detail_rows += f'<div style="margin-bottom:8px;color:#b91c1c;"><strong>Tuần chưa nộp (quá hạn):</strong> {", ".join(ov_list)}</div>'
    if nw_list:
        detail_rows += f'<div style="margin-bottom:8px;color:#b45309;"><strong>Tuần cần sửa / bổ sung:</strong> {", ".join(nw_list)}</div>'
    if overdue_gates:
        gate_list = ", ".join(html.escape(str(code)) for code in overdue_gates)
        detail_rows += f'<div style="margin-bottom:8px;color:#b91c1c;"><strong>Mốc quá hạn cần hoàn thành:</strong> {gate_list}</div>'

    topic_tag = f" ({project_code})" if project_code else ""
    subject = f"[ĐATN] Nhắc nhở nộp báo cáo tiến độ{topic_tag}"

    html_content = f"""
    <div style="font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#f8fafc;padding:32px 16px;">
      <div style="max-width:580px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 4px 12px rgba(15,23,42,0.06);">
        <div style="background:linear-gradient(135deg,#ef4444 0%,#dc2626 100%);padding:24px 32px;color:#ffffff;">
          <div style="font-size:20px;font-weight:800;letter-spacing:-0.3px;">ĐATN</div>
          <div style="font-size:13px;opacity:0.94;margin-top:4px;">Nhắc nhở tiến độ Đồ án Tốt nghiệp</div>
        </div>
        <div style="padding:28px 32px;color:#334155;font-size:14px;line-height:1.6;">
          <p style="margin:0 0 12px 0;">Xin chào <strong>{safe_stu}</strong>,</p>
          <p style="margin:0 0 16px 0;">Hệ thống ĐATN gửi nhắc nhở về các báo cáo tuần đang trễ hạn hoặc cần bổ sung của bạn:</p>
          <div style="background:#fef2f2;border:1px solid #fecaca;border-left:4px solid #ef4444;border-radius:10px;padding:16px 20px;margin:0 0 18px 0;font-size:13px;">
            {detail_rows}
          </div>
          {f'<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 18px;margin:0 0 18px 0;font-size:13px;"><strong>Lời nhắn:</strong><br>{safe_msg}</div>' if safe_msg else ''}
          <p style="margin:0;font-size:13px;color:#64748b;">Vui lòng đăng nhập vào hệ thống ĐATN → mục <strong>Viết Báo cáo 12 Tuần</strong> hoặc <strong>Mốc đồ án</strong> để hoàn thành nội dung được nhắc. Nếu đã hết hạn, liên hệ GVHD để được gia hạn.</p>
        </div>
        <div style="background:#f1f5f9;padding:14px 32px;text-align:center;font-size:11px;color:#94a3b8;">
          Email tự động từ hệ thống Quản lý Đồ án Tốt nghiệp. Vui lòng không trả lời email này.
        </div>
      </div>
    </div>
    """
    return send_mail(student_email, subject, html_content)


def _build_datn_card_html(header_bg, subtitle, greeting_name, lead_html, info_border_color, info_rows_html, body_box_title="", body_box_html="", footer_note=""):
    safe_greet = html.escape(str(greeting_name or "Bạn"))
    extra_box = ""
    if body_box_html:
        t_html = f"<strong>{html.escape(body_box_title)}:</strong><br>" if body_box_title else ""
        extra_box = f'<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:14px 18px;margin:0 0 18px 0;font-size:13px;color:#1e293b;">{t_html}{body_box_html}</div>'
    return f"""
    <div style="font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#f8fafc;padding:32px 16px;">
      <div style="max-width:580px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 4px 12px rgba(15,23,42,0.06);">
        <div style="background:{header_bg};padding:22px 28px;color:#ffffff;">
          <div style="font-size:20px;font-weight:800;letter-spacing:-0.3px;">ĐATN</div>
          <div style="font-size:13px;opacity:0.94;margin-top:4px;">{html.escape(subtitle)}</div>
        </div>
        <div style="padding:26px 28px;color:#334155;font-size:14px;line-height:1.6;">
          <p style="margin:0 0 12px 0;">Xin chào <strong>{safe_greet}</strong>,</p>
          <p style="margin:0 0 16px 0;">{lead_html}</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid {info_border_color};border-radius:10px;padding:14px 18px;margin:0 0 16px 0;font-size:13px;">
            {info_rows_html}
          </div>
          {extra_box}
          <p style="margin:0;font-size:12.5px;color:#64748b;">{footer_note}</p>
        </div>
        <div style="background:#f1f5f9;padding:14px 28px;text-align:center;font-size:11px;color:#94a3b8;">
          Email tự động từ hệ thống Quản lý Đồ án Tốt nghiệp. Vui lòng không trả lời email này.
        </div>
      </div>
    </div>
    """


def send_weekly_report_submitted_email(
    lecturer_name,
    lecturer_email,
    student_name,
    week,
    project_code="",
    project_name="",
    goal="",
    result="",
    is_resubmission=False,
):
    """Send email notification to GVHD when a student submits or updates a weekly report."""
    now_str = datetime.datetime.now().strftime("%d/%m/%Y %H:%M")
    safe_stu = html.escape(str(student_name or "Sinh viên"))
    safe_proj = html.escape(f"{project_code + ' — ' if project_code else ''}{project_name or 'Đồ án Tốt nghiệp'}")
    action_lbl = "nộp lại (sau yêu cầu sửa)" if is_resubmission else "nộp"
    subject = f"[ĐATN] {student_name} {action_lbl} Báo cáo Tuần {week}" + (f" ({project_code})" if project_code else "")

    info_rows = (
        f'<div style="margin-bottom:6px;"><strong>Sinh viên:</strong> {safe_stu}</div>'
        f'<div style="margin-bottom:6px;"><strong>Đề tài:</strong> {safe_proj}</div>'
        f'<div style="margin-bottom:6px;"><strong>Tuần báo cáo:</strong> Tuần {int(week)}</div>'
        f'<div><strong>Thời gian gửi:</strong> {now_str}</div>'
    )
    snip_parts = []
    if str(goal or "").strip():
        snip_parts.append(f"<strong>Mục tiêu:</strong> {html.escape(str(goal).strip()[:280])}")
    if str(result or "").strip():
        snip_parts.append(f"<strong>Kết quả:</strong> {html.escape(str(result).strip()[:400])}")
    html_content = _build_datn_card_html(
        header_bg="linear-gradient(135deg,#2563eb 0%,#1d4ed8 100%)",
        subtitle=f"Báo cáo tiến độ Tuần {int(week)} chờ duyệt",
        greeting_name=lecturer_name or "Thầy/Cô",
        lead_html=f"Sinh viên <strong>{safe_stu}</strong> vừa {action_lbl} báo cáo tiến độ tuần mới trên hệ thống:",
        info_border_color="#2563eb",
        info_rows_html=info_rows,
        body_box_title="Tóm tắt nội dung",
        body_box_html="<br>".join(snip_parts),
        footer_note="Vui lòng đăng nhập vào hệ thống ĐATN → mục <strong>Duyệt Báo cáo</strong> để xem chi tiết và phê duyệt.",
    )
    return send_mail(lecturer_email, subject, html_content)


def send_weekly_report_evaluated_email(
    student_name,
    student_email,
    lecturer_name,
    week,
    eval_status="passed",
    eval_feedback="",
    project_code="",
    project_name="",
):
    """Send email notification to student when GVHD/Admin evaluates their weekly report."""
    now_str = datetime.datetime.now().strftime("%d/%m/%Y %H:%M")
    st_map = {
        "passed": ("Đạt yêu cầu", "linear-gradient(135deg,#10b981 0%,#059669 100%)", "#10b981"),
        "excellent": ("Xuất sắc", "linear-gradient(135deg,#059669 0%,#047857 100%)", "#059669"),
        "needs_work": ("Cần bổ sung / Sửa lại", "linear-gradient(135deg,#f59e0b 0%,#d97706 100%)", "#f59e0b"),
    }
    st_lbl, bg, border = st_map.get(str(eval_status).lower(), ("Đã nhận xét", "linear-gradient(135deg,#2563eb 0%,#1d4ed8 100%)", "#2563eb"))
    safe_lec = html.escape(str(lecturer_name or "GVHD"))
    safe_proj = html.escape(f"{project_code + ' — ' if project_code else ''}{project_name or 'Đồ án Tốt nghiệp'}")
    subject = f"[ĐATN] Kết quả Báo cáo Tuần {week}: {st_lbl}" + (f" ({project_code})" if project_code else "")

    info_rows = (
        f'<div style="margin-bottom:6px;"><strong>Đề tài:</strong> {safe_proj}</div>'
        f'<div style="margin-bottom:6px;"><strong>Tuần báo cáo:</strong> Tuần {int(week)}</div>'
        f'<div style="margin-bottom:6px;"><strong>Người đánh giá:</strong> {safe_lec} • {now_str}</div>'
        f'<div><strong>Kết quả:</strong> <strong style="color:{border};">{html.escape(st_lbl)}</strong></div>'
    )
    fb_html = html.escape(str(eval_feedback or "").strip()).replace("\n", "<br>")
    footer_note = (
        "Vui lòng vào mục <strong>Viết Báo cáo 12 Tuần</strong> để chỉnh sửa và nộp lại báo cáo tuần này."
        if str(eval_status).lower() == "needs_work"
        else "Bạn có thể đăng nhập vào hệ thống ĐATN để xem chi tiết nhận xét."
    )
    html_content = _build_datn_card_html(
        header_bg=bg,
        subtitle=f"Kết quả đánh giá Tuần {int(week)}: {st_lbl}",
        greeting_name=student_name or "Sinh viên",
        lead_html=f"<strong>{safe_lec}</strong> vừa đánh giá báo cáo Tuần {int(week)} của bạn:",
        info_border_color=border,
        info_rows_html=info_rows,
        body_box_title="Nhận xét của giảng viên" if fb_html else "",
        body_box_html=fb_html,
        footer_note=footer_note,
    )
    return send_mail(student_email, subject, html_content)


def send_meeting_scheduled_email(
    recipient_name,
    recipient_email,
    creator_name,
    title,
    dates_list,
    start_time,
    end_time,
    repeat_every_weeks=0,
    location="",
    notes="",
    project_code="",
):
    """Send email notification to students when a meeting (or recurring series) is scheduled."""
    safe_title = html.escape(str(title or "Họp tiến độ đồ án"))
    safe_creator = html.escape(str(creator_name or "GVHD"))
    formatted_dates = []
    for d in (dates_list or []):
        parts = str(d).split("-")
        formatted_dates.append(f"{parts[2]}/{parts[1]}/{parts[0]}" if len(parts) == 3 else str(d))
    cnt = len(formatted_dates)
    repeat_txt = (
        f"Lặp cách {int(repeat_every_weeks)} tuần/lần ({cnt} buổi): " + ", ".join(formatted_dates[:6]) + ("..." if cnt > 6 else "")
        if int(repeat_every_weeks or 0) > 0 and cnt > 1
        else (formatted_dates[0] if formatted_dates else "")
    )
    subject = f"[ĐATN] Lịch họp mới: {title}" + (f" ({project_code})" if project_code else "")

    info_rows = (
        f'<div style="margin-bottom:6px;"><strong>Buổi họp:</strong> {safe_title}</div>'
        f'<div style="margin-bottom:6px;"><strong>Người tạo:</strong> {safe_creator}</div>'
        f'<div style="margin-bottom:6px;"><strong>Ngày họp:</strong> {html.escape(repeat_txt)}</div>'
        f'<div style="margin-bottom:6px;"><strong>Khung giờ:</strong> {html.escape(str(start_time))} – {html.escape(str(end_time))}</div>'
    )
    if location:
        info_rows += f'<div><strong>Địa điểm / Link:</strong> {html.escape(str(location))}</div>'
    notes_html = html.escape(str(notes or "").strip()).replace("\n", "<br>")
    html_content = _build_datn_card_html(
        header_bg="linear-gradient(135deg,#7c3aed 0%,#6d28d9 100%)",
        subtitle="Thông báo lịch họp tiến độ ĐATN",
        greeting_name=recipient_name or "Sinh viên",
        lead_html=f"<strong>{safe_creator}</strong> vừa đặt lịch họp tiến độ mới trên hệ thống ĐATN:",
        info_border_color="#7c3aed",
        info_rows_html=info_rows,
        body_box_title="Nội dung chuẩn bị / Ghi chú" if notes_html else "",
        body_box_html=notes_html,
        footer_note="Vui lòng đăng nhập vào hệ thống ĐATN → mục <strong>Lịch họp & Hạn nộp</strong> để xác nhận tham gia (hoặc báo bận kèm lý do).",
    )
    return send_mail(recipient_email, subject, html_content)


def send_ticket_reply_email(
    recipient_name,
    recipient_email,
    replier_name,
    ticket_code,
    ticket_title,
    reply_content,
):
    """Send email notification when a support ticket receives a reply."""
    now_str = datetime.datetime.now().strftime("%d/%m/%Y %H:%M")
    safe_replier = html.escape(str(replier_name or "Quản trị viên / GVHD"))
    safe_code = html.escape(str(ticket_code or ""))
    safe_title = html.escape(str(ticket_title or "Phiếu thắc mắc"))
    subject = f"[ĐATN] Phản hồi phiếu {ticket_code}: {ticket_title}"

    info_rows = (
        f'<div style="margin-bottom:6px;"><strong>Mã phiếu:</strong> <code>{safe_code}</code></div>'
        f'<div style="margin-bottom:6px;"><strong>Tiêu đề:</strong> {safe_title}</div>'
        f'<div><strong>Người phản hồi:</strong> {safe_replier} • {now_str}</div>'
    )
    reply_html = html.escape(str(reply_content or "").strip()).replace("\n", "<br>")
    html_content = _build_datn_card_html(
        header_bg="linear-gradient(135deg,#0284c7 0%,#0369a1 100%)",
        subtitle="Phản hồi mới trên Phiếu thắc mắc",
        greeting_name=recipient_name or "Bạn",
        lead_html=f"<strong>{safe_replier}</strong> vừa trả lời phiếu thắc mắc của bạn:",
        info_border_color="#0284c7",
        info_rows_html=info_rows,
        body_box_title="Nội dung phản hồi",
        body_box_html=reply_html,
        footer_note="Vui lòng đăng nhập vào hệ thống ĐATN → mục <strong>Phiếu thắc mắc</strong> để theo dõi thêm.",
    )
    return send_mail(recipient_email, subject, html_content)


def send_defense_submitted_email(
    lecturer_name,
    lecturer_email,
    student_name,
    project_code="",
    project_name="",
    has_report=False,
    has_slide=False,
    source_url="",
    demo_url="",
):
    """Notify GVHD when student submits final thesis & defense dossier."""
    now_str = datetime.datetime.now().strftime("%d/%m/%Y %H:%M")
    safe_stu = html.escape(str(student_name or "Sinh viên"))
    safe_code = html.escape(str(project_code or ""))
    safe_proj = html.escape(str(project_name or ""))
    parts = []
    if has_report:
        parts.append("Khóa luận")
    if has_slide:
        parts.append("Slide bảo vệ")
    if source_url:
        parts.append("Source GitHub")
    if demo_url:
        parts.append("Link Demo")
    items_txt = ", ".join(parts) if parts else "Hồ sơ cuối kỳ"
    subject = f"[ĐATN] Sinh viên nộp hồ sơ bảo vệ cuối kỳ" + (f" ({project_code})" if project_code else "")

    info_rows = (
        f'<div style="margin-bottom:6px;"><strong>Sinh viên:</strong> {safe_stu}</div>'
        f'<div style="margin-bottom:6px;"><strong>Đề tài:</strong> {(safe_code + " - ") if safe_code else ""}{safe_proj}</div>'
        f'<div style="margin-bottom:6px;"><strong>Tài liệu đính kèm:</strong> {html.escape(items_txt)}</div>'
        f'<div><strong>Thời gian nộp:</strong> {now_str}</div>'
    )
    html_content = _build_datn_card_html(
        header_bg="linear-gradient(135deg,#0f766e 0%,#0d9488 100%)",
        subtitle="Hồ sơ bảo vệ cuối kỳ chờ xét điều kiện",
        greeting_name=lecturer_name or "Giảng viên",
        lead_html=f"Sinh viên <strong>{safe_stu}</strong> vừa nộp bản chốt hồ sơ bảo vệ cuối kỳ:",
        info_border_color="#0f766e",
        info_rows_html=info_rows,
        footer_note="Vui lòng đăng nhập vào hệ thống ĐATN → mục <strong>Hồ sơ Bảo vệ</strong> để tải khóa luận và xét điều kiện bảo vệ.",
    )
    return send_mail(lecturer_email, subject, html_content)


def send_defense_eligibility_email(
    student_name,
    student_email,
    reviewer_name,
    project_code="",
    project_name="",
    eligibility="eligible",
    note="",
):
    """Notify student about defense eligibility decision by GVHD/Admin."""
    status_meta = {
        "eligible": ("Đủ điều kiện bảo vệ", "linear-gradient(135deg,#16a34a 0%,#15803d 100%)", "#16a34a"),
        "needs_revision": ("Cần bổ sung hồ sơ bảo vệ", "linear-gradient(135deg,#f59e0b 0%,#d97706 100%)", "#f59e0b"),
        "not_eligible": ("Chưa đủ điều kiện bảo vệ", "linear-gradient(135deg,#dc2626 0%,#b91c1c 100%)", "#dc2626"),
    }
    lbl, hdr_bg, border_c = status_meta.get(eligibility, ("Đã cập nhật trạng thái hồ sơ", "linear-gradient(135deg,#2563eb 0%,#1d4ed8 100%)", "#2563eb"))
    safe_rev = html.escape(str(reviewer_name or "GVHD"))
    safe_code = html.escape(str(project_code or ""))
    safe_proj = html.escape(str(project_name or ""))
    subject = f"[ĐATN] Kết quả xét điều kiện bảo vệ: {lbl}" + (f" ({project_code})" if project_code else "")

    info_rows = (
        f'<div style="margin-bottom:6px;"><strong>Đề tài:</strong> {(safe_code + " - ") if safe_code else ""}{safe_proj}</div>'
        f'<div style="margin-bottom:6px;"><strong>Người xét duyệt:</strong> {safe_rev}</div>'
        f'<div><strong>Kết quả:</strong> <strong style="color:{border_c};">{html.escape(lbl)}</strong></div>'
    )
    note_html = html.escape(str(note or "").strip()).replace("\n", "<br>")
    footer_note = (
        "Vui lòng đăng nhập mục <strong>Nộp Hồ sơ Cuối kỳ</strong> để xem chi tiết và cập nhật lại tài liệu nếu được yêu cầu."
        if eligibility != "eligible"
        else "Chúc mừng bạn! Hãy theo dõi <strong>Lịch biểu tháng</strong> để cập nhật lịch phản biện và hội đồng bảo vệ."
    )
    html_content = _build_datn_card_html(
        header_bg=hdr_bg,
        subtitle="Kết quả xét điều kiện bảo vệ ĐATN",
        greeting_name=student_name or "Sinh viên",
        lead_html=f"<strong>{safe_rev}</strong> đã cập nhật kết quả xét điều kiện bảo vệ cuối kỳ của bạn:",
        info_border_color=border_c,
        info_rows_html=info_rows,
        body_box_title="Nhận xét / Hướng dẫn" if note_html else "",
        body_box_html=note_html,
        footer_note=footer_note,
    )
    return send_mail(student_email, subject, html_content)



