# app/config.py
from __future__ import annotations

from typing import Optional
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Geral
    ENV: str = "dev"

    # Supabase (runtime API)
    SUPABASE_URL: str
    SUPABASE_SECRET_KEY: Optional[str] = None
    SUPABASE_SERVICE_ROLE_KEY: Optional[str] = None
    SUPABASE_ANON_KEY: Optional[str] = None

    # Supabase (migrations - opcional)
    SUPABASE_DB_URL: Optional[str] = None

    # Meta / WhatsApp Cloud
    META_ACCESS_TOKEN: Optional[str] = None
    META_PHONE_ID: Optional[str] = None
    META_WABA_ID: Optional[str] = None
    WABA_VERIFY_TOKEN: Optional[str] = None
    META_PHONE_NUMBER: Optional[str] = None

    # OpenAI
    OPENAI_API_KEY: Optional[str] = None

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )


settings = Settings()
