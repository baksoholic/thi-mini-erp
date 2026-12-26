import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { can, useMe, useToday } from "@/lib/auth";
import type { Asset, AssetIn, Unit } from "@/lib/types";
import { errMsg, rp, tgl, UNIT_LABEL, UNIT_OPTIONS } from "@/lib/format";
import { Field, Kpi, Loading, Money, PageHeader, Panel, SimpleSelect } from "@/components/kit";
import { AccountSelect } from "@/components/AccountSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const KONDISI = ["Baik", "Perlu Perawatan", "Rusak Ringan", "Rusak Berat"];

export default function Assets() {
  const { data: me } = useMe();
  const { data: today } = useToday();
  const { data: assets = [], isLoading } = useQuery({ queryKey: ["assets"], queryFn: () => apiGet<Asset[]>("/assets") });
  const [open, setOpen] = useState(false);
  const [unitF, setUnitF] = useState("ALL");
  const [f, setF] = useState<AssetIn>({ kode: "", nama: "", unit: "MART", kategori: "", tanggal_perolehan: "", harga_perolehan: 0, umur_bulan: 48, nilai_residu: 0, kondisi: "Baik", sumber: "KAS", akun_kas: "1102" });
  const writable = can(me, "assets.write");
  const refresh = () => ["assets", "dashboard"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
  const create = useMutation({
    mutationFn: () => apiPost<Asset>("/assets", { ...f, tanggal_perolehan: f.tanggal_perolehan || today?.today }),
    onSuccess: () => { refresh(); setOpen(false); toast.success("Aset tercatat & dijurnal"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const kondisi = useMutation({
    mutationFn: ({ id, k }: { id: string; k: string }) => apiPatch<Asset>(`/assets/${id}/kondisi?kondisi=${encodeURIComponent(k)}`),
    onSuccess: refresh,
  });
  if (isLoading) return <Loading />;
  const shown = assets.filter((a) => unitF === "ALL" || a.unit === unitF);
  const sum = (k: "harga_perolehan" | "akumulasi" | "nilai_buku" | "penyusutan_bulanan") => shown.reduce((s, a) => s + a[k], 0);
  return (
    <div>
      <PageHeader eyebrow="Inventaris" title="Aset Tetap Lintas Unit" subtitle="Penyusutan garis lurus dihitung otomatis setiap akhir bulan dan langsung masuk ke Laba Rugi & Neraca."
        actions={
          <>
            <SimpleSelect testid="asset-unit-filter" className="w-40" value={unitF} onChange={setUnitF} options={[["ALL", "Semua Unit"], ...UNIT_OPTIONS]} />
            {writable && <Button onClick={() => setOpen(true)} data-testid="asset-add-button"><Plus className="size-4" /> Tambah Aset</Button>}
          </>
        } />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi testid="asset-kpi-perolehan" label="Harga Perolehan" value={rp(sum("harga_perolehan"))} />
        <Kpi testid="asset-kpi-akumulasi" tone="gold" label="Akumulasi Penyusutan" value={rp(sum("akumulasi"))} />
        <Kpi testid="asset-kpi-buku" tone="emerald" label="Nilai Buku" value={rp(sum("nilai_buku"))} />
        <Kpi testid="asset-kpi-bulanan" label="Penyusutan / Bulan" value={rp(sum("penyusutan_bulanan"))} />
      </div>
      <Panel>
        <Table>
          <TableHeader><TableRow><TableHead>Kode</TableHead><TableHead>Nama Aset</TableHead><TableHead>Unit</TableHead><TableHead>Perolehan</TableHead><TableHead className="text-right">Harga</TableHead><TableHead className="text-right">Umur</TableHead><TableHead className="text-right">Residu</TableHead><TableHead className="text-right">Peny./bln</TableHead><TableHead className="text-right">Akumulasi</TableHead><TableHead className="text-right">Nilai Buku</TableHead><TableHead>Kondisi</TableHead></TableRow></TableHeader>
          <TableBody>
            {shown.map((a) => (
              <TableRow key={a.id} data-testid={`asset-row-${a.kode}`}>
                <TableCell className="num text-xs">{a.kode}</TableCell>
                <TableCell className="font-medium">{a.nama}<div className="text-xs text-slate-500">{a.kategori}</div></TableCell>
                <TableCell>{UNIT_LABEL[a.unit]}</TableCell>
                <TableCell>{tgl(a.tanggal_perolehan)}</TableCell>
                <TableCell className="text-right"><Money v={a.harga_perolehan} /></TableCell>
                <TableCell className="num text-right">{a.umur_bulan} bln</TableCell>
                <TableCell className="text-right"><Money v={a.nilai_residu} /></TableCell>
                <TableCell className="text-right"><Money v={a.penyusutan_bulanan} /></TableCell>
                <TableCell className="text-right"><Money v={a.akumulasi} /></TableCell>
                <TableCell className="text-right font-semibold"><Money v={a.nilai_buku} /></TableCell>
                <TableCell className="min-w-[150px]">
                  {writable ? <SimpleSelect testid={`asset-kondisi-${a.kode}`} className="h-8 text-xs" value={a.kondisi} onChange={(k) => kondisi.mutate({ id: a.id, k })} options={KONDISI.map((k) => [k, k])} /> : a.kondisi}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl" data-testid="asset-dialog">
          <DialogHeader><DialogTitle>Tambah Aset Tetap</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Kode Aset"><Input value={f.kode} onChange={(e) => setF({ ...f, kode: e.target.value })} data-testid="asset-kode-input" /></Field>
            <Field label="Unit Usaha"><SimpleSelect testid="asset-unit-select" value={f.unit} onChange={(v) => setF({ ...f, unit: v as Unit })} options={UNIT_OPTIONS} /></Field>
            <Field label="Nama Aset" className="col-span-2"><Input value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} data-testid="asset-nama-input" /></Field>
            <Field label="Kategori"><Input value={f.kategori} onChange={(e) => setF({ ...f, kategori: e.target.value })} data-testid="asset-kategori-input" /></Field>
            <Field label="Tanggal Perolehan"><Input type="date" value={f.tanggal_perolehan || today?.today || ""} onChange={(e) => setF({ ...f, tanggal_perolehan: e.target.value })} data-testid="asset-tanggal-input" /></Field>
            <Field label="Harga Perolehan"><Input type="number" value={f.harga_perolehan || ""} onChange={(e) => setF({ ...f, harga_perolehan: Number(e.target.value) })} data-testid="asset-harga-input" /></Field>
            <Field label="Umur Ekonomis (bulan)"><Input type="number" value={f.umur_bulan} onChange={(e) => setF({ ...f, umur_bulan: Number(e.target.value) })} data-testid="asset-umur-input" /></Field>
            <Field label="Nilai Residu"><Input type="number" value={f.nilai_residu || ""} onChange={(e) => setF({ ...f, nilai_residu: Number(e.target.value) })} data-testid="asset-residu-input" /></Field>
            <Field label="Sumber Dana"><SimpleSelect testid="asset-sumber-select" value={f.sumber} onChange={(v) => setF({ ...f, sumber: v as "KAS" | "MODAL" })} options={[["KAS", "Kas/Bank Unit"], ["MODAL", "Hibah/Modal Yayasan"]]} /></Field>
            {f.sumber === "KAS" && (
              <Field label="Rekening Kas / Bank" className="col-span-2"><AccountSelect testid="asset-akun-select" value={f.akun_kas || "1102"} onChange={(v) => setF({ ...f, akun_kas: v })} /></Field>
            )}
          </div>
          <div className="rounded-lg bg-emerald-subtle p-3 text-xs text-emerald-900">
            Penyusutan garis lurus: {rp(f.umur_bulan ? (f.harga_perolehan - f.nilai_residu) / f.umur_bulan : 0)} / bulan
          </div>
          <DialogFooter><Button onClick={() => create.mutate()} disabled={!f.kode || !f.nama || !f.harga_perolehan || create.isPending} data-testid="asset-save-button">Simpan Aset</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
