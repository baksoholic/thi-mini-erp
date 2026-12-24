import { Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { endSession } from "@/lib/session";
import { useMe } from "@/lib/auth";

export default function Pending() {
  const { data: me } = useMe();
  return (
    <div className="grid min-h-screen place-items-center p-6">
      <div className="glass max-w-md rounded-3xl p-8 text-center shadow-xl" data-testid="pending-page">
        <Clock className="mx-auto size-10 text-gold" />
        <h1 className="mt-4 text-xl font-bold text-emerald-deep">Akun menunggu persetujuan</h1>
        <p className="mt-2 text-sm text-slate-500">
          {me?.email} belum memiliki role akses. Hubungi Super Admin / Kabid Usaha untuk mengatur role Anda.
        </p>
        <Button variant="outline" className="mt-6" onClick={() => endSession("/login")} data-testid="pending-logout-button">Keluar</Button>
      </div>
    </div>
  );
}
