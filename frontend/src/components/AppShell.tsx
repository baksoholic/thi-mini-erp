import { useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import {
  Banknote, Boxes, Building2, ChefHat, Eye, HandCoins, LayoutDashboard, LogOut, Menu, PlugZap, Landmark, Settings, ShoppingCart, TicketPercent, Trophy, UserRound,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { apiPatch } from "@/lib/api";
import { NAV, can, useMe } from "@/lib/auth";
import { endSession } from "@/lib/session";
import { queryClient } from "@/lib/queryClient";
import { ROLE_OPTIONS, tgl } from "@/lib/format";
import { useToday } from "@/lib/auth";
import type { UserOut } from "@/lib/types";
import { SimpleSelect } from "./kit";
import { cn } from "@/lib/utils";

const ICONS: Record<string, ReactNode> = {
  "/dashboard": <LayoutDashboard className="size-4" />, "/pos": <ShoppingCart className="size-4" />, "/inventory": <Boxes className="size-4" />,
  "/katering": <ChefHat className="size-4" />, "/finance": <HandCoins className="size-4" />, "/assets": <Building2 className="size-4" />,
  "/accounting": <Banknote className="size-4" />, "/hrms": <PlugZap className="size-4" />, "/settings": <Settings className="size-4" />,
  "/portal": <UserRound className="size-4" />, "/klub": <Trophy className="size-4" />, "/kas-bank": <Landmark className="size-4" />, "/benefits": <TicketPercent className="size-4" />,
};

function SideNav({ me, onNavigate }: { me: UserOut; onNavigate?: () => void }) {
  const items = NAV.filter((n) => can(me, n.perm));
  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <div className="islamic-pattern flex h-full flex-col bg-emerald-deep text-white">
      <div className="flex items-center gap-3 px-5 pb-5 pt-6">
        <img
          src="/images/logo-mark.png?v=2"
          alt="Logo THI Business Division"
          className="size-10 shrink-0 rounded-xl bg-white object-contain p-1 shadow-lg shadow-black/20"
        />
        <div className="leading-tight">
          <div className="text-sm font-bold tracking-tight">THI Business Division</div>
          <div className="text-[11px] text-emerald-200/80">YPI Tunas Harapan Ilahi</div>
        </div>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-6">
        {groups.map((g) => (
          <div key={g}>
            <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-gold-bright/80">{g}</div>
            {items.filter((i) => i.group === g).map((i) => (
              <NavLink
                key={i.path}
                to={i.path}
                onClick={onNavigate}
                data-testid={`nav-${i.path.slice(1)}`}
                className={({ isActive }) =>
                  cn("group relative mb-0.5 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-[background-color,color] duration-200",
                    isActive ? "bg-emerald-brand font-semibold text-white" : "text-emerald-50/80 hover:bg-white/5 hover:text-white")
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-gold-bright" />}
                    {ICONS[i.path]} {i.label}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={() => endSession("/login")}
          data-testid="sidebar-logout-button"
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-emerald-100/90 transition hover:bg-white/10 hover:text-white"
        >
          <LogOut className="size-4" /> Keluar
        </button>
        <div className="px-3 pt-2 text-[11px] text-emerald-200/65">Terintegrasi HRMS · hrms.thi.web.id</div>
      </div>
    </div>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const { data: me } = useMe();
  const { data: today } = useToday();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const viewAs = useMutation({
    mutationFn: (role: string) => apiPatch<UserOut>("/auth/view-as", { role: role === "super_admin" ? null : role }),
    onSuccess: () => { queryClient.invalidateQueries(); },
  });
  if (!me) return null;
  const current = NAV.find((n) => loc.pathname.startsWith(n.path));
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-[260px] shrink-0 lg:block print:hidden">
        <SideNav me={me} />
      </aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-[270px] border-0 p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">Navigasi</SheetTitle>
          <SideNav me={me} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass sticky top-0 z-30 flex h-16 items-center gap-3 border-x-0 border-t-0 px-4 md:px-6 print:hidden">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} data-testid="mobile-menu-button">
            <Menu className="size-5" />
          </Button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-slate-800">{current?.label ?? "THI Business Division"}</div>
            <div className="text-[11px] text-slate-500" data-testid="header-today">{today ? tgl(today.today) : ""}</div>
          </div>
          {me.real_role === "super_admin" && (
            <div className="hidden items-center gap-2 md:flex">
              <Eye className="size-4 text-slate-400" />
              <SimpleSelect
                testid="view-as-select"
                className="h-8 w-[220px] text-xs"
                value={me.view_as ?? "super_admin"}
                onChange={(v) => viewAs.mutate(v)}
                options={Object.entries(ROLE_OPTIONS).filter(([k]) => k !== "pending")}
              />
            </div>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" className="h-10 gap-2 px-2" data-testid="user-menu-button" />}>
              {me.picture ? <img src={me.picture} alt="" className="size-8 rounded-full" /> : <div className="grid size-8 place-items-center rounded-full bg-emerald-brand text-xs font-bold text-white">{me.name.slice(0, 1)}</div>}
              <div className="hidden text-left leading-tight sm:block">
                <div className="max-w-[140px] truncate text-xs font-semibold">{me.name || me.email}</div>
                <div className="text-[10px] font-medium text-gold" data-testid="role-badge">{me.role_label}</div>
              </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="text-xs">{me.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => endSession("/login")} data-testid="logout-button">
                <LogOut className="size-4" /> Keluar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        {me.view_as && (
          <div className="bg-gold-light px-6 py-1.5 text-xs text-amber-900 print:hidden" data-testid="view-as-banner">
            Mode pratinjau: Anda melihat aplikasi sebagai <b>{me.role_label}</b>. Ubah kembali melalui pemilih role di atas.
          </div>
        )}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 md:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
