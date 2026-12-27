import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Coins, Plus, Save, TicketPercent } from "lucide-react";
import { apiGet, apiPost, apiPut } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { can, useMe, useToday } from "@/lib/auth";
import type { Employee, SettingsOut, Voucher } from "@/lib/types";
import { errMsg, rp, tgl } from "@/lib/format";
import { Empty, Field, Kpi, Money, PageHeader, Panel, SimpleSelect, StatusBadge } from "@/components/kit";
import { AccountSelect } from "@/components/AccountSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface DepositSummary {
  deposit_nominal: number;
  excluded_units: string[];
  units: string[];
  total_saldo_aktif: number;
  eligible_count: number;
  employees: { nip: string; nama: string; unit_kerja: string; deposit_saldo: number; eligible: boolean }[];
  invoices: { id: string; no: string; periode: string; unit: string; jumlah_pegawai: number; nominal_per_pegawai: number; total: number; status: string }[];
}

const refresh = () => ["deposit-summary", "vouchers", "employees", "dashboard", "payroll-logs", "settings"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));

export default function Benefits() {
  const { data: me } = useMe();
  const { data: today } = useToday();
  const w = can(me, "finance.write") || can(me, "settings.manage");
  const { data: dep } = useQuery({ queryKey: ["deposit-summary"], queryFn: () => apiGet<DepositSummary>("/benefits/deposits/summary") });
  const { data: vouchers = [] } = useQuery({ queryKey: ["vouchers"], queryFn: () => apiGet<Voucher[]>("/vouchers") });
  const { data: employees = [] } = useQuery({ queryKey: ["employees"], queryFn: () => apiGet<Employee[]>("/employees") });
  const { data: settings } = useQuery({ queryKey: ["settings"], queryFn: () => apiGet<SettingsOut>("/settings"), enabled: can(me, "settings.manage") });

  const [periode, setPeriode] = useState("");
  const p = periode || today?.periode || "";
  const [sendHrms, setSendHrms] = useState(true);
  const [payAkun, setPayAkun] = useState("1102");
  const [depNominal, setDepNominal] = useState("");
  const [excluded, setExcluded] = useState<string[] | null>(null);
  const [vf, setVf] = useState({ nip_pegawai: "", nominal: "50000", event_program: "", expired_at: "", akun_dana: "1206" });

  const currentExcluded = excluded ?? dep?.excluded_units ?? [];
  const toggleUnit = (u: string) => {
    setExcluded((prev) => {
      const base = prev ?? dep?.excluded_units ?? [];
      return base.includes(u) ? base.filter((x) => x !== u) : [...base, u];
    });
  };

  const saveCfg = useMutation({
    mutationFn: () => apiPut("/settings", { deposit_nominal: Number(depNominal || dep?.deposit_nominal || 50000), deposit_excluded_units: currentExcluded }),
    onSuccess: () => { refresh(); toast.success("Pengaturan deposit disimpan"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const genDep = useMutation({
    mutationFn: () => apiPost<{ created: number; skipped: number; total_nominal: number; hrms_sent: number; hrms_failed: number }>("/benefits/deposits/generate", { periode: p, send_hrms: sendHrms }),
    onSuccess: (r) => { refresh(); toast.success(`${r.created} deposit diterbitkan (${rp(r.total_nominal)})${sendHrms ? ` · HRMS: ${r.hrms_sent} terkirim, ${r.hrms_failed} gagal` : ""}`); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const payInv = useMutation({
    mutationFn: (id: string) => apiPost(`/benefits/deposits/invoices/${id}/pay`, { akun: payAkun }),
    onSuccess: () => { refresh(); toast.success("Pembayaran deposit unit tercatat"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const issueV = useMutation({
    mutationFn: () => apiPost<Voucher>("/vouchers/issue", { ...vf, nominal: Number(vf.nominal), event_program: vf.event_program || "Bonus Yayasan" }),
    onSuccess: (v) => { refresh(); toast.success(`e-Voucher ${v.code} (${rp(v.nominal)}) diterbitkan`); setVf({ ...vf, event_program: "" }); },
    onError: (e) => toast.error(errMsg(e)),
  });

  const activeV = vouchers.filter((v) => v.status === "AKTIF");
  return (
    <div>
      <PageHeader eyebrow="THI Mart & HRMS" title="Deposit Bulanan & e-Voucher Belanja" subtitle="Kelola deposit akumulatif pegawai (kecuali unit Sepatan) yang ditagihkan ke unit pendidikan, serta penerbitan e-Voucher sekali pakai." />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi testid="ben-kpi-saldo" tone="emerald" label="Total Saldo Deposit Aktif" value={rp(dep?.total_saldo_aktif ?? 0)} />
        <Kpi testid="ben-kpi-elig" label="Pegawai Penerima" value={String(dep?.eligible_count ?? 0)} hint={`Nominal ${rp(dep?.deposit_nominal ?? 50000)}/bln`} />
        <Kpi testid="ben-kpi-vaktif" tone="gold" label="e-Voucher Aktif" value={String(activeV.length)} hint={rp(activeV.reduce((s, v) => s + v.nominal, 0))} />
        <Kpi testid="ben-kpi-vpakai" label="e-Voucher Terpakai" value={String(vouchers.filter((v) => v.status === "TERPAKAI").length)} />
      </div>

      <Tabs defaultValue="deposit">
        <TabsList className="mb-4">
          <TabsTrigger value="deposit"><Coins className="mr-1.5 size-4" /> Deposit Bulanan</TabsTrigger>
          <TabsTrigger value="voucher"><TicketPercent className="mr-1.5 size-4" /> e-Voucher Belanja</TabsTrigger>
        </TabsList>

        <TabsContent value="deposit" className="space-y-4">
          {w && (
            <Panel title="Terbitkan Deposit Bulanan THI Mart">
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Periode Gaji"><Input type="month" value={p} onChange={(e) => setPeriode(e.target.value)} /></Field>
                    <Field label="Nominal per Pegawai"><Input type="number" value={depNominal || String(dep?.deposit_nominal ?? 50000)} onChange={(e) => setDepNominal(e.target.value)} /></Field>
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={sendHrms} onCheckedChange={(c: boolean) => setSendHrms(!!c)} />
                    Kirim juga ke HRMS sebagai Potongan : Deposit THI Mart
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => genDep.mutate()} disabled={genDep.isPending}>
                      <Plus className="size-4" /> Generate Deposit {p}
                    </Button>
                    {can(me, "settings.manage") && (
                      <Button variant="outline" onClick={() => saveCfg.mutate()} disabled={saveCfg.isPending}>
                        <Save className="size-4" /> Simpan Aturan
                      </Button>
                    )}
                  </div>
                </div>
                <div className="space-y-2 rounded-xl bg-slate-50 p-3 text-xs">
                  <div className="font-semibold text-slate-700">Unit yang DIKECUALIKAN (mis. lokasi Sepatan):</div>
                  <div className="flex flex-wrap gap-3">
                    {(dep?.units ?? []).map((u) => (
                      <label key={u} className="flex items-center gap-1.5 text-slate-700">
                        <Checkbox checked={currentExcluded.includes(u)} onCheckedChange={() => toggleUnit(u)} />
                        {u}
                      </label>
                    ))}
                  </div>
                  <p className="text-slate-500">Jika belum ada yang dicentang, unit yang mengandung kata "Sepatan" otomatis dikecualikan.</p>
                </div>
              </div>
            </Panel>
          )}

          <Panel title="Tagihan Deposit ke Keuangan Unit Pendidikan" action={w && <div className="flex items-center gap-2 text-xs text-slate-500">Terima ke <AccountSelect testid="deposit-pay-akun" className="h-8 w-52" value={payAkun} onChange={setPayAkun} /></div>}>
            {!(dep?.invoices ?? []).length ? <Empty text="Belum ada tagihan deposit bulanan." /> : (
              <Table>
                <TableHeader><TableRow><TableHead>No.</TableHead><TableHead>Periode</TableHead><TableHead>Unit</TableHead><TableHead className="text-right">Pegawai</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>
                  {(dep?.invoices ?? []).map((i) => (
                    <TableRow key={i.id}>
                      <TableCell className="num text-xs">{i.no}</TableCell>
                      <TableCell className="num">{i.periode}</TableCell>
                      <TableCell className="font-medium">{i.unit}</TableCell>
                      <TableCell className="num text-right">{i.jumlah_pegawai}</TableCell>
                      <TableCell className="text-right"><Money v={i.total} /></TableCell>
                      <TableCell><StatusBadge status={i.status} /></TableCell>
                      <TableCell>
                        {w && i.status === "BELUM_DIBAYAR" && <Button size="xs" onClick={() => payInv.mutate(i.id)}>Tandai Lunas</Button>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Panel>

          <Panel title="Saldo Deposit per Pegawai">
            <Table>
              <TableHeader><TableRow><TableHead>NIP</TableHead><TableHead>Nama</TableHead><TableHead>Unit</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Saldo Deposit</TableHead></TableRow></TableHeader>
              <TableBody>
                {(dep?.employees ?? []).map((e) => (
                  <TableRow key={e.nip}>
                    <TableCell className="num text-xs">{e.nip}</TableCell>
                    <TableCell className="font-medium">{e.nama}</TableCell>
                    <TableCell>{e.unit_kerja}</TableCell>
                    <TableCell className="text-xs">{e.eligible ? <span className="text-emerald-700 font-medium">Penerima</span> : <span className="text-slate-400">Dikecualikan</span>}</TableCell>
                    <TableCell className="text-right font-semibold"><Money v={e.deposit_saldo} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
        </TabsContent>

        <TabsContent value="voucher" className="space-y-4">
          {w && (
            <Panel title="Terbitkan e-Voucher Belanja (Sekali Pakai)">
              <div className="grid gap-3 md:grid-cols-5">
                <Field label="Pegawai" className="md:col-span-2">
                  <SimpleSelect testid="voucher-nip-select" value={vf.nip_pegawai} onChange={(v) => setVf({ ...vf, nip_pegawai: v })} options={employees.filter((e) => e.status_aktif).map((e) => [e.nip, `${e.nama} · ${e.unit_kerja}`])} />
                </Field>
                <Field label="Nominal">
                  <SimpleSelect testid="voucher-nominal-select" value={vf.nominal} onChange={(v) => setVf({ ...vf, nominal: v })} options={[["50000", "Rp 50.000"], ["100000", "Rp 100.000"], ["150000", "Rp 150.000"], ["200000", "Rp 200.000"]]} />
                </Field>
                <Field label="Berlaku s/d"><Input type="date" value={vf.expired_at} onChange={(e) => setVf({ ...vf, expired_at: e.target.value })} /></Field>
                <Field label="Program / Event"><Input value={vf.event_program} onChange={(e) => setVf({ ...vf, event_program: e.target.value })} placeholder="Milad / Awal TA" /></Field>
              </div>
              <Button className="mt-4" onClick={() => issueV.mutate()} disabled={!vf.nip_pegawai || !vf.expired_at || issueV.isPending}>
                <Plus className="size-4" /> Terbitkan e-Voucher
              </Button>
              {settings && (
                <p className="mt-3 text-xs text-slate-500">
                  Integrasi API HRMS: <span className="font-mono">POST /api/vouchers/issue</span> & <span className="font-mono">GET /api/vouchers/by-nip/{"{nip}"}</span> (Bearer Token: {settings.external_token_set ? `aktif ${settings.external_token_hint}` : "belum diatur — gunakan EXTERNAL_API_TOKEN di .env"}).
                </p>
              )}
            </Panel>
          )}
          <Panel title="Daftar e-Voucher">
            {!vouchers.length ? <Empty text="Belum ada e-Voucher diterbitkan." /> : (
              <Table>
                <TableHeader><TableRow><TableHead>Kode</TableHead><TableHead>Pegawai</TableHead><TableHead>Program</TableHead><TableHead className="text-right">Nominal</TableHead><TableHead>Expired</TableHead><TableHead>Status</TableHead><TableHead>Invoice</TableHead></TableRow></TableHeader>
                <TableBody>
                  {vouchers.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell className="font-mono text-xs font-bold">{v.code}</TableCell>
                      <TableCell><div className="font-medium">{v.nama_pegawai}</div><div className="num text-xs text-slate-500">{v.nip_pegawai}</div></TableCell>
                      <TableCell>{v.event_program}</TableCell>
                      <TableCell className="text-right"><Money v={v.nominal} /></TableCell>
                      <TableCell className="text-xs">{tgl(v.expired_at)}</TableCell>
                      <TableCell><StatusBadge status={v.status} /></TableCell>
                      <TableCell className="num text-xs">{v.used_invoice || "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Panel>
        </TabsContent>
      </Tabs>
    </div>
  );
}
