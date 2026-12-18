import { motion } from "motion/react";
import { Activity, Database, MemoryStick } from "lucide-react";
import { TimeSeriesChart } from "../components/charts/TimeSeriesChart";
import { LivePage } from "../components/layout/Page";
import { AnimatedNumber } from "../components/ui/AnimatedNumber";
import { Card } from "../components/ui/Card";
import { CircularGauge } from "../components/ui/CircularGauge";
import { ProgressBar } from "../components/ui/ProgressBar";
import { Segmented } from "../components/ui/Segmented";
import { KpiTile } from "../components/ui/Stat";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useMonitor } from "../hooks/useMonitor";
import { useSettings } from "../hooks/useSettings";
import { TIME_RANGES, useTimeRange } from "../hooks/useTimeRange";
import { formatBytes, formatPercent } from "../utils/format";

export default function MemoryPage() {
  const { history } = useMonitor();
  const { settings } = useSettings();
  const { range, setRange, data } = useTimeRange(history, "5m");
  const values = data.map((p) => p.memory);
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const peak = values.length ? Math.max(...values) : null;

  return (
    <LivePage title="Memory Monitoring" description="Physical RAM and swap / page-file usage.">
      {(snapshot) => {
        const { memory } = snapshot;
        const status = snapshot.health.checks.find((c) => c.metric === "memory")?.status ?? "healthy";
        const hasSwap = !!memory.swap;
        return (
          <>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
              <Card title="RAM in use" icon={<MemoryStick className="size-4" />} action={<StatusBadge status={status} size="md" />}>
                <div className="flex justify-center py-2">
                  <CircularGauge value={memory.percent} status={status} label="Memory" size={184} thresholds={settings?.memory} />
                </div>
                <p className="mt-3 text-center text-xs text-fg-subtle">
                  Warning at {settings?.memory.warning ?? "—"}% · Critical at {settings?.memory.critical ?? "—"}%
                </p>
              </Card>

              <motion.div variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }} className="grid content-start gap-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <KpiTile label="Total" value={formatBytes(memory.total)} hint="Installed physical memory" />
                  <KpiTile label="Used" value={<AnimatedNumber value={memory.used} format={(v) => formatBytes(v)} />} hint={`Avg ${formatPercent(avg)} · Peak ${formatPercent(peak)}`} />
                  <KpiTile label="Available" value={<AnimatedNumber value={memory.available} format={(v) => formatBytes(v)} />} hint="Can be given to apps instantly" />
                </div>
                <div className="rounded-xl border border-line bg-surface/60 p-4">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="text-fg-subtle">Physical memory</span>
                    <span className="font-semibold text-fg tabular">
                      {formatBytes(memory.used)} / {formatBytes(memory.total)}
                    </span>
                  </div>
                  <ProgressBar value={memory.percent} status={status} thresholds={settings?.memory} height={10} label="Physical memory used" />
                </div>
                <div className="rounded-xl border border-line bg-surface/60 p-4">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-fg-subtle">
                      <Database className="size-3.5" /> Swap / page file
                    </span>
                    <span className="font-semibold text-fg tabular">
                      {hasSwap ? `${formatBytes(memory.swap!.used)} / ${formatBytes(memory.swap!.total)} (${memory.swap!.percent.toFixed(1)}%)` : "Not configured"}
                    </span>
                  </div>
                  <ProgressBar value={memory.swap?.percent ?? 0} color="var(--series-2)" height={10} label="Swap used" />
                </div>
              </motion.div>
            </div>

            <Card
              title="Memory usage history"
              subtitle={hasSwap ? "RAM and swap, percent of capacity" : "RAM, percent of capacity"}
              icon={<Activity className="size-4" />}
              action={<Segmented ariaLabel="Time range" options={TIME_RANGES} value={range} onChange={setRange} />}
            >
              <TimeSeriesChart
                data={data}
                height={300}
                kind="percent"
                thresholds={hasSwap ? undefined : settings?.memory}
                series={
                  hasSwap
                    ? [
                        { key: "memory", name: "RAM", color: "var(--series-1)" },
                        { key: "swap", name: "Swap", color: "var(--series-2)" },
                      ]
                    : [{ key: "memory", name: "RAM", color: "var(--series-1)" }]
                }
                ariaLabel="Memory usage history"
              />
            </Card>
          </>
        );
      }}
    </LivePage>
  );
}
