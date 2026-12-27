import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Mail, MessageCircle, Plus, Receipt } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { can, useMe, useToday } from "@/lib/auth";
import type { Employee, Member, MemberIn, OkOut, Program, SppInvoice } from "@/lib/types";
import { bulan, errMsg, rp, tgl, UNIT_LABEL } from "@/lib/format";
import { Empty, Field, Kpi, Money, PageHeader, Panel, SimpleSelect, StatusBadge } from "@/components/kit";
import { AccountSelect } from "@/components/AccountSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const KLUB: [string, string, string][] = [
  ["BIMBEL", "Bimbel", "/images/logo-bimbel.png?v=3"],
  ["PANAHAN", "Sekolah Panahan", "/images/logo-panahan.png?v=4"],
  ["FUTSAL", "Sekolah Futsal", "/images/logo-futsal.png?v=3"],
];
const refresh = () => ["klub-members", "klub-programs", "spp", "dashboard", "payroll-logs"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));

function waLink(i: SppInvoice) {
  const hp = i.hp.replace(/\D/g, "").replace(/^0/, "62");
  const msg = `Assalamu'alaikum ${i.ortu_nama || "Bapak/Ibu"}, kami mengingatkan SPP ${i.program_nama} (${UNIT_LABEL[i.unit]}) untuk ${i.member_nama} periode ${bulan(i.periode)} sebesar ${rp(i.nominal)}, jatuh tempo ${tgl(i.jatuh_tempo)} (No. ${i.no}). Jazakumullah khairan. — Business Division YPI THI`;
  return `https://wa.me/${hp}?text=${encodeURIComponent(msg)}`;
}

export default function Klub() {
  const { data: me } = useMe();
  const { data: today } = useToday();
  const w = can(me, "finance.write");
  const { data: programs = [] } = useQuery({ queryKey: ["klub-programs"], queryFn: () => apiGet<Program[]>("/klub/programs") });
  const { data: members = [] } = useQuery({ queryKey: ["klub-members"], queryFn: () => apiGet<Member[]>("/klub/members") });
  const { data: employees = [] } = useQuery({ queryKey: ["employees"], queryFn: () => apiGet<Employee[]>("/employees") });
  const [per, setPer] = useState("");
  const p = per || today?.periode || "";
  const { data: invoices = [] } = useQuery({ queryKey: ["spp", p], queryFn: () => apiGet<SppInvoice[]>(`/klub/invoices?periode=${p}`), enabled: !!p });
  const [unitF, setUnitF] = useState("ALL");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<MemberIn>({ nama: "", program_id: "", tipe: "UMUM", nip_pegawai: null, tagih_ke_pegawai: false, ortu_nama: "", email: "", hp: "", aktif: true });
  const [pf, setPf] = useState({ unit: "BIMBEL", nama: "", biaya_bulanan: "", jadwal: "", pelatih: "" });
  const [payAkun, setPayAkun] = useState("1102");

  const addMember = useMutation({ mutationFn: () => apiPost<Member>("/klub/members", f), onSuccess: () => { refresh(); setOpen(false); toast.success("Member terdaftar"); }, onError: (e) => toast.error(errMsg(e)) });
  const addProgram = useMutation({ mutationFn: () => apiPost<Program>("/klub/programs", { ...pf, biaya_bulanan: Number(pf.biaya_bulanan) }), onSuccess: () => { refresh(); toast.success("Program ditambahkan"); }, onError: (e) => toast.error(errMsg(e)) });
  const gen = useMutation({ mutationFn: () => apiPost<SppInvoice[]>("/klub/invoices/generate", { periode: p }), onSuccess: (r) => { refresh(); toast.success(`${r.length} tagihan SPP dibuat`); }, onError: (e) => toast.error(errMsg(e)) });
  const pay = useMutation({ mutationFn: (id: string) => apiPost<SppInvoice>(`/klub/invoices/${id}/pay`, { akun: payAkun }), onSuccess: () => { refresh(); toast.success("SPP lunas & dijurnal"); }, onError: (e) => toast.error(errMsg(e)) });
  const remind = useMutation({ mutationFn: (id: string) => apiPost<OkOut>(`/klub/invoices/${id}/remind`), onSuccess: (r) => { refresh(); toast.success(r.message); }, onError: (e) => toast.error(errMsg(e)) });

  const shownM = members.filter((m) => unitF === "ALL" || m.unit === unitF);
  const unpaid = invoices.filter((i) => i.status === "BELUM_DIBAYAR");
  return (
    <div>
      <PageHeader eyebrow="Business Division" title="Bimbel, Sekolah Panahan & Futsal" subtitle="Membership berbayar, tagihan SPP bulanan, reminder email/WhatsApp, dan opsi tagih ke pegawai (potong gaji) untuk anak pegawai."
        actions={w && <Button onClick={() => setOpen(true)} data-testid="member-add-button"><Plus className="size-4" /> Member Baru</Button>} />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {KLUB.map(([u, l, logo]) => (
          <div key={u} className="glass flex items-center gap-3 rounded-2xl p-4" data-testid={`klub-kpi-${u}`}>
            <img src={logo} alt={l} className="h-12 w-auto max-w-[84px] shrink-0 rounded-xl bg-white object-contain p-1.5 ring-1 ring-slate-200/70" />
            <div className="min-w-0">
              <div className="truncate text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Member {l}</div>
              <div className="num text-2xl font-bold text-emerald-deep">{members.filter((m) => m.unit === u && m.aktif).length}</div>
            </div>
          </div>
        ))}
        <Kpi testid="klub-kpi-unpaid" tone="gold" label="SPP Belum Dibayar" value={rp(unpaid.reduce((s, i) => s + i.nominal, 0))} hint={`${unpaid.length} tagihan`} />
      </div>
      <Tabs defaultValue="spp">
        <TabsList className="mb-4">
          <TabsTrigger value="spp" data-testid="tab-spp">Tagihan SPP & Reminder</TabsTrigger>
          <TabsTrigger value="member" data-testid="tab-member">Member</TabsTrigger>
          <TabsTrigger value="program" data-testid="tab-program">Program / Kelas</TabsTrigger>
        </TabsList>
        <TabsContent value="spp">
          <Panel title={`Tagihan SPP ${p ? bulan(p) : ""}`} testid="spp-panel" action={<div className="flex flex-wrap items-center gap-2">
            <Input type="month" value={p} onChange={(e) => setPer(e.target.value)} className="h-8 w-40" data-testid="spp-periode-input" />
            {w && <AccountSelect testid="spp-akun-select" className="h-8 w-56" value={payAkun} onChange={setPayAkun} />}
            {w && <Button size="sm" onClick={() => gen.mutate()} disabled={gen.isPending} data-testid="spp-generate-button"><Receipt className="size-4" /> Generate SPP</Button>}
          </div>}>
            {invoices.length === 0 ? <Empty text="Belum ada tagihan SPP periode ini." /> : (
              <Table>
                <TableHeader><TableRow><TableHead>No.</TableHead><TableHead>Member</TableHead><TableHead>Program</TableHead><TableHead className="text-right">SPP</TableHead><TableHead>Jatuh Tempo</TableHead><TableHead>Status</TableHead><TableHead>Reminder</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>
                  {invoices.map((i) => (
                    <TableRow key={i.id} data-testid={`spp-row-${i.no}`}>
                      <TableCell className="num text-xs">{i.no}</TableCell>
                      <TableCell><div className="font-medium">{i.member_nama}</div><div className="text-xs text-slate-500">{i.ortu_nama} · {i.hp}</div></TableCell>
                      <TableCell>{i.program_nama}<div className="text-xs text-slate-500">{UNIT_LABEL[i.unit]}</div></TableCell>
                      <TableCell className="text-right"><Money v={i.nominal} /></TableCell>
                      <TableCell>{tgl(i.jatuh_tempo)}</TableCell>
                      <TableCell><StatusBadge status={i.status} testid={`spp-status-${i.no}`} /></TableCell>
                      <TableCell className="text-xs">{i.reminder_count}× {i.last_reminder && <div className="text-slate-500">{tgl(i.last_reminder)}</div>}</TableCell>
                      <TableCell>
                        {i.status === "BELUM_DIBAYAR" && w && (
                          <div className="flex items-center gap-1">
                            <Button size="xs" onClick={() => pay.mutate(i.id)} data-testid={`spp-pay-${i.no}`}>Terima Bayar</Button>
                            <Button size="icon-xs" variant="outline" disabled={!i.email} onClick={() => remind.mutate(i.id)} title="Kirim email reminder" data-testid={`spp-email-${i.no}`}><Mail /></Button>
                            <a href={waLink(i)} target="_blank" rel="noreferrer" className="inline-flex size-6 items-center justify-center rounded-md border border-emerald-600 text-emerald-700 hover:bg-emerald-50" title="Reminder WhatsApp" data-testid={`spp-wa-${i.no}`}><MessageCircle className="size-3.5" /></a>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <p className="mt-3 text-xs text-slate-500">Otomatis: tagihan dibuat & email reminder dikirim setiap hari 08.00 WIB (maks. 1× per 7 hari per tagihan). Anak pegawai dengan opsi "tagih ke pegawai" langsung masuk potong gaji HRMS.</p>
          </Panel>
        </TabsContent>
        <TabsContent value="member">
          <Panel title={`${shownM.length} member`} action={<SimpleSelect testid="member-unit-filter" className="h-8 w-44" value={unitF} onChange={setUnitF} options={[["ALL", "Semua unit"], ...KLUB.map(([u, l]) => [u, l] as [string, string])]} />}>
            <Table>
              <TableHeader><TableRow><TableHead>No.</TableHead><TableHead>Nama</TableHead><TableHead>Program</TableHead><TableHead>Tipe</TableHead><TableHead>Penagihan</TableHead><TableHead>Kontak</TableHead></TableRow></TableHeader>
              <TableBody>
                {shownM.map((m) => (
                  <TableRow key={m.id} data-testid={`member-row-${m.no_member}`}>
                    <TableCell className="num text-xs">{m.no_member}</TableCell><TableCell className="font-medium">{m.nama}</TableCell>
                    <TableCell>{m.program_nama}<div className="text-xs text-slate-500">{UNIT_LABEL[m.unit]}</div></TableCell>
                    <TableCell className="text-xs">{m.tipe === "ANAK_PEGAWAI" ? "Anak Pegawai" : m.tipe === "SISWA" ? "Siswa" : "Umum"}</TableCell>
                    <TableCell className="text-xs">{m.tagih_ke_pegawai ? `Potong gaji ${employees.find((e) => e.nip === m.nip_pegawai)?.nama ?? m.nip_pegawai}` : "Langsung ke customer"}</TableCell>
                    <TableCell className="text-xs">{m.ortu_nama}<div className="text-slate-500">{m.email} {m.hp}</div></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
        </TabsContent>
        <TabsContent value="program">
          <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
            <div className="grid gap-3 sm:grid-cols-2">
              {programs.map((pr) => (
                <div key={pr.id} className="glass rounded-2xl p-4" data-testid={`program-card-${pr.id}`}>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-gold">{UNIT_LABEL[pr.unit]}</div>
                  <div className="mt-1 font-semibold">{pr.nama}</div>
                  <div className="text-xs text-slate-500">{pr.jadwal} · {pr.pelatih}</div>
                  <div className="num mt-2 font-bold text-emerald-brand">{rp(pr.biaya_bulanan)}<span className="text-xs font-normal text-slate-500"> / bulan</span></div>
                </div>
              ))}
            </div>
            {w && (
              <Panel title="Program Baru">
                <div className="grid gap-3">
                  <Field label="Unit"><SimpleSelect testid="program-unit-select" value={pf.unit} onChange={(v) => setPf({ ...pf, unit: v })} options={KLUB.map(([u, l]) => [u, l] as [string, string])} /></Field>
                  <Field label="Nama Program"><Input value={pf.nama} onChange={(e) => setPf({ ...pf, nama: e.target.value })} data-testid="program-nama-input" /></Field>
                  <Field label="SPP / bulan"><Input type="number" value={pf.biaya_bulanan} onChange={(e) => setPf({ ...pf, biaya_bulanan: e.target.value })} data-testid="program-biaya-input" /></Field>
                  <Field label="Jadwal"><Input value={pf.jadwal} onChange={(e) => setPf({ ...pf, jadwal: e.target.value })} data-testid="program-jadwal-input" /></Field>
                  <Field label="Pelatih / Tutor"><Input value={pf.pelatih} onChange={(e) => setPf({ ...pf, pelatih: e.target.value })} data-testid="program-pelatih-input" /></Field>
                  <Button onClick={() => addProgram.mutate()} disabled={!pf.nama || !pf.biaya_bulanan} data-testid="program-save-button">Simpan</Button>
                </div>
              </Panel>
            )}
          </div>
        </TabsContent>
      </Tabs>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl" data-testid="member-dialog">
          <DialogHeader><DialogTitle>Daftarkan Member</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nama" className="col-span-2"><Input value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} data-testid="member-nama-input" /></Field>
            <Field label="Program"><SimpleSelect testid="member-program-select" value={f.program_id} onChange={(v) => setF({ ...f, program_id: v })} options={programs.map((x) => [x.id, `${x.nama} (${UNIT_LABEL[x.unit]})`])} /></Field>
            <Field label="Tipe"><SimpleSelect testid="member-tipe-select" value={f.tipe} onChange={(v) => setF({ ...f, tipe: v as MemberIn["tipe"], tagih_ke_pegawai: v === "ANAK_PEGAWAI" && f.tagih_ke_pegawai })} options={[["UMUM", "Umum"], ["SISWA", "Siswa"], ["ANAK_PEGAWAI", "Anak Pegawai"]]} /></Field>
            {f.tipe === "ANAK_PEGAWAI" && (
              <>
                <Field label="Pegawai (orang tua)"><SimpleSelect testid="member-nip-select" value={f.nip_pegawai ?? ""} onChange={(v) => { const e = employees.find((x) => x.nip === v); setF({ ...f, nip_pegawai: v, ortu_nama: e?.nama ?? f.ortu_nama, email: e?.email ?? f.email, hp: e?.no_hp ?? f.hp }); }} options={employees.map((e) => [e.nip, e.nama])} /></Field>
                <label className="flex items-end gap-2 pb-2 text-sm"><Checkbox checked={f.tagih_ke_pegawai} onCheckedChange={(c: boolean) => setF({ ...f, tagih_ke_pegawai: !!c })} data-testid="member-tagih-checkbox" /> Tagih ke pegawai (potong gaji)</label>
              </>
            )}
            <Field label="Nama Orang Tua / Wali"><Input value={f.ortu_nama} onChange={(e) => setF({ ...f, ortu_nama: e.target.value })} data-testid="member-ortu-input" /></Field>
            <Field label="No. WhatsApp"><Input value={f.hp} onChange={(e) => setF({ ...f, hp: e.target.value })} data-testid="member-hp-input" /></Field>
            <Field label="Email (untuk reminder)" className="col-span-2"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} data-testid="member-email-input" /></Field>
          </div>
          <DialogFooter><Button onClick={() => addMember.mutate()} disabled={!f.nama || !f.program_id || addMember.isPending} data-testid="member-save-button">Simpan Member</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
