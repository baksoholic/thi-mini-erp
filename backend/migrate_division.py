"""One-time: seed Business Division data + move this month's unbilled katering pegawai orders to Tagihan Lembaga."""
import asyncio
from lib.common import new_id, periode_now, today
from lib.db import db
from lib.ledger import C, D, post
from routers.division import _ensure_builtin, generate_spp

async def main():
    await _ensure_builtin()
    if not await db.cash_accounts.find_one({"kode": "1103"}):
        await db.cash_accounts.insert_many([
            {"id": new_id(), "kode": "1103", "nama": "QRIS THI Mart (BSI)", "tipe": "QRIS", "no_rekening": "7123456789", "atas_nama": "YPI Tunas Harapan Ilahi", "qris_image_url": "", "aktif": True},
            {"id": new_id(), "kode": "1104", "nama": "Bank BSI Operasional Business Division", "tipe": "BANK", "no_rekening": "7123456790", "atas_nama": "YPI Tunas Harapan Ilahi", "qris_image_url": "", "aktif": True}])
    per = periode_now()
    n = 0
    async for o in db.catering_orders.find({"kategori": "PEGAWAI", "metode": "POTONG_GAJI", "billed": False, "tanggal": {"$regex": f"^{per}"}}, {"_id": 0}):
        if o["status"] == "TERKIRIM":
            await post(o["tanggal"], "KATERING", f"RECLASS-{o['id'][:8]}", f"Reklas katering {o['customer_nama']} → Lembaga {o['unit']}",
                       [D("1205", o["total"], o["unit"], f"Lembaga {o['unit']}"), C("1201", o["total"], o["customer_id"], o["customer_nama"])])
        await db.catering_orders.update_one({"id": o["id"]}, {"$set": {"metode": "TAGIHAN_LEMBAGA"}})
        n += 1
    print("reclassified orders:", n)
    if not await db.klub_programs.count_documents({}):
        progs = [("BIMBEL", "Bimbel Calistung TK/SD", 250000, "Sen & Rab 14.00", "Ust. Rahmat"),
                 ("BIMBEL", "Bimbel Persiapan UN SMP", 350000, "Sel & Kam 15.00", "Ibu Laila"),
                 ("PANAHAN", "Kelas Panahan Pemula", 300000, "Sabtu 07.00", "Coach Hamdan"),
                 ("FUTSAL", "Akademi Futsal U-12", 200000, "Jumat 15.30", "Coach Dimas")]
        ids = []
        for u, nama, biaya, jadwal, pel in progs:
            pid = new_id(); ids.append((pid, u, nama))
            await db.klub_programs.insert_one({"id": pid, "unit": u, "nama": nama, "biaya_bulanan": biaya, "jadwal": jadwal, "pelatih": pel})
        members = [("Zahra Salsabila", 0, "SISWA", None, False, "Bpk. Imam", "delivered@resend.dev", "6281300000003"),
                   ("Hafiz Fauzi", 0, "ANAK_PEGAWAI", "THI-2011001", True, "Ahmad Fauzi", "", "6281234560001"),
                   ("Salman Hakim", 1, "SISWA", None, False, "Bpk. Joko", "delivered@resend.dev", "6281300000007"),
                   ("Aisyah Rizki", 2, "ANAK_PEGAWAI", "THI-2013003", True, "Muhammad Rizki", "", "6281234560003"),
                   ("Fikri Ananda", 2, "SISWA", None, False, "Bpk. Agus", "delivered@resend.dev", "6281300000009"),
                   ("Rafa Pratama", 3, "UMUM", None, False, "Ibu Sinta", "delivered@resend.dev", "6281399990001"),
                   ("Bilal Ramadhan", 3, "SISWA", None, False, "Ibu Ratna", "delivered@resend.dev", "6281300000004")]
        for i, (nama, pi, tipe, nip, tagih, ortu, email, hp) in enumerate(members):
            pid, u, pn = ids[pi]
            await db.klub_members.insert_one({"id": new_id(), "no_member": f"MBR-{i+1:04d}", "nama": nama, "program_id": pid, "unit": u, "program_nama": pn,
                                              "tipe": tipe, "nip_pegawai": nip, "tagih_ke_pegawai": tagih, "ortu_nama": ortu, "email": email, "hp": hp,
                                              "aktif": True, "tgl_daftar": today()})
        print("spp:", len(await generate_spp(per)))

asyncio.run(main())
