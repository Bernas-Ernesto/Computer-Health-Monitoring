"""Human-readable formatting used by report exports."""

from __future__ import annotations

_UNITS = ("B", "KB", "MB", "GB", "TB", "PB")


def format_bytes(value: float | int | None, precision: int = 1) -> str:
    if value is None:
        return "Unavailable"
    size = float(value)
    for unit in _UNITS:
        if abs(size) < 1024 or unit == _UNITS[-1]:
            return f"{size:.{precision}f} {unit}" if unit != "B" else f"{int(size)} B"
        size /= 1024
    return f"{size:.{precision}f} PB"  # pragma: no cover


def format_rate(value: float | int | None) -> str:
    if value is None:
        return "Unavailable"
    return f"{format_bytes(value)}/s"


def format_duration(seconds: float | int | None) -> str:
    if seconds is None:
        return "Unavailable"
    seconds = int(seconds)
    days, rem = divmod(seconds, 86400)
    hours, rem = divmod(rem, 3600)
    minutes, secs = divmod(rem, 60)
    parts = []
    if days:
        parts.append(f"{days}d")
    if hours or days:
        parts.append(f"{hours}h")
    if minutes or hours or days:
        parts.append(f"{minutes}m")
    parts.append(f"{secs}s")
    return " ".join(parts)


def format_percent(value: float | int | None) -> str:
    if value is None:
        return "Unavailable"
    return f"{float(value):.1f}%"
