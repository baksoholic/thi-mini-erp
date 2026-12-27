import os
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import quote, urlencode

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from passlib.context import CryptContext

from lib.auth import PERMS, ROLE_LABEL, ROLES, Principal, get_principal, require
from lib.common import periode_now, today
from lib.db import db
from lib.hrms import get_settings
from models.schemas import LoginIn, RegisterIn, TodayOut, UserAdmin, UserCreate, UserOut, UserPasswordReset, UserPatch, ViewAsIn

router = APIRouter()
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

SUPER_ADMIN_EMAILS = {
    e.strip().lower()
    for e in (os.environ.get("SUPER_ADMIN_EMAILS") or "ypitunasharapanilahi@gmail.com").split(",")
    if e.strip()
}


def _cookie_secure() -> bool:
    return (os.environ.get("COOKIE_SECURE") or "").strip().lower() in ("1", "true", "yes")


def _cookie_samesite() -> str:
    return "none" if _cookie_secure() else "lax"


async def _issue_session(user_id: str, response: Response) -> str:
    token = secrets.token_urlsafe(32)
    await db.user_sessions.insert_one({
        "session_token": token,
        "user_id": user_id,
        "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
        "created_at": datetime.now(timezone.utc),
    })
    response.set_cookie(
        "session_token",
        token,
        httponly=True,
        secure=_cookie_secure(),
        samesite=_cookie_samesite(),
        path="/",
        max_age=7 * 24 * 3600,
    )
    return token


async def _user_out(p: Principal) -> UserOut:
    u = await db.users.find_one({"user_id": p.user_id}, {"_id": 0})
    perms = (
        sorted({a for s in PERMS.values() for a in s} | {"settings.manage", "users.manage"})
        if p.role == "super_admin"
        else sorted(PERMS.get(p.role, set()))
    )
    return UserOut(
        user_id=p.user_id,
        email=p.email,
        name=p.name,
        picture=u.get("picture") if u else None,
        role=p.role,
        real_role=p.real_role,
        role_label=ROLE_LABEL.get(p.role, p.role),
        nip=p.nip,
        view_as=u.get("view_as") if u else None,
        perms=perms,
    )


@router.post("/auth/register")
async def register(body: RegisterIn, response: Response):
    email = body.email.lower().strip()
    if await db.users.find_one({"email": email}, {"_id": 0}):
        raise HTTPException(409, "Email sudah terdaftar")
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    emp = await db.employees.find_one({"email": email}, {"_id": 0})
    role = "super_admin" if email in SUPER_ADMIN_EMAILS else ("pegawai" if emp else "pending")
    await db.users.insert_one({
        "user_id": user_id,
        "email": email,
        "name": body.name.strip(),
        "password_hash": pwd_context.hash(body.password),
        "picture": None,
        "role": role,
        "nip": emp["nip"] if emp else None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    await _issue_session(user_id, response)
    return {"ok": True}


@router.post("/auth/login")
async def login(body: LoginIn, response: Response):
    email = body.email.lower().strip()
    u = await db.users.find_one({"email": email}, {"_id": 0})
    if not u or not u.get("password_hash") or not pwd_context.verify(body.password, u["password_hash"]):
        raise HTTPException(401, "Email atau kata sandi salah")
    await _issue_session(u["user_id"], response)
    return {"ok": True}


async def _google_config() -> tuple[str, str]:
    s = await get_settings()
    cid = (s.get("google_client_id") or "").strip() or (os.environ.get("GOOGLE_CLIENT_ID") or "").strip()
    csec = (s.get("google_client_secret") or "").strip() or (os.environ.get("GOOGLE_CLIENT_SECRET") or "").strip()
    return cid, csec


async def _google_redirect_uri(request: Request) -> str:
    s = await get_settings()
    explicit = (s.get("google_redirect_uri") or "").strip() or (os.environ.get("GOOGLE_REDIRECT_URI") or "").strip()
    if explicit:
        return explicit
    proto = (request.headers.get("x-forwarded-proto") or request.url.scheme or "http").split(",")[0].strip()
    host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or request.url.netloc).split(",")[0].strip()
    return f"{proto}://{host}/api/auth/google/callback"


@router.get("/auth/google/status")
async def google_status():
    client_id, client_secret = await _google_config()
    return {"enabled": bool(client_id and client_secret)}


@router.get("/auth/google/login")
async def google_login(request: Request):
    client_id, client_secret = await _google_config()
    if not (client_id and client_secret):
        return RedirectResponse("/login?error=" + quote("Login Google belum dikonfigurasi di server"), status_code=302)
    state = secrets.token_urlsafe(24)
    params = urlencode({
        "client_id": client_id,
        "redirect_uri": await _google_redirect_uri(request),
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "prompt": "select_account",
    })
    resp = RedirectResponse(f"https://accounts.google.com/o/oauth2/v2/auth?{params}", status_code=302)
    resp.set_cookie(
        "oauth_state",
        state,
        httponly=True,
        secure=_cookie_secure(),
        samesite="lax",
        path="/",
        max_age=600,
    )
    return resp


@router.get("/auth/google/callback")
async def google_callback(request: Request, code: str = "", state: str = "", error: str = ""):
    if error:
        resp = RedirectResponse("/login?error=" + quote("Login Google dibatalkan"), status_code=302)
        resp.delete_cookie("oauth_state", path="/")
        return resp
    client_id, client_secret = await _google_config()
    if not (client_id and client_secret):
        return RedirectResponse("/login?error=" + quote("Login Google belum dikonfigurasi di server"), status_code=302)
    expected_state = request.cookies.get("oauth_state")
    if not state or not expected_state or not secrets.compare_digest(state, expected_state):
        resp = RedirectResponse("/login?error=" + quote("Sesi OAuth tidak valid, silakan coba lagi"), status_code=302)
        resp.delete_cookie("oauth_state", path="/")
        return resp

    redirect_uri = await _google_redirect_uri(request)
    try:
        async with httpx.AsyncClient(timeout=15) as c:
            tok_r = await c.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "code": code,
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "redirect_uri": redirect_uri,
                    "grant_type": "authorization_code",
                },
            )
            if tok_r.status_code != 200:
                raise RuntimeError("Token exchange failed")
            access_token = tok_r.json().get("access_token")
            if not access_token:
                raise RuntimeError("Missing access token")
            info_r = await c.get(
                "https://openidconnect.googleapis.com/v1/userinfo",
                headers={"Authorization": f"Bearer {access_token}"},
            )
            if info_r.status_code != 200:
                raise RuntimeError("Userinfo failed")
            info = info_r.json()
    except Exception:
        resp = RedirectResponse("/login?error=" + quote("Gagal memverifikasi akun Google"), status_code=302)
        resp.delete_cookie("oauth_state", path="/")
        return resp

    email = (info.get("email") or "").lower().strip()
    if not email or not info.get("email_verified", False):
        resp = RedirectResponse("/login?error=" + quote("Email Google belum terverifikasi"), status_code=302)
        resp.delete_cookie("oauth_state", path="/")
        return resp

    existing = await db.users.find_one({"email": email}, {"_id": 0})
    emp = await db.employees.find_one({"email": email}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
        upd: dict = {"picture": info.get("picture") or existing.get("picture")}
        if not existing.get("name") and info.get("name"):
            upd["name"] = info["name"]
        if email in SUPER_ADMIN_EMAILS:
            upd["role"] = "super_admin"
        elif existing.get("role") == "pending" and emp:
            upd["role"] = "pegawai"
            upd["nip"] = emp["nip"]
        elif emp and not existing.get("nip"):
            upd["nip"] = emp["nip"]
        await db.users.update_one({"user_id": user_id}, {"$set": upd})
    else:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        role = "super_admin" if email in SUPER_ADMIN_EMAILS else ("pegawai" if emp else "pending")
        await db.users.insert_one({
            "user_id": user_id,
            "email": email,
            "name": (info.get("name") or email.split("@")[0]).strip(),
            "picture": info.get("picture"),
            "role": role,
            "nip": emp["nip"] if emp else None,
            "auth_provider": "google",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })

    resp = RedirectResponse("/", status_code=302)
    resp.delete_cookie("oauth_state", path="/")
    await _issue_session(user_id, resp)
    return resp


@router.get("/meta/today", response_model=TodayOut)
async def meta_today():
    st = await get_settings()
    return {
        "today": today(),
        "periode": periode_now(),
        "diskon_member_persen": st["diskon_member_persen"],
        "poin_per_rupiah": st["poin_per_rupiah"],
        "nilai_poin": st["nilai_poin"],
    }


@router.get("/auth/me", response_model=UserOut)
async def me(p: Principal = Depends(get_principal)):
    return await _user_out(p)


@router.post("/auth/logout")
async def logout(request: Request, response: Response):
    token = request.cookies.get("session_token")
    if token:
        await db.user_sessions.delete_one({"session_token": token})
    response.delete_cookie("session_token", path="/", secure=_cookie_secure(), samesite=_cookie_samesite())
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
    return await db.users.find({}, {"_id": 0, "password_hash": 0}).sort("created_at", -1).to_list(500)


@router.post("/users", response_model=UserAdmin)
async def create_user(body: UserCreate, p: Principal = Depends(require("users.manage"))):
    email = body.email.lower().strip()
    if await db.users.find_one({"email": email}, {"_id": 0}):
        raise HTTPException(409, "Email sudah terdaftar")
    if body.role not in ROLES:
        raise HTTPException(422, "Role tidak dikenal")
    if body.nip and not await db.employees.find_one({"nip": body.nip}):
        raise HTTPException(404, "NIP tidak ditemukan")
    doc = {
        "user_id": f"user_{uuid.uuid4().hex[:12]}",
        "email": email,
        "name": body.name.strip(),
        "password_hash": pwd_context.hash(body.password),
        "picture": None,
        "role": body.role,
        "nip": body.nip or None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(dict(doc))
    doc.pop("password_hash", None)
    return doc


@router.patch("/users/{user_id}/password")
async def reset_user_password(user_id: str, body: UserPasswordReset, p: Principal = Depends(require("users.manage"))):
    res = await db.users.find_one_and_update(
        {"user_id": user_id},
        {"$set": {"password_hash": pwd_context.hash(body.password)}},
        projection={"_id": 0, "user_id": 1},
        return_document=True,
    )
    if not res:
        raise HTTPException(404, "Pengguna tidak ditemukan")
    return {"ok": True}


@router.delete("/users/{user_id}")
async def delete_user(user_id: str, p: Principal = Depends(require("users.manage"))):
    if user_id == p.user_id:
        raise HTTPException(400, "Tidak dapat menghapus akun sendiri")
    res = await db.users.delete_one({"user_id": user_id})
    if not res.deleted_count:
        raise HTTPException(404, "Pengguna tidak ditemukan")
    await db.user_sessions.delete_many({"user_id": user_id})
    return {"ok": True}


@router.patch("/users/{user_id}", response_model=UserAdmin)
async def patch_user(user_id: str, body: UserPatch, p: Principal = Depends(require("users.manage"))):
    if body.role not in ROLES:
        raise HTTPException(422, "Role tidak dikenal")
    if user_id == p.user_id:
        raise HTTPException(400, "Tidak dapat mengubah role akun sendiri")
    if body.nip and not await db.employees.find_one({"nip": body.nip}):
        raise HTTPException(404, "NIP tidak ditemukan")
    res = await db.users.find_one_and_update(
        {"user_id": user_id},
        {"$set": {"role": body.role, "nip": body.nip}},
        projection={"_id": 0, "password_hash": 0},
        return_document=True,
    )
    if not res:
        raise HTTPException(404, "Pengguna tidak ditemukan")
    return res
