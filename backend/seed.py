"""Seed realistic data for Mini ERP THI. Run: cd /app/backend && python seed.py [--reset]
Every record goes through the same service functions the API uses, so the ledger always balances."""
import asyncio
import random
import sys
from datetime import datetime, timedelta

from lib.common import TZ, UNITS, month_end, now
from lib.db import db
from lib.hrms import create_deduction, get_settings, pull_employees
from lib.ledger import C, D, net, post, sums
from models.schemas import AssetIn, ExpenseIn, FinancingIn, InvoiceGenIn, KitchenMoveIn, OrderIn, SaleIn, SaleItemIn, StockMoveIn
from routers.accounting import create_asset
from routers.finance import approve, create_financing, process_month
from routers.hrms import settle
from routers.katering import create_order, gen_invoices, kitchen_expense, kitchen_move, push_invoice, set_order_status
from routers.mart import create_sale, stock_move

DOMAIN = ["employees", "students", "products", "stock_moves", "sales", "catering_packages", "catering_orders",
          "catering_invoices", "kitchen_items", "kitchen_moves", "kitchen_expenses", "financings", "assets",
          "payroll_sync_logs", "ledger", "counters", "point_logs", "settings"]

PRODUCTS = [
    ("8991001100011", "Beras Premium 5 kg", "Sembako", "karung", 68000, 76000, 10, 60),
    ("8991001100028", "Minyak Goreng 2 L", "Sembako", "pouch", 31000, 35000, 10, 80),
    ("8991001100035", "Gula Pasir 1 kg", "Sembako", "pcs", 15500, 17500, 10, 80),
    ("8991001100042", "Telur Ayam 1 kg", "Sembako", "kg", 26000, 29500, 8, 50),
    ("8991001100059", "Air Mineral 600 ml", "Minuman", "botol", 2500, 4000, 24, 240),
    ("8991001100066", "Teh Kotak 300 ml", "Minuman", "pcs", 3200, 5000, 24, 200),
    ("8991001100073", "Mi Instan Goreng", "Makanan", "pcs", 2700, 3500, 40, 300),
    ("8991001100080", "Buku Tulis 38 Lembar", "ATK", "pcs", 3000, 4500, 20, 200),
    ("8991001100097", "Pulpen Gel Hitam", "ATK", "pcs", 2200, 3500, 20, 200),
    ("8991001100103", "Sabun Mandi Cair 450 ml", "Toiletries", "pcs", 18000, 22500, 8, 60),
]
PACKAGES = [
    ("Paket Makan Siang Pegawai", "PEGAWAI", 18000, "Nasi, lauk ayam/ikan, sayur, buah"),
    ("Paket Pegawai Premium", "PEGAWAI", 25000, "Nasi, 2 lauk, sayur, buah, jus"),
    ("Paket Siswa TK / RA", "SISWA", 12000, "Porsi kecil, nasi, lauk, sayur, susu"),
    ("Paket Siswa SD", "SISWA", 14000, "Nasi, lauk, sayur, buah"),
    ("Paket Siswa SMP / SMA", "SISWA", 16000, "Porsi besar, nasi, lauk, sayur, buah"),
]
STUDENTS = [
    ("2401001", "Aisyah Putri", "TK", "TK B", "Bpk. Hasan", "081300000001"),
    ("2401002", "Umar Al Faruq", "RA HK", "RA A", "Ibu Laila", "081300000002"),
    ("2301003", "Zahra Salsabila", "SDIT THI", "3A", "Bpk. Imam", "081300000003"),
    ("2301004", "Bilal Ramadhan", "SDIT THI", "3A", "Ibu Ratna", "081300000004"),
    ("2201005", "Khadijah Nur", "SDIT MOTHI", "4B", "Bpk. Rahmat", "081300000005"),
    ("2201006", "Hamzah Fadil", "SDIT MOTHI", "5A", "Ibu Sari", "081300000006"),
    ("2101007", "Salman Hakim", "SMPIT HATHI", "7A", "Bpk. Joko", "081300000007"),
    ("2101008", "Maryam Hanifah", "SMPIT HATHI", "8B", "Ibu Nia", "081300000008"),
    ("2001009", "Fikri Ananda", "SMAIT", "10 IPA", "Bpk. Agus", "081300000009"),
    ("2001010", "Nabila Azka", "SMAIT", "11 IPS", "Ibu Dian", "081300000010"),
    ("2401011", "Rayyan Akbar", "TK", "TK A", "Bpk. Fajar", "081300000011"),
    ("2301012", "Aqila Shafa", "SDIT THI", "1B", "Ibu Wulan", "081300000012"),
]
KITCHEN = [("Beras", "Beras", "kg", 13500), ("Ayam Potong", "Lauk", "kg", 36000), ("Ikan Tongkol", "Lauk", "kg", 32000),
           ("Telur", "Lauk", "kg", 26000), ("Sayur Bayam & Kangkung", "Sayuran", "ikat", 4000),
           ("Wortel & Buncis", "Sayuran", "kg", 14000), ("Bumbu Dapur Campur", "Bumbu", "paket", 25000),
           ("Minyak Goreng Curah", "Bumbu", "liter", 16000)]
BASE_HB = {p[0]: p[4] for p in PRODUCTS}
WEEKLY = {"Beras": 11, "Ayam Potong": 5.5, "Ikan Tongkol": 3.5, "Telur": 3.5, "Sayur Bayam & Kangkung": 14,
          "Wortel & Buncis": 3, "Bumbu Dapur Campur": 1.2, "Minyak Goreng Curah": 3.5}
ASSETS = [
    ("AT-MART-001", "Etalase Kaca 2 Pintu", "MART", "Peralatan Toko", 540, 8_500_000, 60, 500_000),
    ("AT-MART-002", "Komputer + Mesin POS & Printer Thermal", "MART", "Elektronik", 420, 12_000_000, 48, 1_000_000),
    ("AT-MART-003", "Chiller Minuman 2 Pintu", "MART", "Elektronik", 300, 9_500_000, 60, 500_000),
    ("AT-KAT-001", "Kompor Gas & Rice Cooker Industri", "KATERING", "Peralatan Dapur", 480, 15_000_000, 60, 1_000_000),
    ("AT-KAT-002", "Freezer Box 500 L", "KATERING", "Elektronik", 360, 7_200_000, 48, 400_000),
    ("AT-KAT-003", "Motor Operasional Pengantaran", "KATERING", "Kendaraan", 600, 19_500_000, 60, 4_000_000),
    ("AT-FIN-001", "Laptop Administrasi Pembiayaan", "FINANCE", "Elektronik", 240, 4_500_000, 36, 500_000),
]


async def main(reset: bool):
    if await db.products.count_documents({}) and not reset:
        print("Data sudah ada — lewati. Jalankan dengan --reset untuk mengulang.")
        return
    for c in DOMAIN:
        await db[c].delete_many({})
    random.seed(42)
    await get_settings()
    await pull_employees()
    emps = await db.employees.find({}, {"_id": 0}).to_list(100)
    T = now().replace(minute=0, second=0, microsecond=0)
    start = (T - timedelta(days=150)).replace(hour=7)
    sd = start.strftime("%Y-%m-%d")

    for u, kas, bank in (("MART", 25_000_000, 10_000_000), ("KATERING", 15_000_000, 5_000_000), ("FINANCE", 5_000_000, 150_000_000)):
        await post(sd, u, f"MODAL-{u}", "Setoran modal awal Yayasan", [D("1101", kas), D("1102", bank), C("3101", kas + bank)])
    for kode, nama, kat, sat, hb, hj, mn, qty in PRODUCTS:
        pid = kode
        await db.products.insert_one({"id": pid, "kode": kode, "nama": nama, "kategori": kat, "satuan": sat,
                                      "harga_beli": hb, "harga_jual": hj, "stok": 0, "stok_min": mn})
        await stock_move(StockMoveIn(product_id=pid, tipe="MASUK", qty=qty, harga=hb, supplier="CV Sumber Rezeki", bayar="TUNAI"), sd)
    for kode, nama, unit, kat, days_ago, harga, umur, residu in ASSETS:
        await create_asset(AssetIn(kode=kode, nama=nama, unit=unit, kategori=kat, sumber="MODAL",
                                   tanggal_perolehan=(T - timedelta(days=days_ago)).strftime("%Y-%m-%d"),
                                   harga_perolehan=harga, umur_bulan=umur, nilai_residu=residu))
    pkgs = []
    for i, (nama, kat, harga, desk) in enumerate(PACKAGES):
        doc = {"id": f"PKG-{i+1}", "nama": nama, "kategori": kat, "harga": harga, "deskripsi": desk}
        await db.catering_packages.insert_one(dict(doc)); pkgs.append(doc)
    studs = []
    for i, (nis, nama, unit, kelas, ortu, hp) in enumerate(STUDENTS):
        doc = {"id": f"SIS-{nis}", "nis": nis, "nama": nama, "unit": unit, "kelas": kelas, "ortu_nama": ortu, "ortu_hp": hp}
        await db.students.insert_one(dict(doc)); studs.append(doc)
    items = []
    for i, (nama, kat, sat, harga) in enumerate(KITCHEN):
        doc = {"id": f"BHN-{i+1}", "nama": nama, "kategori": kat, "satuan": sat, "stok": 0, "harga_rata": harga}
        await db.kitchen_items.insert_one(dict(doc)); items.append(doc)

    def pkg_for(s):
        return pkgs[2] if s["unit"] in ("TK", "RA HK") else pkgs[3] if s["unit"].startswith("SDIT") else pkgs[4]

    fin_plan = {120: (emps[6], "Laptop ASUS Vivobook 14", "Elektronik", 7_500_000, "PERSEN", 15, 500_000, 12),
                90: (emps[2], "Sepeda Motor Honda Beat", "Kendaraan", 18_900_000, "PERSEN", 18, 2_000_000, 24),
                60: (emps[1], "Kulkas 2 Pintu Sharp", "Kebutuhan Rumah Tangga", 4_200_000, "RP", 600_000, 0, 10)}
    day = start
    while day.date() <= T.date():
        ds = day.strftime("%Y-%m-%d")
        is_today = day.date() == T.date()
        dleft = (T.date() - day.date()).days
        if dleft in fin_plan:
            e, barang, kat, hp, mt, mv, dp, tenor = fin_plan[dleft]
            f = await create_financing(FinancingIn(barang=barang, kategori=kat, harga_pokok=hp, margin_tipe=mt,
                                                   margin_nilai=mv, dp=dp, tenor=tenor), e["nip"], ds)
            await approve(f["id"], ds)
        if day.day == 1 and not is_today:
            for k, n, l in (("Gas LPG", 300_000, True), ("Honor Juru Masak", 1_500_000, True), ("Listrik & Air Dapur", 200_000, False)):
                await kitchen_expense(ExpenseIn(kategori=k, nominal=n, keterangan=day.strftime("%B %Y"), langsung=l), ds)
            await post(ds, "MART", f"KAS-OPS-{ds}", "Listrik toko & honor pramuniaga", [D("6101", 1_500_000), C("1102", 1_500_000)])
            await post(ds, "FINANCE", f"KAS-OPS-F-{ds}", "Biaya administrasi pembiayaan", [D("6101", 100_000), C("1102", 100_000)])
        if day.weekday() < 5:
            # Kitchen restock every Monday, daily usage
            if day.weekday() == 0 or day == start:
                for it in items:
                    await kitchen_move(KitchenMoveIn(item_id=it["id"], tipe="BELI", qty=WEEKLY[it["nama"]],
                                                     harga=round(it["harga_rata"] * random.uniform(0.95, 1.08))), ds)
            for it in await db.kitchen_items.find({}, {"_id": 0}).to_list(50):
                q = round(min(it["stok"], WEEKLY[it["nama"]] / 5.2 * random.uniform(0.85, 1.1)), 2)
                if q > 0 and not is_today:
                    await kitchen_move(KitchenMoveIn(item_id=it["id"], tipe="PAKAI", qty=q, keterangan="Produksi harian"), ds)
            # Catering orders
            for s in random.sample(studs, 11):
                o = await create_order(OrderIn(tanggal=ds, package_id=pkg_for(s)["id"], customer_id=s["id"], porsi=1,
                                               metode=random.choice(["TAGIHAN", "TAGIHAN", "TAGIHAN", "TRANSFER"])), False)
                if not is_today:
                    await set_order_status(o["id"], "TERKIRIM")
            for e in random.sample(emps, 7):
                body = OrderIn(tanggal=ds, package_id=random.choice(pkgs[:2])["id"], customer_id=e["nip"], porsi=1,
                               metode=random.choice(["POTONG_GAJI", "POTONG_GAJI", "TUNAI"]))
                try:
                    o = await create_order(body, body.tanggal[:7] == T.strftime("%Y-%m"))
                except Exception:  # over this month's salary-deduction limit → pays cash
                    o = await create_order(body.model_copy(update={"metode": "TUNAI"}), False)
                if not is_today:
                    await set_order_status(o["id"], "TERKIRIM")
                elif random.random() < 0.5:
                    await set_order_status(o["id"], "TERVALIDASI")
            # THI Mart sales
            n_sales = random.randint(14, 22) if not is_today else 6
            for _ in range(n_sales):
                ts = day.replace(hour=random.randint(7, max(8, min(16, T.hour)) if is_today else 16), minute=random.randint(0, 59))
                metode = random.choices(["TUNAI", "QRIS", "POTONG_GAJI"], [5, 3, 3])[0]
                prods = await db.products.find({"stok": {"$gt": 5}}, {"_id": 0}).to_list(20)
                picked = random.sample(prods, random.randint(1, 3))
                emp = random.choice(emps) if metode == "POTONG_GAJI" or random.random() < 0.3 else None
                body = SaleIn(items=[SaleItemIn(product_id=p["id"], qty=random.randint(1, 3)) for p in picked],
                              metode=metode, nip=emp["nip"] if emp else None)
                try:
                    await create_sale(body, "Ibu Wulan" if ts.hour < 13 else "Pak Darto", ts)
                except Exception:
                    pass
            # Restock low items
            for p in await db.products.find({}, {"_id": 0}).to_list(20):
                if p["stok"] < p["stok_min"] * 2 and not is_today and not (p["kode"] == "8991001100103" and dleft < 20):
                    await stock_move(StockMoveIn(product_id=p["id"], tipe="MASUK", qty=p["stok_min"] * 6,
                                                 harga=round(BASE_HB[p["kode"]] * random.uniform(0.97, 1.03)),
                                                 supplier=random.choice(["CV Sumber Rezeki", "PT Indogrosir", "Toko Berkah ATK"]),
                                                 bayar=random.choice(["TRANSFER", "TRANSFER", "HUTANG"])), ds)
            if day.weekday() == 0:
                for u in ("MART", "KATERING"):
                    if net(await sums(None, ds, u), "1101") < 4_000_000:
                        await post(ds, u, f"TRF-{u}-{ds}", "Pengisian kas kecil dari bank", [D("1101", 5_000_000), C("1102", 5_000_000)])
        # Month end: billing, payroll push, settlement
        nxt = day + timedelta(days=1)
        if nxt.month != day.month and not is_today:
            per = day.strftime("%Y-%m")
            await process_month(until_date=ds, backdate=True)
            for kat in ("PEGAWAI", "SISWA"):
                invs = await gen_invoices(InvoiceGenIn(periode_awal=f"{per}-01", periode_akhir=ds, kategori=kat), ds)
                for inv in invs:
                    if kat == "PEGAWAI" or random.random() < 0.85:
                        acc = "1205" if kat == "PEGAWAI" else "1202"
                        await post(ds, "KATERING", inv["no"], f"Pelunasan tagihan katering {inv['customer_nama']}",
                                   [D("1102", inv["total"]), C(acc, inv["total"], inv["customer_id"], inv["customer_nama"])])
                        await db.catering_invoices.update_one({"id": inv["id"]}, {"$set": {"status": "LUNAS"}})
            await settle(per, ds)
            async for m in db.stock_moves.find({"lunas": False}, {"_id": 0}):
                await post(ds, "MART", f"BAYAR-{m['id'][:8]}", f"Pelunasan hutang supplier {m['supplier']}",
                           [D("2101", m["nilai"], m["supplier"], m["supplier"]), C("1102", m["nilai"])])
                await db.stock_moves.update_one({"id": m["id"]}, {"$set": {"lunas": True}})
        day = nxt.replace(hour=7)

    # One pending application, one FAILED and one PENDING sync log for the current month
    await create_financing(FinancingIn(barang="Mesin Cuci LG 8 kg", kategori="Kebutuhan Rumah Tangga", harga_pokok=3_600_000,
                                       margin_tipe="PERSEN", margin_nilai=10, dp=0, tenor=6), emps[8]["nip"])
    await db.settings.update_one({"_id": "app"}, {"$set": {"mock_fail": True}})
    p0 = await db.products.find_one({"kode": "8991001100066"})
    try:
        await create_sale(SaleIn(items=[SaleItemIn(product_id=p0["id"], qty=4)], metode="POTONG_GAJI", nip=emps[4]["nip"]), "Ibu Wulan")
    except Exception as exc:
        print("failed sale", exc)
    await db.settings.update_one({"_id": "app"}, {"$set": {"mock_fail": False}})
    await create_sale(SaleIn(items=[SaleItemIn(product_id=p0["id"], qty=2)], metode="POTONG_GAJI", nip=emps[9]["nip"]), "Ibu Wulan", send=False)
    print("Seed selesai:", {c: await db[c].count_documents({}) for c in DOMAIN})


if __name__ == "__main__":
    _ = (UNITS, month_end, TZ, datetime, create_deduction)
    asyncio.run(main("--reset" in sys.argv))
