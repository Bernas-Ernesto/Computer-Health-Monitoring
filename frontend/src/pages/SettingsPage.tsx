import { BatteryMedium, CircleCheck, Cpu, FileClock, HardDrive, MemoryStick, Moon, Palette, RotateCcw, Save, Sun, Timer } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PageHeader, staggerContainer } from "../components/layout/Page";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Skeleton } from "../components/ui/Skeleton";
import { ErrorState } from "../components/ui/States";
import { useSettings } from "../hooks/useSettings";
import type { AppSettings, MetricKey } from "../types/metrics";
import { cn } from "../utils/cn";

const INTERVALS = [0.5, 1, 2, 3, 5, 10, 15, 30, 60];
const AUTO_INTERVALS = [1, 3, 6, 12, 24, 48, 72, 168];

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-fg-muted">{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="mt-1 block text-[11px] text-fg-subtle">{hint}</span>}
    </label>
  );
}

const inputClass =
  "h-9 w-full rounded-lg border border-line bg-surface px-3 text-sm text-fg tabular outline-none transition-colors focus:border-accent";

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors", checked ? "border-accent bg-accent" : "border-line bg-surface")}
    >
      <motion.span
        layout
        transition={{ type: "spring", stiffness: 500, damping: 32 }}
        className={cn("size-4 rounded-full bg-white shadow", checked ? "ml-[22px]" : "ml-[3px]")}
      />
    </button>
  );
}

const THRESHOLD_ROWS: { key: Exclude<MetricKey, "battery">; label: string; icon: ReactNode }[] = [
  { key: "cpu", label: "CPU usage", icon: <Cpu className="size-4" /> },
  { key: "memory", label: "Memory usage", icon: <MemoryStick className="size-4" /> },
  { key: "disk", label: "Disk usage", icon: <HardDrive className="size-4" /> },
];

const DEFAULT_BATTERY = { warning: 80, critical: 50 };

function validate(s: AppSettings): string[] {
  const errors: string[] = [];
  for (const { key, label } of THRESHOLD_ROWS) {
    const t = s[key];
    if (!Number.isFinite(t.warning) || t.warning < 1 || t.warning > 99) errors.push(`${label}: warning must be between 1 and 99.`);
    if (!Number.isFinite(t.critical) || t.critical < 2 || t.critical > 100) errors.push(`${label}: critical must be between 2 and 100.`);
    if (t.warning >= t.critical) errors.push(`${label}: warning must be lower than critical.`);
  }
  const b = s.battery ?? DEFAULT_BATTERY;
  if (!Number.isFinite(b.warning) || b.warning < 2 || b.warning > 100) errors.push("Battery health: warning must be between 2 and 100.");
  if (!Number.isFinite(b.critical) || b.critical < 1 || b.critical > 99) errors.push("Battery health: critical must be between 1 and 99.");
  if (b.critical >= b.warning) errors.push("Battery health: critical must be lower than warning (both are 'below' limits).");
  return errors;
}

export default function SettingsPage() {
  const { settings, loading, error, save, reset, reload, theme, setTheme } = useSettings();
  const [draft, setDraft] = useState<AppSettings | null>(settings);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  // Follow server-side settings (e.g. cached values replaced by fresh ones) while
  // the user has no unsaved edits.
  const lastSynced = useRef<AppSettings | null>(settings);
  useEffect(() => {
    if (!settings) return;
    setDraft((d) => (!d || JSON.stringify(d) === JSON.stringify(lastSynced.current) ? settings : d));
    lastSynced.current = settings;
  }, [settings]);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(settings), [draft, settings]);
  const errors = draft ? validate(draft) : [];

  const update = (fn: (d: AppSettings) => AppSettings) => {
    setDraft((d) => (d ? fn(structuredClone(d)) : d));
    setSavedAt(null);
  };

  const onSave = async () => {
    if (!draft || errors.length) return;
    setSaving(true);
    setSaveError(null);
    try {
      setDraft(await save(draft));
      setSavedAt(Date.now());
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save settings");
    } finally {
      setSaving(false);
    }
  };

  const onReset = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      setDraft(await reset());
      setSavedAt(Date.now());
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not reset settings");
    } finally {
      setSaving(false);
    }
  };

  const header = (
    <PageHeader
      title="Settings"
      description="Monitoring behaviour is stored by the local backend; appearance is stored in this browser."
      actions={
        <>
          <Button variant="ghost" onClick={onReset} disabled={saving || !draft} icon={<RotateCcw className="size-4" />}>
            Restore defaults
          </Button>
          <Button variant="primary" onClick={onSave} disabled={saving || !dirty || errors.length > 0} icon={<Save className="size-4" />}>
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </>
      }
    />
  );

  if (!draft) {
    return (
      <>
        {header}
        {error && !loading ? (
          <ErrorState title="Could not load settings" message={error} onRetry={reload} />
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            <Skeleton className="h-64 rounded-2xl" />
            <Skeleton className="h-64 rounded-2xl" />
          </div>
        )}
      </>
    );
  }

  return (
    <>
      {header}

      <AnimatePresence>
        {(saveError || errors.length > 0 || savedAt) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-5 overflow-hidden"
          >
            {saveError || errors.length ? (
              <div className="rounded-xl border border-crit/30 bg-crit/10 px-4 py-3 text-sm text-crit" role="alert">
                {saveError ?? errors.map((e) => <div key={e}>{e}</div>)}
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-ok/30 bg-ok/10 px-4 py-3 text-sm text-ok" role="status">
                <CircleCheck className="size-4" /> Settings saved. Monitoring now uses the new values.
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div variants={staggerContainer} initial="hidden" animate="show" className="grid gap-5 lg:grid-cols-2">
        <Card title="Monitoring" subtitle="How often the system is sampled" icon={<Timer className="size-4" />} hover={false}>
          <Field label="Refresh interval" hint="Shorter intervals give smoother charts but use slightly more CPU.">
            <select
              className={inputClass}
              value={draft.refresh_interval}
              onChange={(e) => update((d) => ({ ...d, refresh_interval: Number(e.target.value) }))}
            >
              {INTERVALS.map((v) => (
                <option key={v} value={v}>
                  Every {v < 1 ? `${v * 1000} ms` : `${v} second${v === 1 ? "" : "s"}`}
                </option>
              ))}
            </select>
          </Field>
        </Card>

        <Card title="Appearance" subtitle="Saved in this browser" icon={<Palette className="size-4" />} hover={false}>
          <div className="grid grid-cols-2 gap-3">
            {(["dark", "light"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTheme(t)}
                aria-pressed={theme === t}
                className={cn(
                  "flex items-center gap-3 rounded-xl border p-3 text-left text-sm transition-colors",
                  theme === t ? "border-accent bg-accent/10 text-fg" : "border-line bg-surface text-fg-muted hover:border-line-strong",
                )}
              >
                {t === "dark" ? <Moon className="size-4" /> : <Sun className="size-4" />}
                <span className="font-medium capitalize">{t} theme</span>
              </button>
            ))}
          </div>
        </Card>

        <Card title="Health thresholds" subtitle="Utilization at which a resource is flagged" icon={<CircleCheck className="size-4" />} hover={false} className="lg:col-span-2">
          <div className="space-y-5">
            {THRESHOLD_ROWS.map(({ key, label, icon }) => {
              const t = draft[key];
              return (
                <div key={key} className="grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_120px_120px]">
                  <div className="flex items-center gap-3">
                    <span className="grid size-9 place-items-center rounded-lg border border-line bg-surface text-fg-muted">{icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-fg">{label}</div>
                      {/* Visual scale of the three zones */}
                      <div className="mt-2 flex h-2 overflow-hidden rounded-full" aria-hidden>
                        <motion.div animate={{ width: `${t.warning}%` }} className="bg-ok/70" />
                        <motion.div animate={{ width: `${Math.max(0, t.critical - t.warning)}%` }} className="border-x-2 border-card bg-warn/80" />
                        <motion.div animate={{ width: `${Math.max(0, 100 - t.critical)}%` }} className="bg-crit/80" />
                      </div>
                    </div>
                  </div>
                  <Field label="Warning at (%)">
                    <input
                      type="number"
                      min={1}
                      max={99}
                      className={inputClass}
                      value={Number.isNaN(t.warning) ? "" : t.warning}
                      onChange={(e) => update((d) => ({ ...d, [key]: { ...d[key], warning: e.target.valueAsNumber } }))}
                    />
                  </Field>
                  <Field label="Critical at (%)">
                    <input
                      type="number"
                      min={2}
                      max={100}
                      className={inputClass}
                      value={Number.isNaN(t.critical) ? "" : t.critical}
                      onChange={(e) => update((d) => ({ ...d, [key]: { ...d[key], critical: e.target.valueAsNumber } }))}
                    />
                  </Field>
                </div>
              );
            })}
            {(() => {
              const b = draft.battery ?? DEFAULT_BATTERY;
              const setBattery = (patch: Partial<typeof b>) =>
                update((d) => ({ ...d, battery: { ...(d.battery ?? DEFAULT_BATTERY), ...patch } }));
              return (
                <div className="grid items-end gap-4 border-t border-line pt-5 sm:grid-cols-[minmax(0,1fr)_120px_120px]">
                  <div className="flex items-center gap-3">
                    <span className="grid size-9 place-items-center rounded-lg border border-line bg-surface text-fg-muted">
                      <BatteryMedium className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-fg">
                        Battery health <span className="font-normal text-fg-subtle">· % of design capacity, lower is worse</span>
                      </div>
                      <div className="mt-2 flex h-2 overflow-hidden rounded-full" aria-hidden>
                        <motion.div animate={{ width: `${b.critical}%` }} className="bg-crit/80" />
                        <motion.div animate={{ width: `${Math.max(0, b.warning - b.critical)}%` }} className="border-x-2 border-card bg-warn/80" />
                        <motion.div animate={{ width: `${Math.max(0, 100 - b.warning)}%` }} className="bg-ok/70" />
                      </div>
                    </div>
                  </div>
                  <Field label="Warning below (%)">
                    <input type="number" min={2} max={100} className={inputClass} value={Number.isNaN(b.warning) ? "" : b.warning} onChange={(e) => setBattery({ warning: e.target.valueAsNumber })} />
                  </Field>
                  <Field label="Critical below (%)">
                    <input type="number" min={1} max={99} className={inputClass} value={Number.isNaN(b.critical) ? "" : b.critical} onChange={(e) => setBattery({ critical: e.target.valueAsNumber })} />
                  </Field>
                </div>
              );
            })()}
            <p className="text-xs text-fg-subtle">
              Thresholds describe performance pressure. Exceeding one means a resource is busy or full — it does not mean hardware is failing.
            </p>
          </div>
        </Card>

        <Card title="Automatic reports" subtitle="Generated by the backend while it is running" icon={<FileClock className="size-4" />} hover={false} className="lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-fg">Generate reports automatically</div>
              <div className="text-xs text-fg-subtle">Reports appear on the Reports page with the source “Automatic”.</div>
            </div>
            <Toggle
              label="Automatic report generation"
              checked={draft.auto_report.enabled}
              onChange={(v) => update((d) => ({ ...d, auto_report: { ...d.auto_report, enabled: v } }))}
            />
          </div>
          <AnimatePresence initial={false}>
            {draft.auto_report.enabled && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                <div className="max-w-xs pt-4">
                  <Field label="Frequency">
                    <select
                      className={inputClass}
                      value={draft.auto_report.interval_hours}
                      onChange={(e) => update((d) => ({ ...d, auto_report: { ...d.auto_report, interval_hours: Number(e.target.value) } }))}
                    >
                      {AUTO_INTERVALS.map((h) => (
                        <option key={h} value={h}>
                          {h < 24 ? `Every ${h} hour${h === 1 ? "" : "s"}` : h === 168 ? "Weekly" : `Every ${h / 24} day${h === 24 ? "" : "s"}`}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </Card>
      </motion.div>
    </>
  );
}
