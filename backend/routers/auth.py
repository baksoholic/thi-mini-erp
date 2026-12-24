import uuid
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import APIRouter, Depends, HTTPException, Response, Request

from lib.auth import PERMS, ROLE_LABEL, ROLES, Principal, get_principal, require
from lib.db import db
from lib.common import periode_now, today
from lib.hrms import get_settings
from models.schemas import SessionIn, TodayOut, UserAdmin, UserOut, UserPatch, ViewAsIn

router = APIRouter()
SUPER_ADMIN_EMAILS = {"ypitunasharapanilahi@gmail.com"}


async def _user_out(p: Principal) -> UserOut:
    u = await db.users.find_one({"user_id": p.user_id}, {"_id": 0})
    perms = sorted({a for s in PERMS.values() for a in s} | {"settings.manage", "users.manage"}) if p.role == "super_admin" \
        else sorted(PERMS.get(p.role, set()))
    return UserOut(user_id=p.user_id, email=p.email, name=p.name, picture=u.get("picture"), role=p.role,
                   real_role=p.real_role, role_label=ROLE_LABEL.get(p.role, p.role), nip=p.nip,
                   view_as=u.get("view_as"), perms=perms)


@router.post("/auth/session")
async def create_session(body: SessionIn, response: Response):
    async with httpx.AsyncClient(timeout=15) as c:
        r = await c.get("https://api.emergent.sh/auth/v1/env/oauth/session-data", headers={"X-Session-ID": body.session_id})
    if r.status_code != 200:
        raise HTTPException(401, "Sesi login tidak valid")
    data = r.json()
    email = data["email"].lower()
    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
        upd = {"name": data.get("name", ""), "picture": data.get("picture")}
        if email in SUPER_ADMIN_EMAILS:
            upd["role"] = "super_admin"
        await db.users.update_one({"user_id": user_id}, {"$set": upd})
    else:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        emp = await db.employees.find_one({"email": email}, {"_id": 0})
        role = "super_admin" if email in SUPER_ADMIN_EMAILS else ("pegawai" if emp else "pending")
        await db.users.insert_one({"user_id": user_id, "email": email, "name": data.get("name", ""),
                                   "picture": data.get("picture"), "role": role, "nip": emp["nip"] if emp else None,
                                   "created_at": datetime.now(timezone.utc).isoformat()})
    token = data["session_token"]
    await db.user_sessions.insert_one({"session_token": token, "user_id": user_id,
                                       "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
                                       "created_at": datetime.now(timezone.utc)})
    response.set_cookie("session_token", token, httponly=True, secure=True, samesite="none", path="/", max_age=7 * 24 * 3600)
    return {"ok": True}


@router.get("/meta/today", response_model=TodayOut)
async def meta_today():
    st = await get_settings()
    return {"today": today(), "periode": periode_now(), "diskon_member_persen": st["diskon_member_persen"],
            "poin_per_rupiah": st["poin_per_rupiah"], "nilai_poin": st["nilai_poin"]}


@router.get("/auth/me", response_model=UserOut)
async def me(p: Principal = Depends(get_principal)):
    return await _user_out(p)


@router.post("/auth/logout")
async def logout(request: Request, response: Response):
    token = request.cookies.get("session_token")
    if token:
        await db.user_sessions.delete_one({"session_token": token})
    response.delete_cookie("session_token", path="/", secure=True, samesite="none")
    return {"ok": True}


@router.patch("/auth/view-as", response_model=UserOut)
async def view_as(body: ViewAsIn, p: Principal = Depends(get_principal)):
    if p.real_role != "super_admin":
        raise HTTPException(403, "Hanya Super Admin yang dapat beralih tampilan role")
    if body.role and body.role not in ROLES:
        raise HTTPException(422, "Role tidak dikenal")
    role = None if body.role in (None, "super_admin") else body.role
    nip = body.nip if role == "pegawai" else None
    if role == "pegawai" and not nip:
        e = await db.employees.find_one({}, {"_id": 0, "nip": 1}, sort=[("nip", 1)])
        nip = e["nip"] if e else None
    await db.users.update_one({"user_id": p.user_id}, {"$set": {"view_as": role, "view_as_nip": nip}})
    return await _user_out(await get_principal_by_id(p.user_id, p))


async def get_principal_by_id(user_id: str, p: Principal) -> Principal:
    u = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    role, nip = u.get("role"), u.get("nip")
    if role == "super_admin" and u.get("view_as"):
        role, nip = u["view_as"], u.get("view_as_nip")
    return Principal(user_id, p.email, p.name, u.get("role"), role, nip)


@router.get("/users", response_model=list[UserAdmin])
async def list_users(p: Principal = Depends(require("users.manage"))):
    return await db.users.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)


@router.patch("/users/{user_id}", response_model=UserAdmin)
async def patch_user(user_id: str, body: UserPatch, p: Principal = Depends(require("users.manage"))):
    if body.role not in ROLES:
        raise HTTPException(422, "Role tidak dikenal")
    if user_id == p.user_id:
        raise HTTPException(400, "Tidak dapat mengubah role akun sendiri")
    if body.nip and not await db.employees.find_one({"nip": body.nip}):
        raise HTTPException(404, "NIP tidak ditemukan")
    res = await db.users.find_one_and_update({"user_id": user_id}, {"$set": {"role": body.role, "nip": body.nip}},
                                             projection={"_id": 0}, return_document=True)
    if not res:
        raise HTTPException(404, "Pengguna tidak ditemukan")
    return res
