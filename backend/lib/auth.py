"""Emergent-managed Google sessions + RBAC. One permission map, one `require(action)` dependency."""
from dataclasses import dataclass
from datetime import datetime, timezone

from fastapi import Depends, HTTPException, Request

from lib.db import db

ROLES = ["super_admin", "admin_keuangan", "kasir", "admin_katering", "admin_finance", "pegawai", "pending"]
ROLE_LABEL = {
    "super_admin": "Super Admin / Kabid Usaha", "admin_keuangan": "Admin Keuangan / Akuntansi",
    "kasir": "Kasir THI Mart", "admin_katering": "Admin Katering", "admin_finance": "Admin Finance/Pembiayaan",
    "pegawai": "Pegawai (Member)", "pending": "Menunggu Persetujuan",
}
PERMS: dict[str, set[str]] = {
    "admin_keuangan": {"dashboard.view", "employees.read", "mart.read", "inventory.read", "katering.read",
                       "finance.read", "assets.read", "assets.write", "accounting.read", "accounting.write", "inventory.write",
                       "payroll.read", "payroll.push"},
    "kasir": {"mart.read", "mart.sell", "inventory.read", "inventory.write", "employees.read"},
    "admin_katering": {"katering.read", "katering.write", "employees.read", "payroll.push"},
    "admin_finance": {"finance.read", "finance.write", "finance.approve", "employees.read", "payroll.read", "payroll.push"},
    "pegawai": {"portal.use"},
    "pending": set(),
}


@dataclass
class Principal:
    user_id: str
    email: str
    name: str
    real_role: str
    role: str  # effective (view-as applied, only for super_admin)
    nip: str | None

    def can(self, action: str) -> bool:
        return self.role == "super_admin" or action in PERMS.get(self.role, set())


async def get_principal(request: Request) -> Principal:
    token = request.cookies.get("session_token")
    auth = request.headers.get("Authorization", "")
    if not token and auth.startswith("Bearer "):
        token = auth[7:]
    if not token:
        raise HTTPException(401, "Belum login")
    sess = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not sess:
        raise HTTPException(401, "Sesi tidak valid")
    exp = sess["expires_at"]
    if isinstance(exp, str):
        exp = datetime.fromisoformat(exp)
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise HTTPException(401, "Sesi kedaluwarsa")
    u = await db.users.find_one({"user_id": sess["user_id"]}, {"_id": 0})
    if not u:
        raise HTTPException(401, "Pengguna tidak ditemukan")
    role, nip = u.get("role", "pending"), u.get("nip")
    if role == "super_admin" and u.get("view_as"):
        role = u["view_as"]
        nip = u.get("view_as_nip") or nip
    return Principal(u["user_id"], u["email"], u.get("name", ""), u.get("role", "pending"), role, nip)


def require(action: str):
    async def dep(p: Principal = Depends(get_principal)) -> Principal:
        if not p.can(action):
            raise HTTPException(403, "Anda tidak memiliki akses untuk tindakan ini")
        return p
    return dep


def require_any(*actions: str):
    async def dep(p: Principal = Depends(get_principal)) -> Principal:
        if not any(p.can(a) for a in actions):
            raise HTTPException(403, "Anda tidak memiliki akses untuk tindakan ini")
        return p
    return dep
