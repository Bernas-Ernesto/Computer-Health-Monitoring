import type { ReactNode } from "react";
import { cn } from "../../utils/cn";

/** Label/value pair used inside cards. */
export function Stat({
  label,
  value,
  hint,
  className,
  swatch,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  className?: string;
  swatch?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="flex items-center gap-1.5 text-xs text-fg-subtle">
        {swatch && <span className="size-2 rounded-full" style={{ background: swatch }} aria-hidden />}
        {label}
      </dt>
      <dd className="mt-0.5 truncate text-sm font-semibold text-fg tabular">{value}</dd>
      {hint && <dd className="truncate text-[11px] text-fg-subtle">{hint}</dd>}
    </div>
  );
}

/** Large KPI tile for detail pages. */
export function KpiTile({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface/60 p-4">
      <div className="flex items-center justify-between text-xs text-fg-subtle">
        <span>{label}</span>
        {icon && <span className="text-fg-subtle">{icon}</span>}
      </div>
      <div className="mt-2 truncate text-xl font-semibold tracking-tight text-fg tabular">{value}</div>
      {hint && <div className="mt-0.5 truncate text-xs text-fg-subtle">{hint}</div>}
    </div>
  );
}
