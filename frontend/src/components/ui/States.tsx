import { RefreshCw, WifiOff } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Button } from "./Button";

export function ErrorState({
  title = "Monitoring service unavailable",
  message,
  onRetry,
}: {
  title?: string;
  message: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto flex max-w-md flex-col items-center rounded-2xl border border-line bg-card px-8 py-10 text-center"
      role="alert"
    >
      <span className="grid size-12 place-items-center rounded-full bg-crit/10 text-crit">
        <WifiOff className="size-5" />
      </span>
      <h2 className="mt-4 text-base font-semibold text-fg">{title}</h2>
      <p className="mt-1.5 text-sm text-fg-muted">{message}</p>
      {onRetry && (
        <Button className="mt-5" onClick={onRetry} icon={<RefreshCw className="size-4" />}>
          Retry connection
        </Button>
      )}
    </motion.div>
  );
}

export function EmptyState({ icon, title, message, action }: { icon: ReactNode; title: string; message: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-full border border-line bg-surface text-fg-subtle">{icon}</span>
      <h3 className="mt-4 text-sm font-semibold text-fg">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-fg-muted">{message}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
