"""Raw system metric collectors built on psutil.

Every value returned here is read from the operating system. When a metric is
not supported on the current platform (or needs elevated privileges) the
collector returns ``None`` for it instead of inventing a value.

Privacy: no usernames, IP/MAC addresses, process command lines or other
personal data are collected.
"""

from __future__ import annotations

import os
import platform
import socket
import sys
import time
from datetime import datetime, timezone
from functools import lru_cache
from typing import Any

import psutil

from app.services import battery as battery_service
from app.utils.safe import UNAVAILABLE_ERRORS, safe_call

# Pseudo / virtual filesystems that are not real storage.
_IGNORED_FSTYPES = {"squashfs", "tmpfs", "devtmpfs", "overlay", "proc", "sysfs", "autofs", "devfs"}


# --------------------------------------------------------------------------- CPU


@lru_cache(maxsize=1)
def cpu_model() -> str | None:
    """Marketing name of the processor, read without shelling out."""
    try:
        if sys.platform == "win32":
            import winreg

            with winreg.OpenKey(
                winreg.HKEY_LOCAL_MACHINE, r"HARDWARE\DESCRIPTION\System\CentralProcessor\0"
            ) as key:
                value, _ = winreg.QueryValueEx(key, "ProcessorNameString")
                return " ".join(str(value).split()) or None
        if sys.platform.startswith("linux"):
            with open("/proc/cpuinfo", encoding="utf-8", errors="ignore") as fh:
                for line in fh:
                    if line.lower().startswith(("model name", "hardware", "processor\t: ")):
                        name = line.split(":", 1)[1].strip()
                        if name and not name.isdigit():
                            return name
    except (OSError, ImportError):
        pass
    return platform.processor() or None


def collect_cpu() -> dict[str, Any]:
    # interval=None compares against the previous call: non-blocking, and
    # accurate as long as a single sampler calls it periodically.
    percent = psutil.cpu_percent(interval=None)
    per_core = psutil.cpu_percent(interval=None, percpu=True)
    # On Windows the aggregate counter occasionally reports exactly 0.0 under heavy
    # load (idle-time accounting briefly exceeds total time). The per-core counters
    # are measured independently, so use their mean when the two clearly disagree.
    if per_core:
        core_mean = sum(per_core) / len(per_core)
        if percent == 0.0 and core_mean >= 1.0:
            percent = core_mean
    freq = safe_call(psutil.cpu_freq, label="cpu_freq")
    load_avg = None
    if sys.platform != "win32":  # emulated (and misleading) on Windows
        load = safe_call(psutil.getloadavg, label="getloadavg")
        if load:
            load_avg = [round(x, 2) for x in load]

    frequency = None
    if freq and freq.current:
        frequency = {
            "current": round(freq.current, 1),
            "min": round(freq.min, 1) if freq.min else None,
            "max": round(freq.max, 1) if freq.max else None,
        }

    return {
        "percent": round(percent, 1),
        "per_core": [round(x, 1) for x in per_core],
        "cores_logical": psutil.cpu_count(logical=True),
        "cores_physical": safe_call(lambda: psutil.cpu_count(logical=False), label="physical cores"),
        "frequency": frequency,
        "load_avg": load_avg,
        "model": cpu_model(),
    }


# ------------------------------------------------------------------------ Memory


def collect_memory() -> dict[str, Any]:
    vm = psutil.virtual_memory()
    swap = safe_call(psutil.swap_memory, label="swap_memory")
    return {
        "total": vm.total,
        "used": vm.total - vm.available,
        "available": vm.available,
        "percent": round(vm.percent, 1),
        "swap": (
            {"total": swap.total, "used": swap.used, "free": swap.free, "percent": round(swap.percent, 1)}
            if swap and swap.total
            else None
        ),
    }


# -------------------------------------------------------------------------- Disk


def system_mountpoint() -> str:
    if sys.platform == "win32":
        return os.environ.get("SystemDrive", "C:").rstrip("\\") + "\\"
    return "/"


def collect_partitions() -> list[dict[str, Any]]:
    partitions: list[dict[str, Any]] = []
    seen_mounts: set[str] = set()
    try:
        raw = psutil.disk_partitions(all=False)
    except UNAVAILABLE_ERRORS:
        return partitions

    for part in raw:
        if not part.fstype or "cdrom" in part.opts or part.fstype.lower() in _IGNORED_FSTYPES:
            continue
        if part.mountpoint in seen_mounts or part.mountpoint.startswith("/snap/"):
            continue
        try:
            usage = psutil.disk_usage(part.mountpoint)
        except UNAVAILABLE_ERRORS:
            continue  # e.g. empty card reader, locked BitLocker volume
        if usage.total == 0:
            continue
        seen_mounts.add(part.mountpoint)
        partitions.append(
            {
                "device": part.device,
                "mountpoint": part.mountpoint,
                "fstype": part.fstype,
                "removable": "removable" in part.opts,
                "total": usage.total,
                "used": usage.used,
                "free": usage.free,
                "percent": round(usage.percent, 1),
            }
        )
    return partitions


def collect_disk_io() -> dict[str, int] | None:
    io = safe_call(lambda: psutil.disk_io_counters(perdisk=False), label="disk_io_counters")
    if not io:
        return None
    return {
        "read_bytes": io.read_bytes,
        "write_bytes": io.write_bytes,
        "read_count": io.read_count,
        "write_count": io.write_count,
    }


# ----------------------------------------------------------------------- Network


def collect_network() -> dict[str, Any]:
    totals = psutil.net_io_counters()
    per_nic = safe_call(lambda: psutil.net_io_counters(pernic=True), default={}, label="pernic") or {}
    stats = safe_call(psutil.net_if_stats, default={}, label="net_if_stats") or {}

    interfaces = []
    for name, counters in per_nic.items():
        st = stats.get(name)
        is_up = bool(st.isup) if st else None
        # Skip interfaces that are down and have never carried traffic.
        if not is_up and counters.bytes_sent == 0 and counters.bytes_recv == 0:
            continue
        interfaces.append(
            {
                "name": name,
                "is_up": is_up,
                "speed_mbps": st.speed if st and st.speed else None,
                "mtu": st.mtu if st and st.mtu else None,
                "bytes_sent": counters.bytes_sent,
                "bytes_recv": counters.bytes_recv,
            }
        )
    interfaces.sort(key=lambda i: (not i["is_up"], -(i["bytes_sent"] + i["bytes_recv"])))

    return {
        "bytes_sent": totals.bytes_sent,
        "bytes_recv": totals.bytes_recv,
        "packets_sent": totals.packets_sent,
        "packets_recv": totals.packets_recv,
        "errors_in": totals.errin,
        "errors_out": totals.errout,
        "drops_in": totals.dropin,
        "drops_out": totals.dropout,
        "interfaces": interfaces,
    }


# ------------------------------------------------------------------ System info


def collect_uptime() -> dict[str, Any]:
    boot = psutil.boot_time()
    return {
        "boot_time": datetime.fromtimestamp(boot, tz=timezone.utc).isoformat(),
        "uptime_seconds": int(time.time() - boot),
        "process_count": safe_call(lambda: len(psutil.pids()), label="pids"),
    }


def _os_name() -> str:
    system = platform.system()
    if system == "Darwin":
        return "macOS"
    if system == "Linux":
        try:
            info = platform.freedesktop_os_release()
            return info.get("PRETTY_NAME") or info.get("NAME") or "Linux"
        except OSError:
            return "Linux"
    return system or "Unknown"


def _os_version() -> str:
    if sys.platform == "win32":
        release, version, *_ = platform.win32_ver()
        edition = safe_call(platform.win32_edition, label="win32_edition")
        label = f"{release} ({version})" if version else release
        return f"{label} {edition}".strip() if edition else label
    if sys.platform == "darwin":
        return platform.mac_ver()[0] or platform.release()
    return platform.release()


def collect_temperatures() -> list[dict[str, Any]] | None:
    """Only Linux/FreeBSD expose temperatures via psutil; elsewhere returns None."""
    reader = getattr(psutil, "sensors_temperatures", None)
    if reader is None:
        return None
    temps = safe_call(reader, label="sensors_temperatures")
    if not temps:
        return None
    result = []
    for chip, entries in temps.items():
        for entry in entries:
            if entry.current is None:
                continue
            result.append(
                {
                    "sensor": f"{chip} {entry.label}".strip(),
                    "current": round(entry.current, 1),
                    "high": entry.high,
                    "critical": entry.critical,
                }
            )
    return result or None


def collect_system_info() -> dict[str, Any]:
    uptime = collect_uptime()
    return {
        "hostname": socket.gethostname() or platform.node(),
        "os_name": _os_name(),
        "os_version": _os_version(),
        "os_release": platform.release(),
        "platform": platform.platform(terse=True),
        "architecture": platform.machine() or None,
        "cpu_model": cpu_model(),
        "cpu_cores_logical": psutil.cpu_count(logical=True),
        "cpu_cores_physical": safe_call(lambda: psutil.cpu_count(logical=False)),
        "memory_total": psutil.virtual_memory().total,
        "python_version": platform.python_version(),
        "python_implementation": platform.python_implementation(),
        "psutil_version": psutil.__version__,
        "boot_time": uptime["boot_time"],
        "uptime_seconds": uptime["uptime_seconds"],
        "battery": battery_service.collect_battery(),
        "temperatures": collect_temperatures(),
    }
