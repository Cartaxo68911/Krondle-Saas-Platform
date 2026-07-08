# app/services/meta_sender.py
from __future__ import annotations

import logging
from app.services.meta import send_whatsapp_text

logger = logging.getLogger("krondle.meta_sender")


async def send_text(to: str, body: str) -> None:
    """
    Wrapper usado pelo webhook/bot: envia texto e trata logging/erros.
    """
    status, data = await send_whatsapp_text(to=to, message=body)

    if status >= 400:
        logger.error("META OUTBOUND ERROR | status=%s data=%s", status, data)
        return

    logger.info("META OUTBOUND OK | to=%s status=%s", to, status)
