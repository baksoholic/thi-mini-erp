import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Gift, UtensilsCrossed } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { useToday } from "@/lib/auth";
import type { Order, Package, PortalSummary } from "@/lib/types";
import { errMsg, METODE_LABEL, num, rp, SUMBER_LABEL, tgl } from "@/lib/format";
import { Empty, Field, Kpi, Loading, Money, PageHeader, Panel, SimpleSelect, StatusBadge } from "@/components/kit";
import { FinancingForm } from "@/components/FinancingForm";
import { Schedule } from "@/pages/Finance";
import { PaySlipView } from "@/components/PaySlipView";
import { PurchaseHistory } from "@/components/PurchaseHistory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function Portal() {
  const { data, isLoading } = useQuery({ queryKey: ["portal"], queryFn: () => apiGet<PortalSummary>("/portal/me") });
  const { data: packages = [] } = useQuery({ queryKey: ["packages"], queryFn: () => apiGet<Package[]>("/catering/packages") });
  const { data: today } = useToday();
  const [o, setO] = useState({ tanggal: "", package_id: "", porsi: "1", metode: "TAGIHAN_LEMBAGA" });
  const order = useMutation({
    mutationFn: () => apiPost<Order>("/portal/catering-orders", { ...o, tanggal: o.tanggal || today?.today, porsi: Number(o.porsi) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["portal"] }); toast.success("Pesanan katering terkirim ke dapur"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  if (isLoading || !data) return <Loading />;
  if (!data.employee) return (
    <Panel testid="portal-unlinked"><Empty text="Akun Anda belum ditautkan ke data pegawai HRMS. Hubungi Super Admin." /></Panel>
  );
  const e = data.employee;
  return (
    <div>
      <PageHeader eyebrow="Portal Pegawai" title={`Assalamu'alaikum, ${e.nama.split(",")[0]}`} subtitle={`${e.jabatan} · ${e.unit_kerja} · NIP ${e.nip}`} />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi testid="portal-tagihan" tone="gold" label="Tagihan Potong Gaji Bulan Ini" value={rp(data.tagihan_bulan_ini)} />
        <Kpi testid="portal-sisa-limit" tone="emerald" label="Sisa Limit Potong Gaji" value={rp(data.sisa_limit)} hint={`Limit ${rp(e.limit_potong_gaji)}/bulan`} />
        <Kpi testid="portal-poin" label="Poin Member" value={num(data.poin)} icon={<Gift className="size-4" />} hint={`≈ ${rp(data.poin * data.nilai_poin)}`} />
        <Kpi testid="portal-pembiayaan" label="Pembiayaan Aktif" value={String(data.financings.filter((f) => ["Disetujui", "Berjalan"].includes(f.status)).length)} />
      </div>
      <Tabs defaultValue="belanja">
        <TabsList className="mb-4 flex-wrap">
          <TabsTrigger value="belanja" data-testid="portal-tab-belanja">Riwayat Belanja</TabsTrigger>
          <TabsTrigger value="slip" data-testid="portal-tab-slip">Slip Potongan</TabsTrigger>
          <TabsTrigger value="tagihan" data-testid="portal-tab-tagihan">Tagihan Potong Gaji</TabsTrigger>
          <TabsTrigger value="cicilan" data-testid="portal-tab-cicilan">Pembiayaan & Simulasi</TabsTrigger>
          <TabsTrigger value="katering" data-testid="portal-tab-katering">Pesan Katering</TabsTrigger>
        </TabsList>
        <TabsContent value="belanja">
          <PurchaseHistory email={e.email} defaultMonth={(today?.today ?? "").slice(0, 7)} />
        </TabsContent>
        <TabsContent value="slip"><PaySlipView base="/portal/payslip" /></TabsContent>
        <TabsContent value="tagihan">
          <Panel>
            <Table>
              <TableHeader><TableRow><TableHead>Periode Gaji</TableHead><TableHead>Sumber</TableHead><TableHead>Keterangan</TableHead><TableHead className="text-right">Nominal</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
              <TableBody>
                {data.logs.map((l) => (
                  <TableRow key={l.id} data-testid={`portal-log-${l.idempotency_key}`}><TableCell className="num">{l.periode_gaji}</TableCell><TableCell>{SUMBER_LABEL[l.sumber_transaksi]}</TableCell>
                    <TableCell className="text-xs">{l.keterangan}</TableCell><TableCell className="text-right"><Money v={l.nominal} /></TableCell>
                    <TableCell><StatusBadge status={l.lunas ? "LUNAS" : l.status} /></TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
        </TabsContent>
        <TabsContent value="cicilan" className="space-y-4">
          <Panel title="Simulasi & Ajukan Pembiayaan Barang" testid="portal-simulasi"><FinancingForm submitLabel="Ajukan ke Admin Finance" /></Panel>
          {data.financings.map((f) => (
            <Panel key={f.id} title={`${f.no} — ${f.barang}`} action={<StatusBadge status={f.status} />} testid={`portal-fin-${f.no}`}>
              <div className="mb-3 grid grid-cols-3 gap-2 text-xs">
                <div>Total<div className="num font-semibold">{rp(f.total)}</div></div>
                <div>Angsuran<div className="num font-semibold">{rp(f.angsuran)} × {f.tenor}</div></div>
                <div>Diajukan<div className="font-semibold">{tgl(f.tanggal_pengajuan)}</div></div>
              </div>
              {f.schedule.length > 0 && <div className="max-h-64 overflow-y-auto"><Schedule f={f} /></div>}
            </Panel>
          ))}
        </TabsContent>
        <TabsContent value="katering" className="space-y-4">
          <Panel title="Pesan Makan Siang" testid="portal-order-form">
            <div className="grid gap-3 md:grid-cols-4">
              <Field label="Tanggal"><Input type="date" value={o.tanggal || today?.today || ""} onChange={(ev) => setO({ ...o, tanggal: ev.target.value })} data-testid="portal-order-date" /></Field>
              <Field label="Paket"><SimpleSelect testid="portal-order-package" value={o.package_id} onChange={(v) => setO({ ...o, package_id: v })} options={packages.filter((p) => p.kategori === "PEGAWAI").map((p) => [p.id, `${p.nama} (${rp(p.harga)})`])} /></Field>
              <Field label="Porsi"><Input type="number" min={1} max={10} value={o.porsi} onChange={(ev) => setO({ ...o, porsi: ev.target.value })} data-testid="portal-order-porsi" /></Field>
              <Field label="Pembayaran"><SimpleSelect testid="portal-order-metode" value={o.metode} onChange={(v) => setO({ ...o, metode: v })} options={[["TAGIHAN_LEMBAGA", "Ditagihkan ke Lembaga"], ["TUNAI", "Tunai"]]} /></Field>
            </div>
            <Button className="mt-4" onClick={() => order.mutate()} disabled={!o.package_id || order.isPending} data-testid="portal-order-submit"><UtensilsCrossed className="size-4" /> Pesan</Button>
          </Panel>
          <Panel title="Pesanan Saya">
            <Table>
              <TableHeader><TableRow><TableHead>Tanggal</TableHead><TableHead>Paket</TableHead><TableHead className="text-right">Porsi</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Bayar</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
              <TableBody>
                {data.orders.map((x) => (
                  <TableRow key={x.id}><TableCell>{tgl(x.tanggal)}</TableCell><TableCell>{x.paket_nama}</TableCell><TableCell className="num text-right">{x.porsi}</TableCell>
                    <TableCell className="text-right"><Money v={x.total} /></TableCell><TableCell className="text-xs">{METODE_LABEL[x.metode]}</TableCell><TableCell><StatusBadge status={x.status} /></TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
        </TabsContent>
      </Tabs>
    </div>
  );
}
