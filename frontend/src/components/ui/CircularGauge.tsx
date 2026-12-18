import { motion } from "motion/react";
import type { HealthStatus, Thresholds } from "../../types/metrics";
import { STATUS_COLOR } from "../../utils/status";
import { AnimatedNumber } from "./AnimatedNumber";

interface CircularGaugeProps {
  value: number;
  status: HealthStatus;
  label?: string;
  size?: number;
  thresholds?: Thresholds | null;
}

const START = 135; // degrees — 270° arc opening at the bottom
const SWEEP = 270;

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcPath(cx: number, cy: number, r: number) {
  const a = polar(cx, cy, r, START);
  const b = polar(cx, cy, r, START + SWEEP);
  return `M ${a.x} ${a.y} A ${r} ${r} 0 1 1 ${b.x} ${b.y}`;
}

/** 270° animated gauge with warning/critical tick marks. */
export function CircularGauge({ value, status, label, size = 148, thresholds }: CircularGaugeProps) {
  const stroke = 10;
  const r = (size - stroke) / 2 - 2;
  const c = size / 2;
  const path = arcPath(c, c, r);
  const clamped = Math.max(0, Math.min(100, value));

  const ticks = thresholds
    ? [
        { at: thresholds.warning, color: "var(--warn)" },
        { at: thresholds.critical, color: "var(--crit)" },
      ]
    : [];

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label ?? "Usage"} ${clamped.toFixed(1)} percent`}>
        <path d={path} fill="none" stroke="var(--line)" strokeWidth={stroke} strokeLinecap="round" />
        <motion.path
          d={path}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: Math.max(0.001, clamped / 100), stroke: STATUS_COLOR[status] }}
          transition={{ type: "spring", stiffness: 60, damping: 18 }}
        />
        {ticks.map((tick) => {
          const deg = START + (SWEEP * tick.at) / 100;
          const p1 = polar(c, c, r - stroke / 2 - 3, deg);
          const p2 = polar(c, c, r - stroke / 2 - 8, deg);
          return (
            <line
              key={tick.at + tick.color}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke={tick.color}
              strokeWidth={2}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[28px] font-semibold leading-none tracking-tight text-fg">
          <AnimatedNumber value={clamped} format={(v) => v.toFixed(0)} />
          <span className="ml-0.5 text-base font-medium text-fg-subtle">%</span>
        </span>
        {label && <span className="mt-1.5 text-[11px] font-medium uppercase tracking-wider text-fg-subtle">{label}</span>}
      </div>
    </div>
  );
}
