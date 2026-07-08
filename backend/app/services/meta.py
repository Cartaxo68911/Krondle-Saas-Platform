# app/services/meta.py
import httpx
from app.config import settings

GRAPH_VERSION = "v24.0"

async def send_whatsapp_text(to: str, message: str):
    if not settings.META_PHONE_ID or not settings.META_ACCESS_TOKEN:
        raise RuntimeError("META_PHONE_ID / META_ACCESS_TOKEN em falta")

    url = f"https://graph.facebook.com/{GRAPH_VERSION}/{settings.META_PHONE_ID}/messages"
    payload = {
        "messaging_product": "whatsapp",
        "to": to,
        "type": "text",
        "text": {"body": message},
    }
    headers = {
        "Authorization": f"Bearer {settings.META_ACCESS_TOKEN}",
        "Content-Type": "application/json",
    }

    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.post(url, json=payload, headers=headers)

    # não explodir sem log: devolve info útil
    try:
        data = resp.json()
    except Exception:
        data = {"raw": resp.text}

    return resp.status_code, data
