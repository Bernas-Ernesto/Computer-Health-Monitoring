import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, monitorSocketUrl } from "../services/api";
import type {
  Alert,
  ConnectionState,
  HealthStatus,
  HistoryPoint,
  MetricKey,
  Snapshot,
  SystemInfo,
} from "../types/metrics";
import { MonitorContext } from "./contexts";

const MAX_HISTORY = 600;
const MAX_ALERTS = 50;
const ALERTS_KEY = "chm-alerts";
const LAST_STATUS_KEY = "chm-last-status";

type ServerMessage =
  | { type: "hello"; history: HistoryPoint[]; data: Snapshot }
  | { type: "snapshot"; data: Snapshot }
  | { type: "pong" };

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function persist(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}

function toPoint(s: Snapshot): HistoryPoint {
  return {
    t: s.epoch,
    cpu: s.cpu.percent,
    memory: s.memory.percent,
    swap: s.memory.swap?.percent ?? null,
    disk: s.disk.percent,
    upload: s.network.upload_speed,
    download: s.network.download_speed,
    read: s.disk.io?.read_speed ?? null,
    write: s.disk.io?.write_speed ?? null,
    battery: s.battery?.percent ?? null,
    battery_power: s.battery?.power_w ?? null,
  };
}

const RECOVERY_LABEL: Record<MetricKey, string> = {
  cpu: "CPU usage is back within normal range.",
  memory: "Memory usage is back within normal range.",
  disk: "Disk usage is back within normal range.",
  battery: "Battery health is back above your warning threshold.",
};

export function MonitorProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [connection, setConnection] = useState<ConnectionState>("connecting");
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const [paused, setPausedState] = useState(false);
  const [alerts, setAlerts] = useState<Alert[]>(() => load<Alert[]>(ALERTS_KEY, []));

  const socketRef = useRef<WebSocket | null>(null);
  const retryRef = useRef(0);
  const retryTimer = useRef<number | undefined>(undefined);
  const pausedRef = useRef(false);
  const latestRef = useRef<Snapshot | null>(null);
  const historyRef = useRef<HistoryPoint[]>([]);
  const lastStatusRef = useRef<Partial<Record<MetricKey, HealthStatus>>>(
    load<Partial<Record<MetricKey, HealthStatus>>>(LAST_STATUS_KEY, {}),
  );
  const [connectNonce, setConnectNonce] = useState(0);

  // ---------------------------------------------------------------- alerts
  const evaluateAlerts = useCallback((s: Snapshot) => {
    const fresh: Alert[] = [];
    for (const check of s.health.checks) {
      const previous = lastStatusRef.current[check.metric];
      if (previous === check.status) continue;
      const firstSeen = previous === undefined;
      if (check.status !== "healthy" || (!firstSeen && previous !== "healthy")) {
        fresh.push({
          id: `${check.metric}-${s.epoch}`,
          metric: check.metric,
          status: check.status,
          message: check.status === "healthy" ? RECOVERY_LABEL[check.metric] : check.message,
          time: s.epoch * 1000,
          read: false,
        });
      }
      lastStatusRef.current[check.metric] = check.status;
    }
    if (fresh.length) {
      persist(LAST_STATUS_KEY, lastStatusRef.current);
      setAlerts((prev) => {
        const next = [...fresh.reverse(), ...prev].slice(0, MAX_ALERTS);
        persist(ALERTS_KEY, next);
        return next;
      });
    } else {
      persist(LAST_STATUS_KEY, lastStatusRef.current);
    }
  }, []);

  const flush = useCallback(() => {
    setSnapshot(latestRef.current);
    setHistory(historyRef.current);
    setLastUpdate(Date.now());
  }, []);

  // ------------------------------------------------------------- websocket
  useEffect(() => {
    let disposed = false;

    const scheduleReconnect = () => {
      if (disposed) return;
      retryRef.current += 1;
      setConnection(retryRef.current > 3 ? "offline" : "reconnecting");
      const delay = Math.min(15000, 1000 * 2 ** Math.min(retryRef.current - 1, 4));
      retryTimer.current = window.setTimeout(connect, delay);
    };

    function connect() {
      if (disposed) return;
      let ws: WebSocket;
      try {
        ws = new WebSocket(monitorSocketUrl());
      } catch {
        scheduleReconnect();
        return;
      }
      socketRef.current = ws;

      ws.onopen = () => {
        retryRef.current = 0;
        setConnection("live");
        api.info().then(setInfo).catch(() => undefined);
      };

      ws.onmessage = (event) => {
        let message: ServerMessage;
        try {
          message = JSON.parse(event.data as string) as ServerMessage;
        } catch {
          return;
        }
        if (message.type === "pong") return;
        const data = message.data;
        latestRef.current = data;
        if (message.type === "hello") {
          historyRef.current = message.history.slice(-MAX_HISTORY);
        } else {
          const last = historyRef.current[historyRef.current.length - 1];
          if (!last || last.t !== data.epoch) {
            historyRef.current = [...historyRef.current, toPoint(data)].slice(-MAX_HISTORY);
          }
        }
        evaluateAlerts(data);
        if (!pausedRef.current) flush();
      };

      ws.onclose = () => {
        if (socketRef.current === ws) socketRef.current = null;
        scheduleReconnect();
      };
      ws.onerror = () => ws.close();
    }

    connect();
    const heartbeat = window.setInterval(() => {
      if (socketRef.current?.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({ type: "ping" }));
      }
    }, 25000);

    return () => {
      disposed = true;
      window.clearTimeout(retryTimer.current);
      window.clearInterval(heartbeat);
      const ws = socketRef.current;
      socketRef.current = null;
      if (ws) {
        ws.onclose = null;
        ws.close();
      }
    };
  }, [connectNonce, evaluateAlerts, flush]);

  // --------------------------------------------------------------- actions
  const setPaused = useCallback(
    (value: boolean) => {
      pausedRef.current = value;
      setPausedState(value);
      if (!value) flush();
    },
    [flush],
  );

  const requestRefresh = useCallback(() => {
    const ws = socketRef.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "refresh" }));
  }, []);

  const reconnect = useCallback(() => {
    retryRef.current = 0;
    setConnection("connecting");
    setConnectNonce((n) => n + 1);
  }, []);

  const updateAlerts = useCallback((fn: (prev: Alert[]) => Alert[]) => {
    setAlerts((prev) => {
      const next = fn(prev);
      persist(ALERTS_KEY, next);
      return next;
    });
  }, []);

  const markAllRead = useCallback(
    () => updateAlerts((prev) => prev.map((a) => ({ ...a, read: true }))),
    [updateAlerts],
  );
  const dismissAlert = useCallback(
    (id: string) => updateAlerts((prev) => prev.filter((a) => a.id !== id)),
    [updateAlerts],
  );
  const clearAlerts = useCallback(() => updateAlerts(() => []), [updateAlerts]);

  const value = useMemo(
    () => ({
      snapshot,
      history,
      info,
      connection,
      lastUpdate,
      paused,
      setPaused,
      requestRefresh,
      reconnect,
      alerts,
      unreadCount: alerts.filter((a) => !a.read).length,
      markAllRead,
      dismissAlert,
      clearAlerts,
    }),
    [
      snapshot,
      history,
      info,
      connection,
      lastUpdate,
      paused,
      setPaused,
      requestRefresh,
      reconnect,
      alerts,
      markAllRead,
      dismissAlert,
      clearAlerts,
    ],
  );

  return <MonitorContext.Provider value={value}>{children}</MonitorContext.Provider>;
}
