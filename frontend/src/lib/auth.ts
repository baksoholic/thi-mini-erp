import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./api";
import type { TodayOut, UserOut } from "./types";

export function useMe() {
  const skip = typeof window !== "undefined" && window.location.hash.includes("session_id=");
  return useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<UserOut>("/auth/me"),
    retry: false,
    staleTime: 60_000,
    enabled: !skip,
  });
}

export function useToday() {
  return useQuery({ queryKey: ["today"], queryFn: () => apiGet<TodayOut>("/meta/today"), staleTime: 300_000 });
}

export function can(u: UserOut | undefined, perm: string): boolean {
  return !!u && (u.role === "super_admin" || u.perms.includes(perm));
}

export interface NavItem {
  path: string;
  label: string;
  perm: string;
  group: string;
}

export const NAV: NavItem[] = [
  { path: "/dashboard", label: "Dashboard KPI", perm: "dashboard.view", group: "Utama" },
  { path: "/pos", label: "POS Kasir THI Mart", perm: "mart.sell", group: "Unit Usaha" },
  { path: "/inventory", label: "Produk & Inventori", perm: "inventory.read", group: "Unit Usaha" },
  { path: "/katering", label: "Katering Internal", perm: "katering.read", group: "Unit Usaha" },
  { path: "/finance", label: "Pembiayaan Pegawai", perm: "finance.read", group: "Unit Usaha" },
  { path: "/klub", label: "Bimbel & Klub", perm: "finance.read", group: "Unit Usaha" },
  { path: "/kas-bank", label: "Rekening & Piutang", perm: "finance.read", group: "Keuangan" },
  { path: "/assets", label: "Aset Tetap", perm: "assets.read", group: "Keuangan" },
  { path: "/accounting", label: "Akuntansi & Laporan", perm: "accounting.read", group: "Keuangan" },
  { path: "/hrms", label: "Integrasi HRMS", perm: "employees.read", group: "Sistem" },
  { path: "/settings", label: "Pengaturan & Pengguna", perm: "settings.manage", group: "Sistem" },
  { path: "/portal", label: "Portal Pegawai", perm: "portal.use", group: "Member" },
];

export function homePath(u: UserOut | undefined): string {
  const first = NAV.find((n) => can(u, n.perm) && !(u?.role === "super_admin" && n.path === "/portal"));
  return first?.path ?? "/pending";
}
