import { motion } from "motion/react";
import { Activity, Cpu, Gauge, Layers } from "lucide-react";
import { TimeSeriesChart } from "../components/charts/TimeSeriesChart";
import { LivePage } from "../components/layout/Page";
import { AnimatedNumber } from "../components/ui/AnimatedNumber";
import { Card } from "../components/ui/Card";
import { CircularGauge } from "../components/ui/CircularGauge";
import { Segmented } from "../components/ui/Segmented";
import { KpiTile } from "../components/ui/Stat";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useMonitor } from "../hooks/useMonitor";
import { useSettings } from "../hooks/useSettings";
import { TIME_RANGES, useTimeRange } from "../hooks/useTimeRange";
import { formatMhz, formatPercent } from "../utils/format";
import { classify, STATUS_COLOR } from "../utils/status";

export default function CpuPage() {
  const { history } = useMonitor();
  const { settings } = useSettings();
  const { range, setRange, data } = useTimeRange(history, "5m");

  const values = data.map((p) => p.cpu);
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const peak = values.length ? Math.max(...values) : null;

  return (
    <LivePage title="CPU Monitoring" description="Processor utilization, per-core load and clock frequency.">
      {(snapshot) => {
        const { cpu } = snapshot;
        const status = snapshot.health.checks.find((c) => c.metric === "cpu")?.status ?? "healthy";
        return (
          <>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
              <Card title="Current load" icon={<Gauge className="size-4" />} action={<StatusBadge status={status} size="md" />}>
                <div className="flex justify-center py-2">
                  <CircularGauge value={cpu.percent} status={status} label="CPU" size={184} thresholds={settings?.cpu} />
                </div>
                <p className="mt-3 text-center text-xs text-fg-subtle">
                  Warning at {settings?.cpu.warning ?? "—"}% · Critical at {settings?.cpu.critical ?? "—"}%
                </p>
              </Card>

              <motion.div variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }} className="grid content-start gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <KpiTile label="Utilization" icon={<Activity className="size-3.5" />} value={<AnimatedNumber value={cpu.percent} format={(v) => `${v.toFixed(1)}%`} />} hint={`Avg ${formatPercent(avg)} · Peak ${formatPercent(peak)}`} />
                <KpiTile label="Cores / threads" icon={<Layers className="size-3.5" />} value={`${cpu.cores_physical ?? "—"} / ${cpu.cores_logical}`} hint="Physical / logical" />
                <KpiTile
                  label="Frequency"
                  icon={<Cpu className="size-3.5" />}
                  value={formatMhz(cpu.frequency?.current)}
                  hint={cpu.frequency?.max ? `Max ${formatMhz(cpu.frequency.max)}` : "Not reported by this system"}
                />
                <KpiTile
                  label="Load average"
                  value={cpu.load_avg ? cpu.load_avg.join(" · ") : "N/A"}
                  hint={cpu.load_avg ? "1 · 5 · 15 min" : "Not available on Windows"}
                />
                <div className="rounded-xl border border-line bg-surface/60 p-4 sm:col-span-2 xl:col-span-4">
                  <div className="text-xs text-fg-subtle">Processor model</div>
                  <div className="mt-1 truncate text-sm font-semibold text-fg">{cpu.model ?? "Unavailable"}</div>
                </div>
              </motion.div>
            </div>

            <Card
              title="CPU usage history"
              subtitle="Dashed lines mark your warning and critical thresholds"
              icon={<Activity className="size-4" />}
              action={<Segmented ariaLabel="Time range" options={TIME_RANGES} value={range} onChange={setRange} />}
            >
              <TimeSeriesChart
                data={data}
                height={300}
                kind="percent"
                thresholds={settings?.cpu}
                series={[{ key: "cpu", name: "CPU", color: "var(--series-1)" }]}
                ariaLabel="CPU usage history"
              />
            </Card>

            <Card title="Per-core utilization" subtitle={`${cpu.per_core.length} logical processors`} icon={<Layers className="size-4" />}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6 2xl:grid-cols-8">
                {cpu.per_core.map((value, i) => {
                  const coreStatus = classify(value, settings?.cpu);
                  return (
                    <div key={i} className="rounded-xl border border-line bg-surface/60 p-3">
                      <div className="flex items-center justify-between text-[11px] text-fg-subtle">
                        <span>Core {i}</span>
                        <span className="font-semibold text-fg tabular">{value.toFixed(0)}%</span>
                      </div>
                      <div className="mt-2.5 flex h-14 items-end overflow-hidden rounded-md bg-line/60" role="img" aria-label={`Core ${i} at ${value.toFixed(0)} percent`}>
                        <motion.div
                          className="w-full rounded-t-[4px]"
                          initial={{ height: 0 }}
                          animate={{ height: `${Math.max(2, value)}%`, backgroundColor: coreStatus === "healthy" ? "var(--series-1)" : STATUS_COLOR[coreStatus] }}
                          transition={{ type: "spring", stiffness: 90, damping: 18 }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </>
        );
      }}
    </LivePage>
  );
}
