from fastapi import APIRouter, HTTPException, Path, Depends, UploadFile, File
from datetime import datetime, timezone
import time
import os
import tempfile

from .deps import supabase, _first_row, _update_dict, clean_uuid
from .models import StaffCreateIn, StaffCreateDB, StaffUpdate
from .deps import require_business_id
from .supabase_utils import supabase_execute_with_retry

router = APIRouter()
AVATAR_BUCKET = "staff-avatars"
ALLOWED_AVATAR_TYPES = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}
MAX_AVATAR_BYTES = 5 * 1024 * 1024

def _get_staff_or_404(business_id: str, staff_id: str):
    st = (
        supabase.table("staff")
        .select("id,business_id,name,active,avatar_path")
        .eq("id", staff_id)
        .single()
        .execute()
        .data
    )

    if not st or st.get("business_id") != business_id:
        raise HTTPException(404, "Staff não encontrado neste negócio")

    return st

def _remove_storage_object(path: str | None) -> None:
    if not path:
        return

    try:
        supabase.storage.from_(AVATAR_BUCKET).remove([path])
    except Exception as e:
        print(f"[staff avatar] failed to remove old object '{path}': {e}")


def _normalize_color_hex(value: str | None) -> str | None:
    if value is None:
        return None

    s = value.strip().lower()
    if not s:
        return None

    return s


def _staff_has_future_appointments(business_id: str, staff_id: str) -> bool:
    now_iso = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

    rows = (
        supabase_execute_with_retry(
            supabase.table("appointment")
            .select("id")
            .eq("business_id", business_id)
            .eq("staff_id", staff_id)
            .eq("status", "confirmed")
            .gt("starts_at", now_iso)
            .limit(1)
        ).data
        or []
    )

    return len(rows) > 0


def _ensure_staff_color_available(
    business_id: str,
    color_hex: str | None,
    exclude_staff_id: str | None = None,
) -> None:
    if not color_hex:
        return

    query = (
        supabase.table("staff")
        .select("id,name,color_hex")
        .eq("business_id", business_id)
        .eq("color_hex", color_hex)
    )

    if exclude_staff_id:
        query = query.neq("id", exclude_staff_id)

    res = supabase_execute_with_retry(query.limit(1))
    existing = res.data or []

    if existing:
        raise HTTPException(409, "Esta cor já está atribuída a outro membro do staff")


def _ensure_staff_unique_fields(
    business_id: str,
    *,
    name: str | None = None,
    email: str | None = None,
    phone_e164: str | None = None,
    exclude_staff_id: str | None = None,
) -> None:
    checks = [
        ("name", name, "Já foi criado um colaborador com esse nome"),
        ("email", email, "Já foi criado um colaborador com esse email"),
        ("phone_e164", phone_e164, "Já foi criado um colaborador com esse telefone"),
    ]

    for field, raw_value, message in checks:
        if raw_value is None:
            continue

        value = raw_value.strip()
        if not value:
            continue

        query = (
            supabase.table("staff")
            .select("id")
            .eq("business_id", business_id)
            .eq(field, value)
        )

        if exclude_staff_id:
            query = query.neq("id", exclude_staff_id)

        res = supabase_execute_with_retry(query.limit(1))
        rows = res.data or []

        if rows:
            raise HTTPException(409, message)


@router.get("/staff")
def admin_list_staff(business_id: str = Depends(require_business_id)):
    res = supabase_execute_with_retry(
        supabase.table("staff")
        .select("*")
        .eq("business_id", business_id)
        .eq("deleted", False)
        .order("name")
    )
    return res.data or []


@router.post("/staff")
def admin_create_staff(payload: StaffCreateIn, business_id: str = Depends(require_business_id)):
    data = StaffCreateDB(**payload.model_dump(), business_id=business_id).model_dump()

    data["color_hex"] = _normalize_color_hex(data.get("color_hex"))

    _ensure_staff_color_available(business_id, data.get("color_hex"))
    _ensure_staff_unique_fields(
        business_id,
        name=data.get("name"),
        email=data.get("email"),
        phone_e164=data.get("phone_e164"),
    )

    try:
        res = supabase_execute_with_retry(
            supabase.table("staff").insert(data)
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Supabase insert error (staff): {e}")

    created = _first_row(res)
    if not created:
        raise HTTPException(500, "Falha ao criar staff (sem retorno)")
    return created

@router.post("/staff/{staff_id}/delete")
def admin_delete_staff(
    staff_id: str = Path(...),
    business_id: str = Depends(require_business_id),
):
    staff_id = clean_uuid(staff_id, "staff_id")

    st = (
        supabase.table("staff")
        .select("id,business_id,name,active,deleted")
        .eq("id", staff_id)
        .single()
        .execute()
        .data
    )
    if not st or st.get("business_id") != business_id:
        raise HTTPException(404, "Staff não encontrado neste negócio")

    if _staff_has_future_appointments(business_id, staff_id):
        raise HTTPException(409, f'"{st.get("name", "Este colaborador")}" ainda tem marcações futuras')

    try:
        res = (
            supabase.table("staff")
            .update({"deleted": True, "active": False})
            .eq("id", staff_id)
            .execute()
        )
    except Exception as e:
        raise HTTPException(500, f"Supabase update error (staff delete): {e}")

    updated = _first_row(res)
    if not updated:
        raise HTTPException(404, "Staff não encontrado")

    return updated


@router.post("/staff/{staff_id}/deactivate")
def admin_deactivate_staff(
    staff_id: str = Path(...),
    business_id: str = Depends(require_business_id),
):
    staff_id = clean_uuid(staff_id, "staff_id")

    st_res = supabase_execute_with_retry(
        supabase.table("staff")
        .select("id,business_id,name,active")
        .eq("id", staff_id)
        .single()
    )
    st = st_res.data

    if not st or st.get("business_id") != business_id:
        raise HTTPException(404, "Staff não encontrado neste negócio")

    if _staff_has_future_appointments(business_id, staff_id):
        raise HTTPException(409, f'"{st.get("name", "Este colaborador")}" ainda tem marcações futuras')

    try:
        res = supabase_execute_with_retry(
            supabase.table("staff")
            .update({"active": False})
            .eq("id", staff_id)
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Supabase update error (staff deactivate): {e}")

    updated = _first_row(res)
    if not updated:
        raise HTTPException(404, "Staff não encontrado")

    return updated

@router.post("/staff/{staff_id}/avatar")
async def admin_upload_staff_avatar(
    staff_id: str = Path(...),
    file: UploadFile = File(...),
    business_id: str = Depends(require_business_id),
):
    staff_id = clean_uuid(staff_id, "staff_id")
    st = _get_staff_or_404(business_id, staff_id)

    if not file.content_type or file.content_type not in ALLOWED_AVATAR_TYPES:
        raise HTTPException(400, "Formato inválido. Usa JPG, PNG ou WEBP.")

    raw = await file.read()
    if not raw:
        raise HTTPException(400, "Ficheiro vazio.")

    if len(raw) > MAX_AVATAR_BYTES:
        raise HTTPException(400, "A imagem excede o limite de 5MB.")

    ext = ALLOWED_AVATAR_TYPES[file.content_type]
    storage_path = f"{business_id}/{staff_id}/avatar-{int(time.time())}.{ext}"
    old_path = st.get("avatar_path")

    tmp_path = None

    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=f".{ext}") as tmp:
            tmp.write(raw)
            tmp_path = tmp.name

        with open(tmp_path, "rb") as f:
            supabase.storage.from_(AVATAR_BUCKET).upload(
                path=storage_path,
                file=f,
                file_options={
                    "cache-control": "3600",
                    "upsert": "false",
                    "content-type": file.content_type,
                },
            )
    except Exception as e:
        raise HTTPException(500, f"Falha no upload da foto: {e}")
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except Exception:
                pass

    try:
        res = (
            supabase.table("staff")
            .update({"avatar_path": storage_path})
            .eq("id", staff_id)
            .execute()
        )
    except Exception as e:
        _remove_storage_object(storage_path)
        raise HTTPException(500, f"Falha ao guardar avatar_path no staff: {e}")

    updated = _first_row(res)
    if not updated:
        _remove_storage_object(storage_path)
        raise HTTPException(500, "Falha ao atualizar staff com avatar.")

    if old_path and old_path != storage_path:
        _remove_storage_object(old_path)

    return updated

@router.patch("/staff/{staff_id}")
def admin_update_staff(
    staff_id: str = Path(...),
    payload: StaffUpdate = ...,
    business_id: str = Depends(require_business_id),
):
    staff_id = clean_uuid(staff_id, "staff_id")

    st_res = supabase_execute_with_retry(
        supabase.table("staff")
        .select("id,business_id,color_hex")
        .eq("id", staff_id)
        .single()
    )
    st = st_res.data

    if not st or st.get("business_id") != business_id:
        raise HTTPException(404, "Staff não encontrado neste negócio")

    upd = _update_dict(payload)
    if not upd:
        raise HTTPException(400, "Nada para atualizar")

    if "color_hex" in upd:
        upd["color_hex"] = _normalize_color_hex(upd.get("color_hex"))
        _ensure_staff_color_available(
            business_id=business_id,
            color_hex=upd.get("color_hex"),
            exclude_staff_id=staff_id,
        )

    _ensure_staff_unique_fields(
        business_id=business_id,
        name=upd.get("name"),
        email=upd.get("email"),
        phone_e164=upd.get("phone_e164"),
        exclude_staff_id=staff_id,
    )

    try:
        res = supabase_execute_with_retry(
            supabase.table("staff").update(upd).eq("id", staff_id)
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Supabase update error (staff): {e}")

    updated = _first_row(res)
    if not updated:
        raise HTTPException(404, "Staff não encontrado")
    return updated

@router.delete("/staff/{staff_id}/avatar")
def admin_delete_staff_avatar(
    staff_id: str = Path(...),
    business_id: str = Depends(require_business_id),
):
    staff_id = clean_uuid(staff_id, "staff_id")
    st = _get_staff_or_404(business_id, staff_id)

    old_path = st.get("avatar_path")

    try:
        res = (
            supabase.table("staff")
            .update({"avatar_path": None})
            .eq("id", staff_id)
            .execute()
        )
    except Exception as e:
        raise HTTPException(500, f"Falha ao limpar avatar_path do staff: {e}")

    updated = _first_row(res)
    if not updated:
        raise HTTPException(500, "Falha ao atualizar staff.")

    if old_path:
        _remove_storage_object(old_path)

    return updated