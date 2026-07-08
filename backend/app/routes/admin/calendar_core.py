# app/routes/admin/calendar_core.py
from __future__ import annotations

from collections import defaultdict
from datetime import datetime, time, timedelta
from typing import Any, Dict, List, Optional, Tuple

from app.services.availability import generate_slots_for_day, iso
from app.services.datetime_utils import parse_day, parse_utc
from .supabase_utils import supabase_execute_with_retry

from .deps import (
    supabase,
    _get_business_tz,
    _local_day_window_utc,
    _require_business_service_match,
    _require_business_staff_match,
    _utc_to_local_naive_iso,
)


def build_calendar_days(
    *,
    business_id: str,
    start_day: str,
    num_days: int = 7,
    staff_id: Optional[str] = None,
    include_slots_for_service: Optional[str] = None,
    mode: str = "full",  # "full" | "events"
) -> Dict[str, Any]:
    """
    Retorna SEMPRE o mesmo shape:
      {"days":[{"date":"YYYY-MM-DD","data":{"date","business_id","timezone","staff":[...]}}]}

    mode="events": só appointments (+ service_name) e staff list.
      - working_spans: []
      - free_slots: []
    mode="full": inclui working_spans e (se include_slots_for_service) free_slots.
    """
    mode = (mode or "full").lower().strip()
    events_only = mode in {"events", "appointments", "appts"}

    start = parse_day(start_day)
    days = [start + timedelta(days=i) for i in range(num_days)]
    biz_tz = _get_business_tz(business_id)

    if staff_id:
        _require_business_staff_match(business_id, staff_id)


    # 1) Staff (1 query)
    q_staff = (
        supabase.table("staff")
        .select("id,name,color_hex")
        .eq("business_id", business_id)
        .eq("active", True)
        .order("name")
    )
    if staff_id:
        q_staff = q_staff.eq("id", staff_id)

    staff_res = supabase_execute_with_retry(q_staff)
    staff_list = staff_res.data or []
    staff_ids = [s["id"] for s in staff_list if s.get("id")]

    # Se não há staff, devolve estrutura vazia mas consistente
    if not staff_ids:
        result = []
        for d in days:
            date_key = d.isoformat()
            result.append(
                {
                    "date": date_key,
                    "data": {
                        "date": date_key,
                        "business_id": business_id,
                        "timezone": str(biz_tz),
                        "staff": [],
                    },
                }
            )
        return {"days": result}

    # 2) Service (optional) — só para slots
    service = None
    if (not events_only) and include_slots_for_service:
        # include_slots_for_service é service_id
        service = _require_business_service_match(business_id, include_slots_for_service)

    # 3) Working hours (bulk) — só no full
    wh_by_staff_weekday: Dict[str, Dict[int, List[Tuple[time, time]]]] = defaultdict(lambda: defaultdict(list))
    if not events_only:
        wh_res = supabase_execute_with_retry(
            supabase.table("working_hours")
            .select("staff_id,weekday,start_time,end_time")
            .eq("business_id", business_id)
            .in_("staff_id", staff_ids)
        )
        wh_rows = wh_res.data or []

        for w in wh_rows:
            try:
                wd = int(w["weekday"])
                stt = time.fromisoformat(w["start_time"])
                endt = time.fromisoformat(w["end_time"])
                wh_by_staff_weekday[w["staff_id"]][wd].append((stt, endt))
            except Exception:
                continue

    # 4) Week window UTC
    week_start_utc, _ = _local_day_window_utc(biz_tz, days[0])
    week_end_start_utc, _ = _local_day_window_utc(biz_tz, days[-1] + timedelta(days=1))

    # 5) Appointments (1 query bulk)
    appt_res = supabase_execute_with_retry(
        supabase.table("appointment")
        .select("id,business_id,staff_id,service_id,customer_id,starts_at,ends_at,status,created_at,updated_at")
        .eq("business_id", business_id)
        .in_("staff_id", staff_ids)
        .neq("status", "cancelled")
        .lt("starts_at", week_end_start_utc)
        .gt("ends_at", week_start_utc)
        .order("starts_at")
    )
    appt_rows = appt_res.data or []

    # 6) service_name map (1 query bulk)
    service_ids = sorted({a.get("service_id") for a in appt_rows if a.get("service_id")})
    service_name_by_id: Dict[str, Optional[str]] = {}
    if service_ids:
        svc_res = supabase_execute_with_retry(
            supabase.table("service")
            .select("id,name")
            .eq("business_id", business_id)
            .in_("id", service_ids)
        )
        svc_rows = svc_res.data or []
        service_name_by_id = {r["id"]: r.get("name") for r in svc_rows}

    # 6b) customer map (1 query bulk) — nome + telefone
    customer_ids = sorted({a.get("customer_id") for a in appt_rows if a.get("customer_id")})
    customer_by_id: Dict[str, Dict[str, Any]] = {}
    if customer_ids:
        cust_res = supabase_execute_with_retry(
            supabase.table("customer")
            .select("id,phone_e164,name")
            .in_("id", customer_ids)
        )
        cust_rows = cust_res.data or []
        customer_by_id = {r["id"]: r for r in cust_rows}

    # 7) appts por (day, staff) — dia calculado na TZ do business
    appts_by_day_staff: Dict[str, Dict[str, List[Dict[str, Any]]]] = defaultdict(lambda: defaultdict(list))

    for a in appt_rows:
        starts_local = _utc_to_local_naive_iso(biz_tz, a["starts_at"])
        ends_local = _utc_to_local_naive_iso(biz_tz, a["ends_at"])
        day_key = starts_local[:10]  # YYYY-MM-DD

        cust = customer_by_id.get(a.get("customer_id") or "")

        appts_by_day_staff[day_key][a["staff_id"]].append(
            {
                **a,
                "service_name": service_name_by_id.get(a.get("service_id")),
                "customer_name": (cust or {}).get("name"),
                "customer_phone": (cust or {}).get("phone_e164"),
                "starts_at_local": starts_local,
                "ends_at_local": ends_local,
            }
        )

    # 8) Exceptions bulk — sempre que full mode
    ex_by_day_staff: Dict[str, Dict[str, List[Dict[str, Any]]]] = defaultdict(lambda: defaultdict(list))

    if not events_only:
        ex_res = supabase_execute_with_retry(
            supabase.table("availability_exception")
            .select("id,staff_id,starts_at,ends_at,reason,type")
            .eq("business_id", business_id)
            .in_("staff_id", staff_ids)
            .lt("starts_at", week_end_start_utc)
            .gt("ends_at", week_start_utc)
        )
        ex_rows = ex_res.data or []

        for ex in ex_rows:
            s_local = parse_utc(ex["starts_at"]).astimezone(biz_tz).replace(tzinfo=None)
            e_local = parse_utc(ex["ends_at"]).astimezone(biz_tz).replace(tzinfo=None)
            day_key = s_local.date().isoformat()

            ex_by_day_staff[day_key][ex["staff_id"]].append(
                {
                    "id": ex["id"],
                    "starts_at_local": s_local.isoformat(),
                    "ends_at_local": e_local.isoformat(),
                    "reason": ex.get("reason"),
                    "type": ex.get("type", "block"),
                    "start_dt": s_local,  # para usar nos slots
                    "end_dt": e_local,
                }
            )

    # 9) Response final (mesmo shape sempre)
    result = []
    for d in days:
        date_key = d.isoformat()
        wd = d.weekday()

        staff_out = []
        for st in staff_list:
            spans: List[Tuple[time, time]] = []
            if not events_only:
                spans = sorted(wh_by_staff_weekday[st["id"]].get(wd, []), key=lambda x: x[0])

            appts_fmt = appts_by_day_staff[date_key].get(st["id"], [])

            free_slots: List[Dict[str, str]] = []
            if (not events_only) and (service is not None) and spans:
                blocks: List[Tuple[datetime, datetime]] = []

                # appointments blocks
                for a in appts_fmt:
                    blocks.append(
                        (
                            datetime.fromisoformat(a["starts_at_local"]),
                            datetime.fromisoformat(a["ends_at_local"]),
                        )
                    )

                # exceptions blocks
                for ex in ex_by_day_staff[date_key].get(st["id"], []):
                    blocks.append((ex["start_dt"], ex["end_dt"]))

                slots = generate_slots_for_day(
                    business_day=d,
                    working_spans=spans,
                    duration_min=int(service.get("duration_min", 30)),
                    buffer_min=int(service.get("buffer_min", 0)),
                    blocks=blocks,
                )
                free_slots = [{"start": iso(s0), "end": iso(s1)} for (s0, s1) in slots]

            staff_out.append(
                {
                    "staff_id": st["id"],
                    "staff_name": st.get("name"),
                    "color_hex": st.get("color_hex"),
                    "working_spans": [{"start": s.isoformat(), "end": e.isoformat()} for (s, e) in spans],
                    "appointments": appts_fmt,
                    "exceptions": [
                        {
                            "id": ex["id"],
                            "starts_at_local": ex["starts_at_local"],
                            "ends_at_local": ex["ends_at_local"],
                            "reason": ex.get("reason"),
                            "type": ex.get("type"),
                        }
                        for ex in ex_by_day_staff[date_key].get(st["id"], [])
                    ],
                    "free_slots": free_slots,
                }
            )

        result.append(
            {
                "date": date_key,
                "data": {
                    "date": date_key,
                    "business_id": business_id,
                    "timezone": str(biz_tz),
                    "staff": staff_out,
                },
            }
        )

    return {"days": result}