import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiPost } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import type { Employee, Financing, FinancingIn } from "@/lib/types";
import { errMsg, rp } from "@/lib/format";
import { Field, SimpleSelect } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function calcFinancing(f: FinancingIn) {
  const margin = f.margin_tipe === "PERSEN" ? Math.round((f.harga_pokok * f.margin_nilai) / 100) : f.margin_nilai;
  const total = f.harga_pokok + margin;
  const pokok = Math.max(total - f.dp, 0);
  return { margin, total, pokok, angsuran: f.tenor ? pokok / f.tenor : 0 };
}

export function FinancingForm({ employees, onDone, submitLabel = "Ajukan Pembiayaan" }: { employees?: Employee[]; onDone?: () => void; submitLabel?: string }) {
  const [f, setF] = useState<FinancingIn>({ nip: null, barang: "", kategori: "Elektronik", harga_pokok: 0, margin_tipe: "PERSEN", margin_nilai: 10, dp: 0, tenor: 12 });
  const c = calcFinancing(f);
  const m = useMutation({
    mutationFn: () => apiPost<Financing>("/financings", f),
    onSuccess: (r) => {
      ["financings", "portal"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
      toast.success(`Pengajuan ${r.no} tersimpan`);
      setF({ ...f, barang: "", harga_pokok: 0, dp: 0 });
      onDone?.();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const setN = (k: keyof FinancingIn, v: string) => setF({ ...f, [k]: Number(v) || 0 });
  return (
    <div className="grid gap-4 md:grid-cols-[1fr_260px]">
      <div className="grid grid-cols-2 gap-3">
        {employees && (
          <Field label="Pegawai" className="col-span-2">
            <SimpleSelect testid="fin-nip-select" value={f.nip ?? ""} onChange={(v) => setF({ ...f, nip: v })} options={employees.map((e) => [e.nip, `${e.nama} · ${e.unit_kerja}`])} />
          </Field>
        )}
        <Field label="Nama Barang" className="col-span-2"><Input value={f.barang} onChange={(e) => setF({ ...f, barang: e.target.value })} data-testid="fin-barang-input" /></Field>
        <Field label="Kategori"><SimpleSelect testid="fin-kategori-select" value={f.kategori} onChange={(v) => setF({ ...f, kategori: v })} options={["Elektronik", "Kendaraan", "Kebutuhan Rumah Tangga", "Lainnya"].map((x) => [x, x])} /></Field>
        <Field label="Harga Pokok / Modal"><Input type="number" value={f.harga_pokok || ""} onChange={(e) => setN("harga_pokok", e.target.value)} data-testid="fin-pokok-input" /></Field>
        <Field label="Jenis Margin"><SimpleSelect testid="fin-margintipe-select" value={f.margin_tipe} onChange={(v) => setF({ ...f, margin_tipe: v as "RP" | "PERSEN" })} options={[["PERSEN", "Persen (%)"], ["RP", "Rupiah (Rp)"]]} /></Field>
        <Field label={f.margin_tipe === "PERSEN" ? "Margin (%)" : "Margin (Rp)"}><Input type="number" value={f.margin_nilai} onChange={(e) => setN("margin_nilai", e.target.value)} data-testid="fin-margin-input" /></Field>
        <Field label="Uang Muka (DP)"><Input type="number" value={f.dp || ""} onChange={(e) => setN("dp", e.target.value)} data-testid="fin-dp-input" /></Field>
        <Field label="Tenor (bulan)"><Input type="number" min={1} max={60} value={f.tenor} onChange={(e) => setN("tenor", e.target.value)} data-testid="fin-tenor-input" /></Field>
      </div>
      <div className="flex flex-col justify-between rounded-2xl bg-emerald-brand p-4 text-white islamic-pattern" data-testid="fin-simulation">
        <div className="space-y-2 text-sm">
          <div className="flex justify-between"><span className="text-emerald-100">Margin</span><span className="num">{rp(c.margin)}</span></div>
          <div className="flex justify-between"><span className="text-emerald-100">Total Pembiayaan</span><span className="num">{rp(c.total)}</span></div>
          <div className="flex justify-between"><span className="text-emerald-100">Dibiayai (setelah DP)</span><span className="num">{rp(c.pokok)}</span></div>
          <div className="border-t border-white/20 pt-2 text-xs text-[#F7D78A]">Angsuran per bulan</div>
          <div className="num text-2xl font-bold" data-testid="fin-angsuran-value">{rp(c.angsuran)}</div>
          <div className="text-xs text-emerald-100">× {f.tenor} bulan, dipotong gaji via HRMS</div>
        </div>
        <Button className="mt-4 bg-gold text-emerald-deep hover:bg-[#B38F48]" disabled={!f.barang || !f.harga_pokok || (employees && !f.nip) || m.isPending} onClick={() => m.mutate()} data-testid="fin-submit-button">
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
