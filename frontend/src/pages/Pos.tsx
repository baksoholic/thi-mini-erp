import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Banknote, Coins, Mail, Minus, Plus, QrCode, ScanBarcode, Search, TicketPercent, Trash2, UserCheck, Wallet, X } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { useToday } from "@/lib/auth";
import type { Employee, PayMethod, Product, Sale, SaleIn, Voucher } from "@/lib/types";
import { errMsg, num, rp } from "@/lib/format";
import { Field, Money, Panel, SimpleSelect } from "@/components/kit";
import { Receipt } from "@/components/Receipt";
import { useCashAccounts } from "@/components/AccountSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const METHODS: { v: PayMethod; label: string; icon: React.ReactNode }[] = [
  { v: "TUNAI", label: "Tunai", icon: <Banknote className="size-4" /> },
  { v: "QRIS", label: "QRIS/Transfer", icon: <QrCode className="size-4" /> },
  { v: "POTONG_GAJI", label: "Potong Gaji", icon: <Wallet className="size-4" /> },
  { v: "DEPOSIT", label: "Deposit Mart", icon: <Coins className="size-4" /> },
];

export default function Pos() {
  const { data: products = [] } = useQuery({ queryKey: ["products"], queryFn: () => apiGet<Product[]>("/products") });
  const { data: employees = [] } = useQuery({ queryKey: ["employees"], queryFn: () => apiGet<Employee[]>("/employees") });
  const { data: cfg } = useToday();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("Semua");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [nip, setNip] = useState("");
  const [metode, setMetode] = useState<PayMethod>("TUNAI");
  const [bayar, setBayar] = useState("");
  const [poin, setPoin] = useState("");
  const [voucherInput, setVoucherInput] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState<Voucher | null>(null);
  const [receipt, setReceipt] = useState<Sale | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const cats = ["Semua", ...new Set(products.map((p) => p.kategori))];
  const shown = products.filter((p) => (cat === "Semua" || p.kategori === cat) && (`${p.nama} ${p.kode}`.toLowerCase().includes(q.toLowerCase())));
  const member = employees.find((e) => e.nip === nip);
  const lines = Object.entries(cart).map(([id, qty]) => ({ p: products.find((x) => x.id === id)!, qty })).filter((l) => l.p);
  const subtotal = lines.reduce((s, l) => s + l.p.harga_jual * l.qty, 0);
  const diskon = member ? Math.round((subtotal * (cfg?.diskon_member_persen ?? 0)) / 100) : 0;
  const nilaiPoin = cfg?.nilai_poin ?? 100;
  const poinUse = member ? Math.min(Number(poin) || 0, member.poin, Math.floor((subtotal - diskon) / nilaiPoin)) : 0;
  const total = subtotal - diskon - poinUse * nilaiPoin;
  const voucherCut = appliedVoucher ? Math.min(appliedVoucher.nominal, total) : 0;
  const sisaBayar = Math.max(0, total - voucherCut);
  const kembali = (Number(bayar) || 0) - sisaBayar;
  const depositKurang = metode === "DEPOSIT" && (!member || sisaBayar > (member.deposit_saldo ?? 0));

  const checkVoucher = useMutation({
    mutationFn: (code: string) => apiGet<Voucher>(`/vouchers/check/${encodeURIComponent(code.trim().toUpperCase())}`),
    onSuccess: (v) => {
      setAppliedVoucher(v);
      if (!nip && v.nip_pegawai) setNip(v.nip_pegawai);
      toast.success(`Voucher ${v.code} (${rp(v.nominal)}) diterapkan`);
    },
    onError: (e) => { setAppliedVoucher(null); toast.error(errMsg(e)); },
  });

  const warnStock = (p: Product, qty: number) => {
    const sisa = p.stok - qty;
    if (sisa <= p.stok_min) toast.warning(`Stok ${p.nama} menipis: sisa ${sisa} ${p.satuan} (min. ${p.stok_min})`, { id: `low-${p.id}` });
  };
  const add = (p: Product) => {
    const qty = (cart[p.id] ?? 0) + 1;
    if (p.stok < qty) return toast.error(`Stok ${p.nama} habis`);
    warnStock(p, qty);
    setCart((c) => ({ ...c, [p.id]: qty }));
  };
  const [scan, setScan] = useState("");
  const isImeComposing = (e: React.KeyboardEvent<HTMLInputElement>) =>
    e.nativeEvent.isComposing || e.keyCode === 229;

  const onScanMember = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (isImeComposing(e)) return;
    const v = scan.trim().toLowerCase();
    const hit = employees.find((x) => x.nip.toLowerCase() === v || x.no_hp === v || x.email === v);
    if (hit) { setNip(hit.nip); setScan(""); toast.success(`Member: ${hit.nama}`); } else toast.error("Member tidak ditemukan");
  };
  const { data: accounts = [] } = useCashAccounts();
  const qris = accounts.find((a) => a.tipe === "QRIS" && a.aktif);
  const setQty = (id: string, qty: number) =>
    setCart((c) => {
      const n = { ...c };
      if (qty <= 0) delete n[id];
      else n[id] = qty;
      return n;
    });

  const checkout = useMutation({
    mutationFn: (body: SaleIn) => apiPost<Sale>("/sales", body),
    onSuccess: (s) => {
      // Member pegawai: struk dikirim ke email HRMS, tidak dicetak. Non-member / tanpa email: dialog cetak.
      if (s.email_status === "MENGIRIM") toast.info(`Struk ${s.no_invoice} dikirim ke ${s.email_to}`, { id: `mail-${s.id}` });
      else setReceipt(s);
      if (s.email_status === "TANPA_EMAIL") toast.warning("Email member belum tercatat di HRMS — struk dicetak");
      setCart({}); setBayar(""); setPoin(""); setNip(""); setMetode("TUNAI"); setVoucherInput(""); setAppliedVoucher(null);
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      queryClient.invalidateQueries({ queryKey: ["sales"] });
      toast.success(`Transaksi ${s.no_invoice} berhasil${s.metode === "POTONG_GAJI" ? ` · HRMS: ${s.sync_status}` : ""}`);
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const submit = () => {
    if (!lines.length) return toast.error("Keranjang masih kosong");
    if (metode === "POTONG_GAJI" && !member) return toast.error("Pilih Member Pegawai untuk Potong Gaji");
    if (metode === "DEPOSIT" && !member) return toast.error("Pilih Member Pegawai untuk Deposit THI Mart");
    if (metode === "TUNAI" && sisaBayar > 0 && bayar && Number(bayar) < sisaBayar) return toast.error("Uang dibayar kurang dari sisa tagihan");
    checkout.mutate({
      items: lines.map((l) => ({ product_id: l.p.id, qty: l.qty })),
      metode,
      nip: nip || null,
      poin_dipakai: poinUse,
      bayar: metode === "TUNAI" && bayar ? Number(bayar) : null,
      voucher_code: appliedVoucher ? appliedVoucher.code : null,
    });
  };

  const onScan = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (isImeComposing(e)) return;
    const hit = products.find((p) => p.kode === q.trim()) ?? (shown.length === 1 ? shown[0] : undefined);
    if (hit) { add(hit); setQ(""); }
  };

  const limitKurang = metode === "POTONG_GAJI" && member && (member.sisa_limit ?? 0) < sisaBayar;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_400px]">
      <div className="min-w-0">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <ScanBarcode className="absolute left-3 top-1/2 size-5 -translate-y-1/2 text-emerald-700" />
            <Input ref={searchRef} autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onScan} placeholder="Scan barcode atau cari nama produk lalu Enter…" className="h-12 rounded-xl bg-white pl-11 text-base" data-testid="pos-search-input" />
            <Search className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          </div>
        </div>
        <div className="mb-4 flex flex-wrap gap-2">
          {cats.map((c) => (
            <button key={c} onClick={() => setCat(c)} data-testid={`pos-cat-${c}`}
              className={cn("rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-[background-color,color,border-color] duration-200",
                cat === c ? "border-emerald-brand bg-emerald-brand text-white" : "border-slate-200 bg-white text-slate-600 hover:border-emerald-600")}>
              {c}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {shown.map((p) => (
            <button key={p.id} onClick={() => add(p)} disabled={p.stok <= 0} data-testid={`pos-product-${p.kode}`}
              className="glass group flex flex-col rounded-2xl p-4 text-left transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98] disabled:opacity-50">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-gold">{p.kategori}</span>
              <span className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm font-semibold text-slate-900">{p.nama}</span>
              <span className="num mt-2 text-base font-bold text-emerald-brand">{rp(p.harga_jual)}</span>
              <span className={cn("mt-1 text-[11px]", p.stok <= p.stok_min ? "font-semibold text-amber-700" : "text-slate-500")}>Stok {num(p.stok)} {p.satuan}</span>
            </button>
          ))}
        </div>
      </div>

      <Panel className="lg:sticky lg:top-20 lg:self-start" testid="pos-cart">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Keranjang</h2>
          {lines.length > 0 && <Button variant="ghost" size="sm" onClick={() => setCart({})} data-testid="pos-clear-cart"><Trash2 className="size-4" /> Kosongkan</Button>}
        </div>
        <div className="max-h-[260px] space-y-2 overflow-y-auto pr-1">
          {lines.length === 0 && <div className="rounded-xl border border-dashed p-6 text-center text-sm text-slate-400" data-testid="pos-cart-empty">Belum ada barang</div>}
          {lines.map(({ p, qty }) => (
            <div key={p.id} className="flex items-center gap-2 rounded-xl bg-white p-2.5 animate-pop" data-testid={`cart-line-${p.kode}`}>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{p.nama}</div>
                <div className="num text-xs text-slate-500">{rp(p.harga_jual)}</div>
              </div>
              <Button size="icon-xs" variant="outline" onClick={() => setQty(p.id, qty - 1)} data-testid={`cart-dec-${p.kode}`}><Minus /></Button>
              <span className="num w-6 text-center text-sm" data-testid={`cart-qty-${p.kode}`}>{qty}</span>
              {p.stok - qty <= p.stok_min && <span className="rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-800" data-testid={`cart-low-${p.kode}`}>sisa {p.stok - qty}</span>}
              <Button size="icon-xs" variant="outline" onClick={() => { if (qty < p.stok) { warnStock(p, qty + 1); setQty(p.id, qty + 1); } }} data-testid={`cart-inc-${p.kode}`}><Plus /></Button>
              <Money v={p.harga_jual * qty} className="w-24 text-right text-sm font-semibold" />
            </div>
          ))}
        </div>

        <div className="mt-4 space-y-3 border-t pt-4">
          <Input value={scan} onChange={(e) => setScan(e.target.value)} onKeyDown={onScanMember} placeholder="Scan kartu member / NIP / No. HP lalu Enter" className="h-9 bg-white" data-testid="pos-member-scan-input" />
          <Field label="Member Pegawai (diskon & poin)">
            <SimpleSelect testid="pos-member-select" value={nip || "UMUM"} onChange={(v) => setNip(v === "UMUM" ? "" : v)}
              options={[["UMUM", "Non-member / umum"], ...employees.filter((e) => e.status_aktif).map((e) => [e.nip, `${e.nama} · ${e.unit_kerja}`] as [string, string])]} />
          </Field>
          {member && (
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-emerald-subtle p-3 text-xs text-emerald-900" data-testid="pos-member-info">
              <div><UserCheck className="mr-1 inline size-3" />Sisa limit<div className="num text-xs font-bold">{rp(member.sisa_limit)}</div></div>
              <div>Deposit<div className="num text-xs font-bold">{rp(member.deposit_saldo ?? 0)}</div></div>
              <div>Poin<div className="num text-xs font-bold">{num(member.poin)}</div></div>
              <Input type="number" min={0} value={poin} onChange={(e) => setPoin(e.target.value)} placeholder={`Tukar poin (1 = ${rp(nilaiPoin)})`} className="col-span-3 h-8 bg-white" data-testid="pos-points-input" />
              <div className="col-span-3 flex items-center gap-1.5 truncate" data-testid="pos-member-email">
                <Mail className="size-3 shrink-0" />
                {member.email ? <span className="truncate">Struk dikirim ke <b>{member.email}</b> (HRMS)</span> : <span className="text-amber-800">Email belum ada di HRMS — struk dicetak</span>}
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <div className="flex gap-2">
              <Input
                value={voucherInput}
                onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  if (isImeComposing(e) || !voucherInput.trim()) return;
                  checkVoucher.mutate(voucherInput);
                }}
                placeholder="Kode e-Voucher (VCH-XXXX-XXXX)"
                className="h-9 bg-white font-mono text-xs uppercase"
                data-testid="pos-voucher-input"
              />
              <Button size="sm" variant="outline" disabled={!voucherInput.trim() || checkVoucher.isPending} onClick={() => checkVoucher.mutate(voucherInput)} data-testid="pos-voucher-apply">
                <TicketPercent className="size-4" /> Pakai
              </Button>
            </div>
            {appliedVoucher && (
              <div className="flex items-center justify-between rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
                <span><b>{appliedVoucher.code}</b> · {rp(appliedVoucher.nominal)} (sekali pakai)</span>
                <button type="button" aria-label="Hapus e-Voucher" onClick={() => { setAppliedVoucher(null); setVoucherInput(""); }}><X className="size-3.5" /></button>
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {METHODS.map((m) => (
              <button key={m.v} onClick={() => setMetode(m.v)} data-testid={`pos-method-${m.v}`}
                className={cn("flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-semibold transition-[background-color,border-color,color] duration-200",
                  metode === m.v ? "border-emerald-brand bg-emerald-brand text-white" : "border-slate-200 bg-white hover:border-emerald-600")}>
                {m.icon}{m.label}
              </button>
            ))}
          </div>
          {metode === "QRIS" && (
            <div className="flex items-center gap-3 rounded-xl border border-gold/40 bg-gold-light p-3 text-xs text-amber-900" data-testid="pos-qris-info">
              {qris?.qris_image_url ? <img src={qris.qris_image_url} alt="QRIS" className="size-20 rounded-lg bg-white" /> : <QrCode className="size-10" />}
              <div>Minta customer scan QRIS <b>{qris?.nama ?? "Bank / QRIS"}</b>{qris?.no_rekening && ` (NMID ${qris.no_rekening})`}. Pastikan dana masuk sebelum menekan Bayar.</div>
            </div>
          )}
          {metode === "TUNAI" && (
            <Field label="Uang diterima">
              <Input type="number" value={bayar} onChange={(e) => setBayar(e.target.value)} placeholder={String(total)} className="num bg-white" data-testid="pos-cash-input" />
            </Field>
          )}
          {limitKurang && <div className="rounded-lg bg-red-50 p-2 text-xs text-red-700" data-testid="pos-limit-warning">Sisa limit potong gaji tidak mencukupi untuk transaksi ini.</div>}
          {depositKurang && <div className="rounded-lg bg-red-50 p-2 text-xs text-red-700" data-testid="pos-deposit-warning">Saldo Deposit THI Mart tidak mencukupi untuk sisa tagihan ini.</div>}
          <div className="space-y-1 text-sm">
            <div className="flex justify-between text-slate-500"><span>Subtotal</span><Money v={subtotal} /></div>
            {diskon > 0 && <div className="flex justify-between text-emerald-700"><span>Diskon member {cfg?.diskon_member_persen}%</span><span className="num">-{rp(diskon)}</span></div>}
            {poinUse > 0 && <div className="flex justify-between text-emerald-700"><span>Tukar {poinUse} poin</span><span className="num">-{rp(poinUse * nilaiPoin)}</span></div>}
            {appliedVoucher && <div className="flex justify-between text-amber-800"><span>e-Voucher ({appliedVoucher.code})</span><span className="num">-{rp(voucherCut)}</span></div>}
            <div className="flex items-end justify-between pt-1"><span className="font-semibold">{appliedVoucher ? "Sisa Bayar" : "Total"}</span><span className="num text-2xl font-bold text-emerald-brand" data-testid="pos-total">{rp(sisaBayar)}</span></div>
            {metode === "TUNAI" && Number(bayar) > 0 && <div className="flex justify-between text-slate-500"><span>Kembalian</span><Money v={kembali} /></div>}
          </div>
          <Button onClick={submit} disabled={checkout.isPending || !!limitKurang || depositKurang} className="h-12 w-full rounded-xl bg-emerald-brand text-base hover:bg-[#004720]" data-testid="pos-checkout-button">
            {checkout.isPending ? "Memproses…" : `Bayar ${rp(sisaBayar)}`}
          </Button>
        </div>
      </Panel>
      <Receipt sale={receipt} open={!!receipt} onOpenChange={(o) => { if (!o) { setReceipt(null); searchRef.current?.focus(); } }} />
    </div>
  );
}
