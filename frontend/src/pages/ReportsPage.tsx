import { Download, Eye, FileSpreadsheet, FileText, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { PageHeader, staggerContainer } from "../components/layout/Page";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Modal } from "../components/ui/Modal";
import { Skeleton } from "../components/ui/Skeleton";
import { EmptyState, ErrorState } from "../components/ui/States";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useSettings } from "../hooks/useSettings";
import { api } from "../services/api";
import type { Report, ReportSummary } from "../types/metrics";
import { formatBytes, formatDateTime, formatDuration, formatMhz, formatNumber, formatPercent, formatRate } from "../utils/format";

function DownloadLinks({ id }: { id: string }) {
  return (
    <>
      <a
        href={api.reportDownloadUrl(id, "pdf")}
        download
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-fg transition-colors hover:border-line-strong"
      >
        <Download className="size-3.5" /> PDF
      </a>
      <a
        href={api.reportDownloadUrl(id, "csv")}
        download
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-fg transition-colors hover:border-line-strong"
      >
        <FileSpreadsheet className="size-3.5" /> CSV
      </a>
    </>
  );
}

function Section({ title, rows }: { title: string; rows: [string, string | number | null | undefined][] }) {
  return (
    <section>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-fg-subtle">{title}</h3>
      <dl className="divide-y divide-line rounded-xl border border-line">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 px-3.5 py-2 text-sm">
            <dt className="text-fg-subtle">{k}</dt>
            <dd className="text-right font-medium text-fg tabular">{v ?? "Unavailable"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ReportPreview({ report }: { report: Report }) {
  const { system, cpu, memory, disk, network } = report;
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-xl border border-line bg-surface/60 p-4">
        <StatusBadge status={report.health.status} size="md" />
        <p className="text-sm text-fg-muted">{report.health.summary}</p>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <Section
          title="System"
          rows={[
            ["Hostname", system.hostname],
            ["Operating system", `${system.os_name} ${system.os_version}`],
            ["Architecture", system.architecture],
            ["Processor", system.cpu_model],
            ["Python", system.python_version],
            ["Boot time", formatDateTime(system.boot_time)],
            ["Uptime", formatDuration(system.uptime_seconds)],
          ]}
        />
        <Section
          title="CPU"
          rows={[
            ["Usage", formatPercent(cpu.percent)],
            ["Average (window)", formatPercent(cpu.history.average)],
            ["Peak (window)", formatPercent(cpu.history.peak)],
            ["Cores / threads", `${cpu.cores_physical ?? "—"} / ${cpu.cores_logical}`],
            ["Frequency", formatMhz(cpu.frequency_mhz)],
          ]}
        />
        <Section
          title="Memory"
          rows={[
            ["Total", formatBytes(memory.total)],
            ["Used", formatBytes(memory.used)],
            ["Available", formatBytes(memory.available)],
            ["Usage", formatPercent(memory.percent)],
            ["Peak (window)", formatPercent(memory.history.peak)],
          ]}
        />
        <Section
          title="Network"
          rows={[
            ["Total received", formatBytes(network.bytes_recv)],
            ["Total sent", formatBytes(network.bytes_sent)],
            ["Download speed", formatRate(network.download_speed)],
            ["Upload speed", formatRate(network.upload_speed)],
          ]}
        />
      </div>
      {report.battery && (
        <Section
          title="Battery"
          rows={[
            ["Health", report.battery.health_percent != null ? `${formatPercent(report.battery.health_percent)} of design capacity` : "Not reported"],
            ["Wear level", formatPercent(report.battery.wear_percent)],
            ["Design capacity", report.battery.design_capacity ? `${formatNumber(report.battery.design_capacity)} ${report.battery.capacity_unit ?? ""}` : null],
            ["Full charge capacity", report.battery.full_charge_capacity ? `${formatNumber(report.battery.full_charge_capacity)} ${report.battery.capacity_unit ?? ""}` : null],
            ["Charge level", formatPercent(report.battery.percent)],
            ["Cycle count", report.battery.cycle_count ?? "Not reported"],
          ]}
        />
      )}
      <Section
        title="Disk"
        rows={[
          ["Capacity", `${formatBytes(disk.used)} used of ${formatBytes(disk.total)} (${formatPercent(disk.percent)})`],
          ...disk.partitions.map((p) => [p.mountpoint, `${formatBytes(p.free)} free · ${formatPercent(p.percent)} used`] as [string, string]),
        ]}
      />
      <p className="text-xs text-fg-subtle">
        Sampling window: {report.window.samples} samples over {formatDuration(report.window.duration_seconds)}. {report.notes.join(" ")}
      </p>
    </div>
  );
}

export default function ReportsPage() {
  const { settings } = useSettings();
  const [reports, setReports] = useState<ReportSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Report | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [toDelete, setToDelete] = useState<ReportSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      setReports(await api.listReports());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reports");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const generate = async () => {
    setGenerating(true);
    setActionError(null);
    try {
      const report = await api.createReport();
      await load();
      setPreview(report);
      setPreviewOpen(true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Report generation failed");
    } finally {
      setGenerating(false);
    }
  };

  const view = async (id: string) => {
    setActionError(null);
    try {
      setPreview(await api.getReport(id));
      setPreviewOpen(true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not open report");
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api.deleteReport(toDelete.id);
      setReports((prev) => prev?.filter((r) => r.id !== toDelete.id) ?? null);
      setToDelete(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Reports"
        description="Generate a snapshot of this computer's health and export it as PDF or CSV."
        actions={
          <Button variant="primary" onClick={generate} disabled={generating} icon={generating ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}>
            {generating ? "Generating…" : "Generate report"}
          </Button>
        }
      />

      <AnimatePresence>
        {actionError && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-4 overflow-hidden rounded-xl border border-crit/30 bg-crit/10 px-4 py-3 text-sm text-crit"
            role="alert"
          >
            {actionError}
          </motion.div>
        )}
      </AnimatePresence>

      {error && !reports ? (
        <ErrorState title="Could not load reports" message={error} onRetry={load} />
      ) : (
        <motion.div variants={staggerContainer} initial="hidden" animate="show" className="space-y-5">
          <Card
            title="Report history"
            subtitle={
              settings?.auto_report.enabled
                ? `Automatic reports every ${settings.auto_report.interval_hours}h are enabled`
                : "Automatic reports are off — enable them in Settings"
            }
            icon={<FileText className="size-4" />}
            hover={false}
            bodyClassName="px-0 pb-2 pt-3"
          >
            {!reports ? (
              <div className="space-y-2 px-5 pb-3">
                {Array.from({ length: 4 }, (_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : reports.length === 0 ? (
              <EmptyState
                icon={<FileText className="size-5" />}
                title="No reports yet"
                message="Generate your first report to capture current CPU, memory, disk, network and uptime figures."
                action={
                  <Button variant="primary" onClick={generate} disabled={generating} icon={<Plus className="size-4" />}>
                    Generate report
                  </Button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="text-xs text-fg-subtle">
                    <tr className="border-b border-line">
                      <th className="px-5 py-2 font-medium">Generated</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 text-right font-medium">CPU</th>
                      <th className="px-3 py-2 text-right font-medium">Memory</th>
                      <th className="px-3 py-2 text-right font-medium">Disk</th>
                      <th className="px-3 py-2 font-medium">Source</th>
                      <th className="px-5 py-2 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="tabular">
                    <AnimatePresence initial={false}>
                      {reports.map((r) => (
                        <motion.tr
                          key={r.id}
                          layout
                          initial={{ opacity: 0, backgroundColor: "color-mix(in srgb, var(--accent) 12%, transparent)" }}
                          animate={{ opacity: 1, backgroundColor: "rgba(0,0,0,0)" }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.6 }}
                          className="border-b border-line last:border-0"
                        >
                          <td className="px-5 py-3">
                            <div className="font-medium text-fg">{formatDateTime(r.generated_at)}</div>
                            <div className="text-xs text-fg-subtle">{r.id}</div>
                          </td>
                          <td className="px-3 py-3">
                            <StatusBadge status={r.status} />
                          </td>
                          <td className="px-3 py-3 text-right text-fg">{formatPercent(r.cpu_percent)}</td>
                          <td className="px-3 py-3 text-right text-fg">{formatPercent(r.memory_percent)}</td>
                          <td className="px-3 py-3 text-right text-fg">{formatPercent(r.disk_percent)}</td>
                          <td className="px-3 py-3 capitalize text-fg-muted">{r.source}</td>
                          <td className="px-5 py-3">
                            <div className="flex justify-end gap-1.5">
                              <Button size="sm" variant="ghost" onClick={() => view(r.id)} icon={<Eye className="size-3.5" />} aria-label={`View report ${r.id}`}>
                                View
                              </Button>
                              <DownloadLinks id={r.id} />
                              <button
                                onClick={() => setToDelete(r)}
                                className="grid size-8 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-crit/10 hover:text-crit"
                                aria-label={`Delete report ${r.id}`}
                                title="Delete report"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </div>
                          </td>
                        </motion.tr>
                      ))}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </motion.div>
      )}

      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        size="lg"
        title="System health report"
        description={preview ? `${preview.system.hostname} · ${formatDateTime(preview.generated_at)}` : undefined}
        footer={preview && <DownloadLinks id={preview.id} />}
      >
        {preview && <ReportPreview report={preview} />}
      </Modal>

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        size="sm"
        title="Delete report?"
        description="This permanently removes the stored report file."
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDelete} disabled={deleting} icon={<Trash2 className="size-4" />}>
              {deleting ? "Deleting…" : "Delete"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-fg-muted">
          Report <span className="font-medium text-fg">{toDelete?.id}</span> from {formatDateTime(toDelete?.generated_at)} will be deleted.
        </p>
      </Modal>
    </>
  );
}
