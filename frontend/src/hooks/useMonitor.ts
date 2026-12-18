import { useContext } from "react";
import { MonitorContext } from "../context/contexts";

export function useMonitor() {
  const ctx = useContext(MonitorContext);
  if (!ctx) throw new Error("useMonitor must be used inside <MonitorProvider>");
  return ctx;
}
