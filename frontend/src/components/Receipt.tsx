import { useState } from "react";
import { Printer } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/kit";
import { METODE_LABEL, num, tgl } from "@/lib/format";
import type { Sale } from "@/lib/types";

const n = (v: number) => num(v);

/** Struk penjualan. `printable=false` untuk tampilan member (struk member dikirim via email, bukan dicetak). */
export function Receipt({ sale, open, onOpenChange, printable = true, children }: {
  sale: Sale | null; open: boolean; onOpenChange: (o: boolean) => void; printable?: boolean; children?: React.ReactNode;
}) {
  const [width, setWidth] = useState<58 | 80>(58);
  if (!sale) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" data-testid="receipt-dialog">
        <DialogHeader>
          <DialogTitle>Struk Penjualan {sale.no_invoice}</DialogTitle>
        </DialogHeader>
        {sale.email_status && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-emerald-subtle px-3 py-2 text-xs text-emerald-900" data-testid="receipt-email-status">
            Struk email: <StatusBadge status={sale.email_status} /> {sale.email_to && <span className="num">{sale.email_to}</span>}
          </div>
        )}
        {(printable || children) && (
          <div className="flex gap-2">
            {printable && ([58, 80] as const).map((w) => (
              <Button key={w} size="sm" variant={width === w ? "default" : "outline"} onClick={() => setWidth(w)} data-testid={`receipt-width-${w}`}>
                {w} mm
              </Button>
            ))}
            <div className="ml-auto flex gap-2">
              {children}
              {printable && (
                <Button size="sm" className="bg-gold text-emerald-deep hover:bg-[#B38F48]" onClick={() => window.print()} data-testid="receipt-print-button">
                  <Printer className="size-4" /> Cetak
                </Button>
              )}
            </div>
          </div>
        )}
        <div className="max-h-[60vh] overflow-auto rounded-lg bg-slate-100 p-3">
          <div className="print-area mx-auto bg-[#FEFCE8] p-2 font-mono text-[11px] leading-snug text-stone-900" style={{ width: `${width}mm` }} data-testid="receipt-paper">
            <img src="/images/logo-mart.png?v=3" alt="THI Mart" className="mx-auto mb-1 h-12 w-auto object-contain" />
            <div className="text-center font-bold">THI MART</div>
            <div className="text-center">YPI Tunas Harapan Ilahi</div>
            <div className="my-1 border-t border-dashed border-stone-500" />
            <div>{sale.no_invoice}</div>
            <div>{tgl(sale.tanggal)} {sale.waktu} · {sale.shift}</div>
            <div>Kasir: {sale.kasir}</div>
            {sale.nama_member && <div>Member: {sale.nama_member}</div>}
            <div className="my-1 border-t border-dashed border-stone-500" />
            {sale.items.map((i) => (
              <div key={i.product_id}>
                <div>{i.nama}</div>
                <div className="flex justify-between"><span>{i.qty} x {n(i.harga)}</span><span>{n(i.subtotal)}</span></div>
              </div>
            ))}
            <div className="my-1 border-t border-dashed border-stone-500" />
            <div className="flex justify-between"><span>Subtotal</span><span>{n(sale.subtotal)}</span></div>
            {sale.diskon_member > 0 && <div className="flex justify-between"><span>Diskon Member</span><span>-{n(sale.diskon_member)}</span></div>}
            {sale.diskon_poin > 0 && <div className="flex justify-between"><span>Tukar Poin ({sale.poin_dipakai})</span><span>-{n(sale.diskon_poin)}</span></div>}
            <div className="flex justify-between font-bold"><span>TOTAL</span><span data-testid="receipt-total">Rp {n(sale.total)}</span></div>
            <div className="flex justify-between"><span>{METODE_LABEL[sale.metode]}</span><span>{n(sale.bayar)}</span></div>
            {sale.metode === "TUNAI" && <div className="flex justify-between"><span>Kembali</span><span>{n(sale.kembalian)}</span></div>}
            {sale.metode === "POTONG_GAJI" && <div>Status HRMS: {sale.sync_status}</div>}
            {sale.poin_didapat > 0 && <div>Poin didapat: +{sale.poin_didapat}</div>}
            <div className="my-1 border-t border-dashed border-stone-500" />
            <div className="text-center">Jazakumullah khairan</div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
