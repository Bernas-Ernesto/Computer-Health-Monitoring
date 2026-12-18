import { Activity, Check, FileText, ShieldOff } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { Footer } from "../components/layout/Footer";
import { Button } from "../components/ui/Button";
import { TermsContent, TERMS_VERSION } from "../content/terms";
import { cn } from "../utils/cn";
import { TermsContext } from "./contexts";

const STORAGE_KEY = "healthmoni-terms";

interface StoredAcceptance {
  version: string;
  acceptedAt: string;
}

function readAcceptance(): StoredAcceptance | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAcceptance;
    return parsed.version === TERMS_VERSION ? parsed : null; // new terms → ask again
  } catch {
    return null;
  }
}

/**
 * Blocks the whole app until the current Terms and Conditions are accepted.
 * Nothing behind the gate (API calls, WebSocket) runs before acceptance.
 */
export function TermsGate({ children }: { children: ReactNode }) {
  const [acceptance, setAcceptance] = useState<StoredAcceptance | null>(readAcceptance);

  const accept = useCallback(() => {
    const value = { version: TERMS_VERSION, acceptedAt: new Date().toISOString() };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    } catch {
      /* storage unavailable: acceptance lasts for this session */
    }
    setAcceptance(value);
  }, []);

  const withdraw = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setAcceptance(null);
  }, []);

  const value = useMemo(() => ({ acceptedAt: acceptance?.acceptedAt ?? null, withdraw }), [acceptance, withdraw]);

  return (
    <TermsContext.Provider value={value}>
      <AnimatePresence mode="wait">
        {acceptance ? (
          <motion.div key="app" className="h-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
            {children}
          </motion.div>
        ) : (
          <motion.div key="gate" className="h-full" exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.25 }}>
            <TermsScreen onAccept={accept} />
          </motion.div>
        )}
      </AnimatePresence>
    </TermsContext.Provider>
  );
}

function TermsScreen({ onAccept }: { onAccept: () => void }) {
  const [agreed, setAgreed] = useState(false);
  const [declined, setDeclined] = useState(false);
  const [readToEnd, setReadToEnd] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const onScroll = () => {
    const el = scrollRef.current;
    if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 24) setReadToEnd(true);
  };

  return (
    <div className="flex min-h-full flex-col overflow-y-auto">
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-2xl"
        >
          <div className="mb-6 flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent-2 text-white shadow-lg shadow-accent/20">
              <Activity className="size-5" strokeWidth={2.4} />
            </span>
            <div>
              <h1 className="text-lg font-semibold text-fg">Welcome to HealthMoni</h1>
              <p className="text-sm text-fg-muted">Please review and accept the Terms and Conditions to continue.</p>
            </div>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {declined ? (
              <motion.div
                key="declined"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="rounded-2xl border border-line bg-card p-8 text-center shadow-card"
                role="alert"
              >
                <span className="mx-auto grid size-12 place-items-center rounded-full bg-crit/10 text-crit">
                  <ShieldOff className="size-5" />
                </span>
                <h2 className="mt-4 text-base font-semibold text-fg">Terms not accepted</h2>
                <p className="mx-auto mt-1.5 max-w-sm text-sm text-fg-muted">
                  HealthMoni can only be used after accepting its Terms and Conditions. No system data has been collected or displayed.
                </p>
                <Button className="mt-5" onClick={() => setDeclined(false)} icon={<FileText className="size-4" />}>
                  Review the terms again
                </Button>
              </motion.div>
            ) : (
              <motion.div
                key="terms"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="overflow-hidden rounded-2xl border border-line bg-card shadow-card"
              >
                <header className="flex items-center gap-2 border-b border-line px-6 py-4">
                  <FileText className="size-4 text-fg-subtle" />
                  <h2 className="text-sm font-semibold text-fg">Terms and Conditions</h2>
                </header>
                <div ref={scrollRef} onScroll={onScroll} className="max-h-[50vh] overflow-y-auto px-6 py-5" tabIndex={0} aria-label="Terms and Conditions text">
                  <TermsContent />
                </div>
                <div className="space-y-4 border-t border-line bg-surface/50 px-6 py-5">
                  <label className="flex cursor-pointer items-start gap-3 text-sm text-fg">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={agreed}
                      onClick={() => setAgreed((a) => !a)}
                      className={cn(
                        "mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border transition-colors",
                        agreed ? "border-accent bg-accent text-white" : "border-line-strong bg-card",
                      )}
                    >
                      <AnimatePresence>
                        {agreed && (
                          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 500, damping: 25 }}>
                            <Check className="size-3.5" strokeWidth={3} />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </button>
                    <span onClick={() => setAgreed((a) => !a)}>
                      I have read and agree to the HealthMoni Terms and Conditions.
                      {!readToEnd && <span className="block text-xs text-fg-subtle">Scroll to the end of the terms to continue.</span>}
                    </span>
                  </label>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="ghost" onClick={() => setDeclined(true)}>
                      Decline
                    </Button>
                    <Button variant="primary" onClick={onAccept} disabled={!agreed || !readToEnd} icon={<Check className="size-4" />}>
                      I agree, continue
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </main>
      <Footer />
    </div>
  );
}
