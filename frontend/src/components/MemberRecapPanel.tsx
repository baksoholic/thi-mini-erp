import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Send } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api";
import type { MemberRecap, OkOut } from "@/lib/types";
import { bulan as bulanLabel, errMsg, num } from "@/lib/format";
import { Empty, Loading, Money, Panel } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** Rekap Belanja Bulanan: preview per member + kirim email sekarang (otomatis tiap hari terakhir bulan 17.00 WIB). */
export function MemberRecapPanel({ defaultMonth }: { defaultMonth: string }) {
  const [periode, setPeriode] = useState(defaultMonth);
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["member-recap", periode],
    queryFn: () => apiGet<MemberRecap[]>(`/members/recap?periode=${periode}`),
    enabled: !!periode,
  });
  const send = useMutation({
    mutationFn: () => apiPost<OkOut>("/members/recap/send", { periode }),
    onSuccess: (r) => toast.success(r.message),
    onError: (e) => toast.error(errMsg(e)),
  });
  const withEmail = rows.filter((r) => r.email).length;
  return (
    <Panel testid="member-recap-panel" title="Rekap Belanja & Poin Bulanan"
      action={
        <div className="flex items-center gap-2">
          <Input type="month" value={periode} onChange={(e) => setPeriode(e.target.value)} className="h-8 w-40" data-testid="member-recap-month" />
          <Button size="sm" onClick={() => send.mutate()} disabled={send.isPending || withEmail === 0} data-testid="member-recap-send-button">
            <Send className="size-4" /> Kirim ke {withEmail} member
          </Button>
        </div>
      }>
      <p className="mb-3 text-xs text-slate-500" data-testid="member-recap-schedule">
        Terkirim otomatis ke email HRMS setiap member pada hari terakhir bulan pukul 17.00 WIB. Periode {periode && bulanLabel(periode)}.
      </p>
      {isLoading ? <Loading /> : rows.length === 0 ? <Empty text="Belum ada belanja member pada bulan ini." /> : (
        <Table>
          <TableHeader><TableRow><TableHead>Member</TableHead><TableHead className="text-right">Transaksi</TableHead><TableHead className="text-right">Total Belanja</TableHead><TableHead className="text-right">Hemat</TableHead><TableHead className="text-right">Poin +/-</TableHead><TableHead className="text-right">Saldo Poin</TableHead><TableHead>Terbanyak Dibeli</TableHead></TableRow></TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.nip} data-testid={`member-recap-row-${r.nip}`}>
                <TableCell className="font-medium">{r.nama}<div className="text-[11px] text-slate-500">{r.email || <span className="text-amber-700">tanpa email HRMS</span>}</div></TableCell>
                <TableCell className="num text-right">{r.transaksi}</TableCell>
                <TableCell className="text-right"><Money v={r.total_belanja} /></TableCell>
                <TableCell className="text-right text-emerald-700"><Money v={r.hemat} /></TableCell>
                <TableCell className="num text-right"><span className="text-emerald-700">+{num(r.poin_didapat)}</span>{r.poin_dipakai > 0 && <span className="text-red-600"> −{num(r.poin_dipakai)}</span>}</TableCell>
                <TableCell className="num text-right font-semibold">{num(r.saldo_poin)}</TableCell>
                <TableCell className="max-w-[220px] truncate text-xs">{r.top_items.slice(0, 3).map((i) => i.nama).join(", ")}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Panel>
  );
}
