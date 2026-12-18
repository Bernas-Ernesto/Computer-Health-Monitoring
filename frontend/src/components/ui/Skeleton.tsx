import { motion } from "motion/react";
import { cn } from "../../utils/cn";

export function Skeleton({ className }: { className?: string }) {
  return (
    <motion.div
      className={cn("rounded-lg bg-line/80", className)}
      animate={{ opacity: [0.45, 0.9, 0.45] }}
      transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
      aria-hidden
    />
  );
}

/** Placeholder grid shown while the first snapshot is loading. */
export function DashboardSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading monitoring data">
      <Skeleton className="h-36 w-full rounded-2xl" />
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className="space-y-4 rounded-2xl border border-line bg-card p-5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="mx-auto size-28 rounded-full" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        ))}
      </div>
      <Skeleton className="h-72 w-full rounded-2xl" />
    </div>
  );
}
