"""System health report generation and storage.

Reports are stored as JSON files in the ``reports/`` directory, so they survive
restarts and can be exported (PDF/CSV) at any time from the stored data.
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
import secrets
import statistics
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from app.config import APP_VERSION
from app.schemas.reports import REPORT_ID_PATTERN, ReportSource
from app.services import collectors
from app.services.health import DISCLAIMER
from app.services.sampler import MonitorSampler
from app.services.settings_store import SettingsStore

log = logging.getLogger(__name__)
_ID_RE = re.compile(REPORT_ID_PATTERN)


def _stats(values: list[float | None]) -> dict[str, float | None]:
    clean = [v for v in values if v is not None]
    if not clean:
        return {"average": None, "peak": None, "minimum": None}
    return {
        "average": round(statistics.fmean(clean), 1),
        "peak": round(max(clean), 1),
        "minimum": round(min(clean), 1),
    }


class ReportService:
    def __init__(self, directory: Path, sampler: MonitorSampler, settings: SettingsStore) -> None:
        self.directory = directory
        self._sampler = sampler
        self._settings = settings
        self._lock = threading.Lock()
        self.directory.mkdir(parents=True, exist_ok=True)

    # ------------------------------------------------------------------ helpers

    @staticmethod
    def is_valid_id(report_id: str) -> bool:
        return bool(_ID_RE.fullmatch(report_id))

    def _path(self, report_id: str) -> Path:
        if not self.is_valid_id(report_id):
            raise ValueError("Invalid report id")
        return self.directory / f"{report_id}.json"

    # --------------------------------------------------------------- operations

    async def generate(self, source: ReportSource = "manual") -> dict[str, Any]:
        snapshot = await self._sampler.latest()
        history = self._sampler.history()
        info = await asyncio.to_thread(collectors.collect_system_info)
        now = datetime.now().astimezone()
        report_id = f"report-{now:%Y%m%d-%H%M%S}-{secrets.token_hex(3)}"

        window = {
            "samples": len(history),
            "duration_seconds": round(history[-1]["t"] - history[0]["t"], 1) if len(history) > 1 else 0,
            "interval_seconds": self._settings.current.refresh_interval,
        }
        cpu = snapshot["cpu"]
        mem = snapshot["memory"]
        net = snapshot["network"]
        disk = snapshot["disk"]

        report = {
            "id": report_id,
            "generated_at": now.isoformat(timespec="seconds"),
            "source": source,
            "app_version": APP_VERSION,
            "health": snapshot["health"],
            "thresholds": self._settings.current.model_dump(include={"cpu", "memory", "disk"}),
            "system": {
                "hostname": info["hostname"],
                "os_name": info["os_name"],
                "os_version": info["os_version"],
                "platform": info["platform"],
                "architecture": info["architecture"],
                "cpu_model": info["cpu_model"],
                "python_version": info["python_version"],
                "boot_time": info["boot_time"],
                "uptime_seconds": info["uptime_seconds"],
                "process_count": snapshot["system"]["process_count"],
            },
            "cpu": {
                "percent": cpu["percent"],
                "cores_logical": cpu["cores_logical"],
                "cores_physical": cpu["cores_physical"],
                "frequency_mhz": (cpu["frequency"] or {}).get("current"),
                "max_frequency_mhz": (cpu["frequency"] or {}).get("max"),
                "history": _stats([h["cpu"] for h in history]),
            },
            "memory": {
                "total": mem["total"],
                "used": mem["used"],
                "available": mem["available"],
                "percent": mem["percent"],
                "swap": mem["swap"],
                "history": _stats([h["memory"] for h in history]),
            },
            "disk": {
                "total": disk["total"],
                "used": disk["used"],
                "free": disk["free"],
                "percent": disk["percent"],
                "partitions": disk["partitions"],
            },
            "network": {
                "bytes_sent": net["bytes_sent"],
                "bytes_recv": net["bytes_recv"],
                "upload_speed": net["upload_speed"],
                "download_speed": net["download_speed"],
                "upload_history": _stats([h["upload"] for h in history]),
                "download_history": _stats([h["download"] for h in history]),
            },
            "battery": snapshot.get("battery"),
            "window": window,
            "notes": [DISCLAIMER],
        }

        await asyncio.to_thread(self._write, report)
        return report

    def _write(self, report: dict[str, Any]) -> None:
        with self._lock:
            path = self._path(report["id"])
            tmp = path.with_suffix(".tmp")
            tmp.write_text(json.dumps(report, indent=2), encoding="utf-8")
            tmp.replace(path)

    def get(self, report_id: str) -> dict[str, Any] | None:
        try:
            path = self._path(report_id)
        except ValueError:
            return None
        if not path.is_file():
            return None
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            log.warning("Unreadable report file %s", path)
            return None

    def delete(self, report_id: str) -> bool:
        try:
            path = self._path(report_id)
        except ValueError:
            return False
        with self._lock:
            if path.is_file():
                path.unlink()
                return True
        return False

    def list(self) -> list[dict[str, Any]]:
        summaries = []
        for path in self.directory.glob("report-*.json"):
            if not self.is_valid_id(path.stem):
                continue
            try:
                data = json.loads(path.read_text(encoding="utf-8"))
                summaries.append(
                    {
                        "id": data["id"],
                        "generated_at": data["generated_at"],
                        "source": data.get("source", "manual"),
                        "status": data["health"]["status"],
                        "hostname": data["system"]["hostname"],
                        "cpu_percent": data["cpu"]["percent"],
                        "memory_percent": data["memory"]["percent"],
                        "disk_percent": data["disk"]["percent"],
                    }
                )
            except (OSError, ValueError, KeyError, TypeError):
                log.warning("Skipping malformed report %s", path.name)
        summaries.sort(key=lambda s: s["generated_at"], reverse=True)
        return summaries

    def last_automatic_at(self) -> datetime | None:
        for summary in self.list():
            if summary["source"] == "automatic":
                try:
                    return datetime.fromisoformat(summary["generated_at"])
                except ValueError:
                    return None
        return None

    # ----------------------------------------------------------- auto reporting

    async def auto_report_loop(self, check_every: float = 60.0) -> None:
        while True:
            try:
                auto = self._settings.current.auto_report
                if auto.enabled:
                    last = self.last_automatic_at()
                    due = last is None or datetime.now(timezone.utc) - last >= timedelta(
                        hours=auto.interval_hours
                    )
                    if due:
                        report = await self.generate(source="automatic")
                        log.info("Automatic report generated: %s", report["id"])
            except Exception:  # noqa: BLE001
                log.exception("Automatic report generation failed")
            await asyncio.sleep(check_every)
