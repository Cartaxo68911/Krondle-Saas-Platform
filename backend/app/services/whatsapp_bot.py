# app/services/whatsapp_bot.py
from __future__ import annotations

import json
import os
import re
import unicodedata
from dataclasses import dataclass
from datetime import datetime, timedelta
from math import ceil
from typing import Any, Dict, List, Optional
import logging

from openai import AsyncOpenAI
from zoneinfo import ZoneInfo

from app.services.booking_service import BookingRequest, create_booking_from_request
from app.services.supabase import supabase
from app.services.customer_service import get_or_create_customer_id

logger = logging.getLogger("krondle.whatsapp_bot")

# =======================
# Configuração básica
# =======================

client = AsyncOpenAI()

DEFAULT_BUSINESS_ID = os.getenv(
    "WHATSAPP_DEFAULT_BUSINESS_ID",
    "ffc2d6dc-ca0b-4f95-96ef-cf7d58f278e8",
)

# memória RAM (dev). Mais tarde Redis.
CONVERSATIONS: Dict[str, List[Dict[str, str]]] = {}

# sugestão pendente de horário (para aceitar com "sim"/hora/👍)
PENDING_SUGGESTIONS: Dict[str, Dict[str, str]] = {}

# booking json no fim da resposta do modelo
BOOKING_RE = re.compile(r"BOOKING_JSON:\s*(\{.*?\})\s*$", re.DOTALL)

# regex para capturar a hora sugerida numa frase: "às 12:30"
SUGGESTION_TIME_RE = re.compile(r"(?:\b|^)às?\s*(\d{1,2}:\d{2})(?:\b|$)")

MAX_TURNS = int(os.getenv("WHATSAPP_MAX_TURNS", "5"))
SESSION_TTL_MIN = int(os.getenv("WHATSAPP_SESSION_TTL_MIN", "10"))

CONVO_META: Dict[str, Dict[str, Any]] = {}  # { sender: {count:int, last_at:datetime} }


_PT_WEEKDAYS = [
    "segunda-feira", "terça-feira", "quarta-feira",
    "quinta-feira", "sexta-feira", "sábado", "domingo"
]


# =======================
# Prompt externa
# =======================

def _load_prompt_from_file() -> str:
    default_path = os.path.join(
        os.path.dirname(__file__),
        "..",
        "prompts",
        "krondle_assistant_promptV3.txt",
    )
    env_path = os.getenv("KRONDLE_PROMPT_PATH", default_path)

    try:
        with open(env_path, "r", encoding="utf-8") as f:
            return f.read()
    except Exception as e:
        print("⚠️ ERRO A LER PROMPT EXTERNA:", e)
        return "You are a helpful assistant."


# =======================
# Helpers texto / intenção
# =======================

YES_WORDS = [
    r"sim", r"s", r"ok(?:ay)?", r"okk", r"certo", r"confirmo", r"confirmar",
    r"pode\s*ser", r"pode", r"perfeito", r"combinado", r"bora", r"vamos",
    r"est[áa]\s*o?t[ií]mo", r"est[áa]\s*bom", r"fixe", r"siga", r"yes", r"yeah", r"yep"
]
YES_RE = re.compile(r"(?:\b|^)(" + "|".join(YES_WORDS) + r")(?:\b|$)")


def _strip_accents(s: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFD", s)
        if unicodedata.category(c) != "Mn"
    )


def _looks_like_yes(msg: str, pending: Optional[Dict[str, str]] = None) -> bool:
    """
    True se:
      - contém termo positivo
      - ou repete a hora sugerida
      - ou é 👍
    """
    if not msg:
        return False

    m0 = msg.strip()
    if m0 == "👍":
        return True

    m = _strip_accents(m0.lower())

    if YES_RE.search(m):
        return True

    if pending:
        tm = SUGGESTION_TIME_RE.search(m)
        if tm:
            said = tm.group(1)
            hh, mm = said.split(":")
            said_norm = f"{int(hh):02d}:{int(mm):02d}"
            if said_norm == (pending.get("time_str") or ""):
                return True

    return False


def _is_greeting(msg: str) -> bool:
    m = (msg or "").strip().lower()
    if len(m.split()) > 5:
        return False

    greet_words = ["olá", "ola", "boas", "bom dia", "boa tarde", "boa noite", "tudo bem", "tudo bom"]
    intent_words = ["marcar", "marcaçao", "marcação", "corte", "barba", "cabelo", "agendar", "agenda"]

    if any(w in m for w in intent_words):
        return False
    return any(w in m for w in greet_words)

def _session_guard(sender: str) -> Optional[str]:
    """
    Controla limite de mensagens e TTL.
    Retorna uma resposta para enviar ao user se a conversa deve parar.
    """
    now = datetime.utcnow()

    meta = CONVO_META.get(sender)
    if not meta:
        CONVO_META[sender] = {"count": 1, "last_at": now}
        return None

    last_at: datetime = meta.get("last_at") or now
    if (now - last_at) > timedelta(minutes=SESSION_TTL_MIN):
        # sessão expirada -> reset
        CONVO_META[sender] = {"count": 1, "last_at": now}
        CONVERSATIONS.pop(sender, None)
        PENDING_SUGGESTIONS.pop(sender, None)
        return None

    meta["count"] = int(meta.get("count", 0)) + 1
    meta["last_at"] = now

    if meta["count"] > MAX_TURNS:
        # corta e limpa estado
        CONVO_META.pop(sender, None)
        CONVERSATIONS.pop(sender, None)
        PENDING_SUGGESTIONS.pop(sender, None)
        return (
            "Para evitar confusões, vou parar por aqui 👍\n"
            "Se quiseres, começa de novo com: serviço + dia + hora (ex: “Corte sábado às 15”)."
        )

    return None

# =======================
# Helpers datas para contexto do prompt
# =======================

def _get_business_timezone(business_id: str) -> ZoneInfo:
    biz = (
        supabase.table("business")
        .select("timezone")
        .eq("id", business_id)
        .single()
        .execute()
        .data
        or {}
    )
    tzname = (biz or {}).get("timezone") or "Europe/Lisbon"
    try:
        return ZoneInfo(tzname)
    except Exception:
        return ZoneInfo("Europe/Lisbon")


def _pt_weekday_name(dt: datetime) -> str:
    return _PT_WEEKDAYS[dt.weekday()]


def _calendar_next_days(now_dt: datetime, days: int = 10) -> str:
    lines = []
    base = now_dt.replace(hour=0, minute=0, second=0, microsecond=0)
    for i in range(days):
        d = base + timedelta(days=i)
        lines.append(f"- {_pt_weekday_name(d)} {d.strftime('%d/%m/%Y')}")
    return "\n".join(lines)


def _get_active_staff_names(business_id: str) -> List[str]:
    rows = (
        supabase.table("staff")
        .select("name,active")
        .eq("business_id", business_id)
        .eq("active", True)
        .execute()
        .data
        or []
    )
    names: List[str] = []
    for r in rows:
        name = (r.get("name") or "").strip()
        if name:
            names.append(name)
    return names


# =======================
# Pending suggestions
# =======================

async def _finalize_pending(sender: str) -> str:
    """
    Se o utilizador aceitou uma sugestão ("sim"/hora/👍),
    cria a marcação com base no estado pendente.
    """
    pend = PENDING_SUGGESTIONS.get(sender)
    if not pend:
        return ""

    req = BookingRequest(
        business_id=DEFAULT_BUSINESS_ID,
        service_label=pend["service_label"],
        date_str=pend["date_str"],
        time_str=pend["time_str"],
        staff_name=(pend.get("staff_name") or None),
        customer_id=None,
        notes="",
    )

    result = create_booking_from_request(req)
    PENDING_SUGGESTIONS.pop(sender, None)
    return result.message


# =======================
# OpenAI response parsing
# =======================

def _extract_text_from_response(resp) -> str:
    """
    Extrai texto da API Responses (output_text).
    """
    try:
        parts = resp.output or []
        if not parts:
            return ""

        content_items = parts[0].content or []
        texts: List[str] = []
        for item in content_items:
            if getattr(item, "type", None) == "output_text":
                texts.append(item.text)
        return "".join(texts).strip()
    except Exception as e:
        print("Erro a extrair texto da resposta OpenAI:", e)
        return ""


# =======================
# Booking JSON handling
# =======================

def _extract_booking_json(reply_text: str) -> Optional[Dict[str, Any]]:
    matches = list(BOOKING_RE.finditer(reply_text))
    if not matches:
        return None
    if len(matches) > 1:
        # mais do que uma marcação na mesma msg
        return {"__error__": "multiple"}

    json_str = matches[0].group(1)
    try:
        booking = json.loads(json_str)
    except Exception:
        return {"__error__": "parse"}

    required = {"service", "date", "time"}
    if not isinstance(booking, dict) or not required.issubset(booking.keys()):
        return {"__error__": "invalid"}

    return booking


def _strip_booking_json(reply_text: str) -> str:
    return BOOKING_RE.sub("", reply_text).strip()


# =======================
# Função principal
# =======================

async def handle_incoming_message(sender: str, text: str, profile_name: Optional[str] = None) -> str:
    """
    Recebe número + texto agregado (debounce do webhook).
    - resolve/cria customer_id (por business + phone)
    - aplica pending suggestion (se existir)
    - caso contrário chama o LLM
    - se houver BOOKING_JSON: chama BookingService (sem importar routes)
    """
    user_msg = (text or "").strip()
    if not user_msg:
        return "Desculpa, não apanhei a mensagem. Podes escrever outra vez?"
    
    guard_reply = _session_guard(sender)
    if guard_reply:
        return guard_reply

    # 0) Resolve/cria customer_id para este número (idempotente)
    customer_id: str | None = None
    try:
        customer_id = get_or_create_customer_id(
            business_id=DEFAULT_BUSINESS_ID,
            sender_phone=sender,
            name=profile_name,
        )
    except Exception:
        logger.exception("Falha a resolver customer_id | sender=%s", sender)
        customer_id = None

    def _make_req(
        service_label: str,
        date_str: str,
        time_str: str,
        staff_name: str | None,
        notes: str = "",
    ) -> BookingRequest:
        return BookingRequest(
            business_id=DEFAULT_BUSINESS_ID,
            service_label=(service_label or "").strip(),
            date_str=(date_str or "").strip(),
            time_str=(time_str or "").strip(),
            staff_name=((staff_name or "").strip() or None),
            customer_id=customer_id,
            notes=(notes or ""),
        )

    # 1) aceitar sugestão pendente
    if sender in PENDING_SUGGESTIONS and _looks_like_yes(user_msg, PENDING_SUGGESTIONS.get(sender)):
        pend = PENDING_SUGGESTIONS.get(sender)
        if not pend:
            PENDING_SUGGESTIONS.pop(sender, None)
            return "Ok. Queres tentar dizer outra vez o dia e a hora?"

        req = _make_req(
            service_label=pend.get("service_label", ""),
            date_str=pend.get("date_str", ""),
            time_str=pend.get("time_str", ""),
            staff_name=(pend.get("staff_name") or None),
            notes="",
        )

        result = create_booking_from_request(req)
        PENDING_SUGGESTIONS.pop(sender, None)
        return result.message

    # 2) greetings simples
    if _is_greeting(user_msg):
        return "Boas. Queres marcar corte, barba ou corte+barba? Diz-me também o dia e a hora."

    # 3) contexto do negócio para o prompt
    biz_tz = _get_business_timezone(DEFAULT_BUSINESS_ID)
    now_biz = datetime.now(biz_tz)
    now_str = now_biz.strftime("%Y-%m-%d %H:%M")
    tz_name = str(getattr(biz_tz, "key", "Europe/Lisbon"))

    staff_names = _get_active_staff_names(DEFAULT_BUSINESS_ID)
    staff_list_str = "\n".join([f"- {n}" for n in staff_names]) or "- (sem equipa definida)"

    calendario_10 = _calendar_next_days(now_biz, days=10)

    formatted_user_msg = (
        f"DATA_ATUAL: {now_str} ({tz_name})\n"
        f"BARBEIROS_DISPONIVEIS:\n{staff_list_str}\n"
        f"CALENDARIO_PROXIMOS_10:\n{calendario_10}\n"
        f"MENSAGEM_CLIENTE (bloco agregado desta interação):\n{text}\n"
    )

    # 4) histórico
    history = CONVERSATIONS.get(sender, [])
    messages: List[Dict[str, str]] = [
        {"role": "system", "content": _load_prompt_from_file()},
        *history,
        {"role": "user", "content": formatted_user_msg},
    ]

    # 5) LLM
    try:
        resp = await client.responses.create(
            model=os.getenv("OPENAI_MODEL", "gpt-4.1-mini"),
            input=messages,
        )
    except Exception:
        logger.exception("Erro ao falar com OpenAI | sender=%s", sender)
        return "Desculpa, tive aqui um problema a responder. Podemos tentar outra vez daqui a pouco?"

    reply_text = _extract_text_from_response(resp)
    if not reply_text:
        return "Desculpa, não consegui gerar resposta. Podes tentar dizer de outra forma?"

    # 6) atualizar histórico (mantém curto)
    history.append({"role": "user", "content": user_msg})
    history.append({"role": "assistant", "content": reply_text})
    CONVERSATIONS[sender] = history[-20:]

    # 7) BOOKING_JSON?
    booking = _extract_booking_json(reply_text)
    if booking is not None:
        if booking.get("__error__") == "multiple":
            return "Recebi mais do que uma marcação na mesma mensagem. Consegues confirmar apenas uma (serviço, dia e hora)?"
        if booking.get("__error__") in ("parse", "invalid"):
            return "Tive aqui um problema a ler os dados da marcação. Consegues dizer outra vez o serviço, dia e hora?"

        req = _make_req(
            service_label=booking.get("service", ""),
            date_str=booking.get("date", ""),
            time_str=booking.get("time", ""),
            staff_name=(booking.get("staff") or None),
            notes=(booking.get("notes") or ""),
        )

        result = create_booking_from_request(req)

        # se falhou e sugeriu hora -> guardar pending
        if (not result.ok) and result.suggested_local_time:
            PENDING_SUGGESTIONS[sender] = {
                "service_label": req.service_label,
                "date_str": req.date_str,
                "time_str": result.suggested_local_time,  # HH:MM sugerido
                "staff_name": req.staff_name or "",
            }

        return _strip_booking_json(result.message) if result.message else "Queres tentar outra hora?"

    # 8) caso normal: só limpar JSON se vier (defensivo)
    reply_text = _strip_booking_json(reply_text)

    if not reply_text:
        return "Tudo bem. Queres que volte a explicar ou marcar de novo?"

    return reply_text


