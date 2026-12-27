import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { can, homePath, NAV, useMe } from "@/lib/auth";
import { isPortalSite, isProductionAdminHost, PORTAL_URL } from "@/lib/site";
import { endSession } from "@/lib/session";
import AppShell from "@/components/AppShell";
import { Loading } from "@/components/kit";
import { Button } from "@/components/ui/button";
import Landing from "@/pages/Landing";
import Login from "@/pages/Login";
import Pending from "@/pages/Pending";
import DashboardPage from "@/pages/Dashboard";
import Pos from "@/pages/Pos";
import Inventory from "@/pages/Inventory";
import Katering from "@/pages/Katering";
import Finance from "@/pages/Finance";
import Assets from "@/pages/Assets";
import Accounting from "@/pages/Accounting";
import Hrms from "@/pages/Hrms";
import SettingsPage from "@/pages/Settings";
import Portal from "@/pages/Portal";
import Klub from "@/pages/Klub";
import KasBank from "@/pages/KasBank";
import Benefits from "@/pages/Benefits";

const PAGES: Record<string, React.ReactNode> = {
  "/dashboard": <DashboardPage />, "/pos": <Pos />, "/inventory": <Inventory />, "/katering": <Katering />,
  "/finance": <Finance />, "/assets": <Assets />, "/accounting": <Accounting />, "/hrms": <Hrms />,
  "/settings": <SettingsPage />, "/portal": <Portal />, "/klub": <Klub />, "/kas-bank": <KasBank />, "/benefits": <Benefits />,
};

function PegawaiOnAdminHost() {
  useEffect(() => {
    if (isProductionAdminHost) {
      window.location.replace(`${PORTAL_URL}/portal`);
    }
  }, []);

  if (isProductionAdminHost) {
    return <div className="p-10"><Loading label="Mengalihkan ke Portal Pegawai…" /></div>;
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="glass w-full max-w-md rounded-3xl p-8 text-center shadow-xl">
        <h2 className="text-xl font-bold text-emerald-deep">Akses Khusus Admin</h2>
        <p className="mt-2 text-sm text-slate-600">
          Akun Anda terdaftar sebagai Pegawai (Member). Silakan gunakan Portal Pegawai di{" "}
          <a href={PORTAL_URL} className="font-semibold text-emerald-brand hover:underline">
            blanja.thi.web.id
          </a>
          .
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <a href={PORTAL_URL}>
            <Button className="bg-emerald-brand hover:bg-[#004720]">Buka Portal</Button>
          </a>
          <Button variant="outline" onClick={() => endSession("/login")}>
            Keluar
          </Button>
        </div>
      </div>
    </div>
  );
}

function Protected() {
  const { data: me, isLoading, isError } = useMe();
  if (isLoading) return <div className="p-10"><Loading label="Memeriksa sesi…" /></div>;
  if (isError || !me) return <Navigate to="/login" replace />;
  if (me.role === "pending") return <Pending />;

  if (isPortalSite) {
    return (
      <AppShell>
        <Routes>
          <Route path="/portal" element={<Portal />} />
          <Route path="*" element={<Navigate to="/portal" replace />} />
        </Routes>
      </AppShell>
    );
  }

  if (me.role === "pegawai") {
    return <PegawaiOnAdminHost />;
  }

  return (
    <AppShell>
      <Routes>
        {NAV.filter((n) => can(me, n.perm)).map((n) => (
          <Route key={n.path} path={n.path} element={PAGES[n.path]} />
        ))}
        <Route path="*" element={<Navigate to={homePath(me)} replace />} />
      </Routes>
    </AppShell>
  );
}

export default function App() {
  useEffect(() => {
    document.title = isPortalSite
      ? "THI One Stop Shopping Solution"
      : "THI Business Division Integrated System";
  }, []);

  return (
    <>
      <Routes>
        {isPortalSite && <Route path="/" element={<Landing />} />}
        <Route path="/login" element={<Login />} />
        <Route path="/*" element={<Protected />} />
      </Routes>
      <Toaster richColors />
    </>
  );
}
