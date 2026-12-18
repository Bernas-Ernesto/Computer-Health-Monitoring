import type {
  AppSettings,
  HistoryPoint,
  Report,
  ReportSummary,
  Snapshot,
  SystemInfo,
} from "../types/metrics";

/** Empty = same origin (Vite dev proxy, or the backend serving the built UI). */
const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") ?? "";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function describeDetail(detail: unknown): string | null {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d) => {
        const item = d as { loc?: (string | number)[]; msg?: string };
        const field = item.loc?.filter((p) => p !== "body").join(".");
        return field ? `${field}: ${item.msg}` : item.msg;
      })
      .join("; ");
  }
  return null;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new ApiError("Cannot reach the monitoring service. Is the backend running?", 0);
  }
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      message = describeDetail(body.detail) ?? message;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(message, response.status);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const api = {
  overview: () => request<Snapshot>("/api/system/overview"),
  info: () => request<SystemInfo>("/api/system/info"),
  history: () => request<HistoryPoint[]>("/api/system/history"),

  getSettings: () => request<AppSettings>("/api/settings"),
  saveSettings: (settings: AppSettings) =>
    request<AppSettings>("/api/settings", { method: "PUT", body: JSON.stringify(settings) }),
  resetSettings: () => request<AppSettings>("/api/settings/reset", { method: "POST" }),

  listReports: () => request<ReportSummary[]>("/api/reports"),
  createReport: () => request<Report>("/api/reports", { method: "POST" }),
  getReport: (id: string) => request<Report>(`/api/reports/${encodeURIComponent(id)}`),
  deleteReport: (id: string) =>
    request<void>(`/api/reports/${encodeURIComponent(id)}`, { method: "DELETE" }),
  reportDownloadUrl: (id: string, format: "pdf" | "csv") =>
    `${API_BASE}/api/reports/${encodeURIComponent(id)}/download?format=${format}`,
};

export function monitorSocketUrl(): string {
  if (API_BASE) return `${API_BASE.replace(/^http/, "ws")}/ws/monitor`;
  const protocol = window.location.protocol === "https:" ? "wss" : "ws";
  return `${protocol}://${window.location.host}/ws/monitor`;
}
