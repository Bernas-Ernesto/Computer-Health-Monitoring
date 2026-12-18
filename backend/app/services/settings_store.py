"""JSON-file persistence for :class:`AppSettings`."""

from __future__ import annotations

import json
import logging
import threading
from pathlib import Path

from pydantic import ValidationError

from app.schemas.settings import AppSettings

log = logging.getLogger(__name__)


class SettingsStore:
    def __init__(self, path: Path) -> None:
        self._path = path
        self._lock = threading.Lock()
        self._settings = self._load()

    def _load(self) -> AppSettings:
        if not self._path.exists():
            return AppSettings()
        try:
            return AppSettings.model_validate(json.loads(self._path.read_text(encoding="utf-8")))
        except (OSError, ValueError, ValidationError) as exc:
            log.warning("Ignoring invalid settings file %s: %s", self._path, exc)
            return AppSettings()

    @property
    def current(self) -> AppSettings:
        return self._settings

    def update(self, settings: AppSettings) -> AppSettings:
        with self._lock:
            self._path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self._path.with_suffix(".tmp")
            tmp.write_text(settings.model_dump_json(indent=2), encoding="utf-8")
            tmp.replace(self._path)
            self._settings = settings
        return settings

    def reset(self) -> AppSettings:
        return self.update(AppSettings())
