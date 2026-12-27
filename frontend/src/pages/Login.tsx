import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, apiGet, apiPost } from "@/lib/api";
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
  const oauthError = searchParams.get("error");
  const { data: googleAuth } = useQuery({
    queryKey: ["google-auth-status"],
    queryFn: () => apiGet<{ enabled: boolean }>("/auth/google/status"),
    staleTime: 300_000,
    retry: false,
  });

  useEffect(() => {
    if (oauthError) toast.error(oauthError);
  }, [oauthError]);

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
          <img
            src="/images/logo-mark.png?v=2"
            alt="Logo THI Business Division"
            className="size-12 rounded-2xl bg-white object-contain p-1.5 shadow-lg shadow-black/20"
          />
          <div>
            <div className="font-bold">THI Business Division</div>
            <div className="text-xs text-emerald-200">YPI Tunas Harapan Ilahi</div>
          </div>
        </div>
        <div className="relative max-w-lg animate-fade-up">
          <div className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-gold-bright">
            {isPortalSite ? "Portal Member & Pegawai" : "THI Business Division Integrated System"}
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
          <div className="mb-5 flex justify-center lg:hidden">
            <img
              src="/images/logo-thi.png?v=2"
              alt="THI Business Division"
              className="h-24 w-auto rounded-2xl bg-white object-contain p-2 shadow-sm"
            />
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
          {googleAuth?.enabled && (
            <>
              <div className="my-4 flex items-center gap-3 text-xs text-slate-400">
                <div className="h-px flex-1 bg-slate-200" />
                <span>atau</span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => { window.location.href = "/api/auth/google/login"; }}
                data-testid="login-google-button"
                className="h-11 w-full rounded-xl border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                <svg className="size-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                </svg>
                Masuk dengan Google
              </Button>
            </>
          )}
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
