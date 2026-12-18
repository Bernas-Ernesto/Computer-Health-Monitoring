import { ArrowDown, ArrowUp, ChevronRight, Cpu, HardDrive, MemoryStick, Network } from "lucide-react";
import { Link } from "react-router-dom";
import { useSettings } from "../../hooks/useSettings";
import type { HistoryPoint, Snapshot } from "../../types/metrics";
import { formatBytes, formatMhz, formatRate } from "../../utils/format";
import { classify } from "../../utils/status";
import { TimeSeriesChart } from "../charts/TimeSeriesChart";
import { AnimatedNumber } from "../ui/AnimatedNumber";
import { Card } from "../ui/Card";
import { CircularGauge } from "../ui/CircularGauge";
import { ProgressBar } from "../ui/ProgressBar";
import { Stat } from "../ui/Stat";
import { StatusBadge } from "../ui/StatusBadge";

function DetailsLink({ to }: { to: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-0.5 text-xs font-medium text-fg-subtle transition-colors hover:text-accent">
      Details <ChevronRight className="size-3.5" />
    </Link>
  );
}

const SPARK_POINTS = 60;

export function CpuCard({ snapshot, history }: { snapshot: Snapshot; history: HistoryPoint[] }) {
  const { settings } = useSettings();
  const { cpu } = snapshot;
  const status = snapshot.health.checks.find((c) => c.metric === "cpu")?.status ?? classify(cpu.percent, settings?.cpu);
  return (
    <Card title="CPU" subtitle={cpu.model ?? "Processor"} icon={<Cpu className="size-4" />} action={<DetailsLink to="/cpu" />}>
      <div className="flex flex-col items-center">
        <CircularGauge value={cpu.percent} status={status} label="Utilization" thresholds={settings?.cpu} />
        <StatusBadge status={status} className="-mt-2" />
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3">
        <Stat label="Cores / threads" value={`${cpu.cores_physical ?? "—"} / ${cpu.cores_logical}`} />
        <Stat label="Frequency" value={formatMhz(cpu.frequency?.current)} />
      </dl>
      <div className="mt-4">
        <TimeSeriesChart
          compact
          height={56}
          data={history.slice(-SPARK_POINTS)}
          series={[{ key: "cpu", name: "CPU", color: "var(--series-1)" }]}
          kind="percent"
          ariaLabel="CPU usage (recent samples)"
        />
      </div>
    </Card>
  );
}

export function MemoryCard({ snapshot, history }: { snapshot: Snapshot; history: HistoryPoint[] }) {
  const { settings } = useSettings();
  const { memory } = snapshot;
  const status = snapshot.health.checks.find((c) => c.metric === "memory")?.status ?? "healthy";
  return (
    <Card title="Memory" subtitle={`${formatBytes(memory.total)} installed`} icon={<MemoryStick className="size-4" />} action={<DetailsLink to="/memory" />}>
      <div className="flex flex-col items-center">
        <CircularGauge value={memory.percent} status={status} label="In use" thresholds={settings?.memory} />
        <StatusBadge status={status} className="-mt-2" />
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3">
        <Stat label="Used" value={<AnimatedNumber value={memory.used} format={(v) => formatBytes(v)} />} />
        <Stat label="Available" value={<AnimatedNumber value={memory.available} format={(v) => formatBytes(v)} />} />
      </dl>
      <div className="mt-4">
        <TimeSeriesChart
          compact
          height={56}
          data={history.slice(-SPARK_POINTS)}
          series={[{ key: "memory", name: "Memory", color: "var(--series-1)" }]}
          kind="percent"
          ariaLabel="Memory usage (recent samples)"
        />
      </div>
    </Card>
  );
}

export function DiskCard({ snapshot }: { snapshot: Snapshot }) {
  const { settings } = useSettings();
  const { disk } = snapshot;
  const status = snapshot.health.checks.find((c) => c.metric === "disk")?.status ?? "healthy";
  return (
    <Card
      title="Storage"
      subtitle={`${disk.partitions.length} partition${disk.partitions.length === 1 ? "" : "s"} · ${formatBytes(disk.total)}`}
      icon={<HardDrive className="size-4" />}
      action={<DetailsLink to="/disk" />}
    >
      <div className="flex items-baseline justify-between">
        <span className="text-[28px] font-semibold tracking-tight text-fg">
          <AnimatedNumber value={disk.percent} format={(v) => v.toFixed(1)} />
          <span className="ml-0.5 text-base font-medium text-fg-subtle">%</span>
        </span>
        <StatusBadge status={status} />
      </div>
      <p className="text-xs text-fg-subtle">Total utilization across local drives</p>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        <Stat label="Total" value={formatBytes(disk.total)} />
        <Stat label="Used" value={formatBytes(disk.used)} />
        <Stat label="Free" value={formatBytes(disk.free)} />
      </dl>
      <ul className="mt-5 space-y-3">
        {disk.partitions.slice(0, 4).map((p) => (
          <li key={p.mountpoint}>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="truncate font-medium text-fg-muted">
                {p.mountpoint} <span className="text-fg-subtle">· {p.fstype}</span>
              </span>
              <span className="text-fg tabular">{p.percent.toFixed(1)}%</span>
            </div>
            <ProgressBar
              value={p.percent}
              status={p.status ?? classify(p.percent, settings?.disk)}
              thresholds={settings?.disk}
              height={6}
              label={`${p.mountpoint} ${p.percent}% used`}
            />
            <div className="mt-1 text-[11px] text-fg-subtle tabular">
              {formatBytes(p.free)} free of {formatBytes(p.total)}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function NetworkCard({ snapshot, history }: { snapshot: Snapshot; history: HistoryPoint[] }) {
  const { network } = snapshot;
  return (
    <Card title="Network" subtitle={`${network.interfaces.filter((i) => i.is_up).length} active interfaces`} icon={<Network className="size-4" />} action={<DetailsLink to="/network" />}>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-line bg-surface/60 p-3">
          <div className="flex items-center gap-1.5 text-xs text-fg-subtle">
            <span className="h-0.5 w-3 rounded-full bg-series-1" aria-hidden />
            <ArrowDown className="size-3.5" /> Download
          </div>
          <div className="mt-1 text-lg font-semibold tracking-tight text-fg">
            <AnimatedNumber value={network.download_speed ?? 0} format={formatRate} />
          </div>
        </div>
        <div className="rounded-xl border border-line bg-surface/60 p-3">
          <div className="flex items-center gap-1.5 text-xs text-fg-subtle">
            <span className="h-0.5 w-3 rounded-full bg-series-2" aria-hidden />
            <ArrowUp className="size-3.5" /> Upload
          </div>
          <div className="mt-1 text-lg font-semibold tracking-tight text-fg">
            <AnimatedNumber value={network.upload_speed ?? 0} format={formatRate} />
          </div>
        </div>
      </div>
      <div className="mt-4">
        <TimeSeriesChart
          compact
          height={92}
          data={history.slice(-SPARK_POINTS)}
          series={[
            { key: "download", name: "Download", color: "var(--series-1)" },
            { key: "upload", name: "Upload", color: "var(--series-2)" },
          ]}
          kind="rate"
          ariaLabel="Network download and upload speed (recent samples)"
        />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3">
        <Stat label="Total received" value={formatBytes(network.bytes_recv)} />
        <Stat label="Total sent" value={formatBytes(network.bytes_sent)} />
      </dl>
    </Card>
  );
}
