import asyncio
import logging
import os
import smtplib
from email.mime.text import MIMEText
from email.utils import formataddr

import httpx
from fastapi import HTTPException

from email_guard import _assert_safe_email

logger = logging.getLogger(__name__)
# `or`, not a default= argument: the platform sets this to "" when it has no value.
EMAIL_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
EMAIL_FROM_NAME = "Mini ERP THI"
EMAIL_REPLY_TO = None
BILLING_CODES = ("insufficient_credits", "integration_disabled", "daily_limit_reached")


def _send_smtp(user: str, password: str, to: list[str], subject: str, html: str) -> str:
    msg = MIMEText(html, "html", "utf-8")
    msg["Subject"], msg["From"], msg["To"] = subject, formataddr((EMAIL_FROM_NAME, user)), ", ".join(to)
    try:
        with smtplib.SMTP(os.environ.get("SMTP_HOST") or "smtp.gmail.com", int(os.environ.get("SMTP_PORT") or 587), timeout=30) as s:
            s.starttls()
            s.login(user, password)
            s.sendmail(user, to, msg.as_string())
    except smtplib.SMTPAuthenticationError:
        logger.error("SMTP login failed for configured Gmail account")
        raise HTTPException(502, "Login SMTP Google gagal — periksa App Password")
    except Exception as exc:
        logger.error("SMTP send failed: %s", str(exc)[:200])
        raise HTTPException(502, "Gagal mengirim email via SMTP")
    return "smtp"


async def send_email(*, to: list[str], subject: str, html: str, idempotency_key: str | None = None) -> str:
    """Send one email; `html` comes from a server-side template (G4). Returns the provider id."""
    _assert_safe_email(subject, html)
    smtp_user, smtp_pass = os.environ.get("SMTP_USER"), os.environ.get("SMTP_APP_PASSWORD")
    if smtp_user and smtp_pass:  # Google SMTP (user's own Gmail / Workspace, app password)
        return await asyncio.to_thread(_send_smtp, smtp_user, smtp_pass, to, subject, html)
    key = os.environ.get("EMERGENT_EMAIL_KEY")
    if not key:
        raise HTTPException(503, "Email belum dikonfigurasi")
    payload = {"to": to, "subject": subject, "html": html, "from_name": EMAIL_FROM_NAME}
    if EMAIL_REPLY_TO:
        payload["contact_email"] = EMAIL_REPLY_TO
    if idempotency_key:
        payload["idempotency_key"] = idempotency_key
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(f"{EMAIL_BASE.rstrip('/')}/api/v1/email/send",
                                 headers={"X-Email-Key": key}, json=payload)
    if resp.status_code == 202:
        return resp.json().get("id", "")
    try:
        err = resp.json()
    except ValueError:
        err = {}
    if err.get("code") in BILLING_CODES:
        logger.warning("Email paused: %s: %s", err.get("code"), err.get("message", ""))
        raise HTTPException(503, "Email sementara tidak tersedia")
    if resp.status_code == 422:
        logger.warning("Email rejected: %s", err.get("error") or resp.text[:200])
        raise HTTPException(422, "Email tidak dapat dikirim ke alamat ini")
    if resp.status_code == 429:
        raise HTTPException(429, "Terlalu banyak email, coba beberapa menit lagi")
    logger.error("Email send failed: %s %s", resp.status_code, resp.text[:200])
    raise HTTPException(502, "Gagal mengirim email")
