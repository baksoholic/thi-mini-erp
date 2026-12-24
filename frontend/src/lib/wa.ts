import type { Sale } from "@/lib/types";
import { METODE_LABEL, rp, tgl } from "@/lib/format";

/** wa.me link (manual send — opens WhatsApp with the message pre-filled; no WhatsApp API). */
export function waUrl(hp: string, msg: string): string {
  const n = (hp || "").replace(/\D/g, "").replace(/^0/, "62");
  return `https://wa.me/${n}?text=${encodeURIComponent(msg)}`;
}

export function receiptWaText(s: Sale): string {
  const lines = [
    `Assalamu'alaikum ${s.nama_member ?? "Bapak/Ibu"}, berikut struk belanja THI Mart:`,
    `*${s.no_invoice}* · ${tgl(s.tanggal)} ${s.waktu}`,
    "",
    ...s.items.map((i) => `• ${i.qty}× ${i.nama} = ${rp(i.subtotal)}`),
    "",
    `Subtotal: ${rp(s.subtotal)}`,
    ...(s.diskon_member > 0 ? [`Diskon member: -${rp(s.diskon_member)}`] : []),
    ...(s.diskon_poin > 0 ? [`Tukar ${s.poin_dipakai} poin: -${rp(s.diskon_poin)}`] : []),
    `*TOTAL: ${rp(s.total)}*`,
    `Bayar: ${METODE_LABEL[s.metode] ?? s.metode}`,
    ...(s.poin_didapat > 0 ? [`Poin didapat: +${s.poin_didapat}`] : []),
    "",
    "Jazakumullah khairan — THI Mart, Business Division YPI THI",
  ];
  return lines.join("\n");
}

export const receiptWaUrl = (s: Sale, hp: string) => waUrl(hp, receiptWaText(s));
