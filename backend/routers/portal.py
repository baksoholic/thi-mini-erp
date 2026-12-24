"""Pegawai (Member) portal — every query is scoped to the caller's own NIP."""
import re

from fastapi import APIRouter, Depends, HTTPException

from lib.auth import Principal, require
from lib.common import periode_now
from lib.db import db
from lib.hrms import get_settings, remaining_limit
from lib.receipt_mail import member_email, resend_suffix, send_receipt
from models.schemas import Order, OrderIn, PortalOrderIn, PortalSummary, Sale

from routers.katering import create_order

router = APIRouter()


@router.get("/portal/me", response_model=PortalSummary)
async def portal(p: Principal = Depends(require("portal.use"))):
    s = await get_settings()
    if not p.nip:
        return {"nilai_poin": s["nilai_poin"]}
    emp = await db.employees.find_one({"nip": p.nip}, {"_id": 0})
    if not emp:
        return {"nilai_poin": s["nilai_poin"]}
    per = periode_now()
    logs = await db.payroll_sync_logs.find({"nip_pegawai": p.nip}, {"_id": 0}).sort("timestamp", -1).to_list(200)
    return {
        "employee": emp, "tagihan_bulan_ini": round(sum(l["nominal"] for l in logs if l["periode_gaji"] == per), 2),
        "sisa_limit": await remaining_limit(p.nip), "poin": emp.get("poin", 0), "nilai_poin": s["nilai_poin"],
        "sales": await db.sales.find({"nip": p.nip}, {"_id": 0}).sort("created_at", -1).to_list(50),
        "logs": logs,
        "financings": await db.financings.find({"nip": p.nip}, {"_id": 0}).sort("tanggal_pengajuan", -1).to_list(50),
        "orders": await db.catering_orders.find({"customer_id": p.nip}, {"_id": 0}).sort("tanggal", -1).to_list(50),
    }


@router.get("/portal/sales", response_model=list[Sale])
async def my_sales(bulan: str | None = None, p: Principal = Depends(require("portal.use"))):
    """Riwayat belanja THI Mart milik pegawai yang login; `bulan` = YYYY-MM (kosong = semua)."""
    if not p.nip:
        return []
    q: dict = {"nip": p.nip}
    if bulan:
        q["tanggal"] = {"$regex": f"^{re.escape(bulan)}"}
    return await db.sales.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)


@router.post("/portal/sales/{sid}/email", response_model=Sale)
async def my_sale_email(sid: str, p: Principal = Depends(require("portal.use"))):
    s = await db.sales.find_one({"id": sid, "nip": p.nip or "__none__"}, {"_id": 0})
    if not s:
        raise HTTPException(404, "Transaksi tidak ditemukan")
    if not await member_email(p.nip):
        raise HTTPException(400, "Email Anda belum tercatat di HRMS. Hubungi bagian SDM.")
    await send_receipt(sid, resend_suffix())
    return await db.sales.find_one({"id": sid}, {"_id": 0})


@router.post("/portal/catering-orders", response_model=Order)
async def portal_order(body: PortalOrderIn, p: Principal = Depends(require("portal.use"))):
    if not p.nip:
        raise HTTPException(400, "Akun Anda belum ditautkan ke data pegawai")
    pkg = await db.catering_packages.find_one({"id": body.package_id})
    if not pkg or pkg["kategori"] != "PEGAWAI":
        raise HTTPException(400, "Paket hanya untuk kategori pegawai")
    return await create_order(OrderIn(tanggal=body.tanggal, package_id=body.package_id, customer_id=p.nip,
                                      porsi=body.porsi, metode=body.metode))
