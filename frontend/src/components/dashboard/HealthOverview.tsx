import { BatteryMedium, Clock, Cpu, HardDrive, Info, Layers, MemoryStick, ShieldCheck, ShieldAlert, ShieldX } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Link } from "react-router-dom";
import type { HealthStatus, MetricKey, Snapshot } from "../../types/metrics";
import { cn } from "../../utils/cn";
import { formatDuration, formatNumber } from "../../utils/format";
import { STATUS_COLOR, STATUS_LABEL, STATUS_TEXT } from "../../utils/status";
import { Card } from "../ui/Card";
import { ProgressBar } from "../ui/ProgressBar";
import { StatusBadge } from "../ui/StatusBadge";

const SHIELD: Record<HealthStatus, typeof ShieldCheck> = {
  healthy: ShieldCheck,
  warning: ShieldAlert,
  critical: ShieldX,
};

const METRIC_ICON: Record<MetricKey, typeof Cpu> = { cpu: Cpu, memory: MemoryStick, disk: HardDrive, battery: BatteryMedium };
const METRIC_LINK: Record<MetricKey, string> = { cpu: "/cpu", memory: "/memory", disk: "/disk", battery: "/battery" };

export function HealthOverview({ snapshot }: { snapshot: Snapshot }) {
  const { health, system } = snapshot;
  const Shield = SHIELD[health.status];

  return (
    <Card hover={false} className="overflow-hidden" bodyClassName="p-0">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07] transition-colors duration-700"
        style={{ background: `radial-gradient(120% 140% at 0% 0%, ${STATUS_COLOR[health.status]}, transparent 55%)` }}
      />
      <div className="relative grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:p-6">
        {/* Overall status */}
        <div className="flex items-start gap-4">
          <motion.span
            key={health.status}
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 18 }}
            className={cn("grid size-14 shrink-0 place-items-center rounded-2xl border", STATUS_TEXT[health.status])}
            style={{ borderColor: `color-mix(in srgb, ${STATUS_COLOR[health.status]} 30%, transparent)`, background: `color-mix(in srgb, ${STATUS_COLOR[health.status]} 10%, transparent)` }}
          >
            <Shield className="size-7" />
          </motion.span>
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wider text-fg-subtle">System health</p>
            <AnimatePresence mode="wait" initial={false}>
              <motion.h2
                key={health.status}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className={cn("mt-0.5 text-2xl font-semibold tracking-tight", STATUS_TEXT[health.status])}
              >
                {STATUS_LABEL[health.status]}
              </motion.h2>
            </AnimatePresence>
            <p className="mt-1.5 text-sm text-fg-muted">{health.summary}</p>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-fg-subtle">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-3.5" /> Uptime <b className="font-semibold text-fg tabular">{formatDuration(system.uptime_seconds)}</b>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Layers className="size-3.5" /> Processes <b className="font-semibold text-fg tabular">{formatNumber(system.process_count)}</b>
              </span>
            </div>
          </div>
        </div>

        {/* Per-metric checks */}
        <div className="space-y-3.5">
          {health.checks.map((check) => {
            const Icon = METRIC_ICON[check.metric];
            return (
              <Link key={check.metric} to={METRIC_LINK[check.metric]} className="group block rounded-xl p-2 -m-2 transition-colors hover:bg-surface/70">
                <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2 text-fg-muted group-hover:text-fg">
                    <Icon className="size-4 shrink-0" />
                    <span className="truncate">
                      {check.label}
                      {check.subject && <span className="text-fg-subtle"> · {check.subject}</span>}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="font-semibold text-fg tabular">{check.value.toFixed(1)}%</span>
                    <StatusBadge status={check.status} />
                  </span>
                </div>
                <ProgressBar
                  value={check.value}
                  status={check.status}
                  thresholds={{ warning: check.warning, critical: check.critical }}
                  label={`${check.label} ${check.value.toFixed(1)}%`}
                  height={6}
                />
              </Link>
            );
          })}
          <p className="flex items-start gap-1.5 pt-1 text-[11px] leading-relaxed text-fg-subtle">
            <Info className="mt-px size-3 shrink-0" />
            {health.disclaimer}
          </p>
        </div>
      </div>
    </Card>
  );
}
