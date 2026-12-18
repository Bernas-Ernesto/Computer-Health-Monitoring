"""Runtime configuration, read from environment variables (prefix ``CHM_``)."""

from __future__ import annotations

import os
import sys
from dataclasses import dataclass, field
from pathlib import Path

APP_NAME = "HealthMoni"
APP_VERSION = "1.0.0"

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent

# Packaged desktop build (PyInstaller): the UI is bundled inside the executable and
# writable data goes to the user's profile instead of the (read-only) bundle.
FROZEN = bool(getattr(sys, "frozen", False))
if FROZEN:
    _BUNDLE_DIR = Path(getattr(sys, "_MEIPASS", BACKEND_DIR))
    USER_DIR = Path(os.getenv("LOCALAPPDATA") or Path.home()) / APP_NAME
    _DEFAULT_REPORTS = USER_DIR / "reports"
    _DEFAULT_DATA = USER_DIR / "data"
    _DEFAULT_DIST = _BUNDLE_DIR / "frontend_dist"
else:
    USER_DIR = PROJECT_ROOT
    _DEFAULT_REPORTS = PROJECT_ROOT / "reports"
    _DEFAULT_DATA = BACKEND_DIR / "data"
    _DEFAULT_DIST = PROJECT_ROOT / "frontend" / "dist"

_DEFAULT_ORIGINS = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
)


def _env_bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _env_list(name: str, default: tuple[str, ...]) -> list[str]:
    value = os.getenv(name)
    if not value:
        return list(default)
    return [item.strip().rstrip("/") for item in value.split(",") if item.strip()]


@dataclass
class Config:
    host: str = "127.0.0.1"
    port: int = 8000
    allow_remote: bool = False
    allowed_origins: list[str] = field(default_factory=lambda: list(_DEFAULT_ORIGINS))
    reports_dir: Path = _DEFAULT_REPORTS
    data_dir: Path = _DEFAULT_DATA
    frontend_dist: Path = _DEFAULT_DIST
    history_size: int = 300

    @classmethod
    def from_env(cls) -> "Config":
        return cls(
            host=os.getenv("CHM_HOST", "127.0.0.1"),
            port=int(os.getenv("CHM_PORT", "8000")),
            allow_remote=_env_bool("CHM_ALLOW_REMOTE", False),
            allowed_origins=_env_list("CHM_ALLOWED_ORIGINS", _DEFAULT_ORIGINS),
            reports_dir=Path(os.getenv("CHM_REPORTS_DIR", str(_DEFAULT_REPORTS))),
            data_dir=Path(os.getenv("CHM_DATA_DIR", str(_DEFAULT_DATA))),
            frontend_dist=Path(os.getenv("CHM_FRONTEND_DIST", str(_DEFAULT_DIST))),
            history_size=max(30, min(3600, int(os.getenv("CHM_HISTORY_SIZE", "300")))),
        )


config = Config.from_env()
