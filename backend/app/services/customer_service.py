# app/services/customer_service.py
from __future__ import annotations

import logging
import re
from typing import Optional

from app.services.supabase import supabase

logger = logging.getLogger("krondle.customer")

_E164_RE = re.compile(r"^\+[1-9]\d{6,14}$")  # formato E.164 simples


def normalize_phone_e164(sender: str) -> str:
    s = (sender or "").strip()
    if not s:
        raise ValueError("sender vazio")

    phone = s if s.startswith("+") else f"+{s}"

    if not _E164_RE.match(phone):
        logger.warning("Telefone fora do padrão E.164: %r -> %r", sender, phone)

    return phone


def _find_customer_id(business_id: str, phone_e164: str) -> Optional[str]:
    """
    Procura customer por (business_id, phone_e164).
    NÃO usa .single() para evitar PGRST116 quando não há linhas.
    """
    res = (
        supabase.table("customer")
        .select("id")
        .eq("business_id", business_id)
        .eq("phone_e164", phone_e164)
        .limit(1)
        .execute()
    )
    rows = res.data or []
    if not rows:
        return None
    return rows[0].get("id")


def get_or_create_customer_id(
    business_id: str,
    sender_phone: str,
    name: Optional[str] = None,
) -> str:
    """
    Resolve (ou cria) customer por (business_id, phone_e164) e devolve o ID.

    Requer UNIQUE(business_id, phone_e164) na tabela customer.
    Compatível com versões do supabase-py onde .upsert() não suporta .select() chained.
    """
    phone_e164 = normalize_phone_e164(sender_phone)

    # 1) tentar obter
    existing_id = _find_customer_id(business_id, phone_e164)
    if existing_id:
        # opcional: atualizar nome se veio e se estiver vazio/diferente
        if name:
            try:
                supabase.table("customer").update(
                    {"name": name.strip()}
                ).eq("id", existing_id).execute()
            except Exception:
                logger.exception("Falha a atualizar nome do customer (não crítico)")
        return existing_id

    # 2) criar
    payload = {
        "business_id": business_id,
        "phone_e164": phone_e164,
    }
    if name:
        payload["name"] = name.strip()

    try:
        ins = supabase.table("customer").insert(payload).execute()
        # muitas versões devolvem a linha criada em ins.data
        created = (ins.data or [None])[0]
        if created and created.get("id"):
            return created["id"]
    except Exception:
        # corrida concorrente: outro worker pode ter criado entre o find e o insert
        logger.exception("Falha no insert customer (vamos tentar re-fetch)")

    # 3) re-fetch (para corrida concorrente / insert sem retorno)
    found_id = _find_customer_id(business_id, phone_e164)
    if not found_id:
        raise RuntimeError("Não foi possível resolver/criar customer")
    return found_id
