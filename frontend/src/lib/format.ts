const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export function rp(n: number | null | undefined): string {
  const v = Math.round(Number(n ?? 0));
  const s = Math.abs(v).toLocaleString("id-ID");
  return v < 0 ? `-Rp ${s}` : `Rp ${s}`;
}

export function num(n: number | null | undefined, digits = 0): string {
  return Number(n ?? 0).toLocaleString("id-ID", { maximumFractionDigits: digits });
}

/** "2026-10-24" or ISO datetime → "24 Okt 2026" */
export function tgl(d: string | null | undefined): string {
  if (!d) return "-";
  const [y, m, day] = d.slice(0, 10).split("-");
  return `${day} ${BULAN[Number(m) - 1]} ${y}`;
}

export function tglJam(d: string | null | undefined): string {
  if (!d) return "-";
  return `${tgl(d)} ${d.slice(11, 16)} WIB`;
}

/** "2026-10" → "Okt 2026" */
export function bulan(p: string): string {
  const [y, m] = p.split("-");
  return `${BULAN[Number(m) - 1]} ${y}`;
}

export const UNIT_LABEL: Record<string, string> = {
  MART: "THI Mart",
  KATERING: "Katering",
  FINANCE: "Finance",
  BIMBEL: "Bimbel",
  PANAHAN: "Sekolah Panahan",
  FUTSAL: "Sekolah Futsal",
  KONSOLIDASI: "Konsolidasi",
};
export const METODE_LABEL: Record<string, string> = {
  TUNAI: "Tunai",
  QRIS: "QRIS/Transfer",
  TRANSFER: "Transfer",
  POTONG_GAJI: "Potong Gaji (HRMS)",
  DEPOSIT: "Deposit THI Mart",
  TAGIHAN: "Tagihan Bulanan",
  TAGIHAN_LEMBAGA: "Tagihan Lembaga",
  HUTANG: "Hutang (Tempo)",
};
export const SUMBER_LABEL: Record<string, string> = { THI_MART: "THI Mart", DEPOSIT_MART: "Deposit THI Mart", KATERING: "Katering", FINANCE: "Finance", KLUB: "Klub/Bimbel" };
export const UNIT_OPTIONS: [string, string][] = [["MART", "THI Mart"], ["KATERING", "Katering"], ["FINANCE", "Finance"], ["BIMBEL", "Bimbel"], ["PANAHAN", "Sekolah Panahan"], ["FUTSAL", "Sekolah Futsal"]];
export const BEBAN_OPTIONS: [string, string][] = [
  ["6101", "Beban Operasional Lainnya"],
  ["6102", "Beban Gaji & Honor"],
  ["6103", "Beban Listrik, Air & Internet"],
  ["6104", "Beban Sewa & Pemeliharaan"],
  ["6105", "Beban Perlengkapan & Kemasan"],
];
export const UNIT_KERJA = ["TK", "RA HK", "SDIT MOTHI", "SDIT THI", "SMPIT HATHI", "SMAIT", "Yayasan"];
export const UNIT_SEKOLAH = ["TK", "RA HK", "SDIT MOTHI", "SDIT THI", "SMPIT HATHI", "SMAIT"];
export const ROLE_OPTIONS: Record<string, string> = {
  super_admin: "Super Admin / Kabid Usaha",
  admin_keuangan: "Admin Keuangan / Akuntansi",
  kasir: "Kasir THI Mart",
  admin_katering: "Admin Katering",
  admin_finance: "Admin Finance/Pembiayaan",
  pegawai: "Pegawai (Member)",
  pending: "Menunggu Persetujuan",
};

export function errMsg(e: unknown): string {
  const body = (e as { body?: { detail?: unknown } })?.body;
  const d = body?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x: { msg?: string }) => x.msg).join(", ");
  return "Terjadi kesalahan, coba lagi.";
}

export function download(path: string): void {
  window.location.href = `/api${path}`;
}

export function monthRange(offset = 0): [string, string] {
  const d = new Date();
  const first = new Date(d.getFullYear(), d.getMonth() + offset, 1);
  const last = new Date(d.getFullYear(), d.getMonth() + offset + 1, 0);
  const f = (x: Date) =>
    `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  return [f(first), f(last)];
}
