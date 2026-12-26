import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Mail, Pencil, Plus, Printer } from "lucide-react";
import { apiGet, apiPost, apiPut } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { can, useMe, useToday } from "@/lib/auth";
import type { MartExpense, Product, ProductIn, RecapRow, Sale, StockMove } from "@/lib/types";
import { BEBAN_OPTIONS, errMsg, METODE_LABEL, num, tgl } from "@/lib/format";
import { Empty, ExportButtons, Field, Loading, Money, PageHeader, Panel, SimpleSelect, StatusBadge } from "@/components/kit";
import { AccountSelect } from "@/components/AccountSelect";
import { Receipt } from "@/components/Receipt";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const EMPTY: ProductIn = { kode: "", nama: "", kategori: "", satuan: "pcs", harga_beli: 0, harga_jual: 0, stok_min: 5 };
const inv = () => {
  ["products", "stock-moves", "dashboard"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
};

function ProductDialog({ edit, onClose }: { edit: Product | "new" | null; onClose: () => void }) {
  const [f, setF] = useState<ProductIn>(edit && edit !== "new" ? edit : EMPTY);
  const m = useMutation({
    mutationFn: () => (edit && edit !== "new" ? apiPut<Product>(`/products/${edit.id}`, f) : apiPost<Product>("/products", f)),
    onSuccess: () => { inv(); toast.success("Produk disimpan"); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const set = (k: keyof ProductIn, v: string) => setF((x) => ({ ...x, [k]: ["harga_beli", "harga_jual", "stok_min"].includes(k) ? Number(v) : v }));
  return (
    <Dialog open={!!edit} onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="product-dialog">
        <DialogHeader><DialogTitle>{edit === "new" ? "Tambah Produk" : "Ubah Produk"}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kode / Barcode"><Input value={f.kode} onChange={(e) => set("kode", e.target.value)} data-testid="product-kode-input" /></Field>
          <Field label="Kategori"><Input value={f.kategori} onChange={(e) => set("kategori", e.target.value)} data-testid="product-kategori-input" /></Field>
          <Field label="Nama Barang" className="col-span-2"><Input value={f.nama} onChange={(e) => set("nama", e.target.value)} data-testid="product-nama-input" /></Field>
          <Field label="Satuan"><Input value={f.satuan} onChange={(e) => set("satuan", e.target.value)} data-testid="product-satuan-input" /></Field>
          <Field label="Stok Minimum"><Input type="number" value={f.stok_min} onChange={(e) => set("stok_min", e.target.value)} data-testid="product-stokmin-input" /></Field>
          <Field label="Harga Beli (HPP rata-rata)"><Input type="number" value={f.harga_beli} onChange={(e) => set("harga_beli", e.target.value)} data-testid="product-hargabeli-input" /></Field>
          <Field label="Harga Jual"><Input type="number" value={f.harga_jual} onChange={(e) => set("harga_jual", e.target.value)} data-testid="product-hargajual-input" /></Field>
        </div>
        <DialogFooter><Button onClick={() => m.mutate()} disabled={m.isPending} data-testid="product-save-button">Simpan</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StockForm({ products }: { products: Product[] }) {
  const [f, setF] = useState({ product_id: "", tipe: "MASUK", qty: "", harga: "", supplier: "", bayar: "TUNAI", keterangan: "" });
  const m = useMutation({
    mutationFn: () => apiPost<StockMove>("/stock-moves", { ...f, qty: Number(f.qty), harga: f.harga ? Number(f.harga) : null }),
    onSuccess: () => { inv(); toast.success("Mutasi stok tercatat"); setF((x) => ({ ...x, qty: "", harga: "", keterangan: "" })); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Panel title="Catat Stok Masuk / Keluar" testid="stock-form">
      <div className="grid gap-3 md:grid-cols-4">
        <Field label="Jenis"><SimpleSelect testid="stock-tipe-select" value={f.tipe} onChange={(v) => setF({ ...f, tipe: v })} options={[["MASUK", "Stok Masuk (Pembelian)"], ["KELUAR", "Stok Keluar (Rusak/Retur)"]]} /></Field>
        <Field label="Produk" className="md:col-span-2"><SimpleSelect testid="stock-product-select" value={f.product_id} onChange={(v) => setF({ ...f, product_id: v })} options={products.map((p) => [p.id, `${p.nama} (stok ${p.stok})`])} /></Field>
        <Field label="Jumlah"><Input type="number" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} data-testid="stock-qty-input" /></Field>
        {f.tipe === "MASUK" && (
          <>
            <Field label="Harga beli / unit"><Input type="number" value={f.harga} onChange={(e) => setF({ ...f, harga: e.target.value })} data-testid="stock-harga-input" /></Field>
            <Field label="Supplier"><Input value={f.supplier} onChange={(e) => setF({ ...f, supplier: e.target.value })} data-testid="stock-supplier-input" /></Field>
            <Field label="Pembayaran"><SimpleSelect testid="stock-bayar-select" value={f.bayar} onChange={(v) => setF({ ...f, bayar: v })} options={[["TUNAI", "Tunai (Kas)"], ["TRANSFER", "Transfer Bank"], ["HUTANG", "Hutang Supplier"]]} /></Field>
          </>
        )}
        <Field label="Keterangan" className={f.tipe === "MASUK" ? "" : "md:col-span-3"}><Input value={f.keterangan} onChange={(e) => setF({ ...f, keterangan: e.target.value })} data-testid="stock-ket-input" /></Field>
      </div>
      <Button className="mt-4" onClick={() => m.mutate()} disabled={!f.product_id || !f.qty || m.isPending} data-testid="stock-submit-button">Simpan Mutasi</Button>
    </Panel>
  );
}

function MartExpenses({ writable }: { writable: boolean }) {
  const { data: rows = [] } = useQuery({ queryKey: ["mart-expenses"], queryFn: () => apiGet<MartExpense[]>("/mart/expenses") });
  const [f, setF] = useState({ akun_beban: "6102", akun: "1101", nominal: "", keterangan: "" });
  const m = useMutation({
    mutationFn: () => apiPost<MartExpense>("/mart/expenses", { ...f, nominal: Number(f.nominal) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mart-expenses"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setF({ ...f, nominal: "", keterangan: "" });
      toast.success("Pengeluaran THI Mart tercatat");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className="space-y-4">
      {writable && (
        <Panel title="Input Pengeluaran THI Mart" testid="mart-expense-form">
          <div className="grid gap-3 md:grid-cols-4">
            <Field label="Pos Beban"><SimpleSelect testid="mart-expense-beban" value={f.akun_beban} onChange={(v) => setF({ ...f, akun_beban: v })} options={BEBAN_OPTIONS} /></Field>
            <Field label="Sumber Dana / Rekening"><AccountSelect testid="mart-expense-akun" value={f.akun} onChange={(v) => setF({ ...f, akun: v })} /></Field>
            <Field label="Nominal"><Input type="number" value={f.nominal} onChange={(e) => setF({ ...f, nominal: e.target.value })} data-testid="mart-expense-nominal" /></Field>
            <Field label="Keterangan"><Input value={f.keterangan} onChange={(e) => setF({ ...f, keterangan: e.target.value })} placeholder="Gaji kasir, listrik toko, plastik…" data-testid="mart-expense-ket" /></Field>
          </div>
          <Button className="mt-4" onClick={() => m.mutate()} disabled={!f.nominal || m.isPending} data-testid="mart-expense-submit">Catat Pengeluaran</Button>
        </Panel>
      )}
      <Panel title="Riwayat Pengeluaran THI Mart">
        {rows.length === 0 ? <Empty text="Belum ada pengeluaran yang dicatat." /> : (
          <Table>
            <TableHeader><TableRow><TableHead>Tanggal</TableHead><TableHead>Pos Beban</TableHead><TableHead>Rekening</TableHead><TableHead>Keterangan</TableHead><TableHead className="text-right">Nominal</TableHead></TableRow></TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{tgl(r.tanggal)}</TableCell>
                  <TableCell><span className="num mr-1.5 text-xs text-slate-400">{r.akun_beban}</span>{r.nama_beban}</TableCell>
                  <TableCell className="num text-xs">{r.akun}</TableCell>
                  <TableCell className="text-sm">{r.keterangan}</TableCell>
                  <TableCell className="text-right"><Money v={r.nominal} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>
    </div>
  );
}

export default function Inventory() {
  const { data: me } = useMe();
  const { data: today } = useToday();
  const { data: products = [], isLoading } = useQuery({ queryKey: ["products"], queryFn: () => apiGet<Product[]>("/products") });
  const { data: moves = [] } = useQuery({ queryKey: ["stock-moves"], queryFn: () => apiGet<StockMove[]>("/stock-moves") });
  const [edit, setEdit] = useState<Product | "new" | null>(null);
  const [opname, setOpname] = useState<Record<string, string>>({});
  const [day, setDay] = useState("");
  const d = day || today?.today || "";
  const { data: sales = [] } = useQuery({ queryKey: ["sales", d], queryFn: () => apiGet<Sale[]>(`/sales?tanggal=${d}`), enabled: !!d && can(me, "mart.read") });
  const { data: recap = [] } = useQuery({ queryKey: ["sales", "recap", d], queryFn: () => apiGet<RecapRow[]>(`/sales/recap?tanggal=${d}`), enabled: !!d && can(me, "mart.read") });
  const [receipt, setReceipt] = useState<Sale | null>(null);
  const writable = can(me, "inventory.write");
  const resend = useMutation({
    mutationFn: (id: string) => apiPost<Sale>(`/sales/${id}/email`, {}),
    onSuccess: (s) => {
      queryClient.invalidateQueries({ queryKey: ["sales"] });
      if (s.email_status === "TERKIRIM") toast.success(`Struk ${s.no_invoice} terkirim ke ${s.email_to}`);
      else toast.error(s.email_status === "TANPA_EMAIL" ? "Email member belum tercatat di HRMS" : "Gagal mengirim struk");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const doOpname = useMutation({
    mutationFn: () => apiPost<StockMove[]>("/stock-opname", { items: Object.entries(opname).filter(([, v]) => v !== "").map(([product_id, v]) => ({ product_id, stok_fisik: Number(v) })) }),
    onSuccess: (r) => { inv(); setOpname({}); toast.success(`${r.length} selisih opname dijurnal`); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const pay = useMutation({
    mutationFn: (id: string) => apiPost<StockMove>(`/stock-moves/${id}/pay`),
    onSuccess: () => { inv(); toast.success("Hutang supplier dilunasi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const low = products.filter((p) => p.stok <= p.stok_min);
  const nilai = products.reduce((s, p) => s + p.stok * p.harga_beli, 0);

  if (isLoading) return <Loading />;
  return (
    <div>
      <PageHeader eyebrow="THI Mart" title="Produk, Inventori & Penjualan" subtitle="Master barang dengan HPP rata-rata tertimbang, mutasi stok, stock opname, dan rekap penjualan per shift/kasir."
        actions={writable && <Button onClick={() => setEdit("new")} data-testid="product-add-button"><Plus className="size-4" /> Tambah Produk</Button>} />
      {low.length > 0 && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" data-testid="low-stock-alert">
          <AlertTriangle className="size-4" /> Stok menipis: {low.map((p) => `${p.nama} (${p.stok})`).join(", ")}
        </div>
      )}
      <Tabs defaultValue="produk">
        <TabsList className="mb-4 flex-wrap">
          <TabsTrigger value="produk" data-testid="tab-produk">Master Produk</TabsTrigger>
          <TabsTrigger value="mutasi" data-testid="tab-mutasi">Stok Masuk/Keluar</TabsTrigger>
          <TabsTrigger value="opname" data-testid="tab-opname">Stock Opname</TabsTrigger>
          <TabsTrigger value="pengeluaran" data-testid="tab-pengeluaran">Pengeluaran</TabsTrigger>
          <TabsTrigger value="penjualan" data-testid="tab-penjualan">Penjualan & Rekap Shift</TabsTrigger>
        </TabsList>
        <TabsContent value="produk">
          <Panel title={`${products.length} produk · nilai persediaan`} action={<Money v={nilai} className="font-bold text-emerald-brand" />}>
            <Table>
              <TableHeader><TableRow><TableHead>Kode</TableHead><TableHead>Nama</TableHead><TableHead>Kategori</TableHead><TableHead className="text-right">HPP</TableHead><TableHead className="text-right">Harga Jual</TableHead><TableHead className="text-right">Stok</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {products.map((p) => (
                  <TableRow key={p.id} data-testid={`product-row-${p.kode}`}>
                    <TableCell className="num text-xs">{p.kode}</TableCell>
                    <TableCell className="font-medium">{p.nama}</TableCell>
                    <TableCell>{p.kategori}</TableCell>
                    <TableCell className="text-right"><Money v={p.harga_beli} /></TableCell>
                    <TableCell className="text-right"><Money v={p.harga_jual} /></TableCell>
                    <TableCell className="text-right">
                      <span className="num">{num(p.stok)} {p.satuan}</span>
                      {p.stok <= p.stok_min && <Badge className="ml-2 bg-amber-100 text-amber-800">Menipis</Badge>}
                    </TableCell>
                    <TableCell>{writable && <Button size="icon-sm" variant="ghost" onClick={() => setEdit(p)} data-testid={`product-edit-${p.kode}`}><Pencil /></Button>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
        </TabsContent>
        <TabsContent value="mutasi" className="space-y-4">
          {writable && <StockForm products={products} />}
          <Panel title="Riwayat Mutasi Stok">
            <Table>
              <TableHeader><TableRow><TableHead>Tanggal</TableHead><TableHead>Produk</TableHead><TableHead>Jenis</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">Nilai</TableHead><TableHead>Supplier / Ket.</TableHead><TableHead>Bayar</TableHead></TableRow></TableHeader>
              <TableBody>
                {moves.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>{tgl(m.tanggal)}</TableCell><TableCell>{m.product_nama}</TableCell>
                    <TableCell><StatusBadge status={m.tipe} /></TableCell>
                    <TableCell className="num text-right">{m.qty}</TableCell>
                    <TableCell className="text-right"><Money v={m.nilai} /></TableCell>
                    <TableCell className="text-xs">{m.supplier || m.keterangan}</TableCell>
                    <TableCell>
                      {m.bayar === "HUTANG" && !m.lunas ? (
                        can(me, "accounting.write") ? <Button size="xs" variant="outline" onClick={() => pay.mutate(m.id)} data-testid={`pay-supplier-${m.id}`}>Lunasi</Button> : <StatusBadge status="PENDING" />
                      ) : <span className="text-xs text-slate-500">{METODE_LABEL[m.bayar] ?? m.bayar}</span>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
        </TabsContent>
        <TabsContent value="opname">
          <Panel title="Stock Opname — isi stok fisik hasil hitung" action={writable && <Button onClick={() => doOpname.mutate()} disabled={doOpname.isPending} data-testid="opname-submit-button">Simpan Opname</Button>}>
            <Table>
              <TableHeader><TableRow><TableHead>Produk</TableHead><TableHead className="text-right">Stok Sistem</TableHead><TableHead className="w-40">Stok Fisik</TableHead><TableHead className="text-right">Selisih</TableHead><TableHead className="text-right">Nilai Selisih</TableHead></TableRow></TableHeader>
              <TableBody>
                {products.map((p) => {
                  const v = opname[p.id];
                  const diff = v === undefined || v === "" ? 0 : Number(v) - p.stok;
                  return (
                    <TableRow key={p.id}>
                      <TableCell>{p.nama}</TableCell>
                      <TableCell className="num text-right">{p.stok}</TableCell>
                      <TableCell><Input type="number" className="h-8" value={v ?? ""} onChange={(e) => setOpname({ ...opname, [p.id]: e.target.value })} disabled={!writable} data-testid={`opname-input-${p.kode}`} /></TableCell>
                      <TableCell className={`num text-right ${diff < 0 ? "text-red-600" : diff > 0 ? "text-emerald-700" : ""}`}>{diff > 0 ? `+${diff}` : diff}</TableCell>
                      <TableCell className="text-right"><Money v={diff * p.harga_beli} /></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Panel>
        </TabsContent>
        <TabsContent value="pengeluaran"><MartExpenses writable={writable} /></TabsContent>
        <TabsContent value="penjualan" className="space-y-4">
          <Panel title="Rekap Penjualan Harian per Shift / Kasir" testid="sales-recap"
            action={<div className="flex items-center gap-2"><Input type="date" value={d} onChange={(e) => setDay(e.target.value)} className="h-8 w-40" data-testid="sales-date-input" /><ExportButtons path={`/sales/export?awal=${d}&akhir=${d}`} testid="sales-export" /></div>}>
            {recap.length === 0 ? <Empty text="Belum ada penjualan pada tanggal ini." /> : (
              <Table>
                <TableHeader><TableRow><TableHead>Shift</TableHead><TableHead>Kasir</TableHead><TableHead>Metode</TableHead><TableHead className="text-right">Transaksi</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader>
                <TableBody>
                  {recap.map((r, i) => (
                    <TableRow key={i}><TableCell>{r.shift}</TableCell><TableCell>{r.kasir}</TableCell><TableCell>{METODE_LABEL[r.metode]}</TableCell><TableCell className="num text-right">{r.transaksi}</TableCell><TableCell className="text-right"><Money v={r.total} /></TableCell></TableRow>
                  ))}
                  <TableRow className="font-bold"><TableCell colSpan={3}>Total</TableCell><TableCell className="num text-right">{recap.reduce((s, r) => s + r.transaksi, 0)}</TableCell><TableCell className="text-right"><Money v={recap.reduce((s, r) => s + r.total, 0)} /></TableCell></TableRow>
                </TableBody>
              </Table>
            )}
          </Panel>
          <Panel title="Daftar Transaksi">
            <Table>
              <TableHeader><TableRow><TableHead>No. Invoice</TableHead><TableHead>Jam</TableHead><TableHead>Kasir</TableHead><TableHead>Member</TableHead><TableHead>Metode</TableHead><TableHead className="text-right">Total</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {sales.map((s) => (
                  <TableRow key={s.id} data-testid={`sale-row-${s.no_invoice}`}>
                    <TableCell className="num text-xs">{s.no_invoice}</TableCell><TableCell>{s.waktu}</TableCell><TableCell>{s.kasir}</TableCell>
                    <TableCell>{s.nama_member ?? "-"} {s.email_status && <StatusBadge status={s.email_status} testid={`sale-email-status-${s.no_invoice}`} />}</TableCell>
                    <TableCell>{METODE_LABEL[s.metode]} {s.sync_status && <StatusBadge status={s.sync_status} />}</TableCell>
                    <TableCell className="text-right"><Money v={s.total} /></TableCell>
                    <TableCell className="whitespace-nowrap">
                      {s.nip && <Button size="icon-sm" variant="ghost" title="Kirim ulang struk ke email member" disabled={resend.isPending} onClick={() => resend.mutate(s.id)} data-testid={`sale-email-${s.no_invoice}`}><Mail /></Button>}
                      <Button size="icon-sm" variant="ghost" onClick={() => setReceipt(s)} data-testid={`sale-reprint-${s.no_invoice}`}><Printer /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
        </TabsContent>
      </Tabs>
      {edit && <ProductDialog key={edit === "new" ? "new" : edit.id} edit={edit} onClose={() => setEdit(null)} />}
      <Receipt sale={receipt} open={!!receipt} onOpenChange={(o) => !o && setReceipt(null)} />
    </div>
  );
}
