import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { apiGet } from "@/lib/api";
import { useToday } from "@/lib/auth";
import type { PaySlip } from "@/lib/types";
import { bulan, rp, tgl } from "@/lib/format";
import { Empty, ExportButtons, Loading, Money, StatusBadge } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Slip Potongan Gaji — `base` is "/portal/payslip" (own) or "/payroll/payslip/{nip}" (staff). */
export function PaySlipView({ base, initialPeriode }: { base: string; initialPeriode?: string }) {
  const { data: today } = useToday();
  const [per, setPer] = useState(initialPeriode ?? "");
  const p = per || today?.periode || "";
  const { data, isLoading } = useQuery({ queryKey: ["payslip", base, p], queryFn: () => apiGet<PaySlip>(`${base}?periode=${p}`), enabled: !!p });
  return (
    <div data-testid="payslip-view" className="min-w-0">
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <Input type="month" value={p} onChange={(e) => setPer(e.target.value)} className="h-9 w-44" data-testid="payslip-periode-input" />
        <ExportButtons path={`${base}/export?periode=${p}`} testid="payslip-export" />
        <Button size="sm" variant="outline" onClick={() => window.print()} data-testid="payslip-print-button"><Printer className="size-4" /> Cetak</Button>
      </div>
      {isLoading || !data ? <Loading /> : (
        <div className="print-area w-full overflow-hidden rounded-2xl border border-emerald-900/10 bg-white">
          <div className="islamic-pattern flex flex-wrap items-end justify-between gap-3 bg-emerald-brand px-5 py-4 text-white">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#F7D78A]">Slip Potongan Gaji · Unit Usaha</div>
              <div className="text-lg font-bold" data-testid="payslip-nama">{data.nama}</div>
              <div className="text-xs text-emerald-100">NIP {data.nip} · {data.jabatan} · {data.unit_kerja}</div>
            </div>
            <div className="text-right">
              <div className="text-xs text-emerald-100">Periode gaji</div>
              <div className="font-semibold" data-testid="payslip-periode">{bulan(data.periode)}</div>
            </div>
          </div>
          <div className="space-y-5 p-5">
            {data.groups.map((g) => (
              <div key={g.sumber} data-testid={`payslip-group-${g.sumber}`}>
                <div className="mb-1 flex items-center justify-between border-b pb-1">
                  <span className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">{g.label}</span>
                  <Money v={g.subtotal} className="text-sm font-semibold" />
                </div>
                {g.items.length === 0 ? <div className="py-2 text-xs text-slate-400">Tidak ada potongan</div> : g.items.map((i) => (
                  <div key={i.referensi} className="flex items-center gap-3 py-1.5 text-sm">
                    <span className="w-24 shrink-0 text-xs text-slate-500">{tgl(i.tanggal)}</span>
                    <span className="min-w-0 flex-1 truncate">{i.keterangan}<span className="num ml-2 text-[11px] text-slate-400">{i.referensi}</span></span>
                    <StatusBadge status={i.status} />
                    <Money v={i.nominal} className="w-28 text-right" />
                  </div>
                ))}
              </div>
            ))}
            {data.total === 0 && <Empty text="Belum ada potongan gaji pada periode ini." />}
            <div className="flex items-center justify-between rounded-xl bg-emerald-subtle px-4 py-3">
              <div>
                <div className="font-semibold text-emerald-brand">Total Potongan Gaji</div>
                <div className="text-xs text-slate-500">Limit bulanan {rp(data.limit_potong_gaji)}{data.belum_terkirim > 0 && ` · ${rp(data.belum_terkirim)} belum terkirim ke HRMS`}</div>
              </div>
              <span className="num text-xl font-bold text-emerald-brand" data-testid="payslip-total">{rp(data.total)}</span>
            </div>
            <p className="text-[11px] text-slate-400">Cocokkan total ini dengan baris "Potongan Unit Usaha" pada slip gaji HRMS Anda.</p>
          </div>
        </div>
      )}
    </div>
  );
}
