import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { BadgeCheck, Mail, RefreshCw, RotateCcw } from "lucide-react";
import { AccountSelect } from "@/components/AccountSelect";
import { apiGet, apiPost } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { can, useMe, useToday } from "@/lib/auth";
import type { Employee, OkOut, PayrollLog, RekapRow, SettleResult, SyncResult } from "@/lib/types";
import { bulan, errMsg, num, rp, SUMBER_LABEL, tgl, tglJam } from "@/lib/format";
import { Empty, ExportButtons, Kpi, Money, PageHeader, Panel, SimpleSelect, StatusBadge } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PaySlipView } from "@/components/PaySlipView";
import { MemberCardsDialog } from "@/components/MemberCard";
import { MemberRecapPanel } from "@/components/MemberRecapPanel";
import { IdCard } from "lucide-react";

const refresh = () => ["payroll-logs", "rekap", "employees", "dashboard", "financings"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));

function Logs() {
  const { data: me } = useMe();
  const [status, setStatus] = useState("ALL");
  const [payload, setPayload] = useState<PayrollLog | null>(null);
  const { data: logs = [] } = useQuery({ queryKey: ["payroll-logs", status], queryFn: () => apiGet<PayrollLog[]>(`/payroll/logs${status === "ALL" ? "" : `?status=${status}`}`) });
  const retry = useMutation({
    mutationFn: (id: string) => apiPost<PayrollLog>(`/payroll/logs/${id}/retry`),
    onSuccess: (l) => { refresh(); l.status === "SENT" ? toast.success(`${l.referensi_invoice} terkirim ke HRMS`) : toast.error(`Masih gagal: ${l.last_error}`); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const retryAll = useMutation({
    mutationFn: () => apiPost<PayrollLog[]>("/payroll/retry-failed"),
    onSuccess: (r) => { refresh(); toast.success(`${r.filter((x) => x.status === "SENT").length}/${r.length} log berhasil dikirim ulang`); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const push = can(me, "payroll.push");
  return (
    <Panel title="payroll_sync_logs — Push Potong Gaji ke HRMS" testid="sync-logs"
      action={<div className="flex gap-2">
        <SimpleSelect testid="log-status-filter" className="h-8 w-36" value={status} onChange={setStatus} options={[["ALL", "Semua status"], ["PENDING", "PENDING"], ["SENT", "SENT"], ["FAILED", "FAILED"]]} />
        {push && <Button size="sm" variant="outline" onClick={() => retryAll.mutate()} disabled={retryAll.isPending} data-testid="retry-all-button"><RotateCcw className="size-4" /> Retry Semua Gagal/Pending</Button>}
      </div>}>
      {logs.length === 0 ? <Empty text="Tidak ada log." /> : (
        <div className="max-h-[600px] overflow-y-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Waktu</TableHead><TableHead>Periode</TableHead><TableHead>Pegawai</TableHead><TableHead>Sumber</TableHead><TableHead>Referensi</TableHead><TableHead className="text-right">Nominal</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {logs.slice(0, 200).map((l) => (
                <TableRow key={l.id} data-testid={`log-row-${l.idempotency_key}`}>
                  <TableCell className="whitespace-nowrap text-xs">{tglJam(l.timestamp)}</TableCell>
                  <TableCell className="num text-xs">{l.periode_gaji}</TableCell>
                  <TableCell><div className="text-sm">{l.nama_pegawai}</div><div className="num text-[11px] text-slate-500">{l.nip_pegawai}</div></TableCell>
                  <TableCell>{SUMBER_LABEL[l.sumber_transaksi]}</TableCell>
                  <TableCell className="num text-xs">{l.referensi_invoice}</TableCell>
                  <TableCell className="text-right"><Money v={l.nominal} /></TableCell>
                  <TableCell>
                    <StatusBadge status={l.status} testid={`log-status-${l.idempotency_key}`} />
                    {l.lunas && <BadgeCheck className="ml-1 inline size-4 text-emerald-600" />}
                    {l.last_error && <div className="mt-1 max-w-[180px] truncate text-[11px] text-red-600">{l.last_error}</div>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Button size="xs" variant="ghost" onClick={() => setPayload(l)} data-testid={`log-payload-${l.idempotency_key}`}>Payload</Button>
                    {push && l.status !== "SENT" && <Button size="xs" onClick={() => retry.mutate(l.id)} disabled={retry.isPending} data-testid={`log-retry-${l.idempotency_key}`}><RotateCcw /> Retry Sync</Button>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <Dialog open={!!payload} onOpenChange={(o) => !o && setPayload(null)}>
        <DialogContent className="sm:max-w-lg" data-testid="payload-dialog">
          <DialogHeader><DialogTitle>POST /api/payroll-deductions</DialogTitle></DialogHeader>
          {payload && (
            <pre className="num overflow-x-auto rounded-lg bg-emerald-deep p-4 text-xs text-emerald-50">
              {JSON.stringify({ idempotency_key: payload.idempotency_key, periode_gaji: payload.periode_gaji, nip_pegawai: payload.nip_pegawai, nama_pegawai: payload.nama_pegawai, sumber_transaksi: payload.sumber_transaksi, referensi_invoice: payload.referensi_invoice, nominal: payload.nominal, keterangan: payload.keterangan, timestamp: payload.timestamp }, null, 2)}
            </pre>
          )}
          {payload && <div className="text-xs text-slate-500">Percobaan: {payload.attempts} · Terkirim: {payload.sent_at ? tglJam(payload.sent_at) : "-"}</div>}
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

function Rekap() {
  const { data: me } = useMe();
  const { data: today } = useToday();
  const [per, setPer] = useState("");
  const [slip, setSlip] = useState<string | null>(null);
  const p = per || today?.periode || "";
  const { data: rows = [] } = useQuery({ queryKey: ["rekap", p], queryFn: () => apiGet<RekapRow[]>(`/payroll/rekap?periode=${p}`), enabled: !!p });
  const [akun, setAkun] = useState("1102");
  const slips = useMutation({ mutationFn: () => apiPost<OkOut>("/payroll/payslip/send-all", { periode: p }), onSuccess: (r) => toast.success(r.message), onError: (e) => toast.error(errMsg(e)) });
  const settle = useMutation({
    mutationFn: () => apiPost<SettleResult>("/payroll/settle", { periode: p, akun }),
    onSuccess: (r) => { refresh(); toast.success(r.jumlah ? `${r.jumlah} potongan (${rp(r.total)}) dikonfirmasi diterima` : "Tidak ada potongan terkirim yang belum dikonfirmasi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const sum = (k: "thi_mart" | "katering" | "finance" | "klub" | "total") => rows.reduce((s, r) => s + r[k], 0);
  return (
    <Panel title={`Rekap Potong Gaji Bulanan — ${p ? bulan(p) : ""}`} testid="rekap-panel"
      action={<div className="flex flex-wrap gap-2">
        <Input type="month" value={p} onChange={(e) => setPer(e.target.value)} className="h-8 w-40" data-testid="rekap-periode-input" />
        <ExportButtons path={`/payroll/rekap/export?periode=${p}`} testid="rekap-export" />
        {can(me, "payroll.push") && <Button size="sm" variant="outline" onClick={() => slips.mutate()} disabled={slips.isPending} data-testid="rekap-send-slips-button"><Mail className="size-4" /> Kirim Slip ke Email</Button>}
        {can(me, "accounting.write") && <AccountSelect testid="rekap-akun-select" className="h-8 w-52" value={akun} onChange={setAkun} />}
        {can(me, "accounting.write") && <Button size="sm" onClick={() => settle.mutate()} disabled={settle.isPending} data-testid="rekap-settle-button"><BadgeCheck className="size-4" /> Konfirmasi Penerimaan Payroll</Button>}
      </div>}>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi testid="rekap-kpi-mart" label="THI Mart" value={rp(sum("thi_mart"))} />
        <Kpi testid="rekap-kpi-katering" label="Katering" value={rp(sum("katering"))} />
        <Kpi testid="rekap-kpi-finance" label="Finance" value={rp(sum("finance"))} />
        <Kpi testid="rekap-kpi-total" tone="emerald" label="Total Potongan" value={rp(sum("total"))} />
      </div>
      <Table>
        <TableHeader><TableRow><TableHead>NIP</TableHead><TableHead>Nama</TableHead><TableHead>Unit Kerja</TableHead><TableHead className="text-right">THI Mart</TableHead><TableHead className="text-right">Katering</TableHead><TableHead className="text-right">Finance</TableHead><TableHead className="text-right">Klub</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.nip} data-testid={`rekap-row-${r.nip}`}>
              <TableCell className="num text-xs">{r.nip}</TableCell><TableCell>{r.nama}</TableCell><TableCell>{r.unit_kerja}</TableCell>
              <TableCell className="text-right"><Money v={r.thi_mart} /></TableCell><TableCell className="text-right"><Money v={r.katering} /></TableCell>
              <TableCell className="text-right"><Money v={r.finance} /></TableCell><TableCell className="text-right"><Money v={r.klub} /></TableCell><TableCell className="text-right font-semibold"><Money v={r.total} /></TableCell>
              <TableCell><StatusBadge status={r.status} /></TableCell>
              <TableCell><Button size="xs" variant="outline" onClick={() => setSlip(r.nip)} data-testid={`rekap-slip-${r.nip}`}>Slip</Button></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Dialog open={!!slip} onOpenChange={(o) => !o && setSlip(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl" data-testid="rekap-slip-dialog">
          <DialogHeader><DialogTitle>Slip Potongan Gaji</DialogTitle></DialogHeader>
          {slip && <PaySlipView base={`/payroll/payslip/${slip}`} initialPeriode={p} />}
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

export default function Hrms() {
  const { data: me } = useMe();
  const { data: employees = [] } = useQuery({ queryKey: ["employees"], queryFn: () => apiGet<Employee[]>("/employees") });
  const sync = useMutation({
    mutationFn: () => apiPost<SyncResult>("/employees/sync"),
    onSuccess: (r) => { refresh(); toast.success(`Sinkron ${r.mode === "MOCK" ? "(Simulasi)" : ""}: ${r.total} pegawai, ${r.baru} baru, ${r.diperbarui} diperbarui`); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const payroll = can(me, "payroll.read");
  const recap = can(me, "payroll.push") || can(me, "settings.manage");
  const { data: today } = useToday();
  const [cards, setCards] = useState<Employee[] | null>(null);
  const active = employees.filter((e) => e.status_aktif);
  return (
    <div>
      <PageHeader eyebrow="hrms.thi.web.id" title="Integrasi HRMS" subtitle="Tarik data pegawai sebagai Member Customer, kirim potong gaji (THI Mart, Katering, Angsuran) dan pantau status pengiriman."
        actions={(can(me, "settings.manage") || can(me, "payroll.push")) && <Button onClick={() => sync.mutate()} disabled={sync.isPending} data-testid="sync-employees-button"><RefreshCw className={sync.isPending ? "size-4 animate-spin" : "size-4"} /> Sinkron Pegawai dari HRMS</Button>} />
      <Tabs defaultValue="pegawai">
        <TabsList className="mb-4">
          <TabsTrigger value="pegawai" data-testid="tab-pegawai">Member Pegawai</TabsTrigger>
          {payroll && <TabsTrigger value="logs" data-testid="tab-logs">Log Sinkronisasi</TabsTrigger>}
          {payroll && <TabsTrigger value="rekap" data-testid="tab-rekap">Rekap Bulanan</TabsTrigger>}
          {recap && <TabsTrigger value="rekap-belanja" data-testid="tab-rekap-belanja">Rekap Belanja Member</TabsTrigger>}
        </TabsList>
        <TabsContent value="pegawai">
          <Panel title={`${employees.length} pegawai terdaftar sebagai Member`}
            action={<Button size="sm" variant="outline" onClick={() => setCards(active)} disabled={!active.length} data-testid="print-all-cards-button"><IdCard className="size-4" /> Cetak Semua Kartu ({active.length})</Button>}>
            <Table>
              <TableHeader><TableRow><TableHead>NIP</TableHead><TableHead>Nama</TableHead><TableHead>Unit Kerja</TableHead><TableHead>Jabatan</TableHead><TableHead>No. HP</TableHead><TableHead className="text-right">Limit / bln</TableHead><TableHead className="text-right">Sisa Limit</TableHead><TableHead className="text-right">Poin</TableHead><TableHead>Status</TableHead><TableHead>Sinkron</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {employees.map((e) => (
                  <TableRow key={e.nip} data-testid={`employee-row-${e.nip}`}>
                    <TableCell className="num text-xs">{e.nip}</TableCell><TableCell className="font-medium">{e.nama}<div className="text-[11px] text-slate-500">{e.email}</div></TableCell>
                    <TableCell>{e.unit_kerja}</TableCell><TableCell className="text-xs">{e.jabatan}</TableCell><TableCell className="num text-xs">{e.no_hp}</TableCell>
                    <TableCell className="text-right"><Money v={e.limit_potong_gaji} /></TableCell>
                    <TableCell className="text-right"><Money v={e.sisa_limit ?? 0} /></TableCell>
                    <TableCell className="num text-right">{num(e.poin)}</TableCell>
                    <TableCell><StatusBadge status={e.status_aktif ? "Aktif" : "Nonaktif"} /></TableCell>
                    <TableCell className="text-xs">{tgl(e.synced_at)}</TableCell>
                    <TableCell><Button size="icon-sm" variant="ghost" title="Cetak kartu member" onClick={() => setCards([e])} data-testid={`card-print-${e.nip}`}><IdCard /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
        </TabsContent>
        {payroll && <TabsContent value="logs"><Logs /></TabsContent>}
        {payroll && <TabsContent value="rekap"><Rekap /></TabsContent>}
        {recap && <TabsContent value="rekap-belanja"><MemberRecapPanel defaultMonth={(today?.today ?? "").slice(0, 7)} /></TabsContent>}
      </Tabs>
      {cards && <MemberCardsDialog employees={cards} open onOpenChange={(o) => !o && setCards(null)} />}
    </div>
  );
}
