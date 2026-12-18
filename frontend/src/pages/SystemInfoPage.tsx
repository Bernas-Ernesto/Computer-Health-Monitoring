import { Battery, BatteryCharging, ChevronRight, Clock, Code2, Cpu, Monitor, RefreshCw, Thermometer } from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { PageHeader, staggerContainer } from "../components/layout/Page";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { ProgressBar } from "../components/ui/ProgressBar";
import { Skeleton } from "../components/ui/Skeleton";
import { ErrorState } from "../components/ui/States";
import { useMonitor } from "../hooks/useMonitor";
import { api } from "../services/api";
import type { SystemInfo } from "../types/metrics";
import { formatBytes, formatDateTime, formatDuration } from "../utils/format";

function InfoList({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-line">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-6 py-2.5 text-sm first:pt-0 last:pb-0">
          <dt className="shrink-0 text-fg-subtle">{label}</dt>
          <dd className="min-w-0 break-words text-right font-medium text-fg tabular">{value ?? "Unavailable"}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function SystemInfoPage() {
  const { snapshot } = useMonitor();
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setInfo(await api.info());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load system information");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Uptime keeps ticking from the live stream once the static info is loaded.
  const uptime = snapshot?.system.uptime_seconds ?? info?.uptime_seconds;

  return (
    <>
      <PageHeader
        title="System Information"
        description="Operating system, hardware and runtime details of this computer."
        actions={
          <Button size="sm" onClick={load} disabled={loading} icon={<RefreshCw className={loading ? "size-3.5 animate-spin" : "size-3.5"} />}>
            Refresh
          </Button>
        }
      />
      {error && !info ? (
        <ErrorState message={error} onRetry={load} />
      ) : !info ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-64 rounded-2xl" />
          ))}
        </div>
      ) : (
        <motion.div variants={staggerContainer} initial="hidden" animate="show" className="grid gap-5 lg:grid-cols-2">
          <Card title="Operating system" icon={<Monitor className="size-4" />}>
            <InfoList
              rows={[
                ["Name", info.os_name],
                ["Version", info.os_version],
                ["Platform", info.platform],
                ["Hostname", info.hostname],
                ["Architecture", info.architecture],
              ]}
            />
          </Card>

          <Card title="Uptime" icon={<Clock className="size-4" />}>
            <div className="mb-4 text-3xl font-semibold tracking-tight text-fg tabular">{formatDuration(uptime)}</div>
            <InfoList
              rows={[
                ["Boot time", formatDateTime(info.boot_time)],
                ["Running processes", snapshot?.system.process_count?.toLocaleString() ?? "—"],
              ]}
            />
          </Card>

          <Card title="Hardware" icon={<Cpu className="size-4" />}>
            <InfoList
              rows={[
                ["Processor", info.cpu_model],
                ["Physical cores", info.cpu_cores_physical],
                ["Logical processors", info.cpu_cores_logical],
                ["Installed memory", formatBytes(info.memory_total)],
              ]}
            />
          </Card>

          <Card title="Runtime" icon={<Code2 className="size-4" />}>
            <InfoList
              rows={[
                ["Python", `${info.python_implementation} ${info.python_version}`],
                ["psutil", info.psutil_version],
                ["Monitoring interval", snapshot ? `${snapshot.interval}s` : "—"],
              ]}
            />
          </Card>

          <Card title="Battery" icon={info.battery?.plugged_in ? <BatteryCharging className="size-4" /> : <Battery className="size-4" />}>
            {info.battery ? (
              <>
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="text-fg-subtle">Charge</span>
                  <span className="font-semibold text-fg tabular">{info.battery.percent}%</span>
                </div>
                <ProgressBar value={info.battery.percent} color="var(--ok)" height={10} label="Battery charge" />
                <div className="mt-4">
                  <InfoList
                    rows={[
                      ["Health", info.battery.health_percent != null ? `${info.battery.health_percent.toFixed(1)}% of design capacity` : "Not reported"],
                      ["Power source", info.battery.plugged_in ? "AC adapter" : "Battery"],
                      ["Time remaining", info.battery.seconds_left ? formatDuration(info.battery.seconds_left) : info.battery.plugged_in ? "Charging / full" : "Estimating…"],
                    ]}
                  />
                </div>
                <Link to="/battery" className="mt-4 inline-flex items-center gap-0.5 text-xs font-medium text-fg-subtle hover:text-accent">
                  Battery health details <ChevronRight className="size-3.5" />
                </Link>
              </>
            ) : (
              <p className="text-sm text-fg-muted">No battery detected (desktop computer or unsupported sensor).</p>
            )}
          </Card>

          <Card title="Temperature sensors" icon={<Thermometer className="size-4" />}>
            {info.temperatures ? (
              <InfoList rows={info.temperatures.map((t) => [t.sensor || "Sensor", `${t.current.toFixed(1)} °C`])} />
            ) : (
              <p className="text-sm text-fg-muted">
                Temperature sensors are not exposed to non-administrator applications on this operating system. No values are
                shown rather than estimated ones.
              </p>
            )}
          </Card>
        </motion.div>
      )}
    </>
  );
}
