"""Rekap Belanja Bulanan member pegawai THI Mart — preview, kirim manual, dan cron akhir bulan (17.00 WIB)."""
import logging
from datetime import timedelta
from html import escape

from fastapi import APIRouter, BackgroundTasks, Depends, Request

from emailer import EMAIL_FROM_NAME, send_email
from lib.auth import Principal, require_any
from lib.common import now, periode_now
from lib.db import db
from lib.export import rp
from models.schemas import M
from routers.division import GenIn, OkOut, _cron_guard

router = APIRouter()
log = logging.getLogger(__name__)
BULAN = ["", "Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]


# ---------- models (mirrored in frontend/src/lib/types.ts) ----------
class TopItem(M):
    nama: str
    qty: float
    total: float


class MemberRecap(M):
    nip: str
    nama: str
    email: str
    periode: str
    transaksi: int
    total_belanja: float
    hemat: float
    poin_didapat: int
    poin_dipakai: int
    saldo_poin: int
    top_items: list[TopItem]


def bulan_label(periode: str) -> str:
    y, m = periode.split("-")
    return f"{BULAN[int(m)]} {y}"


async def build_recaps(periode: str) -> list[dict]:
    emps = {e["nip"]: e async for e in db.employees.find({"status_aktif": True}, {"_id": 0})}
    agg: dict[str, dict] = {}
    async for s in db.sales.find({"nip": {"$in": list(emps)}, "tanggal": {"$regex": f"^{periode}"}}, {"_id": 0}):
        r = agg.setdefault(s["nip"], {"transaksi": 0, "total_belanja": 0.0, "hemat": 0.0, "poin_didapat": 0, "poin_dipakai": 0, "items": {}})
        r["transaksi"] += 1
        r["total_belanja"] += s["total"]
        r["hemat"] += s.get("diskon_member", 0) + s.get("diskon_poin", 0)
        r["poin_didapat"] += s.get("poin_didapat", 0)
        r["poin_dipakai"] += s.get("poin_dipakai", 0)
        for i in s["items"]:
            it = r["items"].setdefault(i["nama"], {"nama": i["nama"], "qty": 0, "total": 0.0})
            it["qty"] += i["qty"]
            it["total"] += i["subtotal"]
    out = []
    for nip, r in agg.items():
        e = emps[nip]
        top = sorted(r.pop("items").values(), key=lambda x: -x["total"])[:5]
        out.append({"nip": nip, "nama": e["nama"], "email": e.get("email") or "", "periode": periode, **r,
                    "total_belanja": round(r["total_belanja"], 2), "hemat": round(r["hemat"], 2),
                    "saldo_poin": e.get("poin", 0), "top_items": top})
    return sorted(out, key=lambda x: -x["total_belanja"])


def render_recap(r: dict) -> tuple[str, str]:
    label = bulan_label(r["periode"])
    rows = "".join(f'<tr><td style="padding:6px 8px;border-bottom:1px solid #E2E8F0">{escape(i["nama"])} <span style="color:#64748B">× {i["qty"]:g}</span></td>'
                   f'<td style="padding:6px 8px;border-bottom:1px solid #E2E8F0;text-align:right">{rp(i["total"])}</td></tr>' for i in r["top_items"])
    stat = lambda k, v: (f'<td style="padding:10px;background:#EDF7F1;border-radius:8px;width:25%"><div style="font-size:11px;color:#64748B">{k}</div>'
                         f'<div style="font-size:15px;font-weight:bold;color:#005929">{v}</div></td>')
    subject = f"Rekap Belanja THI Mart {label} — {r['nama']}"
    html = f"""<table role="presentation" width="100%" style="background:#F4F7F5;padding:20px 0"><tr><td align="center">
<table role="presentation" width="560" style="background:#ffffff;border-radius:12px;font-family:Arial,sans-serif;color:#0F172A">
<tr><td style="background:#005929;color:#ffffff;padding:18px 24px;border-radius:12px 12px 0 0"><div style="font-size:11px;color:#F7D78A;letter-spacing:2px">REKAP BELANJA BULANAN · THI MART</div>
<div style="font-size:18px;font-weight:bold">{escape(r['nama'])} · {escape(label)}</div><div style="font-size:12px">NIP {escape(r['nip'])}</div></td></tr>
<tr><td style="padding:20px 24px"><table role="presentation" width="100%" style="border-collapse:separate;border-spacing:6px"><tr>
{stat('Transaksi', r['transaksi'])}{stat('Total belanja', rp(r['total_belanja']))}{stat('Hemat', rp(r['hemat']))}{stat('Poin didapat', '+' + str(r['poin_didapat']))}</tr></table>
<p style="font-size:14px;margin:16px 0 6px"><b>Saldo poin Anda: {r['saldo_poin']}</b>{f" (dipakai bulan ini: {r['poin_dipakai']})" if r['poin_dipakai'] else ""}</p>
<div style="font-size:13px;font-weight:bold;margin:14px 0 4px">Barang paling sering dibeli</div>
<table style="width:100%;border-collapse:collapse;font-size:14px">{rows}</table>
<p style="font-size:12px;color:#64748B">Rincian setiap struk tersedia di Portal Pegawai → Riwayat Belanja. Jazakumullah khairan.</p></td></tr>
<tr><td style="padding:12px 24px;font-size:11px;color:#94A3B8;border-top:1px solid #E2E8F0">Dikirim oleh {escape(EMAIL_FROM_NAME)} · Business Division YPI THI. Kami tidak pernah meminta kata sandi melalui email.</td></tr>
</table></td></tr></table>"""
    return subject, html


async def send_recaps(periode: str) -> int:
    n = 0
    for r in await build_recaps(periode):
        if not r["email"]:
            continue
        subject, html = render_recap(r)
        try:
            await send_email(to=[r["email"]], subject=subject, html=html, idempotency_key=f"recap-{r['nip']}-{periode}")
            n += 1
        except Exception:
            log.exception("Recap email failed %s", r["nip"])
    await db.settings.update_one({"_id": "app"}, {"$set": {f"member_recap_sent.{periode}": now().isoformat(timespec="seconds")}})
    return n


@router.get("/members/recap", response_model=list[MemberRecap])
async def preview(periode: str | None = None, p: Principal = Depends(require_any("payroll.push", "settings.manage"))):
    return await build_recaps(periode or periode_now())


@router.post("/members/recap/send", response_model=OkOut)
async def send_now(body: GenIn, bg: BackgroundTasks, p: Principal = Depends(require_any("payroll.push", "settings.manage"))):
    bg.add_task(send_recaps, body.periode)
    return {"ok": True, "message": f"Rekap belanja {bulan_label(body.periode)} sedang dikirim ke email member"}


async def _recap_job():
    t = now()
    if (t + timedelta(days=1)).month != t.month:  # cron berjalan tgl 28–31; kirim hanya di hari terakhir bulan
        await send_recaps(t.strftime("%Y-%m"))


@router.post("/cron/member-recap")
async def cron_recap(request: Request, bg: BackgroundTasks):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    if await _cron_guard(request):
        bg.add_task(_recap_job)
    return {"accepted": True}
