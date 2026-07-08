# app/routes/admin/staff_services.py
from __future__ import annotations

from typing import Any, Dict, List

from fastapi import APIRouter, Body, Depends, HTTPException, Path

from .deps import require_business_id
from .deps import supabase, _require_business_staff_match, _require_business_service_match

router = APIRouter()


# ---------------------------------------------------------
# Helpers
# ---------------------------------------------------------
def _ensure_services_belong_to_business(business_id: str, service_ids: List[str]) -> None:
    # valida 1-a-1 via helper (simples e seguro)
    # se quiseres otimizar depois: bulk query + compare sizes
    for sid in service_ids:
        _require_business_service_match(business_id, sid)


# ---------------------------------------------------------
# GET /staff/{staff_id}/services
# (opcional: podes manter o que já tens no staff.py e não usar este)
# ---------------------------------------------------------
@router.get("/staff/{staff_id}/services")
def admin_list_services_for_staff(
    staff_id: str = Path(...),
    business_id: str = Depends(require_business_id),
):
    # garante que staff pertence ao business
    _require_business_staff_match(business_id, staff_id)

    ss_rows = (
        supabase.table("staff_service")
        .select("service_id")
        .eq("staff_id", staff_id)
        .execute()
        .data
        or []
    )
    service_ids = [r["service_id"] for r in ss_rows if r.get("service_id")]
    if not service_ids:
        return {"services": []}

    svc_rows = (
        supabase.table("service")
        .select("id,name,duration_min,buffer_min")
        .eq("business_id", business_id)
        .in_("id", service_ids)
        .order("name")
        .execute()
        .data
        or []
    )

    return {
        "services": [
            {
                "id": s["id"],
                "name": s.get("name") or "",
                "duration_min": int(s.get("duration_min") or 30),
                "buffer_min": s.get("buffer_min"),
            }
            for s in svc_rows
        ]
    }


# ---------------------------------------------------------
# PUT /staff/{staff_id}/services  (SET BULK)
# Body: {"service_ids":[...]}
# ---------------------------------------------------------
@router.put("/staff/{staff_id}/services")
def admin_set_services_for_staff(
    staff_id: str = Path(...),
    payload: Dict[str, Any] = Body(...),
    business_id: str = Depends(require_business_id),
):
    _require_business_staff_match(business_id, staff_id)

    service_ids_raw = payload.get("service_ids")
    if service_ids_raw is None:
        raise HTTPException(400, "Missing field: service_ids")
    if not isinstance(service_ids_raw, list):
        raise HTTPException(400, "service_ids must be an array")

    # normaliza + remove duplicados mantendo ordem
    seen = set()
    service_ids: List[str] = []
    for sid in service_ids_raw:
        if not isinstance(sid, str):
            raise HTTPException(400, "service_ids must contain only strings")
        if sid in seen:
            continue
        seen.add(sid)
        service_ids.append(sid)

    # valida que todos os services são deste business
    _ensure_services_belong_to_business(business_id, service_ids)

    # 1) delete todos do staff
    try:
        (
            supabase.table("staff_service")
            .delete()
            .eq("staff_id", staff_id)
            .execute()
        )
    except Exception as e:
        raise HTTPException(500, f"Supabase delete error (staff_service): {e}")

    # 2) insert novos
    if service_ids:
        rows = [{"staff_id": staff_id, "service_id": sid} for sid in service_ids]
        try:
            supabase.table("staff_service").insert(rows).execute()
        except Exception as e:
            raise HTTPException(500, f"Supabase insert error (staff_service): {e}")

    return {"ok": True, "staff_id": staff_id, "service_ids": service_ids}


# ---------------------------------------------------------
# POST /staff/{staff_id}/services/{service_id}  (ADD ONE)
# ---------------------------------------------------------
@router.post("/staff/{staff_id}/services/{service_id}")
def admin_add_service_to_staff(
    staff_id: str = Path(...),
    service_id: str = Path(...),
    business_id: str = Depends(require_business_id),
):
    _require_business_staff_match(business_id, staff_id)
    _require_business_service_match(business_id, service_id)

    try:
        # como tens PK (staff_id, service_id), isto falha se já existir.
        supabase.table("staff_service").insert({"staff_id": staff_id, "service_id": service_id}).execute()
    except Exception as e:
        # podes optar por 200 idempotente, mas por agora devolvemos erro claro
        raise HTTPException(409, f"Already linked or insert failed: {e}")

    return {"ok": True}


# ---------------------------------------------------------
# DELETE /staff/{staff_id}/services/{service_id} (REMOVE ONE)
# ---------------------------------------------------------
@router.delete("/staff/{staff_id}/services/{service_id}")
def admin_remove_service_from_staff(
    staff_id: str = Path(...),
    service_id: str = Path(...),
    business_id: str = Depends(require_business_id),
):
    _require_business_staff_match(business_id, staff_id)
    _require_business_service_match(business_id, service_id)

    try:
        (
            supabase.table("staff_service")
            .delete()
            .eq("staff_id", staff_id)
            .eq("service_id", service_id)
            .execute()
        )
    except Exception as e:
        raise HTTPException(500, f"Supabase delete error (staff_service): {e}")

    return {"ok": True}

# ---------------------------------------------------------
# GET /services/{service_id}/staff
# ---------------------------------------------------------
@router.get("/services/{service_id}/staff")
def admin_list_staff_for_service(
    service_id: str = Path(...),
    business_id: str = Depends(require_business_id),
):
    _require_business_service_match(business_id, service_id)

    ss_rows = (
        supabase.table("staff_service")
        .select("staff_id")
        .eq("service_id", service_id)
        .execute()
        .data
        or []
    )

    staff_ids = [r["staff_id"] for r in ss_rows if r.get("staff_id")]
    if not staff_ids:
        return {"staff": []}

    staff_rows = (
        supabase.table("staff")
        .select("id,name,active,avatar_path")
        .eq("business_id", business_id)
        .eq("active", True)
        .in_("id", staff_ids)
        .order("name")
        .execute()
        .data
        or []
    )

    return {
        "staff": [
            {
                "id": s["id"],
                "name": s.get("name") or "",
                "avatar_path": s.get("avatar_path"),
            }
            for s in staff_rows
        ]
    }