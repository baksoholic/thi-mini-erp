"""Slip Potongan (pay-slip deductions) and the owner's Ringkasan Harian (daily summary email + cron)."""
import hmac
import logging
import os
from html import escape

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request

from emailer import EMAIL_FROM_NAME, send_email
from lib.auth import Principal, require
from lib.common import UNIT_LABEL, now_iso, periode_now, today
from lib.db import db
from lib.export import export, rp
from lib.hrms import get_settings
from lib.ledger import laba_rugi
from models.schemas import DailySummary, PaySlip, SendResult

router = APIRouter()
log = logging.getLogger(__name__)
DEFAULT_SUMMARY_EMAIL = "ypitunasharapanilahi@gmail.com"
SRC = [("THI_MART", "THI Mart"), ("DEPOSIT_MART", "Deposit THI Mart"), ("KATERING", "Katering"), ("FINANCE", "Angsuran Pembiayaan"), ("KLUB", "SPP Bimbel & Klub (anak)")]


# ---------- Slip Potongan ----------
async def payslip(nip: str, periode: str) -> dict:
    emp = await db.employees.find_one({"nip": nip}, {"_id": 0})
    if not emp:
        raise HTTPException(404, "Pegawai tidak ditemukan")
    logs = await db.payroll_sync_logs.find({"nip_pegawai": nip, "periode_gaji": periode}, {"_id": 0}).sort("timestamp", 1).to_list(500)
    groups = []
    for key, label in SRC:
        items = [{"tanggal": l["timestamp"][:10], "referensi": l["referensi_invoice"], "keterangan": l["keterangan"],
                  "nominal": l["nominal"], "status": "LUNAS" if l["lunas"] else l["status"]} for l in logs if l["sumber_transaksi"] == key]
        groups.append({"sumber": key, "label": label, "items": items, "subtotal": round(sum(i["nominal"] for i in items), 2)})
    total = round(sum(g["subtotal"] for g in groups), 2)
    return {"periode": periode, "nip": nip, "nama": emp["nama"], "unit_kerja": emp["unit_kerja"], "jabatan": emp.get("jabatan", ""),
            "limit_potong_gaji": emp.get("limit_potong_gaji", 0), "groups": groups, "total": total,
            "belum_terkirim": round(sum(l["nominal"] for l in logs if l["status"] != "SENT"), 2)}


def _payslip_export(s: dict, fmt: str):
    rows = []
    for g in s["groups"]:
        rows.append([g["label"].upper(), "", "", "", ""])
        rows += [[i["tanggal"], i["referensi"], i["keterangan"], i["status"], i["nominal"]] for i in g["items"]]
        rows.append(["", "", f"Subtotal {g['label']}", "", g["subtotal"]])
    rows.append(["", "", "TOTAL POTONGAN GAJI", "", s["total"]])
    return export(fmt, f"slip-potongan-{s['nip']}-{s['periode']}", "Slip Potongan Gaji — Unit Usaha",
                  f"{s['nama']} · NIP {s['nip']} · {s['unit_kerja']} · Periode gaji {s['periode']}",
                  ["Tanggal", "Referensi", "Keterangan", "Status", "Nominal"], rows, {4})


@router.get("/portal/payslip", response_model=PaySlip)
async def my_payslip(periode: str | None = None, p: Principal = Depends(require("portal.use"))):
    if not p.nip:
        raise HTTPException(400, "Akun Anda belum ditautkan ke data pegawai")
    return await payslip(p.nip, periode or periode_now())


@router.get("/portal/payslip/export")
async def my_payslip_export(periode: str | None = None, format: str = "pdf", p: Principal = Depends(require("portal.use"))):
    if not p.nip:
        raise HTTPException(400, "Akun Anda belum ditautkan ke data pegawai")
    return _payslip_export(await payslip(p.nip, periode or periode_now()), format)


@router.get("/payroll/payslip/{nip}", response_model=PaySlip)
async def staff_payslip(nip: str, periode: str | None = None, p: Principal = Depends(require("payroll.read"))):
    return await payslip(nip, periode or periode_now())


@router.get("/payroll/payslip/{nip}/export")
async def staff_payslip_export(nip: str, periode: str | None = None, format: str = "pdf", p: Principal = Depends(require("payroll.read"))):
    return _payslip_export(await payslip(nip, periode or periode_now()), format)


# ---------- Ringkasan Harian ----------
async def build_summary(tanggal: str) -> dict:
    sales_by = {}
    async for r in db.sales.aggregate([{"$match": {"tanggal": tanggal}},
                                       {"$group": {"_id": "$metode", "n": {"$sum": 1}, "t": {"$sum": "$total"}}}]):
        sales_by[r["_id"]] = {"metode": r["_id"], "transaksi": r["n"], "total": r["t"]}
    lr = await laba_rugi(tanggal, tanggal)
    low = [{"nama": p["nama"], "stok": p["stok"], "stok_min": p["stok_min"], "satuan": p["satuan"]}
           async for p in db.products.find({"$expr": {"$lte": ["$stok", "$stok_min"]}}, {"_id": 0}).sort("stok", 1)]
    failed = [{"nama": l["nama_pegawai"], "sumber": l["sumber_transaksi"], "referensi": l["referensi_invoice"],
               "nominal": l["nominal"], "status": l["status"], "error": l.get("last_error") or ""}
              async for l in db.payroll_sync_logs.find({"status": {"$in": ["FAILED", "PENDING"]}}, {"_id": 0}).sort("timestamp", -1).limit(30)]
    orders = 0
    async for r in db.catering_orders.aggregate([{"$match": {"tanggal": tanggal}}, {"$group": {"_id": None, "p": {"$sum": "$porsi"}}}]):
        orders = r["p"]
    return {"tanggal": tanggal, "penjualan": list(sales_by.values()),
            "total_penjualan": round(sum(v["total"] for v in sales_by.values()), 2),
            "transaksi": sum(v["transaksi"] for v in sales_by.values()), "porsi_katering": orders,
            "per_unit": lr["per_unit"], "total_pendapatan": lr["total_pendapatan"], "laba_bersih": lr["laba_bersih"],
            "stok_menipis": low, "sync_bermasalah": failed}


METODE = {"TUNAI": "Tunai", "QRIS": "QRIS/Transfer", "POTONG_GAJI": "Potong Gaji"}


def _td(v, right=False, bold=False):
    return (f'<td style="padding:6px 8px;border-bottom:1px solid #E2E8F0;{"text-align:right;" if right else ""}'
            f'{"font-weight:bold;" if bold else ""}">{v}</td>')


def render_summary(s: dict) -> tuple[str, str]:
    d = s["tanggal"]
    tbl = 'style="width:100%;border-collapse:collapse;font-size:13px;margin:6px 0 18px"'
    h = lambda t: f'<h3 style="margin:18px 0 4px;font-size:14px;color:#005929">{escape(t)}</h3>'
    sales = "".join(f"<tr>{_td(escape(METODE.get(r['metode'], r['metode'])))}{_td(r['transaksi'], True)}{_td(rp(r['total']), True)}</tr>" for r in s["penjualan"]) \
        or f"<tr>{_td('Belum ada transaksi')}{_td('')}{_td('')}</tr>"
    units = "".join(f"<tr>{_td(escape(UNIT_LABEL[u['unit']]))}{_td(rp(u['pendapatan']), True)}{_td(rp(u['laba_bersih']), True)}</tr>" for u in s["per_unit"])
    low = "".join(f"<tr>{_td(escape(p['nama']))}{_td(str(p['stok']) + ' ' + escape(p['satuan']), True)}{_td(p['stok_min'], True)}</tr>" for p in s["stok_menipis"]) \
        or f"<tr>{_td('Semua stok aman')}{_td('')}{_td('')}</tr>"
    fail = "".join(f"<tr>{_td(escape(f['nama']))}{_td(escape(f['referensi']))}{_td(escape(f['status']))}{_td(rp(f['nominal']), True)}</tr>" for f in s["sync_bermasalah"]) \
        or f"<tr>{_td('Tidak ada pengiriman bermasalah')}{_td('')}{_td('')}{_td('')}</tr>"
    html = f"""<table role="presentation" width="100%" style="background:#F4F7F5;padding:20px 0"><tr><td align="center">
<table role="presentation" width="600" style="background:#ffffff;border-radius:12px;font-family:Arial,sans-serif;color:#0F172A">
<tr><td style="background:#005929;color:#ffffff;padding:20px 24px;border-radius:12px 12px 0 0">
<div style="font-size:11px;letter-spacing:2px;color:#F7D78A">RINGKASAN HARIAN</div>
<div style="font-size:20px;font-weight:bold;margin-top:4px">Unit Usaha YPI THI · {escape(d)}</div></td></tr>
<tr><td style="padding:20px 24px">
<table role="presentation" width="100%"><tr>
<td style="padding:10px;background:#EDF7F1;border-radius:8px"><div style="font-size:11px;color:#005929">PENJUALAN THI MART</div><div style="font-size:18px;font-weight:bold">{rp(s['total_penjualan'])}</div><div style="font-size:11px;color:#64748B">{s['transaksi']} transaksi</div></td>
<td width="10"></td>
<td style="padding:10px;background:#FBF6E9;border-radius:8px"><div style="font-size:11px;color:#78350F">PENDAPATAN 3 UNIT</div><div style="font-size:18px;font-weight:bold">{rp(s['total_pendapatan'])}</div><div style="font-size:11px;color:#64748B">Laba bersih {rp(s['laba_bersih'])}</div></td>
<td width="10"></td>
<td style="padding:10px;background:#F1F5F9;border-radius:8px"><div style="font-size:11px;color:#334155">KATERING</div><div style="font-size:18px;font-weight:bold">{s['porsi_katering']} porsi</div><div style="font-size:11px;color:#64748B">pesanan hari ini</div></td>
</tr></table>
{h('Penjualan THI Mart per metode')}<table {tbl}><tr>{_td('<b>Metode</b>')}{_td('<b>Transaksi</b>', True)}{_td('<b>Total</b>', True)}</tr>{sales}</table>
{h('Kinerja per unit hari ini')}<table {tbl}><tr>{_td('<b>Unit</b>')}{_td('<b>Pendapatan</b>', True)}{_td('<b>Laba</b>', True)}</tr>{units}</table>
{h(f"Stok menipis ({len(s['stok_menipis'])})")}<table {tbl}><tr>{_td('<b>Produk</b>')}{_td('<b>Stok</b>', True)}{_td('<b>Minimum</b>', True)}</tr>{low}</table>
{h(f"Potong gaji HRMS gagal/pending ({len(s['sync_bermasalah'])})")}<table {tbl}><tr>{_td('<b>Pegawai</b>')}{_td('<b>Referensi</b>')}{_td('<b>Status</b>')}{_td('<b>Nominal</b>', True)}</tr>{fail}</table>
<p style="font-size:12px;color:#64748B">Buka menu Integrasi HRMS → Log Sinkronisasi untuk Retry Sync.</p>
</td></tr>
<tr><td style="padding:14px 24px;font-size:11px;color:#94A3B8;border-top:1px solid #E2E8F0">Dikirim otomatis oleh {escape(EMAIL_FROM_NAME)} · YPI Tunas Harapan Ilahi. Kami tidak pernah meminta kata sandi melalui email.</td></tr>
</table></td></tr></table>"""
    return f"Ringkasan Harian Unit Usaha THI — {d}", html


async def send_summary(tanggal: str, key: str) -> dict:
    st = await get_settings()
    to = st.get("summary_email") or DEFAULT_SUMMARY_EMAIL
    subject, html = render_summary(await build_summary(tanggal))
    email_id = await send_email(to=[to], subject=subject, html=html, idempotency_key=key)
    await db.summary_sends.insert_one({"tanggal": tanggal, "to": to, "email_id": email_id, "key": key, "sent_at": now_iso()})
    return {"to": to, "email_id": email_id, "tanggal": tanggal}


@router.get("/summary/daily", response_model=DailySummary)
async def preview_summary(tanggal: str | None = None, p: Principal = Depends(require("settings.manage"))):
    return await build_summary(tanggal or today())


@router.post("/summary/daily/send", response_model=SendResult)
async def send_now(p: Principal = Depends(require("settings.manage"))):
    last = await db.summary_sends.find_one({"key": {"$regex": "^manual-"}}, sort=[("sent_at", -1)])
    if last and last["sent_at"][:16] == now_iso()[:16]:
        raise HTTPException(429, "Tunggu 1 menit sebelum mengirim ulang")
    return await send_summary(today(), f"manual-{today()}-{now_iso()}")


async def _cron_job(run_id: str):
    try:
        await send_summary(today(), f"daily-summary-{run_id}")
        await db.cron_runs.update_one({"_id": run_id}, {"$set": {"status": "done", "done_at": now_iso()}})
    except Exception as exc:
        log.exception("Daily summary failed")
        await db.cron_runs.update_one({"_id": run_id}, {"$set": {"status": "failed", "error": str(exc)[:300]}})


@router.post("/cron/daily-summary")
async def cron_daily_summary(request: Request, bg: BackgroundTasks):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    secret = os.environ.get("WEBHOOK_CRON_SECRET", "")
    auth = request.headers.get("Authorization", "")
    if not secret or not auth.startswith("Bearer ") or not hmac.compare_digest(auth[7:], secret):
        raise HTTPException(401, "Unauthorized")
    try:
        body = await request.json()
    except Exception:
        raise HTTPException(400, "Invalid body")
    run_id = request.headers.get("X-Webhook-Id") or (body or {}).get("run_id")
    if not run_id:
        raise HTTPException(400, "Missing run id")
    res = await db.cron_runs.update_one({"_id": run_id}, {"$setOnInsert": {"status": "queued", "at": now_iso()}}, upsert=True)
    if res.upserted_id is not None:
        bg.add_task(_cron_job, run_id)
    return {"accepted": True}
