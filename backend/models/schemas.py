"""Pydantic v2 request/response models. Mirrored by hand in frontend/src/lib/types.ts."""
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class M(BaseModel):
    model_config = ConfigDict(extra="ignore")


# ---------- auth / users ----------
class UserOut(M):
    user_id: str
    email: str
    name: str = ""
    picture: Optional[str] = None
    role: str
    real_role: str
    role_label: str
    nip: Optional[str] = None
    view_as: Optional[str] = None
    perms: list[str] = []


class TodayOut(M):
    today: str
    periode: str
    diskon_member_persen: float
    poin_per_rupiah: int
    nilai_poin: int


class LoginIn(M):
    email: EmailStr
    password: str = Field(min_length=1)


class RegisterIn(M):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)


class ViewAsIn(M):
    role: Optional[str] = None
    nip: Optional[str] = None


class UserAdmin(M):
    user_id: str
    email: str
    name: str = ""
    role: str
    nip: Optional[str] = None
    created_at: Optional[str] = None


class UserPatch(M):
    role: str
    nip: Optional[str] = None


class UserCreate(M):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    role: str = "kasir"
    nip: Optional[str] = None


class UserPasswordReset(M):
    password: str = Field(min_length=6, max_length=128)


# ---------- master ----------
class Employee(M):
    nip: str
    nama: str
    unit_kerja: str
    jabatan: str = ""
    no_hp: str = ""
    email: str = ""
    status_aktif: bool = True
    limit_potong_gaji: float = 0
    poin: int = 0
    deposit_saldo: float = 0
    synced_at: Optional[str] = None
    sisa_limit: Optional[float] = None


class SyncResult(M):
    mode: str
    total: int
    baru: int
    diperbarui: int


class StudentIn(M):
    nis: str
    nama: str
    unit: str
    kelas: str
    ortu_nama: str = ""
    ortu_hp: str = ""


class Student(StudentIn):
    id: str


# ---------- THI Mart ----------
class ProductIn(M):
    kode: str
    nama: str
    kategori: str
    satuan: str = "pcs"
    harga_beli: float = Field(ge=0)
    harga_jual: float = Field(ge=0)
    stok_min: int = 5


class Product(ProductIn):
    id: str
    stok: int = 0


class StockMoveIn(M):
    product_id: str
    tipe: Literal["MASUK", "KELUAR"]
    qty: int = Field(gt=0)
    harga: Optional[float] = None
    supplier: str = ""
    bayar: Literal["TUNAI", "TRANSFER", "HUTANG"] = "TUNAI"
    keterangan: str = ""


class OpnameItem(M):
    product_id: str
    stok_fisik: int = Field(ge=0)


class OpnameIn(M):
    items: list[OpnameItem]
    keterangan: str = "Stock opname"


class StockMove(M):
    id: str
    product_id: str
    product_nama: str
    tipe: str
    qty: int
    harga: float
    nilai: float
    supplier: str = ""
    bayar: str = ""
    lunas: bool = True
    tanggal: str
    keterangan: str = ""


class SaleItemIn(M):
    product_id: str
    qty: int = Field(gt=0)


class SaleIn(M):
    items: list[SaleItemIn] = Field(min_length=1)
    metode: Literal["TUNAI", "QRIS", "POTONG_GAJI", "DEPOSIT"]
    nip: Optional[str] = None
    poin_dipakai: int = Field(0, ge=0)
    bayar: Optional[float] = None
    voucher_code: Optional[str] = None


class SaleItem(M):
    product_id: str
    kode: str
    nama: str
    qty: int
    harga: float
    hpp: float
    subtotal: float


class Sale(M):
    id: str
    no_invoice: str
    tanggal: str
    waktu: str
    items: list[SaleItem]
    subtotal: float
    diskon_member: float
    diskon_poin: float
    total: float
    bayar: float
    kembalian: float
    metode: str
    nip: Optional[str] = None
    nama_member: Optional[str] = None
    kasir: str
    shift: str
    poin_didapat: int = 0
    poin_dipakai: int = 0
    voucher_code: Optional[str] = None
    voucher_nominal: float = 0
    deposit_dipakai: float = 0
    sisa_bayar: Optional[float] = None
    sync_status: Optional[str] = None
    email_to: Optional[str] = None
    email_status: Optional[str] = None  # MENGIRIM | TERKIRIM | GAGAL | TANPA_EMAIL


class RecapRow(M):
    shift: str
    kasir: str
    metode: str
    transaksi: int
    total: float


# ---------- Katering ----------
class PackageIn(M):
    nama: str
    kategori: Literal["PEGAWAI", "SISWA"]
    harga: float = Field(gt=0)
    deskripsi: str = ""


class Package(PackageIn):
    id: str


class OrderIn(M):
    tanggal: str
    package_id: str
    customer_id: str
    porsi: int = Field(gt=0)
    harga: Optional[float] = None
    metode: Literal["TUNAI", "TRANSFER", "POTONG_GAJI", "TAGIHAN", "TAGIHAN_LEMBAGA"]


class Order(M):
    id: str
    tanggal: str
    package_id: str
    paket_nama: str
    kategori: str
    customer_id: str
    customer_nama: str
    unit: str
    kelas: str = ""
    porsi: int
    harga: float
    total: float
    status: str
    metode: str
    billed: bool = False
    invoice_id: Optional[str] = None


class StatusIn(M):
    status: str


class InvoiceGenIn(M):
    periode_awal: str
    periode_akhir: str
    kategori: Literal["PEGAWAI", "SISWA"]


class Invoice(M):
    id: str
    no: str
    periode_awal: str
    periode_akhir: str
    kategori: str
    customer_id: str
    customer_nama: str
    unit: str
    kelas: str = ""
    jumlah_porsi: int
    total: float
    status: str
    order_count: int
    created_at: str


class PayIn(M):
    akun: str = "1102"


class KatRekapRow(M):
    grup: str
    porsi: int
    total: float
    order: int


class KitchenItemIn(M):
    nama: str
    kategori: str
    satuan: str = "kg"
    harga_rata: float = 0


class KitchenItem(KitchenItemIn):
    id: str
    stok: float = 0


class KitchenMoveIn(M):
    item_id: str
    tipe: Literal["BELI", "PAKAI"]
    qty: float = Field(gt=0)
    harga: Optional[float] = None
    keterangan: str = ""
    akun: str = "1101"


class KitchenOpnameItem(M):
    item_id: str
    stok_fisik: float = Field(ge=0)


class KitchenOpnameIn(M):
    items: list[KitchenOpnameItem]


class KitchenMove(M):
    id: str
    item_id: str
    item_nama: str
    tipe: str
    qty: float
    satuan: str = ""
    harga: float
    nilai: float
    tanggal: str
    keterangan: str = ""


class ExpenseIn(M):
    kategori: str
    nominal: float = Field(gt=0)
    keterangan: str = ""
    langsung: bool = False
    akun: str = "1101"
    akun_beban: str = "6101"


class Expense(ExpenseIn):
    id: str
    tanggal: str


class MartExpenseIn(M):
    akun_beban: str = "6101"
    akun: str = "1101"
    nominal: float = Field(gt=0)
    keterangan: str = ""


class MartExpense(M):
    id: str
    tanggal: str
    akun_beban: str
    nama_beban: str
    akun: str
    nominal: float
    keterangan: str


# ---------- Finance ----------
class FinancingIn(M):
    nip: Optional[str] = None
    barang: str
    kategori: str
    harga_pokok: float = Field(gt=0)
    margin_tipe: Literal["RP", "PERSEN"] = "PERSEN"
    margin_nilai: float = Field(ge=0)
    dp: float = Field(0, ge=0)
    tenor: int = Field(gt=0, le=60)


class Installment(M):
    ke: int
    jatuh_tempo: str
    nominal: float
    margin_part: float
    status: str
    log_id: Optional[str] = None


class Financing(M):
    id: str
    no: str
    nip: str
    nama: str
    unit_kerja: str = ""
    barang: str
    kategori: str
    harga_pokok: float
    margin_tipe: str
    margin_nilai: float
    margin_rp: float
    total: float
    dp: float
    pokok_dibiayai: float
    tenor: int
    angsuran: float
    status: str
    tanggal_pengajuan: str
    tanggal_disetujui: Optional[str] = None
    schedule: list[Installment] = []


class ProcessResult(M):
    diproses: int
    terkirim: int
    gagal: int
    total_nominal: float


class ApproveFinancingIn(M):
    akun_pencairan: str = "1102"
    akun_dp: str = "1101"


# ---------- Assets ----------
class AssetIn(M):
    kode: str
    nama: str
    unit: Literal["MART", "KATERING", "FINANCE", "BIMBEL", "PANAHAN", "FUTSAL"]
    kategori: str = ""
    tanggal_perolehan: str
    harga_perolehan: float = Field(gt=0)
    umur_bulan: int = Field(gt=0)
    nilai_residu: float = Field(0, ge=0)
    kondisi: str = "Baik"
    sumber: Literal["KAS", "MODAL"] = "KAS"
    akun_kas: str = "1102"


class Asset(AssetIn):
    id: str
    penyusutan_bulanan: float = 0
    akumulasi: float = 0
    nilai_buku: float = 0


# ---------- Payroll / HRMS ----------
class PayrollLog(M):
    id: str
    idempotency_key: str
    periode_gaji: str
    nip_pegawai: str
    nama_pegawai: str
    sumber_transaksi: str
    referensi_invoice: str
    nominal: float
    keterangan: str
    timestamp: str
    status: str
    attempts: int = 0
    last_error: Optional[str] = None
    lunas: bool = False
    sent_at: Optional[str] = None


class RekapRow(M):
    nip: str
    nama: str
    unit_kerja: str
    thi_mart: float
    katering: float
    finance: float
    klub: float = 0
    deposit_mart: float = 0
    total: float
    status: str


class SettleIn(M):
    periode: str
    akun: str = "1102"


class SettleResult(M):
    jumlah: int
    total: float


class SettingsOut(M):
    hrms_mode: str
    hrms_base_url: str
    token_set: bool
    token_hint: str
    mock_fail: bool
    diskon_member_persen: float
    poin_per_rupiah: int
    nilai_poin: int
    last_employee_sync: Optional[str] = None
    summary_email: str = "ypitunasharapanilahi@gmail.com"
    google_client_id: str = ""
    google_secret_set: bool = False
    google_secret_hint: str = ""
    google_redirect_uri: str = ""
    google_enabled: bool = False
    deposit_nominal: float = 50000
    deposit_excluded_units: list[str] = []
    external_token_set: bool = False
    external_token_hint: str = ""


class SettingsIn(M):
    hrms_mode: Optional[Literal["MOCK", "LIVE"]] = None
    hrms_base_url: Optional[str] = None
    hrms_token: Optional[str] = None
    mock_fail: Optional[bool] = None
    diskon_member_persen: Optional[float] = Field(None, ge=0, le=50)
    poin_per_rupiah: Optional[int] = Field(None, gt=0)
    nilai_poin: Optional[int] = Field(None, ge=0)
    summary_email: Optional[EmailStr] = None
    google_client_id: Optional[str] = None
    google_client_secret: Optional[str] = None
    google_redirect_uri: Optional[str] = None
    deposit_nominal: Optional[float] = Field(None, ge=0)
    deposit_excluded_units: Optional[list[str]] = None
    external_api_token: Optional[str] = None


class TestConn(M):
    ok: bool
    message: str


# ---------- Accounting ----------
class AccRow(M):
    akun: str
    nama: str
    nilai: float


class UnitPL(M):
    unit: str
    pendapatan: float
    hpp: float
    beban: float
    laba_bersih: float


class HppMart(M):
    stok_awal: float
    pembelian: float
    stok_akhir: float
    hpp: float


class HppKatering(M):
    pemakaian_bahan: float
    biaya_langsung: float
    hpp: float


class LabaRugi(M):
    periode_awal: str
    periode_akhir: str
    unit: str
    pendapatan: list[AccRow]
    total_pendapatan: float
    hpp: list[AccRow]
    total_hpp: float
    laba_kotor: float
    beban: list[AccRow]
    total_beban: float
    laba_bersih: float
    margin_persen: float
    per_unit: list[UnitPL]
    hpp_mart: HppMart
    hpp_katering: HppKatering


class Neraca(M):
    tanggal: str
    unit: str
    aktiva: list[AccRow]
    total_aktiva: float
    kewajiban: list[AccRow]
    ekuitas: list[AccRow]
    total_pasiva: float
    balanced: bool


class CashLine(M):
    tanggal: str
    unit: str
    akun: str
    ref: str
    keterangan: str
    masuk: float
    keluar: float
    saldo: float


class CashBook(M):
    saldo_awal: float
    total_masuk: float
    total_keluar: float
    saldo_akhir: float
    lines: list[CashLine]


class CashIn(M):
    unit: Literal["MART", "KATERING", "FINANCE", "BIMBEL", "PANAHAN", "FUTSAL"]
    akun: str = "1101"
    kategori: Literal["BEBAN_OPERASIONAL", "SETORAN_MODAL"]
    akun_beban: str = "6101"
    nominal: float = Field(gt=0)
    keterangan: str


class PiutangRow(M):
    akun: str
    jenis: str
    party: str
    nama: str
    debit: float
    kredit: float
    saldo: float


class ChartPoint(M):
    bulan: str
    mart: float
    katering: float
    finance: float
    klub: float = 0
    laba: float


class Dashboard(M):
    periode: str
    omzet_bulan_ini: float
    laba_bersih_bulan_ini: float
    saldo_kas: float
    piutang_pending: float
    piutang_terkirim: float
    piutang_gagal: float
    nilai_inventori: float
    pembiayaan_aktif: int
    pembiayaan_outstanding: float
    stok_menipis: int
    chart: list[ChartPoint]
    unit_bulan_ini: list[UnitPL]


# ---------- Portal ----------
class PortalSummary(M):
    employee: Optional[Employee] = None
    tagihan_bulan_ini: float = 0
    sisa_limit: float = 0
    poin: int = 0
    nilai_poin: int = 100
    sales: list[Sale] = []
    logs: list[PayrollLog] = []
    financings: list[Financing] = []
    orders: list[Order] = []


class PortalOrderIn(M):
    tanggal: str
    package_id: str
    porsi: int = Field(gt=0, le=10)
    metode: Literal["TUNAI", "TAGIHAN_LEMBAGA"] = "TAGIHAN_LEMBAGA"


class PaySlipItem(M):
    tanggal: str
    referensi: str
    keterangan: str
    nominal: float
    status: str


class PaySlipGroup(M):
    sumber: str
    label: str
    items: list[PaySlipItem]
    subtotal: float


class PaySlip(M):
    periode: str
    nip: str
    nama: str
    unit_kerja: str
    jabatan: str = ""
    limit_potong_gaji: float = 0
    groups: list[PaySlipGroup]
    total: float
    belum_terkirim: float


class SummarySale(M):
    metode: str
    transaksi: int
    total: float


class SummaryLow(M):
    nama: str
    stok: int
    stok_min: int
    satuan: str


class SummaryFail(M):
    nama: str
    sumber: str
    referensi: str
    nominal: float
    status: str
    error: str = ""


class DailySummary(M):
    tanggal: str
    penjualan: list[SummarySale]
    total_penjualan: float
    transaksi: int
    porsi_katering: int
    per_unit: list[UnitPL]
    total_pendapatan: float
    laba_bersih: float
    stok_menipis: list[SummaryLow]
    sync_bermasalah: list[SummaryFail]


class SendResult(M):
    to: str
    email_id: str
    tanggal: str
