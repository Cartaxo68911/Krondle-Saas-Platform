# app/services/supabase.py
from __future__ import annotations

from typing import Optional

from supabase import Client, create_client
from supabase.client import ClientOptions  # ✅ este é o import recomendado na docs
from app.config import settings


def _pick_supabase_key() -> str:
    key: Optional[str] = (
        settings.SUPABASE_SERVICE_ROLE_KEY
        or getattr(settings, "SUPABASE_SECRET_KEY", None)
        or settings.SUPABASE_ANON_KEY
    )
    if not key:
        raise RuntimeError(
            "Missing SUPABASE_SERVICE_ROLE_KEY, SUPABASE_SECRET_KEY or SUPABASE_ANON_KEY in environment"
        )
    return key


# ✅ options tem de ser ClientOptions, NÃO dict
supabase: Client = create_client(
    settings.SUPABASE_URL,
    _pick_supabase_key(),
    options=ClientOptions(
        schema="public",
        postgrest_client_timeout=120,
        storage_client_timeout=20,
        function_client_timeout=5,
    ),
)
