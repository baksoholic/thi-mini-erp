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
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMe } from "@/lib/auth";

const UNIT_LOGOS = [
  { name: "THI Mart", src: "/images/logo-mart.png?v=3" },
  { name: "THI Catering", src: "/images/logo-catering.png?v=3" },
  { name: "THI Bimbel", src: "/images/logo-bimbel.png?v=3" },
  { name: "THI Archery School", src: "/images/logo-panahan.png?v=4" },
  { name: "THI Sekolah Futsal", src: "/images/logo-futsal.png?v=3" },
];

const UNITS = [
  {
    icon: ShoppingCart,
    title: "THI Mart",
    tag: "Ritel & POS",
    image: "/images/unit-mart.jpg",
    logo: "/images/logo-mart.png?v=3",
    desc: "Belanja kebutuhan harian lebih hemat dengan harga khusus member & poin otomatis.",
  },
  {
    icon: ChefHat,
    title: "Katering Internal",
    tag: "Halal & Harian",
    image: "/images/unit-katering.svg",
    logo: "/images/logo-catering.png?v=3",
    desc: "Pesan makan siang pegawai & siswa dengan praktis langsung dari portal.",
  },
  {
    icon: HandCoins,
    title: "Pembiayaan Pegawai",
    tag: "Cicilan Transparan",
    image: "/images/unit-finance.jpg",
    logo: "/images/logo-mark.png?v=2",
    desc: "Fasilitas pembiayaan barang dengan jadwal angsuran teratur & transparan.",
  },
  {
    icon: Trophy,
    title: "Bimbel, Panahan & Futsal",
    tag: "Edukasi & Klub",
    image: "/images/unit-klub.jpg",
    logo: "/images/logo-panahan.png?v=4",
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
            <img
              src="/images/logo-mark.png?v=2"
              alt="Logo THI Business Division"
              className="size-10 rounded-xl bg-white object-contain p-1 shadow-sm ring-1 ring-emerald-950/10"
            />
            <div className="leading-tight">
              <div className="text-sm font-bold text-emerald-deep">THI Business Division</div>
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
        <img
          src="/images/hero-blanja.jpg"
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          className="pointer-events-none absolute inset-0 size-full object-cover opacity-15"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-emerald-deep via-emerald-deep/90 to-emerald-deep/70" />
        <div className="absolute -right-24 -top-24 size-96 rounded-full bg-emerald-2/30 blur-3xl" />
        <div className="absolute -bottom-32 left-10 size-80 rounded-full bg-gold/20 blur-3xl" />

        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:py-24">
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

          <div className="relative">
            <div className="overflow-hidden rounded-3xl border border-white/20 bg-white/10 p-2 shadow-2xl backdrop-blur-sm">
              <div className="relative aspect-[16/10] overflow-hidden rounded-2xl">
                <img
                  src="/images/hero-blanja.jpg"
                  alt="THI Mart dan Unit Usaha YPI Tunas Harapan Ilahi"
                  fetchPriority="high"
                  className="size-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-emerald-deep/80 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-gold-bright">Business Division THI</div>
                    <div className="text-sm font-semibold text-white">6 Unit Usaha Terintegrasi</div>
                  </div>
                  <div className="rounded-xl bg-white/95 px-3 py-1.5 text-xs font-bold text-emerald-deep shadow">
                    HRMS Ready
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-emerald-950/5 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <div className="mb-6 text-center text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
            Unit Usaha di Bawah Naungan THI Business Division
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-5">
            {UNIT_LOGOS.map((l) => (
              <div
                key={l.name}
                className="flex h-24 items-center justify-center rounded-2xl border border-slate-100 bg-white px-5 py-3 shadow-xs transition hover:border-emerald-200 hover:shadow-sm sm:h-28 sm:px-6"
              >
                <img
                  src={l.src}
                  alt={l.name}
                  decoding="async"
                  className="h-14 w-auto max-w-[160px] object-contain sm:h-16 sm:max-w-[180px]"
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="mb-10 max-w-2xl">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-brand">Unit Usaha</div>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-emerald-deep sm:text-3xl">
            Layanan terpadu Business Division
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Semua kebutuhan belanja, konsumsi harian, pembiayaan, hingga kegiatan pengembangan siswa dan umum.
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {UNITS.map(({ icon: Icon, title, tag, image, logo, desc }) => (
            <div
              key={title}
              className="group overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs transition duration-300 hover:-translate-y-1 hover:shadow-lg"
            >
              <div className="relative aspect-[4/3] overflow-hidden bg-emerald-subtle">
                <img
                  src={image}
                  alt={title}
                  loading="lazy"
                  decoding="async"
                  className="size-full object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
                <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-emerald-deep shadow-xs">
                  <Icon className="size-3.5 text-emerald-brand" />
                  {tag}
                </span>
                <img
                  src={logo}
                  alt={`Logo ${title}`}
                  loading="lazy"
                  decoding="async"
                  className="absolute bottom-3 right-3 h-10 w-auto max-w-[110px] rounded-xl bg-white object-contain px-2 py-1 shadow-md ring-1 ring-black/5"
                />
              </div>
              <div className="p-5">
                <h3 className="font-semibold text-emerald-deep">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{desc}</p>
              </div>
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
              <div key={title} className="space-y-2.5 rounded-2xl border border-slate-100 bg-[#F9FBFA] p-5">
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
        <div className="relative overflow-hidden rounded-3xl bg-emerald-brand px-6 py-10 text-white sm:px-12 sm:py-14">
          <img
            src="/images/login-bg.jpg"
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            className="pointer-events-none absolute inset-0 size-full object-cover opacity-20 mix-blend-luminosity"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-emerald-deep/90 via-emerald-brand/75 to-emerald-deep/80" />
          <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-xl">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Siap mengakses Portal Pegawai?
              </h2>
              <p className="mt-2 text-emerald-100/90">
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
