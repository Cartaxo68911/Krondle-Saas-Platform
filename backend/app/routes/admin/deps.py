# app/routes/admin/deps.py
from __future__ import annotations

import os
import re
import logging
from datetime import datetime, time, timezone
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Any, Dict, Optional, Tuple
from jose import jwt

from fastapi import HTTPException, Header, Query
from pydantic import BaseModel

from app.services.supabase import supabase
from .supabase_utils import supabase_execute_with_retry
from app.services.datetime_utils import parse_day, parse_utc, safe_zoneinfo, to_utc_z

STATUS_CONFIRMED = "confirmed"
STATUS_COMPLETED = "completed"
STATUS_CANCELLED = "cancelled"
STATUS_NO_SHOW = "no_show"

# ==========================================================
# Auth (Supabase JWT)
# ==========================================================

logger = logging.getLogger("krondle.auth")

def require_user(authorization: str = Header(default="")) -> dict:
    """
    Valida o JWT do Supabase Auth enviado pelo frontend:
      Authorization: Bearer <access_token>
    """
    secret = (os.getenv("SUPABASE_JWT_SECRET") or "").strip()
    if not secret:
        raise HTTPException(status_code=500, detail="SUPABASE_JWT_SECRET not configured")

    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing Bearer token")

    access_token = authorization.split(" ", 1)[1].strip()

    try:
        payload = jwt.decode(
            access_token,
            secret,
            algorithms=["HS256"],
            options={"verify_aud": False},
        )
        return payload
    except Exception as e:
        print("JWT decode failed >>>", repr(e))
        logger.exception("JWT decode failed: %s", e)
        raise HTTPException(status_code=401, detail="Invalid token")

_BIZ_TZ_CACHE: Dict[str, Any] = {}

_UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
    re.I,
)

def clean_uuid(value: str, field: str = "id") -> str:
    v = (value or "").strip()

    # remove wrappers comuns <...>
    if v.startswith("<") and v.endswith(">"):
        v = v[1:-1].strip()

    # remove quotes comuns
    if (v.startswith('"') and v.endswith('"')) or (v.startswith("'") and v.endswith("'")):
        v = v[1:-1].strip()

    if not _UUID_RE.match(v):
        raise HTTPException(400, f"{field} inválido (UUID esperado)")
    return v


def require_business_id(business_id: str = Query(...)) -> str:
    """
    MVP: o FE manda business_id no querystring.
    Validamos e devolvemos como UUID limpo.
    """
    return clean_uuid(business_id, "business_id")


# ==========================================================
# Helpers
# ==========================================================

def _first_row(res) -> Optional[Dict[str, Any]]:
    return (getattr(res, "data", None) or [None])[0]


def _update_dict(model: BaseModel) -> Dict[str, Any]:
    return {k: v for k, v in model.model_dump().items() if v is not None}


def _parse_local_naive_iso(local_iso: str) -> datetime:
    try:
        dt = datetime.fromisoformat(local_iso)
    except Exception:
        raise HTTPException(400, "Datetime inválido (usa ISO ex: 2026-01-27T10:00:00)")
    if dt.tzinfo is not None:
        # queremos naive; se vier tzinfo, removemos
        dt = dt.replace(tzinfo=None)
    return dt


def _get_business_tz(business_id: str):
    business_id = clean_uuid(business_id, "business_id")

    if business_id in _BIZ_TZ_CACHE:
        return _BIZ_TZ_CACHE[business_id]

    try:
        q = (
            supabase.table("business")
            .select("timezone")
            .eq("id", business_id)
            .limit(1)
        )
        res = supabase_execute_with_retry(q)
        row = _first_row(res) or {}
        tzname = (row or {}).get("timezone") or "Europe/Lisbon"

        tz = safe_zoneinfo(tzname)
        _BIZ_TZ_CACHE[business_id] = tz
        return tz

    except Exception:
        tz = safe_zoneinfo("Europe/Lisbon")
        _BIZ_TZ_CACHE[business_id] = tz
        return tz


def _require_business_staff_match(business_id: str, staff_id: str) -> Dict[str, Any]:
    business_id = clean_uuid(business_id, "business_id")
    staff_id = clean_uuid(staff_id, "staff_id")

    st = (
        supabase.table("staff")
        .select("id,business_id,active,name")
        .eq("id", staff_id)
        .single()
        .execute()
        .data
    )
    if not st:
        raise HTTPException(404, "Staff não encontrado")
    if st.get("business_id") != business_id:
        raise HTTPException(400, "staff_id não pertence a este business")
    return st


def _require_business_service_match(business_id: str, service_id: str) -> Dict[str, Any]:
    business_id = clean_uuid(business_id, "business_id")
    service_id = clean_uuid(service_id, "service_id")
    
    svc = (
        supabase.table("service")
        .select("id,business_id,active,duration_min,buffer_min,name")
        .eq("id", service_id)
        .single()
        .execute()
        .data
    )
    if not svc:
        raise HTTPException(404, "Serviço não encontrado")
    if svc.get("business_id") != business_id:
        raise HTTPException(400, "service_id não pertence a este business")
    return svc


def _local_day_window_utc(biz_tz, target_day) -> Tuple[str, str]:
    day_start_local = datetime.combine(target_day, time(0, 0), tzinfo=biz_tz)
    day_end_local = datetime.combine(target_day, time(23, 59, 59), tzinfo=biz_tz)
    return (
        to_utc_z(day_start_local.astimezone(timezone.utc)),
        to_utc_z(day_end_local.astimezone(timezone.utc)),
    )


def _local_naive_to_utc_z(business_id: str, local_naive_iso: str) -> str:
    biz_tz = _get_business_tz(business_id)
    dt_loc = _parse_local_naive_iso(local_naive_iso).replace(tzinfo=biz_tz)
    return to_utc_z(dt_loc.astimezone(timezone.utc))


def _eur_to_cents(value: Any) -> int:
    """
    Converte euros para cêntimos sem floats inseguros.
    Aceita: "12.50", "12,50", 12.5, 12, Decimal.
    """
    if value is None:
        raise ValueError("price_eur vazio")

    if isinstance(value, (int, Decimal)):
        d = Decimal(value)
    elif isinstance(value, float):
        d = Decimal(str(value))
    else:
        s = str(value).strip().replace("€", "").replace(" ", "").replace(",", ".")
        if not s:
            raise ValueError("price_eur vazio")
        try:
            d = Decimal(s)
        except InvalidOperation:
            raise ValueError("price_eur inválido")

    if d < 0:
        raise ValueError("price_eur não pode ser negativo")

    cents = (d * Decimal("100")).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    return int(cents)


def _cents_to_eur_str(cents: Optional[int]) -> Optional[str]:
    if cents is None:
        return None
    d = (Decimal(int(cents)) / Decimal("100")).quantize(Decimal("0.00"))
    return format(d, "f")


def _local_range_window_utc(biz_tz, start_day: str, end_day: str) -> Tuple[str, str]:
    """
    start_day inclusive, end_day exclusive, em dias locais do business.
    Converte para limites UTC em ISO (Z).
    """
    sd = parse_day(start_day)  # date
    ed = parse_day(end_day)    # date

    start_local = datetime.combine(sd, time(0, 0, 0)).replace(tzinfo=biz_tz)
    end_local = datetime.combine(ed, time(0, 0, 0)).replace(tzinfo=biz_tz)

    start_utc = start_local.astimezone(timezone.utc)
    end_utc = end_local.astimezone(timezone.utc)

    return to_utc_z(start_utc), to_utc_z(end_utc)


def _utc_to_local_naive_iso(biz_tz, iso_str: str) -> str:
    return parse_utc(iso_str).astimezone(biz_tz).replace(tzinfo=None).isoformat()

