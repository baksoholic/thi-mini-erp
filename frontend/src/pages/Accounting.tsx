import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Plus, XCircle } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { can, useMe, useToday } from "@/lib/auth";
import type { AccRow, CashAccount, CashBook, LabaRugi, Neraca, PiutangRow } from "@/lib/types";
import { BEBAN_OPTIONS, errMsg, num, rp, tgl, UNIT_LABEL, UNIT_OPTIONS } from "@/lib/format";
import { ExportButtons, Field, Kpi, Loading, Money, PageHeader, Panel, SimpleSelect } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

function Rows({ rows, testid }: { rows: AccRow[]; testid: string }) {
  return (
    <>
      {rows.map((r) => (
        <div key={r.akun} className="flex justify-between py-1.5 pl-4 text-sm" data-testid={`${testid}-${r.akun}`}>
          <span className="text-slate-600"><span className="num mr-2 text-xs text-slate-400">{r.akun}</span>{r.nama}</span>
          <Money v={r.nilai} />
        </div>
      ))}
    </>
  );
}

function Total({ label, v, strong, testid }: { label: string; v: number; strong?: boolean; testid: string }) {
  return (
    <div className={cn("flex justify-between border-t py-2 text-sm font-semibold", strong && "rounded-lg border-0 bg-emerald-subtle px-3 text-base text-emerald-brand")} data-testid={testid}>
      <span>{label}</span><Money v={v} />
    </div>
  );
}

function CashDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [f, setF] = useState({ unit: "MART", akun: "1101", kategori: "BEBAN_OPERASIONAL", akun_beban: "6101", nominal: "", keterangan: "" });
  const { data: accounts = [] } = useQuery({ queryKey: ["cash-accounts"], queryFn: () => apiGet<CashAccount[]>("/cash-accounts") });
  const m = useMutation({
    mutationFn: () => apiPost<CashBook>("/cash", { ...f, nominal: Number(f.nominal) }),
    onSuccess: () => { queryClient.invalidateQueries(); onOpenChange(false); toast.success("Transaksi kas dijurnal"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="cash-dialog">
        <DialogHeader><DialogTitle>Catat Transaksi Kas</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Jenis"><SimpleSelect testid="cash-kategori-select" value={f.kategori} onChange={(v) => setF({ ...f, kategori: v })} options={[["BEBAN_OPERASIONAL", "Kas Keluar — Beban Operasional"], ["SETORAN_MODAL", "Kas Masuk — Setoran Modal Yayasan"]]} /></Field>
          <Field label="Unit"><SimpleSelect testid="cash-unit-select" value={f.unit} onChange={(v) => setF({ ...f, unit: v })} options={UNIT_OPTIONS} /></Field>
          {f.kategori === "BEBAN_OPERASIONAL" && (
            <Field label="Pos Beban" className="col-span-2"><SimpleSelect testid="cash-beban-select" value={f.akun_beban} onChange={(v) => setF({ ...f, akun_beban: v })} options={BEBAN_OPTIONS} /></Field>
          )}
          <Field label="Rekening"><SimpleSelect testid="cash-akun-select" value={f.akun} onChange={(v) => setF({ ...f, akun: v })} options={accounts.map((a) => [a.kode, a.nama])} /></Field>
          <Field label="Nominal"><Input type="number" value={f.nominal} onChange={(e) => setF({ ...f, nominal: e.target.value })} data-testid="cash-nominal-input" /></Field>
          <Field label="Keterangan" className="col-span-2"><Input value={f.keterangan} onChange={(e) => setF({ ...f, keterangan: e.target.value })} data-testid="cash-ket-input" /></Field>
        </div>
        <DialogFooter><Button onClick={() => m.mutate()} disabled={!f.nominal || !f.keterangan || m.isPending} data-testid="cash-save-button">Simpan</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function Accounting() {
  const { data: me } = useMe();
  const { data: today } = useToday();
  const [unit, setUnit] = useState("KONSOLIDASI");
  const [awalS, setAwal] = useState("");
  const [akhirS, setAkhir] = useState("");
  const [tglS, setTgl] = useState("");
  const [cashOpen, setCashOpen] = useState(false);
  const awal = awalS || (today ? `${today.periode}-01` : "");
  const akhir = akhirS || today?.today || "";
  const tanggal = tglS || today?.today || "";
  const u = unit === "KONSOLIDASI" ? "" : `&unit=${unit}`;
  const ready = !!today;
  const lr = useQuery({ queryKey: ["lr", awal, akhir, unit], queryFn: () => apiGet<LabaRugi>(`/reports/laba-rugi?awal=${awal}&akhir=${akhir}${u}`), enabled: ready });
  const nr = useQuery({ queryKey: ["neraca", tanggal, unit], queryFn: () => apiGet<Neraca>(`/reports/neraca?tanggal=${tanggal}${u}`), enabled: ready });
  const kas = useQuery({ queryKey: ["kas", awal, akhir, unit], queryFn: () => apiGet<CashBook>(`/reports/kas?awal=${awal}&akhir=${akhir}${u}`), enabled: ready });
  const pi = useQuery({ queryKey: ["piutang", tanggal, unit], queryFn: () => apiGet<PiutangRow[]>(`/reports/piutang?tanggal=${tanggal}${u}`), enabled: ready });

  const l = lr.data, n = nr.data;
  return (
    <div>
      <PageHeader eyebrow="Akuntansi Terpadu" title="Laporan Keuangan Unit Usaha" subtitle="Seluruh angka berasal dari jurnal berpasangan otomatis setiap transaksi — per unit atau konsolidasi." />
      <Panel className="mb-5" testid="acc-filters">
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="Unit Usaha"><SimpleSelect testid="acc-unit-select" value={unit} onChange={setUnit} options={Object.entries(UNIT_LABEL).reverse() as [string, string][]} /></Field>
          <Field label="Periode Awal"><Input type="date" value={awal} onChange={(e) => setAwal(e.target.value)} data-testid="acc-awal-input" /></Field>
          <Field label="Periode Akhir"><Input type="date" value={akhir} onChange={(e) => setAkhir(e.target.value)} data-testid="acc-akhir-input" /></Field>
          <Field label="Posisi Neraca per Tanggal"><Input type="date" value={tanggal} onChange={(e) => setTgl(e.target.value)} data-testid="acc-tanggal-input" /></Field>
        </div>
      </Panel>
      <Tabs defaultValue="lr">
        <TabsList className="mb-4 flex-wrap">
          <TabsTrigger value="lr" data-testid="tab-laba-rugi">Laba Rugi</TabsTrigger>
          <TabsTrigger value="neraca" data-testid="tab-neraca">Neraca</TabsTrigger>
          <TabsTrigger value="hpp" data-testid="tab-hpp">Perhitungan HPP</TabsTrigger>
          <TabsTrigger value="kas" data-testid="tab-kas">Buku Kas</TabsTrigger>
          <TabsTrigger value="piutang" data-testid="tab-piutang">Kartu Piutang</TabsTrigger>
        </TabsList>
        <TabsContent value="lr">
          {!l ? <Loading /> : (
            <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
              <Panel title={`Laba Rugi — ${UNIT_LABEL[l.unit]} · ${tgl(l.periode_awal)} s/d ${tgl(l.periode_akhir)}`} testid="laba-rugi-panel"
                action={<ExportButtons path={`/reports/laba-rugi/export?awal=${awal}&akhir=${akhir}${u}`} testid="lr-export" />}>
                <div className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">Pendapatan</div>
                <Rows rows={l.pendapatan} testid="lr-pend" />
                <Total label="Total Pendapatan" v={l.total_pendapatan} testid="lr-total-pendapatan" />
                <div className="mt-3 text-xs font-semibold uppercase tracking-[0.14em] text-gold">Harga Pokok Penjualan</div>
                <Rows rows={l.hpp} testid="lr-hpp" />
                <Total label="Total HPP" v={l.total_hpp} testid="lr-total-hpp" />
                <Total label="Laba Kotor" v={l.laba_kotor} strong testid="lr-laba-kotor" />
                <div className="mt-3 text-xs font-semibold uppercase tracking-[0.14em] text-gold">Beban Operasional & Penyusutan</div>
                <Rows rows={l.beban} testid="lr-beban" />
                <Total label="Total Beban" v={l.total_beban} testid="lr-total-beban" />
                <div className="mt-3 flex items-center justify-between rounded-xl bg-emerald-brand px-4 py-3 text-white" data-testid="lr-laba-bersih">
                  <span className="font-semibold">Laba Bersih</span>
                  <span className="num text-xl font-bold">{rp(l.laba_bersih)}</span>
                </div>
                <div className="mt-2 text-right text-sm text-slate-500">Margin laba bersih: <b className="num" data-testid="lr-margin">{num(l.margin_persen, 2)}%</b></div>
              </Panel>
              <Panel title="Per Lini Usaha">
                <div className="space-y-3">
                  {l.per_unit.map((p) => (
                    <div key={p.unit} className="rounded-xl border bg-white p-3 text-sm" data-testid={`lr-unit-${p.unit}`}>
                      <div className="mb-1 font-semibold">{UNIT_LABEL[p.unit]}</div>
                      <div className="flex justify-between text-slate-500"><span>Pendapatan</span><Money v={p.pendapatan} /></div>
                      <div className="flex justify-between text-slate-500"><span>HPP</span><Money v={p.hpp} /></div>
                      <div className="flex justify-between text-slate-500"><span>Beban</span><Money v={p.beban} /></div>
                      <div className="flex justify-between font-semibold"><span>Laba Bersih</span><Money v={p.laba_bersih} /></div>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
          )}
        </TabsContent>
        <TabsContent value="neraca">
          {!n ? <Loading /> : (
            <Panel title={`Neraca — ${UNIT_LABEL[n.unit]} · per ${tgl(n.tanggal)}`} testid="neraca-panel"
              action={<div className="flex items-center gap-3">
                <span className={cn("flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold", n.balanced ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700")} data-testid="neraca-balanced-badge">
                  {n.balanced ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />}{n.balanced ? "Seimbang (Balanced)" : "Tidak Seimbang"}
                </span>
                <ExportButtons path={`/reports/neraca/export?tanggal=${tanggal}${u}`} testid="neraca-export" />
              </div>}>
              <div className="grid gap-6 lg:grid-cols-2">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">Aktiva</div>
                  <Rows rows={n.aktiva} testid="nr-aktiva" />
                  <Total label="Total Aktiva" v={n.total_aktiva} strong testid="neraca-total-aktiva" />
                </div>
                <div>
                  <div className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">Kewajiban</div>
                  <Rows rows={n.kewajiban} testid="nr-kewajiban" />
                  <div className="mt-3 text-xs font-semibold uppercase tracking-[0.14em] text-gold">Ekuitas</div>
                  <Rows rows={n.ekuitas} testid="nr-ekuitas" />
                  <Total label="Total Pasiva" v={n.total_pasiva} strong testid="neraca-total-pasiva" />
                </div>
              </div>
            </Panel>
          )}
        </TabsContent>
        <TabsContent value="hpp">
          {!l ? <Loading /> : (
            <div className="grid gap-5 lg:grid-cols-2">
              <Panel title="HPP THI Mart (Periodik)" testid="hpp-mart">
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span>Persediaan Awal</span><Money v={l.hpp_mart.stok_awal} /></div>
                  <div className="flex justify-between"><span>+ Pembelian Barang</span><Money v={l.hpp_mart.pembelian} /></div>
                  <div className="flex justify-between"><span>− Persediaan Akhir</span><Money v={l.hpp_mart.stok_akhir} /></div>
                  <Total label="= HPP THI Mart" v={l.hpp_mart.hpp} strong testid="hpp-mart-total" />
                </div>
              </Panel>
              <Panel title="HPP Katering" testid="hpp-katering">
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span>Pemakaian Bahan Baku</span><Money v={l.hpp_katering.pemakaian_bahan} /></div>
                  <div className="flex justify-between"><span>+ Biaya Produksi Langsung</span><Money v={l.hpp_katering.biaya_langsung} /></div>
                  <Total label="= HPP Katering" v={l.hpp_katering.hpp} strong testid="hpp-katering-total" />
                </div>
              </Panel>
            </div>
          )}
        </TabsContent>
        <TabsContent value="kas" className="space-y-4">
          {kas.data && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Kpi testid="kas-saldo-awal" label="Saldo Awal" value={rp(kas.data.saldo_awal)} />
              <Kpi testid="kas-masuk" tone="emerald" label="Kas Masuk" value={rp(kas.data.total_masuk)} />
              <Kpi testid="kas-keluar" tone="gold" label="Kas Keluar" value={rp(kas.data.total_keluar)} />
              <Kpi testid="kas-saldo-akhir" label="Saldo Akhir" value={rp(kas.data.saldo_akhir)} />
            </div>
          )}
          <Panel title="Buku Kas & Bank" action={<div className="flex gap-2">{can(me, "accounting.write") && <Button size="sm" onClick={() => setCashOpen(true)} data-testid="cash-add-button"><Plus className="size-4" /> Transaksi Kas</Button>}<ExportButtons path={`/reports/kas/export?awal=${awal}&akhir=${akhir}${u}`} testid="kas-export" /></div>}>
            <div className="max-h-[560px] overflow-y-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Tanggal</TableHead><TableHead>Unit</TableHead><TableHead>Rekening</TableHead><TableHead>Keterangan</TableHead><TableHead className="text-right">Masuk</TableHead><TableHead className="text-right">Keluar</TableHead><TableHead className="text-right">Saldo</TableHead></TableRow></TableHeader>
                <TableBody>
                  {(kas.data?.lines ?? []).slice(-300).reverse().map((c, i) => (
                    <TableRow key={i}>
                      <TableCell className="whitespace-nowrap">{tgl(c.tanggal)}</TableCell><TableCell>{UNIT_LABEL[c.unit]}</TableCell><TableCell className="text-xs">{c.akun}</TableCell>
                      <TableCell className="max-w-[280px] truncate text-xs">{c.keterangan}</TableCell>
                      <TableCell className="text-right">{c.masuk ? <Money v={c.masuk} className="text-emerald-700" /> : ""}</TableCell>
                      <TableCell className="text-right">{c.keluar ? <Money v={c.keluar} className="text-red-600" /> : ""}</TableCell>
                      <TableCell className="text-right"><Money v={c.saldo} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Panel>
        </TabsContent>
        <TabsContent value="piutang">
          <Panel title={`Kartu Piutang per ${tgl(tanggal)}`} action={<ExportButtons path={`/reports/piutang/export?tanggal=${tanggal}${u}`} testid="piutang-export" />}>
            <Table>
              <TableHeader><TableRow><TableHead>Jenis</TableHead><TableHead>ID</TableHead><TableHead>Nama</TableHead><TableHead className="text-right">Debit</TableHead><TableHead className="text-right">Kredit</TableHead><TableHead className="text-right">Saldo</TableHead></TableRow></TableHeader>
              <TableBody>
                {(pi.data ?? []).filter((r) => Math.abs(r.saldo) > 0.5).map((r) => (
                  <TableRow key={`${r.akun}-${r.party}`} data-testid={`piutang-row-${r.akun}-${r.party}`}>
                    <TableCell className="text-xs">{r.jenis}</TableCell><TableCell className="num text-xs">{r.party}</TableCell><TableCell>{r.nama}</TableCell>
                    <TableCell className="text-right"><Money v={r.debit} /></TableCell><TableCell className="text-right"><Money v={r.kredit} /></TableCell>
                    <TableCell className="text-right font-semibold"><Money v={r.saldo} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
        </TabsContent>
      </Tabs>
      <CashDialog open={cashOpen} onOpenChange={setCashOpen} />
    </div>
  );
}
