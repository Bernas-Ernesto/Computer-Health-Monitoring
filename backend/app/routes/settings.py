"""Settings endpoints (``/api/settings``)."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.routes.deps import get_sampler, get_settings_store
from app.schemas.settings import AppSettings
from app.services.sampler import MonitorSampler
from app.services.settings_store import SettingsStore

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("", response_model=AppSettings, summary="Current monitoring settings")
async def get_settings(store: SettingsStore = Depends(get_settings_store)) -> AppSettings:
    return store.current


@router.put("", response_model=AppSettings, summary="Replace monitoring settings")
async def put_settings(
    payload: AppSettings,
    store: SettingsStore = Depends(get_settings_store),
    sampler: MonitorSampler = Depends(get_sampler),
) -> AppSettings:
    saved = store.update(payload)
    sampler.interval_changed()
    return saved


@router.post("/reset", response_model=AppSettings, summary="Restore default settings")
async def reset_settings(
    store: SettingsStore = Depends(get_settings_store),
    sampler: MonitorSampler = Depends(get_sampler),
) -> AppSettings:
    saved = store.reset()
    sampler.interval_changed()
    return saved
