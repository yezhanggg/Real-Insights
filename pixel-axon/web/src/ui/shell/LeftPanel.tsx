// The left panel: the mark and Back in the header, the controls (fold cards) in a body that scrolls inside, and the
// title block (place, size, north and scale) at its foot. Desktop and laptop: fixed, hideable. Tablet and phone: a
// drawer from the left, closed with its button, the backdrop or Esc.
import { ArrowLeft, PanelLeftClose, X } from "lucide-react";
import { motion } from "motion/react";
import type { CSSProperties, ReactNode } from "react";
import { spring, SPRING_PANEL } from "./springs";

export function LeftPanel({ brand, children, foot, style, drawer, onClose }: { brand: ReactNode; children: ReactNode; foot?: ReactNode; style?: CSSProperties; drawer?: boolean; onClose: () => void }) {
  return (
    <motion.aside
      className={"panel lp" + (drawer ? " drawer" : "")}
      style={style}
      aria-label="Controls"
      initial={drawer ? { x: "-105%" } : { opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={drawer ? { x: "-105%", transition: spring({ duration: 0.2 }) } : { opacity: 0, x: "-110%" }}
      transition={spring(SPRING_PANEL)}
    >
      <div className="lp-head">
        <a className="icon-btn back-btn" href="/" aria-label="Back to Vision REAL" title="Back to Vision REAL">
          <ArrowLeft aria-hidden="true" />
        </a>
        {brand}
        <button type="button" className="icon-btn" onClick={onClose} aria-label={drawer ? "Close the controls" : "Hide the controls"} title={drawer ? "Close (Esc)" : "Hide the controls"}>
          {drawer ? <X aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
        </button>
      </div>
      <div className="lp-body">{children}</div>
      {foot && <div className="lp-foot">{foot}</div>}
    </motion.aside>
  );
}
