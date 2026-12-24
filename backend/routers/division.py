"""Business Division extensions: Bimbel/Panahan/Futsal membership + SPP, Rekening Kas & Bank (QRIS manual),
penerimaan piutang, SPP reminders (email + WhatsApp) and monthly Slip Potongan emails."""
import hmac
import logging
import os
from datetime import date
from html import escape
from typing import Literal, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import Field

from emailer import EMAIL_FROM_NAME, send_email
from lib.auth import Principal, require, require_any
from lib.common import UNIT_LABEL, new_id, next_no, now, now_iso, periode_now, today
from lib.db import db
from lib.export import rp
from lib.hrms import create_deduction
from lib.ledger import C, D, REV_BY_UNIT, cash_codes, post, sums, net
from models.schemas import M
from routers.reports_extra import payslip

router = APIRouter()
log = logging.getLogger(__name__)
KLUB_UNITS = ("BIMBEL", "PANAHAN", "FUTSAL")


# ---------- models (mirrored in frontend/src/lib/types.ts) ----------
class ProgramIn(M):
    unit: Literal["BIMBEL", "PANAHAN", "FUTSAL"]
    nama: str
    biaya_bulanan: float = Field(gt=0)
    jadwal: str = ""
    pelatih: str = ""


class Program(ProgramIn):
    id: str


class MemberIn(M):
    nama: str
    program_id: str
    tipe: Literal["SISWA", "ANAK_PEGAWAI", "UMUM"] = "UMUM"
    nip_pegawai: Optional[str] = None
    tagih_ke_pegawai: bool = False
    ortu_nama: str = ""
    email: str = ""
    hp: str = ""
    aktif: bool = True


class Member(MemberIn):
    id: str
    no_member: str
    unit: str
    program_nama: str
    tgl_daftar: str


class SppInvoice(M):
    id: str
    no: str
    periode: str
    member_id: str
    member_nama: str
    unit: str
    program_nama: str
    nominal: float
    status: str
    jatuh_tempo: str
    email: str = ""
    hp: str = ""
    ortu_nama: str = ""
    reminder_count: int = 0
    last_reminder: Optional[str] = None


class GenIn(M):
    periode: str


class PayAkunIn(M):
    akun: str = "1102"


class CashAccountIn(M):
    kode: str = Field(pattern=r"^11\d{2}$")
    nama: str
    tipe: Literal["KAS", "BANK", "QRIS"]
    no_rekening: str = ""
    atas_nama: str = ""
    qris_image_url: str = ""
    aktif: bool = True


class CashAccount(CashAccountIn):
    id: str
    saldo: float = 0


class ReceiveIn(M):
    akun_piutang: Literal["1201", "1202", "1203", "1204", "1205"]
    party: str
    party_name: str = ""
    unit: Literal["MART", "KATERING", "FINANCE", "BIMBEL", "PANAHAN", "FUTSAL"]
    nominal: float = Field(gt=0)
    akun_kas: str
    keterangan: str = "Penerimaan piutang"


class OkOut(M):
    ok: bool
    message: str


# ---------- programs & members ----------
@router.get("/klub/programs", response_model=list[Program])
async def list_programs(p: Principal = Depends(require("finance.read"))):
    return await db.klub_programs.find({}, {"_id": 0}).sort([("unit", 1), ("nama", 1)]).to_list(500)


@router.post("/klub/programs", response_model=Program)
async def create_program(body: ProgramIn, p: Principal = Depends(require("finance.write"))):
    doc = {**body.model_dump(), "id": new_id()}
    await db.klub_programs.insert_one(dict(doc))
    return doc


@router.get("/klub/members", response_model=list[Member])
async def list_members(p: Principal = Depends(require("finance.read"))):
    return await db.klub_members.find({}, {"_id": 0}).sort([("unit", 1), ("nama", 1)]).to_list(5000)


async def _member_doc(body: MemberIn) -> dict:
    prog = await db.klub_programs.find_one({"id": body.program_id}, {"_id": 0})
    if not prog:
        raise HTTPException(404, "Program tidak ditemukan")
    if body.tagih_ke_pegawai and not (body.nip_pegawai and await db.employees.find_one({"nip": body.nip_pegawai})):
        raise HTTPException(400, "Pilih pegawai (orang tua) untuk ditagihkan via potong gaji")
    return {**body.model_dump(), "unit": prog["unit"], "program_nama": prog["nama"]}


@router.post("/klub/members", response_model=Member)
async def create_member(body: MemberIn, p: Principal = Depends(require("finance.write"))):
    doc = {**await _member_doc(body), "id": new_id(), "no_member": await next_no("MBR"), "tgl_daftar": today()}
    await db.klub_members.insert_one(dict(doc))
    return doc


@router.put("/klub/members/{mid}", response_model=Member)
async def update_member(mid: str, body: MemberIn, p: Principal = Depends(require("finance.write"))):
    res = await db.klub_members.find_one_and_update({"id": mid}, {"$set": await _member_doc(body)}, projection={"_id": 0}, return_document=True)
    if not res:
        raise HTTPException(404, "Member tidak ditemukan")
    return res


# ---------- SPP billing ----------
async def generate_spp(periode: str) -> list[dict]:
    out = []
    async for m in db.klub_members.find({"aktif": True}, {"_id": 0}):
        if await db.spp_invoices.find_one({"member_id": m["id"], "periode": periode}):
            continue
        prog = await db.klub_programs.find_one({"id": m["program_id"]}, {"_id": 0})
        if not prog:
            continue
        no = await next_no("SPP", f"{periode}-01")
        nominal = prog["biaya_bulanan"]
        ke_pegawai = bool(m.get("tagih_ke_pegawai") and m.get("nip_pegawai"))
        emp = await db.employees.find_one({"nip": m["nip_pegawai"]}, {"_id": 0}) if ke_pegawai else None
        debit = D("1201", nominal, emp["nip"], emp["nama"]) if emp else D("1204", nominal, m["id"], m["nama"])
        await post(f"{periode}-01", m["unit"], no, f"SPP {prog['nama']} {periode} - {m['nama']}", [debit, C(REV_BY_UNIT[m["unit"]], nominal)])
        inv = {"id": new_id(), "no": no, "periode": periode, "member_id": m["id"], "member_nama": m["nama"], "unit": m["unit"],
               "program_nama": prog["nama"], "nominal": nominal, "status": "BELUM_DIBAYAR", "jatuh_tempo": f"{periode}-10",
               "email": m.get("email", ""), "hp": m.get("hp", ""), "ortu_nama": m.get("ortu_nama", ""), "reminder_count": 0, "last_reminder": None}
        if emp:
            await create_deduction(idempotency_key=f"KLUB-{no}", nip=emp["nip"], nama=emp["nama"], sumber="KLUB", referensi=no,
                                   nominal=nominal, keterangan=f"SPP {UNIT_LABEL[m['unit']]} {m['nama']} ({periode})", periode=periode, unit=m["unit"])
            inv["status"] = "POTONG_GAJI"
        await db.spp_invoices.insert_one(dict(inv))
        out.append(inv)
    return out


@router.post("/klub/invoices/generate", response_model=list[SppInvoice])
async def gen(body: GenIn, p: Principal = Depends(require("finance.write"))):
    return await generate_spp(body.periode)


@router.get("/klub/invoices", response_model=list[SppInvoice])
async def list_spp(periode: str | None = None, p: Principal = Depends(require("finance.read"))):
    q = {"periode": periode} if periode else {}
    return await db.spp_invoices.find(q, {"_id": 0}).sort([("periode", -1), ("member_nama", 1)]).to_list(2000)


@router.post("/klub/invoices/{iid}/pay", response_model=SppInvoice)
async def pay_spp(iid: str, body: PayAkunIn, p: Principal = Depends(require("finance.write"))):
    inv = await db.spp_invoices.find_one({"id": iid, "status": "BELUM_DIBAYAR"}, {"_id": 0})
    if not inv:
        raise HTTPException(400, "Tagihan tidak ditemukan / sudah lunas")
    if body.akun not in await cash_codes():
        raise HTTPException(400, "Rekening kas/bank tidak dikenal")
    await post(today(), inv["unit"], f"BAYAR-{inv['no']}", f"Pembayaran SPP {inv['member_nama']} {inv['periode']}",
               [D(body.akun, inv["nominal"]), C("1204", inv["nominal"], inv["member_id"], inv["member_nama"])])
    await db.spp_invoices.update_one({"id": iid}, {"$set": {"status": "LUNAS", "paid_at": now_iso()}})
    return {**inv, "status": "LUNAS"}


def _reminder_html(inv: dict) -> tuple[str, str]:
    subject = f"Pengingat SPP {UNIT_LABEL[inv['unit']]} {inv['periode']} — {inv['member_nama']}"
    html = f"""<table role="presentation" width="100%" style="background:#F4F7F5;padding:20px 0"><tr><td align="center">
<table role="presentation" width="560" style="background:#ffffff;border-radius:12px;font-family:Arial,sans-serif;color:#0F172A">
<tr><td style="background:#005929;color:#ffffff;padding:18px 24px;border-radius:12px 12px 0 0;font-size:18px;font-weight:bold">Pengingat Pembayaran SPP</td></tr>
<tr><td style="padding:20px 24px;font-size:14px;line-height:1.6">
<p>Assalamu'alaikum {escape(inv.get('ortu_nama') or 'Bapak/Ibu')},</p>
<p>Kami mengingatkan tagihan SPP <b>{escape(inv['program_nama'])}</b> ({escape(UNIT_LABEL[inv['unit']])}) untuk
<b>{escape(inv['member_nama'])}</b> periode <b>{escape(inv['periode'])}</b> sebesar <b>{rp(inv['nominal'])}</b>,
jatuh tempo <b>{escape(inv['jatuh_tempo'])}</b> (No. {escape(inv['no'])}).</p>
<p>Pembayaran dapat dilakukan tunai di sekretariat, transfer, atau QRIS Unit Usaha. Abaikan pesan ini bila sudah membayar.</p>
<p>Jazakumullah khairan.</p></td></tr>
<tr><td style="padding:12px 24px;font-size:11px;color:#94A3B8;border-top:1px solid #E2E8F0">Dikirim oleh {escape(EMAIL_FROM_NAME)} · Business Division YPI Tunas Harapan Ilahi. Kami tidak pernah meminta kata sandi melalui email.</td></tr>
</table></td></tr></table>"""
    return subject, html


async def remind(inv: dict) -> None:
    if not inv.get("email"):
        raise HTTPException(400, "Member belum memiliki email")
    subject, html = _reminder_html(inv)
    await send_email(to=[inv["email"]], subject=subject, html=html, idempotency_key=f"spp-remind-{inv['id']}-{today()}")
    await db.spp_invoices.update_one({"id": inv["id"]}, {"$inc": {"reminder_count": 1}, "$set": {"last_reminder": now_iso()}})


@router.post("/klub/invoices/{iid}/remind", response_model=OkOut)
async def remind_one(iid: str, p: Principal = Depends(require("finance.write"))):
    inv = await db.spp_invoices.find_one({"id": iid, "status": "BELUM_DIBAYAR"}, {"_id": 0})
    if not inv:
        raise HTTPException(400, "Tagihan tidak ditemukan / sudah lunas")
    if inv.get("last_reminder", "") and inv["last_reminder"][:10] == today():
        raise HTTPException(429, "Reminder sudah dikirim hari ini")
    await remind(inv)
    return {"ok": True, "message": f"Reminder terkirim ke {inv['email']}"}


async def remind_due() -> int:
    """Auto reminders: unpaid SPP, at most once every 7 days per invoice."""
    n = 0
    async for inv in db.spp_invoices.find({"status": "BELUM_DIBAYAR", "email": {"$ne": ""}}, {"_id": 0}):
        last = inv.get("last_reminder")
        if last and (now().date() - date.fromisoformat(last[:10])).days < 7:
            continue
        try:
            await remind(inv)
            n += 1
        except Exception:
            log.exception("SPP reminder failed %s", inv["no"])
    return n


# ---------- Rekening Kas & Bank ----------
async def _ensure_builtin():
    if not await db.cash_accounts.find_one({"kode": "1101"}):
        await db.cash_accounts.insert_many([
            {"id": new_id(), "kode": "1101", "nama": "Kas Tunai", "tipe": "KAS", "no_rekening": "", "atas_nama": "", "qris_image_url": "", "aktif": True},
            {"id": new_id(), "kode": "1102", "nama": "Bank / QRIS", "tipe": "BANK", "no_rekening": "", "atas_nama": "", "qris_image_url": "", "aktif": True},
        ])


@router.get("/cash-accounts", response_model=list[CashAccount])
async def list_accounts(p: Principal = Depends(require_any("finance.read", "accounting.read", "mart.sell", "katering.write"))):
    await _ensure_builtin()
    s = await sums(None, today())
    return [{**a, "saldo": net(s, a["kode"])} async for a in db.cash_accounts.find({}, {"_id": 0}).sort("kode", 1)]


@router.post("/cash-accounts", response_model=CashAccount)
async def create_account(body: CashAccountIn, p: Principal = Depends(require("finance.write"))):
    await _ensure_builtin()
    if await db.cash_accounts.find_one({"kode": body.kode}) or body.kode in ("1101", "1102"):
        raise HTTPException(409, "Kode akun sudah dipakai")
    if body.qris_image_url and not body.qris_image_url.startswith("https://"):
        raise HTTPException(422, "URL gambar QRIS harus https://")
    doc = {**body.model_dump(), "id": new_id()}
    await db.cash_accounts.insert_one(dict(doc))
    return {**doc, "saldo": 0}


@router.put("/cash-accounts/{aid}", response_model=CashAccount)
async def update_account(aid: str, body: CashAccountIn, p: Principal = Depends(require("finance.write"))):
    upd = body.model_dump(exclude={"kode"})
    res = await db.cash_accounts.find_one_and_update({"id": aid}, {"$set": upd}, projection={"_id": 0}, return_document=True)
    if not res:
        raise HTTPException(404, "Rekening tidak ditemukan")
    return {**res, "saldo": 0}


@router.post("/receivables/receive", response_model=OkOut)
async def receive(body: ReceiveIn, p: Principal = Depends(require_any("finance.write", "accounting.write"))):
    if body.akun_kas not in await cash_codes():
        raise HTTPException(400, "Rekening kas/bank tidak dikenal")
    await post(today(), body.unit, f"TERIMA-{new_id()[:8]}", f"{body.keterangan} - {body.party_name or body.party}",
               [D(body.akun_kas, body.nominal), C(body.akun_piutang, body.nominal, body.party, body.party_name or body.party)])
    return {"ok": True, "message": "Penerimaan piutang dijurnal"}


# ---------- Slip Potongan via email ----------
def _slip_html(s: dict) -> str:
    rows = "".join(f'<tr><td style="padding:6px 8px;border-bottom:1px solid #E2E8F0">{escape(g["label"])}</td>'
                   f'<td style="padding:6px 8px;border-bottom:1px solid #E2E8F0;text-align:right">{rp(g["subtotal"])}</td></tr>' for g in s["groups"])
    return f"""<table role="presentation" width="100%" style="background:#F4F7F5;padding:20px 0"><tr><td align="center">
<table role="presentation" width="560" style="background:#ffffff;border-radius:12px;font-family:Arial,sans-serif;color:#0F172A">
<tr><td style="background:#005929;color:#ffffff;padding:18px 24px;border-radius:12px 12px 0 0"><div style="font-size:11px;color:#F7D78A;letter-spacing:2px">SLIP POTONGAN GAJI</div>
<div style="font-size:18px;font-weight:bold">{escape(s['nama'])} · {escape(s['periode'])}</div><div style="font-size:12px">NIP {escape(s['nip'])} · {escape(s['unit_kerja'])}</div></td></tr>
<tr><td style="padding:20px 24px"><table style="width:100%;border-collapse:collapse;font-size:14px">{rows}
<tr><td style="padding:10px 8px;font-weight:bold">Total potongan</td><td style="padding:10px 8px;text-align:right;font-weight:bold;color:#005929">{rp(s['total'])}</td></tr></table>
<p style="font-size:12px;color:#64748B">Rincian lengkap tersedia di Portal Pegawai → Slip Potongan. Cocokkan dengan slip gaji HRMS Anda.</p></td></tr>
<tr><td style="padding:12px 24px;font-size:11px;color:#94A3B8;border-top:1px solid #E2E8F0">Dikirim oleh {escape(EMAIL_FROM_NAME)} · Business Division YPI THI. Kami tidak pernah meminta kata sandi melalui email.</td></tr>
</table></td></tr></table>"""


async def send_slips(periode: str) -> int:
    n = 0
    async for e in db.employees.find({"status_aktif": True, "email": {"$ne": ""}}, {"_id": 0}):
        s = await payslip(e["nip"], periode)
        if s["total"] <= 0:
            continue
        try:
            await send_email(to=[e["email"]], subject=f"Slip Potongan Gaji Unit Usaha {periode} — {e['nama']}", html=_slip_html(s),
                             idempotency_key=f"slip-{e['nip']}-{periode}")
            n += 1
        except Exception:
            log.exception("Slip email failed %s", e["nip"])
    return n


@router.post("/payroll/payslip/send-all", response_model=OkOut)
async def send_all(body: GenIn, bg: BackgroundTasks, p: Principal = Depends(require("payroll.push"))):
    bg.add_task(send_slips, body.periode)
    return {"ok": True, "message": f"Slip potongan {body.periode} sedang dikirim ke email pegawai"}


# ---------- crons ----------
async def _cron_guard(request: Request) -> str | None:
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
    return run_id if res.upserted_id is not None else None


async def _spp_job():
    if now().day >= 3:  # tagihan dibuat tgl 1, reminder mulai tgl 3
        await generate_spp(periode_now())
    await remind_due()


@router.post("/cron/spp-reminder")
async def cron_spp(request: Request, bg: BackgroundTasks):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    if await _cron_guard(request):
        bg.add_task(_spp_job)
    return {"accepted": True}


@router.post("/cron/payslip-email")
async def cron_slip(request: Request, bg: BackgroundTasks):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    if await _cron_guard(request):
        bg.add_task(send_slips, periode_now())
    return {"accepted": True}
