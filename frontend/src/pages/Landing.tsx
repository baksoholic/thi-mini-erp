import { Link, Navigate } from "react-router-dom";
import {
  ArrowRight,
  BadgePercent,
  ChefHat,
  Coins,
  FileText,
  HandCoins,
  ReceiptText,
  ShieldCheck,
  ShoppingCart,
  Trophy,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMe } from "@/lib/auth";

const UNITS = [
  {
    icon: ShoppingCart,
    title: "THI Mart",
    desc: "Belanja kebutuhan harian lebih hemat dengan harga khusus member & poin otomatis.",
  },
  {
    icon: ChefHat,
    title: "Katering Internal",
    desc: "Pesan makan siang pegawai & siswa dengan praktis langsung dari portal.",
  },
  {
    icon: HandCoins,
    title: "Pembiayaan Pegawai",
    desc: "Fasilitas pembiayaan barang transparan dengan jadwal angsuran teratur.",
  },
  {
    icon: Trophy,
    title: "Bimbel, Panahan & Futsal",
    desc: "Program pengembangan siswa, anak pegawai, dan umum dalam satu sistem.",
  },
];

const BENEFITS = [
  {
    icon: BadgePercent,
    title: "Diskon Khusus Member",
    desc: "Nikmati potongan harga otomatis setiap bertransaksi di THI Mart.",
  },
  {
    icon: Coins,
    title: "Poin Belanja",
    desc: "Kumpulkan poin dari setiap transaksi dan tukarkan pada belanja berikutnya.",
  },
  {
    icon: ReceiptText,
    title: "Struk Digital & Riwayat",
    desc: "Cek riwayat belanja bulanan dan kirim ulang struk ke email kapan saja.",
  },
  {
    icon: FileText,
    title: "Slip Potongan Gaji",
    desc: "Pantau rincian tagihan Mart, Katering, dan angsuran secara transparan.",
  },
];

export default function Landing() {
  const { data: me } = useMe();
  if (me) return <Navigate to="/portal" replace />;

  return (
    <div className="min-h-screen bg-[#F6F9F7] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-emerald-950/10 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-emerald-brand text-sm font-extrabold text-gold-bright shadow-sm">
              THI
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold text-emerald-deep">Blanja THI</div>
              <div className="text-[11px] text-slate-500">YPI Tunas Harapan Ilahi</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/login?mode=register">
              <Button variant="ghost" className="text-emerald-deep hover:bg-emerald-subtle">
                Daftar
              </Button>
            </Link>
            <Link to="/login">
              <Button className="rounded-xl bg-emerald-brand hover:bg-[#004720]">
                Masuk Portal
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <section className="islamic-pattern relative overflow-hidden bg-emerald-deep text-white">
        <div className="absolute -right-24 -top-24 size-96 rounded-full bg-emerald-2/30 blur-3xl" />
        <div className="absolute -bottom-32 left-10 size-80 rounded-full bg-gold/20 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-center lg:py-24">
          <div className="animate-fade-up">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-gold-bright backdrop-blur">
              <ShieldCheck className="size-3.5" />
              Portal Member & Unit Usaha YPI THI
            </div>
            <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
              Belanja, katering & layanan pegawai dalam satu portal.
            </h1>
            <p className="mt-4 max-w-xl text-base text-emerald-100/85 sm:text-lg">
              Akses riwayat belanja THI Mart, pesan katering harian, cek saldo poin, dan unduh slip potongan gaji langsung dari HP atau komputer Anda.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/login">
                <Button size="lg" className="h-12 rounded-xl bg-gold px-6 font-semibold text-emerald-deep hover:bg-gold-bright">
                  Masuk Portal Pegawai
                  <ArrowRight className="ml-2 size-4" />
                </Button>
              </Link>
              <Link to="/login?mode=register">
                <Button
                  size="lg"
                  variant="outline"
                  className="h-12 rounded-xl border-white/25 bg-white/5 px-6 text-white hover:bg-white/10 hover:text-white"
                >
                  Daftar Akun Member
                </Button>
              </Link>
            </div>
          </div>

          <div className="glass rounded-3xl border border-white/15 bg-white/10 p-6 text-white backdrop-blur-md">
            <div className="mb-4 flex items-center gap-3">
              <div className="grid size-11 place-items-center rounded-2xl bg-gold/20 text-gold-bright">
                <UserRound className="size-5" />
              </div>
              <div>
                <div className="text-sm font-semibold">Khusus Pegawai & Member</div>
                <div className="text-xs text-emerald-100/75">Terhubung dengan data HRMS THI</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              {["THI Mart", "Katering", "Pembiayaan", "Bimbel", "Panahan", "Futsal"].map((u) => (
                <div key={u} className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 font-medium">
                  {u}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="mb-10 max-w-2xl">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-brand">Unit Usaha</div>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-emerald-deep sm:text-3xl">
            Layanan terpadu Business Division
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {UNITS.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="mb-4 grid size-11 place-items-center rounded-xl bg-emerald-subtle text-emerald-brand">
                <Icon className="size-5" />
              </div>
              <h3 className="font-semibold text-emerald-deep">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-emerald-950/5 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="mb-10 max-w-2xl">
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-brand">Keuntungan Member</div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-emerald-deep sm:text-3xl">
              Transparan, hemat, dan serba digital
            </h2>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {BENEFITS.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="space-y-2.5">
                <div className="grid size-10 place-items-center rounded-xl bg-amber-50 text-amber-700">
                  <Icon className="size-5" />
                </div>
                <h3 className="font-semibold text-slate-900">{title}</h3>
                <p className="text-sm leading-relaxed text-slate-600">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="rounded-3xl bg-emerald-brand px-6 py-10 text-white sm:px-12 sm:py-14">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-xl">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Siap mengakses Portal Pegawai?
              </h2>
              <p className="mt-2 text-emerald-100/85">
                Gunakan email yang terdaftar di HRMS agar akun Anda otomatis terhubung sebagai Member THI.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/login">
                <Button size="lg" className="h-12 rounded-xl bg-gold px-6 font-semibold text-emerald-deep hover:bg-gold-bright">
                  Masuk Sekarang
                </Button>
              </Link>
              <Link to="/login?mode=register">
                <Button
                  size="lg"
                  variant="outline"
                  className="h-12 rounded-xl border-white/25 bg-white/10 px-6 text-white hover:bg-white/20 hover:text-white"
                >
                  Daftar Akun
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200/80 bg-white py-6 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} Business Division · YPI Tunas Harapan Ilahi
      </footer>
    </div>
  );
}
