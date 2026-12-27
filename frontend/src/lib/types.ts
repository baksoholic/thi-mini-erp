// Hand-written mirrors of backend/models/schemas.py — keep in sync.
export type Unit = "MART" | "KATERING" | "FINANCE" | "BIMBEL" | "PANAHAN" | "FUTSAL";

export interface UserOut {
  user_id: string;
  email: string;
  name: string;
  picture: string | null;
  role: string;
  real_role: string;
  role_label: string;
  nip: string | null;
  view_as: string | null;
  perms: string[];
}
export interface UserAdmin {
  user_id: string;
  email: string;
  name: string;
  role: string;
  nip: string | null;
  created_at: string | null;
}
export interface Employee {
  nip: string;
  nama: string;
  unit_kerja: string;
  jabatan: string;
  no_hp: string;
  email: string;
  status_aktif: boolean;
  limit_potong_gaji: number;
  poin: number;
  deposit_saldo?: number;
  synced_at: string | null;
  sisa_limit: number | null;
}
export interface SyncResult {
  mode: string;
  total: number;
  baru: number;
  diperbarui: number;
}
export interface StudentIn {
  nis: string;
  nama: string;
  unit: string;
  kelas: string;
  ortu_nama: string;
  ortu_hp: string;
}
export interface Student extends StudentIn {
  id: string;
}
export interface ProductIn {
  kode: string;
  nama: string;
  kategori: string;
  satuan: string;
  harga_beli: number;
  harga_jual: number;
  stok_min: number;
}
export interface Product extends ProductIn {
  id: string;
  stok: number;
}
export interface StockMove {
  id: string;
  product_id: string;
  product_nama: string;
  tipe: string;
  qty: number;
  harga: number;
  nilai: number;
  supplier: string;
  bayar: string;
  lunas: boolean;
  tanggal: string;
  keterangan: string;
}
export interface SaleItem {
  product_id: string;
  kode: string;
  nama: string;
  qty: number;
  harga: number;
  hpp: number;
  subtotal: number;
}
export type PayMethod = "TUNAI" | "QRIS" | "POTONG_GAJI" | "DEPOSIT";
export interface SaleIn {
  items: { product_id: string; qty: number }[];
  metode: PayMethod;
  nip: string | null;
  poin_dipakai: number;
  bayar: number | null;
  voucher_code?: string | null;
}
export interface Sale {
  id: string;
  no_invoice: string;
  tanggal: string;
  waktu: string;
  items: SaleItem[];
  subtotal: number;
  diskon_member: number;
  diskon_poin: number;
  total: number;
  bayar: number;
  kembalian: number;
  metode: string;
  nip: string | null;
  nama_member: string | null;
  kasir: string;
  shift: string;
  poin_didapat: number;
  poin_dipakai: number;
  voucher_code?: string | null;
  voucher_nominal?: number;
  deposit_dipakai?: number;
  sisa_bayar?: number | null;
  sync_status: string | null;
  email_to: string | null;
  email_status: string | null;
}
export interface RecapRow {
  shift: string;
  kasir: string;
  metode: string;
  transaksi: number;
  total: number;
}
export interface PackageIn {
  nama: string;
  kategori: "PEGAWAI" | "SISWA";
  harga: number;
  deskripsi: string;
}
export interface Package extends PackageIn {
  id: string;
}
export interface Order {
  id: string;
  tanggal: string;
  package_id: string;
  paket_nama: string;
  kategori: string;
  customer_id: string;
  customer_nama: string;
  unit: string;
  kelas: string;
  porsi: number;
  harga: number;
  total: number;
  status: string;
  metode: string;
  billed: boolean;
  invoice_id: string | null;
}
export interface Invoice {
  id: string;
  no: string;
  periode_awal: string;
  periode_akhir: string;
  kategori: string;
  customer_id: string;
  customer_nama: string;
  unit: string;
  kelas: string;
  jumlah_porsi: number;
  total: number;
  status: string;
  order_count: number;
  created_at: string;
}
export interface KatRekapRow {
  grup: string;
  porsi: number;
  total: number;
  order: number;
}
export interface KitchenItem {
  id: string;
  nama: string;
  kategori: string;
  satuan: string;
  harga_rata: number;
  stok: number;
}
export interface KitchenMove {
  id: string;
  item_id: string;
  item_nama: string;
  tipe: string;
  qty: number;
  satuan?: string;
  harga: number;
  nilai: number;
  tanggal: string;
  keterangan: string;
}
export interface Expense {
  id: string;
  tanggal: string;
  kategori: string;
  nominal: number;
  keterangan: string;
  langsung: boolean;
  akun?: string;
  akun_beban?: string;
}
export interface MartExpense {
  id: string;
  tanggal: string;
  akun_beban: string;
  nama_beban: string;
  akun: string;
  nominal: number;
  keterangan: string;
}
export interface FinancingIn {
  nip: string | null;
  barang: string;
  kategori: string;
  harga_pokok: number;
  margin_tipe: "RP" | "PERSEN";
  margin_nilai: number;
  dp: number;
  tenor: number;
}
export interface Installment {
  ke: number;
  jatuh_tempo: string;
  nominal: number;
  margin_part: number;
  status: string;
  log_id: string | null;
}
export interface Financing {
  id: string;
  no: string;
  nip: string;
  nama: string;
  unit_kerja: string;
  barang: string;
  kategori: string;
  harga_pokok: number;
  margin_tipe: string;
  margin_nilai: number;
  margin_rp: number;
  total: number;
  dp: number;
  pokok_dibiayai: number;
  tenor: number;
  angsuran: number;
  status: string;
  tanggal_pengajuan: string;
  tanggal_disetujui: string | null;
  schedule: Installment[];
}
export interface ProcessResult {
  diproses: number;
  terkirim: number;
  gagal: number;
  total_nominal: number;
}
export interface AssetIn {
  kode: string;
  nama: string;
  unit: Unit;
  kategori: string;
  tanggal_perolehan: string;
  harga_perolehan: number;
  umur_bulan: number;
  nilai_residu: number;
  kondisi: string;
  sumber: "KAS" | "MODAL";
  akun_kas?: string;
}
export interface Asset extends AssetIn {
  id: string;
  penyusutan_bulanan: number;
  akumulasi: number;
  nilai_buku: number;
}
export interface PayrollLog {
  id: string;
  idempotency_key: string;
  periode_gaji: string;
  nip_pegawai: string;
  nama_pegawai: string;
  sumber_transaksi: string;
  referensi_invoice: string;
  nominal: number;
  keterangan: string;
  timestamp: string;
  status: string;
  attempts: number;
  last_error: string | null;
  lunas: boolean;
  sent_at: string | null;
}
export interface RekapRow {
  nip: string;
  nama: string;
  unit_kerja: string;
  thi_mart: number;
  katering: number;
  finance: number;
  klub: number;
  deposit_mart?: number;
  total: number;
  status: string;
}
export interface SettleResult {
  jumlah: number;
  total: number;
}
export interface SettingsOut {
  hrms_mode: string;
  hrms_base_url: string;
  token_set: boolean;
  token_hint: string;
  mock_fail: boolean;
  diskon_member_persen: number;
  poin_per_rupiah: number;
  nilai_poin: number;
  last_employee_sync: string | null;
  summary_email: string;
  google_client_id: string;
  google_secret_set: boolean;
  google_secret_hint: string;
  google_redirect_uri: string;
  google_enabled: boolean;
  deposit_nominal: number;
  deposit_excluded_units: string[];
  external_token_set: boolean;
  external_token_hint: string;
}

export interface DepositLog {
  id: string;
  nip: string;
  nama: string;
  unit_kerja: string;
  periode: string;
  tanggal: string;
  tipe: "MASUK" | "KELUAR";
  nominal: number;
  keterangan: string;
  created_at: string;
}

export interface Voucher {
  id: string;
  code: string;
  nip_pegawai: string;
  nama_pegawai: string;
  nominal: number;
  event_program: string;
  berlaku_mulai: string;
  expired_at: string;
  referensi_slip: string;
  status: "AKTIF" | "TERPAKAI" | "KEDALUWARSA";
  used_at: string | null;
  used_invoice: string | null;
  used_amount: number;
  created_at: string;
}

export interface PortalBenefits {
  deposit_saldo: number;
  deposit_logs: DepositLog[];
  vouchers: Voucher[];
}
export interface TestConn {
  ok: boolean;
  message: string;
}
export interface AccRow {
  akun: string;
  nama: string;
  nilai: number;
}
export interface UnitPL {
  unit: string;
  pendapatan: number;
  hpp: number;
  beban: number;
  laba_bersih: number;
}
export interface LabaRugi {
  periode_awal: string;
  periode_akhir: string;
  unit: string;
  pendapatan: AccRow[];
  total_pendapatan: number;
  hpp: AccRow[];
  total_hpp: number;
  laba_kotor: number;
  beban: AccRow[];
  total_beban: number;
  laba_bersih: number;
  margin_persen: number;
  per_unit: UnitPL[];
  hpp_mart: { stok_awal: number; pembelian: number; stok_akhir: number; hpp: number };
  hpp_katering: { pemakaian_bahan: number; biaya_langsung: number; hpp: number };
}
export interface Neraca {
  tanggal: string;
  unit: string;
  aktiva: AccRow[];
  total_aktiva: number;
  kewajiban: AccRow[];
  ekuitas: AccRow[];
  total_pasiva: number;
  balanced: boolean;
}
export interface CashLine {
  tanggal: string;
  unit: string;
  akun: string;
  ref: string;
  keterangan: string;
  masuk: number;
  keluar: number;
  saldo: number;
}
export interface CashBook {
  saldo_awal: number;
  total_masuk: number;
  total_keluar: number;
  saldo_akhir: number;
  lines: CashLine[];
}
export interface PiutangRow {
  akun: string;
  jenis: string;
  party: string;
  nama: string;
  debit: number;
  kredit: number;
  saldo: number;
}
export interface ChartPoint {
  bulan: string;
  mart: number;
  katering: number;
  finance: number;
  klub: number;
  laba: number;
}
export interface Dashboard {
  periode: string;
  omzet_bulan_ini: number;
  laba_bersih_bulan_ini: number;
  saldo_kas: number;
  piutang_pending: number;
  piutang_terkirim: number;
  piutang_gagal: number;
  nilai_inventori: number;
  pembiayaan_aktif: number;
  pembiayaan_outstanding: number;
  stok_menipis: number;
  chart: ChartPoint[];
  unit_bulan_ini: UnitPL[];
}
export interface PortalSummary {
  employee: Employee | null;
  tagihan_bulan_ini: number;
  sisa_limit: number;
  poin: number;
  nilai_poin: number;
  sales: Sale[];
  logs: PayrollLog[];
  financings: Financing[];
  orders: Order[];
}
export interface TodayOut {
  today: string;
  periode: string;
  diskon_member_persen: number;
  poin_per_rupiah: number;
  nilai_poin: number;
}
export interface PaySlipItem {
  tanggal: string;
  referensi: string;
  keterangan: string;
  nominal: number;
  status: string;
}
export interface PaySlipGroup {
  sumber: string;
  label: string;
  items: PaySlipItem[];
  subtotal: number;
}
export interface PaySlip {
  periode: string;
  nip: string;
  nama: string;
  unit_kerja: string;
  jabatan: string;
  limit_potong_gaji: number;
  groups: PaySlipGroup[];
  total: number;
  belum_terkirim: number;
}
export interface DailySummary {
  tanggal: string;
  penjualan: { metode: string; transaksi: number; total: number }[];
  total_penjualan: number;
  transaksi: number;
  porsi_katering: number;
  per_unit: UnitPL[];
  total_pendapatan: number;
  laba_bersih: number;
  stok_menipis: { nama: string; stok: number; stok_min: number; satuan: string }[];
  sync_bermasalah: { nama: string; sumber: string; referensi: string; nominal: number; status: string; error: string }[];
}
export interface SendResult {
  to: string;
  email_id: string;
  tanggal: string;
}
export interface ProgramIn {
  unit: "BIMBEL" | "PANAHAN" | "FUTSAL";
  nama: string;
  biaya_bulanan: number;
  jadwal: string;
  pelatih: string;
}
export interface Program extends ProgramIn {
  id: string;
}
export interface MemberIn {
  nama: string;
  program_id: string;
  tipe: "SISWA" | "ANAK_PEGAWAI" | "UMUM";
  nip_pegawai: string | null;
  tagih_ke_pegawai: boolean;
  ortu_nama: string;
  email: string;
  hp: string;
  aktif: boolean;
}
export interface Member extends MemberIn {
  id: string;
  no_member: string;
  unit: string;
  program_nama: string;
  tgl_daftar: string;
}
export interface SppInvoice {
  id: string;
  no: string;
  periode: string;
  member_id: string;
  member_nama: string;
  unit: string;
  program_nama: string;
  nominal: number;
  status: string;
  jatuh_tempo: string;
  email: string;
  hp: string;
  ortu_nama: string;
  reminder_count: number;
  last_reminder: string | null;
}
export interface CashAccountIn {
  kode: string;
  nama: string;
  tipe: "KAS" | "BANK" | "QRIS";
  no_rekening: string;
  atas_nama: string;
  qris_image_url: string;
  aktif: boolean;
}
export interface CashAccount extends CashAccountIn {
  id: string;
  saldo: number;
}
export interface OkOut {
  ok: boolean;
  message: string;
}
// member_recap.py
export interface TopItem {
  nama: string;
  qty: number;
  total: number;
}
export interface MemberRecap {
  nip: string;
  nama: string;
  email: string;
  periode: string;
  transaksi: number;
  total_belanja: number;
  hemat: number;
  poin_didapat: number;
  poin_dipakai: number;
  saldo_poin: number;
  top_items: TopItem[];
}
