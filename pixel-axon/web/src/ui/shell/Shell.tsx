// The page's frame: the canvas fills the window and the panels float over it (workstream F; the reference is the MUSA
// Test Site's ToolPage). The canvas never resizes when a panel opens, hides or is dragged: the shell writes the room
// the panels take to the store (`stagePad`), and the camera keeps its subject in the open part instead. The same
// numbers go to CSS (--pad-l, --pad-r, --pad-b) for the overlays that sit in the open part (renders, notices).
//   desktop and laptop: left panel (controls) and right panel (details; a drawer on laptop), each hideable
//   tablet and phone: a top bar (Back, Controls, the mark), the controls in a drawer, the details in a bottom sheet
import { Menu, PanelLeftOpen, PanelRightOpen } from "lucide-react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { type CSSProperties, type ReactNode, useCallback, useEffect, useRef } from "react";
import type { BuildingInfo, ModelRef } from "../../model/info";
import { useStore } from "../../state";
import { BottomSheet } from "./BottomSheet";
import { useDetails } from "./Details";
import { clampRight, GUTTER, LEFT_W, modeOf, narrow, rightDrawer, SHEET_MAX, SHEET_PEEK, sheetOpenHeight, usePanelWidth, useSides, useViewport } from "./layout";
import { LeftPanel } from "./LeftPanel";
import { RightPanel } from "./RightPanel";
import "./shell.css";
import { spring, SPRING_PANEL } from "./springs";

type Props = {
  heading?: ReactNode;
  brand: ReactNode;
  /** The canvas and what sits on it (labels, tooltip, renders, notices). */
  stage: ReactNode;
  /** The left panel's body, and its foot (the title block). */
  controls: ReactNode;
  foot?: ReactNode;
  modelRef: ModelRef | null;
  buildings: BuildingInfo[] | null;
  children?: ReactNode;
};

const same = (a: { left: number; right: number; bottom: number }, b: { left: number; right: number; bottom: number }) => a.left === b.left && a.right === b.right && a.bottom === b.bottom;

export function Shell({ heading, brand, stage, controls, foot, modelRef, buildings, children }: Props) {
  const { vw, vh } = useViewport();
  const lm = modeOf(vw);
  const isNarrow = narrow(lm);
  const sides = useSides();
  const dt = useDetails(modelRef, buildings);

  // a new subject opens the details again (the right side, or the sheet)
  const lastKey = useRef(dt.key);
  useEffect(() => {
    if (dt.key === lastKey.current) return;
    lastKey.current = dt.key;
    if (dt.has) useSides.getState().setSide(isNarrow ? { sheet: true } : { right: true });
  }, [dt.key, dt.has, isNarrow]);

  const leftOpen = !isNarrow && sides.left;
  const rightOpen = !isNarrow && sides.right && dt.has;
  const sheetShown = isNarrow && dt.has;

  // the right panel's width for the padding: the committed width only (not while the handle is dragged)
  const lastW = useRef(0);
  const committed = usePanelWidth((s) => (s.dragging ? -1 : clampRight(s.want, vw)));
  if (committed >= 0) lastW.current = committed;
  const pad = {
    left: leftOpen ? LEFT_W + GUTTER * 2 : 0,
    right: rightOpen ? lastW.current + GUTTER * 2 : 0,
    bottom: sheetShown ? (sides.sheet ? sheetOpenHeight(vh) : SHEET_PEEK) : 0,
  };
  useEffect(() => {
    const s = useStore.getState();
    if (!same(s.stagePad, pad)) s.set({ stagePad: pad });
  });

  // Esc closes the controls drawer first, then lets the sheet peek; the page's own Esc (unpin) comes after
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector(".sheet-wrap")) return;
      const s = useSides.getState();
      if (s.drawer) {
        s.setSide({ drawer: false });
        e.stopImmediatePropagation();
      }
    };
    addEventListener("keydown", key, true);
    return () => removeEventListener("keydown", key, true);
  }, []);
  // the drawer is only for narrow screens
  useEffect(() => {
    if (!isNarrow && useSides.getState().drawer) useSides.getState().setSide({ drawer: false });
  }, [isNarrow]);

  const hideLeft = useCallback(() => useSides.getState().setSide({ left: false }), []);
  const hideRight = useCallback(() => useSides.getState().setSide({ right: false }), []);
  const closeDrawer = useCallback(() => useSides.getState().setSide({ drawer: false }), []);
  const closeSheet = useCallback(() => {
    const s = useStore.getState();
    useSides.getState().setSide({ sheet: false });
    if (s.detail === "building") s.set({ pinned: null });
  }, []);

  const vars = { "--pad-l": `${pad.left}px`, "--pad-r": `${pad.right}px`, "--pad-b": `${pad.bottom}px` } as CSSProperties;
  const leftStyle: CSSProperties = isNarrow ? { width: `min(${LEFT_W + 40}px, calc(100% - ${GUTTER * 2}px))` } : { width: LEFT_W };

  return (
    <MotionConfig reducedMotion="user">
      <div className={"app shell" + (isNarrow ? " narrow" : "")} data-layout={lm} style={vars}>
        {heading}
        <main className="stage">{stage}</main>

        {isNarrow ? (
          <>
            <div className="topbar">
              <a className="back" href="/">
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M12.5 4.5 7 10l5.5 5.5" />
                </svg>
                Back
              </a>
              <button type="button" className="float-btn" onClick={() => sides.setSide({ drawer: true })} aria-expanded={sides.drawer} aria-label="Open the controls">
                <Menu aria-hidden="true" />
                <span>Controls</span>
              </button>
              <div className="topbar-brand">{brand}</div>
            </div>
            <AnimatePresence>
              {sides.drawer && (
                <motion.div key="backdrop" className="backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closeDrawer} aria-hidden="true" />
              )}
              {sides.drawer && (
                <LeftPanel key="drawer" drawer brand={brand} foot={foot} style={{ ...leftStyle, top: GUTTER, bottom: GUTTER }} onClose={closeDrawer}>
                  {controls}
                </LeftPanel>
              )}
            </AnimatePresence>
            <AnimatePresence>{sheetShown && <BottomSheet key="sheet" dt={dt} vh={vh} maxWidth={lm === "tablet" ? SHEET_MAX : undefined} onClose={closeSheet} />}</AnimatePresence>
          </>
        ) : (
          <>
            <AnimatePresence initial={false}>
              {leftOpen ? (
                <LeftPanel key="left" brand={brand} foot={foot} style={leftStyle} onClose={hideLeft}>
                  {controls}
                </LeftPanel>
              ) : (
                <motion.div key="show-left" className="edge-btns left" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={spring(SPRING_PANEL)}>
                  <a className="back" href="/">
                    <svg viewBox="0 0 20 20" aria-hidden="true">
                      <path d="M12.5 4.5 7 10l5.5 5.5" />
                    </svg>
                    Back
                  </a>
                  <button type="button" className="float-btn" onClick={() => sides.setSide({ left: true })} aria-label="Show the controls" title="Show the controls">
                    <PanelLeftOpen aria-hidden="true" />
                    <span>Controls</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
            <AnimatePresence initial={false}>
              {rightOpen && <RightPanel key="right" dt={dt} drawer={rightDrawer(lm)} onHide={hideRight} />}
              {!rightOpen && dt.has && (
                <motion.button
                  key="show-right"
                  type="button"
                  className="float-btn edge-right"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                  transition={spring(SPRING_PANEL)}
                  onClick={() => sides.setSide({ right: true })}
                  aria-label="Show the details"
                  title="Show the details"
                >
                  <PanelRightOpen aria-hidden="true" />
                  <span>Details</span>
                </motion.button>
              )}
            </AnimatePresence>
          </>
        )}
        {children}
      </div>
    </MotionConfig>
  );
}

