import {
  Activity,
  BatteryCharging,
  BatteryFull,
  BatteryMedium,
  BatteryWarning,
  Clock,
  HeartPulse,
  Info,
  PlugZap,
  RefreshCcw,
  Zap,
} from "lucide-react";
import { motion } from "motion/react";
import { TimeSeriesChart } from "../components/charts/TimeSeriesChart";
import { LivePage } from "../components/layout/Page";
import { AnimatedNumber } from "../components/ui/AnimatedNumber";
import { Card, cardVariants } from "../components/ui/Card";
import { CircularGauge } from "../components/ui/CircularGauge";
import { Segmented } from "../components/ui/Segmented";
import { KpiTile } from "../components/ui/Stat";
import { EmptyState } from "../components/ui/States";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useMonitor } from "../hooks/useMonitor";
import { useSettings } from "../hooks/useSettings";
import { TIME_RANGES, useTimeRange } from "../hooks/useTimeRange";
import type { BatteryInfo, BatteryState } from "../types/metrics";
import { formatDuration, formatNumber, formatPercent, formatWatts } from "../utils/format";
import { classifyBelow, STATUS_COLOR } from "../utils/status";

const STATE_LABEL: Record<BatteryState, string> = {
  charging: "Charging",
  discharging: "On battery",
  plugged_in: "Plugged in, not charging",
  full: "Fully charged",
};

function formatCapacity(value: number | null, unit: BatteryInfo["capacity_unit"]): string {
  if (!value || !unit) return "Unavailable";
  // mWh → Wh reads more naturally; mAh stays as-is.
  return unit === "mWh" ? `${(value / 1000).toFixed(1)} Wh` : `${formatNumber(value)} mAh`;
}

function CapacityBar({ label, value, design, color, unit }: { label: string; value: number | null; design: number; color: string; unit: BatteryInfo["capacity_unit"] }) {
  const pct = value ? Math.min(100, (value / design) * 100) : 0;
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="flex items-center gap-1.5 text-fg-muted">
          <span className="size-2 rounded-full" style={{ background: color }} aria-hidden />
          {label}
        </span>
        <span className="font-semibold text-fg tabular">
          {formatCapacity(value, unit)} <span className="font-normal text-fg-subtle">· {pct.toFixed(1)}%</span>
        </span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-line/70" role="img" aria-label={`${label} ${pct.toFixed(1)} percent of design capacity`}>
        <motion.div
          className="h-full rounded-full"
          style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ type: "spring", stiffness: 70, damping: 20 }}
        />
      </div>
    </div>
  );
}

export default function BatteryPage() {
  const { history } = useMonitor();
  const { settings } = useSettings();
  const { range, setRange, data } = useTimeRange(history, "5m");

  return (
    <LivePage title="Battery Health" description="Charge level, power draw and long-term wear, read from the battery's own firmware.">
      {(snapshot) => {
        const battery = snapshot.battery;
        if (!battery) {
          return (
            <Card hover={false}>
              <EmptyState
                icon={<PlugZap className="size-5" />}
                title="No battery detected"
                message="This computer runs on mains power (or its battery isn't exposed to the operating system), so there is no battery to monitor."
              />
            </Card>
          );
        }

        const thresholds = settings?.battery ?? { warning: 80, critical: 50 };
        const check = snapshot.health.checks.find((c) => c.metric === "battery");
        const status = check?.status ?? classifyBelow(battery.health_percent, thresholds);
        const hasCapacity = battery.health_percent != null && battery.design_capacity != null;
        const StateIcon =
          battery.state === "charging" ? BatteryCharging : battery.state === "full" ? BatteryFull : battery.state === "discharging" ? BatteryMedium : PlugZap;
        const charging = battery.state === "charging";
        const powerLabel = battery.power_w == null ? "Not reported" : battery.power_w > 0 ? "Charging rate" : battery.power_w < 0 ? "Discharge rate" : "Idle";

        return (
          <>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
              <Card title="Battery health" icon={<HeartPulse className="size-4" />} action={hasCapacity ? <StatusBadge status={status} size="md" /> : undefined}>
                {hasCapacity ? (
                  <>
                    <div className="flex justify-center py-2">
                      <CircularGauge value={battery.health_percent!} status={status} label="Of design" size={184} thresholds={thresholds} />
                    </div>
                    <p className="mt-3 text-center text-sm text-fg-muted">
                      Holds <b className="font-semibold text-fg">{formatCapacity(battery.full_charge_capacity, battery.capacity_unit)}</b> of its original{" "}
                      <b className="font-semibold text-fg">{formatCapacity(battery.design_capacity, battery.capacity_unit)}</b>
                    </p>
                    <p className="mt-1 text-center text-xs text-fg-subtle">
                      Warning below {thresholds.warning}% · Critical below {thresholds.critical}%
                    </p>
                  </>
                ) : (
                  <EmptyState
                    icon={<BatteryWarning className="size-5" />}
                    title="Capacity data unavailable"
                    message="This battery or operating system doesn't report its design capacity, so wear can't be calculated. Charge information is still shown."
                  />
                )}
              </Card>

              <motion.div variants={cardVariants} className="grid content-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <div className="rounded-xl border border-line bg-surface/60 p-4">
                  <div className="flex items-center justify-between text-xs text-fg-subtle">
                    <span>Charge level</span>
                    <motion.span
                      animate={charging ? { opacity: [1, 0.35, 1] } : { opacity: 1 }}
                      transition={charging ? { duration: 1.6, repeat: Infinity } : undefined}
                      className={charging ? "text-ok" : "text-fg-subtle"}
                    >
                      <StateIcon className="size-4" />
                    </motion.span>
                  </div>
                  <div className="mt-2 text-xl font-semibold tracking-tight text-fg">
                    <AnimatedNumber value={battery.percent} format={(v) => `${v.toFixed(0)}%`} />
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line/70">
                    <motion.div
                      className="h-full rounded-full"
                      animate={{ width: `${battery.percent ?? 0}%`, backgroundColor: (battery.percent ?? 0) <= 15 ? STATUS_COLOR.critical : "var(--ok)" }}
                      transition={{ type: "spring", stiffness: 80, damping: 20 }}
                    />
                  </div>
                </div>
                <KpiTile label="Power state" icon={<PlugZap className="size-3.5" />} value={battery.state ? STATE_LABEL[battery.state] : "Unknown"} hint={battery.plugged_in ? "AC adapter connected" : "Running on battery"} />
                <KpiTile
                  label={powerLabel}
                  icon={<Zap className="size-3.5" />}
                  value={<AnimatedNumber value={battery.power_w} format={formatWatts} />}
                  hint={battery.voltage_v ? `${battery.voltage_v.toFixed(2)} V` : "Voltage not reported"}
                />
                <KpiTile
                  label="Time remaining"
                  icon={<Clock className="size-3.5" />}
                  value={battery.seconds_left != null ? formatDuration(battery.seconds_left) : battery.plugged_in ? "—" : "Estimating…"}
                  hint={battery.plugged_in ? "Not on battery power" : "Windows/OS estimate at current draw"}
                />
                <KpiTile label="Wear level" icon={<BatteryWarning className="size-3.5" />} value={formatPercent(battery.wear_percent)} hint="Capacity lost since new" />
                <KpiTile
                  label="Cycle count"
                  icon={<RefreshCcw className="size-3.5" />}
                  value={battery.cycle_count != null ? formatNumber(battery.cycle_count) : "N/A"}
                  hint={battery.cycle_count != null ? "Full charge-discharge cycles" : "Not reported by this battery"}
                />
              </motion.div>
            </div>

            {hasCapacity && (
              <Card title="Capacity" subtitle="Compared with the capacity the battery had when new" icon={<BatteryMedium className="size-4" />}>
                <div className="space-y-4">
                  <CapacityBar label="Design capacity" value={battery.design_capacity} design={battery.design_capacity!} color="var(--line-strong)" unit={battery.capacity_unit} />
                  <CapacityBar label="Full charge capacity (today)" value={battery.full_charge_capacity} design={battery.design_capacity!} color="var(--series-1)" unit={battery.capacity_unit} />
                  <CapacityBar label="Current charge" value={battery.current_capacity} design={battery.design_capacity!} color="var(--series-2)" unit={battery.capacity_unit} />
                </div>
                <p className="mt-4 flex items-start gap-1.5 text-xs leading-relaxed text-fg-subtle">
                  <Info className="mt-px size-3.5 shrink-0" />
                  Lithium batteries lose capacity gradually with charge cycles, heat and age. That is normal wear, not a fault: it shortens runtime per charge.
                  Firmware estimates can shift a few percent after a full charge/discharge calibration.
                </p>
              </Card>
            )}

            <div className="grid gap-5 xl:grid-cols-2">
              <Card
                title="Charge level"
                subtitle="Battery percentage over time"
                icon={<Activity className="size-4" />}
                action={<Segmented ariaLabel="Time range" options={TIME_RANGES} value={range} onChange={setRange} />}
              >
                <TimeSeriesChart data={data} height={240} kind="percent" series={[{ key: "battery", name: "Charge", color: "var(--series-1)" }]} ariaLabel="Battery charge level history" />
              </Card>
              <Card title="Power flow" subtitle="Positive while charging, negative while discharging" icon={<Zap className="size-4" />}>
                <TimeSeriesChart data={data} height={240} kind="power" series={[{ key: "battery_power", name: "Power", color: "var(--series-2)" }]} ariaLabel="Battery power flow history in watts" />
              </Card>
            </div>

            <Card title="Battery details" icon={<Info className="size-4" />}>
              <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ["Manufacturer", battery.manufacturer],
                  ["Device name", battery.name],
                  ["Chemistry", battery.chemistry],
                  ["Capacity unit", battery.capacity_unit],
                  ["Batteries detected", String(battery.battery_count)],
                  ["Voltage", battery.voltage_v ? `${battery.voltage_v.toFixed(2)} V` : null],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4 border-b border-line pb-2">
                    <dt className="text-fg-subtle">{label}</dt>
                    <dd className="text-right font-medium text-fg">{value || "Unavailable"}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          </>
        );
      }}
    </LivePage>
  );
}
