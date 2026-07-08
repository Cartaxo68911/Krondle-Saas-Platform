# app/services/datetime_utils.py
from __future__ import annotations

from datetime import date as Date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
import logging


def parse_day(day_str: str) -> Date:
    """Aceita YYYY-MM-DD | today | tomorrow (case-insensitive)."""
    s = (day_str or "").strip().lower()
    if s in ("today", "hoje"):
        return datetime.now(timezone.utc).date()
    if s in ("tomorrow", "amanha", "amanhã"):
        return (datetime.now(timezone.utc).date() + timedelta(days=1))
    return Date.fromisoformat(day_str)


def parse_utc(dtstr: str) -> datetime:
    """
    Converte qualquer ISO8601 para datetime aware em UTC.
    Aceita '...Z', '...+00:00' ou sem timezone (assume UTC).
    """
    s = (dtstr or "").strip().replace("Z", "+00:00")
    dt = datetime.fromisoformat(s)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def to_utc_z(dt: datetime) -> str:
    """Garante UTC e devolve ISO com 'Z'."""
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def safe_zoneinfo(tzname: str):
    """Devolve ZoneInfo válido; fallback UTC."""
    try:
        return ZoneInfo(tzname)
    except ZoneInfoNotFoundError:
        logging.warning("TZ '%s' não encontrada. A usar UTC como fallback.", tzname)
        return timezone.utc
