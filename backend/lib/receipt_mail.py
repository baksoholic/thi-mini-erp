"""Struk belanja THI Mart untuk member pegawai — dikirim ke email pegawai dari data HRMS (bukan dicetak)."""
import logging
from html import escape

from emailer import EMAIL_FROM_NAME, send_email
from lib.common import now, now_iso
from lib.db import db
from lib.export import rp

log = logging.getLogger(__name__)
METODE = {"TUNAI": "Tunai", "QRIS": "QRIS/Transfer", "POTONG_GAJI": "Potong Gaji (HRMS)"}


async def member_email(nip: str | None) -> str:
    """Email pegawai sesuai hasil sinkronisasi HRMS (koleksi employees)."""
    if not nip:
        return ""
    emp = await db.employees.find_one({"nip": nip}, {"_id": 0, "email": 1})
    return ((emp or {}).get("email") or "").strip().lower()


def _td(v: str, right: bool = False, bold: bool = False) -> str:
    return (f'<td style="padding:6px 8px;border-bottom:1px solid #E2E8F0;{"text-align:right;" if right else ""}'
            f'{"font-weight:bold;" if bold else ""}">{v}</td>')


def render_receipt(s: dict) -> tuple[str, str]:
    rows = ""
    for i in s["items"]:
        label = f'{escape(i["nama"])}<br><span style="color:#64748B;font-size:12px">{i["qty"]} x {rp(i["harga"])}</span>'
        rows += f"<tr>{_td(label)}{_td(rp(i['subtotal']), True)}</tr>"
    extra = ""
    if s.get("diskon_member"):
        extra += f"<tr>{_td('Diskon member')}{_td('-' + rp(s['diskon_member']), True)}</tr>"
    if s.get("diskon_poin"):
        extra += f"<tr>{_td('Tukar ' + str(s.get('poin_dipakai', 0)) + ' poin')}{_td('-' + rp(s['diskon_poin']), True)}</tr>"
    pay = f"<tr>{_td(escape(METODE.get(s['metode'], s['metode'])))}{_td(rp(s['bayar']), True)}</tr>"
    if s["metode"] == "TUNAI" and s.get("kembalian"):
        pay += f"<tr>{_td('Kembalian')}{_td(rp(s['kembalian']), True)}</tr>"
    poin = f'<p style="font-size:13px;color:#005929">Poin didapat: <b>+{s["poin_didapat"]}</b></p>' if s.get("poin_didapat") else ""
    subject = f"Struk Belanja THI Mart {s['no_invoice']} — {rp(s['total'])}"
    html = f"""<table role="presentation" width="100%" style="background:#F4F7F5;padding:20px 0"><tr><td align="center">
<table role="presentation" width="520" style="background:#ffffff;border-radius:12px;font-family:Arial,sans-serif;color:#0F172A">
<tr><td style="background:#005929;color:#ffffff;padding:18px 24px;border-radius:12px 12px 0 0"><div style="font-size:11px;color:#F7D78A;letter-spacing:2px">STRUK BELANJA · THI MART</div>
<div style="font-size:18px;font-weight:bold">{escape(s['no_invoice'])}</div>
<div style="font-size:12px">{escape(s['tanggal'])} {escape(s['waktu'])} · Kasir {escape(s['kasir'])} · Member {escape(s.get('nama_member') or '-')}</div></td></tr>
<tr><td style="padding:20px 24px"><table style="width:100%;border-collapse:collapse;font-size:14px">{rows}
<tr>{_td('Subtotal')}{_td(rp(s['subtotal']), True)}</tr>{extra}
<tr><td style="padding:10px 8px;font-weight:bold">TOTAL</td><td style="padding:10px 8px;text-align:right;font-weight:bold;color:#005929">{rp(s['total'])}</td></tr>{pay}</table>
{poin}<p style="font-size:12px;color:#64748B">Riwayat belanja lengkap tersedia di Portal Pegawai → Riwayat Belanja. Jazakumullah khairan.</p></td></tr>
<tr><td style="padding:12px 24px;font-size:11px;color:#94A3B8;border-top:1px solid #E2E8F0">Dikirim oleh {escape(EMAIL_FROM_NAME)} · Business Division YPI THI. Kami tidak pernah meminta kata sandi melalui email.</td></tr>
</table></td></tr></table>"""
    return subject, html


async def send_receipt(sale_id: str, key_suffix: str = "") -> None:
    """Background job: kirim struk lalu catat status di dokumen penjualan."""
    s = await db.sales.find_one({"id": sale_id}, {"_id": 0})
    if not s or not s.get("nip"):
        return
    to = await member_email(s["nip"])
    upd = {"email_to": to or None, "email_at": now_iso()}
    if not to:
        upd["email_status"] = "TANPA_EMAIL"
    else:
        subject, html = render_receipt(s)
        try:
            await send_email(to=[to], subject=subject, html=html, idempotency_key=f"struk-{sale_id}{key_suffix}")
            upd["email_status"] = "TERKIRIM"
        except Exception:
            log.exception("Receipt email failed %s", s["no_invoice"])
            upd["email_status"] = "GAGAL"
    await db.sales.update_one({"id": sale_id}, {"$set": upd})


async def queue_receipt(sale: dict) -> dict:
    """Tandai penjualan member sebagai MENGIRIM (atau TANPA_EMAIL) sebelum job dijalankan."""
    to = await member_email(sale.get("nip"))
    upd = {"email_to": to or None, "email_status": "MENGIRIM" if to else "TANPA_EMAIL"}
    await db.sales.update_one({"id": sale["id"]}, {"$set": upd})
    return {**sale, **upd}


def resend_suffix() -> str:
    """Satu kirim ulang per menit (klik ganda tidak menggandakan email)."""
    return "-" + now().strftime("%Y%m%d%H%M")
