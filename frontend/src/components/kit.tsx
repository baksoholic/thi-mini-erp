import type { ReactNode } from "react";
import { FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { download, rp } from "@/lib/format";

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: string; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between animate-fade-up">
      <div>
        {eyebrow && <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">{eyebrow}</div>}
        <h1 className="text-2xl font-bold tracking-tight text-emerald-deep md:text-[28px]" data-testid="page-title">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ children, className, title, action, testid }: { children: ReactNode; className?: string; title?: string; action?: ReactNode; testid?: string }) {
  return (
    <section data-testid={testid} className={cn("glass rounded-2xl p-4 shadow-[0_1px_2px_rgba(0,61,28,0.04),0_8px_24px_-12px_rgba(0,61,28,0.12)] md:p-5", className)}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-base font-semibold tracking-tight text-slate-900">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

const TONES = {
  emerald: "bg-emerald-subtle text-emerald-brand",
  gold: "bg-[#FEF9EE] text-amber-900",
  slate: "bg-white text-slate-900",
  red: "bg-red-50 text-red-700",
} as const;

export function Kpi({ label, value, hint, tone = "slate", icon, testid }: { label: string; value: string; hint?: ReactNode; tone?: keyof typeof TONES; icon?: ReactNode; testid: string }) {
  return (
    <div data-testid={testid} className={cn("relative overflow-hidden rounded-2xl border border-emerald-900/10 p-4 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-lg", TONES[tone])}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] opacity-75">{label}</span>
        {icon && <span className="opacity-70">{icon}</span>}
      </div>
      <div className="num mt-2 text-xl font-bold tracking-tight md:text-2xl" data-testid={`${testid}-value`}>{value}</div>
      {hint && <div className="mt-1 text-xs opacity-75">{hint}</div>}
    </div>
  );
}

const STATUS_STYLE: Record<string, string> = {
  SENT: "bg-emerald-100 text-emerald-800", TERKIRIM: "bg-emerald-100 text-emerald-800", LUNAS: "bg-emerald-100 text-emerald-800",
  Lunas: "bg-emerald-100 text-emerald-800", DIPOTONG: "bg-emerald-100 text-emerald-800", Berjalan: "bg-teal-100 text-teal-800",
  Disetujui: "bg-sky-100 text-sky-800", TERVALIDASI: "bg-sky-100 text-sky-800", POTONG_GAJI: "bg-sky-100 text-sky-800",
  PENDING: "bg-amber-100 text-amber-800", Pengajuan: "bg-amber-100 text-amber-800", DIPESAN: "bg-amber-100 text-amber-800",
  BELUM_DIBAYAR: "bg-amber-100 text-amber-800", BELUM: "bg-slate-100 text-slate-700",
  FAILED: "bg-red-100 text-red-700", Ditolak: "bg-red-100 text-red-700", "ADA GAGAL": "bg-red-100 text-red-700",
  GAGAL: "bg-red-100 text-red-700", MENGIRIM: "bg-sky-100 text-sky-800", TANPA_EMAIL: "bg-amber-100 text-amber-800",
};
const STATUS_LABEL: Record<string, string> = { BELUM_DIBAYAR: "Belum Dibayar", POTONG_GAJI: "Dipush Potong Gaji", BELUM: "Belum Jatuh Tempo",
  MENGIRIM: "Email dikirim…", TERKIRIM: "Terkirim", GAGAL: "Gagal", TANPA_EMAIL: "Tanpa email" };

export function StatusBadge({ status, testid }: { status: string; testid?: string }) {
  return (
    <Badge data-testid={testid} className={cn("rounded-full border-0 px-2 text-[11px] font-semibold", STATUS_STYLE[status] ?? "bg-slate-100 text-slate-700")}>
      {STATUS_LABEL[status] ?? status}
    </Badge>
  );
}

export function Money({ v, className }: { v: number; className?: string }) {
  return <span className={cn("num whitespace-nowrap", v < 0 && "text-red-600", className)}>{rp(v)}</span>;
}

export function ExportButtons({ path, testid, formats = ["xlsx", "pdf"] }: { path: string; testid: string; formats?: ("xlsx" | "pdf")[] }) {
  const sep = path.includes("?") ? "&" : "?";
  return (
    <div className="flex gap-2">
      {formats.includes("xlsx") && (
        <Button variant="outline" size="sm" data-testid={`${testid}-xlsx`} onClick={() => download(`${path}${sep}format=xlsx`)}>
          <FileSpreadsheet className="size-4 text-emerald-700" /> Excel
        </Button>
      )}
      {formats.includes("pdf") && (
        <Button variant="outline" size="sm" data-testid={`${testid}-pdf`} onClick={() => download(`${path}${sep}format=pdf`)}>
          <FileText className="size-4 text-red-600" /> PDF
        </Button>
      )}
    </div>
  );
}

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label className="text-xs font-medium text-slate-600">{label}</Label>
      {children}
    </div>
  );
}

export function SimpleSelect({ value, onChange, options, testid, placeholder = "Pilih…", className }: {
  value: string; onChange: (v: string) => void; options: [string, string][]; testid: string; placeholder?: string; className?: string;
}) {
  const map = Object.fromEntries(options);
  return (
    <Select value={value} onValueChange={(v: string) => onChange(v)}>
      <SelectTrigger className={cn("w-full bg-white", className)} data-testid={testid}>
        <SelectValue>{(v: unknown) => (v ? map[v as string] ?? String(v) : <span className="text-slate-400">{placeholder}</span>)}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map(([v, l]) => (
          <SelectItem key={v} value={v} data-testid={`${testid}-opt-${v}`}>{l}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function Loading({ label = "Memuat data…" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-10 text-sm text-slate-500" data-testid="loading">
      <Loader2 className="size-4 animate-spin text-emerald-700" /> {label}
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return <div className="py-10 text-center text-sm text-slate-500" data-testid="empty-state">{text}</div>;
}
