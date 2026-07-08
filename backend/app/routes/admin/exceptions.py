from datetime import datetime, timezone
from typing import Any, Dict, Optional

from fastapi import APIRouter, HTTPException, Path, Query, Depends

from app.services.datetime_utils import parse_day, parse_utc, to_utc_z
from .deps import require_business_id
from .deps import (
    clean_uuid,
    supabase,
    _first_row,
    _get_business_tz,
    _local_day_window_utc,
    _parse_local_naive_iso,
    _require_business_staff_match,
    _update_dict,
)
from .models import AvailabilityExceptionCreate, AvailabilityExceptionUpdate
from .supabase_utils import supabase_execute_with_retry

router = APIRouter()

BUSINESS_EXCEPTION_TYPES = {"holiday", "vacation", "maintenance"}
STAFF_EXCEPTION_TYPES = {"vacation", "impediment", "medical_leave"}


def _validate_exception_type_for_scope(exception_type: str, has_staff_scope: bool) -> None:
    allowed = STAFF_EXCEPTION_TYPES if has_staff_scope else BUSINESS_EXCEPTION_TYPES
    scope_label = "colaborador" if has_staff_scope else "estabelecimento"

    if exception_type not in allowed:
        allowed_list = ", ".join(sorted(allowed))
        raise HTTPException(
            400,
            f"Tipo de exceção inválido para {scope_label}. Permitidos: {allowed_list}"
        )


@router.get("/exceptions")
def admin_list_exceptions(
    target: str = Query("staff", description="business | staff"),
    staff_id: Optional[str] = Query(None),
    day: Optional[str] = Query(None, description="YYYY-MM-DD | today | tomorrow"),
    business_id: str = Depends(require_business_id),
):
    biz_tz = _get_business_tz(business_id)

    q = (
        supabase.table("availability_exception")
        .select("*")
        .eq("business_id", business_id)
        .order("starts_at", desc=True)
    )

    if target == "business":
        q = q.is_("staff_id", "null")
    elif target == "staff":
        if not staff_id:
            raise HTTPException(400, "staff_id é obrigatório quando target=staff")
        _require_business_staff_match(business_id, staff_id)
        q = q.eq("staff_id", staff_id)
    else:
        raise HTTPException(400, "target inválido (usa 'business' ou 'staff')")

    if day:
        target_day = parse_day(day)
        day_start_utc, day_end_utc = _local_day_window_utc(biz_tz, target_day)
        q = q.lt("starts_at", day_end_utc).gt("ends_at", day_start_utc)

    res = supabase_execute_with_retry(q)
    return res.data or []


@router.post("/exceptions")
def admin_create_exception(
    payload: AvailabilityExceptionCreate,
    business_id: str = Depends(require_business_id),
):
    if payload.staff_id:
        _require_business_staff_match(business_id, payload.staff_id)

    _validate_exception_type_for_scope(payload.type, has_staff_scope=bool(payload.staff_id))

    biz_tz = _get_business_tz(business_id)
    s_loc = _parse_local_naive_iso(payload.starts_at_local).replace(tzinfo=biz_tz)
    e_loc = _parse_local_naive_iso(payload.ends_at_local).replace(tzinfo=biz_tz)

    if e_loc <= s_loc:
        raise HTTPException(400, "ends_at deve ser > starts_at")
    
    today_local = datetime.now(biz_tz).date()
    if s_loc.date() < today_local:
        raise HTTPException(400, "Não é possível criar exceções em dias anteriores ao de hoje.")

    row = {
        "business_id": business_id,
        "staff_id": payload.staff_id,
        "starts_at": to_utc_z(s_loc.astimezone(timezone.utc)),
        "ends_at": to_utc_z(e_loc.astimezone(timezone.utc)),
        "reason": payload.reason,
        "type": payload.type,
    }

    overlap_q = (
        supabase.table("availability_exception")
        .select("id")
        .eq("business_id", business_id)
        .lt("starts_at", row["ends_at"])
        .gt("ends_at", row["starts_at"])
        .limit(1)
    )

    if payload.staff_id:
        overlap_q = overlap_q.eq("staff_id", payload.staff_id)
    else:
        overlap_q = overlap_q.is_("staff_id", "null")

    overlap_res = supabase_execute_with_retry(overlap_q)

    if overlap_res.data:
        raise HTTPException(400, "Já existe uma exceção que sobrepõe este período.")

    try:
        res = supabase_execute_with_retry(
            supabase.table("availability_exception").insert(row)
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Supabase insert error (availability_exception): {e}")

    created = _first_row(res)
    if not created:
        raise HTTPException(500, "Falha ao criar exceção (sem retorno)")
    return created


@router.patch("/exceptions/{ex_id}")
def admin_update_exception(
    ex_id: str = Path(...),
    payload: AvailabilityExceptionUpdate = ...,
    business_id: str = Depends(require_business_id),
):
    ex_id = clean_uuid(ex_id, "ex_id")

    ex_res = supabase_execute_with_retry(
        supabase.table("availability_exception")
        .select("*")
        .eq("id", ex_id)
        .single()
    )
    ex = ex_res.data

    if not ex or ex.get("business_id") != business_id:
        raise HTTPException(404, "Exceção não encontrada neste negócio")

    biz_tz = _get_business_tz(business_id)
    upd: Dict[str, Any] = _update_dict(payload)

    if "staff_id" in upd:
        raise HTTPException(400, "staff_id não pode ser alterado")
    
    if "type" in upd:
     _validate_exception_type_for_scope(upd["type"], has_staff_scope=bool(ex.get("staff_id")))

    if "starts_at_local" in upd:
        s_loc = _parse_local_naive_iso(upd.pop("starts_at_local")).replace(tzinfo=biz_tz)
        upd["starts_at"] = to_utc_z(s_loc.astimezone(timezone.utc))

    if "ends_at_local" in upd:
        e_loc = _parse_local_naive_iso(upd.pop("ends_at_local")).replace(tzinfo=biz_tz)
        upd["ends_at"] = to_utc_z(e_loc.astimezone(timezone.utc))

    if "starts_at" in upd or "ends_at" in upd:
        s = parse_utc(upd.get("starts_at", ex["starts_at"]))
        e = parse_utc(upd.get("ends_at", ex["ends_at"]))

        if e <= s:
            raise HTTPException(400, "ends_at deve ser > starts_at")

        today_local = datetime.now(biz_tz).date()
        if s.astimezone(biz_tz).date() < today_local:
            raise HTTPException(400, "Não é possível editar exceções para dias anteriores ao de hoje.")

        new_start = upd.get("starts_at", ex["starts_at"])
        new_end = upd.get("ends_at", ex["ends_at"])

        overlap_q = (
            supabase.table("availability_exception")
            .select("id")
            .eq("business_id", business_id)
            .neq("id", ex_id)
            .lt("starts_at", new_end)
            .gt("ends_at", new_start)
            .limit(1)
        )

        if ex.get("staff_id"):
            overlap_q = overlap_q.eq("staff_id", ex["staff_id"])
        else:
            overlap_q = overlap_q.is_("staff_id", "null")

        overlap_res = supabase_execute_with_retry(overlap_q)

        if overlap_res.data:
            raise HTTPException(400, "Já existe uma exceção que sobrepõe este período.")

    if not upd:
        return ex

    try:
        res = supabase_execute_with_retry(
            supabase.table("availability_exception").update(upd).eq("id", ex_id)
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Supabase update error (availability_exception): {e}")

    updated = _first_row(res)
    if not updated:
        raise HTTPException(404, "Exceção não encontrada")
    return updated


@router.delete("/exceptions/{ex_id}")
def admin_delete_exception(
    ex_id: str = Path(...),
    business_id: str = Depends(require_business_id),
):
    ex_id = clean_uuid(ex_id, "ex_id")

    ex_res = supabase_execute_with_retry(
        supabase.table("availability_exception")
        .select("id,business_id")
        .eq("id", ex_id)
        .single()
    )
    ex = ex_res.data

    if not ex or ex.get("business_id") != business_id:
        raise HTTPException(404, "Exceção não encontrada neste negócio")

    try:
        supabase_execute_with_retry(
            supabase.table("availability_exception")
            .delete()
            .eq("id", ex_id)
            .eq("business_id", business_id)
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Supabase delete error (availability_exception): {e}")

    return {"ok": True}