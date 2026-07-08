# app/routes/webhooks.py
from __future__ import annotations

import asyncio
import logging
import os
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import PlainTextResponse

from app.services.whatsapp_bot import handle_incoming_message
from app.services.meta_sender import send_text

import hmac
import hashlib

logger = logging.getLogger("krondle.webhooks")
router = APIRouter(tags=["webhooks"])

DEBOUNCE_SECONDS = int(os.getenv("WHATSAPP_DEBOUNCE_SECONDS", "4"))
DUP_WINDOW_SECONDS = int(os.getenv("WHATSAPP_DUP_WINDOW_SECONDS", "5"))
SIGNATURE_REQUIRED = os.getenv("WHATSAPP_REQUIRE_SIGNATURE", "0") == "1"
META_APP_SECRET = os.getenv("META_APP_SECRET", "").strip()

# In-memory (dev). Para multi-worker/escala: Redis.
BUFFERS: Dict[str, List[str]] = defaultdict(list)
DEBOUNCE_TASKS: Dict[str, asyncio.Task] = {}
LOCKS: Dict[str, asyncio.Lock] = defaultdict(asyncio.Lock)
LAST_MESSAGES: Dict[str, dict] = {}

# Guarda o último profile_name visto por sender (porque o debounce agrega msgs)
LAST_PROFILE_NAME: Dict[str, Optional[str]] = {}

# idempotência por message_id (janela curta)
RECENT_MSG_IDS: Dict[str, datetime] = {}
MSG_ID_WINDOW_SECONDS = int(os.getenv("WHATSAPP_MSGID_WINDOW_SECONDS", "120"))


@dataclass(frozen=True)
class IncomingTextMessage:
    sender: str
    text: str
    message_id: Optional[str] = None
    timestamp: Optional[str] = None
    profile_name: Optional[str] = None


def _norm(s: str) -> str:
    return " ".join((s or "").strip().split()).lower()


def _aggregate_messages(lines: List[str]) -> str:
    clean = [l.strip() for l in lines if (l or "").strip()]
    return "\n".join(clean)


def _parse_incoming_text(payload: dict) -> Optional[IncomingTextMessage]:
    """
    Extrai a 1ª mensagem de texto e (se existir) o profile.name em contacts[0].profile.name.
    """
    try:
        entry = payload.get("entry", [])[0]
        change = entry.get("changes", [])[0]
        value = change.get("value", {})

        msgs = value.get("messages") or []
        if not msgs:
            return None

        msg = msgs[0]
        sender = msg.get("from")
        msg_type = msg.get("type")
        if not sender or msg_type != "text":
            return None

        text = (msg.get("text") or {}).get("body") or ""

        # profile name (opcional)
        profile_name: Optional[str] = None
        contacts = value.get("contacts") or []
        if contacts:
            profile_name = ((contacts[0].get("profile") or {}).get("name") or None)

        return IncomingTextMessage(
            sender=sender,
            text=text,
            message_id=msg.get("id"),
            timestamp=msg.get("timestamp"),
            profile_name=profile_name,
        )
    except Exception:
        return None
    

def _prune_recent_msg_ids(now: datetime) -> None:
    cutoff = now - timedelta(seconds=MSG_ID_WINDOW_SECONDS)
    dead = [mid for mid, ts in RECENT_MSG_IDS.items() if ts < cutoff]
    for mid in dead:
        RECENT_MSG_IDS.pop(mid, None)


def _is_duplicate_by_message_id(message_id: Optional[str], now: datetime) -> bool:
    if not message_id:
        return False
    _prune_recent_msg_ids(now)
    if message_id in RECENT_MSG_IDS:
        return True
    RECENT_MSG_IDS[message_id] = now
    return False


def _is_duplicate(sender: str, text: str, now: datetime) -> bool:
    """
    Filtro best-effort para retries curtos (Meta pode repetir payloads).
    """
    last = LAST_MESSAGES.get(sender)
    if not last:
        return False
    same_text = _norm(last["text"]) == _norm(text)
    recent = (now - last["received_at"]) <= timedelta(seconds=DUP_WINDOW_SECONDS)
    return bool(same_text and recent)


async def _flush_buffer(sender: str) -> None:
    """
    Flush do debounce: agrega mensagens e envia para o bot.
    Também injeta profile_name (se já tivermos visto) para preencher customer.name.
    """
    async with LOCKS[sender]:
        lines = BUFFERS.get(sender, [])
        BUFFERS[sender] = []
        profile_name = LAST_PROFILE_NAME.get(sender)

    if not lines:
        return

    aggregated = _aggregate_messages(lines)

    # Nota: handle_incoming_message deve aceitar profile_name opcional
    reply_text = await handle_incoming_message(sender, aggregated, profile_name=profile_name)

    if reply_text:
        await send_text(sender, reply_text)


async def _schedule_debounce(sender: str) -> None:
    """
    Cancela task anterior e agenda novo flush após DEBOUNCE_SECONDS.
    """
    task = DEBOUNCE_TASKS.get(sender)
    if task and not task.done():
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass

    async def _wait_and_flush() -> None:
        try:
            await asyncio.sleep(DEBOUNCE_SECONDS)
            await _flush_buffer(sender)
        except asyncio.CancelledError:
            return

    DEBOUNCE_TASKS[sender] = asyncio.create_task(_wait_and_flush())


@router.get("/api/webhooks/whatsapp")
async def whatsapp_verify(
    hub_mode: str = Query(None, alias="hub.mode"),
    hub_challenge: str = Query(None, alias="hub.challenge"),
    hub_verify_token: str = Query(None, alias="hub.verify_token"),
):
    """
    Verificação Meta: ecoa hub.challenge se o token for válido.
    """
    verify_token = os.getenv("WABA_VERIFY_TOKEN")
    if not verify_token:
        raise HTTPException(status_code=500, detail="WABA_VERIFY_TOKEN not configured")

    if hub_mode == "subscribe" and hub_verify_token == verify_token:
        return PlainTextResponse(hub_challenge or "")

    raise HTTPException(status_code=403, detail="Webhook verification failed")

def _verify_signature(request: Request, raw_body: bytes) -> None:
    if not SIGNATURE_REQUIRED:
        return
    if not META_APP_SECRET:
        raise HTTPException(status_code=500, detail="META_APP_SECRET not configured")

    sig = request.headers.get("X-Hub-Signature-256") or ""
    if not sig.startswith("sha256="):
        raise HTTPException(status_code=401, detail="Missing signature")

    their_hex = sig.split("=", 1)[1].strip()
    ours = hmac.new(META_APP_SECRET.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()

    if not hmac.compare_digest(their_hex, ours):
        raise HTTPException(status_code=401, detail="Invalid signature")


@router.post("/api/webhooks/whatsapp")
async def whatsapp_webhook(request: Request):
    now = datetime.now(timezone.utc)

    raw = await request.body()
    _verify_signature(request, raw)

    try:
        payload = await request.json()
    except Exception:
        logger.exception("Invalid JSON payload")
        return {"ignored": "invalid_json"}

    incoming = _parse_incoming_text(payload)
    if not incoming:
        return {"ignored": True}
    
    # idempotência forte (preferível ao texto)
    if _is_duplicate_by_message_id(incoming.message_id, now):
        logger.info(
            "DUP MSG_ID IGNORADO | sender=%s msg_id=%s",
            incoming.sender,
            incoming.message_id,
        )
        return {"ignored": "duplicate_msg_id"}

    sender, text = incoming.sender, incoming.text
    logger.info("WHATSAPP IN | sender=%s text=%r", sender, text)

    if not text.strip():
        return {"ignored": "empty"}

    if _is_duplicate(sender, text, now):
        logger.info("DUP IGNORADO | sender=%s text=%r", sender, text)
        return {"ignored": "duplicate"}

    LAST_MESSAGES[sender] = {"text": text, "received_at": now}

    # guardar profile_name (se veio neste payload)
    if incoming.profile_name:
        LAST_PROFILE_NAME[sender] = incoming.profile_name

    async with LOCKS[sender]:
        BUFFERS[sender].append(text)

    await _schedule_debounce(sender)
    return {"buffered": True}
