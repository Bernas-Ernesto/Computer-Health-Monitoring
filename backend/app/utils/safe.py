"""Helpers for calling psutil functions that may be unsupported on a platform."""

from __future__ import annotations

import logging
from typing import Callable, TypeVar

import psutil

log = logging.getLogger(__name__)

T = TypeVar("T")

# Errors that mean "this metric is not available here", not "the app is broken".
UNAVAILABLE_ERRORS = (
    NotImplementedError,
    AttributeError,
    PermissionError,
    FileNotFoundError,
    OSError,
    RuntimeError,
    psutil.Error,
)


def safe_call(fn: Callable[[], T], default: T | None = None, label: str = "") -> T | None:
    """Run ``fn`` and return ``default`` if the metric is unavailable on this system."""
    try:
        return fn()
    except UNAVAILABLE_ERRORS as exc:  # pragma: no cover - platform dependent
        log.debug("Metric unavailable (%s): %s", label or getattr(fn, "__name__", "?"), exc)
        return default
