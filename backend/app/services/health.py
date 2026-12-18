"""Health classification based on configurable utilisation thresholds.

High utilisation is a *performance* signal, not proof of hardware failure; the
messages produced here are worded accordingly.
"""

from __future__ import annotations

from typing import Any, Literal

from app.schemas.settings import AppSettings, Thresholds

Status = Literal["healthy", "warning", "critical"]
_RANK = {"healthy": 0, "warning": 1, "critical": 2}

DISCLAIMER = (
    "Status reflects current resource utilisation against your thresholds. "
    "High utilisation indicates performance pressure, not hardware failure. "
    "Battery health is the capacity reported by the battery's firmware; gradual wear is normal ageing."
)


def classify(value: float | None, thresholds: Thresholds) -> Status:
    if value is None:
        return "healthy"
    if value >= thresholds.critical:
        return "critical"
    if value >= thresholds.warning:
        return "warning"
    return "healthy"


def worst(statuses: list[Status]) -> Status:
    return max(statuses, key=_RANK.__getitem__, default="healthy")


def _message(label: str, status: Status, value: float, subject: str = "") -> str:
    target = f"{label}{f' ({subject})' if subject else ''}"
    if status == "critical":
        return f"{target} is very high at {value:.1f}%."
    if status == "warning":
        return f"{target} is elevated at {value:.1f}%."
    return f"{target} is within normal range at {value:.1f}%."


def evaluate(snapshot: dict[str, Any], settings: AppSettings) -> dict[str, Any]:
    """Return per-metric checks and an overall status for a snapshot."""
    checks: list[dict[str, Any]] = []

    cpu = snapshot["cpu"]["percent"]
    cpu_status = classify(cpu, settings.cpu)
    checks.append(
        {
            "metric": "cpu",
            "label": "CPU usage",
            "value": cpu,
            "status": cpu_status,
            "warning": settings.cpu.warning,
            "critical": settings.cpu.critical,
            "message": _message("CPU usage", cpu_status, cpu),
        }
    )

    mem = snapshot["memory"]["percent"]
    mem_status = classify(mem, settings.memory)
    checks.append(
        {
            "metric": "memory",
            "label": "Memory usage",
            "value": mem,
            "status": mem_status,
            "warning": settings.memory.warning,
            "critical": settings.memory.critical,
            "message": _message("Memory usage", mem_status, mem),
        }
    )

    partitions = snapshot["disk"]["partitions"]
    if partitions:
        fullest = max(partitions, key=lambda p: p["percent"])
        disk_status = classify(fullest["percent"], settings.disk)
        checks.append(
            {
                "metric": "disk",
                "label": "Disk usage",
                "value": fullest["percent"],
                "status": disk_status,
                "warning": settings.disk.warning,
                "critical": settings.disk.critical,
                "message": _message("Disk usage", disk_status, fullest["percent"], fullest["mountpoint"]),
                "subject": fullest["mountpoint"],
            }
        )

    battery = snapshot.get("battery") or {}
    health_pct = battery.get("health_percent")
    if health_pct is not None:
        bt = settings.battery
        if health_pct < bt.critical:
            battery_status: Status = "critical"
            text = f"Battery holds {health_pct:.1f}% of its design capacity (heavy wear; consider a replacement)."
        elif health_pct < bt.warning:
            battery_status = "warning"
            text = f"Battery holds {health_pct:.1f}% of its design capacity (noticeable wear, shorter runtime)."
        else:
            battery_status = "healthy"
            text = f"Battery holds {health_pct:.1f}% of its design capacity."
        checks.append(
            {
                "metric": "battery",
                "label": "Battery health",
                "value": health_pct,
                "status": battery_status,
                "warning": bt.warning,
                "critical": bt.critical,
                "direction": "below",
                "message": text,
            }
        )

    overall = worst([c["status"] for c in checks])
    issues = [c for c in checks if c["status"] != "healthy"]
    if not issues:
        summary = "All monitored resources are within their configured thresholds."
    else:
        summary = " ".join(c["message"] for c in issues)

    return {"status": overall, "checks": checks, "summary": summary, "disclaimer": DISCLAIMER}


def partition_statuses(partitions: list[dict[str, Any]], settings: AppSettings) -> list[dict[str, Any]]:
    return [{**p, "status": classify(p["percent"], settings.disk)} for p in partitions]
