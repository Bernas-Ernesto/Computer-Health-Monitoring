"""Validated, persisted application settings."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field, model_validator


class Thresholds(BaseModel):
    """Utilisation percentages at which a metric becomes Warning / Critical."""

    model_config = ConfigDict(extra="forbid")

    warning: float = Field(ge=1, le=99, description="Warning starts at this percentage.")
    critical: float = Field(ge=2, le=100, description="Critical starts at this percentage.")

    @model_validator(mode="after")
    def _check_order(self) -> "Thresholds":
        if self.warning >= self.critical:
            raise ValueError("warning threshold must be lower than critical threshold")
        return self


class BatteryThresholds(BaseModel):
    """Battery health (% of design capacity) *below* which it is Warning / Critical."""

    model_config = ConfigDict(extra="forbid")

    warning: float = Field(default=80, ge=2, le=100, description="Warning below this health percentage.")
    critical: float = Field(default=50, ge=1, le=99, description="Critical below this health percentage.")

    @model_validator(mode="after")
    def _check_order(self) -> "BatteryThresholds":
        if self.critical >= self.warning:
            raise ValueError("battery critical threshold must be lower than warning threshold")
        return self


class AutoReportSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    enabled: bool = False
    interval_hours: int = Field(default=24, ge=1, le=168)


class AppSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    refresh_interval: float = Field(
        default=2.0, ge=0.5, le=60, description="Seconds between monitoring samples."
    )
    cpu: Thresholds = Thresholds(warning=70, critical=90)
    memory: Thresholds = Thresholds(warning=75, critical=90)
    disk: Thresholds = Thresholds(warning=80, critical=90)
    battery: BatteryThresholds = BatteryThresholds()
    auto_report: AutoReportSettings = AutoReportSettings()
