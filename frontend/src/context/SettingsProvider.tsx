import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../services/api";
import type { AppSettings } from "../types/metrics";
import { SettingsContext, type Theme } from "./contexts";

const THEME_KEY = "chm-theme";
const SETTINGS_CACHE_KEY = "chm-settings-cache";

function readTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

function readCachedSettings(): AppSettings | null {
  try {
    const raw = localStorage.getItem(SETTINGS_CACHE_KEY);
    return raw ? (JSON.parse(raw) as AppSettings) : null;
  } catch {
    return null;
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  // Settings live on the backend (they drive sampling and health checks) and are
  // cached locally so the UI can show them even before the backend answers.
  const [settings, setSettings] = useState<AppSettings | null>(readCachedSettings);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [theme, setThemeState] = useState<Theme>(readTheme);

  const store = useCallback((next: AppSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      store(await api.getSettings());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, [store]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* storage unavailable */
    }
  }, [theme]);

  const save = useCallback(
    async (next: AppSettings) => {
      const saved = await api.saveSettings(next);
      store(saved);
      setError(null);
      return saved;
    },
    [store],
  );

  const reset = useCallback(async () => {
    const saved = await api.resetSettings();
    store(saved);
    return saved;
  }, [store]);

  const value = useMemo(
    () => ({ settings, loading, error, save, reset, reload, theme, setTheme: setThemeState }),
    [settings, loading, error, save, reset, reload, theme],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}
