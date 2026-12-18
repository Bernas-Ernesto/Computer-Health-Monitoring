import { Activity, ChevronRight, HardDrive, Usb } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { TimeSeriesChart } from "../components/charts/TimeSeriesChart";
import { LivePage } from "../components/layout/Page";
import { AnimatedNumber } from "../components/ui/AnimatedNumber";
import { Card, cardVariants } from "../components/ui/Card";
import { Modal } from "../components/ui/Modal";
import { ProgressBar } from "../components/ui/ProgressBar";
import { Segmented } from "../components/ui/Segmented";
import { KpiTile } from "../components/ui/Stat";
import { StatusBadge } from "../components/ui/StatusBadge";
import { Button } from "../components/ui/Button";
import { useMonitor } from "../hooks/useMonitor";
import { useSettings } from "../hooks/useSettings";
import { TIME_RANGES, useTimeRange } from "../hooks/useTimeRange";
import type { Partition } from "../types/metrics";
import { formatBytes, formatNumber, formatRate } from "../utils/format";
import { classify } from "../utils/status";

export default function DiskPage() {
  const { history, snapshot } = useMonitor();
  const { settings } = useSettings();
  const { range, setRange, data } = useTimeRange(history, "5m");
  const [selected, setSelected] = useState<string | null>(null);
  // Look up live data for the open partition so the modal keeps updating.
  const inspected: Partition | undefined = snapshot?.disk.partitions.find((p) => p.mountpoint === selected);

  return (
    <>
      <LivePage title="Disk Storage" description="Capacity of each local partition and live read/write throughput.">
      {({ disk, health }) => {
        const status = health.checks.find((c) => c.metric === "disk")?.status ?? "healthy";
        return (
          <>
            <motion.div variants={cardVariants} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiTile label="Total capacity" icon={<HardDrive className="size-3.5" />} value={formatBytes(disk.total)} hint={`${disk.partitions.length} local partition(s)`} />
              <KpiTile label="Used" value={formatBytes(disk.used)} hint={disk.percent != null ? `${disk.percent.toFixed(1)}% of capacity` : undefined} />
              <KpiTile label="Free" value={formatBytes(disk.free)} hint="Available for new data" />
              <div className="rounded-xl border border-line bg-surface/60 p-4">
                <div className="text-xs text-fg-subtle">Storage health</div>
                <div className="mt-2">
                  <StatusBadge status={status} size="md" />
                </div>
                <div className="mt-2 truncate text-xs text-fg-subtle">Based on the fullest partition</div>
              </div>
            </motion.div>

            <Card title="Partitions" subtitle="Select a partition to inspect it" icon={<HardDrive className="size-4" />}>
              <ul className="grid gap-3 md:grid-cols-2">
                {disk.partitions.map((p) => {
                  const pStatus = p.status ?? classify(p.percent, settings?.disk);
                  return (
                    <li key={p.mountpoint}>
                      <motion.button
                        whileHover={{ y: -2 }}
                        onClick={() => setSelected(p.mountpoint)}
                        className="group w-full rounded-xl border border-line bg-surface/60 p-4 text-left transition-colors hover:border-line-strong"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-card text-fg-muted">
                              {p.removable ? <Usb className="size-4" /> : <HardDrive className="size-4" />}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-sm font-semibold text-fg">
                                {p.mountpoint}
                                {p.mountpoint === disk.system_mount && <span className="ml-2 rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-medium text-accent">System</span>}
                              </div>
                              <div className="truncate text-xs text-fg-subtle">
                                {p.fstype} · {p.device}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <StatusBadge status={pStatus} />
                            <ChevronRight className="size-4 text-fg-subtle transition-transform group-hover:translate-x-0.5" />
                          </div>
                        </div>
                        <div className="mt-4">
                          <ProgressBar value={p.percent} status={pStatus} thresholds={settings?.disk} label={`${p.mountpoint} used`} />
                        </div>
                        <div className="mt-2 flex justify-between text-xs text-fg-subtle tabular">
                          <span>
                            <b className="font-semibold text-fg">{formatBytes(p.used)}</b> used
                          </span>
                          <span>{p.percent.toFixed(1)}%</span>
                          <span>
                            <b className="font-semibold text-fg">{formatBytes(p.free)}</b> free
                          </span>
                        </div>
                      </motion.button>
                    </li>
                  );
                })}
              </ul>
            </Card>

            <Card
              title="Disk throughput"
              subtitle={disk.io ? "Read and write speed across all disks" : "Disk I/O counters are not available on this system"}
              icon={<Activity className="size-4" />}
              action={<Segmented ariaLabel="Time range" options={TIME_RANGES} value={range} onChange={setRange} />}
            >
              {disk.io ? (
                <>
                  <TimeSeriesChart
                    data={data}
                    height={260}
                    kind="rate"
                    series={[
                      { key: "read", name: "Read", color: "var(--series-1)" },
                      { key: "write", name: "Write", color: "var(--series-2)" },
                    ]}
                    ariaLabel="Disk read and write throughput"
                  />
                  <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-4">
                    <div>
                      <dt className="text-xs text-fg-subtle">Read speed</dt>
                      <dd className="font-semibold text-fg"><AnimatedNumber value={disk.io.read_speed ?? 0} format={formatRate} /></dd>
                    </div>
                    <div>
                      <dt className="text-xs text-fg-subtle">Write speed</dt>
                      <dd className="font-semibold text-fg"><AnimatedNumber value={disk.io.write_speed ?? 0} format={formatRate} /></dd>
                    </div>
                    <div>
                      <dt className="text-xs text-fg-subtle">Read since boot</dt>
                      <dd className="font-semibold text-fg tabular">{formatBytes(disk.io.read_bytes)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-fg-subtle">Written since boot</dt>
                      <dd className="font-semibold text-fg tabular">{formatBytes(disk.io.write_bytes)}</dd>
                    </div>
                  </dl>
                </>
              ) : (
                <p className="text-sm text-fg-muted">Throughput monitoring is unsupported here; capacity data above is still accurate.</p>
              )}
            </Card>
          </>
        );
      }}
      </LivePage>

      <Modal
        open={!!inspected}
        onClose={() => setSelected(null)}
        title={inspected ? `Partition ${inspected.mountpoint}` : ""}
        description="Live capacity details, updated with every sample"
        footer={<Button onClick={() => setSelected(null)}>Close</Button>}
      >
        {inspected && <PartitionDetails partition={inspected} systemMount={snapshot?.disk.system_mount ?? null} />}
      </Modal>
    </>
  );
}

function PartitionDetails({ partition, systemMount }: { partition: Partition; systemMount: string | null }) {
  const { settings } = useSettings();
  const status = partition.status ?? classify(partition.percent, settings?.disk);
  const rows: [string, string][] = [
    ["Mount point", partition.mountpoint],
    ["Device", partition.device],
    ["File system", partition.fstype],
    ["Type", partition.removable ? "Removable" : "Fixed"],
    ["System drive", partition.mountpoint === systemMount ? "Yes" : "No"],
    ["Total size", `${formatBytes(partition.total, 2)} (${formatNumber(partition.total)} bytes)`],
    ["Used", formatBytes(partition.used, 2)],
    ["Free", formatBytes(partition.free, 2)],
    ["Utilization", `${partition.percent.toFixed(1)}%`],
  ];
  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-line bg-surface/60 p-4">
        <div className="mb-2 flex items-center justify-between">
          <StatusBadge status={status} size="md" />
          <span className="text-sm font-semibold text-fg tabular">{partition.percent.toFixed(1)}%</span>
        </div>
        <ProgressBar value={partition.percent} status={status} thresholds={settings?.disk} height={10} label="Partition used" />
        {status !== "healthy" && (
          <p className="mt-3 text-xs text-fg-muted">
            This partition is above your {status} threshold. Consider freeing space; a nearly full disk can slow the system and block updates.
          </p>
        )}
      </div>
      <dl className="divide-y divide-line text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2">
            <dt className="text-fg-subtle">{k}</dt>
            <dd className="text-right font-medium text-fg tabular">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
