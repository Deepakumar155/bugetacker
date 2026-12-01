import smtplib
from email.message import EmailMessage
import logging
from typing import List, Optional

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


def send_sla_breach_email(
    recipient_email: str,
    recipient_name: str,
    issue_key: str,
    issue_title: str,
    priority_name: str,
    target_hours: float,
    overdue_hours: float,
    escalated_to_label: str,
) -> bool:
    try:
        message = EmailMessage()
        message["Subject"] = f"[SLA Breached] {issue_key}: {issue_title} ({priority_name})"
        message["From"] = settings.MAIL_FROM
        message["To"] = recipient_email

        message.set_content(
            f"""Hello {recipient_name},

A bug has breached its allocated Priority SLA and has been reported to {escalated_to_label}.

Bug Key: {issue_key}
Title: {issue_title}
Priority: {priority_name}
SLA Target: {target_hours:g} hours
Overdue By: {overdue_hours:.1f} hours

Open Bug Tracker: {settings.FRONTEND_URL}/login

Regards,
Bug Tracker SLA Monitor
"""
        )

        with smtplib.SMTP_SSL(settings.MAIL_SERVER, settings.MAIL_PORT) as server:
            server.login(settings.MAIL_USERNAME, settings.MAIL_PASSWORD)
            server.send_message(message)

        return True
    except Exception:
        logger.exception(
            "Failed to send SLA breach email for %s to %s",
            issue_key,
            recipient_email,
        )
        return False


def send_report_email(
    recipient_email: str,
    recipient_name: str,
    report_name: str,
    generated_at_str: str,
    summary_lines: List[str],
    pdf_bytes: Optional[bytes] = None,
    pdf_filename: Optional[str] = None,
) -> bool:
    try:
        message = EmailMessage()
        message["Subject"] = f"[Bug Tracker Report] {report_name} ({generated_at_str})"
        message["From"] = settings.MAIL_FROM
        message["To"] = recipient_email

        bullets = "\n".join(f"- {line}" for line in summary_lines) if summary_lines else "- Report generated."
        message.set_content(
            f"""Hello {recipient_name},

Your scheduled/generated report "{report_name}" is ready ({generated_at_str}).

Highlights:
{bullets}

Open Bug Tracker: {settings.FRONTEND_URL}/login

Regards,
Bug Tracker Reporting
"""
        )

        if pdf_bytes:
            message.add_attachment(
                pdf_bytes,
                maintype="application",
                subtype="pdf",
                filename=pdf_filename or "report.pdf",
            )

        with smtplib.SMTP_SSL(settings.MAIL_SERVER, settings.MAIL_PORT) as server:
            server.login(settings.MAIL_USERNAME, settings.MAIL_PASSWORD)
            server.send_message(message)

        return True
    except Exception:
        logger.exception(
            "Failed to send report email '%s' to %s",
            report_name,
            recipient_email,
        )
        return False
