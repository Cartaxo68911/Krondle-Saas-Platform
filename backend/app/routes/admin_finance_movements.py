from __future__ import annotations

from datetime import datetime, timezone, timedelta

from fastapi import APIRouter, Body, Depends, HTTPException, Path, Query

from app.services.datetime_utils import to_utc_z
from app.routes.admin.deps import require_business_id, supabase, _get_business_tz
from app.routes.admin.models import (
    FinanceMovementCreate,
    FinanceMovementOut,
    FinanceMovementsListOut,
    ProfitabilityPeriod,
)
from app.routes.admin.supabase_utils import supabase_execute_with_retry

router = APIRouter()

TABLE_NAME = "finance_movement"


def _parse_iso_datetime(value: str) -> datetime:
    try:
        normalized = value.replace("Z", "+00:00")
        dt = datetime.fromisoformat(normalized)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError as exc:
        raise HTTPException(400, "Data inválida.") from exc


def _normalize_db_row(row: dict) -> FinanceMovementOut:
    return FinanceMovementOut(
        id=row["id"],
        business_id=row["business_id"],
        type=row["type"],
        category=row["category"],
        description=row["description"],
        amount=round(float(row["amount"]), 2),
        date=row["date"],
        recurring=bool(row.get("recurring", False)),
        recurring_frequency=row.get("recurring_frequency"),
        recurring_interval=row.get("recurring_interval"),
        created_at=row.get("created_at"),
        updated_at=row.get("updated_at"),
    )


def _period_window_utc(biz_tz, period: ProfitabilityPeriod) -> tuple[str, str]:
    now_local = datetime.now(tz=biz_tz)
    end_local = now_local

    if period == "day":
        start_local = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    elif period == "week":
        start_local = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
        days_since_sunday = (start_local.weekday() + 1) % 7
        start_local = start_local - timedelta(days=days_since_sunday)
    else:
        start_local = now_local.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    start_utc = to_utc_z(start_local.astimezone(timezone.utc))
    end_utc = to_utc_z(end_local.astimezone(timezone.utc))
    return start_utc, end_utc


def _custom_window_utc(biz_tz, start_day: str, end_day: str) -> tuple[str, str]:
    try:
        start_local = datetime.fromisoformat(start_day).replace(
            hour=0, minute=0, second=0, microsecond=0, tzinfo=biz_tz
        )
        end_local = datetime.fromisoformat(end_day).replace(
            hour=23, minute=59, second=59, microsecond=999999, tzinfo=biz_tz
        )
    except ValueError as exc:
        raise HTTPException(400, "start_day/end_day inválidos. Usa YYYY-MM-DD.") from exc

    start_utc = to_utc_z(start_local.astimezone(timezone.utc))
    end_utc = to_utc_z(end_local.astimezone(timezone.utc))
    return start_utc, end_utc


@router.get("/finance/movements", response_model=FinanceMovementsListOut)
def list_admin_finance_movements(
    period: ProfitabilityPeriod = Query("month"),
    start_day: str | None = Query(None, description="YYYY-MM-DD"),
    end_day: str | None = Query(None, description="YYYY-MM-DD"),
    business_id: str = Depends(require_business_id),
) -> FinanceMovementsListOut:
    biz_tz = _get_business_tz(business_id)

    if start_day and end_day:
        start_utc, end_utc = _custom_window_utc(biz_tz, start_day, end_day)
    else:
        start_utc, end_utc = _period_window_utc(biz_tz, period)

    try:
        res = supabase_execute_with_retry(
            supabase.table(TABLE_NAME)
            .select(
                "id,business_id,type,category,description,amount,date,recurring,recurring_frequency,recurring_interval,created_at,updated_at"
            )
            .eq("business_id", business_id)
            .gte("date", start_utc)
            .lte("date", end_utc)
            .order("date", desc=True)
        )
    except Exception as exc:
        raise HTTPException(500, f"Supabase select error ({TABLE_NAME}): {exc}")

    items = [_normalize_db_row(row) for row in (res.data or [])]
    return FinanceMovementsListOut(period=period, items=items)


@router.post("/finance/movements", response_model=FinanceMovementOut, status_code=201)
def create_admin_finance_movement(
    payload: FinanceMovementCreate = Body(...),
    business_id: str = Depends(require_business_id),
) -> FinanceMovementOut:
    description = payload.description.strip()
    if not description:
        raise HTTPException(400, "Descrição é obrigatória.")

    movement_date = _parse_iso_datetime(payload.date)
    movement_date_utc = movement_date.astimezone(timezone.utc)
    now_utc = to_utc_z(datetime.now(timezone.utc))

    row = {
        "business_id": business_id,
        "type": payload.type,
        "category": payload.category,
        "description": description,
        "amount": round(float(payload.amount), 2),
        "date": to_utc_z(movement_date_utc),
        "recurring": bool(payload.recurring),
        "recurring_frequency": payload.recurring_frequency if payload.recurring else None,
        "recurring_interval": payload.recurring_interval if payload.recurring else None,
        "updated_at": now_utc,
    }

    try:
        insert_res = supabase_execute_with_retry(
            supabase.table(TABLE_NAME).insert(row)
        )
    except Exception as exc:
        raise HTTPException(500, f"Supabase insert error ({TABLE_NAME}): {exc}")

    insert_rows = insert_res.data or []
    created_min = insert_rows[0] if insert_rows else None

    if not created_min or not created_min.get("id"):
        raise HTTPException(500, "Falha a criar movimento financeiro.")

    created_id = created_min["id"]

    try:
        created_res = supabase_execute_with_retry(
            supabase.table(TABLE_NAME)
            .select(
                "id,business_id,type,category,description,amount,date,recurring,recurring_frequency,recurring_interval,created_at,updated_at"
            )
            .eq("id", created_id)
            .eq("business_id", business_id)
            .single()
        )
    except Exception as exc:
        raise HTTPException(500, f"Supabase select-after-insert error ({TABLE_NAME}): {exc}")

    created = created_res.data
    if not created:
        raise HTTPException(500, "Movimento criado mas não foi possível lê-lo de volta.")

    return _normalize_db_row(created)


@router.delete("/finance/movements/{movement_id}")
def delete_admin_finance_movement(
    movement_id: str = Path(...),
    business_id: str = Depends(require_business_id),
) -> dict[str, bool]:
    try:
        existing_res = supabase_execute_with_retry(
            supabase.table(TABLE_NAME)
            .select("id,business_id")
            .eq("id", movement_id)
            .eq("business_id", business_id)
            .maybe_single()
        )
    except Exception as exc:
        raise HTTPException(500, f"Supabase select error ({TABLE_NAME}): {exc}")

    if not existing_res.data:
        raise HTTPException(404, "Movimento não encontrado.")

    try:
        supabase_execute_with_retry(
            supabase.table(TABLE_NAME)
            .delete()
            .eq("id", movement_id)
            .eq("business_id", business_id)
        )
    except Exception as exc:
        raise HTTPException(500, f"Supabase delete error ({TABLE_NAME}): {exc}")

    return {"ok": True}