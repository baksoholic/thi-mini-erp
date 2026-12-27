"""HRMS integration layer (hrms.thi.web.id): pull employees, push payroll deductions.
MOCK mode simulates HRMS so every flow works before production credentials exist."""
import os

import httpx

from lib.common import new_id, now_iso, periode_now
from lib.db import db

DEFAULT_SETTINGS = {
    "_id": "app",
    "hrms_mode": "MOCK",
    "hrms_base_url": os.environ.get("HRMS_BASE_URL", "https://hrms.thi.web.id"),
    "hrms_token": os.environ.get("HRMS_API_TOKEN", ""),
    "mock_fail": False,
    "diskon_member_persen": 2.0,
    "poin_per_rupiah": 10000,
    "nilai_poin": 100,
    "summary_email": "ypitunasharapanilahi@gmail.com",
    "google_client_id": os.environ.get("GOOGLE_CLIENT_ID", ""),
    "google_client_secret": os.environ.get("GOOGLE_CLIENT_SECRET", ""),
    "google_redirect_uri": os.environ.get("GOOGLE_REDIRECT_URI", ""),
    "deposit_nominal": 50000,
    "deposit_excluded_units": [],
    "external_api_token": os.environ.get("EXTERNAL_API_TOKEN", ""),
}

MOCK_EMPLOYEES = [
    ("THI-2011001", "Ahmad Fauzi, S.Pd.", "SDIT THI", "Guru Kelas", "081234560001", 1500000),
    ("THI-2012002", "Siti Nurhaliza, S.Pd.I", "TK", "Kepala TK", "081234560002", 2000000),
    ("THI-2013003", "Muhammad Rizki", "SMPIT HATHI", "Guru Matematika", "081234560003", 1500000),
    ("THI-2014004", "Fatimah Azzahra, S.Psi", "SMAIT", "Guru BK", "081234560004", 1500000),
    ("THI-2015005", "Hendra Gunawan", "Yayasan", "Staf Keuangan", "081234560005", 1750000),
    ("THI-2016006", "Nur Aisyah, S.Pd.", "SDIT MOTHI", "Wali Kelas 3", "081234560006", 1250000),
    ("THI-2017007", "Abdul Rahman, M.Pd.", "SMAIT", "Wakasek Kurikulum", "081234560007", 2500000),
    ("THI-2018008", "Dewi Kartika", "RA HK", "Guru RA", "081234560008", 1000000),
    ("THI-2019009", "Yusuf Maulana, S.Kom", "SMPIT HATHI", "Guru TIK", "081234560009", 1500000),
    ("THI-2020010", "Rina Marlina, S.Pd.", "SDIT THI", "Guru Bahasa Arab", "081234560010", 1250000),
]


async def get_settings() -> dict:
    s = await db.settings.find_one({"_id": "app"})
    if not s:
        await db.settings.insert_one(dict(DEFAULT_SETTINGS))
        s = dict(DEFAULT_SETTINGS)
    return {**DEFAULT_SETTINGS, **s}


def _mock_payload() -> list[dict]:
    out = []
    for nip, nama, unit, jab, hp, limit in MOCK_EMPLOYEES:
        email = nama.split(",")[0].lower().replace(" ", ".") + "@thi.sch.id"
        out.append({"nip": nip, "nama": nama, "unit_kerja": unit, "jabatan": jab, "no_hp": hp,
                    "email": email, "status_aktif": True, "limit_potong_gaji": limit})
    return out


async def pull_employees() -> dict:
    s = await get_settings()
    if s["hrms_mode"] == "MOCK":
        data = _mock_payload()
    else:
        async with httpx.AsyncClient(timeout=15) as c:
            r = await c.get(f"{s['hrms_base_url'].rstrip('/')}/api/employees",
                            headers={"Authorization": f"Bearer {s['hrms_token']}", "Accept": "application/json"})
            r.raise_for_status()
            body = r.json()
            data = body.get("data", body) if isinstance(body, dict) else body
    created = updated = 0
    for e in data:
        doc = {
            "nip": str(e.get("nip") or e.get("id")), "nama": e.get("nama") or e.get("name", ""),
            "unit_kerja": e.get("unit_kerja", ""), "jabatan": e.get("jabatan", ""),
            "no_hp": e.get("no_hp") or e.get("phone", ""), "email": (e.get("email") or "").lower(),
            "status_aktif": bool(e.get("status_aktif", True)),
            "limit_potong_gaji": float(e.get("limit_potong_gaji", 0)), "synced_at": now_iso(),
        }
        res = await db.employees.update_one({"nip": doc["nip"]}, {"$set": doc, "$setOnInsert": {"poin": 0}}, upsert=True)
        created += 1 if res.upserted_id else 0
        updated += 0 if res.upserted_id else 1
    await db.settings.update_one({"_id": "app"}, {"$set": {"last_employee_sync": now_iso()}})
    return {"mode": s["hrms_mode"], "total": len(data), "baru": created, "diperbarui": updated}


async def used_limit(nip: str, periode: str | None = None) -> float:
    periode = periode or periode_now()
    total = 0.0
    async for r in db.payroll_sync_logs.aggregate([
        {"$match": {"nip_pegawai": nip, "periode_gaji": periode, "sumber_transaksi": {"$ne": "FINANCE"}}},
        {"$group": {"_id": None, "t": {"$sum": "$nominal"}}},
    ]):
        total += r["t"]
    async for r in db.catering_orders.aggregate([
        {"$match": {"customer_id": nip, "metode": "POTONG_GAJI", "billed": False, "tanggal": {"$regex": f"^{periode}"}}},
        {"$group": {"_id": None, "t": {"$sum": "$total"}}},
    ]):
        total += r["t"]
    return round(total, 2)


async def remaining_limit(nip: str) -> float:
    e = await db.employees.find_one({"nip": nip})
    if not e:
        return 0
    return round(e.get("limit_potong_gaji", 0) - await used_limit(nip), 2)


async def create_deduction(*, idempotency_key: str, nip: str, nama: str, sumber: str, referensi: str,
                           nominal: float, keterangan: str, periode: str | None = None,
                           timestamp: str | None = None, send: bool = True, unit: str | None = None) -> dict:
    existing = await db.payroll_sync_logs.find_one({"idempotency_key": idempotency_key}, {"_id": 0})
    if existing:
        return existing
    log = {
        "id": new_id(), "idempotency_key": idempotency_key, "periode_gaji": periode or periode_now(),
        "nip_pegawai": nip, "nama_pegawai": nama, "sumber_transaksi": sumber, "referensi_invoice": referensi,
        "nominal": round(nominal, 2), "keterangan": keterangan, "timestamp": timestamp or now_iso(),
        "unit": unit, "status": "PENDING", "attempts": 0, "last_error": None, "response": None, "lunas": False, "sent_at": None,
    }
    await db.payroll_sync_logs.insert_one(dict(log))
    return await push_log(log["id"]) if send else log


async def push_log(log_id: str) -> dict:
    log = await db.payroll_sync_logs.find_one({"id": log_id}, {"_id": 0})
    if not log or log["status"] == "SENT":
        return log
    s = await get_settings()
    payload = {k: log[k] for k in ("idempotency_key", "periode_gaji", "nip_pegawai", "nama_pegawai",
                                    "sumber_transaksi", "referensi_invoice", "nominal", "keterangan", "timestamp")}
    status, err, resp = "SENT", None, None
    try:
        if s["hrms_mode"] == "MOCK":
            if s.get("mock_fail"):
                raise RuntimeError("Simulasi: HRMS tidak dapat dihubungi (503)")
            resp = {"success": True, "mock": True, "deduction_id": f"HRMS-{log['idempotency_key']}"}
        else:
            async with httpx.AsyncClient(timeout=15) as c:
                r = await c.post(f"{s['hrms_base_url'].rstrip('/')}/api/payroll-deductions", json=payload,
                                 headers={"Authorization": f"Bearer {s['hrms_token']}",
                                          "Idempotency-Key": log["idempotency_key"]})
                if r.status_code >= 300:
                    raise RuntimeError(f"HTTP {r.status_code}: {r.text[:200]}")
                resp = r.json() if r.headers.get("content-type", "").startswith("application/json") else {"raw": r.text[:200]}
    except Exception as exc:  # network or HRMS error → FAILED, retryable
        status, err = "FAILED", str(exc)[:300]
    upd = {"status": status, "last_error": err, "response": resp, "attempts": log["attempts"] + 1,
           "sent_at": now_iso() if status == "SENT" else None}
    await db.payroll_sync_logs.update_one({"id": log_id}, {"$set": upd})
    log.update(upd)
    if status == "SENT" and log["sumber_transaksi"] == "FINANCE":
        from routers.finance import on_installment_sent  # lazy: avoid import cycle
        await on_installment_sent(log)
    return log
