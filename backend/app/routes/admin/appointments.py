# app/routes/admin/appointments.py
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from datetime import time as dtime
from typing import Any, Dict, List, Optional, Set

from fastapi import APIRouter, Body, HTTPException, Path, Query, Depends
from .deps import require_business_id

from app.services.datetime_utils import to_utc_z

from .supabase_utils import supabase_execute_with_retry
from .deps import (
    _require_business_staff_match,
    supabase,
    STATUS_CANCELLED,
    STATUS_CONFIRMED,
    STATUS_COMPLETED,
    STATUS_NO_SHOW,
    _first_row,
    _get_business_tz,
    _local_range_window_utc,
    _parse_local_naive_iso,
    _require_business_service_match,
    _utc_to_local_naive_iso,
)
from .models import AppointmentCreate, AppointmentReschedule, AppointmentUpdateStatus

router = APIRouter()


# -----------------------------
# Helpers
# -----------------------------
def _norm_phone_e164(s: str) -> str:
    p = (s or "").strip().replace(" ", "")
    if p.startswith("00"):
        p = "+" + p[2:]

    if not p.startswith("+"):
        raise HTTPException(400, "Telefone tem de estar em formato E.164 (ex: +351912345678)")
    if len(p) < 8:
        raise HTTPException(400, "Telefone inválido")
    return p


def _local_naive_to_utc_z_from_tz(biz_tz, local_naive_iso: str) -> str:
    dt_loc = _parse_local_naive_iso(local_naive_iso).replace(tzinfo=biz_tz)
    return to_utc_z(dt_loc.astimezone(timezone.utc))


def _parse_time_hhmm_or_hhmmss(s: str) -> dtime:
    parts = (s or "").strip().split(":")
    hh = int(parts[0])
    mm = int(parts[1])
    ss = int(parts[2]) if len(parts) > 2 else 0
    return dtime(hh, mm, ss)


def _ensure_not_in_past(biz_tz, starts_at_local_naive: str) -> None:
    start_loc = _parse_local_naive_iso(starts_at_local_naive).replace(tzinfo=biz_tz)
    now_loc = datetime.now(tz=biz_tz)
    if start_loc < now_loc:
        raise HTTPException(400, "Não é permitido criar marcações no passado.")


def _ensure_within_working_hours(
    business_id: str,
    staff_id: str,
    biz_tz,
    starts_at_local: str,
    ends_at_local: str,
) -> None:
    s_loc = _parse_local_naive_iso(starts_at_local).replace(tzinfo=biz_tz)
    e_loc = _parse_local_naive_iso(ends_at_local).replace(tzinfo=biz_tz)

    if e_loc <= s_loc:
        raise HTTPException(400, "ends_at_local tem de ser > starts_at_local")

    wd_py = s_loc.weekday()
    wd_iso = s_loc.isoweekday()
    wd_js = (wd_py + 1) % 7

    candidates = [wd_py, wd_iso, wd_js]

    wh = []
    for wd in candidates:
        wh = (
            supabase.table("working_hours")
            .select("start_time,end_time")
            .eq("business_id", business_id)
            .eq("staff_id", staff_id)
            .eq("weekday", wd)
            .execute()
            .data
            or []
        )
        if wh:
            break

    if not wh:
        raise HTTPException(400, "Sem horário definido para este colaborador nesse dia.")

    s_t = s_loc.time()
    e_t = e_loc.time()

    for r in wh:
        st = _parse_time_hhmm_or_hhmmss(r["start_time"])
        en = _parse_time_hhmm_or_hhmmss(r["end_time"])
        if st <= s_t and e_t <= en:
            return

    raise HTTPException(400, "Fora do horário de trabalho do colaborador para esse dia.")


def _ensure_no_conflict(
    business_id: str,
    staff_id: str,
    start_utc: str,
    end_utc: str,
    *,
    ignore_appt_id: Optional[str] = None,
) -> None:
    q = (
        supabase.table("appointment")
        .select("id")
        .eq("business_id", business_id)
        .eq("staff_id", staff_id)
        .eq("status", STATUS_CONFIRMED)
        .lt("starts_at", end_utc)
        .gt("ends_at", start_utc)
    )
    if ignore_appt_id:
        q = q.neq("id", ignore_appt_id)

    res = supabase_execute_with_retry(q)
    if res.data:
        raise HTTPException(409, "Conflito com outra marcação")


# -----------------------------
# GET /appointments
# -----------------------------
@router.get("/appointments")
def admin_list_appointments(
    start: str = Query(..., description="ISO local naive: 2026-01-26T00:00:00"),
    end: str = Query(..., description="ISO local naive: 2026-01-27T23:59:59"),
    staff_id: Optional[str] = Query(None),
    include_cancelled: bool = Query(False),
    business_id: str = Depends(require_business_id),
):
    biz_tz = _get_business_tz(business_id)

    start_loc = _parse_local_naive_iso(start).replace(tzinfo=biz_tz)
    end_loc = _parse_local_naive_iso(end).replace(tzinfo=biz_tz)

    start_utc = to_utc_z(start_loc.astimezone(timezone.utc))
    end_utc = to_utc_z(end_loc.astimezone(timezone.utc))

    q = (
        supabase.table("appointment")
        .select("id,business_id,staff_id,service_id,customer_id,starts_at,ends_at,status,created_at,updated_at,price_cents_at_booking")
        .eq("business_id", business_id)
        .lt("starts_at", end_utc)
        .gt("ends_at", start_utc)
        .order("starts_at")
    )

    if staff_id:
        _require_business_staff_match(business_id, staff_id)
        q = q.eq("staff_id", staff_id)

    if not include_cancelled:
        q = q.neq("status", STATUS_CANCELLED)

    appts_res = supabase_execute_with_retry(q)
    appts = appts_res.data or []

    staff_ids = sorted({a["staff_id"] for a in appts if a.get("staff_id")})
    svc_ids = sorted({a["service_id"] for a in appts if a.get("service_id")})
    cust_ids = sorted({a["customer_id"] for a in appts if a.get("customer_id")})

    staff_map: Dict[str, str] = {}
    if staff_ids:
        staff_res = supabase_execute_with_retry(
            supabase.table("staff").select("id,name").eq("business_id", business_id).in_("id", staff_ids)
        )
        rows = staff_res.data or []
        staff_map = {r["id"]: r.get("name") for r in rows}

    svc_map: Dict[str, str] = {}
    if svc_ids:
        svc_res = supabase_execute_with_retry(
            supabase.table("service").select("id,name").eq("business_id", business_id).in_("id", svc_ids)
        )
        rows = svc_res.data or []
        svc_map = {r["id"]: r.get("name") for r in rows}

    cust_map: Dict[str, Dict[str, Any]] = {}
    if cust_ids:
        cust_res = supabase_execute_with_retry(
            supabase.table("customer").select("id,phone_e164,name").in_("id", cust_ids)
        )
        rows = cust_res.data or []
        cust_map = {r["id"]: r for r in rows}

    out = []
    for a in appts:
        cust = cust_map.get(a.get("customer_id"))
        out.append(
            {
                **a,
                "starts_at_local": _utc_to_local_naive_iso(biz_tz, a["starts_at"]),
                "ends_at_local": _utc_to_local_naive_iso(biz_tz, a["ends_at"]),
                "staff_name": staff_map.get(a.get("staff_id")),
                "service_name": svc_map.get(a.get("service_id")),
                "customer_phone": (cust or {}).get("phone_e164"),
                "customer_name": (cust or {}).get("name"),
            }
        )

    return {"appointments": out}


# -----------------------------
# PATCH /appointments/{id}/status
# -----------------------------
@router.patch("/appointments/{appt_id}/status")
@router.patch("/appointments/{appt_id}/status")
def admin_update_appointment_status(
    appt_id: str = Path(...),
    payload: AppointmentUpdateStatus = Body(...),
    business_id: str = Depends(require_business_id),
):
    allowed_statuses = {
        STATUS_CONFIRMED,
        STATUS_CANCELLED,
        STATUS_COMPLETED,
        STATUS_NO_SHOW,
    }

    if payload.status not in allowed_statuses:
        raise HTTPException(400, "status inválido (confirmed|cancelled|completed|no_show)")

    appt_res = supabase_execute_with_retry(
        supabase.table("appointment")
        .select("id,business_id,staff_id,service_id,customer_id,starts_at,ends_at,status,created_at,updated_at,price_cents_at_booking")
        .eq("id", appt_id)
        .single()
    )

    appt = appt_res.data

    if not appt or appt.get("business_id") != business_id:
        raise HTTPException(404, "Appointment não encontrado neste negócio")

    now_utc = to_utc_z(datetime.now(timezone.utc))

    res = supabase_execute_with_retry(
        supabase.table("appointment")
        .update(
            {
                "status": payload.status,
                "updated_at": now_utc,
            }
        )
        .eq("id", appt_id)
        .select("id,business_id,staff_id,service_id,customer_id,starts_at,ends_at,status,created_at,updated_at,price_cents_at_booking")
    )

    rows = res.data or []
    updated = rows[0] if rows else None

    if not updated:
        raise HTTPException(404, "Appointment não encontrado")

    biz_tz = _get_business_tz(business_id)

    staff_name = None
    if updated.get("staff_id"):
        st_res = supabase_execute_with_retry(
            supabase.table("staff")
            .select("name")
            .eq("business_id", business_id)
            .eq("id", updated["staff_id"])
            .single()
        )
        staff_name = (st_res.data or {}).get("name")

    service_name = None
    service_price_cents = None
    if updated.get("service_id"):
        sv_res = supabase_execute_with_retry(
            supabase.table("service")
            .select("name,price_cents")
            .eq("business_id", business_id)
            .eq("id", updated["service_id"])
            .single()
        )
        sv = sv_res.data or {}
        service_name = sv.get("name")
        service_price_cents = sv.get("price_cents")

    customer_name = None
    customer_phone = None
    if updated.get("customer_id"):
        cust_res = supabase_execute_with_retry(
            supabase.table("customer")
            .select("name,phone_e164")
            .eq("id", updated["customer_id"])
            .single()
        )
        cust = cust_res.data or {}
        customer_name = cust.get("name")
        customer_phone = cust.get("phone_e164")

    return {
        **updated,
        "staff_name": staff_name,
        "service_name": service_name,
        "service_price_cents": service_price_cents,
        "customer_name": customer_name,
        "customer_phone": customer_phone,
        "starts_at_local": _utc_to_local_naive_iso(biz_tz, updated["starts_at"]),
        "ends_at_local": _utc_to_local_naive_iso(biz_tz, updated["ends_at"]),
    }


# -----------------------------
# POST /appointments/{id}/reschedule
# -----------------------------
@router.post("/appointments/{appt_id}/reschedule")
def admin_reschedule_appointment(
    appt_id: str = Path(...),
    payload: AppointmentReschedule = Body(...),
    business_id: str = Depends(require_business_id),
):
    appt_res = supabase_execute_with_retry(
        supabase.table("appointment").select("*").eq("id", appt_id).single()
    )
    appt = appt_res.data
    if not appt or appt.get("business_id") != business_id:
        raise HTTPException(404, "Appointment não encontrado neste negócio")

    staff_id = appt["staff_id"]
    service_id = appt["service_id"]

    biz_tz = _get_business_tz(business_id)
    svc = _require_business_service_match(business_id, service_id)
    duration_min = int(svc.get("duration_min") or 30)

    new_start_loc = _parse_local_naive_iso(payload.starts_at_local).replace(tzinfo=biz_tz)
    new_start_utc_dt = new_start_loc.astimezone(timezone.utc)
    new_end_utc_dt = new_start_utc_dt + timedelta(minutes=duration_min)

    now_loc = datetime.now(tz=biz_tz)
    if new_start_loc < now_loc:
        raise HTTPException(400, "Não é permitido reagendar para o passado.")

    new_end_loc = new_start_loc + timedelta(minutes=duration_min)
    _ensure_within_working_hours(
        business_id,
        staff_id,
        biz_tz,
        new_start_loc.replace(tzinfo=None).isoformat(),
        new_end_loc.replace(tzinfo=None).isoformat(),
    )

    conflicts_res = supabase_execute_with_retry(
        supabase.table("appointment")
        .select("id,starts_at,ends_at,status")
        .eq("business_id", business_id)
        .eq("staff_id", staff_id)
        .eq("status", STATUS_CONFIRMED)
        .neq("id", appt_id)
        .lt("starts_at", to_utc_z(new_end_utc_dt))
        .gt("ends_at", to_utc_z(new_start_utc_dt))
    )
    conflicts = conflicts_res.data or []
    if conflicts:
        raise HTTPException(409, "Conflito com outra marcação")

    upd = {
        "starts_at": to_utc_z(new_start_utc_dt),
        "ends_at": to_utc_z(new_end_utc_dt),
        "status": STATUS_CONFIRMED,
        "updated_at": to_utc_z(datetime.now(timezone.utc)),
    }

    try:
        res = supabase_execute_with_retry(
            supabase.table("appointment")
            .update(upd)
            .eq("id", appt_id)
            .select("id,business_id,staff_id,service_id,customer_id,starts_at,ends_at,status,created_at,updated_at,price_cents_at_booking")
        )
    except Exception as e:
        raise HTTPException(500, f"Supabase update error (appointment reschedule): {e}")

    updated = _first_row(res)
    if not updated:
        raise HTTPException(404, "Appointment não encontrado")
    return updated


# -----------------------------
# GET /appointments/range
# -----------------------------
@router.get("/appointments/range")
def admin_appointments_range(
    start_day: str = Query(..., description="YYYY-MM-DD (inclusive)"),
    end_day: str = Query(..., description="YYYY-MM-DD (exclusive)"),
    staff_id: Optional[str] = Query(None),
    business_id: str = Depends(require_business_id),
):
    biz_tz = _get_business_tz(business_id)
    start_utc_iso, end_utc_iso = _local_range_window_utc(biz_tz, start_day, end_day)

    q = (
        supabase.table("appointment")
        .select(
            "id,business_id,staff_id,service_id,customer_id,starts_at,ends_at,status,created_at,updated_at,price_cents_at_booking,service:service_id(price_cents)"
        )
        .eq("business_id", business_id)
        .lt("starts_at", end_utc_iso)
        .gt("ends_at", start_utc_iso)
        .order("starts_at")
    )

    if staff_id:
        _require_business_staff_match(business_id, staff_id)
        q = q.eq("staff_id", staff_id)

    appts_res = supabase_execute_with_retry(q)
    appts = appts_res.data or []

    staff_ids: Set[str] = {a["staff_id"] for a in appts if a.get("staff_id")}
    service_ids: Set[str] = {a["service_id"] for a in appts if a.get("service_id")}
    customer_ids: Set[str] = {a["customer_id"] for a in appts if a.get("customer_id")}

    staff_map: Dict[str, str] = {}
    if staff_ids:
        staff_res = supabase_execute_with_retry(
            supabase.table("staff")
            .select("id,name")
            .eq("business_id", business_id)
            .in_("id", list(staff_ids))
        )
        staff_rows = staff_res.data or []
        staff_map = {r["id"]: (r.get("name") or "") for r in staff_rows}

    service_map: Dict[str, str] = {}
    if service_ids:
        svc_res = supabase_execute_with_retry(
            supabase.table("service")
            .select("id,name")
            .eq("business_id", business_id)
            .in_("id", list(service_ids))
        )
        svc_rows = svc_res.data or []
        service_map = {r["id"]: (r.get("name") or "") for r in svc_rows}

    customer_map: Dict[str, Dict[str, Any]] = {}
    if customer_ids:
        cust_res = supabase_execute_with_retry(
            supabase.table("customer")
            .select("id,name,phone_e164")
            .in_("id", list(customer_ids))
        )
        cust_rows = cust_res.data or []
        customer_map = {r["id"]: r for r in cust_rows}

    events: List[Dict[str, Any]] = []
    for a in appts:
        cust = customer_map.get(a.get("customer_id") or "")
        service_rel = a.get("service") or {}

        events.append(
            {
                **a,
                "staff_name": staff_map.get(a.get("staff_id") or "") or None,
                "service_name": service_map.get(a.get("service_id") or "") or None,
                "service_price_cents": service_rel.get("price_cents"),
                "customer_name": (cust or {}).get("name"),
                "customer_phone": (cust or {}).get("phone_e164"),
                "starts_at_local": _utc_to_local_naive_iso(biz_tz, a["starts_at"]),
                "ends_at_local": _utc_to_local_naive_iso(biz_tz, a["ends_at"]),
            }
        )

    return {
        "range": {"start_day": start_day, "end_day": end_day},
        "timezone": str(biz_tz),
        "events": events,
    }


# -----------------------------
# GET /appointments/incidents
# -----------------------------
@router.get("/appointments/incidents")
def admin_appointments_incidents(
    start_day: str = Query(..., description="YYYY-MM-DD (inclusive)"),
    end_day: str = Query(..., description="YYYY-MM-DD (exclusive)"),
    staff_id: Optional[str] = Query(None),
    business_id: str = Depends(require_business_id),
):
    biz_tz = _get_business_tz(business_id)
    start_utc_iso, end_utc_iso = _local_range_window_utc(biz_tz, start_day, end_day)

    q = (
        supabase.table("appointment")
        .select("id,business_id,staff_id,service_id,customer_id,starts_at,ends_at,status,created_at,updated_at,price_cents_at_booking")
        .eq("business_id", business_id)
        .in_("status", [STATUS_CANCELLED, STATUS_NO_SHOW])
        .gte("updated_at", start_utc_iso)
        .lt("updated_at", end_utc_iso)
        .order("updated_at")
    )

    if staff_id:
        _require_business_staff_match(business_id, staff_id)
        q = q.eq("staff_id", staff_id)

    appts_res = supabase_execute_with_retry(q)
    appts = appts_res.data or []

    staff_ids: Set[str] = {a["staff_id"] for a in appts if a.get("staff_id")}
    service_ids: Set[str] = {a["service_id"] for a in appts if a.get("service_id")}
    customer_ids: Set[str] = {a["customer_id"] for a in appts if a.get("customer_id")}

    staff_map: Dict[str, str] = {}
    if staff_ids:
        staff_res = supabase_execute_with_retry(
            supabase.table("staff")
            .select("id,name")
            .eq("business_id", business_id)
            .in_("id", list(staff_ids))
        )
        staff_rows = staff_res.data or []
        staff_map = {r["id"]: (r.get("name") or "") for r in staff_rows}

    service_map: Dict[str, Dict[str, Any]] = {}
    if service_ids:
        svc_res = supabase_execute_with_retry(
            supabase.table("service")
            .select("id,name,price_cents")
            .eq("business_id", business_id)
            .in_("id", list(service_ids))
        )
        svc_rows = svc_res.data or []
        service_map = {r["id"]: r for r in svc_rows}

    customer_map: Dict[str, Dict[str, Any]] = {}
    if customer_ids:
        cust_res = supabase_execute_with_retry(
            supabase.table("customer")
            .select("id,name,phone_e164")
            .in_("id", list(customer_ids))
        )
        cust_rows = cust_res.data or []
        customer_map = {r["id"]: r for r in cust_rows}

    events: List[Dict[str, Any]] = []
    for a in appts:
        cust = customer_map.get(a.get("customer_id") or "")
        svc = service_map.get(a.get("service_id") or "") or {}

        events.append(
            {
                **a,
                "staff_name": staff_map.get(a.get("staff_id") or "") or None,
                "service_name": svc.get("name") or None,
                "service_price_cents": svc.get("price_cents"),
                "customer_name": (cust or {}).get("name"),
                "customer_phone": (cust or {}).get("phone_e164"),
                "starts_at_local": _utc_to_local_naive_iso(biz_tz, a["starts_at"]),
                "ends_at_local": _utc_to_local_naive_iso(biz_tz, a["ends_at"]),
            }
        )

    return {
        "range": {"start_day": start_day, "end_day": end_day},
        "timezone": str(biz_tz),
        "events": events,
    }


# -----------------------------
# POST /appointments
# -----------------------------
@router.post("/appointments")
def admin_create_appointment(
    payload: AppointmentCreate = Body(...),
    business_id: str = Depends(require_business_id),
):
    biz_tz = _get_business_tz(business_id)

    svc = _require_business_service_match(business_id, payload.service_id)
    staff = _require_business_staff_match(business_id, payload.staff_id)

    if not staff.get("active", True):
        raise HTTPException(400, "Staff inativo")

    link_res = supabase_execute_with_retry(
        supabase.table("staff_service")
        .select("staff_id,service_id")
        .eq("staff_id", payload.staff_id)
        .eq("service_id", payload.service_id)
        .maybe_single()
    )
    if not link_res.data:
        raise HTTPException(409, "Este serviço não está atribuído a este colaborador")

    phone = _norm_phone_e164(payload.customer_phone_e164)

    existing_res = supabase_execute_with_retry(
        supabase.table("customer")
        .select("id,name,phone_e164")
        .eq("business_id", business_id)
        .eq("phone_e164", phone)
        .limit(1)
    )

    rows = existing_res.data or []
    existing = rows[0] if rows else None

    if existing:
        customer_id = existing["id"]

        if payload.customer_name and not (existing.get("name") or "").strip():
            supabase_execute_with_retry(
                supabase.table("customer")
                .update({"name": payload.customer_name})
                .eq("id", customer_id)
            )
    else:
        ins_res = supabase_execute_with_retry(
            supabase.table("customer").insert(
                {
                    "business_id": business_id,
                    "phone_e164": phone,
                    "name": payload.customer_name,
                }
            )
        )
        ins = ins_res.data or []
        if not ins:
            raise HTTPException(500, "Falha a criar customer")
        customer_id = ins[0]["id"]

    start_utc = _local_naive_to_utc_z_from_tz(biz_tz, payload.starts_at_local)
    end_utc = _local_naive_to_utc_z_from_tz(biz_tz, payload.ends_at_local)

    _ensure_not_in_past(biz_tz, payload.starts_at_local)

    _ensure_within_working_hours(
        business_id,
        payload.staff_id,
        biz_tz,
        payload.starts_at_local,
        payload.ends_at_local,
    )

    _ensure_no_conflict(business_id, payload.staff_id, start_utc, end_utc)

    try:
        sdt = datetime.fromisoformat(start_utc.replace("Z", "+00:00"))
        edt = datetime.fromisoformat(end_utc.replace("Z", "+00:00"))
        if edt <= sdt:
            raise HTTPException(400, "ends_at_local tem de ser > starts_at_local")
    except HTTPException:
        raise
    except Exception:
        pass

    row = {
        "business_id": business_id,
        "staff_id": payload.staff_id,
        "service_id": payload.service_id,
        "customer_id": customer_id,
        "starts_at": start_utc,
        "ends_at": end_utc,
        "status": STATUS_CONFIRMED,
        "price_cents_at_booking": svc.get("price_cents"),
    }

    try:
        res = supabase_execute_with_retry(
            supabase.table("appointment").insert(row)
        )
    except Exception as e:
        raise HTTPException(500, f"Supabase insert error (appointment): {e}")

    created = _first_row(res)
    if not created:
        raise HTTPException(500, "Falha a criar appointment")

    st_res = supabase_execute_with_retry(
        supabase.table("staff").select("name").eq("id", created["staff_id"]).single()
    )
    staff_name = (st_res.data or {}).get("name")

    sv_res = supabase_execute_with_retry(
        supabase.table("service").select("name").eq("id", created["service_id"]).single()
    )
    service_name = (sv_res.data or {}).get("name")

    cust_res = supabase_execute_with_retry(
        supabase.table("customer")
        .select("name,phone_e164")
        .eq("id", customer_id)
        .single()
    )
    cust_data = cust_res.data or {}
    customer_name = cust_data.get("name")
    customer_phone = cust_data.get("phone_e164")

    return {
        "appointment": {
            **created,
            "starts_at_local": _utc_to_local_naive_iso(biz_tz, created["starts_at"]),
            "ends_at_local": _utc_to_local_naive_iso(biz_tz, created["ends_at"]),
            "staff_name": staff_name,
            "service_name": service_name,
            "customer_name": customer_name,
            "customer_phone": customer_phone,
        }
    }