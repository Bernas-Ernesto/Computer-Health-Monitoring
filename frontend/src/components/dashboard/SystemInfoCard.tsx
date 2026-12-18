import { ChevronRight, Info } from "lucide-react";
import { Link } from "react-router-dom";
import { useMonitor } from "../../hooks/useMonitor";
import type { Snapshot } from "../../types/metrics";
import { formatDateTime, formatDuration } from "../../utils/format";
import { Card } from "../ui/Card";
import { Skeleton } from "../ui/Skeleton";

export function SystemInfoCard({ snapshot }: { snapshot: Snapshot }) {
  const { info } = useMonitor();
  const rows: [string, string | null | undefined][] = info
    ? [
        ["Operating system", `${info.os_name} ${info.os_version}`],
        ["Hostname", info.hostname],
        ["Architecture", info.architecture],
        ["Processor", info.cpu_model],
        ["Python", `${info.python_implementation} ${info.python_version}`],
        ["Boot time", formatDateTime(snapshot.system.boot_time)],
        ["Uptime", formatDuration(snapshot.system.uptime_seconds)],
      ]
    : [];

  return (
    <Card
      title="System information"
      icon={<Info className="size-4" />}
      action={
        <Link to="/system" className="inline-flex items-center gap-0.5 text-xs font-medium text-fg-subtle hover:text-accent">
          All details <ChevronRight className="size-3.5" />
        </Link>
      }
    >
      {info ? (
        <dl className="divide-y divide-line">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-4 py-2.5 text-sm first:pt-0 last:pb-0">
              <dt className="shrink-0 text-fg-subtle">{label}</dt>
              <dd className="min-w-0 truncate text-right font-medium text-fg tabular" title={value ?? undefined}>
                {value || "Unavailable"}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="space-y-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-5 w-full" />
          ))}
        </div>
      )}
    </Card>
  );
}
