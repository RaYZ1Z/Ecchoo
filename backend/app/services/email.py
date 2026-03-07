from __future__ import annotations

import logging
import smtplib
import ssl
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from app.core.config import settings

logger = logging.getLogger(__name__)


def send_email_confirmation_code(to_email: str, code: str) -> None:
    """
    Send a simple confirmation code email using SMTP (e.g. Gmail app password).
    """
    if not settings.smtp_user or not settings.smtp_password:
        logger.warning(
            "SMTP not configured (SMTP_USER/SMTP_PASSWORD). "
            "Set them in backend/.env to send confirmation emails."
        )
        return

    from_email = settings.smtp_from or settings.smtp_user

    message = MIMEMultipart("alternative")
    message["Subject"] = "Echoo — подтверждение регистрации"
    message["From"] = from_email
    message["To"] = to_email

    body = f"Ваш код подтверждения Echoo: {code}"
    message.attach(MIMEText(body, "plain"))

    smtp_server = settings.smtp_host
    smtp_port = settings.smtp_port

    context = ssl.create_default_context()
    try:
        with smtplib.SMTP(smtp_server, smtp_port, timeout=30) as server:
            if settings.smtp_use_tls:
                server.starttls(context=context)
            server.login(settings.smtp_user, settings.smtp_password)
            # Envelope sender должен быть тот же, что и логин (Gmail требует)
            server.sendmail(settings.smtp_user, to_email, message.as_string())
        logger.info("Confirmation email sent to %s", to_email)
    except Exception as e:
        logger.warning("Failed to send confirmation email to %s: %s", to_email, e)

