from fastapi import APIRouter, Depends, HTTPException

from lib.auth import Principal, require, require_any
from lib.common import new_id, next_no, now_iso, today
from lib.db import db
from lib.hrms import create_deduction, remaining_limit
from lib.ledger import C, D, cash_codes, post
from models.schemas import (Expense, ExpenseIn, Invoice, InvoiceGenIn, KatRekapRow, KitchenItem, KitchenItemIn,
                            KitchenMove, KitchenMoveIn, KitchenOpnameIn, Order, OrderIn, Package, PackageIn, PayIn,
                            StatusIn, Student, StudentIn)

router = APIRouter()
ORDER_FLOW = ["DIPESAN", "TERVALIDASI", "TERKIRIM"]


# ---------- students ----------
@router.get("/students", response_model=list[Student])
async def list_students(p: Principal = Depends(require("katering.read"))):
    return await db.students.find({}, {"_id": 0}).sort([("unit", 1), ("kelas", 1), ("nama", 1)]).to_list(5000)


@router.post("/students", response_model=Student)
async def create_student(body: StudentIn, p: Principal = Depends(require("katering.write"))):
    if await db.students.find_one({"nis": body.nis}):
        raise HTTPException(409, "NIS sudah terdaftar")
    doc = {**body.model_dump(), "id": new_id()}
    await db.students.insert_one(dict(doc))
    return doc


@router.put("/students/{sid}", response_model=Student)
async def update_student(sid: str, body: StudentIn, p: Principal = Depends(require("katering.write"))):
    res = await db.students.find_one_and_update({"id": sid}, {"$set": body.model_dump()}, projection={"_id": 0}, return_document=True)
    if not res:
        raise HTTPException(404, "Siswa tidak ditemukan")
    return res


@router.delete("/students/{sid}")
async def delete_student(sid: str, p: Principal = Depends(require("katering.write"))):
    s = await db.students.find_one({"id": sid}, {"_id": 0})
    if not s:
        raise HTTPException(404, "Siswa tidak ditemukan")
    if await db.catering_orders.find_one({"customer_id": sid}):
        raise HTTPException(400, "Siswa sudah memiliki riwayat pesanan sehingga tidak dapat dihapus")
    await db.students.delete_one({"id": sid})
    return {"ok": True}


# ---------- packages ----------
@router.get("/catering/packages", response_model=list[Package])
async def list_packages(p: Principal = Depends(require_any("katering.read", "portal.use"))):
    return await db.catering_packages.find({}, {"_id": 0}).sort([("kategori", 1), ("harga", 1)]).to_list(500)


@router.post("/catering/packages", response_model=Package)
async def create_package(body: PackageIn, p: Principal = Depends(require("katering.write"))):
    doc = {**body.model_dump(), "id": new_id()}
    await db.catering_packages.insert_one(dict(doc))
    return doc


@router.put("/catering/packages/{pid}", response_model=Package)
async def update_package(pid: str, body: PackageIn, p: Principal = Depends(require("katering.write"))):
    res = await db.catering_packages.find_one_and_update({"id": pid}, {"$set": body.model_dump()}, projection={"_id": 0}, return_document=True)
    if not res:
        raise HTTPException(404, "Paket tidak ditemukan")
    return res


@router.delete("/catering/packages/{pid}")
async def delete_package(pid: str, p: Principal = Depends(require("katering.write"))):
    pkg = await db.catering_packages.find_one({"id": pid}, {"_id": 0})
    if not pkg:
        raise HTTPException(404, "Paket tidak ditemukan")
    if await db.catering_orders.find_one({"package_id": pid}):
        raise HTTPException(400, "Paket sudah dipakai di pesanan sehingga tidak dapat dihapus")
    await db.catering_packages.delete_one({"id": pid})
    return {"ok": True}


# ---------- orders ----------
async def create_order(body: OrderIn, check_limit: bool = True) -> dict:
    pkg = await db.catering_packages.find_one({"id": body.package_id}, {"_id": 0})
    if not pkg:
        raise HTTPException(404, "Paket tidak ditemukan")
    if pkg["kategori"] == "PEGAWAI":
        if body.customer_id.startswith("UNIT:"):
            unit = body.customer_id[5:].strip()
            if not unit:
                raise HTTPException(400, "Unit tidak boleh kosong")
            nama, kelas = f"Unit {unit}", ""
            body = body.model_copy(update={"customer_id": unit})
        else:
            c = await db.employees.find_one({"nip": body.customer_id}, {"_id": 0})
            if c:
                nama, unit, kelas = f"Unit {c['unit_kerja']}", c["unit_kerja"], ""
            else:
                unit = body.customer_id.strip()
                if not unit:
                    raise HTTPException(404, "Unit tidak ditemukan")
                nama, kelas = f"Unit {unit}", ""
        if body.metode in ("TAGIHAN", "POTONG_GAJI"):  # katering pegawai ditagihkan ke lembaga (Unit Pendidikan)
            body = body.model_copy(update={"metode": "TAGIHAN_LEMBAGA"})
    else:
        c = await db.students.find_one({"id": body.customer_id}, {"_id": 0})
        if not c:
            raise HTTPException(404, "Siswa tidak ditemukan")
        nama, unit, kelas = c["nama"], c["unit"], c["kelas"]
        if body.metode in ("POTONG_GAJI", "TAGIHAN_LEMBAGA"):
            raise HTTPException(400, "Siswa gunakan Tagihan Bulanan / Tunai / Transfer")
    harga = body.harga if body.harga is not None else pkg["harga"]
    total = round(harga * body.porsi, 2)
    if check_limit and body.metode == "POTONG_GAJI":
        sisa = await remaining_limit(body.customer_id)
        if total > sisa:
            raise HTTPException(400, f"Sisa limit potong gaji tidak cukup (sisa Rp {sisa:,.0f})".replace(",", "."))
    doc = {"id": new_id(), "tanggal": body.tanggal, "package_id": pkg["id"], "paket_nama": pkg["nama"],
           "kategori": pkg["kategori"], "customer_id": body.customer_id, "customer_nama": nama, "unit": unit,
           "kelas": kelas, "porsi": body.porsi, "harga": harga, "total": total, "status": "DIPESAN",
           "metode": body.metode, "billed": False, "invoice_id": None, "created_at": now_iso()}
    await db.catering_orders.insert_one(dict(doc))
    return doc


async def set_order_status(oid: str, status: str) -> dict:
    o = await db.catering_orders.find_one({"id": oid}, {"_id": 0})
    if not o:
        raise HTTPException(404, "Pesanan tidak ditemukan")
    if status not in ORDER_FLOW or ORDER_FLOW.index(status) <= ORDER_FLOW.index(o["status"]):
        raise HTTPException(400, "Status hanya dapat maju: DIPESAN → TERVALIDASI → TERKIRIM")
    if status == "TERKIRIM":
        acc = {"TUNAI": "1101", "TRANSFER": "1102", "POTONG_GAJI": "1201", "TAGIHAN": "1202", "TAGIHAN_LEMBAGA": "1205"}[o["metode"]]
        party = (o["unit"], f"Lembaga {o['unit']}") if acc == "1205" else (o["customer_id"], o["customer_nama"]) if acc in ("1201", "1202") else (None, None)
        await post(o["tanggal"], "KATERING", f"KAT-{o['id'][:8]}", f"Katering {o['paket_nama']} - {o['customer_nama']}",
                   [D(acc, o["total"], *party), C("4201", o["total"])])
        if o["metode"] in ("TUNAI", "TRANSFER"):
            await db.catering_orders.update_one({"id": oid}, {"$set": {"billed": True}})
            o["billed"] = True
    await db.catering_orders.update_one({"id": oid}, {"$set": {"status": status}})
    return {**o, "status": status}


@router.get("/catering/orders", response_model=list[Order])
async def list_orders(tanggal: str | None = None, kategori: str | None = None, p: Principal = Depends(require("katering.read"))):
    q: dict = {}
    if tanggal:
        q["tanggal"] = tanggal
    if kategori:
        q["kategori"] = kategori
    return await db.catering_orders.find(q, {"_id": 0}).sort([("tanggal", -1), ("created_at", -1)]).to_list(500)


@router.post("/catering/orders", response_model=Order)
async def post_order(body: OrderIn, p: Principal = Depends(require("katering.write"))):
    return await create_order(body)


@router.patch("/catering/orders/{oid}/status", response_model=Order)
async def patch_order(oid: str, body: StatusIn, p: Principal = Depends(require("katering.write"))):
    return await set_order_status(oid, body.status)


@router.get("/catering/rekap", response_model=list[KatRekapRow])
async def rekap(awal: str, akhir: str, group: str = "unit", p: Principal = Depends(require("katering.read"))):
    key = {"unit": "$unit", "kelas": {"$concat": ["$unit", " · ", "$kelas"]}, "pegawai": "$customer_nama"}.get(group, "$unit")
    match = {"tanggal": {"$gte": awal, "$lte": akhir}}
    if group == "pegawai":
        match["kategori"] = "PEGAWAI"
    if group == "kelas":
        match["kategori"] = "SISWA"
    rows = []
    async for r in db.catering_orders.aggregate([
        {"$match": match},
        {"$group": {"_id": key, "porsi": {"$sum": "$porsi"}, "total": {"$sum": "$total"}, "order": {"$sum": 1}}},
        {"$sort": {"_id": 1}},
    ]):
        rows.append({"grup": r["_id"] or "-", "porsi": r["porsi"], "total": r["total"], "order": r["order"]})
    return rows


# ---------- invoices ----------
@router.post("/catering/invoices/generate", response_model=list[Invoice])
async def generate_invoices(body: InvoiceGenIn, p: Principal = Depends(require("katering.write"))):
    return await gen_invoices(body)


async def gen_invoices(body: InvoiceGenIn, tanggal: str | None = None) -> list[dict]:
    metode = "TAGIHAN_LEMBAGA" if body.kategori == "PEGAWAI" else "TAGIHAN"
    q = {"kategori": body.kategori, "metode": metode, "billed": False, "status": "TERKIRIM",
         "tanggal": {"$gte": body.periode_awal, "$lte": body.periode_akhir}}
    groups: dict = {}
    async for o in db.catering_orders.find(q, {"_id": 0}):
        groups.setdefault(o["unit"] if body.kategori == "PEGAWAI" else o["customer_id"], []).append(o)
    out = []
    for cid, orders in groups.items():
        lembaga = body.kategori == "PEGAWAI"
        no = await next_no("INV-KAT", tanggal)
        inv = {"id": new_id(), "no": no, "periode_awal": body.periode_awal, "periode_akhir": body.periode_akhir,
               "kategori": body.kategori, "customer_id": cid,
               "customer_nama": f"Lembaga {cid}" if lembaga else orders[0]["customer_nama"],
               "unit": orders[0]["unit"], "kelas": orders[0]["kelas"], "jumlah_porsi": sum(o["porsi"] for o in orders),
               "total": round(sum(o["total"] for o in orders), 2), "status": "BELUM_DIBAYAR",
               "order_count": len(orders), "created_at": now_iso(), "order_ids": [o["id"] for o in orders]}
        await db.catering_invoices.insert_one(dict(inv))
        await db.catering_orders.update_many({"id": {"$in": inv["order_ids"]}}, {"$set": {"billed": True, "invoice_id": inv["id"]}})
        out.append(inv)
    return out


@router.get("/catering/invoices", response_model=list[Invoice])
async def list_invoices(p: Principal = Depends(require("katering.read"))):
    return await db.catering_invoices.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)


async def push_invoice(iid: str, periode: str | None = None, send: bool = True) -> dict:
    inv = await db.catering_invoices.find_one({"id": iid}, {"_id": 0})
    if not inv or inv["kategori"] != "PEGAWAI" or inv["status"] != "BELUM_DIBAYAR" or not await db.employees.find_one({"nip": inv["customer_id"]}):
        raise HTTPException(400, "Invoice tidak dapat di-push ke HRMS (tagihan lembaga dibayar via transfer)")
    log = await create_deduction(idempotency_key=f"KAT-{inv['no']}", nip=inv["customer_id"], nama=inv["customer_nama"],
                                 sumber="KATERING", referensi=inv["no"], nominal=inv["total"],
                                 keterangan=f"Katering {inv['periode_awal']} s/d {inv['periode_akhir']}",
                                 periode=periode, send=send)
    await db.catering_invoices.update_one({"id": iid}, {"$set": {"status": "POTONG_GAJI", "log_id": log["id"]}})
    return {**inv, "status": "POTONG_GAJI"}


@router.post("/catering/invoices/{iid}/push", response_model=Invoice)
async def push_inv(iid: str, p: Principal = Depends(require("katering.write"))):
    return await push_invoice(iid)


@router.post("/catering/invoices/{iid}/pay", response_model=Invoice)
async def pay_invoice(iid: str, body: PayIn, p: Principal = Depends(require("katering.write"))):
    inv = await db.catering_invoices.find_one({"id": iid}, {"_id": 0})
    if not inv or inv["status"] != "BELUM_DIBAYAR":
        raise HTTPException(400, "Invoice tidak dapat ditandai lunas")
    if body.akun not in await cash_codes():
        raise HTTPException(400, "Rekening kas/bank tidak dikenal")
    piutang = "1202" if inv["kategori"] == "SISWA" else "1205"
    if inv["kategori"] == "PEGAWAI" and await db.employees.find_one({"nip": inv["customer_id"]}):
        piutang = "1201"  # invoice lama per pegawai
    await post(today(), "KATERING", inv["no"], f"Pelunasan tagihan katering {inv['customer_nama']}",
               [D(body.akun, inv["total"]), C(piutang, inv["total"], inv["customer_id"], inv["customer_nama"])])
    await db.catering_invoices.update_one({"id": iid}, {"$set": {"status": "LUNAS"}})
    return {**inv, "status": "LUNAS"}


# ---------- kitchen logistics ----------
@router.get("/kitchen/items", response_model=list[KitchenItem])
async def list_items(p: Principal = Depends(require("katering.read"))):
    return await db.kitchen_items.find({}, {"_id": 0}).sort([("kategori", 1), ("nama", 1)]).to_list(1000)


@router.post("/kitchen/items", response_model=KitchenItem)
async def create_item(body: KitchenItemIn, p: Principal = Depends(require("katering.write"))):
    doc = {**body.model_dump(), "id": new_id(), "stok": 0}
    await db.kitchen_items.insert_one(dict(doc))
    return doc


@router.put("/kitchen/items/{iid}", response_model=KitchenItem)
async def update_item(iid: str, body: KitchenItemIn, p: Principal = Depends(require("katering.write"))):
    res = await db.kitchen_items.find_one_and_update(
        {"id": iid},
        {"$set": {"nama": body.nama, "kategori": body.kategori, "satuan": body.satuan}},
        projection={"_id": 0},
        return_document=True,
    )
    if not res:
        raise HTTPException(404, "Bahan tidak ditemukan")
    return res


@router.delete("/kitchen/items/{iid}")
async def delete_item(iid: str, p: Principal = Depends(require("katering.write"))):
    it = await db.kitchen_items.find_one({"id": iid}, {"_id": 0})
    if not it:
        raise HTTPException(404, "Bahan tidak ditemukan")
    if await db.kitchen_moves.find_one({"item_id": iid}):
        raise HTTPException(400, "Bahan sudah memiliki riwayat logistik sehingga tidak dapat dihapus")
    await db.kitchen_items.delete_one({"id": iid})
    return {"ok": True}


async def kitchen_move(body: KitchenMoveIn, tanggal: str | None = None) -> dict:
    it = await db.kitchen_items.find_one({"id": body.item_id}, {"_id": 0})
    if not it:
        raise HTTPException(404, "Bahan tidak ditemukan")
    tanggal = tanggal or today()
    mid = new_id()
    if body.tipe == "BELI":
        if body.akun not in await cash_codes():
            raise HTTPException(400, "Rekening kas/bank tidak dikenal")
        harga = body.harga if body.harga is not None else it["harga_rata"]
        nilai = round(harga * body.qty, 2)
        stok = it["stok"] + body.qty
        avg = round((it["stok"] * it["harga_rata"] + nilai) / stok, 2)
        await db.kitchen_items.update_one({"id": it["id"]}, {"$set": {"stok": round(stok, 3), "harga_rata": avg}})
        await post(tanggal, "KATERING", f"BELIDAPUR-{mid[:8]}", f"Belanja bahan {it['nama']}", [D("1302", nilai), C(body.akun, nilai)])
    else:
        if body.qty > it["stok"] + 1e-9:
            raise HTTPException(400, f"Stok {it['nama']} tidak mencukupi")
        harga = it["harga_rata"]
        nilai = round(harga * body.qty, 2)
        await db.kitchen_items.update_one({"id": it["id"]}, {"$set": {"stok": round(it["stok"] - body.qty, 3)}})
        await post(tanggal, "KATERING", f"PAKAI-{mid[:8]}", f"Pemakaian bahan {it['nama']}", [D("5201", nilai), C("1302", nilai)])
    doc = {"id": mid, "item_id": it["id"], "item_nama": it["nama"], "tipe": body.tipe, "qty": body.qty,
           "satuan": it.get("satuan", ""), "harga": harga,
           "nilai": nilai, "tanggal": tanggal, "keterangan": body.keterangan}
    await db.kitchen_moves.insert_one(dict(doc))
    return doc


@router.post("/kitchen/moves", response_model=KitchenMove)
async def post_kitchen_move(body: KitchenMoveIn, p: Principal = Depends(require("katering.write"))):
    return await kitchen_move(body)


@router.get("/kitchen/moves", response_model=list[KitchenMove])
async def list_kitchen_moves(p: Principal = Depends(require("katering.read"))):
    return await db.kitchen_moves.find({}, {"_id": 0}).sort([("tanggal", -1), ("_id", -1)]).to_list(300)


@router.post("/kitchen/opname", response_model=list[KitchenMove])
async def kitchen_opname(body: KitchenOpnameIn, p: Principal = Depends(require("katering.write"))):
    out = []
    for o in body.items:
        it = await db.kitchen_items.find_one({"id": o.item_id}, {"_id": 0})
        if not it or abs(it["stok"] - o.stok_fisik) < 1e-9:
            continue
        diff = round(o.stok_fisik - it["stok"], 3)
        nilai = round(abs(diff) * it["harga_rata"], 2)
        lines = [D("5201", nilai), C("1302", nilai)] if diff < 0 else [D("1302", nilai), C("5201", nilai)]
        mid = new_id()
        await post(today(), "KATERING", f"OPNAMEDAPUR-{mid[:8]}", f"Selisih opname {it['nama']} ({diff:+})", lines)
        await db.kitchen_items.update_one({"id": it["id"]}, {"$set": {"stok": o.stok_fisik}})
        doc = {"id": mid, "item_id": it["id"], "item_nama": it["nama"], "tipe": "OPNAME", "qty": diff,
               "harga": it["harga_rata"], "nilai": nilai, "tanggal": today(), "keterangan": "Stock opname bulanan"}
        await db.kitchen_moves.insert_one(dict(doc))
        out.append(doc)
    return out


async def kitchen_expense(body: ExpenseIn, tanggal: str | None = None) -> dict:
    if body.akun not in await cash_codes():
        raise HTTPException(400, "Rekening kas/bank tidak dikenal")
    allowed_beban = {"6101", "6102", "6103", "6104", "6105"}
    akun_beban = body.akun_beban if body.akun_beban in allowed_beban else "6101"
    tanggal = tanggal or today()
    doc = {**body.model_dump(), "akun_beban": akun_beban, "id": new_id(), "tanggal": tanggal}
    debit_acc = "5202" if body.langsung else akun_beban
    await post(tanggal, "KATERING", f"BIAYA-{doc['id'][:8]}", f"{body.kategori}: {body.keterangan}",
               [D(debit_acc, body.nominal), C(body.akun, body.nominal)])
    await db.kitchen_expenses.insert_one(dict(doc))
    return doc


@router.post("/kitchen/expenses", response_model=Expense)
async def post_expense(body: ExpenseIn, p: Principal = Depends(require("katering.write"))):
    return await kitchen_expense(body)


@router.get("/kitchen/expenses", response_model=list[Expense])
async def list_expenses(p: Principal = Depends(require("katering.read"))):
    return await db.kitchen_expenses.find({}, {"_id": 0}).sort("tanggal", -1).to_list(300)
