import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, FileText, Pencil, Plus, Send, Trash2, Truck } from "lucide-react";
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { can, useMe, useToday } from "@/lib/auth";
import type { Employee, Expense, Invoice, KatRekapRow, KitchenItem, KitchenMove, Order, Package, Student, StudentIn } from "@/lib/types";
import { BEBAN_OPTIONS, download, errMsg, METODE_LABEL, num, rp, tgl, UNIT_SEKOLAH } from "@/lib/format";
import { Empty, Field, Kpi, Money, PageHeader, Panel, SimpleSelect, StatusBadge } from "@/components/kit";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { AccountSelect } from "@/components/AccountSelect";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const refresh = (...keys: string[]) => keys.forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));

function Orders({ writable, packages, employees, students }: { writable: boolean; packages: Package[]; employees: Employee[]; students: Student[] }) {
  const { data: today } = useToday();
  const [day, setDay] = useState("");
  const d = day || today?.today || "";
  const [f, setF] = useState({ kategori: "PEGAWAI", package_id: "", customer_id: "", porsi: "1", metode: "TAGIHAN_LEMBAGA" });
  const { data: orders = [] } = useQuery({ queryKey: ["orders", d], queryFn: () => apiGet<Order[]>(`/catering/orders?tanggal=${d}`), enabled: !!d });
  const create = useMutation({
    mutationFn: () => apiPost<Order>("/catering/orders", { tanggal: d, package_id: f.package_id, customer_id: f.customer_id, porsi: Number(f.porsi), metode: f.metode }),
    onSuccess: () => { refresh("orders", "employees"); toast.success("Pesanan ditambahkan"); setF({ ...f, customer_id: "" }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const status = useMutation({
    mutationFn: ({ id, s }: { id: string; s: string }) => apiPatch<Order>(`/catering/orders/${id}/status`, { status: s }),
    onSuccess: () => refresh("orders", "dashboard"),
    onError: (e) => toast.error(errMsg(e)),
  });
  const units = [...new Set([...UNIT_SEKOLAH, ...employees.map((e) => e.unit_kerja).filter(Boolean)])].sort();
  const pk = packages.filter((p) => p.kategori === f.kategori);
  const custs: [string, string][] = f.kategori === "PEGAWAI" ? units.map((u) => [`UNIT:${u}`, u]) : students.map((s) => [s.id, `${s.nama} · ${s.unit} ${s.kelas}`]);
  const metodes: [string, string][] = f.kategori === "PEGAWAI" ? [["TAGIHAN_LEMBAGA", "Tagihan Lembaga (Unit Pendidikan)"], ["TUNAI", "Tunai"], ["TRANSFER", "Transfer"]] : [["TAGIHAN", "Tagihan Bulanan"], ["TUNAI", "Tunai"], ["TRANSFER", "Transfer"]];
  const porsi = orders.reduce((s, o) => s + o.porsi, 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi testid="kat-kpi-porsi" tone="emerald" label="Total Porsi" value={num(porsi)} />
        <Kpi testid="kat-kpi-pegawai" label="Porsi Pegawai" value={num(orders.filter((o) => o.kategori === "PEGAWAI").reduce((s, o) => s + o.porsi, 0))} />
        <Kpi testid="kat-kpi-siswa" label="Porsi Siswa" value={num(orders.filter((o) => o.kategori === "SISWA").reduce((s, o) => s + o.porsi, 0))} />
        <Kpi testid="kat-kpi-nilai" tone="gold" label="Nilai Pesanan" value={rp(orders.reduce((s, o) => s + o.total, 0))} />
      </div>
      {writable && (
        <Panel title="Input Pesanan / Pengiriman Harian" testid="order-form">
          <div className="grid gap-3 md:grid-cols-6">
            <Field label="Tanggal"><Input type="date" value={d} onChange={(e) => setDay(e.target.value)} data-testid="order-date-input" /></Field>
            <Field label="Kategori"><SimpleSelect testid="order-kategori-select" value={f.kategori} onChange={(v) => setF({ ...f, kategori: v, package_id: "", customer_id: "", metode: v === "PEGAWAI" ? "TAGIHAN_LEMBAGA" : "TAGIHAN" })} options={[["PEGAWAI", "Pegawai"], ["SISWA", "Siswa"]]} /></Field>
            <Field label="Menu / Paket"><SimpleSelect testid="order-package-select" value={f.package_id} onChange={(v) => setF({ ...f, package_id: v })} options={pk.map((p) => [p.id, `${p.nama} (${rp(p.harga)})`])} /></Field>
            <Field label={f.kategori === "PEGAWAI" ? "Unit" : "Customer"} className="md:col-span-2"><SimpleSelect testid="order-customer-select" value={f.customer_id} onChange={(v) => setF({ ...f, customer_id: v })} options={custs} /></Field>
            <Field label={f.kategori === "PEGAWAI" ? "Porsi / Bulan" : "Porsi"}><Input type="number" min={1} value={f.porsi} onChange={(e) => setF({ ...f, porsi: e.target.value })} data-testid="order-porsi-input" /></Field>
            <Field label="Pembayaran" className="md:col-span-2"><SimpleSelect testid="order-metode-select" value={f.metode} onChange={(v) => setF({ ...f, metode: v })} options={metodes} /></Field>
          </div>
          <Button className="mt-4" onClick={() => create.mutate()} disabled={!f.package_id || !f.customer_id || create.isPending} data-testid="order-submit-button"><Plus className="size-4" /> Tambah Pesanan</Button>
        </Panel>
      )}
      <Panel title={`Pesanan ${tgl(d)}`} action={!writable && <Input type="date" value={d} onChange={(e) => setDay(e.target.value)} className="h-8 w-40" />}>
        {orders.length === 0 ? <Empty text="Belum ada pesanan pada tanggal ini." /> : (
          <Table>
            <TableHeader><TableRow><TableHead>Customer</TableHead><TableHead>Kategori</TableHead><TableHead>Paket</TableHead><TableHead className="text-right">Porsi</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Bayar</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {orders.map((o) => (
                <TableRow key={o.id} data-testid={`order-row-${o.id}`}>
                  <TableCell>
                    {o.kategori === "PEGAWAI" ? (
                      <><div className="font-medium">Unit {o.unit}</div><div className="text-xs text-slate-500">Katering Pegawai (Tetap/Unit)</div></>
                    ) : (
                      <><div className="font-medium">{o.customer_nama}</div><div className="text-xs text-slate-500">{o.unit} {o.kelas}</div></>
                    )}
                  </TableCell>
                  <TableCell>{o.kategori === "PEGAWAI" ? "Pegawai" : "Siswa"}</TableCell>
                  <TableCell className="text-sm">{o.paket_nama}</TableCell>
                  <TableCell className="num text-right">{o.porsi}</TableCell>
                  <TableCell className="text-right"><Money v={o.total} /></TableCell>
                  <TableCell className="text-xs">{METODE_LABEL[o.metode]}</TableCell>
                  <TableCell><StatusBadge status={o.status} testid={`order-status-${o.id}`} /></TableCell>
                  <TableCell className="whitespace-nowrap">
                    {writable && o.status === "DIPESAN" && <Button size="xs" variant="outline" onClick={() => status.mutate({ id: o.id, s: "TERVALIDASI" })} data-testid={`order-validate-${o.id}`}><CheckCircle2 /> Validasi</Button>}
                    {writable && o.status !== "TERKIRIM" && <Button size="xs" className="ml-1" onClick={() => status.mutate({ id: o.id, s: "TERKIRIM" })} data-testid={`order-deliver-${o.id}`}><Truck /> Kirim</Button>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>
    </div>
  );
}

function Billing({ writable }: { writable: boolean }) {
  const { data: today } = useToday();
  const ym = today?.periode ?? "";
  const [awal, setAwal] = useState("");
  const [akhir, setAkhir] = useState("");
  const a = awal || (ym ? `${ym}-01` : "");
  const b = akhir || today?.today || "";
  const [group, setGroup] = useState("unit");
  const [kat, setKat] = useState("PEGAWAI");
  const [payAkun, setPayAkun] = useState("1102");
  const { data: rekap = [] } = useQuery({ queryKey: ["kat-rekap", a, b, group], queryFn: () => apiGet<KatRekapRow[]>(`/catering/rekap?awal=${a}&akhir=${b}&group=${group}`), enabled: !!a && !!b });
  const { data: invoices = [] } = useQuery({ queryKey: ["invoices"], queryFn: () => apiGet<Invoice[]>("/catering/invoices") });
  const gen = useMutation({
    mutationFn: () => apiPost<Invoice[]>("/catering/invoices/generate", { periode_awal: a, periode_akhir: b, kategori: kat }),
    onSuccess: (r) => { refresh("invoices", "orders"); toast.success(r.length ? `${r.length} invoice dibuat` : "Tidak ada pesanan terkirim yang belum ditagih"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const push = useMutation({
    mutationFn: (id: string) => apiPost<Invoice>(`/catering/invoices/${id}/push`),
    onSuccess: () => { refresh("invoices", "payroll-logs", "dashboard"); toast.success("Tagihan dikirim ke HRMS sebagai potong gaji"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const pay = useMutation({
    mutationFn: (id: string) => apiPost<Invoice>(`/catering/invoices/${id}/pay`, { akun: payAkun }),
    onSuccess: () => { refresh("invoices", "dashboard"); toast.success("Invoice ditandai lunas"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className="space-y-4">
      <Panel title="Generate Billing & Rekap Periode" testid="billing-form">
        <div className="grid gap-3 md:grid-cols-5">
          <Field label="Periode Awal"><Input type="date" value={a} onChange={(e) => setAwal(e.target.value)} data-testid="billing-awal-input" /></Field>
          <Field label="Periode Akhir"><Input type="date" value={b} onChange={(e) => setAkhir(e.target.value)} data-testid="billing-akhir-input" /></Field>
          <Field label="Rekap per"><SimpleSelect testid="billing-group-select" value={group} onChange={setGroup} options={[["unit", "Unit"], ["kelas", "Kelas (Siswa)"]]} /></Field>
          <Field label="Kategori invoice"><SimpleSelect testid="billing-kategori-select" value={kat} onChange={setKat} options={[["PEGAWAI", "Pegawai → Tagihan Lembaga"], ["SISWA", "Siswa (Tagihan Bulanan)"]]} /></Field>
          <div className="flex items-end">{writable && <Button className="w-full" onClick={() => gen.mutate()} disabled={gen.isPending} data-testid="billing-generate-button">Generate Invoice</Button>}</div>
        </div>
        <Table className="mt-4">
          <TableHeader><TableRow><TableHead>Grup</TableHead><TableHead className="text-right">Pesanan</TableHead><TableHead className="text-right">Porsi</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader>
          <TableBody>
            {rekap.map((r) => <TableRow key={r.grup}><TableCell>{r.grup}</TableCell><TableCell className="num text-right">{r.order}</TableCell><TableCell className="num text-right">{r.porsi}</TableCell><TableCell className="text-right"><Money v={r.total} /></TableCell></TableRow>)}
          </TableBody>
        </Table>
      </Panel>
      <Panel title="Invoice Katering" action={writable && <div className="flex items-center gap-2 text-xs text-slate-500">Terima ke <AccountSelect testid="invoice-akun-select" className="h-8 w-56" value={payAkun} onChange={setPayAkun} /></div>}>
        <Table>
          <TableHeader><TableRow><TableHead>No.</TableHead><TableHead>Customer</TableHead><TableHead>Periode</TableHead><TableHead className="text-right">Porsi</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {invoices.slice(0, 60).map((i) => (
              <TableRow key={i.id} data-testid={`invoice-row-${i.no}`}>
                <TableCell className="num text-xs">{i.no}</TableCell>
                <TableCell><div className="font-medium">{i.customer_nama}</div><div className="text-xs text-slate-500">{i.kategori === "PEGAWAI" ? "Pegawai" : "Siswa"} · {i.unit} {i.kelas}</div></TableCell>
                <TableCell className="text-xs">{tgl(i.periode_awal)} – {tgl(i.periode_akhir)}</TableCell>
                <TableCell className="num text-right">{i.jumlah_porsi}</TableCell>
                <TableCell className="text-right"><Money v={i.total} /></TableCell>
                <TableCell><StatusBadge status={i.status} /></TableCell>
                <TableCell className="whitespace-nowrap">
                  {writable && i.status === "BELUM_DIBAYAR" && i.kategori === "PEGAWAI" && i.customer_id.startsWith("THI-") && <Button size="xs" onClick={() => push.mutate(i.id)} data-testid={`invoice-push-${i.no}`}><Send /> Push HRMS</Button>}
                  {writable && i.status === "BELUM_DIBAYAR" && <Button size="xs" variant="outline" className="ml-1" onClick={() => pay.mutate(i.id)} data-testid={`invoice-pay-${i.no}`}>Tandai Lunas</Button>}
                  <Button size="icon-xs" variant="ghost" className="ml-1" onClick={() => download(`/catering/invoices/${i.id}/export?format=pdf`)} data-testid={`invoice-pdf-${i.no}`}><FileText /></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
    </div>
  );
}

function Customers({ writable, employees, students }: { writable: boolean; employees: Employee[]; students: Student[] }) {
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const emptyS: StudentIn = { nis: "", nama: "", unit: "SDIT THI", kelas: "", ortu_nama: "", ortu_hp: "" };
  const [f, setF] = useState<StudentIn>(emptyS);
  const save = useMutation({
    mutationFn: () => (editId ? apiPut<Student>(`/students/${editId}`, f) : apiPost<Student>("/students", f)),
    onSuccess: () => { refresh("students"); setOpen(false); setEditId(null); setF(emptyS); toast.success(editId ? "Data siswa diperbarui" : "Siswa ditambahkan"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: (id: string) => apiDelete(`/students/${id}`),
    onSuccess: () => { refresh("students"); setDeleteTarget(null); toast.success("Siswa dihapus"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const openNew = () => { setEditId(null); setF(emptyS); setOpen(true); };
  const openEdit = (s: Student) => { setEditId(s.id); setF({ nis: s.nis, nama: s.nama, unit: s.unit, kelas: s.kelas, ortu_nama: s.ortu_nama, ortu_hp: s.ortu_hp }); setOpen(true); };
  const unitCounts = Object.entries(
    employees.reduce<Record<string, number>>((acc, e) => {
      const u = e.unit_kerja || "Lainnya";
      acc[u] = (acc[u] ?? 0) + 1;
      return acc;
    }, {})
  ).sort((a, b) => a[0].localeCompare(b[0]));
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel title={`Siswa (${students.length})`} action={writable && <Button size="sm" onClick={openNew} data-testid="student-add-button"><Plus className="size-4" /> Siswa</Button>}>
        <Table>
          <TableHeader><TableRow><TableHead>NIS</TableHead><TableHead>Nama</TableHead><TableHead>Unit/Kelas</TableHead><TableHead>Orang Tua</TableHead>{writable && <TableHead />}</TableRow></TableHeader>
          <TableBody>{students.map((s) => (
            <TableRow key={s.id} data-testid={`student-row-${s.nis}`}>
              <TableCell className="num text-xs">{s.nis}</TableCell>
              <TableCell>{s.nama}</TableCell>
              <TableCell>{s.unit} · {s.kelas}</TableCell>
              <TableCell className="text-xs">{s.ortu_nama}<div className="text-slate-500">{s.ortu_hp}</div></TableCell>
              {writable && (
                <TableCell className="whitespace-nowrap text-right">
                  <Button size="icon-xs" variant="ghost" onClick={() => openEdit(s)} title="Edit siswa" aria-label={`Edit siswa ${s.nama}`}><Pencil /></Button>
                  <Button size="icon-xs" variant="ghost" className="text-red-600 hover:text-red-700" onClick={() => setDeleteTarget(s)} title="Hapus siswa" aria-label={`Hapus siswa ${s.nama}`}><Trash2 /></Button>
                </TableCell>
              )}
            </TableRow>
          ))}</TableBody>
        </Table>
      </Panel>
      <Panel title={`Unit Katering Pegawai (${unitCounts.length})`}>
        <Table>
          <TableHeader><TableRow><TableHead>Unit Pendidikan / Kerja</TableHead><TableHead className="text-right">Jumlah Pegawai (HRMS)</TableHead></TableRow></TableHeader>
          <TableBody>{unitCounts.map(([u, cnt]) => <TableRow key={u}><TableCell className="font-medium">{u}</TableCell><TableCell className="num text-right">{cnt}</TableCell></TableRow>)}</TableBody>
        </Table>
        <p className="mt-3 text-xs text-slate-500">Tagihan katering pegawai dicatat per unit dengan jumlah tetap bulanan (tanpa menampilkan nama pegawai perorangan).</p>
      </Panel>
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditId(null); }}>
        <DialogContent data-testid="student-dialog">
          <DialogHeader><DialogTitle>{editId ? "Edit Siswa" : "Tambah Siswa"}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Field label="NIS"><Input value={f.nis} onChange={(e) => setF({ ...f, nis: e.target.value })} data-testid="student-nis-input" /></Field>
            <Field label="Nama"><Input value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} data-testid="student-nama-input" /></Field>
            <Field label="Unit Sekolah"><SimpleSelect testid="student-unit-select" value={f.unit} onChange={(v) => setF({ ...f, unit: v })} options={UNIT_SEKOLAH.map((u) => [u, u])} /></Field>
            <Field label="Kelas"><Input value={f.kelas} onChange={(e) => setF({ ...f, kelas: e.target.value })} data-testid="student-kelas-input" /></Field>
            <Field label="Nama Orang Tua"><Input value={f.ortu_nama} onChange={(e) => setF({ ...f, ortu_nama: e.target.value })} data-testid="student-ortu-input" /></Field>
            <Field label="Kontak Orang Tua"><Input value={f.ortu_hp} onChange={(e) => setF({ ...f, ortu_hp: e.target.value })} data-testid="student-hp-input" /></Field>
          </div>
          <DialogFooter><Button onClick={() => save.mutate()} disabled={!f.nis || !f.nama || save.isPending} data-testid="student-save-button">{editId ? "Simpan Perubahan" : "Simpan"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Hapus Data Siswa?"
        description={`Data siswa "${deleteTarget?.nama ?? ""}" akan dihapus permanen.`}
        pending={del.isPending}
        onConfirm={() => deleteTarget && del.mutate(deleteTarget.id)}
      />
    </div>
  );
}

function Packages({ writable, packages }: { writable: boolean; packages: Package[] }) {
  const emptyP = { nama: "", kategori: "PEGAWAI", harga: "", deskripsi: "" };
  const [editId, setEditId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Package | null>(null);
  const [f, setF] = useState(emptyP);
  const save = useMutation({
    mutationFn: () => (editId ? apiPut<Package>(`/catering/packages/${editId}`, { ...f, harga: Number(f.harga) }) : apiPost<Package>("/catering/packages", { ...f, harga: Number(f.harga) })),
    onSuccess: () => { refresh("packages"); setEditId(null); setF(emptyP); toast.success(editId ? "Paket diperbarui" : "Paket ditambahkan"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: (id: string) => apiDelete(`/catering/packages/${id}`),
    onSuccess: () => { refresh("packages"); setDeleteTarget(null); toast.success("Paket dihapus"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const startEdit = (p: Package) => { setEditId(p.id); setF({ nama: p.nama, kategori: p.kategori, harga: String(p.harga), deskripsi: p.deskripsi }); };
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="grid gap-3 sm:grid-cols-2">
        {packages.map((p) => (
          <div key={p.id} className="glass rounded-2xl p-4" data-testid={`package-card-${p.id}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-gold">{p.kategori === "PEGAWAI" ? "Pegawai" : "Siswa"}</div>
              {writable && (
                <div className="flex gap-1">
                  <Button size="icon-xs" variant="ghost" onClick={() => startEdit(p)} title="Edit paket" aria-label={`Edit paket ${p.nama}`}><Pencil /></Button>
                  <Button size="icon-xs" variant="ghost" className="text-red-600 hover:text-red-700" onClick={() => setDeleteTarget(p)} title="Hapus paket" aria-label={`Hapus paket ${p.nama}`}><Trash2 /></Button>
                </div>
              )}
            </div>
            <div className="mt-1 font-semibold">{p.nama}</div>
            <div className="mt-1 text-xs text-slate-500">{p.deskripsi}</div>
            <div className="num mt-3 text-lg font-bold text-emerald-brand">{rp(p.harga)}<span className="text-xs font-normal text-slate-500"> / porsi</span></div>
          </div>
        ))}
      </div>
      {writable && (
        <Panel title={editId ? "Edit Paket Menu" : "Paket Baru"}>
          <div className="grid gap-3">
            <Field label="Nama Paket"><Input value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} data-testid="package-nama-input" /></Field>
            <Field label="Kategori"><SimpleSelect testid="package-kategori-select" value={f.kategori} onChange={(v) => setF({ ...f, kategori: v })} options={[["PEGAWAI", "Pegawai"], ["SISWA", "Siswa"]]} /></Field>
            <Field label="Harga / porsi"><Input type="number" value={f.harga} onChange={(e) => setF({ ...f, harga: e.target.value })} data-testid="package-harga-input" /></Field>
            <Field label="Deskripsi Menu"><Input value={f.deskripsi} onChange={(e) => setF({ ...f, deskripsi: e.target.value })} data-testid="package-desk-input" /></Field>
            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => save.mutate()} disabled={!f.nama || !f.harga || save.isPending} data-testid="package-save-button">{editId ? "Simpan Perubahan" : "Simpan Paket"}</Button>
              {editId && <Button variant="outline" onClick={() => { setEditId(null); setF(emptyP); }}>Batal</Button>}
            </div>
          </div>
        </Panel>
      )}
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Hapus Paket Menu?"
        description={`Paket menu "${deleteTarget?.nama ?? ""}" akan dihapus permanen.`}
        pending={del.isPending}
        onConfirm={() => deleteTarget && del.mutate(deleteTarget.id)}
      />
    </div>
  );
}

function Kitchen({ writable }: { writable: boolean }) {
  const { data: items = [] } = useQuery({ queryKey: ["kitchen-items"], queryFn: () => apiGet<KitchenItem[]>("/kitchen/items") });
  const { data: moves = [] } = useQuery({ queryKey: ["kitchen-moves"], queryFn: () => apiGet<KitchenMove[]>("/kitchen/moves") });
  const { data: expenses = [] } = useQuery({ queryKey: ["kitchen-expenses"], queryFn: () => apiGet<Expense[]>("/kitchen/expenses") });
  const [mv, setMv] = useState({ item_id: "", tipe: "BELI", qty: "", harga: "", akun: "1101" });
  const [ex, setEx] = useState({ kategori: "", nominal: "", keterangan: "", langsung: true, akun: "1101", akun_beban: "6101" });
  const [op, setOp] = useState<Record<string, string>>({});
  const [newItem, setNewItem] = useState({ nama: "", kategori: "Lauk", satuan: "kg" });
  const [editItem, setEditItem] = useState<KitchenItem | null>(null);
  const [deleteItem, setDeleteItem] = useState<KitchenItem | null>(null);
  const selectedItem = items.find((i) => i.id === mv.item_id);
  const satuanMap = Object.fromEntries(items.map((i) => [i.id, i.satuan]));
  const k = () => refresh("kitchen-items", "kitchen-moves", "kitchen-expenses", "dashboard");
  const move = useMutation({
    mutationFn: () => apiPost<KitchenMove>("/kitchen/moves", { item_id: mv.item_id, tipe: mv.tipe, qty: Number(mv.qty), harga: mv.harga ? Number(mv.harga) : null, akun: mv.akun }),
    onSuccess: () => { k(); setMv({ ...mv, qty: "", harga: "" }); toast.success("Logistik tercatat"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const expense = useMutation({
    mutationFn: () => apiPost<Expense>("/kitchen/expenses", { ...ex, nominal: Number(ex.nominal) }),
    onSuccess: () => { k(); setEx({ kategori: "", nominal: "", keterangan: "", langsung: true, akun: "1101", akun_beban: "6101" }); toast.success("Biaya dapur tercatat"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const opname = useMutation({
    mutationFn: () => apiPost<KitchenMove[]>("/kitchen/opname", { items: Object.entries(op).filter(([, v]) => v !== "").map(([item_id, v]) => ({ item_id, stok_fisik: Number(v) })) }),
    onSuccess: (r) => { k(); setOp({}); toast.success(`${r.length} selisih opname dijurnal`); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const addItem = useMutation({
    mutationFn: () => (editItem
      ? apiPut<KitchenItem>(`/kitchen/items/${editItem.id}`, { ...newItem, harga_rata: editItem.harga_rata })
      : apiPost<KitchenItem>("/kitchen/items", { ...newItem, harga_rata: 0 })),
    onSuccess: () => { k(); setEditItem(null); setNewItem({ nama: "", kategori: "Lauk", satuan: "kg" }); toast.success(editItem ? "Bahan diperbarui" : "Bahan ditambahkan"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const delItem = useMutation({
    mutationFn: (id: string) => apiDelete(`/kitchen/items/${id}`),
    onSuccess: () => { k(); setDeleteItem(null); toast.success("Bahan dihapus"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className="space-y-4">
      {writable && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Belanja / Pemakaian Bahan" testid="kitchen-move-form">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Jenis"><SimpleSelect testid="kitchen-tipe-select" value={mv.tipe} onChange={(v) => setMv({ ...mv, tipe: v })} options={[["BELI", "Belanja Bahan Baku"], ["PAKAI", "Pemakaian (Logistik Keluar)"]]} /></Field>
              <Field label="Bahan"><SimpleSelect testid="kitchen-item-select" value={mv.item_id} onChange={(v) => setMv({ ...mv, item_id: v })} options={items.map((i) => [i.id, `${i.nama} (${num(i.stok, 2)} ${i.satuan})`])} /></Field>
              <Field label="Jumlah"><Input type="number" value={mv.qty} onChange={(e) => setMv({ ...mv, qty: e.target.value })} data-testid="kitchen-qty-input" /></Field>
              <Field label="Satuan"><Input value={selectedItem?.satuan ?? "-"} readOnly className="bg-slate-50 text-slate-600" data-testid="kitchen-satuan-readonly" /></Field>
              {mv.tipe === "BELI" && (
                <>
                  <Field label={selectedItem ? `Harga / ${selectedItem.satuan}` : "Harga / satuan"}><Input type="number" value={mv.harga} onChange={(e) => setMv({ ...mv, harga: e.target.value })} data-testid="kitchen-harga-input" /></Field>
                  <Field label="Sumber Dana / Rekening"><AccountSelect testid="kitchen-akun-select" value={mv.akun} onChange={(v) => setMv({ ...mv, akun: v })} /></Field>
                </>
              )}
            </div>
            <Button className="mt-3" onClick={() => move.mutate()} disabled={!mv.item_id || !mv.qty || move.isPending} data-testid="kitchen-move-submit">Simpan</Button>
          </Panel>
          <Panel title="Biaya Operasional / Produksi Dapur" testid="kitchen-expense-form">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Kategori biaya"><Input value={ex.kategori} onChange={(e) => setEx({ ...ex, kategori: e.target.value })} placeholder="Gas LPG, Honor juru masak…" data-testid="expense-kategori-input" /></Field>
              <Field label="Nominal"><Input type="number" value={ex.nominal} onChange={(e) => setEx({ ...ex, nominal: e.target.value })} data-testid="expense-nominal-input" /></Field>
              <Field label="Sumber Dana / Rekening" className={ex.langsung ? "col-span-2" : ""}><AccountSelect testid="expense-akun-select" value={ex.akun} onChange={(v) => setEx({ ...ex, akun: v })} /></Field>
              {!ex.langsung && <Field label="Pos Beban"><SimpleSelect testid="expense-pos-select" value={ex.akun_beban} onChange={(v) => setEx({ ...ex, akun_beban: v })} options={BEBAN_OPTIONS} /></Field>}
              <Field label="Keterangan" className="col-span-2"><Input value={ex.keterangan} onChange={(e) => setEx({ ...ex, keterangan: e.target.value })} data-testid="expense-ket-input" /></Field>
              <label className="col-span-2 flex items-center gap-2 text-sm"><Checkbox checked={ex.langsung} onCheckedChange={(c: boolean) => setEx({ ...ex, langsung: !!c })} data-testid="expense-langsung-checkbox" /> Biaya produksi langsung (masuk HPP Katering)</label>
            </div>
            <Button className="mt-3" onClick={() => expense.mutate()} disabled={!ex.kategori || !ex.nominal || expense.isPending} data-testid="expense-submit">Catat Biaya</Button>
          </Panel>
        </div>
      )}
      <Panel title="Stok Bahan Baku & Stock Opname Bulanan" action={writable && <Button size="sm" onClick={() => opname.mutate()} disabled={opname.isPending} data-testid="kitchen-opname-submit">Simpan Opname</Button>}>
        <Table>
          <TableHeader><TableRow><TableHead>Bahan</TableHead><TableHead>Kategori</TableHead><TableHead className="text-right">Stok</TableHead><TableHead className="text-right">Harga Rata²</TableHead><TableHead className="text-right">Nilai</TableHead><TableHead className="w-36">Stok Fisik</TableHead>{writable && <TableHead />}</TableRow></TableHeader>
          <TableBody>
            {items.map((i) => (
              <TableRow key={i.id} data-testid={`kitchen-item-${i.id}`}>
                <TableCell className="font-medium">{i.nama}</TableCell><TableCell>{i.kategori}</TableCell>
                <TableCell className="num text-right">{num(i.stok, 2)} {i.satuan}</TableCell>
                <TableCell className="text-right"><Money v={i.harga_rata} /></TableCell>
                <TableCell className="text-right"><Money v={i.stok * i.harga_rata} /></TableCell>
                <TableCell><Input type="number" className="h-8" value={op[i.id] ?? ""} onChange={(e) => setOp({ ...op, [i.id]: e.target.value })} disabled={!writable} data-testid={`kitchen-opname-${i.id}`} /></TableCell>
                {writable && (
                  <TableCell className="whitespace-nowrap text-right">
                    <Button size="icon-xs" variant="ghost" onClick={() => { setEditItem(i); setNewItem({ nama: i.nama, kategori: i.kategori, satuan: i.satuan }); }} title="Edit bahan" aria-label={`Edit bahan ${i.nama}`}><Pencil /></Button>
                    <Button size="icon-xs" variant="ghost" className="text-red-600 hover:text-red-700" onClick={() => setDeleteItem(i)} title="Hapus bahan" aria-label={`Hapus bahan ${i.nama}`}><Trash2 /></Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {writable && (
          <div className="mt-3 flex flex-wrap items-end gap-2 border-t pt-3">
            <Input className="h-8 w-48" placeholder="Bahan baru" value={newItem.nama} onChange={(e) => setNewItem({ ...newItem, nama: e.target.value })} data-testid="kitchen-new-nama" />
            <SimpleSelect className="h-8 w-36" testid="kitchen-new-kategori" value={newItem.kategori} onChange={(v) => setNewItem({ ...newItem, kategori: v })} options={["Beras", "Lauk", "Sayuran", "Bumbu", "Lainnya"].map((x) => [x, x])} />
            <Input list="satuan-bahan-options" className="h-8 w-28" placeholder="Satuan (kg/ltr)" value={newItem.satuan} onChange={(e) => setNewItem({ ...newItem, satuan: e.target.value })} data-testid="kitchen-new-satuan" />
            <datalist id="satuan-bahan-options">
              {["kg", "gr", "ltr", "ml", "pcs", "ikat", "bungkus", "dus", "sak", "botol", "porsi"].map((u) => <option key={u} value={u} />)}
            </datalist>
            <Button size="sm" variant="outline" onClick={() => addItem.mutate()} disabled={!newItem.nama || !newItem.satuan} data-testid="kitchen-new-submit">{editItem ? "Simpan Bahan" : <><Plus className="size-4" /> Bahan</>}</Button>
            {editItem && <Button size="sm" variant="ghost" onClick={() => { setEditItem(null); setNewItem({ nama: "", kategori: "Lauk", satuan: "kg" }); }}>Batal</Button>}
          </div>
        )}
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Riwayat Logistik">
          <Table>
            <TableHeader><TableRow><TableHead>Tanggal</TableHead><TableHead>Bahan</TableHead><TableHead>Jenis</TableHead><TableHead className="text-right">Qty</TableHead><TableHead>Satuan</TableHead><TableHead className="text-right">Harga/Sat.</TableHead><TableHead className="text-right">Nilai</TableHead></TableRow></TableHeader>
            <TableBody>{moves.slice(0, 40).map((m) => (
              <TableRow key={m.id}>
                <TableCell>{tgl(m.tanggal)}</TableCell>
                <TableCell>{m.item_nama}</TableCell>
                <TableCell><StatusBadge status={m.tipe} /></TableCell>
                <TableCell className="num text-right">{num(m.qty, 2)}</TableCell>
                <TableCell className="text-xs text-slate-600">{m.satuan || satuanMap[m.item_id] || "-"}</TableCell>
                <TableCell className="text-right"><Money v={m.harga} /></TableCell>
                <TableCell className="text-right"><Money v={m.nilai} /></TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </Panel>
        <Panel title="Biaya Dapur">
          <Table>
            <TableHeader><TableRow><TableHead>Tanggal</TableHead><TableHead>Kategori</TableHead><TableHead>Jenis</TableHead><TableHead className="text-right">Nominal</TableHead></TableRow></TableHeader>
            <TableBody>{expenses.map((e) => <TableRow key={e.id}><TableCell>{tgl(e.tanggal)}</TableCell><TableCell>{e.kategori}<div className="text-xs text-slate-500">{e.keterangan}</div></TableCell><TableCell className="text-xs">{e.langsung ? "Produksi langsung" : "Operasional"}</TableCell><TableCell className="text-right"><Money v={e.nominal} /></TableCell></TableRow>)}</TableBody>
          </Table>
        </Panel>
      </div>
      <ConfirmDialog
        open={!!deleteItem}
        onOpenChange={(o) => !o && setDeleteItem(null)}
        title="Hapus Bahan Baku?"
        description={`Bahan "${deleteItem?.nama ?? ""}" akan dihapus permanen.`}
        pending={delItem.isPending}
        onConfirm={() => deleteItem && delItem.mutate(deleteItem.id)}
      />
    </div>
  );
}

export default function Katering() {
  const { data: me } = useMe();
  const writable = can(me, "katering.write");
  const { data: packages = [] } = useQuery({ queryKey: ["packages"], queryFn: () => apiGet<Package[]>("/catering/packages") });
  const { data: employees = [] } = useQuery({ queryKey: ["employees"], queryFn: () => apiGet<Employee[]>("/employees") });
  const { data: students = [] } = useQuery({ queryKey: ["students"], queryFn: () => apiGet<Student[]>("/students") });
  return (
    <div>
      <PageHeader eyebrow="Katering Internal" title="Katering Pegawai & Siswa" subtitle="Pesanan harian, billing otomatis per periode, push potong gaji ke HRMS, serta logistik & biaya dapur." />
      <Tabs defaultValue="pesanan">
        <TabsList className="mb-4 flex-wrap">
          <TabsTrigger value="pesanan" data-testid="tab-pesanan">Pesanan Harian</TabsTrigger>
          <TabsTrigger value="billing" data-testid="tab-billing">Billing & Invoice</TabsTrigger>
          <TabsTrigger value="customer" data-testid="tab-customer">Customer Internal</TabsTrigger>
          <TabsTrigger value="paket" data-testid="tab-paket">Paket Menu</TabsTrigger>
          <TabsTrigger value="dapur" data-testid="tab-dapur">Logistik Dapur</TabsTrigger>
        </TabsList>
        <TabsContent value="pesanan"><Orders writable={writable} packages={packages} employees={employees} students={students} /></TabsContent>
        <TabsContent value="billing"><Billing writable={writable} /></TabsContent>
        <TabsContent value="customer"><Customers writable={writable} employees={employees} students={students} /></TabsContent>
        <TabsContent value="paket"><Packages writable={writable} packages={packages} /></TabsContent>
        <TabsContent value="dapur"><Kitchen writable={writable} /></TabsContent>
      </Tabs>
    </div>
  );
}
