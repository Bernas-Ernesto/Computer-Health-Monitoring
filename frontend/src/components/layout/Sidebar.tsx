import { Activity, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { NavLink } from "react-router-dom";
import { useMonitor } from "../../hooks/useMonitor";
import { NAV_ITEMS } from "../../layouts/navigation";
import { cn } from "../../utils/cn";
import { CONNECTION_META, StatusDot } from "./ConnectionIndicator";

interface SidebarProps {
  collapsed: boolean;
  onToggle?: () => void;
  onNavigate?: () => void;
  mobile?: boolean;
}

const fade = {
  initial: { opacity: 0, x: -6 },
  animate: { opacity: 1, x: 0, transition: { delay: 0.08, duration: 0.18 } },
  exit: { opacity: 0, x: -6, transition: { duration: 0.1 } },
};

export function Sidebar({ collapsed, onToggle, onNavigate, mobile = false }: SidebarProps) {
  const { connection, paused, snapshot } = useMonitor();
  const meta = CONNECTION_META[connection];
  const showText = !collapsed;

  return (
    <motion.aside
      animate={{ width: collapsed ? 76 : 256 }}
      initial={false}
      transition={{ type: "spring", stiffness: 320, damping: 34 }}
      className="flex h-full shrink-0 flex-col border-r border-line bg-surface"
      aria-label="Main navigation"
    >
      {/* Logo */}
      <div className="flex h-16 items-center gap-3 border-b border-line px-[18px]">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent-2 text-white shadow-lg shadow-accent/20">
          <Activity className="size-5" strokeWidth={2.4} />
        </span>
        <AnimatePresence initial={false}>
          {showText && (
            <motion.div {...fade} className="min-w-0 leading-tight">
              <div className="truncate text-sm font-semibold text-fg">HealthMoni</div>
              <div className="truncate text-[11px] text-fg-subtle">System performance</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto overflow-x-hidden px-3 py-4">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            onClick={onNavigate}
            title={collapsed ? label : undefined}
            className={({ isActive }) =>
              cn(
                "group relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                isActive ? "text-fg" : "text-fg-muted hover:bg-card hover:text-fg",
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.span
                    layoutId={mobile ? "nav-active-mobile" : "nav-active"}
                    className="absolute inset-0 rounded-lg border border-line bg-card shadow-sm"
                    transition={{ type: "spring", stiffness: 420, damping: 36 }}
                  >
                    <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-x-[1px] -translate-y-1/2 rounded-full bg-accent" />
                  </motion.span>
                )}
                <Icon className={cn("relative size-[18px] shrink-0", isActive && "text-accent")} />
                <AnimatePresence initial={false}>
                  {showText && (
                    <motion.span {...fade} className="relative truncate">
                      {label}
                    </motion.span>
                  )}
                </AnimatePresence>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Connection status + collapse */}
      <div className="space-y-2 border-t border-line p-3">
        <div
          className={cn("flex items-center gap-3 rounded-lg bg-card/60 px-3 py-2.5", collapsed && "justify-center px-0")}
          title={collapsed ? meta.label : undefined}
          role="status"
        >
          <StatusDot state={connection} paused={paused} />
          <AnimatePresence initial={false}>
            {showText && (
              <motion.div {...fade} className="min-w-0 leading-tight">
                <div className="truncate text-xs font-medium text-fg">
                  {paused && connection === "live" ? "Paused" : meta.label}
                </div>
                <div className="truncate text-[11px] text-fg-subtle">
                  {connection === "live" && snapshot ? `Sampling every ${snapshot.interval}s` : "Monitoring service offline"}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        {onToggle && (
          <button
            onClick={onToggle}
            className={cn(
              "flex h-9 w-full items-center gap-3 rounded-lg px-3 text-xs font-medium text-fg-subtle transition-colors hover:bg-card hover:text-fg",
              collapsed && "justify-center px-0",
            )}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            {showText && <span>Collapse</span>}
          </button>
        )}
      </div>
    </motion.aside>
  );
}
