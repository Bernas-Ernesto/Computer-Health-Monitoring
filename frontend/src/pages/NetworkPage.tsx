import { Activity, ArrowDown, ArrowUp, Network as NetworkIcon, Router } from "lucide-react";
import { motion } from "motion/react";
import { TimeSeriesChart } from "../components/charts/TimeSeriesChart";
import { LivePage } from "../components/layout/Page";
import { AnimatedNumber } from "../components/ui/AnimatedNumber";
import { Card, cardVariants } from "../components/ui/Card";
import { Segmented } from "../components/ui/Segmented";
import { KpiTile } from "../components/ui/Stat";
import { useMonitor } from "../hooks/useMonitor";
import { TIME_RANGES, useTimeRange } from "../hooks/useTimeRange";
import { formatBytes, formatNumber, formatRate } from "../utils/format";
import { cn } from "../utils/cn";

export default function NetworkPage() {
  const { history } = useMonitor();
  const { range, setRange, data } = useTimeRange(history, "5m");
  const peakDown = Math.max(0, ...data.map((p) => p.download ?? 0));
  const peakUp = Math.max(0, ...data.map((p) => p.upload ?? 0));

  return (
    <LivePage title="Network Monitoring" description="Throughput and traffic totals across all network interfaces since boot.">
      {({ network }) => (
        <>
          <motion.div variants={cardVariants} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiTile
              label="Download speed"
              icon={<ArrowDown className="size-3.5" />}
              value={<AnimatedNumber value={network.download_speed ?? 0} format={formatRate} />}
              hint={`Peak ${formatRate(peakDown)} in range`}
            />
            <KpiTile
              label="Upload speed"
              icon={<ArrowUp className="size-3.5" />}
              value={<AnimatedNumber value={network.upload_speed ?? 0} format={formatRate} />}
              hint={`Peak ${formatRate(peakUp)} in range`}
            />
            <KpiTile label="Total received" value={formatBytes(network.bytes_recv)} hint={`${formatNumber(network.packets_recv)} packets`} />
            <KpiTile label="Total sent" value={formatBytes(network.bytes_sent)} hint={`${formatNumber(network.packets_sent)} packets`} />
          </motion.div>

          <Card
            title="Network activity"
            subtitle="Download and upload speed"
            icon={<Activity className="size-4" />}
            action={<Segmented ariaLabel="Time range" options={TIME_RANGES} value={range} onChange={setRange} />}
          >
            <TimeSeriesChart
              data={data}
              height={300}
              kind="rate"
              series={[
                { key: "download", name: "Download", color: "var(--series-1)" },
                { key: "upload", name: "Upload", color: "var(--series-2)" },
              ]}
              ariaLabel="Network download and upload speed history"
            />
          </Card>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
            <Card title="Interfaces" subtitle="Traffic per network adapter since boot" icon={<Router className="size-4" />}>
              <div className="-mx-5 overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="text-xs text-fg-subtle">
                    <tr className="border-b border-line">
                      <th className="px-5 py-2 font-medium">Interface</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 text-right font-medium">Link speed</th>
                      <th className="px-3 py-2 text-right font-medium">Received</th>
                      <th className="px-5 py-2 text-right font-medium">Sent</th>
                    </tr>
                  </thead>
                  <tbody className="tabular">
                    {network.interfaces.map((iface) => (
                      <tr key={iface.name} className="border-b border-line last:border-0">
                        <td className="max-w-56 truncate px-5 py-2.5 font-medium text-fg" title={iface.name}>
                          {iface.name}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={cn("inline-flex items-center gap-1.5 text-xs", iface.is_up ? "text-ok" : "text-fg-subtle")}>
                            <span className={cn("size-1.5 rounded-full", iface.is_up ? "bg-ok" : "bg-fg-subtle")} />
                            {iface.is_up ? "Up" : iface.is_up === false ? "Down" : "Unknown"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right text-fg-muted">{iface.speed_mbps ? `${formatNumber(iface.speed_mbps)} Mbps` : "—"}</td>
                        <td className="px-3 py-2.5 text-right text-fg">{formatBytes(iface.bytes_recv)}</td>
                        <td className="px-5 py-2.5 text-right text-fg">{formatBytes(iface.bytes_sent)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card title="Packet integrity" subtitle="Errors and drops since boot" icon={<NetworkIcon className="size-4" />}>
              <dl className="grid grid-cols-2 gap-4">
                {[
                  ["Errors in", network.errors_in],
                  ["Errors out", network.errors_out],
                  ["Drops in", network.drops_in],
                  ["Drops out", network.drops_out],
                ].map(([label, value]) => (
                  <div key={label as string} className="rounded-xl border border-line bg-surface/60 p-3">
                    <dt className="text-xs text-fg-subtle">{label}</dt>
                    <dd className="mt-1 text-lg font-semibold text-fg tabular">{formatNumber(value as number)}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-xs text-fg-subtle">
                Small counts are normal. A rapidly growing number can point to a weak Wi-Fi signal, cable or driver issue.
              </p>
            </Card>
          </div>
        </>
      )}
    </LivePage>
  );
}
