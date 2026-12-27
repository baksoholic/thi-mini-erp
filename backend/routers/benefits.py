"""Deposit Bulanan THI Mart (akumulatif, kecuali unit Sepatan) & e-Voucher Belanja (sekali pakai, integrasi HRMS)."""
import hmac
import os
import secrets
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import Field

from lib.auth import Principal, get_principal, require, require_any
from lib.common import new_id, now_iso, periode_now, today
from lib.db import db
from lib.hrms import create_deduction, get_settings
from lib.ledger import C, D, cash_codes, post
from models.schemas import M

router = APIRouter()


class DepositGenIn(M):
    periode: Optional[str] = None
    send_hrms: bool = True


class DepositPayIn(M):
    akun: str = "1102"


class VoucherIssueIn(M):
    nip_pegawai: str
    nama_pegawai: Optional[str] = None
    nominal: float = Field(gt=0)
    event_program: str = "Bonus Yayasan"
    berlaku_mulai: Optional[str] = None
    expired_at: str
    referensi_slip: Optional[str] = None
    akun_dana: str = "1206"  # 1206 Piutang Yayasan, atau 1102/1101 jika sudah ditransfer


def _live_status(v: dict, ref_date: str | None = None) -> str:
    if v.get("status") == "TERPAKAI":
        return "TERPAKAI"
    d = ref_date or today()
    if v.get("expired_at") and v["expired_at"] < d:
        return "KEDALUWARSA"
    return "AKTIF"


async def _is_service_token(request: Request) -> bool:
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        return False
    token = auth[7:].strip()
    if not token:
        return False
    s = await get_settings()
    expected = (s.get("external_api_token") or "").strip() or (os.environ.get("EXTERNAL_API_TOKEN") or "").strip()
    if not expected:
        return False
    return hmac.compare_digest(token, expected)


async def _require_service_or_perm(request: Request, *actions: str) -> bool:
    if await _is_service_token(request):
        return True
    p: Principal = await get_principal(request)
    if not any(p.can(a) for a in actions):
        raise HTTPException(403, "Anda tidak memiliki akses untuk tindakan ini")
    return False


def _unit_excluded(unit: str, excluded: list[str]) -> bool:
    u = (unit or "").strip().lower()
    if excluded:
        return any(u == x.strip().lower() for x in excluded if x.strip())
    return "sepatan" in u


def _gen_voucher_code() -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    p1 = "".join(secrets.choice(alphabet) for _ in range(4))
    p2 = "".join(secrets.choice(alphabet) for _ in range(4))
    return f"VCH-{p1}-{p2}"


# ---------- Deposit Bulanan THI Mart ----------
@router.get("/benefits/deposits/summary")
async def deposits_summary(p: Principal = Depends(require_any("finance.read", "accounting.read", "mart.read"))):
    s = await get_settings()
    excluded = s.get("deposit_excluded_units") or []
    nominal = float(s.get("deposit_nominal", 50000))
    emps = await db.employees.find({"status_aktif": True}, {"_id": 0}).sort([("unit_kerja", 1), ("nama", 1)]).to_list(2000)
    units = sorted({e.get("unit_kerja", "") for e in emps if e.get("unit_kerja")})
    out_emps = []
    for e in emps:
        out_emps.append({
            "nip": e["nip"],
            "nama": e["nama"],
            "unit_kerja": e.get("unit_kerja", ""),
            "deposit_saldo": round(float(e.get("deposit_saldo", 0)), 2),
            "eligible": not _unit_excluded(e.get("unit_kerja", ""), excluded),
        })
    invoices = await db.deposit_invoices.find({}, {"_id": 0}).sort([("periode", -1), ("unit", 1)]).to_list(500)
    total_saldo = round(sum(e["deposit_saldo"] for e in out_emps), 2)
    return {
        "deposit_nominal": nominal,
        "excluded_units": excluded,
        "units": units,
        "total_saldo_aktif": total_saldo,
        "eligible_count": sum(1 for e in out_emps if e["eligible"]),
        "employees": out_emps,
        "invoices": invoices,
    }


@router.post("/benefits/deposits/generate")
async def generate_deposits(body: DepositGenIn, p: Principal = Depends(require_any("finance.write", "accounting.write", "settings.manage"))):
    periode = body.periode or periode_now()
    s = await get_settings()
    nominal = float(s.get("deposit_nominal", 50000))
    excluded = s.get("deposit_excluded_units") or []
    if nominal <= 0:
        raise HTTPException(400, "Nominal deposit harus lebih besar dari 0")

    emps = await db.employees.find({"status_aktif": True}, {"_id": 0}).to_list(2000)
    created = skipped = hrms_sent = hrms_failed = 0
    unit_totals: dict[str, dict] = {}
    tgl = today()

    for e in emps:
        unit = e.get("unit_kerja", "") or "Lainnya"
        if _unit_excluded(unit, excluded):
            continue
        idem = f"DEP-{periode}-{e['nip']}"
        if await db.deposit_logs.find_one({"idempotency_key": idem}):
            skipped += 1
            continue
        # Akumulatif: tambah ke deposit_saldo pegawai
        await db.employees.update_one({"nip": e["nip"]}, {"$inc": {"deposit_saldo": nominal}})
        await db.deposit_logs.insert_one({
            "id": new_id(),
            "idempotency_key": idem,
            "nip": e["nip"],
            "nama": e["nama"],
            "unit_kerja": unit,
            "periode": periode,
            "tanggal": tgl,
            "tipe": "MASUK",
            "nominal": nominal,
            "keterangan": f"Deposit THI Mart periode {periode}",
            "created_at": now_iso(),
        })
        created += 1
        ut = unit_totals.setdefault(unit, {"jumlah": 0, "total": 0.0})
        ut["jumlah"] += 1
        ut["total"] = round(ut["total"] + nominal, 2)

        if body.send_hrms:
            log = await create_deduction(
                idempotency_key=idem,
                nip=e["nip"],
                nama=e["nama"],
                sumber="DEPOSIT_MART",
                referensi=f"DEP-{periode}",
                nominal=nominal,
                keterangan="Deposit THI Mart",
                periode=periode,
                unit="MART",
                send=True,
            )
            if log and log.get("status") == "SENT":
                hrms_sent += 1
            else:
                hrms_failed += 1

    # Catat tagihan & jurnal per unit pendidikan: Dr 1206 Piutang Deposit Unit / Cr 2301 Titipan Deposit Pegawai
    for unit, info in unit_totals.items():
        inv_id = new_id()
        await db.deposit_invoices.insert_one({
            "id": inv_id,
            "no": f"DEP-{periode}-{unit.upper().replace(' ', '')[:8]}",
            "periode": periode,
            "unit": unit,
            "jumlah_pegawai": info["jumlah"],
            "nominal_per_pegawai": nominal,
            "total": info["total"],
            "status": "BELUM_DIBAYAR",
            "created_at": now_iso(),
        })
        await post(
            tgl,
            "MART",
            f"DEP-{periode}-{unit[:10]}",
            f"Deposit THI Mart {periode} - {unit} ({info['jumlah']} pegawai)",
            [D("1206", info["total"], unit, f"Keuangan {unit}"), C("2301", info["total"])],
        )

    return {
        "periode": periode,
        "nominal": nominal,
        "created": created,
        "skipped": skipped,
        "total_nominal": round(created * nominal, 2),
        "hrms_sent": hrms_sent,
        "hrms_failed": hrms_failed,
    }


@router.post("/benefits/deposits/invoices/{iid}/pay")
async def pay_deposit_invoice(iid: str, body: DepositPayIn, p: Principal = Depends(require_any("finance.write", "accounting.write"))):
    inv = await db.deposit_invoices.find_one({"id": iid}, {"_id": 0})
    if not inv or inv["status"] != "BELUM_DIBAYAR":
        raise HTTPException(400, "Tagihan deposit tidak ditemukan atau sudah lunas")
    if body.akun not in await cash_codes():
        raise HTTPException(400, "Rekening kas/bank tidak dikenal")
    await post(
        today(),
        "MART",
        inv["no"],
        f"Pembayaran Deposit THI Mart {inv['periode']} - {inv['unit']}",
        [D(body.akun, inv["total"]), C("1206", inv["total"], inv["unit"], f"Keuangan {inv['unit']}")],
    )
    await db.deposit_invoices.update_one({"id": iid}, {"$set": {"status": "LUNAS", "paid_at": now_iso(), "akun_bayar": body.akun}})
    return {**inv, "status": "LUNAS"}


# ---------- e-Voucher Belanja (integrasi 2 arah HRMS ↔ Mini ERP) ----------
@router.post("/vouchers/issue")
async def issue_voucher(body: VoucherIssueIn, request: Request):
    await _require_service_or_perm(request, "finance.write", "settings.manage", "mart.sell")
    idem = (request.headers.get("Idempotency-Key") or body.referensi_slip or "").strip()
    if idem:
        existing = await db.vouchers.find_one({"idempotency_key": idem}, {"_id": 0})
        if existing:
            existing["status"] = _live_status(existing)
            return existing

    emp = await db.employees.find_one({"nip": body.nip_pegawai}, {"_id": 0})
    nama = (body.nama_pegawai or (emp["nama"] if emp else "") or body.nip_pegawai).strip()
    code = _gen_voucher_code()
    while await db.vouchers.find_one({"code": code}):
        code = _gen_voucher_code()

    debit_acc = body.akun_dana if body.akun_dana in ({"1206"} | set(await cash_codes())) else "1206"
    tgl = body.berlaku_mulai or today()
    doc = {
        "id": new_id(),
        "code": code,
        "idempotency_key": idem or f"VCH-{code}",
        "nip_pegawai": body.nip_pegawai,
        "nama_pegawai": nama,
        "nominal": round(body.nominal, 2),
        "event_program": body.event_program.strip() or "Bonus Yayasan",
        "berlaku_mulai": tgl,
        "expired_at": body.expired_at,
        "referensi_slip": body.referensi_slip or "",
        "status": "AKTIF",
        "used_at": None,
        "used_invoice": None,
        "used_amount": 0.0,
        "created_at": now_iso(),
    }
    await db.vouchers.insert_one(dict(doc))
    await post(
        today(),
        "MART",
        code,
        f"Penerbitan e-Voucher {doc['event_program']} - {nama}",
        [D(debit_acc, doc["nominal"], body.nip_pegawai, nama), C("2302", doc["nominal"])],
    )
    return doc


@router.get("/vouchers")
async def list_vouchers(status: str | None = None, nip: str | None = None, p: Principal = Depends(require_any("finance.read", "mart.read", "accounting.read"))):
    q: dict = {}
    if nip:
        q["nip_pegawai"] = nip
    rows = []
    d = today()
    async for v in db.vouchers.find(q, {"_id": 0}).sort("created_at", -1):
        v["status"] = _live_status(v, d)
        if status and status != "ALL" and v["status"] != status:
            continue
        rows.append(v)
    return rows


@router.get("/vouchers/by-nip/{nip}")
async def vouchers_by_nip(nip: str, request: Request):
    await _require_service_or_perm(request, "employees.read", "finance.read", "mart.read")
    d = today()
    rows = []
    async for v in db.vouchers.find({"nip_pegawai": nip}, {"_id": 0}).sort("created_at", -1):
        v["status"] = _live_status(v, d)
        rows.append(v)
    return {"nip": nip, "data": rows}


@router.get("/vouchers/check/{code}")
async def check_voucher(code: str, p: Principal = Depends(require("mart.sell"))):
    c = code.strip().upper()
    v = await db.vouchers.find_one({"code": c}, {"_id": 0})
    if not v:
        raise HTTPException(404, "Kode e-Voucher tidak ditemukan")
    v["status"] = _live_status(v)
    if v["status"] == "TERPAKAI":
        raise HTTPException(400, f"e-Voucher sudah dipakai ({v.get('used_invoice') or '-'})")
    if v["status"] == "KEDALUWARSA":
        raise HTTPException(400, f"e-Voucher sudah kedaluwarsa sejak {v['expired_at']}")
    return v


# ---------- Portal Pegawai ----------
@router.get("/portal/benefits")
async def portal_benefits(p: Principal = Depends(require("portal.use"))):
    if not p.nip:
        return {"deposit_saldo": 0, "deposit_logs": [], "vouchers": []}
    emp = await db.employees.find_one({"nip": p.nip}, {"_id": 0, "deposit_saldo": 1})
    logs = await db.deposit_logs.find({"nip": p.nip}, {"_id": 0}).sort("created_at", -1).to_list(100)
    d = today()
    vouchers = []
    async for v in db.vouchers.find({"nip_pegawai": p.nip}, {"_id": 0}).sort("created_at", -1):
        v["status"] = _live_status(v, d)
        vouchers.append(v)
    return {
        "deposit_saldo": round(float((emp or {}).get("deposit_saldo", 0)), 2),
        "deposit_logs": logs,
        "vouchers": vouchers,
    }
