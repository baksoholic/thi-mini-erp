"""Shared Mongo handle — import `client`/`db` from here (server.py, routers, seed.py)."""

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

load_dotenv(Path(__file__).parent.parent / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

logger = logging.getLogger(__name__)

# One entry per collection: every field a route filters, sorts, or dedupes on. Applied by ensure_indexes() at startup.
INDEXES: dict[str, list[IndexModel]] = {
    "users": [IndexModel([("user_id", ASCENDING)], name="user_id", unique=True),
              IndexModel([("email", ASCENDING)], name="email_str", unique=True, partialFilterExpression={"email": {"$type": "string"}})],
    "user_sessions": [IndexModel([("session_token", ASCENDING)], name="token", unique=True),
                      IndexModel([("expires_at", ASCENDING)], name="ttl", expireAfterSeconds=0)],
    "employees": [IndexModel([("nip", ASCENDING)], name="nip", unique=True), IndexModel([("email", ASCENDING)], name="email")],
    "products": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("kode", ASCENDING)], name="kode", unique=True)],
    "sales": [IndexModel([("tanggal", ASCENDING)], name="tanggal"), IndexModel([("nip", ASCENDING), ("created_at", DESCENDING)], name="nip_created")],
    "ledger": [IndexModel([("akun", ASCENDING), ("tanggal", ASCENDING)], name="akun_tanggal"),
               IndexModel([("unit", ASCENDING), ("tanggal", ASCENDING)], name="unit_tanggal")],
    "payroll_sync_logs": [IndexModel([("idempotency_key", ASCENDING)], name="idem", unique=True),
                          IndexModel([("periode_gaji", ASCENDING), ("nip_pegawai", ASCENDING)], name="periode_nip"),
                          IndexModel([("timestamp", DESCENDING)], name="ts")],
    "catering_orders": [IndexModel([("tanggal", ASCENDING)], name="tanggal"), IndexModel([("customer_id", ASCENDING)], name="cust")],
    "financings": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("nip", ASCENDING)], name="nip")],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)
