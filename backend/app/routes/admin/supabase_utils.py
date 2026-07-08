# app/routes/admin/supabase_utils.py
from __future__ import annotations

import threading
import time as time_mod
import httpx
from fastapi import HTTPException

_SUPABASE_EXEC_LOCK = threading.Lock()

def supabase_execute_with_retry(builder, tries: int = 3):
    last = None
    for i in range(tries):
        try:
            with _SUPABASE_EXEC_LOCK:
                return builder.execute()
        except (httpx.ReadError, httpx.ConnectError, httpx.RemoteProtocolError, RuntimeError) as e:
            last = e
            time_mod.sleep(0.08 * (i + 1))
    raise HTTPException(503, f"Supabase transport error: {last}")
