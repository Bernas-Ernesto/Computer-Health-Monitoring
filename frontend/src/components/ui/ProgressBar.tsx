import { motion } from "motion/react";
import type { HealthStatus, Thresholds } from "../../types/metrics";
import { cn } from "../../utils/cn";
import { STATUS_COLOR } from "../../utils/status";

interface ProgressBarProps {
  value: number | null | undefined;
  status?: HealthStatus;
  color?: string;
  thresholds?: Thresholds | null;
  className?: string;
  height?: number;
  label?: string;
}

export function ProgressBar({
  value,
  status = "healthy",
  color,
  thresholds,
  className,
  height = 8,
  label,
}: ProgressBarProps) {
  const pct = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div
      className={cn("relative w-full overflow-hidden rounded-full bg-line/70", className)}
      style={{ height }}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <motion.div
        className="h-full rounded-full"
        initial={{ width: 0 }}
        animate={{ width: `${pct}%`, backgroundColor: color ?? STATUS_COLOR[status] }}
        transition={{ type: "spring", stiffness: 80, damping: 20 }}
      />
      {thresholds &&
        [thresholds.warning, thresholds.critical].map((t, i) => (
          <span
            key={i}
            className="absolute top-0 h-full w-[2px] bg-card"
            style={{ left: `${t}%` }}
            title={`${i === 0 ? "Warning" : "Critical"} threshold ${t}%`}
          />
        ))}
    </div>
  );
}
