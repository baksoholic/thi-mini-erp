import asyncio
import logging
import os
import smtplib
from email.mime.text import MIMEText
from email.utils import formataddr

from fastapi import HTTPException

from email_guard import _assert_safe_email

logger = logging.getLogger(__name__)
EMAIL_FROM_NAME = os.environ.get("EMAIL_FROM_NAME") or "Mini ERP THI"


def _send_smtp(user: str, password: str, to: list[str], subject: str, html: str) -> str:
    msg = MIMEText(html, "html", "utf-8")
    msg["Subject"], msg["From"], msg["To"] = subject, formataddr((EMAIL_FROM_NAME, user)), ", ".join(to)
    host = os.environ.get("SMTP_HOST") or "smtp.gmail.com"
    port = int(os.environ.get("SMTP_PORT") or 587)
    try:
        with smtplib.SMTP(host, port, timeout=30) as s:
            s.starttls()
            s.login(user, password)
            s.sendmail(user, to, msg.as_string())
    except smtplib.SMTPAuthenticationError:
        logger.error("SMTP login failed for configured account")
        raise HTTPException(502, "Login SMTP gagal — periksa SMTP_USER dan SMTP_APP_PASSWORD")
    except Exception as exc:
        logger.error("SMTP send failed: %s", str(exc)[:200])
        raise HTTPException(502, "Gagal mengirim email via SMTP")
    return "smtp"


async def send_email(*, to: list[str], subject: str, html: str, idempotency_key: str | None = None) -> str:
    """Send one email via SMTP; `html` comes from a server-side template (G4). Returns the provider id."""
    _assert_safe_email(subject, html)
    smtp_user, smtp_pass = os.environ.get("SMTP_USER"), os.environ.get("SMTP_APP_PASSWORD")
    if not (smtp_user and smtp_pass):
        raise HTTPException(503, "Email belum dikonfigurasi (atur SMTP_USER dan SMTP_APP_PASSWORD di .env)")
    return await asyncio.to_thread(_send_smtp, smtp_user, smtp_pass, to, subject, html)
