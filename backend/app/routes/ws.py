"""Real-time monitoring WebSocket (``/ws/monitor``).

Server → client messages:
  {"type": "hello", "history": [...], "data": {snapshot}}  on connect
  {"type": "snapshot", "data": {snapshot}}                  every sample

Client → server messages (optional):
  {"type": "ping"}                 → {"type": "pong"}
  {"type": "refresh"}              → immediate snapshot
"""

from __future__ import annotations

import asyncio
import json
import logging
from urllib.parse import urlsplit

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.config import config
from app.services.sampler import MonitorSampler

log = logging.getLogger(__name__)
router = APIRouter()


def _origin_allowed(ws: WebSocket) -> bool:
    origin = ws.headers.get("origin")
    if not origin:
        return True  # non-browser client on the local machine
    origin = origin.rstrip("/")
    if origin in config.allowed_origins:
        return True
    # Same-origin (frontend served by this backend).
    return urlsplit(origin).netloc == ws.headers.get("host")


@router.websocket("/ws/monitor")
async def monitor(ws: WebSocket) -> None:
    if not _origin_allowed(ws):
        await ws.close(code=1008, reason="Origin not allowed")
        return

    sampler: MonitorSampler = ws.app.state.sampler
    await ws.accept()

    async def sender() -> None:
        await ws.send_json({"type": "hello", "history": sampler.history(), "data": await sampler.latest()})
        while True:
            snapshot = await sampler.wait_next()
            await ws.send_json({"type": "snapshot", "data": snapshot})

    async def receiver() -> None:
        while True:
            raw = await ws.receive_text()
            if len(raw) > 1024:
                continue
            try:
                message = json.loads(raw)
            except ValueError:
                continue
            kind = message.get("type") if isinstance(message, dict) else None
            if kind == "ping":
                await ws.send_json({"type": "pong"})
            elif kind == "refresh":
                await sampler.sample_now()  # wakes the sender with fresh data

    tasks = [asyncio.create_task(sender()), asyncio.create_task(receiver())]
    try:
        done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        for task in pending:
            task.cancel()
        for task in done:
            exc = task.exception()
            if exc and not isinstance(exc, (WebSocketDisconnect, RuntimeError)):
                log.warning("WebSocket closed with error: %s", exc)
    finally:
        for task in tasks:
            task.cancel()
