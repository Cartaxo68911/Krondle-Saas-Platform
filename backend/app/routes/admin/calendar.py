# app/routes/admin/calendar.py
from __future__ import annotations

from typing import Optional
from fastapi import APIRouter, Query, Depends

from app.services.datetime_utils import parse_day
from .calendar_core import build_calendar_days
from .deps import require_business_id
from .deps import _require_business_staff_match


router = APIRouter()


@router.get("/calendar/week")
def calendar_week(
    start_day: str = Query(..., description="YYYY-MM-DD | today"),
    staff_id: Optional[str] = Query(None),
    include_slots_for_service: Optional[str] = Query(None),
    mode: str = Query("full", description="full | events"),
    num_days: int = Query(7, ge=1, le=42),
    business_id: str = Depends(require_business_id),  
):
    start = parse_day(start_day).isoformat()

    if staff_id:
        _require_business_staff_match(business_id, staff_id)


    return build_calendar_days(
        business_id=business_id,  # ✅ server-side
        start_day=start,
        num_days=num_days,
        staff_id=staff_id,
        include_slots_for_service=include_slots_for_service,
        mode=mode,
    )


@router.get("/calendar/day")
def calendar_day(
    day: str = Query(..., description="YYYY-MM-DD | today | tomorrow"),
    staff_id: Optional[str] = Query(None),
    include_slots_for_service: Optional[str] = Query(None),
    mode: str = Query("full", description="full | events"),
    business_id: str = Depends(require_business_id),  
):
    target = parse_day(day).isoformat()

    if staff_id:
        _require_business_staff_match(business_id, staff_id)


    res = build_calendar_days(
        business_id=business_id,  # ✅ server-side
        start_day=target,
        num_days=1,
        staff_id=staff_id,
        include_slots_for_service=include_slots_for_service,
        mode=mode,
    )

    return res["days"][0]["data"]
