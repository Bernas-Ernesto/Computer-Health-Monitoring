import { Table2, LineChart as LineIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useId, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { HistoryPoint, Thresholds } from "../../types/metrics";
import { formatClock, formatPercent, formatRate, formatWatts } from "../../utils/format";

type SeriesKey = Exclude<keyof HistoryPoint, "t">;

export interface Series {
  key: SeriesKey;
  name: string;
  /** CSS colour, normally var(--series-1) / var(--series-2). */
  color: string;
}

interface TimeSeriesChartProps {
  data: HistoryPoint[];
  series: Series[];
  kind: "percent" | "rate" | "power";
  height?: number;
  thresholds?: Thresholds | null;
  ariaLabel: string;
  compact?: boolean;
}

interface TooltipPayloadItem {
  dataKey?: string | number;
  value?: number | null;
}

function ChartTooltip({
  active,
  payload,
  label,
  series,
  format,
}: {
  active?: boolean;
  payload?: readonly TooltipPayloadItem[];
  label?: number | string;
  series: Series[];
  format: (v: number | null | undefined) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-36 rounded-lg border border-line bg-card/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
      <div className="mb-1.5 font-medium text-fg-subtle tabular">{formatClock(Number(label))}</div>
      {series.map((s) => {
        const item = payload.find((p) => p.dataKey === s.key);
        return (
          <div key={s.key} className="flex items-center justify-between gap-4 py-0.5">
            <span className="flex items-center gap-1.5 text-fg-muted">
              <span className="h-0.5 w-3 rounded-full" style={{ background: s.color }} />
              {s.name}
            </span>
            <span className="font-semibold text-fg tabular">{format(item?.value)}</span>
          </div>
        );
      })}
    </div>
  );
}

function compactRate(v: number) {
  if (v >= 1024 ** 3) return `${(v / 1024 ** 3).toFixed(1)}G`;
  if (v >= 1024 ** 2) return `${(v / 1024 ** 2).toFixed(1)}M`;
  if (v >= 1024) return `${(v / 1024).toFixed(0)}K`;
  return `${Math.round(v)}`;
}

/** Real-time area chart: one y-axis, recessive grid, crosshair tooltip, optional table view. */
export function TimeSeriesChart({
  data,
  series,
  kind,
  height = 240,
  thresholds,
  ariaLabel,
  compact = false,
}: TimeSeriesChartProps) {
  const gradientId = useId().replace(/:/g, "");
  const [view, setView] = useState<"chart" | "table">("chart");
  const format =
    kind === "percent" ? (v: number | null | undefined) => formatPercent(v) : kind === "power" ? formatWatts : formatRate;
  const latest = data[data.length - 1];
  const multi = series.length > 1;

  return (
    <div className="w-full">
      {!compact && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          {/* Legend (≥2 series) with direct latest values; one series needs no legend. */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            {multi &&
              series.map((s) => (
                <span key={s.key} className="flex items-center gap-1.5 text-fg-muted">
                  <span className="h-0.5 w-3.5 rounded-full" style={{ background: s.color }} aria-hidden />
                  {s.name}
                  <span className="font-semibold text-fg tabular">{format(latest?.[s.key] as number | null)}</span>
                </span>
              ))}
            {!multi && <span className="text-fg-subtle">{data.length} samples</span>}
          </div>
          <button
            onClick={() => setView((v) => (v === "chart" ? "table" : "chart"))}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-fg-subtle transition-colors hover:bg-surface hover:text-fg"
            aria-pressed={view === "table"}
          >
            {view === "chart" ? <Table2 className="size-3.5" /> : <LineIcon className="size-3.5" />}
            {view === "chart" ? "Table" : "Chart"}
          </button>
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        {view === "chart" ? (
          <motion.div
            key="chart"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{ height }}
            role="img"
            aria-label={ariaLabel}
          >
            {data.length < 2 ? (
              <div className="grid h-full place-items-center text-xs text-fg-subtle">Collecting samples…</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 6, right: 6, left: compact ? -32 : -8, bottom: 0 }}>
                  <defs>
                    {series.map((s) => (
                      <linearGradient key={s.key} id={`${gradientId}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" style={{ stopColor: s.color, stopOpacity: multi ? 0.14 : 0.24 }} />
                        <stop offset="100%" style={{ stopColor: s.color, stopOpacity: 0 }} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--grid)" />
                  <XAxis
                    dataKey="t"
                    type="number"
                    domain={["dataMin", "dataMax"]}
                    tickFormatter={formatClock}
                    tick={{ fill: "var(--fg-subtle)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={48}
                    hide={compact}
                  />
                  <YAxis
                    domain={
                      kind === "percent"
                        ? [0, 100]
                        : kind === "power"
                          ? // Always include 0 so the area fills toward the zero line.
                            [(min: number) => Math.floor(Math.min(0, min)), (max: number) => Math.ceil(Math.max(0, max))]
                          : [0, "auto"]
                    }
                    ticks={kind === "percent" ? [0, 25, 50, 75, 100] : undefined}
                    tickFormatter={(v: number) => (kind === "percent" ? `${v}%` : kind === "power" ? `${v} W` : compactRate(v))}
                    tick={{ fill: "var(--fg-subtle)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                    hide={compact}
                  />
                  {kind === "power" && <ReferenceLine y={0} stroke="var(--line-strong)" />}
                  {thresholds && !compact && (
                    <>
                      <ReferenceLine y={thresholds.warning} stroke="var(--warn)" strokeDasharray="4 4" strokeOpacity={0.6} />
                      <ReferenceLine y={thresholds.critical} stroke="var(--crit)" strokeDasharray="4 4" strokeOpacity={0.6} />
                    </>
                  )}
                  <Tooltip
                    cursor={{ stroke: "var(--line-strong)", strokeWidth: 1 }}
                    isAnimationActive={false}
                    allowEscapeViewBox={{ x: false, y: true }}
                    content={(props) => (
                      <ChartTooltip
                        active={props.active}
                        payload={props.payload as readonly TooltipPayloadItem[] | undefined}
                        label={props.label as number | undefined}
                        series={series}
                        format={format}
                      />
                    )}
                  />
                  {series.map((s) => (
                    <Area
                      key={s.key}
                      type="monotone"
                      dataKey={s.key}
                      name={s.name}
                      stroke={s.color}
                      strokeWidth={2}
                      fill={`url(#${gradientId}-${s.key})`}
                      dot={false}
                      activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)", fill: s.color }}
                      connectNulls
                      // Recharts restarts its path animation on every update, which never
                      // completes with a live stream; new points slide in without it.
                      isAnimationActive={false}
                    />
                  ))}
                </AreaChart>
              </ResponsiveContainer>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="table"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{ height }}
            className="overflow-auto rounded-lg border border-line"
          >
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-surface text-fg-subtle">
                <tr>
                  <th className="px-3 py-2 font-medium">Time</th>
                  {series.map((s) => (
                    <th key={s.key} className="px-3 py-2 text-right font-medium">
                      {s.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="tabular">
                {[...data].reverse().map((p) => (
                  <tr key={p.t} className="border-t border-line text-fg-muted">
                    <td className="px-3 py-1.5">{formatClock(p.t)}</td>
                    {series.map((s) => (
                      <td key={s.key} className="px-3 py-1.5 text-right text-fg">
                        {format(p[s.key] as number | null)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
