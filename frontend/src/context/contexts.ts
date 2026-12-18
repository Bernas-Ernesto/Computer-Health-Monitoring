import { createContext } from "react";
import type {
  Alert,
  AppSettings,
  ConnectionState,
  HistoryPoint,
  Snapshot,
  SystemInfo,
} from "../types/metrics";

export interface MonitorContextValue {
  snapshot: Snapshot | null;
  history: HistoryPoint[];
  info: SystemInfo | null;
  connection: ConnectionState;
  lastUpdate: number | null;
  paused: boolean;
  setPaused: (paused: boolean) => void;
  requestRefresh: () => void;
  reconnect: () => void;
  alerts: Alert[];
  unreadCount: number;
  markAllRead: () => void;
  dismissAlert: (id: string) => void;
  clearAlerts: () => void;
}

export const MonitorContext = createContext<MonitorContextValue | null>(null);

export type Theme = "dark" | "light";

export interface SettingsContextValue {
  settings: AppSettings | null;
  loading: boolean;
  error: string | null;
  save: (settings: AppSettings) => Promise<AppSettings>;
  reset: () => Promise<AppSettings>;
  reload: () => Promise<void>;
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

export const SettingsContext = createContext<SettingsContextValue | null>(null);

export interface TermsContextValue {
  /** ISO timestamp of acceptance of the current terms version. */
  acceptedAt: string | null;
  withdraw: () => void;
}

export const TermsContext = createContext<TermsContextValue | null>(null);
