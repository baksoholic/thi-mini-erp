from fastapi import APIRouter, Depends, HTTPException

from lib.auth import Principal, get_principal, require, require_any
from lib.common import add_months, new_id, next_no, periode_now, today
from lib.db import db
from lib.hrms import create_deduction, push_log
from lib.ledger import C, D, cash_codes, post
from models.schemas import ApproveFinancingIn, Financing, FinancingIn, ProcessResult

router = APIRouter()


def calc(body: FinancingIn) -> dict:
    margin_rp = round(body.harga_pokok * body.margin_nilai / 100, 2) if body.margin_tipe == "PERSEN" else body.margin_nilai
    total = round(body.harga_pokok + margin_rp, 2)
    if body.dp >= total:
        raise HTTPException(400, "Uang muka tidak boleh melebihi total pembiayaan")
    pokok = round(total - body.dp, 2)
    return {"margin_rp": margin_rp, "total": total, "pokok_dibiayai": pokok, "angsuran": round(pokok / body.tenor, 2)}


async def create_financing(body: FinancingIn, nip: str, tanggal: str | None = None) -> dict:
    emp = await db.employees.find_one({"nip": nip}, {"_id": 0})
    if not emp:
        raise HTTPException(404, "Pegawai tidak ditemukan")
    tanggal = tanggal or today()
    doc = {"id": new_id(), "no": await next_no("PB", tanggal), "nip": nip, "nama": emp["nama"], "unit_kerja": emp["unit_kerja"],
           **body.model_dump(exclude={"nip"}), **calc(body), "status": "Pengajuan", "tanggal_pengajuan": tanggal,
           "tanggal_disetujui": None, "schedule": []}
    await db.financings.insert_one(dict(doc))
    return doc


async def approve(fid: str, tanggal: str | None = None, akun_pencairan: str = "1102", akun_dp: str = "1101") -> dict:
    f = await db.financings.find_one({"id": fid}, {"_id": 0})
    if not f or f["status"] != "Pengajuan":
        raise HTTPException(400, "Hanya pengajuan berstatus 'Pengajuan' yang dapat disetujui")
    codes = await cash_codes()
    if akun_pencairan not in codes:
        raise HTTPException(400, "Rekening pencairan/pembelian tidak dikenal")
    if f.get("dp", 0) > 0 and akun_dp not in codes:
        raise HTTPException(400, "Rekening penerimaan DP tidak dikenal")
    tanggal = tanggal or today()
    y, m = int(tanggal[:4]), int(tanggal[5:7])
    margin_part = round(f["margin_rp"] / f["tenor"], 2)
    schedule, acc = [], 0.0
    for i in range(1, f["tenor"] + 1):
        yy, mm = add_months(y, m, i)
        nominal = f["angsuran"] if i < f["tenor"] else round(f["pokok_dibiayai"] - acc, 2)
        acc += nominal
        schedule.append({"ke": i, "jatuh_tempo": f"{yy:04d}-{mm:02d}-25", "nominal": nominal,
                         "margin_part": margin_part, "status": "BELUM", "log_id": None})
    # Murabahah: buy goods (chosen account), DP received (chosen account), receivable for the rest, margin deferred.
    await post(tanggal, "FINANCE", f["no"], f"Pencairan pembiayaan {f['barang']} - {f['nama']}", [
        D("1203", f["pokok_dibiayai"], f["nip"], f["nama"]), D(akun_dp, f["dp"]), C(akun_pencairan, f["harga_pokok"]),
        C("2201", f["margin_rp"]),
    ])
    await db.financings.update_one(
        {"id": fid},
        {"$set": {"status": "Disetujui", "tanggal_disetujui": tanggal, "schedule": schedule,
                  "akun_pencairan": akun_pencairan, "akun_dp": akun_dp if f.get("dp", 0) > 0 else None}},
    )
    return {**f, "status": "Disetujui", "tanggal_disetujui": tanggal, "schedule": schedule}


async def on_installment_sent(log: dict) -> None:
    key = log["idempotency_key"]  # FIN-{no}-{ke}
    no, ke = key[4:].rsplit("-", 1)
    f = await db.financings.find_one({"no": no}, {"_id": 0})
    if not f:
        return
    inst = next((s for s in f["schedule"] if s["ke"] == int(ke)), None)
    if not inst or inst["status"] != "BELUM":
        return
    tanggal = log["timestamp"][:10]
    await post(tanggal, "FINANCE", log["referensi_invoice"], f"Angsuran ke-{ke} {f['no']} via potong gaji", [
        D("1201", inst["nominal"], f["nip"], f["nama"]), C("1203", inst["nominal"], f["nip"], f["nama"]),
        D("2201", inst["margin_part"]), C("4301", inst["margin_part"]),
    ])
    for s in f["schedule"]:
        if s["ke"] == int(ke):
            s["status"], s["log_id"] = "DIPOTONG", log["id"]
    status = "Lunas" if all(s["status"] != "BELUM" for s in f["schedule"]) else "Berjalan"
    await db.financings.update_one({"id": f["id"]}, {"$set": {"schedule": f["schedule"], "status": status}})


async def process_month(until_date: str | None = None, backdate: bool = False) -> dict:
    """Send every unpaid installment due up to the end of this month (or until_date) to HRMS."""
    until_date = until_date or f"{periode_now()}-31"
    res = {"diproses": 0, "terkirim": 0, "gagal": 0, "total_nominal": 0.0}
    async for f in db.financings.find({"status": {"$in": ["Disetujui", "Berjalan"]}}, {"_id": 0}):
        for s in f["schedule"]:
            if s["status"] != "BELUM" or s["jatuh_tempo"] > until_date:
                continue
            key = f"FIN-{f['no']}-{s['ke']}"
            existing = await db.payroll_sync_logs.find_one({"idempotency_key": key}, {"_id": 0})
            if existing:
                log = await push_log(existing["id"])
            else:
                log = await create_deduction(
                    idempotency_key=key, nip=f["nip"], nama=f["nama"], sumber="FINANCE",
                    referensi=f"{f['no']}/{s['ke']}", nominal=s["nominal"],
                    keterangan=f"Angsuran ke-{s['ke']}/{f['tenor']} {f['barang']}",
                    periode=s["jatuh_tempo"][:7] if backdate else None,
                    timestamp=f"{s['jatuh_tempo']}T08:00:00+07:00" if backdate else None)
            res["diproses"] += 1
            res["terkirim" if log["status"] == "SENT" else "gagal"] += 1
            res["total_nominal"] += s["nominal"]
    return res


@router.get("/financings", response_model=list[Financing])
async def list_financings(p: Principal = Depends(require("finance.read"))):
    return await db.financings.find({}, {"_id": 0}).sort("tanggal_pengajuan", -1).to_list(1000)


@router.post("/financings", response_model=Financing)
async def post_financing(body: FinancingIn, p: Principal = Depends(require_any("finance.write", "portal.use"))):
    nip = body.nip if p.can("finance.write") else p.nip  # pegawai can only apply for themselves
    if not nip:
        raise HTTPException(400, "Pegawai wajib dipilih")
    return await create_financing(body, nip)


@router.post("/financings/{fid}/approve", response_model=Financing)
async def approve_financing(fid: str, body: ApproveFinancingIn | None = None, p: Principal = Depends(require("finance.approve"))):
    b = body or ApproveFinancingIn()
    return await approve(fid, akun_pencairan=b.akun_pencairan, akun_dp=b.akun_dp)


@router.post("/financings/{fid}/reject", response_model=Financing)
async def reject_financing(fid: str, p: Principal = Depends(require("finance.approve"))):
    f = await db.financings.find_one_and_update({"id": fid, "status": "Pengajuan"}, {"$set": {"status": "Ditolak"}},
                                                projection={"_id": 0}, return_document=True)
    if not f:
        raise HTTPException(400, "Pengajuan tidak dapat ditolak")
    return f


@router.post("/financings/process-month", response_model=ProcessResult)
async def process(p: Principal = Depends(require("finance.write"))):
    return await process_month()


@router.post("/financings/simulate")
async def simulate(body: FinancingIn, p: Principal = Depends(get_principal)):
    return calc(body)
