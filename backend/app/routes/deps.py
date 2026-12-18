"""Dependency accessors for services stored on ``app.state``."""

from __future__ import annotations

from fastapi import Request

from app.services.reports import ReportService
from app.services.sampler import MonitorSampler
from app.services.settings_store import SettingsStore


def get_sampler(request: Request) -> MonitorSampler:
    return request.app.state.sampler


def get_settings_store(request: Request) -> SettingsStore:
    return request.app.state.settings_store


def get_reports(request: Request) -> ReportService:
    return request.app.state.reports
