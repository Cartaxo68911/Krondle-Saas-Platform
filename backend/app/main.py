# app/main.py
from __future__ import annotations

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# ============================================================
# Load .env early (before importing modules that read env vars)
# ============================================================
BASE_DIR = Path(__file__).resolve().parents[1]  # .../backend
ENV_PATH = BASE_DIR / ".env"
load_dotenv(ENV_PATH)


# ============================================================
# Logging (mínimo para deploy)
# ============================================================
LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO").upper()
logging.basicConfig(
    level=LOG_LEVEL,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("krondle.main")

logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)

def _get_cors_origins() -> list[str]:
    raw = os.getenv("CORS_ORIGINS", "").strip()
    if raw:
        return [o.strip() for o in raw.split(",") if o.strip()]

    return [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]


app = FastAPI(title="Krondle API (V2)")

app.add_middleware(
    CORSMiddleware,
    allow_origins=_get_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],  # inclui Authorization
)


@app.get("/health")
def health():
    return {"ok": True, "service": "krondle-api", "version": "v2"}


@app.get("/")
def root():
    return {"ok": True, "msg": "API up ✅ (v2)"}


# ============================================================
# Routers (import after dotenv load)
# ============================================================
from app.routes.webhooks import router as webhooks_router
from app.routes.booking import router as booking_router
from app.routes.admin.router import router as admin_router

app.include_router(webhooks_router)
app.include_router(booking_router)
app.include_router(admin_router)

logger.info("Krondle API booted | cors_origins=%s", _get_cors_origins())