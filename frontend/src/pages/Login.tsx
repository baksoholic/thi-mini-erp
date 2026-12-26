import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, apiPost } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { beginSession } from "@/lib/session";
import { isPortalSite } from "@/lib/site";

export default function Login() {
  const { data: me } = useMe();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const allowRegister = isPortalSite;
  const initialMode =
    allowRegister && searchParams.get("mode") === "register" ? "register" : "login";
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const activeMode = allowRegister ? mode : "login";

  const authMut = useMutation({
    mutationFn: () =>
      activeMode === "login"
        ? apiPost("/auth/login", { email, password })
        : apiPost("/auth/register", { name, email, password }),
    onSuccess: () => {
      beginSession();
      navigate(isPortalSite ? "/portal" : "/", { replace: true });
    },
    onError: (err) => {
      const detail =
        err instanceof ApiError &&
        typeof err.body === "object" &&
        err.body !== null &&
        "detail" in err.body
          ? String((err.body as { detail: unknown }).detail)
          : "Gagal memproses autentikasi";
      toast.error(detail);
    },
  });

  if (me) return <Navigate to={isPortalSite ? "/portal" : "/"} replace />;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    authMut.mutate();
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="islamic-pattern relative hidden flex-col justify-between overflow-hidden bg-emerald-deep p-12 text-white lg:flex">
        <img
          src="/images/login-bg.jpg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 size-full object-cover opacity-30 mix-blend-luminosity"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-emerald-deep/95 via-emerald-deep/65 to-emerald-deep/80" />
        <div className="absolute -right-24 -top-24 size-96 rounded-full bg-emerald-2/30 blur-3xl" />
        <div className="absolute -bottom-32 left-10 size-80 rounded-full bg-gold/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <div className="grid size-12 place-items-center rounded-2xl bg-gold font-extrabold text-emerald-deep">THI</div>
          <div>
            <div className="font-bold">YPI Tunas Harapan Ilahi</div>
            <div className="text-xs text-emerald-200">Business Division Yayasan</div>
          </div>
        </div>
        <div className="relative max-w-lg animate-fade-up">
          <div className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-gold-bright">
            {isPortalSite ? "Portal Member & Pegawai" : "Panel Admin Mini ERP"}
          </div>
          <h1 className="text-4xl font-bold leading-tight tracking-tight xl:text-5xl">
            {isPortalSite
              ? "Riwayat belanja, katering & slip potongan gaji Anda."
              : "THI Mart, Katering & Pembiayaan — dalam satu buku besar."}
          </h1>
          <p className="mt-4 text-emerald-100/80">
            {isPortalSite
              ? "Pantau transaksi THI Mart, saldo poin member, pesanan katering, hingga rincian angsuran dengan mudah dan transparan."
              : "Kasir POS, potong gaji otomatis ke HRMS, jadwal angsuran, penyusutan aset, hingga Laba Rugi & Neraca konsolidasi yang selalu seimbang."}
          </p>
        </div>
        <div className="relative grid grid-cols-3 gap-3 text-xs xl:grid-cols-6">
          {["THI Mart", "Katering", "Finance", "Bimbel", "Panahan", "Futsal"].map((u) => (
            <div key={u} className="rounded-xl border border-white/10 bg-white/5 p-3 backdrop-blur">
              <div className="text-gold-bright">Unit</div>
              <div className="font-semibold">{u}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="glass w-full max-w-md rounded-3xl p-8 shadow-xl animate-fade-up">
          {isPortalSite && (
            <Link
              to="/"
              className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-brand hover:underline"
            >
              <ArrowLeft className="size-3.5" />
              Kembali ke Beranda
            </Link>
          )}
          <div className="mb-6 lg:hidden">
            <div className="grid size-12 place-items-center rounded-2xl bg-emerald-brand font-extrabold text-gold-bright">THI</div>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-emerald-deep">
            {isPortalSite
              ? activeMode === "login"
                ? "Masuk Portal Pegawai"
                : "Daftar Akun Member"
              : "Masuk Panel Admin"}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {isPortalSite
              ? activeMode === "login"
                ? "Masukkan email dan kata sandi akun member Anda."
                : "Buat akun baru. Pegawai terdaftar HRMS otomatis mendapat akses Member."
              : "Khusus pengelola & staf operasional. Akun diatur oleh Super Admin."}
          </p>
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            {activeMode === "register" && (
              <div className="space-y-1.5">
                <Label htmlFor="name">Nama Lengkap</Label>
                <Input
                  id="name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ahmad Fauzi"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@thi.sch.id"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Kata Sandi</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={activeMode === "register" ? 6 : 1}
                autoComplete={activeMode === "login" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>
            <Button
              type="submit"
              disabled={authMut.isPending}
              data-testid="login-submit-button"
              className="mt-2 h-11 w-full rounded-xl bg-emerald-brand text-base hover:bg-[#004720]"
            >
              {authMut.isPending
                ? "Memproses…"
                : activeMode === "login"
                  ? "Masuk"
                  : "Daftar"}
            </Button>
          </form>
          {allowRegister && (
            <div className="mt-4 text-center text-sm text-slate-500">
              {activeMode === "login" ? (
                <>
                  Belum punya akun?{" "}
                  <button
                    type="button"
                    onClick={() => setMode("register")}
                    className="font-semibold text-emerald-brand hover:underline"
                  >
                    Daftar
                  </button>
                </>
              ) : (
                <>
                  Sudah punya akun?{" "}
                  <button
                    type="button"
                    onClick={() => setMode("login")}
                    className="font-semibold text-emerald-brand hover:underline"
                  >
                    Masuk
                  </button>
                </>
              )}
            </div>
          )}
          <div className="mt-6 flex items-start gap-2 rounded-xl bg-emerald-subtle p-3 text-xs text-emerald-900">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" />
            {isPortalSite
              ? "Pegawai yang emailnya terdaftar di HRMS otomatis masuk sebagai Member dan dapat membuka Portal Pegawai."
              : "Akses admin dilindungi oleh role & permission. Pegawai silakan masuk melalui blanja.thi.web.id."}
          </div>
        </div>
      </div>
    </div>
  );
}
