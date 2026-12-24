import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Mail } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import type { Sale } from "@/lib/types";
import { errMsg, METODE_LABEL, num, rp, tgl } from "@/lib/format";
import { Empty, Loading, Money, Panel, StatusBadge } from "@/components/kit";
import { Receipt } from "@/components/Receipt";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** Riwayat belanja THI Mart milik member yang login + lihat struk & kirim ulang ke email HRMS. */
export function PurchaseHistory({ email, defaultMonth }: { email: string; defaultMonth: string }) {
  const [bulan, setBulan] = useState(defaultMonth);
  const [open, setOpen] = useState<Sale | null>(null);
  const { data: sales = [], isLoading } = useQuery({
    queryKey: ["portal", "sales", bulan],
    queryFn: () => apiGet<Sale[]>(`/portal/sales${bulan ? `?bulan=${bulan}` : ""}`),
  });
  const resend = useMutation({
    mutationFn: (id: string) => apiPost<Sale>(`/portal/sales/${id}/email`, {}),
    onSuccess: (s) => {
      setOpen(s);
      queryClient.invalidateQueries({ queryKey: ["portal", "sales"] });
      if (s.email_status === "TERKIRIM") toast.success(`Struk ${s.no_invoice} dikirim ke ${s.email_to}`);
      else toast.error("Gagal mengirim struk, coba lagi nanti");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const total = sales.reduce((s, x) => s + x.total, 0);
  const hemat = sales.reduce((s, x) => s + x.diskon_member + x.diskon_poin, 0);
  const poin = sales.reduce((s, x) => s + x.poin_didapat, 0);

  return (
    <Panel testid="portal-purchase-history"
      title="Riwayat Belanja THI Mart"
      action={
        <div className="flex items-center gap-2">
          <Input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} className="h-8 w-40" data-testid="history-month-input" />
          <Button size="sm" variant={bulan ? "outline" : "default"} onClick={() => setBulan("")} data-testid="history-all-button">Semua</Button>
        </div>
      }>
      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-emerald-subtle px-4 py-3 text-sm text-emerald-900">
        <div>Transaksi <b className="num" data-testid="history-count">{sales.length}</b></div>
        <div>Total belanja <b className="num" data-testid="history-total">{rp(total)}</b></div>
        <div>Hemat <b className="num" data-testid="history-saving">{rp(hemat)}</b></div>
        <div>Poin didapat <b className="num" data-testid="history-points">+{num(poin)}</b></div>
        <div className="flex items-center gap-1.5 text-xs text-emerald-800 sm:ml-auto" data-testid="history-email-target">
          <Mail className="size-3.5" />{email ? <>Struk dikirim ke <b>{email}</b> (data HRMS)</> : "Email belum tercatat di HRMS"}
        </div>
      </div>
      {isLoading ? <Loading /> : sales.length === 0 ? <Empty text="Belum ada belanja pada periode ini." /> : (
        <Table>
          <TableHeader><TableRow><TableHead>Tanggal</TableHead><TableHead>No.</TableHead><TableHead>Barang</TableHead><TableHead>Metode</TableHead><TableHead>Struk Email</TableHead><TableHead className="text-right">Poin</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader>
          <TableBody>
            {sales.map((s) => (
              <TableRow key={s.id} onClick={() => setOpen(s)} className="cursor-pointer transition-colors duration-150 hover:bg-emerald-50/60" data-testid={`history-row-${s.no_invoice}`}>
                <TableCell className="whitespace-nowrap">{tgl(s.tanggal)} <span className="text-xs text-slate-400">{s.waktu}</span></TableCell>
                <TableCell className="num text-xs">{s.no_invoice}</TableCell>
                <TableCell className="max-w-[240px] truncate text-xs">{s.items.map((i) => `${i.qty}× ${i.nama}`).join(", ")}</TableCell>
                <TableCell className="text-xs">{METODE_LABEL[s.metode]}</TableCell>
                <TableCell>{s.email_status ? <StatusBadge status={s.email_status} /> : <span className="text-xs text-slate-400">-</span>}</TableCell>
                <TableCell className="num text-right text-emerald-700">+{s.poin_didapat}</TableCell>
                <TableCell className="text-right"><Money v={s.total} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Receipt sale={open} open={!!open} printable={false} onOpenChange={(o) => !o && setOpen(null)}>
        {open && email && (
          <Button size="sm" onClick={() => resend.mutate(open.id)} disabled={resend.isPending} data-testid="history-resend-button">
            <Mail className="size-4" /> {resend.isPending ? "Mengirim…" : "Kirim ke Email"}
          </Button>
        )}
      </Receipt>
    </Panel>
  );
}
