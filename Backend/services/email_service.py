import smtplib
from email.message import EmailMessage
import logging

from core.config import settings

logger = logging.getLogger(__name__)


def send_tenant_credentials(
    recipient_email: str,
    recipient_name: str,
    temporary_password: str
) -> bool:

    try:
        message = EmailMessage()

        message["Subject"] = "Your Bug Tracker Account"
        message["From"] = settings.MAIL_FROM
        message["To"] = recipient_email

        message.set_content(f"""
Hello {recipient_name},

Your Bug Tracker tenant account has been created.

Login Details:

Email: {recipient_email}
Temporary Password: {temporary_password}

Login URL: {settings.FRONTEND_URL}/login

Please change your password after your first login.

Regards,
Bug Tracker Team
""")

        with smtplib.SMTP_SSL(
            settings.MAIL_SERVER,
            settings.MAIL_PORT
        ) as server:

            server.login(
                settings.MAIL_USERNAME,
                settings.MAIL_PASSWORD
            )

            server.send_message(message)

        return True

    except Exception:
        logger.exception(
            "Failed to send tenant credentials email to %s",
            recipient_email
        )
        return False
