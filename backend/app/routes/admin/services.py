from fastapi import APIRouter, HTTPException, Path, Depends

from .deps import supabase, _cents_to_eur_str, _eur_to_cents, clean_uuid
from .models import ServiceCreate, ServiceUpdate
from .deps import require_business_id
from .supabase_utils import supabase_execute_with_retry

router = APIRouter()

# ==========================================================
# SERVICES
# ==========================================================

@router.get("/services")
def admin_list_services(business_id: str = Depends(require_business_id)):
    q = (
        supabase.table("service")
        .select("*")
        .eq("business_id", business_id)
        .eq("deleted", False)
        .order("price_cents")
    )
    res = supabase_execute_with_retry(q)

    rows = res.data or []
    for r in rows:
        r["price_eur"] = _cents_to_eur_str(r.get("price_cents"))
    return rows


@router.post("/services")
def admin_create_service(payload: ServiceCreate, business_id: str = Depends(require_business_id)):
    data = payload.model_dump()
    data["business_id"] = business_id  # ✅ força server-side

    # prioridade: price_eur -> price_cents
    if data.get("price_eur") is not None:
        try:
            data["price_cents"] = _eur_to_cents(data["price_eur"])
        except ValueError as e:
            raise HTTPException(400, str(e))
    elif data.get("price_cents") is None:
        data["price_cents"] = 0

    data.pop("price_eur", None)

    try:
        q = supabase.table("service").insert(data)
        res = supabase_execute_with_retry(q)
    except Exception as e:
        raise HTTPException(500, f"Supabase insert error (service): {e}")

    created = (res.data or [None])[0]
    if not created:
        raise HTTPException(500, "Falha ao criar serviço")

    created["price_eur"] = _cents_to_eur_str(created.get("price_cents"))
    return created

@router.post("/services/{service_id}/deactivate")
def admin_deactivate_service(
    service_id: str = Path(...),
    business_id: str = Depends(require_business_id),
):
    service_id = clean_uuid(service_id, "service_id")

    q_svc = (
        supabase.table("service")
        .select("id,business_id")
        .eq("id", service_id)
        .limit(1)
    )
    svc_res = supabase_execute_with_retry(q_svc)
    svc = (svc_res.data or [None])[0]

    if not svc or svc.get("business_id") != business_id:
        raise HTTPException(404, "Serviço não encontrado neste negócio")

    try:
        q_upd = supabase.table("service").update({"active": True}).eq("id", service_id)
        res = supabase_execute_with_retry(q_upd)
    except Exception as e:
        raise HTTPException(500, f"Supabase update error (service deactivate): {e}")

    updated = (res.data or [None])[0]
    if not updated:
        raise HTTPException(404, "Serviço não encontrado")

    updated["price_eur"] = _cents_to_eur_str(updated.get("price_cents"))
    return updated

@router.post("/services/{service_id}/delete")
def admin_delete_service(
    service_id: str = Path(...),
    business_id: str = Depends(require_business_id),
):
    service_id = clean_uuid(service_id, "service_id")

    q_svc = (
        supabase.table("service")
        .select("id,business_id")
        .eq("id", service_id)
        .limit(1)
    )
    svc_res = supabase_execute_with_retry(q_svc)
    svc = (svc_res.data or [None])[0]

    if not svc or svc.get("business_id") != business_id:
        raise HTTPException(404, "Serviço não encontrado neste negócio")

    try:
        q_upd = supabase.table("service").update({"deleted": True}).eq("id", service_id)
        res = supabase_execute_with_retry(q_upd)
    except Exception as e:
        raise HTTPException(500, f"Supabase update error (service delete): {e}")

    updated = (res.data or [None])[0]
    if not updated:
        raise HTTPException(404, "Serviço não encontrado")

    updated["price_eur"] = _cents_to_eur_str(updated.get("price_cents"))
    return updated

@router.patch("/services/{service_id}")
def admin_update_service(
    service_id: str = Path(...),
    payload: ServiceUpdate = ...,
    business_id: str = Depends(require_business_id),
):
    service_id = clean_uuid(service_id, "service_id")

    # ✅ valida ownership do service (com retry)
    q_svc = (
        supabase.table("service")
        .select("id,business_id")
        .eq("id", service_id)
        .limit(1)
    )
    svc_res = supabase_execute_with_retry(q_svc)
    svc = (svc_res.data or [None])[0]

    if not svc or svc.get("business_id") != business_id:
        raise HTTPException(404, "Serviço não encontrado neste negócio")

    data = payload.model_dump(exclude_none=True)

    # ✅ nada para atualizar
    if not data:
        raise HTTPException(400, "Nada para atualizar")

    # ✅ price_eur -> cents (se vier vazio, ignora)
    if "price_eur" in data:
        pe = data.get("price_eur")
        if pe is None or (isinstance(pe, str) and not pe.strip()):
            data.pop("price_eur", None)
        else:
            try:
                data["price_cents"] = _eur_to_cents(pe)
            except ValueError as e:
                raise HTTPException(400, str(e))
            data.pop("price_eur", None)

    # (opcional mas recomendado)
    if "duration_min" in data:
        try:
            if int(data["duration_min"]) <= 0:
                raise HTTPException(400, "duration_min tem de ser > 0")
        except ValueError:
            raise HTTPException(400, "duration_min inválido")

    if "buffer_min" in data and data["buffer_min"] is not None:
        try:
            if int(data["buffer_min"]) < 0:
                raise HTTPException(400, "buffer_min tem de ser >= 0")
        except ValueError:
            raise HTTPException(400, "buffer_min inválido")

    try:
        q_upd = supabase.table("service").update(data).eq("id", service_id)
        res = supabase_execute_with_retry(q_upd)
    except Exception as e:
        raise HTTPException(500, f"Supabase update error (service): {e}")

    updated = (res.data or [None])[0]
    if not updated:
        raise HTTPException(404, "Serviço não encontrado")

    updated["price_eur"] = _cents_to_eur_str(updated.get("price_cents"))
    return updated