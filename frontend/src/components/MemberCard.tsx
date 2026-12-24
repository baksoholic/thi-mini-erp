import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Printer } from "lucide-react";
import type { Employee } from "@/lib/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

/** Kartu member pegawai ukuran ID-1 (85.6 × 54 mm). QR berisi NIP — scanner kasir mengetik NIP + Enter ke kolom scan member POS. */
export function MemberCard({ e }: { e: Employee }) {
  return (
    <div className="member-card relative flex shrink-0 overflow-hidden rounded-[3.2mm] bg-emerald-deep text-white shadow-lg"
      style={{ width: "85.6mm", height: "54mm" }} data-testid={`member-card-${e.nip}`}>
      <div className="islamic-pattern absolute inset-0 opacity-70" />
      <div className="absolute -right-10 -top-12 size-40 rounded-full bg-emerald-2/40" />
      <div className="relative flex flex-1 flex-col justify-between p-[4mm]">
        <div>
          <div className="text-[7px] font-semibold uppercase tracking-[0.22em] text-gold-bright">Kartu Member · THI Mart</div>
          <div className="text-[8px] text-white/70">YPI Tunas Harapan Ilahi</div>
        </div>
        <div className="min-w-0">
          <div className="truncate text-[12px] font-bold leading-tight" data-testid={`member-card-name-${e.nip}`}>{e.nama}</div>
          <div className="truncate text-[8px] text-white/75">{e.jabatan} · {e.unit_kerja}</div>
          <div className="num mt-1 text-[10px] font-semibold tracking-wider text-gold-bright">{e.nip}</div>
        </div>
      </div>
      <div className="relative flex flex-col items-center justify-center gap-1 pr-[4mm]">
        <div className="rounded-[1.5mm] bg-white p-[1.5mm]">
          <QRCodeSVG value={e.nip} size={88} level="M" data-testid={`member-card-qr-${e.nip}`} />
        </div>
        <div className="text-[6.5px] text-white/70">Scan di kasir</div>
      </div>
    </div>
  );
}

/** Dialog cetak kartu (satu atau banyak). Cetak pada kertas A4 lalu potong, atau langsung ke printer kartu PVC. */
export function MemberCardsDialog({ employees, open, onOpenChange }: { employees: Employee[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [cols, setCols] = useState<1 | 2>(employees.length > 1 ? 2 : 1);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-3xl" data-testid="member-cards-dialog">
        <DialogHeader><DialogTitle>Cetak Kartu Member ({employees.length})</DialogTitle></DialogHeader>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          {employees.length > 1 && ([1, 2] as const).map((c) => (
            <Button key={c} size="sm" variant={cols === c ? "default" : "outline"} onClick={() => setCols(c)} data-testid={`member-cards-cols-${c}`}>
              {c === 1 ? "1 kolom (printer kartu)" : "2 kolom (A4, potong)"}
            </Button>
          ))}
          <span className="hidden sm:inline">QR berisi NIP pegawai — bisa di-scan scanner kasir atau difoto dari HP member.</span>
          <Button size="sm" className="ml-auto bg-gold text-emerald-deep hover:bg-[#B38F48]" onClick={() => window.print()} data-testid="member-cards-print-button">
            <Printer className="size-4" /> Cetak
          </Button>
        </div>
        <div className="max-h-[65vh] overflow-auto rounded-lg bg-slate-100 p-4">
          <div className="print-area mx-auto grid w-fit gap-[4mm] bg-white p-[4mm]" style={{ gridTemplateColumns: `repeat(${cols}, 85.6mm)` }}>
            {employees.map((e) => <MemberCard key={e.nip} e={e} />)}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
