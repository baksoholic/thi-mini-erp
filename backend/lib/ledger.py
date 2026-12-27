"""Double-entry ledger. Every business event posts a balanced entry; depreciation is derived
monthly (straight line) from the asset register, so reports always balance by construction."""
from lib.common import UNITS, add_months, day_before, month_end, new_id, now_iso
from lib.db import db

ACCOUNTS: dict[str, tuple[str, str]] = {
    "1101": ("Kas Tunai", "ASET"),
    "1102": ("Bank / QRIS", "ASET"),
    "1201": ("Piutang Pegawai (Potong Gaji)", "ASET"),
    "1202": ("Piutang Siswa", "ASET"),
    "1203": ("Piutang Pembiayaan", "ASET"),
    "1204": ("Piutang SPP Bimbel & Klub", "ASET"),
    "1205": ("Piutang Lembaga (Katering Pegawai)", "ASET"),
    "1206": ("Piutang Deposit Unit / Yayasan", "ASET"),
    "1301": ("Persediaan Barang THI Mart", "ASET"),
    "1302": ("Persediaan Logistik Dapur", "ASET"),
    "1501": ("Aset Tetap (Harga Perolehan)", "ASET"),
    "1502": ("Akumulasi Penyusutan", "ASET"),
    "2101": ("Hutang Supplier / Usaha", "KEWAJIBAN"),
    "2201": ("Margin Pembiayaan Ditangguhkan", "KEWAJIBAN"),
    "2301": ("Titipan Deposit Pegawai (THI Mart)", "KEWAJIBAN"),
    "2302": ("Kewajiban e-Voucher Belanja", "KEWAJIBAN"),
    "3101": ("Modal Yayasan", "EKUITAS"),
    "3201": ("Laba Ditahan", "EKUITAS"),
    "4101": ("Pendapatan THI Mart", "PENDAPATAN"),
    "4102": ("Pendapatan Selisih / Voucher Hangus", "PENDAPATAN"),
    "4201": ("Pendapatan Katering", "PENDAPATAN"),
    "4301": ("Pendapatan Margin Pembiayaan", "PENDAPATAN"),
    "4401": ("Pendapatan Bimbel", "PENDAPATAN"),
    "4501": ("Pendapatan Sekolah Panahan", "PENDAPATAN"),
    "4601": ("Pendapatan Sekolah Futsal", "PENDAPATAN"),
    "5101": ("HPP THI Mart", "HPP"),
    "5201": ("Pemakaian Bahan Baku Katering", "HPP"),
    "5202": ("Biaya Produksi Langsung Katering", "HPP"),
    "6101": ("Beban Operasional", "BEBAN"),
    "6102": ("Beban Gaji & Honor", "BEBAN"),
    "6103": ("Beban Listrik, Air & Internet", "BEBAN"),
    "6104": ("Beban Sewa & Pemeliharaan", "BEBAN"),
    "6105": ("Beban Perlengkapan & Kemasan", "BEBAN"),
    "6201": ("Beban Penyusutan Aset", "BEBAN"),
}


def D(akun: str, amt: float, party: str | None = None, party_name: str | None = None) -> dict:
    return {"akun": akun, "debit": amt, "kredit": 0, "party": party, "party_name": party_name}


def C(akun: str, amt: float, party: str | None = None, party_name: str | None = None) -> dict:
    return {"akun": akun, "debit": 0, "kredit": amt, "party": party, "party_name": party_name}


async def post(tanggal: str, unit: str, ref: str, keterangan: str, lines: list[dict]) -> None:
    lines = [l for l in lines if round(l["debit"], 2) or round(l["kredit"], 2)]
    d = round(sum(l["debit"] for l in lines), 2)
    k = round(sum(l["kredit"] for l in lines), 2)
    if abs(d - k) > 0.01:
        raise ValueError(f"Jurnal tidak seimbang {ref}: {d} != {k}")
    if not lines:
        return
    entry_id = new_id()
    await db.ledger.insert_many([
        {"id": new_id(), "entry_id": entry_id, "tanggal": tanggal, "unit": unit, "ref": ref,
         "keterangan": keterangan, "akun": l["akun"], "debit": round(l["debit"], 2),
         "kredit": round(l["kredit"], 2), "party": l.get("party"), "party_name": l.get("party_name"),
         "created_at": now_iso()}
        for l in lines
    ])


async def depreciation_lines(until: str | None = None) -> list[dict]:
    out: list[dict] = []
    async for a in db.assets.find({}, {"_id": 0}):
        total = a["harga_perolehan"] - a["nilai_residu"]
        monthly = total / max(a["umur_bulan"], 1)
        y, m = int(a["tanggal_perolehan"][:4]), int(a["tanggal_perolehan"][5:7])
        acc = 0.0
        for _ in range(a["umur_bulan"]):
            end = month_end(y, m)
            if until and end > until:
                break
            amt = round(min(monthly, total - acc), 2)
            acc += amt
            base = {"tanggal": end, "unit": a["unit"], "ref": f"DEP-{a['kode']}",
                    "keterangan": f"Penyusutan {a['nama']}", "party": None, "party_name": None}
            out.append({**base, "akun": "6201", "debit": amt, "kredit": 0})
            out.append({**base, "akun": "1502", "debit": 0, "kredit": amt})
            y, m = add_months(y, m, 1)
    return out


async def sums(since: str | None = None, until: str | None = None, unit: str | None = None) -> dict:
    """{(akun, unit): (debit, kredit)} over the period, depreciation included."""
    match: dict = {}
    if since or until:
        match["tanggal"] = {k: v for k, v in (("$gte", since), ("$lte", until)) if v}
    if unit:
        match["unit"] = unit
    res: dict = {}
    async for r in db.ledger.aggregate([
        {"$match": match},
        {"$group": {"_id": {"akun": "$akun", "unit": "$unit"}, "d": {"$sum": "$debit"}, "k": {"$sum": "$kredit"}}},
    ]):
        res[(r["_id"]["akun"], r["_id"]["unit"])] = (r["d"], r["k"])
    for l in await depreciation_lines(until):
        if (since and l["tanggal"] < since) or (unit and l["unit"] != unit):
            continue
        d, k = res.get((l["akun"], l["unit"]), (0, 0))
        res[(l["akun"], l["unit"])] = (d + l["debit"], k + l["kredit"])
    return res


def net(s: dict, akun: str, unit: str | None = None, credit_normal: bool = False) -> float:
    total = 0.0
    for (a, u), (d, k) in s.items():
        if a == akun and (unit is None or u == unit):
            total += (k - d) if credit_normal else (d - k)
    return round(total, 2)


def _income(s: dict, unit: str | None = None) -> float:
    rev = sum(net(s, a, unit, True) for a, (_, t) in ACCOUNTS.items() if t == "PENDAPATAN")
    cost = sum(net(s, a, unit) for a, (_, t) in ACCOUNTS.items() if t in ("HPP", "BEBAN"))
    return round(rev - cost, 2)


REV_BY_UNIT = {"MART": "4101", "KATERING": "4201", "FINANCE": "4301", "BIMBEL": "4401", "PANAHAN": "4501", "FUTSAL": "4601"}


async def all_accounts() -> dict[str, tuple[str, str]]:
    """Static chart + Rekening Kas & Bank defined by Admin Finance (cash_accounts)."""
    out = dict(ACCOUNTS)
    async for a in db.cash_accounts.find({}, {"_id": 0}).sort("kode", 1):
        out[a["kode"]] = (a["nama"], "ASET")
    return dict(sorted(out.items()))


async def cash_codes() -> list[str]:
    return sorted({"1101", "1102"} | {a["kode"] async for a in db.cash_accounts.find({}, {"kode": 1})})


async def laba_rugi(since: str, until: str, unit: str | None = None) -> dict:
    s = await sums(since, until, unit)

    def rows(t: str, credit: bool = False):
        return [{"akun": a, "nama": n, "nilai": net(s, a, None, credit)} for a, (n, tt) in ACCOUNTS.items() if tt == t]

    pend, hpp, beban = rows("PENDAPATAN", True), rows("HPP"), rows("BEBAN")
    tp, th, tb = (round(sum(r["nilai"] for r in x), 2) for x in (pend, hpp, beban))
    per_unit = []
    for u in UNITS if not unit else [unit]:
        p = net(s, REV_BY_UNIT[u], u, True)
        h = sum(net(s, a, u) for a, (_, t) in ACCOUNTS.items() if t == "HPP")
        b = sum(net(s, a, u) for a, (_, t) in ACCOUNTS.items() if t == "BEBAN")
        per_unit.append({"unit": u, "pendapatan": p, "hpp": round(h, 2), "beban": round(b, 2),
                         "laba_bersih": round(p - h - b, 2)})
    # HPP formula views
    before = await sums(None, day_before(since), "MART")
    awal = net(before, "1301")
    akhir_s = await sums(None, until, "MART")
    akhir = net(akhir_s, "1301")
    pembelian = 0.0
    async for r in db.ledger.aggregate([
        {"$match": {"akun": "1301", "tanggal": {"$gte": since, "$lte": until}, "ref": {"$regex": "^BELI"}}},
        {"$group": {"_id": None, "d": {"$sum": "$debit"}}},
    ]):
        pembelian = r["d"]
    lb = round(tp - th - tb, 2)
    return {
        "periode_awal": since, "periode_akhir": until, "unit": unit or "KONSOLIDASI",
        "pendapatan": pend, "total_pendapatan": tp, "hpp": hpp, "total_hpp": th,
        "laba_kotor": round(tp - th, 2), "beban": beban, "total_beban": tb, "laba_bersih": lb,
        "margin_persen": round(lb / tp * 100, 2) if tp else 0, "per_unit": per_unit,
        "hpp_mart": {"stok_awal": awal, "pembelian": round(pembelian, 2), "stok_akhir": akhir,
                     "hpp": round(awal + pembelian - akhir, 2)},
        "hpp_katering": {"pemakaian_bahan": net(s, "5201", "KATERING" if unit in (None, "KATERING") else unit),
                         "biaya_langsung": net(s, "5202", "KATERING" if unit in (None, "KATERING") else unit),
                         "hpp": round(net(s, "5201") + net(s, "5202"), 2) if unit in (None, "KATERING") else 0},
    }


async def neraca(tanggal: str, unit: str | None = None) -> dict:
    s = await sums(None, tanggal, unit)
    accs = await all_accounts()
    year_start = f"{tanggal[:4]}-01-01"
    prev = await sums(None, day_before(year_start), unit)
    aktiva = [{"akun": a, "nama": n, "nilai": net(s, a)} for a, (n, t) in accs.items() if t == "ASET"]
    kewajiban = [{"akun": a, "nama": n, "nilai": net(s, a, None, True)} for a, (n, t) in ACCOUNTS.items() if t == "KEWAJIBAN"]
    laba_ditahan = round(net(s, "3201", None, True) + _income(prev), 2)
    laba_berjalan = round(_income(s) - _income(prev), 2)
    ekuitas = [
        {"akun": "3101", "nama": "Modal Yayasan", "nilai": net(s, "3101", None, True)},
        {"akun": "3201", "nama": "Laba Ditahan", "nilai": laba_ditahan},
        {"akun": "3301", "nama": "Laba Periode Berjalan", "nilai": laba_berjalan},
    ]
    ta = round(sum(r["nilai"] for r in aktiva), 2)
    tp = round(sum(r["nilai"] for r in kewajiban + ekuitas), 2)
    return {"tanggal": tanggal, "unit": unit or "KONSOLIDASI", "aktiva": aktiva, "total_aktiva": ta,
            "kewajiban": kewajiban, "ekuitas": ekuitas, "total_pasiva": tp, "balanced": abs(ta - tp) < 1}
