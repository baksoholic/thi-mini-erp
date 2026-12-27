from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException

from lib.auth import Principal, require, require_any
from lib.common import new_id, now, now_iso, today
from lib.db import db
from lib.hrms import create_deduction, get_settings, remaining_limit
from lib.ledger import ACCOUNTS, C, D, cash_codes, post
from lib.receipt_mail import queue_receipt, resend_suffix, send_receipt
from models.schemas import (MartExpense, MartExpenseIn, OpnameIn, Product, ProductIn, RecapRow, Sale, SaleIn, StockMove, StockMoveIn)

router = APIRouter()


@router.get("/products", response_model=list[Product])
async def list_products(p: Principal = Depends(require_any("mart.read", "inventory.read"))):
    return await db.products.find({}, {"_id": 0}).sort("nama", 1).to_list(2000)


@router.post("/products", response_model=Product)
async def create_product(body: ProductIn, p: Principal = Depends(require("inventory.write"))):
    if await db.products.find_one({"kode": body.kode}):
        raise HTTPException(409, "Kode/barcode sudah dipakai")
    doc = {**body.model_dump(), "id": new_id(), "stok": 0}
    await db.products.insert_one(dict(doc))
    return doc


@router.put("/products/{pid}", response_model=Product)
async def update_product(pid: str, body: ProductIn, p: Principal = Depends(require("inventory.write"))):
    res = await db.products.find_one_and_update({"id": pid}, {"$set": body.model_dump()}, projection={"_id": 0}, return_document=True)
    if not res:
        raise HTTPException(404, "Produk tidak ditemukan")
    return res


async def stock_move(body: StockMoveIn, tanggal: str | None = None) -> dict:
    prod = await db.products.find_one({"id": body.product_id}, {"_id": 0})
    if not prod:
        raise HTTPException(404, "Produk tidak ditemukan")
    tanggal = tanggal or today()
    harga = body.harga if body.tipe == "MASUK" and body.harga is not None else prod["harga_beli"]
    nilai = round(harga * body.qty, 2)
    mid = new_id()
    if body.tipe == "MASUK":
        new_stok = prod["stok"] + body.qty
        avg = round((prod["stok"] * prod["harga_beli"] + nilai) / new_stok, 2) if new_stok else harga
        await db.products.update_one({"id": prod["id"]}, {"$set": {"stok": new_stok, "harga_beli": avg}})
        kredit = {"HUTANG": "2101", "TRANSFER": "1102"}.get(body.bayar, "1101")
        await post(tanggal, "MART", f"BELI-{mid[:8]}", f"Pembelian {prod['nama']} ({body.supplier or '-'})",
                   [D("1301", nilai), C(kredit, nilai, body.supplier or None, body.supplier or None)])
    else:
        if body.qty > prod["stok"]:
            raise HTTPException(400, "Stok tidak mencukupi")
        await db.products.update_one({"id": prod["id"]}, {"$inc": {"stok": -body.qty}})
        await post(tanggal, "MART", f"KELUAR-{mid[:8]}", f"Stok keluar {prod['nama']}: {body.keterangan}",
                   [D("5101", nilai), C("1301", nilai)])
    doc = {"id": mid, "product_id": prod["id"], "product_nama": prod["nama"], "tipe": body.tipe, "qty": body.qty,
           "harga": harga, "nilai": nilai, "supplier": body.supplier, "bayar": body.bayar if body.tipe == "MASUK" else "",
           "lunas": not (body.tipe == "MASUK" and body.bayar == "HUTANG"), "tanggal": tanggal, "keterangan": body.keterangan}
    await db.stock_moves.insert_one(dict(doc))
    return doc


@router.post("/stock-moves", response_model=StockMove)
async def create_stock_move(body: StockMoveIn, p: Principal = Depends(require("inventory.write"))):
    return await stock_move(body)


@router.get("/stock-moves", response_model=list[StockMove])
async def list_stock_moves(p: Principal = Depends(require("inventory.read"))):
    return await db.stock_moves.find({}, {"_id": 0}).sort([("tanggal", -1), ("_id", -1)]).to_list(300)


@router.post("/stock-moves/{mid}/pay", response_model=StockMove)
async def pay_supplier(mid: str, p: Principal = Depends(require("accounting.write"))):
    m = await db.stock_moves.find_one({"id": mid}, {"_id": 0})
    if not m or m["lunas"]:
        raise HTTPException(404, "Hutang tidak ditemukan / sudah lunas")
    await post(today(), "MART", f"BAYAR-{mid[:8]}", f"Pelunasan hutang supplier {m['supplier']}",
               [D("2101", m["nilai"], m["supplier"], m["supplier"]), C("1102", m["nilai"])])
    await db.stock_moves.update_one({"id": mid}, {"$set": {"lunas": True}})
    return {**m, "lunas": True}


@router.post("/stock-opname", response_model=list[StockMove])
async def stock_opname(body: OpnameIn, p: Principal = Depends(require("inventory.write"))):
    out = []
    for it in body.items:
        prod = await db.products.find_one({"id": it.product_id}, {"_id": 0})
        if not prod or prod["stok"] == it.stok_fisik:
            continue
        diff = it.stok_fisik - prod["stok"]
        nilai = round(abs(diff) * prod["harga_beli"], 2)
        lines = [D("5101", nilai), C("1301", nilai)] if diff < 0 else [D("1301", nilai), C("5101", nilai)]
        mid = new_id()
        await post(today(), "MART", f"OPNAME-{mid[:8]}", f"Selisih opname {prod['nama']} ({diff:+d})", lines)
        await db.products.update_one({"id": prod["id"]}, {"$set": {"stok": it.stok_fisik}})
        doc = {"id": mid, "product_id": prod["id"], "product_nama": prod["nama"], "tipe": "OPNAME", "qty": diff,
               "harga": prod["harga_beli"], "nilai": nilai, "supplier": "", "bayar": "", "lunas": True,
               "tanggal": today(), "keterangan": body.keterangan}
        await db.stock_moves.insert_one(dict(doc))
        out.append(doc)
    return out


async def create_sale(body: SaleIn, kasir: str, ts=None, send: bool = True) -> dict:
    ts = ts or now()
    tanggal = ts.strftime("%Y-%m-%d")
    settings = await get_settings()
    emp = None
    if body.nip:
        emp = await db.employees.find_one({"nip": body.nip, "status_aktif": True}, {"_id": 0})
        if not emp:
            raise HTTPException(404, "Member pegawai tidak ditemukan / tidak aktif")
    if body.metode == "POTONG_GAJI" and not emp:
        raise HTTPException(400, "Metode Potong Gaji wajib memilih Member Pegawai")
    if body.metode == "DEPOSIT" and not emp:
        raise HTTPException(400, "Metode Deposit wajib memilih Member Pegawai")
    items, subtotal, hpp = [], 0.0, 0.0
    for it in body.items:
        prod = await db.products.find_one({"id": it.product_id}, {"_id": 0})
        if not prod:
            raise HTTPException(404, "Produk tidak ditemukan")
        if it.qty > prod["stok"]:
            raise HTTPException(400, f"Stok {prod['nama']} tidak mencukupi (sisa {prod['stok']})")
        st = prod["harga_jual"] * it.qty
        subtotal += st
        hpp += prod["harga_beli"] * it.qty
        items.append({"product_id": prod["id"], "kode": prod["kode"], "nama": prod["nama"], "qty": it.qty,
                      "harga": prod["harga_jual"], "hpp": prod["harga_beli"], "subtotal": st})
    diskon_member = round(subtotal * settings["diskon_member_persen"] / 100) if emp else 0
    poin_dipakai = 0
    if body.poin_dipakai and emp:
        poin_dipakai = min(body.poin_dipakai, emp.get("poin", 0), int((subtotal - diskon_member) // settings["nilai_poin"]))
    diskon_poin = poin_dipakai * settings["nilai_poin"]
    total = round(subtotal - diskon_member - diskon_poin, 2)

    voucher = None
    voucher_nominal = 0.0
    if body.voucher_code and body.voucher_code.strip():
        vcode = body.voucher_code.strip().upper()
        voucher = await db.vouchers.find_one({"code": vcode}, {"_id": 0})
        if not voucher:
            raise HTTPException(404, "Kode e-Voucher tidak ditemukan")
        if voucher.get("status") == "TERPAKAI":
            raise HTTPException(400, f"e-Voucher sudah dipakai ({voucher.get('used_invoice') or '-'})")
        if voucher.get("expired_at") and voucher["expired_at"] < tanggal:
            raise HTTPException(400, f"e-Voucher sudah kedaluwarsa sejak {voucher['expired_at']}")
        if emp and voucher.get("nip_pegawai") and voucher["nip_pegawai"] != emp["nip"]:
            raise HTTPException(400, f"e-Voucher ini milik pegawai lain ({voucher.get('nama_pegawai')})")
        if not emp and voucher.get("nip_pegawai"):
            emp = await db.employees.find_one({"nip": voucher["nip_pegawai"]}, {"_id": 0})
        voucher_nominal = round(float(voucher["nominal"]), 2)

    sisa_bayar = round(max(0.0, total - voucher_nominal), 2)
    voucher_hangus = round(max(0.0, voucher_nominal - total), 2)
    deposit_dipakai = 0.0

    if body.metode == "DEPOSIT" and sisa_bayar > 0:
        dep_saldo = float(emp.get("deposit_saldo", 0))
        if sisa_bayar > dep_saldo:
            raise HTTPException(400, f"Saldo Deposit THI Mart tidak cukup (saldo Rp {dep_saldo:,.0f})".replace(",", "."))
        deposit_dipakai = sisa_bayar
    if body.metode == "POTONG_GAJI" and send and sisa_bayar > 0:
        sisa = await remaining_limit(emp["nip"])
        if sisa_bayar > sisa:
            raise HTTPException(400, f"Sisa limit potong gaji tidak cukup (sisa Rp {sisa:,.0f})".replace(",", "."))
    bayar = body.bayar if body.metode == "TUNAI" and body.bayar is not None else sisa_bayar
    if body.metode == "TUNAI" and sisa_bayar > 0 and bayar < sisa_bayar:
        raise HTTPException(400, "Uang dibayar kurang dari sisa tagihan")
    no = await next_no_sale(tanggal)
    poin_didapat = int(total // settings["poin_per_rupiah"]) if emp else 0
    qris = await db.cash_accounts.find_one({"tipe": "QRIS", "aktif": True}, sort=[("kode", 1)])
    debit_acc = {"TUNAI": "1101", "QRIS": qris["kode"] if qris else "1102", "POTONG_GAJI": "1201", "DEPOSIT": "2301"}[body.metode]
    party = (emp["nip"], emp["nama"]) if body.metode in ("POTONG_GAJI", "DEPOSIT") and emp else (None, None)
    for it in items:
        await db.products.update_one({"id": it["product_id"]}, {"$inc": {"stok": -it["qty"]}})
    j_lines = [C("4101", total), D("5101", round(hpp, 2)), C("1301", round(hpp, 2))]
    if voucher:
        j_lines.append(D("2302", voucher_nominal, voucher.get("nip_pegawai"), voucher.get("nama_pegawai")))
        if voucher_hangus > 0:
            j_lines.append(C("4102", voucher_hangus))
    if sisa_bayar > 0:
        j_lines.append(D(debit_acc, sisa_bayar, *party))
    await post(tanggal, "MART", no, f"Penjualan {no}" + (f" (Voucher {voucher['code']})" if voucher else ""), j_lines)
    if voucher:
        await db.vouchers.update_one(
            {"id": voucher["id"]},
            {"$set": {"status": "TERPAKAI", "used_at": now_iso(), "used_invoice": no, "used_amount": min(voucher_nominal, total)}},
        )
    if deposit_dipakai > 0 and emp:
        await db.employees.update_one({"nip": emp["nip"]}, {"$inc": {"deposit_saldo": -deposit_dipakai}})
        await db.deposit_logs.insert_one({
            "id": new_id(),
            "idempotency_key": f"USE-{no}",
            "nip": emp["nip"],
            "nama": emp["nama"],
            "unit_kerja": emp.get("unit_kerja", ""),
            "periode": ts.strftime("%Y-%m"),
            "tanggal": tanggal,
            "tipe": "KELUAR",
            "nominal": deposit_dipakai,
            "keterangan": f"Belanja THI Mart {no}",
            "created_at": now_iso(),
        })
    if emp and (poin_didapat or poin_dipakai):
        await db.employees.update_one({"nip": emp["nip"]}, {"$inc": {"poin": poin_didapat - poin_dipakai}})
        await db.point_logs.insert_one({"id": new_id(), "nip": emp["nip"], "tanggal": tanggal, "ref": no,
                                        "masuk": poin_didapat, "keluar": poin_dipakai})
    hour = ts.hour
    doc = {"id": new_id(), "no_invoice": no, "tanggal": tanggal, "waktu": ts.strftime("%H:%M"), "items": items,
           "subtotal": subtotal, "diskon_member": diskon_member, "diskon_poin": diskon_poin, "total": total,
           "bayar": bayar, "kembalian": round(max(0.0, bayar - sisa_bayar), 2), "metode": body.metode,
           "nip": emp["nip"] if emp else None, "nama_member": emp["nama"] if emp else None, "kasir": kasir,
           "shift": "Pagi" if hour < 13 else "Siang", "poin_didapat": poin_didapat, "poin_dipakai": poin_dipakai,
           "voucher_code": voucher["code"] if voucher else None, "voucher_nominal": voucher_nominal,
           "deposit_dipakai": deposit_dipakai, "sisa_bayar": sisa_bayar,
           "sync_status": None, "created_at": ts.isoformat(timespec="seconds")}
    if body.metode == "POTONG_GAJI" and sisa_bayar > 0:
        log = await create_deduction(idempotency_key=f"MART-{no}", nip=emp["nip"], nama=emp["nama"], sumber="THI_MART",
                                     referensi=no, nominal=sisa_bayar, keterangan=f"Belanja THI Mart {no}",
                                     periode=ts.strftime("%Y-%m"), timestamp=ts.isoformat(timespec="seconds"), send=send)
        doc["sync_status"] = log["status"]
    await db.sales.insert_one(dict(doc))
    return doc


async def next_no_sale(tanggal: str) -> str:
    from lib.common import next_no
    return await next_no("TM", tanggal)


@router.post("/sales", response_model=Sale)
async def post_sale(body: SaleIn, bg: BackgroundTasks, p: Principal = Depends(require("mart.sell"))):
    doc = await create_sale(body, p.name or p.email)
    if doc.get("nip"):  # member: struk dikirim ke email HRMS, tidak dicetak
        doc = await queue_receipt(doc)
        if doc["email_status"] == "MENGIRIM":
            bg.add_task(send_receipt, doc["id"])
    return doc


@router.post("/sales/{sid}/email", response_model=Sale)
async def resend_receipt(sid: str, p: Principal = Depends(require("mart.sell"))):
    s = await db.sales.find_one({"id": sid}, {"_id": 0})
    if not s:
        raise HTTPException(404, "Transaksi tidak ditemukan")
    if not s.get("nip"):
        raise HTTPException(400, "Transaksi non-member tidak memiliki email")
    await send_receipt(sid, resend_suffix())
    return await db.sales.find_one({"id": sid}, {"_id": 0})


@router.get("/sales", response_model=list[Sale])
async def list_sales(tanggal: str | None = None, p: Principal = Depends(require("mart.read"))):
    q = {"tanggal": tanggal} if tanggal else {}
    return await db.sales.find(q, {"_id": 0}).sort("created_at", -1).to_list(300)


@router.get("/sales/recap", response_model=list[RecapRow])
async def sales_recap(tanggal: str | None = None, p: Principal = Depends(require("mart.read"))):
    rows = []
    async for r in db.sales.aggregate([
        {"$match": {"tanggal": tanggal or today()}},
        {"$group": {"_id": {"shift": "$shift", "kasir": "$kasir", "metode": "$metode"}, "n": {"$sum": 1}, "t": {"$sum": "$total"}}},
        {"$sort": {"_id.shift": 1, "_id.kasir": 1}},
    ]):
        rows.append({**r["_id"], "transaksi": r["n"], "total": r["t"]})
    return rows


# ---------- mart expenses ----------
EXPENSE_ACCOUNTS = {"6101", "6102", "6103", "6104", "6105"}


@router.post("/mart/expenses", response_model=MartExpense)
async def create_mart_expense(body: MartExpenseIn, p: Principal = Depends(require("inventory.write"))):
    if body.akun not in await cash_codes():
        raise HTTPException(400, "Rekening kas/bank tidak dikenal")
    akun_beban = body.akun_beban if body.akun_beban in EXPENSE_ACCOUNTS else "6101"
    nama_beban = ACCOUNTS[akun_beban][0]
    eid = new_id()
    tanggal = today()
    ket = body.keterangan.strip() or nama_beban
    await post(tanggal, "MART", f"BIAYAMART-{eid[:8]}", f"{nama_beban}: {ket}",
               [D(akun_beban, body.nominal), C(body.akun, body.nominal)])
    doc = {"id": eid, "tanggal": tanggal, "akun_beban": akun_beban, "nama_beban": nama_beban,
           "akun": body.akun, "nominal": round(body.nominal, 2), "keterangan": ket}
    await db.mart_expenses.insert_one(dict(doc))
    return doc


@router.get("/mart/expenses", response_model=list[MartExpense])
async def list_mart_expenses(p: Principal = Depends(require("inventory.read"))):
    return await db.mart_expenses.find({}, {"_id": 0}).sort([("tanggal", -1), ("_id", -1)]).to_list(300)


_ = now_iso
