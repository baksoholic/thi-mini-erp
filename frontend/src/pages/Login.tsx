import { Navigate } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMe } from "@/lib/auth";

export default function Login() {
  const { data: me } = useMe();
  if (me) return <Navigate to="/" replace />;
  const signIn = () => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    const redirectUrl = window.location.origin + "/";
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="islamic-pattern relative hidden flex-col justify-between overflow-hidden bg-emerald-deep p-12 text-white lg:flex">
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
          <div className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-gold-bright">Mini ERP Unit Usaha</div>
          <h1 className="text-4xl font-bold leading-tight tracking-tight xl:text-5xl">
            THI Mart, Katering & Pembiayaan — dalam satu buku besar.
          </h1>
          <p className="mt-4 text-emerald-100/80">
            Kasir POS, potong gaji otomatis ke HRMS, jadwal angsuran, penyusutan aset, hingga Laba Rugi & Neraca konsolidasi yang selalu seimbang.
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
          <div className="mb-6 lg:hidden">
            <div className="grid size-12 place-items-center rounded-2xl bg-emerald-brand font-extrabold text-gold-bright">THI</div>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-emerald-deep">Masuk ke Sistem</h2>
          <p className="mt-1 text-sm text-slate-500">Gunakan akun Google yang terdaftar. Role akses (Kasir, Admin Katering, Keuangan, dll.) diatur oleh Super Admin.</p>
          <Button onClick={signIn} data-testid="login-google-button" className="mt-8 h-12 w-full rounded-xl bg-emerald-brand text-base hover:bg-[#004720]">
            <svg className="size-5" viewBox="0 0 24 24"><path fill="#fff" d="M21.35 11.1H12v2.98h5.35c-.23 1.43-1.66 4.2-5.35 4.2-3.22 0-5.85-2.67-5.85-5.96S8.78 6.36 12 6.36c1.83 0 3.06.78 3.76 1.45l2.56-2.47C16.68 3.82 14.55 2.9 12 2.9 6.98 2.9 2.9 6.98 2.9 12S6.98 21.1 12 21.1c5.25 0 8.73-3.69 8.73-8.89 0-.6-.07-1.05-.15-1.5z"/></svg>
            Masuk dengan Google
          </Button>
          <div className="mt-6 flex items-start gap-2 rounded-xl bg-emerald-subtle p-3 text-xs text-emerald-900">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" />
            Pegawai yang emailnya terdaftar di HRMS otomatis masuk sebagai Member dan dapat membuka Portal Pegawai.
          </div>
        </div>
      </div>
    </div>
  );
}
