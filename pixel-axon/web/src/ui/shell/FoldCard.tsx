// A card that folds with one click on its title, remembered in localStorage (after the MUSA Test Site's FoldCard).
// `extra` sits on the title row beside the fold button (a value, a reset), outside it, so both stay their own control.
// `Fold` is the same thing without the card (folds inside the details panel), not remembered unless given a key.
import { ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useId, useState } from "react";
import { spring, SPRING_FOLD } from "./springs";

function readOpen(key: string | undefined, fallback: boolean) {
  if (!key) return fallback;
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v !== "0";
  } catch {
    return fallback;
  }
}

function useFold(storageKey: string | undefined, defaultOpen: boolean) {
  const [open, setOpen] = useState(() => readOpen(storageKey, defaultOpen));
  const toggle = () => {
    setOpen(!open);
    if (storageKey)
      try {
        localStorage.setItem(storageKey, open ? "0" : "1");
      } catch {
        /* storage blocked: the fold lasts for this visit only */
      }
  };
  return [open, toggle] as const;
}

function Body({ open, id, className, children }: { open: boolean; id: string; className: string; children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          key="body"
          id={id}
          className="fold-clip"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={spring(SPRING_FOLD)}
        >
          <div className={className}>{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function FoldCard({
  title,
  storageKey,
  extra,
  icon,
  defaultOpen = true,
  className,
  children,
}: {
  title: string;
  storageKey: string;
  extra?: ReactNode;
  icon?: ReactNode;
  defaultOpen?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [open, toggle] = useFold(`clm.fold.${storageKey}`, defaultOpen);
  const id = useId();
  return (
    <section className={"fold-card" + (open ? " open" : "") + (className ? ` ${className}` : "")} aria-label={title}>
      <div className="fold-head">
        <button type="button" className="fold-btn" onClick={toggle} aria-expanded={open} aria-controls={id}>
          {icon && <span className="fold-icon">{icon}</span>}
          <span className="fold-title">{title}</span>
          <ChevronDown className="fold-chev" aria-hidden="true" />
        </button>
        {extra && <div className="fold-extra">{extra}</div>}
      </div>
      <Body open={open} id={id} className="fold-body">
        {children}
      </Body>
    </section>
  );
}

/** A fold inside the details panel: closed at first (answer first, the rest on request). */
export function Fold({ title, hint, storageKey, defaultOpen = false, children }: { title: ReactNode; hint?: ReactNode; storageKey?: string; defaultOpen?: boolean; children: ReactNode }) {
  const [open, toggle] = useFold(storageKey ? `clm.fold.${storageKey}` : undefined, defaultOpen);
  const id = useId();
  return (
    <section className={"fold" + (open ? " open" : "")}>
      <button type="button" className="fold-row" onClick={toggle} aria-expanded={open} aria-controls={id}>
        <span className="fold-row-title">{title}</span>
        {hint != null && <span className="fold-row-hint">{hint}</span>}
        <ChevronDown className="fold-chev" aria-hidden="true" />
      </button>
      <Body open={open} id={id} className="fold-inner">
        {children}
      </Body>
    </section>
  );
}
