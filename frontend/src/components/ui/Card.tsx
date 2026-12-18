import { motion, type HTMLMotionProps } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "../../utils/cn";

export const cardVariants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const } },
};

interface CardProps extends Omit<HTMLMotionProps<"section">, "title"> {
  title?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  subtitle?: ReactNode;
  hover?: boolean;
  bodyClassName?: string;
  children?: ReactNode;
}

/** Dashboard card with entrance animation (inherits stagger from parent) and hover elevation. */
export function Card({
  title,
  icon,
  action,
  subtitle,
  hover = true,
  className,
  bodyClassName,
  children,
  ...rest
}: CardProps) {
  return (
    <motion.section
      variants={cardVariants}
      whileHover={hover ? { y: -2, boxShadow: "var(--shadow-hover)" } : undefined}
      transition={{ type: "spring", stiffness: 300, damping: 26 }}
      className={cn(
        "relative flex flex-col rounded-2xl border border-line bg-card shadow-card",
        className,
      )}
      {...rest}
    >
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 px-5 pt-4">
          <div className="flex min-w-0 items-center gap-2.5">
            {icon && (
              <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-line bg-surface text-fg-muted">
                {icon}
              </span>
            )}
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-fg">{title}</h2>
              {subtitle && <p className="truncate text-xs text-fg-subtle">{subtitle}</p>}
            </div>
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </header>
      )}
      <div className={cn("flex-1 px-5 pb-5 pt-4", bodyClassName)}>{children}</div>
    </motion.section>
  );
}
