import { Activity } from "lucide-react";
import { TimeSeriesChart } from "../components/charts/TimeSeriesChart";
import { HealthOverview } from "../components/dashboard/HealthOverview";
import { CpuCard, DiskCard, MemoryCard, NetworkCard } from "../components/dashboard/MetricCards";
import { SystemInfoCard } from "../components/dashboard/SystemInfoCard";
import { LivePage } from "../components/layout/Page";
import { Card } from "../components/ui/Card";
import { Segmented } from "../components/ui/Segmented";
import { useMonitor } from "../hooks/useMonitor";
import { TIME_RANGES, useTimeRange } from "../hooks/useTimeRange";

export default function OverviewPage() {
  const { history } = useMonitor();
  const { range, setRange, data } = useTimeRange(history, "5m");

  return (
    <LivePage title="Overview" description="Real-time health of this computer, sampled directly from the operating system.">
      {(snapshot) => (
        <>
          <HealthOverview snapshot={snapshot} />

          <div className="grid gap-5 sm:grid-cols-2 2xl:grid-cols-4">
            <CpuCard snapshot={snapshot} history={history} />
            <MemoryCard snapshot={snapshot} history={history} />
            <DiskCard snapshot={snapshot} />
            <NetworkCard snapshot={snapshot} history={history} />
          </div>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <Card
              title="Utilization history"
              subtitle="CPU and memory, percent of capacity"
              icon={<Activity className="size-4" />}
              action={<Segmented ariaLabel="Time range" options={TIME_RANGES} value={range} onChange={setRange} />}
            >
              <TimeSeriesChart
                data={data}
                height={280}
                kind="percent"
                series={[
                  { key: "cpu", name: "CPU", color: "var(--series-1)" },
                  { key: "memory", name: "Memory", color: "var(--series-2)" },
                ]}
                ariaLabel="CPU and memory utilization history"
              />
            </Card>
            <SystemInfoCard snapshot={snapshot} />
          </div>
        </>
      )}
    </LivePage>
  );
}
