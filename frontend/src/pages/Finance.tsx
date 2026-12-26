import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Plus, Send, X } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { can, useMe } from "@/lib/auth";
import type { Employee, Financing, ProcessResult } from "@/lib/types";
import { errMsg, rp, tgl } from "@/lib/format";
import { Field, Kpi, Loading, Money, PageHeader, Panel, StatusBadge } from "@/components/kit";
import { AccountSelect } from "@/components/AccountSelect";
import { FinancingForm } from "@/components/FinancingForm";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const refresh = () => ["financings", "payroll-logs", "dashboard"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));

export function Schedule({ f }: { f: Financing }) {
  return (
    <Table>
      <TableHeader><TableRow><TableHead>Ke</TableHead><TableHead>Jatuh Tempo</TableHead><TableHead className="text-right">Angsuran</TableHead><TableHead className="text-right">Porsi Margin</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
      <TableBody>
        {f.schedule.map((s) => (
          <TableRow key={s.ke} data-testid={`schedule-row-${s.ke}`}>
            <TableCell className="num">{s.ke}</TableCell><TableCell>{tgl(s.jatuh_tempo)}</TableCell>
            <TableCell className="text-right"><Money v={s.nominal} /></TableCell><TableCell className="text-right"><Money v={s.margin_part} /></TableCell>
            <TableCell><StatusBadge status={s.status} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default function Finance() {
  const { data: me } = useMe();
  const { data: list = [], isLoading } = useQuery({ queryKey: ["financings"], queryFn: () => apiGet<Financing[]>("/financings") });
  const { data: employees = [] } = useQuery({ queryKey: ["employees"], queryFn: () => apiGet<Employee[]>("/employees") });
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<Financing | null>(null);
  const [approveTarget, setApproveTarget] = useState<Financing | null>(null);
  const [akunPencairan, setAkunPencairan] = useState("1102");
  const [akunDp, setAkunDp] = useState("1101");
  const act = useMutation({
    mutationFn: ({ id, a, body }: { id: string; a: "approve" | "reject"; body?: { akun_pencairan: string; akun_dp: string } }) =>
      apiPost<Financing>(`/financings/${id}/${a}`, body),
    onSuccess: (f) => {
      refresh();
      setApproveTarget(null);
      toast.success(f.status === "Disetujui" ? `Disetujui — jadwal ${f.tenor} angsuran dibuat` : "Pengajuan ditolak");
      if (f.status === "Disetujui") setDetail(f);
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const proc = useMutation({
    mutationFn: () => apiPost<ProcessResult>("/financings/process-month"),
    onSuccess: (r) => { refresh(); r.diproses ? toast.success(`${r.terkirim} angsuran terkirim ke HRMS (${rp(r.total_nominal)}), ${r.gagal} gagal`) : toast.info("Tidak ada angsuran jatuh tempo bulan ini yang belum diproses"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  if (isLoading) return <Loading />;
  const aktif = list.filter((f) => ["Disetujui", "Berjalan"].includes(f.status));
  const outstanding = aktif.reduce((s, f) => s + f.schedule.filter((x) => x.status === "BELUM").reduce((a, x) => a + x.nominal, 0), 0);
  const writable = can(me, "finance.write");
  return (
    <div>
      <PageHeader eyebrow="Usaha Finance" title="Pembiayaan Barang Pegawai" subtitle="Pengajuan → Disetujui → Berjalan → Lunas. Jadwal angsuran dibuat otomatis dan dipotong gaji via HRMS secara batch."
        actions={
          <>
            {writable && <Button variant="outline" onClick={() => proc.mutate()} disabled={proc.isPending} data-testid="fin-process-month-button"><Send className="size-4" /> Proses Potong Gaji Bulan Ini</Button>}
            {writable && <Button onClick={() => setOpen(true)} data-testid="fin-new-button"><Plus className="size-4" /> Pengajuan Baru</Button>}
          </>
        } />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi testid="fin-kpi-aktif" tone="emerald" label="Kontrak Aktif" value={String(aktif.length)} />
        <Kpi testid="fin-kpi-outstanding" tone="gold" label="Sisa Angsuran" value={rp(outstanding)} />
        <Kpi testid="fin-kpi-pengajuan" label="Menunggu Persetujuan" value={String(list.filter((f) => f.status === "Pengajuan").length)} />
        <Kpi testid="fin-kpi-lunas" label="Lunas" value={String(list.filter((f) => f.status === "Lunas").length)} />
      </div>
      <Panel title="Daftar Pembiayaan">
        <Table>
          <TableHeader><TableRow><TableHead>No.</TableHead><TableHead>Pegawai</TableHead><TableHead>Barang</TableHead><TableHead className="text-right">Total</TableHead><TableHead className="text-right">Angsuran</TableHead><TableHead>Tenor</TableHead><TableHead>Progres</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {list.map((f) => {
              const done = f.schedule.filter((s) => s.status !== "BELUM").length;
              return (
                <TableRow key={f.id} data-testid={`fin-row-${f.no}`}>
                  <TableCell className="num text-xs">{f.no}<div className="text-slate-500">{tgl(f.tanggal_pengajuan)}</div></TableCell>
                  <TableCell><div className="font-medium">{f.nama}</div><div className="text-xs text-slate-500">{f.unit_kerja}</div></TableCell>
                  <TableCell>{f.barang}<div className="text-xs text-slate-500">{f.kategori}</div></TableCell>
                  <TableCell className="text-right"><Money v={f.total} /></TableCell>
                  <TableCell className="text-right"><Money v={f.angsuran} /></TableCell>
                  <TableCell className="num">{f.tenor} bln</TableCell>
                  <TableCell>
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-emerald-brand transition-[width] duration-500" style={{ width: `${f.tenor ? (done / f.tenor) * 100 : 0}%` }} /></div>
                    <div className="num mt-1 text-[11px] text-slate-500">{done}/{f.tenor}</div>
                  </TableCell>
                  <TableCell><StatusBadge status={f.status} testid={`fin-status-${f.no}`} /></TableCell>
                  <TableCell className="whitespace-nowrap">
                    {f.status === "Pengajuan" && can(me, "finance.approve") ? (
                      <>
                        <Button size="xs" onClick={() => { setApproveTarget(f); setAkunPencairan("1102"); setAkunDp("1101"); }} data-testid={`fin-approve-${f.no}`}><Check /> Setujui</Button>
                        <Button size="xs" variant="ghost" className="ml-1 text-red-600" onClick={() => act.mutate({ id: f.id, a: "reject" })} data-testid={`fin-reject-${f.no}`}><X /></Button>
                      </>
                    ) : f.schedule.length > 0 && <Button size="xs" variant="outline" onClick={() => setDetail(f)} data-testid={`fin-detail-${f.no}`}>Jadwal</Button>}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Panel>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-3xl" data-testid="fin-dialog">
          <DialogHeader><DialogTitle>Pengajuan Pembiayaan Barang</DialogTitle></DialogHeader>
          <FinancingForm employees={employees} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
      <Dialog open={!!approveTarget} onOpenChange={(o) => !o && setApproveTarget(null)}>
        <DialogContent className="sm:max-w-md" data-testid="fin-approve-dialog">
          <DialogHeader><DialogTitle>Setujui Pembiayaan {approveTarget?.no}</DialogTitle></DialogHeader>
          {approveTarget && (
            <div className="space-y-4">
              <div className="rounded-xl bg-emerald-subtle p-3 text-xs text-emerald-900">
                <div className="font-semibold text-sm">{approveTarget.barang} — {approveTarget.nama}</div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <div>Harga Pokok<div className="num font-semibold">{rp(approveTarget.harga_pokok)}</div></div>
                  <div>DP (Uang Muka)<div className="num font-semibold">{rp(approveTarget.dp)}</div></div>
                  <div>Margin<div className="num font-semibold">{rp(approveTarget.margin_rp)}</div></div>
                  <div>Pokok Dibiayai<div className="num font-semibold">{rp(approveTarget.pokok_dibiayai)}</div></div>
                </div>
              </div>
              <Field label="Rekening Pembelian / Pencairan Barang">
                <AccountSelect testid="fin-approve-pencairan-select" value={akunPencairan} onChange={setAkunPencairan} />
              </Field>
              {approveTarget.dp > 0 && (
                <Field label="Rekening Penerimaan DP (Uang Muka)">
                  <AccountSelect testid="fin-approve-dp-select" value={akunDp} onChange={setAkunDp} />
                </Field>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setApproveTarget(null)}>Batal</Button>
            <Button
              disabled={!approveTarget || act.isPending}
              onClick={() => approveTarget && act.mutate({ id: approveTarget.id, a: "approve", body: { akun_pencairan: akunPencairan, akun_dp: akunDp } })}
              data-testid="fin-approve-confirm"
            >
              {act.isPending ? "Memproses…" : "Setujui & Cairkan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="sm:max-w-2xl" data-testid="fin-schedule-dialog">
          <DialogHeader><DialogTitle>Jadwal Angsuran {detail?.no} — {detail?.barang}</DialogTitle></DialogHeader>
          {detail && (
            <>
              <div className="grid grid-cols-4 gap-2 text-xs">
                <div>Harga pokok<div className="num font-semibold">{rp(detail.harga_pokok)}</div></div>
                <div>Margin<div className="num font-semibold">{rp(detail.margin_rp)}</div></div>
                <div>DP<div className="num font-semibold">{rp(detail.dp)}</div></div>
                <div>Dibiayai<div className="num font-semibold">{rp(detail.pokok_dibiayai)}</div></div>
              </div>
              <div className="max-h-[50vh] overflow-y-auto"><Schedule f={detail} /></div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
