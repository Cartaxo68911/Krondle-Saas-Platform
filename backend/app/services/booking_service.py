# app/services/booking_service.py
from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import datetime, time, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from app.services.supabase import supabase
from app.services.datetime_utils import parse_utc, to_utc_z, safe_zoneinfo

logger = logging.getLogger("krondle.booking")

STATUS_CONFIRMED = "confirmed"
STATUS_CANCELLED = "cancelled"


# =========================
# DTOs / Result types
# =========================

@dataclass(frozen=True)
class BookingRequest:
    business_id: str
    service_label: str
    date_str: str          # dd/mm/YYYY
    time_str: str          # HH:MM
    staff_name: Optional[str] = None
    customer_id: Optional[str] = None
    notes: Optional[str] = None


@dataclass(frozen=True)
class BookingResult:
    ok: bool
    message: str
    appointment: Optional[Dict[str, Any]] = None
    suggested_local_time: Optional[str] = None  # "HH:MM" (quando sugerimos alternativa)


# =========================
# Local parsing (domain-specific)
# =========================

def parse_local_ddmmyyyy_hhmm(date_str: str, time_str: str) -> datetime:
    """
    "21/11/2025" + "09:30" -> datetime naive (hora local do business).
    """
    d = datetime.strptime(date_str, "%d/%m/%Y").date()
    t = datetime.strptime(time_str, "%H:%M").time()
    return datetime.combine(d, t)


# =========================
# Data access helpers
# =========================

def get_business_timezone(business_id: str):
    biz = (
        supabase.table("business")
        .select("timezone")
        .eq("id", business_id)
        .single()
        .execute()
        .data
        or {}
    )
    tzname = (biz or {}).get("timezone") or "Europe/Lisbon"
    return safe_zoneinfo(tzname)


def list_active_staff(business_id: str) -> List[Dict[str, Any]]:
    return (
        supabase.table("staff")
        .select("id,name,active")
        .eq("business_id", business_id)
        .eq("active", True)
        .order("name")
        .execute()
        .data
        or []
    )


def find_staff_by_name(business_id: str, name: str) -> Optional[Dict[str, Any]]:
    target = (name or "").strip().lower()
    if not target:
        return None
    for st in list_active_staff(business_id):
        if (st.get("name") or "").strip().lower() == target:
            return st
    return None


def list_active_services(business_id: str) -> List[Dict[str, Any]]:
    return (
        supabase.table("service")
        .select("id,name,duration_min,buffer_min,price_cents,active,business_id")
        .eq("business_id", business_id)
        .eq("active", True)
        .order("price_cents")
        .execute()
        .data
        or []
    )


def find_service_id_from_label(business_id: str, label: str) -> Optional[str]:
    """
    Regras simples:
    - 'corte'+'barba' -> tenta encontrar serviço que contenha ambos
    - 'barba' -> serviço que contém barba
    - 'corte'/'cabelo' -> serviço que contém corte/cabelo
    Fallback: substring match.
    """
    label_norm = (label or "").lower().strip()
    if not label_norm:
        return None

    if "corte" in label_norm and "barba" in label_norm:
        desired = "both"
    elif "barba" in label_norm:
        desired = "barba"
    elif "corte" in label_norm or "cabelo" in label_norm:
        desired = "corte"
    else:
        desired = "other"

    rows = list_active_services(business_id)

    def n(s: str) -> str:
        return (s or "").lower()

    candidates: List[str] = []
    for s in rows:
        name = n(s.get("name", ""))
        if desired == "both" and ("corte" in name and "barba" in name):
            candidates.append(s["id"])
        elif desired == "barba" and ("barba" in name):
            candidates.append(s["id"])
        elif desired == "corte" and ("corte" in name or "cabelo" in name):
            candidates.append(s["id"])

    if candidates:
        return candidates[0]

    for s in rows:
        if label_norm in n(s.get("name", "")):
            return s["id"]

    return None


def get_service_duration_buffer_and_price(business_id: str, service_id: str) -> Tuple[int, int, int]:
    service = (
        supabase.table("service")
        .select("duration_min,buffer_min,price_cents,business_id,active")
        .eq("id", service_id)
        .single()
        .execute()
        .data
        or None
    )
    if not service:
        raise ValueError("Serviço não encontrado")
    if service.get("business_id") != business_id:
        raise ValueError("service_id não pertence a este business")

    duration = int(service.get("duration_min") or 30)
    buffer_min = int(service.get("buffer_min") or 0)
    price_cents = int(service.get("price_cents") or 0)
    return duration, buffer_min, price_cents


# =========================
# Core booking logic
# =========================

def _overlaps(a0: datetime, a1: datetime, b0: datetime, b1: datetime) -> bool:
    return a0 < b1 and b0 < a1


def _query_busy_appointments_utc(
    staff_id: str,
    range_start_utc: datetime,
    range_end_utc: datetime,
) -> List[Dict[str, Any]]:
    return (
        supabase.table("appointment")
        .select("id,starts_at,ends_at,status")
        .eq("staff_id", staff_id)
        .lt("starts_at", to_utc_z(range_end_utc))
        .gt("ends_at", to_utc_z(range_start_utc))
        .eq("status", STATUS_CONFIRMED)
        .execute()
        .data
        or []
    )


def slot_is_free(
    business_id: str,
    staff_id: str,
    start_local_naive: datetime,
    duration_min: int,
    buffer_min: int,
) -> bool:
    biz_tz = get_business_timezone(business_id)
    start_local = start_local_naive.replace(tzinfo=biz_tz)
    end_local = start_local + timedelta(minutes=duration_min + buffer_min)

    start_utc = start_local.astimezone(timezone.utc)
    end_utc = end_local.astimezone(timezone.utc)

    appts = _query_busy_appointments_utc(staff_id, start_utc, end_utc)
    return len(appts) == 0


def pick_staff_auto_for_service(
    business_id: str,
    service_id: str,
    start_local_naive: datetime,
    duration_min: int,
    buffer_min: int,
) -> Optional[str]:
    rels = (
        supabase.table("staff_service")
        .select("staff_id")
        .eq("service_id", service_id)
        .execute()
        .data
        or []
    )
    for r in rels:
        sid = r["staff_id"]
        if slot_is_free(business_id, sid, start_local_naive, duration_min, buffer_min):
            return sid
    return None


def suggest_next_free_slot_same_day(
    business_id: str,
    staff_id: str,
    service_id: str,
    desired_local_naive: datetime,
    step_minutes: int = 15,
) -> Optional[datetime]:
    duration_min, buffer_min, _price_cents = get_service_duration_buffer_and_price(business_id, service_id)

    # Horário base fixo (por agora).
    OPEN = time(8, 0)
    CLOSE = time(18, 0)

    day = desired_local_naive.date()
    day_start = datetime.combine(day, OPEN)
    day_end = datetime.combine(day, CLOSE)

    current = max(desired_local_naive, day_start)

    while current < day_end:
        if slot_is_free(business_id, staff_id, current, duration_min, buffer_min):
            return current
        current += timedelta(minutes=step_minutes)

    return None


def create_appointment(
    business_id: str,
    staff_id: str,
    service_id: str,
    starts_at_local_naive: datetime,
    customer_id: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Cria appointment e grava em UTC (Z) no Supabase, status=confirmed.
    Nota: ends_at = start + duration (buffer NÃO entra no ends_at; entra no slot).
    """
    duration_min, _buffer_min, price_cents = get_service_duration_buffer_and_price(business_id, service_id)

    biz_tz = get_business_timezone(business_id)
    start_local = starts_at_local_naive.replace(tzinfo=biz_tz)
    start_utc = start_local.astimezone(timezone.utc)
    end_utc = start_utc + timedelta(minutes=duration_min)

    # Conflitos no mesmo dia UTC
    day_start = start_utc.replace(hour=0, minute=0, second=0, microsecond=0)
    day_end = start_utc.replace(hour=23, minute=59, second=59, microsecond=0)

    appts = _query_busy_appointments_utc(staff_id, day_start, day_end)

    for ap in appts:
        a0 = parse_utc(ap["starts_at"])
        a1 = parse_utc(ap["ends_at"])
        if _overlaps(start_utc, end_utc, a0, a1):
            raise ValueError("A essa hora já tenho uma marcação. Queres marcar para outra hora?")

    payload = {
        "business_id": business_id,
        "customer_id": customer_id,
        "staff_id": staff_id,
        "service_id": service_id,
        "starts_at": to_utc_z(start_utc),
        "ends_at": to_utc_z(end_utc),
        "status": STATUS_CONFIRMED,
        "price_cents_at_booking": price_cents,
    }

    res = supabase.table("appointment").insert(payload).execute()
    created = (res.data or [None])[0]
    if created:
        return created

    # fallback: requery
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
    if not created:
        raise RuntimeError("Falha a criar appointment (sem retorno)")
    return created


def create_booking_from_request(req: BookingRequest) -> BookingResult:
    """
    Pipeline completo:
    - resolve service_id
    - resolve staff (por nome ou automático)
    - verifica slot (duration + buffer)
    - sugere alternativa se não houver
    - cria appointment
    """
    service_id = find_service_id_from_label(req.business_id, req.service_label)
    if not service_id:
        return BookingResult(
            ok=False,
            message="Não consegui associar esse serviço. Normalmente usamos corte, barba ou corte+barba. Como queres marcar?",
        )

    duration_min, buffer_min, _price_cents = get_service_duration_buffer_and_price(req.business_id, service_id)
    
    try:
        start_local_naive = parse_local_ddmmyyyy_hhmm(req.date_str, req.time_str)
    except Exception:
        return BookingResult(
            ok=False,
            message="A data ou a hora não ficaram muito claras. Consegues repetir o dia e a hora, por favor?",
        )

    staff_id: Optional[str] = None
    if req.staff_name:
        st = find_staff_by_name(req.business_id, req.staff_name)
        if not st:
            names = [s.get("name") for s in list_active_staff(req.business_id) if s.get("name")]
            nomes = ", ".join(names) or "sem equipa definida"
            return BookingResult(
                ok=False,
                message=f"Não tenho '{req.staff_name}' na equipa. Posso marcar com um destes: {nomes}? Diz-me qual preferes.",
            )
        staff_id = st["id"]
    else:
        staff_id = pick_staff_auto_for_service(
            business_id=req.business_id,
            service_id=service_id,
            start_local_naive=start_local_naive,
            duration_min=duration_min,
            buffer_min=buffer_min,
        )

    if not staff_id:
        rels = (
            supabase.table("staff_service")
            .select("staff_id")
            .eq("service_id", service_id)
            .execute()
            .data
            or []
        )

        best: Optional[datetime] = None
        for r in rels:
            sug = suggest_next_free_slot_same_day(
                business_id=req.business_id,
                staff_id=r["staff_id"],
                service_id=service_id,
                desired_local_naive=start_local_naive,
            )
            if sug and (best is None or sug < best):
                best = sug

        if best:
            return BookingResult(
                ok=False,
                suggested_local_time=best.strftime("%H:%M"),
                message=f"Nessa hora não tenho ninguém livre. Nesse dia consigo às {best.strftime('%H:%M')}. Queres esse horário?",
            )

        return BookingResult(
            ok=False,
            message="Nesse dia já tenho praticamente tudo cheio nesses horários. Consegues indicar outra hora ou até outro dia?",
        )

    if not slot_is_free(req.business_id, staff_id, start_local_naive, duration_min, buffer_min):
        sug = suggest_next_free_slot_same_day(req.business_id, staff_id, service_id, start_local_naive)
        if sug:
            return BookingResult(
                ok=False,
                suggested_local_time=sug.strftime("%H:%M"),
                message=f"Nessa hora já tenho uma marcação. Nesse dia consigo às {sug.strftime('%H:%M')}. Queres esse horário?",
            )
        return BookingResult(
            ok=False,
            message="Nesse dia já tenho praticamente tudo cheio nesses horários. Consegues indicar outra hora ou até outro dia?",
        )

    try:
        appt = create_appointment(
            business_id=req.business_id,
            staff_id=staff_id,
            service_id=service_id,
            starts_at_local_naive=start_local_naive,
            customer_id=req.customer_id,
        )
    except ValueError as e:
        return BookingResult(ok=False, message=str(e))
    except Exception:
        logger.exception("Erro inesperado ao criar marcação")
        return BookingResult(
            ok=False,
            message="Tive aqui um problema a registar a marcação. Podes sugerir outra hora ou tentar outra vez?",
        )

    svc = supabase.table("service").select("name").eq("id", service_id).single().execute().data or {}
    stf = supabase.table("staff").select("name").eq("id", staff_id).single().execute().data or {}

    svc_name = (svc.get("name") or "serviço").strip()
    stf_name = (stf.get("name") or "").strip()

    msg = (
        f"Perfeito, fica então marcado: {svc_name} dia {start_local_naive.strftime('%d/%m/%Y')} "
        f"às {start_local_naive.strftime('%H:%M')}"
        f"{' com ' + stf_name if stf_name else ''}. "
        f"Se precisares de alterar alguma coisa, é só dizer."
    )

    return BookingResult(ok=True, message=msg, appointment=appt)
