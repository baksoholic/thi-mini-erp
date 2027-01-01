import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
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
  const [showPassword, setShowPassword] = useState(false);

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

  const bgImage = isPortalSite ? "/images/hero-blanja.jpg" : "/images/login-admin-bg.jpg";

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0B4A34] text-white">
      {/* Full-bleed background photo */}
      <img
        src={bgImage}
        alt=""
        aria-hidden="true"
        fetchPriority="high"
        className="pointer-events-none absolute inset-0 size-full object-cover"
      />
      {/* Clean solid emerald translucent overlay (no pattern) */}
      <div className="pointer-events-none absolute inset-0 bg-[#0A4D35]/70" />

      <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl items-center px-6 py-10 lg:px-12">
        <div className="grid w-full items-center gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16">
          {/* Left branding & headline column */}
          <div className="hidden flex-col justify-center lg:flex">
            <div className="mb-10 flex items-center gap-3.5">
              <img
                src="/images/logo-mark.png?v=2"
                alt="Logo THI Business Division"
                className="size-12 rounded-2xl bg-white object-contain p-1.5 shadow-lg shadow-black/20"
              />
              <div>
                <div className="text-lg font-bold leading-tight text-white">
                  {isPortalSite ? "Blanja THI" : "THI Business Division"}
                </div>
                <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-emerald-100/80">
                  {isPortalSite ? "One Stop Shopping Solution" : "THI Business Suite"}
                </div>
              </div>
            </div>

            <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-emerald-100/80">
              / {isPortalSite ? "Portal Member & Pegawai" : "Panel Manajemen Keuangan & Usaha"}
            </div>
            <h1 className="max-w-lg text-4xl font-bold leading-[1.12] tracking-tight text-white xl:text-5xl">
              {isPortalSite
                ? "Belanja, katering & layanan pegawai dalam satu portal."
                : "Kelola unit usaha & keuangan dengan presisi."}
            </h1>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-emerald-50/85">
              {isPortalSite
                ? "Akses riwayat belanja THI Mart, pesan katering harian, cek saldo poin member, dan lihat rincian slip potongan gaji secara transparan."
                : "Sistem ERP terpadu THI Mart, Katering Internal, Pembiayaan Pegawai, Aset Tetap, hingga Laba Rugi & Neraca terintegrasi HRMS."}
            </p>
            <div className="mt-10 text-xs text-emerald-100/65">
              © {new Date().getFullYear()} THI Business Division · YPI Tunas Harapan Ilahi. Semua hak dilindungi.
            </div>
          </div>

          {/* Right frosted glass login card */}
          <div className="mx-auto w-full max-w-[420px]">
            <div className="rounded-3xl border border-white/20 bg-white/10 p-7 shadow-2xl shadow-black/25 backdrop-blur-xl sm:p-8">
              {isPortalSite && (
                <Link
                  to="/"
                  className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-100/85 hover:text-white"
                >
                  <ArrowLeft className="size-3.5" />
                  Kembali ke Beranda
                </Link>
              )}

              <div className="mb-6 flex flex-col items-center text-center">
                <div className="mb-4 grid size-12 place-items-center rounded-2xl border border-white/25 bg-emerald-500/30 text-white shadow-inner">
                  <Lock className="size-5" />
                </div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-100/75">
                  {activeMode === "login" ? "Masuk / Sign In" : "Daftar / Register"}
                </div>
                <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-white">
                  {isPortalSite
                    ? activeMode === "login"
                      ? "Selamat Datang Kembali"
                      : "Buat Akun Member"
                    : "Selamat Datang Kembali"}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-emerald-50/80">
                  {isPortalSite
                    ? activeMode === "login"
                      ? "Silakan masuk ke akun Anda untuk mengakses portal pegawai."
                      : "Email yang terdaftar di HRMS otomatis mendapat akses Member."
                    : "Silakan masuk untuk mengelola sistem THI Business Division."}
                </p>
              </div>

              <form onSubmit={onSubmit} className="space-y-4">
                {activeMode === "register" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="name" className="text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-50/90">
                      Nama Lengkap
                    </Label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-emerald-100/70" />
                      <Input
                        id="name"
                        required
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ahmad Fauzi"
                        className="h-11 rounded-xl border-white/25 bg-white/10 pl-10 text-white placeholder:text-emerald-50/55 focus-visible:border-emerald-300 focus-visible:ring-emerald-300/30"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-50/90">
                    Alamat Email
                  </Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-emerald-100/70" />
                    <Input
                      id="email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@thi.sch.id"
                      className="h-11 rounded-xl border-white/25 bg-white/10 pl-10 text-white placeholder:text-emerald-50/55 focus-visible:border-emerald-300 focus-visible:ring-emerald-300/30"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password" className="text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-50/90">
                    Kata Sandi
                  </Label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-emerald-100/70" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={activeMode === "register" ? 6 : 1}
                      autoComplete={activeMode === "login" ? "current-password" : "new-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="h-11 rounded-xl border-white/25 bg-white/10 pl-10 pr-10 text-white placeholder:text-emerald-50/55 focus-visible:border-emerald-300 focus-visible:ring-emerald-300/30"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-100/70 hover:text-white"
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={authMut.isPending}
                  data-testid="login-submit-button"
                  className="mt-2 h-11 w-full rounded-xl bg-[#009970] text-sm font-semibold text-white shadow-lg shadow-emerald-950/25 hover:bg-[#00825f]"
                >
                  {authMut.isPending
                    ? "Memproses…"
                    : activeMode === "login"
                      ? "Masuk ke Sistem"
                      : "Daftar Akun"}
                  {!authMut.isPending && <ArrowRight className="ml-2 size-4" />}
                </Button>
              </form>

              {googleAuth?.enabled && (
                <>
                  <div className="my-5 flex items-center gap-3">
                    <div className="h-px flex-1 bg-white/20" />
                    <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-emerald-50/85">
                      Atau lanjutkan dengan
                    </span>
                    <div className="h-px flex-1 bg-white/20" />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => { window.location.href = "/api/auth/google/login"; }}
                    data-testid="login-google-button"
                    className="h-11 w-full rounded-xl border-white/80 bg-white font-semibold text-slate-800 shadow-sm hover:bg-emerald-50"
                  >
                    <svg className="size-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                    </svg>
                    Sign in with Google
                  </Button>
                </>
              )}

              {allowRegister && (
                <div className="mt-5 text-center text-xs text-emerald-50/85">
                  {activeMode === "login" ? (
                    <>
                      Belum punya akun?{" "}
                      <button
                        type="button"
                        onClick={() => setMode("register")}
                        className="font-semibold text-white underline underline-offset-2 hover:text-emerald-200"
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
                        className="font-semibold text-white underline underline-offset-2 hover:text-emerald-200"
                      >
                        Masuk
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="mt-4 text-center text-[11px] text-emerald-100/70 lg:hidden">
              © {new Date().getFullYear()} THI Business Division · YPI Tunas Harapan Ilahi
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
