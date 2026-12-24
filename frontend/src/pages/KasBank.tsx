import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, QrCode } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { can, useMe } from "@/lib/auth";
import type { CashAccount, CashAccountIn, OkOut, PiutangRow } from "@/lib/types";
import { errMsg, rp, UNIT_OPTIONS } from "@/lib/format";
import { Field, Kpi, Money, PageHeader, Panel, SimpleSelect } from "@/components/kit";
import { AccountSelect, useCashAccounts } from "@/components/AccountSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const PIUTANG: [string, string][] = [["1201", "Piutang Pegawai (Potong Gaji)"], ["1202", "Piutang Siswa"], ["1203", "Piutang Pembiayaan"], ["1204", "Piutang SPP Bimbel & Klub"], ["1205", "Piutang Lembaga (Katering)"]];

export default function KasBank() {
  const { data: me } = useMe();
  const w = can(me, "finance.write");
  const { data: accounts = [] } = useCashAccounts();
  const { data: piutang = [] } = useQuery({ queryKey: ["piutang", "kasbank"], queryFn: () => apiGet<PiutangRow[]>("/reports/piutang"), enabled: can(me, "accounting.read") });
  const [open, setOpen] = useState(false);
  const [qr, setQr] = useState<CashAccount | null>(null);
  const [f, setF] = useState<CashAccountIn>({ kode: "", nama: "", tipe: "BANK", no_rekening: "", atas_nama: "", qris_image_url: "", aktif: true });
  const [r, setR] = useState({ akun_piutang: "1205", party: "", party_name: "", unit: "KATERING", nominal: "", akun_kas: "1102", keterangan: "Penerimaan piutang" });
  const inv = () => queryClient.invalidateQueries();
  const add = useMutation({ mutationFn: () => apiPost<CashAccount>("/cash-accounts", f), onSuccess: () => { inv(); setOpen(false); toast.success("Rekening ditambahkan"); }, onError: (e) => toast.error(errMsg(e)) });
  const receive = useMutation({ mutationFn: () => apiPost<OkOut>("/receivables/receive", { ...r, nominal: Number(r.nominal) }), onSuccess: (x) => { inv(); toast.success(x.message); setR({ ...r, nominal: "", party: "", party_name: "" }); }, onError: (e) => toast.error(errMsg(e)) });
  const open_ = piutang.filter((p) => p.akun === r.akun_piutang && Math.abs(p.saldo) > 0.5);
  const total = accounts.reduce((s, a) => s + a.saldo, 0);
  return (
    <div>
      <PageHeader eyebrow="Admin Finance" title="Rekening Kas, Bank & QRIS · Akun Piutang" subtitle="Kelola rekening penerimaan (termasuk QRIS manual), lihat saldo, dan catat penerimaan piutang ke kas/bank."
        actions={w && <Button onClick={() => setOpen(true)} data-testid="account-add-button"><Plus className="size-4" /> Rekening Baru</Button>} />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi testid="kas-total" tone="emerald" label="Total Kas & Bank" value={rp(total)} />
        {PIUTANG.slice(0, 3).map(([k, l]) => <Kpi key={k} testid={`piutang-kpi-${k}`} label={l} value={rp(piutang.filter((p) => p.akun === k).reduce((s, p) => s + p.saldo, 0))} />)}
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
        <Panel title="Rekening Kas & Bank" testid="accounts-panel">
          <Table>
            <TableHeader><TableRow><TableHead>Kode</TableHead><TableHead>Nama</TableHead><TableHead>Tipe</TableHead><TableHead>No. Rekening</TableHead><TableHead className="text-right">Saldo</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {accounts.map((a) => (
                <TableRow key={a.id} data-testid={`account-row-${a.kode}`}>
                  <TableCell className="num text-xs">{a.kode}</TableCell><TableCell className="font-medium">{a.nama}<div className="text-xs text-slate-500">{a.atas_nama}</div></TableCell>
                  <TableCell><Badge className={a.tipe === "QRIS" ? "bg-gold-light text-amber-900" : "bg-emerald-subtle text-emerald-brand"}>{a.tipe}</Badge></TableCell>
                  <TableCell className="num text-xs">{a.no_rekening || "-"}</TableCell>
                  <TableCell className="text-right font-semibold"><Money v={a.saldo} /></TableCell>
                  <TableCell>{a.tipe === "QRIS" && <Button size="icon-xs" variant="ghost" onClick={() => setQr(a)} data-testid={`account-qris-${a.kode}`}><QrCode /></Button>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="mt-3 text-xs text-slate-500">QRIS manual: pembayaran QRIS di POS dicatat ke rekening bertipe QRIS pertama yang aktif. Kasir memverifikasi notifikasi dana masuk sebelum menyelesaikan transaksi.</p>
        </Panel>
        <Panel title="Penerimaan Piutang" testid="receive-panel">
          <div className="grid gap-3">
            <Field label="Akun Piutang"><SimpleSelect testid="receive-piutang-select" value={r.akun_piutang} onChange={(v) => setR({ ...r, akun_piutang: v, party: "" })} options={PIUTANG} /></Field>
            <Field label="Debitur"><SimpleSelect testid="receive-party-select" value={r.party} onChange={(v) => { const x = open_.find((p) => p.party === v); setR({ ...r, party: v, party_name: x?.nama ?? "", nominal: String(Math.round(x?.saldo ?? 0)) }); }} options={open_.map((p) => [p.party, `${p.nama} — saldo ${rp(p.saldo)}`])} placeholder={open_.length ? "Pilih…" : "Tidak ada saldo piutang"} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Unit"><SimpleSelect testid="receive-unit-select" value={r.unit} onChange={(v) => setR({ ...r, unit: v })} options={UNIT_OPTIONS} /></Field>
              <Field label="Nominal"><Input type="number" value={r.nominal} onChange={(e) => setR({ ...r, nominal: e.target.value })} data-testid="receive-nominal-input" /></Field>
            </div>
            <Field label="Masuk ke Rekening"><AccountSelect testid="receive-akun-select" value={r.akun_kas} onChange={(v) => setR({ ...r, akun_kas: v })} /></Field>
            <Field label="Keterangan"><Input value={r.keterangan} onChange={(e) => setR({ ...r, keterangan: e.target.value })} data-testid="receive-ket-input" /></Field>
            <Button onClick={() => receive.mutate()} disabled={!w || !r.party || !r.nominal || receive.isPending} data-testid="receive-submit-button">Catat Penerimaan</Button>
          </div>
        </Panel>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="account-dialog">
          <DialogHeader><DialogTitle>Rekening Baru</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Kode akun (11xx)"><Input value={f.kode} onChange={(e) => setF({ ...f, kode: e.target.value })} placeholder="1105" data-testid="account-kode-input" /></Field>
            <Field label="Tipe"><SimpleSelect testid="account-tipe-select" value={f.tipe} onChange={(v) => setF({ ...f, tipe: v as CashAccountIn["tipe"] })} options={[["KAS", "Kas"], ["BANK", "Bank"], ["QRIS", "QRIS (manual)"]]} /></Field>
            <Field label="Nama Rekening" className="col-span-2"><Input value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} data-testid="account-nama-input" /></Field>
            <Field label="No. Rekening / NMID"><Input value={f.no_rekening} onChange={(e) => setF({ ...f, no_rekening: e.target.value })} data-testid="account-norek-input" /></Field>
            <Field label="Atas Nama"><Input value={f.atas_nama} onChange={(e) => setF({ ...f, atas_nama: e.target.value })} data-testid="account-an-input" /></Field>
            {f.tipe === "QRIS" && <Field label="URL gambar QRIS (https)" className="col-span-2"><Input value={f.qris_image_url} onChange={(e) => setF({ ...f, qris_image_url: e.target.value })} data-testid="account-qris-input" /></Field>}
          </div>
          <DialogFooter><Button onClick={() => add.mutate()} disabled={!f.kode || !f.nama || add.isPending} data-testid="account-save-button">Simpan</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!qr} onOpenChange={(o) => !o && setQr(null)}>
        <DialogContent className="max-w-sm" data-testid="qris-dialog">
          <DialogHeader><DialogTitle>{qr?.nama}</DialogTitle></DialogHeader>
          {qr?.qris_image_url ? <img src={qr.qris_image_url} alt="QRIS" className="mx-auto w-64 rounded-xl" /> : <div className="rounded-xl bg-slate-100 p-8 text-center text-sm text-slate-500">Belum ada gambar QRIS — tambahkan URL gambar QRIS statis merchant.</div>}
          <div className="text-center text-xs text-slate-500">{qr?.atas_nama} · NMID {qr?.no_rekening}</div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
