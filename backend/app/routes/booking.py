# app/routes/booking.py
from __future__ import annotations

import logging
from datetime import date as Date, date, datetime, time, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Body, HTTPException, Query
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.services.availability import generate_slots_for_day, iso
from app.services.supabase import supabase

logger = logging.getLogger("krondle.routes.booking")
router = APIRouter(prefix="/api", tags=["booking"])

STATUS_CONFIRMED = "confirmed"
STATUS_CANCELLED = "cancelled"


# ---------------------------
# Helpers de datas e timezone
# ---------------------------

def parse_day(day_str: str) -> date:
    """Aceita YYYY-MM-DD | today | tomorrow (case-insensitive)."""
    s = (day_str or "").strip().lower()
    if s in ("today", "hoje"):
        return datetime.now(timezone.utc).date()
    if s in ("tomorrow", "amanha", "amanhã"):
        return datetime.now(timezone.utc).date() + timedelta(days=1)
    return Date.fromisoformat(day_str)


def parse_utc(dtstr: str) -> datetime:
    """
    Converte ISO8601 para datetime aware em UTC.
    Aceita '...Z', '...+00:00' ou sem timezone (assume UTC).
    """
    s = dtstr.strip().replace("Z", "+00:00")
    dt = datetime.fromisoformat(s)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def to_utc_z(dt: datetime) -> str:
    """Garante UTC e devolve ISO com 'Z'."""
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def safe_zoneinfo(tzname: str):
    try:
        return ZoneInfo(tzname)
    except ZoneInfoNotFoundError:
        logger.warning("TZ '%s' não encontrada. A usar UTC como fallback.", tzname)
        return timezone.utc


@router.get("/ping")
def ping():
    return {"pong": True}


# ---------------------------
# UI helpers (para Swagger)
# ---------------------------

@router.get("/ui/options")
def ui_options(
    business_id: Optional[str] = Query(
        None, description="Se enviado, lista staff e serviços deste business"
    )
):
    """
    Sem business_id: devolve businesses (id,name).
    Com business_id: devolve services e staff ativos desse business.
    """
    try:
        if not business_id:
            businesses = supabase.table("business").select("id,name").execute().data or []
            return {"businesses": businesses}

        services = (
            supabase.table("service")
            .select("id,name")
            .eq("business_id", business_id)
            .eq("active", True)
            .execute()
            .data
            or []
        )
        staff = (
            supabase.table("staff")
            .select("id,name")
            .eq("business_id", business_id)
            .eq("active", True)
            .execute()
            .data
            or []
        )
        return {"business": {"id": business_id}, "services": services, "staff": staff}
    except Exception as e:
        raise HTTPException(500, f"Supabase error: {e}")


@router.get("/ui/quick-dates")
def quick_dates(days: int = Query(14, ge=1, le=60)):
    """Lista dos próximos N dias (ISO) + weekdays (0=Mon). Útil para copiar/colar."""
    today = datetime.now(timezone.utc).date()
    all_days = [
        {"date": (today + timedelta(days=i)).isoformat(), "weekday": (today + timedelta(days=i)).weekday()}
        for i in range(days)
    ]
    weekdays = [d for d in all_days if d["weekday"] < 5]
    return {"all": all_days, "weekdays": weekdays}


# ---------------------------
# Catálogo
# ---------------------------

@router.get("/services")
def list_services(business_id: Optional[str] = Query(None)):
    try:
        q = supabase.table("service").select("*").eq("active", True)
        if business_id:
            q = q.eq("business_id", business_id)
        q = q.order("price_cents")
        res = q.execute()
        return res.data or []
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Supabase error: {e}")


# ---------------------------
# Availability
# ---------------------------

@router.get("/availability")
def availability(
    day: str = Query(..., description="YYYY-MM-DD | today | tomorrow", example="today"),
    business_id: str = Query(...),
    service_id: str = Query(...),
    staff_id: Optional[str] = Query(None),
):
    """
    Calcula slots livres reais (working_hours + exceptions + appointments).

    Nota v2:
    - Considera busy apenas status='confirmed'
    - appointments e exceptions vêm em UTC, convertidos para local do business para comparar com working_hours
    """
    # 1) Dia alvo
    try:
        target = parse_day(day)
    except Exception:
        raise HTTPException(400, "Invalid day (use YYYY-MM-DD | today | tomorrow)")

    # 2) Serviço e TZ do business
    service = supabase.table("service").select("*").eq("id", service_id).single().execute().data
    if not service:
        raise HTTPException(404, "Serviço não encontrado")
    if service.get("business_id") != business_id:
        raise HTTPException(400, "service_id não pertence a este business")

    biz = supabase.table("business").select("timezone").eq("id", business_id).single().execute().data
    biz_tzname = (biz or {}).get("timezone") or "UTC"
    biz_tz = safe_zoneinfo(biz_tzname)

    duration = int(service.get("duration_min", 30))
    buffer_min = int(service.get("buffer_min", 0))

    # 3) Staff que atende o serviço
    rels = (
    supabase.table("staff_service")
    .select("staff_id, staff:staff_id (business_id, active)")
    .eq("service_id", service_id)
    .execute()
    .data
    or []
    )

    staff_ids = [
        r["staff_id"]
        for r in rels
        if r.get("staff")
        and r["staff"].get("business_id") == business_id
        and r["staff"].get("active") is True
    ]

    staff_list = (
        supabase.table("staff")
        .select("*")
        .in_("id", staff_ids)
        .eq("active", True)
        .execute()
        .data
        or []
    )

    # 4) Limites do dia NA TZ DO BUSINESS → convertidos para UTC para a query
    day_start_local = datetime.combine(target, time(0, 0, 0), tzinfo=biz_tz)
    day_end_local = datetime.combine(target, time(23, 59, 59), tzinfo=biz_tz)
    day_start_iso = to_utc_z(day_start_local.astimezone(timezone.utc))
    day_end_iso = to_utc_z(day_end_local.astimezone(timezone.utc))

    wd = target.weekday()
    response_staff: List[Dict[str, Any]] = []

    for st in staff_list:
        # Horário base (naive, horas locais)
        wh = (
            supabase.table("working_hours")
            .select("*")
            .eq("business_id", business_id)
            .eq("staff_id", st["id"])
            .eq("weekday", wd)
            .execute()
            .data
            or []
        )
        spans = [(time.fromisoformat(w["start_time"]), time.fromisoformat(w["end_time"])) for w in wh]
        if not spans:
            response_staff.append({"staff_id": st["id"], "name": st["name"], "slots": []})
            continue

        # Bloqueios no intervalo do dia (em UTC na query)
        exceptions = (
            supabase.table("availability_exception")
            .select("starts_at,ends_at")
            .eq("staff_id", st["id"])
            .lt("starts_at", day_end_iso)
            .gt("ends_at", day_start_iso)
            .execute()
            .data
            or []
        )
        appts = (
            supabase.table("appointment")
            .select("starts_at,ends_at,status")
            .eq("staff_id", st["id"])
            .lt("starts_at", day_end_iso)
            .gt("ends_at", day_start_iso)
            .eq("status", STATUS_CONFIRMED)
            .execute()
            .data
            or []
        )

        # UTC → TZ do business → tirar tzinfo (naive) para comparar com working_hours
        def to_local_naive(s: str) -> datetime:
            dt_utc = parse_utc(s)          # aware UTC
            dt_loc = dt_utc.astimezone(biz_tz)
            return dt_loc.replace(tzinfo=None)

        blocks = [(to_local_naive(x["starts_at"]), to_local_naive(x["ends_at"])) for x in (exceptions + appts)]

        slots = generate_slots_for_day(
            business_day=target,
            working_spans=spans,
            duration_min=duration,
            buffer_min=buffer_min,
            blocks=blocks,
        )

        slots_sorted = sorted(slots, key=lambda t: t[0])
        response_staff.append(
            {
                "staff_id": st["id"],
                "name": st.get("name"),
                "slots": [{"start": iso(s0), "end": iso(s1)} for (s0, s1) in slots_sorted],
            }
        )

    return {"date": target.isoformat(), "service_id": service_id, "staff": response_staff}


# ---------------------------
# Appointments
# ---------------------------

@router.post("/appointments")
def create_appt(
    business_id: str,
    staff_id: str,
    service_id: str,
    starts_at: str,
    customer_id: Optional[str] = None,
):
    """
    Endpoint REST para criar appointment diretamente (UI/admin).
    Mantém o comportamento atual, mas:
    - statuses v2: confirmed/cancelled
    - busy = confirmed
    """
    # validações de integridade/pertencimento
    service = (
        supabase.table("service")
        .select("id,business_id,duration_min,price_cents,active")
        .eq("id", service_id)
        .single()
        .execute()
        .data
    )
    if not service:
        raise HTTPException(404, "Serviço não encontrado")
    if service["business_id"] != business_id:
        raise HTTPException(400, "service_id não pertence a este business")
    if not service.get("active", True):
        raise HTTPException(400, "Serviço inativo")

    staff = (
        supabase.table("staff")
        .select("id,business_id,active")
        .eq("id", staff_id)
        .single()
        .execute()
        .data
    )
    if not staff:
        raise HTTPException(404, "Staff não encontrado")
    if not staff["active"]:
        raise HTTPException(400, "Staff inativo")
    if staff["business_id"] != business_id:
        raise HTTPException(400, "staff_id não pertence a este business")

    rel = (
        supabase.table("staff_service")
        .select("staff_id")
        .eq("staff_id", staff_id)
        .eq("service_id", service_id)
        .execute()
        .data
        or []
    )
    if not rel:
        raise HTTPException(400, "Este staff não atende o serviço escolhido")

    # Parse em UTC-aware
    try:
        start_dt = parse_utc(starts_at)
    except Exception:
        raise HTTPException(400, "starts_at inválido (use ISO8601, ex: 2025-11-06T09:00:00Z)")

    duration = int(service.get("duration_min", 30))
    end_dt = start_dt + timedelta(minutes=duration)

    # Janela do dia em UTC
    day_start = start_dt.replace(hour=0, minute=0, second=0, microsecond=0)
    day_end = start_dt.replace(hour=23, minute=59, second=59, microsecond=0)

    # conflitos (busy = confirmed)
    appts = (
        supabase.table("appointment")
        .select("starts_at,ends_at,status")
        .eq("staff_id", staff_id)
        .lt("starts_at", to_utc_z(day_end))
        .gt("ends_at", to_utc_z(day_start))
        .eq("status", STATUS_CONFIRMED)
        .execute()
        .data
        or []
    )

    def overlaps(a0, a1, b0, b1):
        return a0 < b1 and b0 < a1

    for ap in appts:
        a0 = parse_utc(ap["starts_at"])
        a1 = parse_utc(ap["ends_at"])
        if overlaps(start_dt, end_dt, a0, a1):
            raise HTTPException(409, "Conflito com outra marcação")

    payload = {
        "business_id": business_id,
        "customer_id": customer_id,
        "staff_id": staff_id,
        "service_id": service_id,
        "starts_at": to_utc_z(start_dt),
        "ends_at": to_utc_z(end_dt),
        "status": STATUS_CONFIRMED,
        "price_cents_at_booking": service.get("price_cents") or 0,
    }

    try:
        res = supabase.table("appointment").insert(payload).execute()
        created = (res.data or [None])[0]
        if not created:
            created = (
                supabase.table("appointment")
                .select("*")
                .eq("staff_id", staff_id)
                .eq("starts_at", payload["starts_at"])
                .eq("ends_at", payload["ends_at"])
                .single()
                .execute()
                .data
            )
        return created
    except Exception as e:
        raise HTTPException(500, detail=f"Supabase insert error: {e}")


@router.get("/appointments")
def list_appointments(
    business_id: str,
    start: str = Query(..., description="ISO local do business, ex: 2025-11-05T00:00:00"),
    end: str = Query(..., description="ISO local do business, ex: 2025-11-12T23:59:59"),
    staff_id: Optional[str] = None,
):
    # timezone do business
    try:
        biz = (
            supabase.table("business")
            .select("timezone")
            .eq("id", business_id)
            .single()
            .execute()
            .data
        )
    except Exception as e:
        raise HTTPException(500, f"Supabase error (business): {e}")

    biz_tzname = (biz or {}).get("timezone") or "UTC"
    biz_tz = safe_zoneinfo(biz_tzname)

    # local -> utc para query
    try:
        start_loc = datetime.fromisoformat(start)
        end_loc = datetime.fromisoformat(end)
        if start_loc.tzinfo is None:
            start_loc = start_loc.replace(tzinfo=biz_tz)
        if end_loc.tzinfo is None:
            end_loc = end_loc.replace(tzinfo=biz_tz)
    except Exception:
        raise HTTPException(400, "start/end inválidos (usa ISO ex: 2025-11-05T00:00:00)")

    start_utc = to_utc_z(start_loc.astimezone(timezone.utc))
    end_utc = to_utc_z(end_loc.astimezone(timezone.utc))

    # buscar appointments (busy/visíveis = confirmed; cancelled não aparece)
    try:
        q = (
            supabase.table("appointment")
            .select("id,staff_id,service_id,starts_at,ends_at,status")
            .eq("business_id", business_id)
            .lt("starts_at", end_utc)
            .gt("ends_at", start_utc)
            .eq("status", STATUS_CONFIRMED)
        )
        if staff_id:
            q = q.eq("staff_id", staff_id)

        appts = q.execute().data or []
    except Exception as e:
        raise HTTPException(500, f"Supabase error (appointments): {e}")

    # mapear staff/services para nomes
    staff_ids = sorted({a["staff_id"] for a in appts if a.get("staff_id")})
    svc_ids = sorted({a["service_id"] for a in appts if a.get("service_id")})

    staff_map: Dict[str, str] = {}
    if staff_ids:
        try:
            rows = (
                supabase.table("staff")
                .select("id,name")
                .in_("id", staff_ids)
                .execute()
                .data
                or []
            )
            staff_map = {r["id"]: r["name"] for r in rows}
        except Exception as e:
            logger.warning("Erro a carregar staff_map: %s", e)

    svc_map: Dict[str, str] = {}
    if svc_ids:
        try:
            rows = (
                supabase.table("service")
                .select("id,name")
                .in_("id", svc_ids)
                .execute()
                .data
                or []
            )
            svc_map = {r["id"]: r["name"] for r in rows}
        except Exception as e:
            logger.warning("Erro a carregar svc_map: %s", e)

    # UTC -> local do business e montar events
    def to_local_iso(s: str) -> str:
        dt_utc = parse_utc(s)
        dt_loc = dt_utc.astimezone(biz_tz)
        return dt_loc.replace(tzinfo=None).isoformat()

    events = []
    for a in appts:
        title = f'{svc_map.get(a["service_id"], "Serviço")}'
        if a.get("staff_id"):
            title += f' • {staff_map.get(a["staff_id"], "Staff")}'

        events.append(
            {
                "id": a["id"],
                "title": title,
                "start": to_local_iso(a["starts_at"]),
                "end": to_local_iso(a["ends_at"]),
                "staff_id": a.get("staff_id"),
                "service_id": a.get("service_id"),
                "status": a.get("status"),
            }
        )

    return {"events": events}


@router.patch("/appointments/{appt_id}/status")
def update_appt_status(appt_id: str, payload: dict = Body(...)):
    new_status = (payload or {}).get("status")

    # v2: apenas confirmed/cancelled
    if new_status not in {STATUS_CONFIRMED, STATUS_CANCELLED}:
        raise HTTPException(400, "Invalid status")

    try:
        res = (
            supabase.table("appointment")
            .update({"status": new_status})
            .eq("id", appt_id)
            .execute()
        )
        updated = (res.data or [None])[0]
        if not updated:
            raise HTTPException(404, "Appointment not found")
        return updated
    except Exception as e:
        raise HTTPException(500, f"Supabase update error: {e}")


@router.delete("/appointments/{appt_id}")
def delete_appt(appt_id: str):
    """Apaga a marcação (hard delete)."""
    try:
        supabase.table("appointment").delete().eq("id", appt_id).execute()
        return {"ok": True}
    except Exception as e:
        raise HTTPException(500, f"Supabase delete error: {e}")
