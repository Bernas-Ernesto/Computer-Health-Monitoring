"""Background sampler: the single source of live monitoring data.

One asyncio task samples the system every ``refresh_interval`` seconds, derives
rates (network and disk throughput) from consecutive counters, stores a bounded
history and wakes every WebSocket subscriber.
"""

from __future__ import annotations

import asyncio
import logging
import time
from collections import deque
from datetime import datetime, timezone
from typing import Any

import psutil

from app.services import battery as battery_service
from app.services import collectors, health
from app.services.settings_store import SettingsStore

log = logging.getLogger(__name__)


class MonitorSampler:
    def __init__(self, settings_store: SettingsStore, history_size: int = 300) -> None:
        self._settings = settings_store
        self._history: deque[dict[str, Any]] = deque(maxlen=history_size)
        self._latest: dict[str, Any] | None = None
        self._prev: tuple[float, dict[str, Any], dict[str, int] | None] | None = None
        self._task: asyncio.Task | None = None
        self._tick = asyncio.Event()
        self._wake = asyncio.Event()
        self._lock = asyncio.Lock()

    # ------------------------------------------------------------------ lifecycle

    async def start(self) -> None:
        if self._task is None:
            # Prime cpu_percent so the first real sample has a baseline.
            psutil.cpu_percent(interval=None)
            psutil.cpu_percent(interval=None, percpu=True)
            self._task = asyncio.create_task(self._run(), name="monitor-sampler")

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None

    def interval_changed(self) -> None:
        """Interrupt the current sleep so a new interval takes effect immediately."""
        self._wake.set()

    async def _run(self) -> None:
        await asyncio.sleep(0.5)  # give cpu_percent a measurable window
        while True:
            try:
                await self.sample_now()
            except Exception:  # noqa: BLE001 - never let the loop die
                log.exception("Sampling failed")
            self._wake.clear()
            try:
                await asyncio.wait_for(self._wake.wait(), timeout=self._settings.current.refresh_interval)
            except asyncio.TimeoutError:
                pass

    # ------------------------------------------------------------------- sampling

    async def sample_now(self) -> dict[str, Any]:
        async with self._lock:
            snapshot = await asyncio.to_thread(self._collect)
            self._latest = snapshot
            self._history.append(self._history_point(snapshot))
            tick, self._tick = self._tick, asyncio.Event()
            tick.set()
            return snapshot

    def _collect(self) -> dict[str, Any]:
        now = time.time()
        cpu = collectors.collect_cpu()
        memory = collectors.collect_memory()
        partitions = collectors.collect_partitions()
        disk_io = collectors.collect_disk_io()
        network = collectors.collect_network()
        uptime = collectors.collect_uptime()
        battery = battery_service.collect_battery()

        net_rates = {"upload_speed": None, "download_speed": None}
        io_rates = {"read_speed": None, "write_speed": None}
        if self._prev is not None:
            prev_time, prev_net, prev_io = self._prev
            elapsed = now - prev_time
            if elapsed > 0:
                net_rates = {
                    "upload_speed": max(0.0, (network["bytes_sent"] - prev_net["bytes_sent"]) / elapsed),
                    "download_speed": max(0.0, (network["bytes_recv"] - prev_net["bytes_recv"]) / elapsed),
                }
                if disk_io and prev_io:
                    io_rates = {
                        "read_speed": max(0.0, (disk_io["read_bytes"] - prev_io["read_bytes"]) / elapsed),
                        "write_speed": max(0.0, (disk_io["write_bytes"] - prev_io["write_bytes"]) / elapsed),
                    }
        self._prev = (now, network, disk_io)

        system_mount = collectors.system_mountpoint()
        system_part = next(
            (p for p in partitions if p["mountpoint"].lower() == system_mount.lower()),
            partitions[0] if partitions else None,
        )
        # Aggregate across distinct devices (avoids double counting bind mounts).
        by_device: dict[str, dict[str, Any]] = {}
        for p in partitions:
            by_device.setdefault(p["device"], p)
        total = sum(p["total"] for p in by_device.values())
        used = sum(p["used"] for p in by_device.values())
        free = sum(p["free"] for p in by_device.values())

        return {
            "timestamp": datetime.fromtimestamp(now, tz=timezone.utc).isoformat(),
            "epoch": now,
            "cpu": cpu,
            "memory": memory,
            "disk": {
                "total": total,
                "used": used,
                "free": free,
                "percent": round(used / total * 100, 1) if total else None,
                "system_mount": system_part["mountpoint"] if system_part else None,
                "system": system_part,
                "partitions": partitions,
                "io": ({**disk_io, **io_rates} if disk_io else None),
            },
            "network": {**network, **net_rates},
            "system": uptime,
            "battery": battery,
        }

    @staticmethod
    def _history_point(s: dict[str, Any]) -> dict[str, Any]:
        io = s["disk"]["io"] or {}
        battery = s.get("battery") or {}
        return {
            "t": s["epoch"],
            "cpu": s["cpu"]["percent"],
            "memory": s["memory"]["percent"],
            "swap": (s["memory"]["swap"] or {}).get("percent"),
            "disk": s["disk"]["percent"],
            "upload": s["network"]["upload_speed"],
            "download": s["network"]["download_speed"],
            "read": io.get("read_speed"),
            "write": io.get("write_speed"),
            "battery": battery.get("percent"),
            "battery_power": battery.get("power_w"),
        }

    # -------------------------------------------------------------------- reading

    async def latest(self) -> dict[str, Any]:
        """Latest snapshot with health evaluated against the *current* settings."""
        snapshot = self._latest or await self.sample_now()
        return self.decorate(snapshot)

    def decorate(self, snapshot: dict[str, Any]) -> dict[str, Any]:
        settings = self._settings.current
        result = {**snapshot}
        result["disk"] = {
            **snapshot["disk"],
            "partitions": health.partition_statuses(snapshot["disk"]["partitions"], settings),
        }
        result["health"] = health.evaluate(snapshot, settings)
        result["interval"] = settings.refresh_interval
        return result

    async def wait_next(self) -> dict[str, Any]:
        await self._tick.wait()
        return await self.latest()

    def history(self, limit: int | None = None) -> list[dict[str, Any]]:
        items = list(self._history)
        return items[-limit:] if limit else items
