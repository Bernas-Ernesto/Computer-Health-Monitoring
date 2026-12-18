import type { HealthStatus, Thresholds } from "../types/metrics";

export const STATUS_LABEL: Record<HealthStatus, string> = {
  healthy: "Healthy",
  warning: "Warning",
  critical: "Critical",
};

export const STATUS_COLOR: Record<HealthStatus, string> = {
  healthy: "var(--ok)",
  warning: "var(--warn)",
  critical: "var(--crit)",
};

export const STATUS_TEXT: Record<HealthStatus, string> = {
  healthy: "text-ok",
  warning: "text-warn",
  critical: "text-crit",
};

/** For metrics where *low* is bad (battery health): below warning → Warning, below critical → Critical. */
export function classifyBelow(value: number | null | undefined, t?: Thresholds | null): HealthStatus {
  if (value == null || !t) return "healthy";
  if (value < t.critical) return "critical";
  if (value < t.warning) return "warning";
  return "healthy";
}

export function classify(value: number | null | undefined, t?: Thresholds | null): HealthStatus {
  if (value == null || !t) return "healthy";
  if (value >= t.critical) return "critical";
  if (value >= t.warning) return "warning";
  return "healthy";
}
