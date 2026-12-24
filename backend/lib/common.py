"""Shared helpers: Jakarta-anchored time, ids, document numbers, month math."""
import calendar
import os
import uuid
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from pymongo import ReturnDocument

from lib.db import db

TZ = ZoneInfo(os.environ.get("APP_TZ", "Asia/Jakarta"))
UNITS = ["MART", "KATERING", "FINANCE", "BIMBEL", "PANAHAN", "FUTSAL"]
UNIT_LABEL = {"MART": "THI Mart", "KATERING": "Katering", "FINANCE": "Finance", "BIMBEL": "Bimbel",
              "PANAHAN": "Sekolah Panahan", "FUTSAL": "Sekolah Futsal"}
UNIT_KERJA = ["TK", "RA HK", "SDIT MOTHI", "SDIT THI", "SMPIT HATHI", "SMAIT", "Yayasan"]


def now() -> datetime:
    return datetime.now(TZ)


def now_iso() -> str:
    return now().isoformat(timespec="seconds")


def today() -> str:
    return now().strftime("%Y-%m-%d")


def periode_now() -> str:
    return now().strftime("%Y-%m")


def new_id() -> str:
    return uuid.uuid4().hex


def month_end(y: int, m: int) -> str:
    return f"{y:04d}-{m:02d}-{calendar.monthrange(y, m)[1]:02d}"


def add_months(y: int, m: int, n: int) -> tuple[int, int]:
    idx = y * 12 + (m - 1) + n
    return idx // 12, idx % 12 + 1


def day_before(d: str) -> str:
    return (datetime.strptime(d, "%Y-%m-%d") - timedelta(days=1)).strftime("%Y-%m-%d")


async def next_no(prefix: str, tanggal: str | None = None) -> str:
    key = f"{prefix}-{(tanggal or today()).replace('-', '')}"
    doc = await db.counters.find_one_and_update(
        {"_id": key}, {"$inc": {"seq": 1}}, upsert=True, return_document=ReturnDocument.AFTER
    )
    return f"{key}-{doc['seq']:04d}"
