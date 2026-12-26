import { Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { can, homePath, NAV, useMe } from "@/lib/auth";
import AppShell from "@/components/AppShell";
import { Loading } from "@/components/kit";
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

const PAGES: Record<string, React.ReactNode> = {
  "/dashboard": <DashboardPage />, "/pos": <Pos />, "/inventory": <Inventory />, "/katering": <Katering />,
  "/finance": <Finance />, "/assets": <Assets />, "/accounting": <Accounting />, "/hrms": <Hrms />,
  "/settings": <SettingsPage />, "/portal": <Portal />, "/klub": <Klub />, "/kas-bank": <KasBank />,
};

function Protected() {
  const { data: me, isLoading, isError } = useMe();
  if (isLoading) return <div className="p-10"><Loading label="Memeriksa sesi…" /></div>;
  if (isError || !me) return <Navigate to="/login" replace />;
  if (me.role === "pending") return <Pending />;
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
  return (
    <>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/*" element={<Protected />} />
      </Routes>
      <Toaster richColors />
    </>
  );
}
