// A row of tabs with one white pill that glides to the chosen tab (a shared layoutId, the reference's SPRING_TAB).
// Arrow keys, Home and End move between tabs (roving tabindex); the row scrolls sideways inside itself when the
// panel is narrow, never the page.
import { motion } from "motion/react";
import { type KeyboardEvent, type ReactNode, useEffect, useRef } from "react";
import { spring, SPRING_TAB } from "./springs";

export type TabDef<T extends string> = { id: T; label: ReactNode; dim?: boolean; title?: string };

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  layoutId,
  panelId,
}: {
  tabs: TabDef<T>[];
  value: T;
  onChange: (t: T) => void;
  label: string;
  layoutId: string;
  panelId: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // keep the chosen tab in view when the row scrolls
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [value]);
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((t) => t.id === value);
    let j = -1;
    if (e.key === "ArrowRight") j = (i + 1) % tabs.length;
    else if (e.key === "ArrowLeft") j = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = tabs.length - 1;
    if (j < 0) return;
    e.preventDefault();
    onChange(tabs[j].id);
    ref.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[j]?.focus();
  };
  return (
    <div className="tabs" role="tablist" aria-label={label} ref={ref} onKeyDown={key}>
      {tabs.map((t) => {
        const on = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`${panelId}-tab-${t.id}`}
            aria-selected={on}
            aria-controls={panelId}
            tabIndex={on ? 0 : -1}
            title={t.title}
            className={"tab" + (t.dim ? " dim" : "")}
            onClick={() => onChange(t.id)}
          >
            {on && <motion.span layoutId={layoutId} className="tab-pill" transition={spring(SPRING_TAB)} />}
            <span className="tab-label">{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}
