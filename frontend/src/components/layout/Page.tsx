import { motion } from "motion/react";
import type { ReactNode } from "react";
import { useMonitor } from "../../hooks/useMonitor";
import type { Snapshot } from "../../types/metrics";
import { DashboardSkeleton } from "../ui/Skeleton";
import { ErrorState } from "../ui/States";

export const staggerContainer = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.02 } },
};

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-fg">{title}</h1>
        {description && <p className="mt-1 text-sm text-fg-muted">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Wraps a page that needs live data: handles loading, offline and stagger animation. */
export function LivePage({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: (snapshot: Snapshot) => ReactNode;
}) {
  const { snapshot, connection, reconnect } = useMonitor();

  return (
    <>
      <PageHeader title={title} description={description} actions={actions} />
      {!snapshot ? (
        connection === "offline" ? (
          <ErrorState
            message="HealthMoni could not reach its monitoring service. Try again, or restart HealthMoni. (Running from source? Start the backend with `python -m app` first.)"
            onRetry={reconnect}
          />
        ) : (
          <DashboardSkeleton />
        )
      ) : (
        <motion.div variants={staggerContainer} initial="hidden" animate="show" className="space-y-5">
          {children(snapshot)}
        </motion.div>
      )}
    </>
  );
}
