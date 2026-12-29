"""Legacy worker entry points using the application's configured SMTP transport."""

import re

from application.controllers.mail_helper import send_mail as send_configured_mail


def send_mail(data):
    ok, _ = send_configured_mail(
        data.get('receiver'), data.get('subject'), data.get('content'),
    )
    if not ok:
        raise RuntimeError('Không gửi được email qua SMTP đã cấu hình.')


def send_mail_aws(email_data):
    # Keep the legacy worker import while sharing EMAIL_* configuration.
    return send_mail(email_data)


def is_valid_email(email):
    """Check if the email is a valid format."""
    # Regular expression for validating an Email
    regex = r'^[a-z0-9]+[\._]?[a-z0-9]+[@]\w+[.]\w+$'
    # If the string matches the regex, it is a valid email
    if re.match(regex, email):
        return True
    else:
        return False

# Test the function
# emails = ["test@example.com", "invalid-email.com", "another.test@example.co.uk"]
# for email in emails:
#     if is_valid_email(email):
#         print(f"'{email}' is a valid email address.")
#     else:
#         print(f"'{email}' is an invalid email address.")
