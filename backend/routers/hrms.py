import os

import httpx
from fastapi import APIRouter, Depends, HTTPException

from lib.auth import Principal, require, require_any
from lib.common import periode_now, today
from lib.db import db
from lib.export import export
from lib.hrms import get_settings, pull_employees, push_log, remaining_limit
from lib.ledger import C, D, post
from models.schemas import (Employee, PayrollLog, RekapRow, SettingsIn, SettingsOut, SettleIn, SettleResult,
                            SyncResult, TestConn)

router = APIRouter()
SRC_UNIT = {"THI_MART": "MART", "KATERING": "KATERING", "FINANCE": "FINANCE", "KLUB": "BIMBEL", "DEPOSIT_MART": "MART"}
SRC_KEY = {"THI_MART": "thi_mart", "KATERING": "katering", "FINANCE": "finance", "KLUB": "klub", "DEPOSIT_MART": "deposit_mart"}


@router.get("/employees", response_model=list[Employee])
async def list_employees(p: Principal = Depends(require("employees.read"))):
    out = []
    async for e in db.employees.find({}, {"_id": 0}).sort("nama", 1):
        e["sisa_limit"] = await remaining_limit(e["nip"])
        out.append(e)
    return out


@router.post("/employees/sync", response_model=SyncResult)
async def sync_employees(p: Principal = Depends(require_any("settings.manage", "payroll.push"))):
    try:
        return await pull_employees()
    except Exception as exc:
        raise HTTPException(502, f"Gagal sinkron HRMS: {str(exc)[:200]}")


@router.get("/payroll/logs", response_model=list[PayrollLog])
async def list_logs(status: str | None = None, periode: str | None = None, p: Principal = Depends(require("payroll.read"))):
    q: dict = {}
    if status:
        q["status"] = status
    if periode:
        q["periode_gaji"] = periode
    return await db.payroll_sync_logs.find(q, {"_id": 0}).sort("timestamp", -1).to_list(1000)


@router.post("/payroll/logs/{lid}/retry", response_model=PayrollLog)
async def retry(lid: str, p: Principal = Depends(require("payroll.push"))):
    log = await db.payroll_sync_logs.find_one({"id": lid})
    if not log:
        raise HTTPException(404, "Log tidak ditemukan")
    if log["status"] == "SENT":
        raise HTTPException(400, "Log sudah terkirim")
    return await push_log(lid)


@router.post("/payroll/retry-failed", response_model=list[PayrollLog])
async def retry_all(p: Principal = Depends(require("payroll.push"))):
    out = []
    async for l in db.payroll_sync_logs.find({"status": {"$in": ["FAILED", "PENDING"]}}, {"_id": 0, "id": 1}):
        out.append(await push_log(l["id"]))
    return out


async def rekap_rows(periode: str) -> list[dict]:
    emps = {e["nip"]: e async for e in db.employees.find({}, {"_id": 0})}
    rows: dict = {}
    async for l in db.payroll_sync_logs.find({"periode_gaji": periode}, {"_id": 0}):
        r = rows.setdefault(l["nip_pegawai"], {"nip": l["nip_pegawai"], "nama": l["nama_pegawai"],
                                               "unit_kerja": emps.get(l["nip_pegawai"], {}).get("unit_kerja", ""),
                                               "thi_mart": 0.0, "katering": 0.0, "finance": 0.0, "klub": 0.0, "deposit_mart": 0.0, "total": 0.0, "_st": set()})
        r[SRC_KEY[l["sumber_transaksi"]]] += l["nominal"]
        r["total"] += l["nominal"]
        r["_st"].add("LUNAS" if l["lunas"] else l["status"])
    out = []
    for r in sorted(rows.values(), key=lambda x: x["nama"]):
        st = r.pop("_st")
        r["status"] = "ADA GAGAL" if "FAILED" in st else "PENDING" if "PENDING" in st else "LUNAS" if st == {"LUNAS"} else "TERKIRIM"
        out.append(r)
    return out


@router.get("/payroll/rekap", response_model=list[RekapRow])
async def rekap(periode: str | None = None, p: Principal = Depends(require("payroll.read"))):
    return await rekap_rows(periode or periode_now())


@router.get("/payroll/rekap/export")
async def rekap_export(periode: str | None = None, format: str = "xlsx", p: Principal = Depends(require("payroll.read"))):
    periode = periode or periode_now()
    rows = await rekap_rows(periode)
    data = [[r["nip"], r["nama"], r["unit_kerja"], r["thi_mart"], r["katering"], r["finance"], r["klub"], r["total"], r["status"]] for r in rows]
    data.append(["", "TOTAL", "", *[sum(r[k] for r in rows) for k in ("thi_mart", "katering", "finance", "klub", "total")], ""])
    return export(format, f"rekap-potong-gaji-{periode}", "Rekap Potong Gaji Bulanan", f"Periode gaji {periode}",
                  ["NIP", "Nama Pegawai", "Unit Kerja", "THI Mart", "Katering", "Finance", "Klub/Bimbel", "Total", "Status"], data, {3, 4, 5, 6, 7})


async def settle(periode: str, tanggal: str | None = None, akun: str = "1102") -> dict:
    n, total = 0, 0.0
    async for l in db.payroll_sync_logs.find({"periode_gaji": periode, "status": "SENT", "lunas": False}, {"_id": 0}):
        await post(tanggal or today(), l.get("unit") or SRC_UNIT[l["sumber_transaksi"]], f"PAYROLL-{l['idempotency_key']}",
                   f"Penerimaan potong gaji {periode} - {l['nama_pegawai']}",
                   [D(akun, l["nominal"]), C("1201", l["nominal"], l["nip_pegawai"], l["nama_pegawai"])])
        await db.payroll_sync_logs.update_one({"id": l["id"]}, {"$set": {"lunas": True}})
        n += 1
        total += l["nominal"]
    return {"jumlah": n, "total": round(total, 2)}


@router.post("/payroll/settle", response_model=SettleResult)
async def settle_route(body: SettleIn, p: Principal = Depends(require("accounting.write"))):
    return await settle(body.periode, akun=body.akun)


def _settings_out(s: dict) -> dict:
    t = s.get("hrms_token") or ""
    gcid = (s.get("google_client_id") or "").strip() or (os.environ.get("GOOGLE_CLIENT_ID") or "").strip()
    gsec = (s.get("google_client_secret") or "").strip() or (os.environ.get("GOOGLE_CLIENT_SECRET") or "").strip()
    guri = (s.get("google_redirect_uri") or "").strip() or (os.environ.get("GOOGLE_REDIRECT_URI") or "").strip()
    etok = (s.get("external_api_token") or "").strip() or (os.environ.get("EXTERNAL_API_TOKEN") or "").strip()
    return {
        **s,
        "token_set": bool(t),
        "token_hint": f"••••{t[-4:]}" if len(t) >= 4 else "",
        "google_client_id": gcid,
        "google_secret_set": bool(gsec),
        "google_secret_hint": f"••••{gsec[-4:]}" if len(gsec) >= 4 else "",
        "google_redirect_uri": guri,
        "google_enabled": bool(gcid and gsec),
        "external_token_set": bool(etok),
        "external_token_hint": f"••••{etok[-4:]}" if len(etok) >= 4 else "",
    }


@router.get("/settings", response_model=SettingsOut)
async def read_settings(p: Principal = Depends(require("settings.manage"))):
    return _settings_out(await get_settings())


@router.put("/settings", response_model=SettingsOut)
async def write_settings(body: SettingsIn, p: Principal = Depends(require("settings.manage"))):
    await get_settings()
    upd = {k: v for k, v in body.model_dump().items() if v is not None}
    if upd:
        await db.settings.update_one({"_id": "app"}, {"$set": upd})
    return _settings_out(await get_settings())


@router.post("/settings/test", response_model=TestConn)
async def test_conn(p: Principal = Depends(require("settings.manage"))):
    s = await get_settings()
    if s["hrms_mode"] == "MOCK":
        return {"ok": True, "message": "Mode Simulasi aktif — koneksi HRMS disimulasikan."}
    try:
        async with httpx.AsyncClient(timeout=10) as c:
            r = await c.get(f"{s['hrms_base_url'].rstrip('/')}/api/employees", headers={"Authorization": f"Bearer {s['hrms_token']}"})
        return {"ok": r.status_code < 300, "message": f"HRMS merespons HTTP {r.status_code}"}
    except Exception as exc:
        return {"ok": False, "message": f"Tidak dapat terhubung: {str(exc)[:150]}"}
