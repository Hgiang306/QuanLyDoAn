import smtplib
from email import utils
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr

import calendar
import datetime
import os
from datetime import timedelta, timezone

# class Zone(datetime.tzinfo):
#     print("datetime.tzinfo=======================================================",datetime.tzinfo)
#     def __init__(self, offset, isdst, name):
#         self.offset = offset
#         self.isdst = isdst
#         self.name = name

#     def utcoffset(self, dt):
#         return datetime.timedelta(hours=self.offset) + self.dst(dt)

#     def dst(self, dt):
#         return datetime.timedelta(hours=1) if self.isdst else datetime.timedelta(0)

#     def tzname(self, dt):
#         return self.name


# UTC_ZONE = Zone(0, False, 'UTC')
# GMT_7 = Zone(7, False, 'GMT+7')

if __name__ == '__main__':
    print("Start Send Email!")
    # print("GMT_7=============================",GMT_7)
    domain = "upgo.vn"
    message_id = utils.make_msgid(idstring="mail", domain=domain)

    sender_name = "Gonstack"
    sender_id = f"services@{domain}"
    emails_to_send = ["nva.clsp@gmail.com"]
    subject = "Chúc mừng bạn đã đăng ký thành công tài khoản"
    content = "<b>Thông báo đăng ký thành công tài khoản</b>. <p>Chúc mừng bạn Nguyễn Văn A đã đăng ký tài khoản thành công</p>"

    msg = MIMEMultipart('alternative')
    msg['Subject'] = subject
    msg['From'] = formataddr((sender_name, sender_id))
    msg['To'] = ", ".join(emails_to_send)
    msg.add_header("Message-ID", message_id)

    body_html = MIMEText(content, 'html')
    msg.attach(body_html)

    print("msg: ", msg)
    postfix_host = "email-smtp.ap-southeast-1.amazonaws.com"
    postfix_port = 25
    server = smtplib.SMTP(postfix_host, postfix_port, timeout=15)
    server.ehlo()
    server.starttls()
    server.login("AKIAQFC27HLYI5XRRBWQ", "BD3zs+sEdZvVFZSukZW6JI/HA1rt0vuEc+zSp5X0E7MO")
    server.sendmail(formataddr((sender_name, sender_id)), emails_to_send, msg.as_string())
    print("Send Send Success!")


# DELETE FROM notify_user WHERE ctid IN (SELECT ctid FROM notify_user ORDER BY updated_at LIMIT 10) ;