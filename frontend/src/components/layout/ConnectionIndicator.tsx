import { motion } from "motion/react";
import type { ConnectionState } from "../../types/metrics";
import { cn } from "../../utils/cn";

export const CONNECTION_META: Record<ConnectionState, { label: string; color: string }> = {
  live: { label: "Connected", color: "var(--ok)" },
  connecting: { label: "Connecting…", color: "var(--accent-2)" },
  reconnecting: { label: "Reconnecting…", color: "var(--warn)" },
  offline: { label: "Disconnected", color: "var(--crit)" },
};

/** Pulsing status dot. */
export function StatusDot({ state, paused, className }: { state: ConnectionState; paused?: boolean; className?: string }) {
  const color = paused && state === "live" ? "var(--fg-subtle)" : CONNECTION_META[state].color;
  const pulse = state !== "offline" && !paused;
  return (
    <span className={cn("relative inline-flex size-2.5", className)} aria-hidden>
      {pulse && (
        <motion.span
          className="absolute inset-0 rounded-full"
          style={{ background: color }}
          animate={{ scale: [1, 2.2], opacity: [0.5, 0] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
        />
      )}
      <span className="relative inline-flex size-2.5 rounded-full" style={{ background: color }} />
    </span>
  );
}
