import { useMemo, useState } from "react";
import type { HistoryPoint } from "../types/metrics";

export const TIME_RANGES = [
  { id: "1m", label: "1m", seconds: 60 },
  { id: "5m", label: "5m", seconds: 300 },
  { id: "all", label: "All", seconds: Infinity },
] as const;

export type TimeRangeId = (typeof TIME_RANGES)[number]["id"];

/** Filters history to the selected window, anchored on the newest sample. */
export function useTimeRange(history: HistoryPoint[], initial: TimeRangeId = "5m") {
  const [range, setRange] = useState<TimeRangeId>(initial);
  const data = useMemo(() => {
    if (!history.length) return history;
    const seconds = TIME_RANGES.find((r) => r.id === range)!.seconds;
    const end = history[history.length - 1].t;
    return history.filter((p) => end - p.t <= seconds);
  }, [history, range]);
  return { range, setRange, data };
}
