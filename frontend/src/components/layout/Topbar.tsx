import { Bell, Menu, Monitor, Moon, Pause, Play, RefreshCw, Settings, Sun } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useMonitor } from "../../hooks/useMonitor";
import { useNow } from "../../hooks/useNow";
import { useSettings } from "../../hooks/useSettings";
import { cn } from "../../utils/cn";
import { formatRelative } from "../../utils/format";
import { CONNECTION_META, StatusDot } from "./ConnectionIndicator";

function IconButton({
  label,
  onClick,
  children,
  className,
  disabled,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <motion.button
      whileTap={{ scale: 0.92 }}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn(
        "relative grid size-9 place-items-center rounded-lg border border-line bg-card text-fg-muted transition-colors hover:border-line-strong hover:text-fg disabled:opacity-40",
        className,
      )}
    >
      {children}
    </motion.button>
  );
}

export function Topbar({ onOpenMenu, onOpenNotifications }: { onOpenMenu: () => void; onOpenNotifications: () => void }) {
  const { info, connection, paused, setPaused, lastUpdate, unreadCount, requestRefresh } = useMonitor();
  const { theme, setTheme } = useSettings();
  const navigate = useNavigate();
  const now = useNow(1000);

  const statusLabel = paused && connection === "live" ? "Paused" : connection === "live" ? "Live monitoring" : CONNECTION_META[connection].label;

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-bg/80 px-4 backdrop-blur-md sm:px-6">
      <IconButton label="Open navigation" onClick={onOpenMenu} className="lg:hidden">
        <Menu className="size-4" />
      </IconButton>

      {/* Host identity */}
      <div className="flex min-w-0 items-center gap-3">
        <span className="hidden size-9 shrink-0 place-items-center rounded-lg border border-line bg-card text-fg-muted sm:grid">
          <Monitor className="size-4" />
        </span>
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-semibold text-fg">{info?.hostname ?? "—"}</div>
          <div className="truncate text-xs text-fg-subtle">
            {info ? `${info.os_name} ${info.os_release} · ${info.architecture ?? ""}` : "Detecting system…"}
          </div>
        </div>
      </div>

      <div className="ml-auto flex items-center gap-2">
        {/* Monitoring status */}
        <div className="hidden items-center gap-2.5 rounded-lg border border-line bg-card px-3 py-1.5 md:flex" role="status" aria-live="polite">
          <StatusDot state={connection} paused={paused} />
          <div className="leading-tight">
            <div className="text-xs font-medium text-fg">{statusLabel}</div>
            <div className="text-[11px] text-fg-subtle tabular">Updated {formatRelative(lastUpdate, now)}</div>
          </div>
        </div>

        <IconButton
          label={paused ? "Resume live updates" : "Pause live updates"}
          onClick={() => setPaused(!paused)}
          disabled={connection !== "live"}
        >
          {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
        </IconButton>
        <IconButton label="Sample now" onClick={requestRefresh} disabled={connection !== "live" || paused} className="hidden sm:grid">
          <RefreshCw className="size-4" />
        </IconButton>

        <IconButton label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={theme}
              initial={{ rotate: -90, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: 90, opacity: 0 }}
              transition={{ duration: 0.18 }}
            >
              {theme === "dark" ? <Moon className="size-4" /> : <Sun className="size-4" />}
            </motion.span>
          </AnimatePresence>
        </IconButton>

        <IconButton label={`Notifications${unreadCount ? ` (${unreadCount} unread)` : ""}`} onClick={onOpenNotifications}>
          <motion.span
            key={unreadCount}
            animate={unreadCount ? { rotate: [0, -14, 12, -8, 6, 0] } : undefined}
            transition={{ duration: 0.6 }}
          >
            <Bell className="size-4" />
          </motion.span>
          <AnimatePresence>
            {unreadCount > 0 && (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0 }}
                transition={{ type: "spring", stiffness: 500, damping: 22 }}
                className="absolute -right-1.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-crit px-1 text-[10px] font-semibold text-white tabular"
              >
                {unreadCount > 9 ? "9+" : unreadCount}
              </motion.span>
            )}
          </AnimatePresence>
        </IconButton>

        <IconButton label="Application settings" onClick={() => navigate("/settings")}>
          <Settings className="size-4" />
        </IconButton>
      </div>
    </header>
  );
}
