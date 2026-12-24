# Mini ERP Unit Usaha YPI THI — Living Spec

Indonesian-language ERP for 3 business lines: THI Mart (POS/retail), Katering Internal (pegawai & siswa),
Finance (pembiayaan barang pegawai) + fixed assets + integrated accounting + HRMS integration (hrms.thi.web.id).

## Stack / structure
- Backend FastAPI: `backend/server.py` folds routers (auth, mart, katering, finance, hrms, accounting, portal) into api_router.
- `lib/ledger.py` double-entry ledger (`ledger` collection, flattened lines with unit + party). Depreciation
  (straight line, month-end) is derived on the fly from `assets` → reports always balance.
- `lib/hrms.py` HRMS layer: settings doc `settings/_id=app` (hrms_mode MOCK|LIVE, base_url, token, mock_fail,
  diskon_member_persen, poin_per_rupiah, nilai_poin). Pull `GET {base}/api/employees`; push
  `POST {base}/api/payroll-deductions` with spec payload + Idempotency-Key. Logs in `payroll_sync_logs`.
- `lib/auth.py` Emergent Google session cookie + RBAC map `PERMS` + `require(action)`.
- Frontend pages in `frontend/src/pages/*`, types mirror in `src/lib/types.ts`.
- Seed: `cd backend && python seed.py --reset` (≈150 days history, 10 employees, 10 products, 5 packages,
  12 students, 8 kitchen items, 7 assets, 3 active financings + 1 pending, sync logs incl. 1 FAILED + 1 PENDING).

## Roles (role → main perms)
super_admin (all + settings/users), admin_keuangan (accounting, assets, payroll settle, read all units),
kasir (POS, products/stock, members), admin_katering (katering, kitchen, push katering invoice),
admin_finance (financing CRUD/approve, process month), pegawai (portal only, scoped to own NIP), pending (nothing).
New Google user: email = HRMS employee email → pegawai(+nip); ypitunasharapanilahi@gmail.com → super_admin; else pending.

## Key accounting flows
- Sale: Dr Kas/Bank/Piutang Pegawai(1201) / Cr Pendapatan Mart; Dr HPP / Cr Persediaan (avg cost).
- POTONG_GAJI sale validates sisa limit (limit − this month's logs − unbilled potong-gaji katering orders) and pushes log.
- Katering order revenue posts when status → TERKIRIM. Invoices group TERKIRIM unbilled POTONG_GAJI (pegawai) / TAGIHAN (siswa).
  Pegawai invoice → push HRMS (KATERING log). Siswa invoice → mark paid.
- Financing approve: Dr Piutang Pembiayaan + Kas(DP) / Cr Bank(harga pokok) + Margin Ditangguhkan; schedule due 25th monthly.
  "Proses Potong Gaji Bulan Ini" sends due installments (FINANCE log); on SENT: 1203→1201, margin deferred→revenue; status Berjalan/Lunas.
- Payroll settle (Konfirmasi Penerimaan Payroll, per periode): SENT logs → Dr Bank / Cr Piutang Pegawai, lunas=true.
- Laba Rugi per unit/konsolidasi, HPP formulas, Neraca (Laba Ditahan = prior years, Laba Berjalan = YTD), Buku Kas, Kartu Piutang.
- Exports: xlsx + pdf for laba-rugi, neraca, kas, piutang, rekap potong gaji, penjualan, invoice katering.

## Test sessions
```
cd /app/backend && python - <<'EOF'
import asyncio
from datetime import datetime, timezone, timedelta
from lib.db import db
async def m():
    for uid,email,name,role,nip in [("user_testadmin","ypitunasharapanilahi@gmail.com","Kabid Usaha THI","super_admin",None),("user_testpegawai","ahmad.fauzi@thi.sch.id","Ahmad Fauzi","pegawai","THI-2011001"),("user_testkasir","kasir.test@thi.sch.id","Kasir Test","kasir",None)]:
        await db.users.update_one({"user_id":uid},{"$set":{"user_id":uid,"email":email,"name":name,"role":role,"nip":nip}},upsert=True)
        tok="test_session_"+uid.split("_")[1]
        await db.user_sessions.update_one({"session_token":tok},{"$set":{"session_token":tok,"user_id":uid,"expires_at":datetime.now(timezone.utc)+timedelta(days=60)}},upsert=True)
asyncio.run(m())
EOF
```

## Slip Potongan & Ringkasan Harian (added)
- Slip Potongan: `GET /api/portal/payslip?periode=YYYY-MM` (own NIP) and `/api/payroll/payslip/{nip}` (payroll.read);
  `/export?format=pdf|xlsx`. Groups payroll_sync_logs by THI Mart / Katering / Angsuran. UI: Portal tab "Slip Potongan",
  HRMS → Rekap Bulanan → "Slip" button.
- Ringkasan Harian: `routers/reports_extra.py`. Preview `GET /api/summary/daily`, manual `POST /api/summary/daily/send`
  (settings.manage, 1/min), cron `POST /api/cron/daily-summary` (Bearer WEBHOOK_CRON_SECRET, idempotent by X-Webhook-Id,
  background send). Schedule `.emergent/crons.yml` 17:00 Asia/Jakarta. Recipient = settings.summary_email
  (default ypitunasharapanilahi@gmail.com), editable in Pengaturan. Sent via Emergent managed email (emailer.py + email_guard.py).

## Business Division update (Bimbel/Panahan/Futsal, Kas & Bank, Lembaga billing)
- Units now: MART, KATERING, FINANCE, BIMBEL, PANAHAN, FUTSAL (revenue 4101/4201/4301/4401/4501/4601).
- `routers/division.py`: klub_programs, klub_members (tipe SISWA/ANAK_PEGAWAI/UMUM; tagih_ke_pegawai → SPP pushed as
  payroll log sumber "KLUB", Dr 1201), spp_invoices (Dr 1204 / Cr revenue on generate; pay → Dr chosen cash acct).
  Reminder: email (POST /klub/invoices/{id}/remind, cron spp-reminder 08:00 WIB, max 1×/7 days) + WhatsApp wa.me link in UI.
- cash_accounts (Rekening Kas & Bank, kode 11xx, tipe KAS/BANK/QRIS; QRIS manual = static QR image URL). POS QRIS sale
  posts to first active QRIS account. Neraca/Buku Kas include all cash accounts. POST /receivables/receive for any piutang.
- Katering pegawai → metode TAGIHAN_LEMBAGA, Dr 1205 party=unit_kerja; invoices grouped per Lembaga, paid via transfer.
  `migrate_division.py` reclassified this month's unbilled potong-gaji katering orders and seeded programs/members/accounts.
- Payroll settle takes `akun`. Slip email: POST /payroll/payslip/send-all + cron payslip-email (25th 08:00 WIB).
- Email: emailer.py uses Google SMTP when SMTP_USER + SMTP_APP_PASSWORD are set, else Emergent managed email.
- POS: member scan input (NIP / HP / email + Enter), real-time low-stock toast + cart badge.

## Struk Member via Email + Riwayat Belanja (THI Mart)
- POS sale with a member (nip): struk is NOT printed; `POST /api/sales` marks `email_status=MENGIRIM` and a background task
  emails the struk to the employee's email from HRMS (`employees.email`, filled by HRMS pull). Sale fields: `email_to`,
  `email_status` (MENGIRIM | TERKIRIM | GAGAL | TANPA_EMAIL). No email in HRMS → TANPA_EMAIL and the print dialog opens as fallback.
  Non-member sales keep the print dialog.
- Staff resend: `POST /api/sales/{id}/email` (mart.sell) — Mail button in Produk & Inventori → Penjualan list.
- Member: `GET /api/portal/sales?bulan=YYYY-MM` (own nip only), `POST /api/portal/sales/{id}/email` (own sale only, 404 otherwise).
  Portal tab "Riwayat Belanja": month filter, totals (transaksi, belanja, hemat, poin), click row → struk view (no print) + "Kirim ke Email".
- Code: backend/lib/receipt_mail.py, frontend/src/components/PurchaseHistory.tsx, Receipt.tsx (`printable` prop).
- Resend idempotency key per minute (`struk-{id}-{YYYYmmddHHMM}`) to prevent double-click duplicates.
