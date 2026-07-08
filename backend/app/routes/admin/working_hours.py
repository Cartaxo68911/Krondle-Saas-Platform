from __future__ import annotations

from datetime import time
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, HTTPException, Path, Depends, Query

from .deps import supabase, _require_business_staff_match, clean_uuid
from .deps import require_business_id
from .models import (
    BusinessWorkingHoursBulkSet,
    BusinessWorkingHoursRowDB,
    WorkingHoursBulkSet,
    WorkingHoursRowDB,
)
from .supabase_utils import supabase_execute_with_retry

router = APIRouter()


def _parse_hhmm(s: str) -> time:
    try:
        parts = s.strip().split(":")
        hh = int(parts[0])
        mm = int(parts[1])
        ss = int(parts[2]) if len(parts) > 2 else 0
        return time(hh, mm, ss)
    except Exception:
        raise HTTPException(400, f"Hora inválida: '{s}' (esperado HH:MM)")


def _ensure_end_after_start(start_time: str, end_time: str) -> None:
    st = _parse_hhmm(start_time)
    en = _parse_hhmm(end_time)
    if en <= st:
        raise HTTPException(400, "end_time tem de ser > start_time")


def _overlaps(a0: time, a1: time, b0: time, b1: time) -> bool:
    return a0 < b1 and b0 < a1


def _validate_no_overlaps(rows: List[Dict[str, Any]]) -> None:
    by_day: Dict[int, List[Tuple[time, time]]] = {}

    for r in rows:
        wd = int(r["weekday"])
        st = _parse_hhmm(r["start_time"])
        en = _parse_hhmm(r["end_time"])
        by_day.setdefault(wd, []).append((st, en))

    for wd, spans in by_day.items():
        spans_sorted = sorted(spans, key=lambda x: x[0])
        for i in range(1, len(spans_sorted)):
            prev = spans_sorted[i - 1]
            cur = spans_sorted[i]
            if _overlaps(prev[0], prev[1], cur[0], cur[1]):
                raise HTTPException(
                    400,
                    f"Overlaps em weekday={wd}: {prev[0]}-{prev[1]} com {cur[0]}-{cur[1]}",
                )


def _load_business_working_hours(business_id: str) -> List[Dict[str, Any]]:
    try:
        res = supabase_execute_with_retry(
            supabase.table("business_working_hours")
            .select("*")
            .eq("business_id", business_id)
            .order("weekday")
            .order("start_time")
        )
        return res.data or []
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Supabase read error (business_working_hours): {e}")


def _validate_staff_rows_within_business_hours(
    business_rows: List[Dict[str, Any]],
    staff_rows: List[Dict[str, Any]],
) -> None:
    by_day: Dict[int, List[Tuple[time, time]]] = {}

    for r in business_rows:
        wd = int(r["weekday"])
        st = _parse_hhmm(r["start_time"])
        en = _parse_hhmm(r["end_time"])
        by_day.setdefault(wd, []).append((st, en))

    for spans in by_day.values():
        spans.sort(key=lambda x: x[0])

    for r in staff_rows:
        wd = int(r["weekday"])
        st = _parse_hhmm(r["start_time"])
        en = _parse_hhmm(r["end_time"])

        allowed_spans = by_day.get(wd, [])
        if not allowed_spans:
            raise HTTPException(
                400,
                f"O estabelecimento não tem horário definido para weekday={wd}.",
            )

        fits_inside = any(st >= a and en <= b for (a, b) in allowed_spans)
        if not fits_inside:
            raise HTTPException(
                400,
                f"O horário do colaborador em weekday={wd} ({r['start_time']}-{r['end_time']}) "
                f"está fora do horário do estabelecimento.",
            )


@router.get("/business-working-hours")
def admin_list_business_working_hours(
    business_id: str = Depends(require_business_id),
):
    try:
        res = supabase_execute_with_retry(
            supabase.table("business_working_hours")
            .select("*")
            .eq("business_id", business_id)
            .order("weekday")
            .order("start_time")
        )
        return res.data or []
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Supabase read error (business_working_hours): {e}")


@router.post("/business-working-hours/set")
def admin_set_business_working_hours_bulk(
    payload: BusinessWorkingHoursBulkSet,
    business_id: str = Depends(require_business_id),
):
    rows: List[Dict[str, Any]] = []

    for r in payload.rows:
        _ensure_end_after_start(r.start_time, r.end_time)

        row = BusinessWorkingHoursRowDB(
            business_id=business_id,
            weekday=r.weekday,
            start_time=r.start_time,
            end_time=r.end_time,
        ).model_dump()

        rows.append(row)

    _validate_no_overlaps(rows)

    try:
        supabase_execute_with_retry(
            supabase.table("business_working_hours")
            .delete()
            .eq("business_id", business_id)
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Supabase delete error (business_working_hours): {e}")

    if not rows:
        return {"ok": True, "inserted": 0}

    try:
        res = supabase_execute_with_retry(
            supabase.table("business_working_hours").insert(rows)
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Supabase insert error (business_working_hours bulk): {e}")

    return {"ok": True, "inserted": len(res.data or [])}


@router.get("/working-hours")
def admin_list_working_hours(
    staff_id: Optional[str] = Query(None),
    business_id: str = Depends(require_business_id),
):
    q = (
        supabase.table("working_hours")
        .select("*")
        .eq("business_id", business_id)
        .order("weekday")
        .order("start_time")
    )

    if staff_id:
        _require_business_staff_match(business_id, staff_id)
        q = q.eq("staff_id", staff_id)

    res = supabase_execute_with_retry(q)
    return res.data or []


@router.post("/working-hours/set")
def admin_set_working_hours_bulk(
    payload: WorkingHoursBulkSet,
    business_id: str = Depends(require_business_id),
):
    _require_business_staff_match(business_id, payload.staff_id)

    rows: List[Dict[str, Any]] = []
    for r in payload.rows:
        _ensure_end_after_start(r.start_time, r.end_time)

        row = WorkingHoursRowDB(
            business_id=business_id,
            staff_id=payload.staff_id,
            weekday=r.weekday,
            start_time=r.start_time,
            end_time=r.end_time,
        ).model_dump()

        rows.append(row)

    _validate_no_overlaps(rows)

    business_rows = _load_business_working_hours(business_id)
    _validate_staff_rows_within_business_hours(business_rows, rows)

    try:
        supabase_execute_with_retry(
            supabase.table("working_hours")
            .delete()
            .eq("business_id", business_id)
            .eq("staff_id", payload.staff_id)
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Supabase delete error (working_hours): {e}")

    if not rows:
        return {"ok": True, "inserted": 0}

    try:
        res = supabase_execute_with_retry(
            supabase.table("working_hours").insert(rows)
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Supabase insert error (working_hours bulk): {e}")

    return {"ok": True, "inserted": len(res.data or [])}


@router.delete("/working-hours/{wh_id}")
def admin_delete_working_hours(
    wh_id: str = Path(...),
    business_id: str = Depends(require_business_id),
):
    wh_id = clean_uuid(wh_id, "wh_id")

    try:
        supabase_execute_with_retry(
            supabase.table("working_hours")
            .delete()
            .eq("id", wh_id)
            .eq("business_id", business_id)
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Supabase delete error (working_hours): {e}")

    return {"ok": True}