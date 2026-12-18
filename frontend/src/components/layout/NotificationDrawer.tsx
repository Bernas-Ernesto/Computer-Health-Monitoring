import { BellOff, CheckCheck, CircleCheck, OctagonAlert, Trash2, TriangleAlert, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useMonitor } from "../../hooks/useMonitor";
import { useNow } from "../../hooks/useNow";
import type { HealthStatus } from "../../types/metrics";
import { cn } from "../../utils/cn";
import { formatRelative } from "../../utils/format";
import { STATUS_LABEL, STATUS_TEXT } from "../../utils/status";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/States";

const ICON: Record<HealthStatus, typeof CircleCheck> = {
  healthy: CircleCheck,
  warning: TriangleAlert,
  critical: OctagonAlert,
};

export function NotificationDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { alerts, markAllRead, dismissAlert, clearAlerts, unreadCount } = useMonitor();
  const now = useNow(10000);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <motion.div
            className="absolute inset-0 bg-black/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            role="dialog"
            aria-label="Notifications"
            className="absolute right-0 top-0 flex h-full w-full max-w-sm flex-col border-l border-line bg-card shadow-2xl"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 36 }}
          >
            <header className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-fg">Notifications</h2>
                <p className="text-xs text-fg-subtle">
                  {unreadCount ? `${unreadCount} unread` : "Threshold alerts and recoveries"}
                </p>
              </div>
              <button onClick={onClose} className="rounded-lg p-1.5 text-fg-subtle hover:bg-surface hover:text-fg" aria-label="Close notifications">
                <X className="size-4" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto">
              {alerts.length === 0 ? (
                <EmptyState
                  icon={<BellOff className="size-5" />}
                  title="No alerts"
                  message="You'll be notified here when CPU, memory or disk usage crosses your configured thresholds."
                />
              ) : (
                <ul className="divide-y divide-line">
                  <AnimatePresence initial={false}>
                    {alerts.map((alert) => {
                      const Icon = ICON[alert.status];
                      return (
                        <motion.li
                          key={alert.id}
                          layout
                          initial={{ opacity: 0, x: 24 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 24, height: 0 }}
                          className={cn("group flex gap-3 px-5 py-3.5", !alert.read && "bg-accent/[0.04]")}
                        >
                          <Icon className={cn("mt-0.5 size-4 shrink-0", STATUS_TEXT[alert.status])} />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm text-fg">{alert.message}</p>
                            <p className="mt-0.5 text-xs text-fg-subtle">
                              {STATUS_LABEL[alert.status]} · {formatRelative(alert.time, now)}
                            </p>
                          </div>
                          {!alert.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent" aria-label="Unread" />}
                          <button
                            onClick={() => dismissAlert(alert.id)}
                            className="shrink-0 self-start rounded p-1 text-fg-subtle opacity-0 transition-opacity hover:text-fg group-hover:opacity-100 focus:opacity-100"
                            aria-label="Dismiss notification"
                          >
                            <X className="size-3.5" />
                          </button>
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
              )}
            </div>

            {alerts.length > 0 && (
              <footer className="flex gap-2 border-t border-line p-4">
                <Button size="sm" className="flex-1" onClick={markAllRead} disabled={!unreadCount} icon={<CheckCheck className="size-3.5" />}>
                  Mark all read
                </Button>
                <Button size="sm" variant="ghost" onClick={clearAlerts} icon={<Trash2 className="size-3.5" />}>
                  Clear
                </Button>
              </footer>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
