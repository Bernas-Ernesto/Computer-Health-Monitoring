import { CircleCheck, OctagonAlert, TriangleAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { HealthStatus } from "../../types/metrics";
import { cn } from "../../utils/cn";
import { STATUS_LABEL } from "../../utils/status";

const STYLES: Record<HealthStatus, string> = {
  healthy: "text-ok bg-ok/10 border-ok/25",
  warning: "text-warn bg-warn/10 border-warn/25",
  critical: "text-crit bg-crit/10 border-crit/25",
};

const ICONS = { healthy: CircleCheck, warning: TriangleAlert, critical: OctagonAlert };

/** Status is always icon + label, never colour alone. */
export function StatusBadge({
  status,
  size = "sm",
  className,
}: {
  status: HealthStatus;
  size?: "sm" | "md";
  className?: string;
}) {
  const Icon = ICONS[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium",
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
        STYLES[status],
        className,
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={status}
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.6 }}
          transition={{ duration: 0.18 }}
          className="inline-flex items-center gap-1.5"
        >
          <Icon className={size === "sm" ? "size-3" : "size-3.5"} aria-hidden />
          {STATUS_LABEL[status]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
