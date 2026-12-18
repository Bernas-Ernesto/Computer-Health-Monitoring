import { useContext, useState } from "react";
import { TermsContext } from "../../context/contexts";
import { TermsContent } from "../../content/terms";
import { formatDateTime } from "../../utils/format";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";

export function Footer() {
  const terms = useContext(TermsContext);
  const [open, setOpen] = useState(false);
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-line px-4 py-5 text-xs text-fg-subtle sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
        <p>
          © {year} <span className="font-semibold text-fg-muted">HealthMoni</span> · Built by{" "}
          <a href="https://bernas-ernesto.vercel.app" target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:underline">
            bernas.dev
          </a>
        </p>
        <nav className="flex items-center gap-4">
          <button onClick={() => setOpen(true)} className="transition-colors hover:text-fg">
            Terms and Conditions
          </button>
          <span className="hidden sm:inline">Your data never leaves this computer</span>
        </nav>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="lg"
        title="Terms and Conditions"
        description={terms?.acceptedAt ? `You accepted these terms on ${formatDateTime(terms.acceptedAt)}.` : "HealthMoni by bernas.dev"}
        footer={
          <>
            {terms?.acceptedAt && (
              <Button
                variant="ghost"
                onClick={() => {
                  setOpen(false);
                  terms.withdraw();
                }}
              >
                Withdraw acceptance
              </Button>
            )}
            <Button onClick={() => setOpen(false)}>Close</Button>
          </>
        }
      >
        <TermsContent />
      </Modal>
    </footer>
  );
}
