"""FastAPI application entry point."""

from __future__ import annotations

import asyncio
import ipaddress
import logging
from contextlib import asynccontextmanager, suppress
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.config import APP_NAME, APP_VERSION, config
from app.routes import reports as reports_routes
from app.routes import settings as settings_routes
from app.routes import system as system_routes
from app.routes import ws as ws_routes
from app.services.reports import ReportService
from app.services.sampler import MonitorSampler
from app.services.settings_store import SettingsStore

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("chm")


class LocalOnlyMiddleware:
    """Reject HTTP and WebSocket connections that do not come from loopback.

    Set ``CHM_ALLOW_REMOTE=1`` to disable (only on networks you trust).
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    @staticmethod
    def _is_local(host: str | None) -> bool:
        if not host:
            return False
        if host == "localhost":
            return True
        try:
            return ipaddress.ip_address(host).is_loopback
        except ValueError:
            return False

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] in ("http", "websocket") and not config.allow_remote:
            client = scope.get("client")
            if not self._is_local(client[0] if client else None):
                if scope["type"] == "http":
                    response = JSONResponse({"detail": "Access restricted to the local machine"}, status_code=403)
                    await response(scope, receive, send)
                else:
                    await send({"type": "websocket.close", "code": 1008})
                return
        await self.app(scope, receive, send)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings_store = SettingsStore(config.data_dir / "settings.json")
    sampler = MonitorSampler(settings_store, history_size=config.history_size)
    reports = ReportService(config.reports_dir, sampler, settings_store)
    app.state.settings_store = settings_store
    app.state.sampler = sampler
    app.state.reports = reports

    await sampler.start()
    auto_task = asyncio.create_task(reports.auto_report_loop(), name="auto-reports")
    log.info("Monitoring started (interval %.1fs)", settings_store.current.refresh_interval)
    try:
        yield
    finally:
        auto_task.cancel()
        with suppress(asyncio.CancelledError):
            await auto_task
        await sampler.stop()


app = FastAPI(
    title=f"{APP_NAME} API",
    version=APP_VERSION,
    description="Real-time computer health metrics collected with psutil.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.allowed_origins,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type"],
)
app.add_middleware(LocalOnlyMiddleware)

app.include_router(system_routes.router)
app.include_router(reports_routes.router)
app.include_router(settings_routes.router)
app.include_router(ws_routes.router)


@app.get("/api/status", tags=["meta"], summary="Backend liveness check")
async def status() -> dict[str, str]:
    return {"status": "ok", "name": APP_NAME, "version": APP_VERSION}


# ----------------------------------------------------------- built frontend (optional)
# When `frontend/dist` exists (after `npm run build`) the backend also serves the UI,
# so the whole app runs from a single process on http://127.0.0.1:8000.
_dist: Path = config.frontend_dist
if (_dist / "index.html").is_file():
    _dist_root = _dist.resolve()

    @app.get("/{full_path:path}", include_in_schema=False)
    async def spa(full_path: str) -> FileResponse:
        if full_path.startswith(("api/", "ws/")):
            raise HTTPException(status_code=404)
        candidate = (_dist_root / full_path).resolve()
        if full_path and candidate.is_file() and candidate.is_relative_to(_dist_root):
            return FileResponse(candidate)
        return FileResponse(_dist_root / "index.html")
