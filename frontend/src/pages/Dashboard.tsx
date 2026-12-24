import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowUpRight, Boxes, HandCoins, PiggyBank, ReceiptText, TrendingUp, Wallet } from "lucide-react";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiGet } from "@/lib/api";
import type { Dashboard } from "@/lib/types";
import { bulan, num, rp, UNIT_LABEL } from "@/lib/format";
import { Kpi, Loading, Money, PageHeader, Panel } from "@/components/kit";
import { buttonVariants } from "@/components/ui/button";

const short = (v: number) => (Math.abs(v) >= 1e6 ? `${num(v / 1e6, 1)} jt` : num(v));

export default function DashboardPage() {
  const { data, isLoading } = useQuery({ queryKey: ["dashboard"], queryFn: () => apiGet<Dashboard>("/dashboard") });
  if (isLoading || !data) return <Loading />;
  return (
    <div>
      <PageHeader
        eyebrow={`Konsolidasi · ${bulan(data.periode)}`}
        title="Dashboard Eksekutif Unit Usaha"
        subtitle="Ringkasan kinerja THI Mart, Katering Internal, dan Pembiayaan Pegawai — langsung dari buku besar."
        actions={
          <>
            <Link to="/accounting" className={buttonVariants({ variant: "outline", size: "sm" })} data-testid="dash-link-accounting">Laporan Keuangan <ArrowUpRight className="size-3.5" /></Link>
            <Link to="/pos" className={buttonVariants({ size: "sm" })} data-testid="dash-link-pos">Buka POS</Link>
          </>
        }
      />
      <div className="relative mb-6 overflow-hidden rounded-3xl bg-emerald-brand p-6 text-white islamic-pattern animate-fade-up md:p-8">
        <div className="absolute -right-10 -top-16 size-64 rounded-full bg-gold/20 blur-3xl" />
        <div className="relative grid gap-6 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#F7D78A]">Total Omzet Bulan Ini</div>
            <div className="num mt-2 text-3xl font-bold md:text-4xl" data-testid="kpi-omzet-value">{rp(data.omzet_bulan_ini)}</div>
            <div className="mt-2 text-sm text-emerald-100">Gabungan pendapatan 3 lini usaha</div>
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#F7D78A]">Laba Bersih Bulan Ini</div>
            <div className="num mt-2 text-2xl font-bold" data-testid="kpi-laba-value">{rp(data.laba_bersih_bulan_ini)}</div>
            <div className="mt-1 text-xs text-emerald-100">Setelah HPP, beban & penyusutan</div>
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#F7D78A]">Saldo Kas & Bank</div>
            <div className="num mt-2 text-2xl font-bold" data-testid="kpi-kas-value">{rp(data.saldo_kas)}</div>
            <div className="mt-1 text-xs text-emerald-100">Kas tunai + rekening/QRIS</div>
          </div>
        </div>
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi testid="kpi-piutang-pending" tone="gold" label="Potong Gaji Pending/Gagal" value={rp(data.piutang_pending + data.piutang_gagal)} icon={<ReceiptText className="size-4" />}
          hint={<Link to="/hrms" className="underline">Gagal: {rp(data.piutang_gagal)}</Link>} />
        <Kpi testid="kpi-piutang-terkirim" tone="emerald" label="Potong Gaji Terkirim" value={rp(data.piutang_terkirim)} icon={<Wallet className="size-4" />} hint="Menunggu payroll HRMS" />
        <Kpi testid="kpi-inventori" label="Nilai Inventori" value={rp(data.nilai_inventori)} icon={<Boxes className="size-4" />}
          hint={data.stok_menipis ? <span className="flex items-center gap-1 text-amber-700"><AlertTriangle className="size-3" /> {data.stok_menipis} produk stok menipis</span> : "Barang & logistik dapur"} />
        <Kpi testid="kpi-pembiayaan" label="Pembiayaan Aktif" value={`${data.pembiayaan_aktif} kontrak`} icon={<HandCoins className="size-4" />} hint={`Outstanding ${rp(data.pembiayaan_outstanding)}`} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Panel title="Perbandingan Pendapatan per Lini Usaha (6 bulan)" testid="dash-chart">
          <div className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data.chart.map((c) => ({ ...c, label: bulan(c.bulan) }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={(v: number) => short(v)} tick={{ fontSize: 11 }} width={60} />
                <Tooltip formatter={(v: number) => rp(v)} />
                <Legend />
                <Bar dataKey="mart" name="THI Mart" stackId="a" fill="#005929" radius={[0, 0, 0, 0]} />
                <Bar dataKey="katering" name="Katering" stackId="a" fill="#C6A15B" />
                <Bar dataKey="finance" name="Finance" stackId="a" fill="#00834A" />
                <Bar dataKey="klub" name="Bimbel & Klub" stackId="a" fill="#0F766E" radius={[6, 6, 0, 0]} />
                <Line dataKey="laba" name="Laba Bersih" stroke="#0F172A" strokeWidth={2} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Kinerja Unit Bulan Ini" testid="dash-units">
          <div className="space-y-3">
            {data.unit_bulan_ini.map((u) => {
              const margin = u.pendapatan ? (u.laba_bersih / u.pendapatan) * 100 : 0;
              return (
                <div key={u.unit} className="rounded-xl border border-slate-200 bg-white p-4" data-testid={`dash-unit-${u.unit}`}>
                  <div className="flex items-center justify-between">
                    <div className="font-semibold">{UNIT_LABEL[u.unit]}</div>
                    <span className={`text-xs font-semibold ${margin >= 0 ? "text-emerald-700" : "text-red-600"}`}><TrendingUp className="mr-1 inline size-3" />{num(margin, 1)}%</span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-slate-500">
                    <div>Pendapatan<div className="text-sm font-semibold text-slate-900"><Money v={u.pendapatan} /></div></div>
                    <div>HPP + Beban<div className="text-sm font-semibold text-slate-900"><Money v={u.hpp + u.beban} /></div></div>
                    <div>Laba<div className="text-sm font-semibold"><Money v={u.laba_bersih} /></div></div>
                  </div>
                </div>
              );
            })}
            <div className="flex items-center gap-2 rounded-xl bg-gold-light p-3 text-xs text-amber-900">
              <PiggyBank className="size-4" /> Angka bulan berjalan; jurnal angsuran tercatat saat diproses potong gaji.
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
