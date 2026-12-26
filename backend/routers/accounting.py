from fastapi import APIRouter, Depends, HTTPException

from lib.auth import Principal, require, require_any
from lib.common import UNIT_LABEL, UNITS, add_months, month_end, new_id, periode_now, today
from lib.db import db
from lib.export import export
from lib.hrms import get_settings
from lib.ledger import ACCOUNTS, C, D, all_accounts, cash_codes, laba_rugi, neraca, net, post, sums
from models.schemas import Asset, AssetIn, CashBook, CashIn, Dashboard, LabaRugi, Neraca, PiutangRow

router = APIRouter()


def _dep(a: dict, as_of: str) -> dict:
    total = a["harga_perolehan"] - a["nilai_residu"]
    monthly = round(total / a["umur_bulan"], 2)
    y, m = int(a["tanggal_perolehan"][:4]), int(a["tanggal_perolehan"][5:7])
    n = 0
    while n < a["umur_bulan"] and month_end(*add_months(y, m, n)) <= as_of:
        n += 1
    acc = round(min(monthly * n, total), 2)
    return {**a, "penyusutan_bulanan": monthly, "akumulasi": acc, "nilai_buku": round(a["harga_perolehan"] - acc, 2)}


# ---------- assets ----------
@router.get("/assets", response_model=list[Asset])
async def list_assets(p: Principal = Depends(require("assets.read"))):
    return [_dep(a, today()) async for a in db.assets.find({}, {"_id": 0}).sort("kode", 1)]


async def create_asset(body: AssetIn) -> dict:
    if await db.assets.find_one({"kode": body.kode}):
        raise HTTPException(409, "Kode aset sudah dipakai")
    if body.sumber == "MODAL":
        credit = "3101"
    else:
        if body.akun_kas not in await cash_codes():
            raise HTTPException(400, "Rekening kas/bank tidak dikenal")
        credit = body.akun_kas
    doc = {**body.model_dump(), "id": new_id()}
    await db.assets.insert_one(dict(doc))
    await post(body.tanggal_perolehan, body.unit, f"ASET-{body.kode}", f"Perolehan aset {body.nama}",
               [D("1501", body.harga_perolehan), C(credit, body.harga_perolehan)])
    return _dep(doc, today())


@router.post("/assets", response_model=Asset)
async def post_asset(body: AssetIn, p: Principal = Depends(require("assets.write"))):
    return await create_asset(body)


@router.patch("/assets/{aid}/kondisi", response_model=Asset)
async def asset_kondisi(aid: str, kondisi: str, p: Principal = Depends(require("assets.write"))):
    a = await db.assets.find_one_and_update({"id": aid}, {"$set": {"kondisi": kondisi}}, projection={"_id": 0}, return_document=True)
    if not a:
        raise HTTPException(404, "Aset tidak ditemukan")
    return _dep(a, today())


# ---------- reports ----------
def _unit(u: str | None) -> str | None:
    return None if not u or u == "KONSOLIDASI" else u


@router.get("/reports/laba-rugi", response_model=LabaRugi)
async def r_laba_rugi(awal: str, akhir: str, unit: str | None = None, p: Principal = Depends(require("accounting.read"))):
    return await laba_rugi(awal, akhir, _unit(unit))


@router.get("/reports/neraca", response_model=Neraca)
async def r_neraca(tanggal: str | None = None, unit: str | None = None, p: Principal = Depends(require("accounting.read"))):
    return await neraca(tanggal or today(), _unit(unit))


async def cash_book(awal: str, akhir: str, unit: str | None, akun: str | None) -> dict:
    accs = [akun] if akun else await cash_codes()
    names = await all_accounts()
    q: dict = {"akun": {"$in": accs}}
    if unit:
        q["unit"] = unit
    saldo = 0.0
    async for r in db.ledger.aggregate([{"$match": {**q, "tanggal": {"$lt": awal}}},
                                        {"$group": {"_id": None, "d": {"$sum": "$debit"}, "k": {"$sum": "$kredit"}}}]):
        saldo = r["d"] - r["k"]
    awal_saldo, lines, tm, tk = saldo, [], 0.0, 0.0
    async for l in db.ledger.find({**q, "tanggal": {"$gte": awal, "$lte": akhir}}, {"_id": 0}).sort([("tanggal", 1), ("created_at", 1)]):
        saldo += l["debit"] - l["kredit"]
        tm += l["debit"]; tk += l["kredit"]
        lines.append({"tanggal": l["tanggal"], "unit": l["unit"], "akun": names.get(l["akun"], (l["akun"],))[0], "ref": l["ref"],
                      "keterangan": l["keterangan"], "masuk": l["debit"], "keluar": l["kredit"], "saldo": round(saldo, 2)})
    return {"saldo_awal": round(awal_saldo, 2), "total_masuk": round(tm, 2), "total_keluar": round(tk, 2),
            "saldo_akhir": round(saldo, 2), "lines": lines}


@router.get("/reports/kas", response_model=CashBook)
async def r_kas(awal: str, akhir: str, unit: str | None = None, akun: str | None = None, p: Principal = Depends(require("accounting.read"))):
    return await cash_book(awal, akhir, _unit(unit), akun)


@router.post("/cash", response_model=CashBook)
async def cash_entry(body: CashIn, p: Principal = Depends(require("accounting.write"))):
    if body.akun not in await cash_codes():
        raise HTTPException(400, "Rekening kas/bank tidak dikenal")
    if body.kategori == "BEBAN_OPERASIONAL":
        akun_beban = body.akun_beban if body.akun_beban in {"6101", "6102", "6103", "6104", "6105"} else "6101"
        lines = [D(akun_beban, body.nominal), C(body.akun, body.nominal)]
    else:
        lines = [D(body.akun, body.nominal), C("3101", body.nominal)]
    await post(today(), body.unit, f"KAS-{new_id()[:8]}", body.keterangan, lines)
    return await cash_book(today(), today(), body.unit, None)


async def piutang(tanggal: str, unit: str | None) -> list[dict]:
    q: dict = {"akun": {"$in": ["1201", "1202", "1203", "1204", "1205"]}, "tanggal": {"$lte": tanggal}}
    if unit:
        q["unit"] = unit
    rows = []
    async for r in db.ledger.aggregate([
        {"$match": q},
        {"$group": {"_id": {"akun": "$akun", "party": "$party"}, "nama": {"$first": "$party_name"},
                    "d": {"$sum": "$debit"}, "k": {"$sum": "$kredit"}}},
        {"$sort": {"_id.akun": 1, "nama": 1}},
    ]):
        rows.append({"akun": r["_id"]["akun"], "jenis": ACCOUNTS[r["_id"]["akun"]][0], "party": r["_id"]["party"] or "-",
                     "nama": r["nama"] or "-", "debit": round(r["d"], 2), "kredit": round(r["k"], 2), "saldo": round(r["d"] - r["k"], 2)})
    return rows


@router.get("/reports/piutang", response_model=list[PiutangRow])
async def r_piutang(tanggal: str | None = None, unit: str | None = None, p: Principal = Depends(require("accounting.read"))):
    return await piutang(tanggal or today(), _unit(unit))


@router.get("/reports/{name}/export")
async def r_export(name: str, format: str = "xlsx", awal: str | None = None, akhir: str | None = None,
                   tanggal: str | None = None, unit: str | None = None, p: Principal = Depends(require("accounting.read"))):
    u = _unit(unit)
    ul = UNIT_LABEL.get(u or "", "Konsolidasi")
    if name == "laba-rugi":
        r = await laba_rugi(awal, akhir, u)
        rows = [["PENDAPATAN", ""]] + [[f"  {x['nama']}", x["nilai"]] for x in r["pendapatan"]] + [["Total Pendapatan", r["total_pendapatan"]]]
        rows += [["HARGA POKOK PENJUALAN", ""]] + [[f"  {x['nama']}", x["nilai"]] for x in r["hpp"]] + [["Total HPP", r["total_hpp"]], ["LABA KOTOR", r["laba_kotor"]]]
        rows += [["BEBAN OPERASIONAL", ""]] + [[f"  {x['nama']}", x["nilai"]] for x in r["beban"]] + [["Total Beban", r["total_beban"]]]
        rows += [["LABA BERSIH", r["laba_bersih"]], ["Margin Laba Bersih (%)", f"{r['margin_persen']}%"]]
        return export(format, f"laba-rugi-{awal}-{akhir}", f"Laporan Laba Rugi — {ul}", f"Periode {awal} s/d {akhir}", ["Keterangan", "Nilai"], rows, {1})
    if name == "neraca":
        t = tanggal or today()
        r = await neraca(t, u)
        rows = [["AKTIVA", ""]] + [[f"  {x['nama']}", x["nilai"]] for x in r["aktiva"]] + [["TOTAL AKTIVA", r["total_aktiva"]]]
        rows += [["KEWAJIBAN", ""]] + [[f"  {x['nama']}", x["nilai"]] for x in r["kewajiban"]]
        rows += [["EKUITAS", ""]] + [[f"  {x['nama']}", x["nilai"]] for x in r["ekuitas"]] + [["TOTAL PASIVA", r["total_pasiva"]],
                                                                                             ["Status", "SEIMBANG" if r["balanced"] else "TIDAK SEIMBANG"]]
        return export(format, f"neraca-{t}", f"Neraca — {ul}", f"Per tanggal {t}", ["Pos", "Nilai"], rows, {1})
    if name == "kas":
        r = await cash_book(awal, akhir, u, None)
        rows = [[l["tanggal"], UNIT_LABEL[l["unit"]], l["akun"], l["ref"], l["keterangan"], l["masuk"], l["keluar"], l["saldo"]] for l in r["lines"]]
        return export(format, f"buku-kas-{awal}-{akhir}", f"Buku Kas — {ul}", f"Periode {awal} s/d {akhir} · Saldo awal {r['saldo_awal']:,.0f}".replace(",", "."),
                      ["Tanggal", "Unit", "Akun", "Ref", "Keterangan", "Masuk", "Keluar", "Saldo"], rows, {5, 6, 7})
    if name == "piutang":
        t = tanggal or today()
        rows = [[r["jenis"], r["party"], r["nama"], r["debit"], r["kredit"], r["saldo"]] for r in await piutang(t, u)]
        return export(format, f"piutang-{t}", f"Kartu Piutang — {ul}", f"Per tanggal {t}", ["Jenis", "ID", "Nama", "Debit", "Kredit", "Saldo"], rows, {3, 4, 5})
    raise HTTPException(404, "Laporan tidak dikenal")


@router.get("/catering/invoices/{iid}/export")
async def invoice_export(iid: str, format: str = "pdf", p: Principal = Depends(require("katering.read"))):
    inv = await db.catering_invoices.find_one({"id": iid}, {"_id": 0})
    if not inv:
        raise HTTPException(404, "Invoice tidak ditemukan")
    orders = await db.catering_orders.find({"id": {"$in": inv.get("order_ids", [])}}, {"_id": 0}).sort("tanggal", 1).to_list(1000)
    rows = [[o["tanggal"], o["paket_nama"], o["porsi"], o["harga"], o["total"]] for o in orders]
    rows.append(["", "TOTAL TAGIHAN", inv["jumlah_porsi"], "", inv["total"]])
    sub = f"{inv['customer_nama']} · {inv['unit']} {inv['kelas']} · Periode {inv['periode_awal']} s/d {inv['periode_akhir']} · Status {inv['status']}"
    return export(format, inv["no"], f"Invoice Katering {inv['no']}", sub, ["Tanggal", "Paket", "Porsi", "Harga", "Subtotal"], rows, {3, 4})


@router.get("/sales/export")
async def sales_export(awal: str, akhir: str, format: str = "xlsx", p: Principal = Depends(require("mart.read"))):
    rows = [[s["no_invoice"], s["tanggal"], s["waktu"], s["kasir"], s["shift"], s["metode"], s.get("nama_member") or "-", s["total"]]
            async for s in db.sales.find({"tanggal": {"$gte": awal, "$lte": akhir}}, {"_id": 0}).sort("created_at", 1)]
    return export(format, f"penjualan-{awal}-{akhir}", "Rekap Penjualan THI Mart", f"Periode {awal} s/d {akhir}",
                  ["No. Invoice", "Tanggal", "Jam", "Kasir", "Shift", "Metode", "Member", "Total"], rows, {7})


# ---------- dashboard ----------
@router.get("/dashboard", response_model=Dashboard)
async def dashboard(p: Principal = Depends(require("dashboard.view"))):
    per = periode_now()
    y, m = int(per[:4]), int(per[5:7])
    lr = await laba_rugi(f"{per}-01", month_end(y, m))
    allb = await sums(None, today())
    logs = {"PENDING": 0.0, "SENT": 0.0, "FAILED": 0.0}
    async for r in db.payroll_sync_logs.aggregate([{"$match": {"lunas": False}}, {"$group": {"_id": "$status", "t": {"$sum": "$nominal"}}}]):
        logs[r["_id"]] = r["t"]
    chart = []
    for i in range(5, -1, -1):
        yy, mm = add_months(y, m, -i)
        r = await laba_rugi(f"{yy:04d}-{mm:02d}-01", month_end(yy, mm))
        pu = {x["unit"]: x["pendapatan"] for x in r["per_unit"]}
        chart.append({"bulan": f"{yy:04d}-{mm:02d}", "mart": pu.get("MART", 0), "katering": pu.get("KATERING", 0),
                      "finance": pu.get("FINANCE", 0), "klub": sum(pu.get(u, 0) for u in ("BIMBEL", "PANAHAN", "FUTSAL")),
                      "laba": r["laba_bersih"]})
    low = 0
    async for pr in db.products.find({}, {"_id": 0, "stok": 1, "stok_min": 1}):
        low += 1 if pr["stok"] <= pr["stok_min"] else 0
    return {"periode": per, "omzet_bulan_ini": lr["total_pendapatan"], "laba_bersih_bulan_ini": lr["laba_bersih"],
            "saldo_kas": sum(net(allb, c) for c in await cash_codes()), "piutang_pending": logs["PENDING"],
            "piutang_terkirim": logs["SENT"], "piutang_gagal": logs["FAILED"],
            "nilai_inventori": net(allb, "1301") + net(allb, "1302"),
            "pembiayaan_aktif": await db.financings.count_documents({"status": {"$in": ["Disetujui", "Berjalan"]}}),
            "pembiayaan_outstanding": net(allb, "1203"), "stok_menipis": low, "chart": chart, "unit_bulan_ini": lr["per_unit"]}


_ = (UNITS, get_settings, require_any)
