import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

export type SegOption<T extends string> = { value: T; label: ReactNode; title?: string; ariaLabel?: string };

/** A segmented control. A white thumb slides to the chosen option (the site's tab highlight). */
export function Seg<T extends string>({
  label,
  value,
  options,
  onChange,
  onPeek,
  className = "",
  id,
}: {
  label: string;
  value: T;
  options: SegOption<T>[];
  onChange: (v: T) => void;
  onPeek?: (v: T) => void; // pointer or focus on an option, before it is chosen (to prefetch)
  className?: string;
  id?: string;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const measure = () => {
      const b = el.querySelector<HTMLElement>(':scope > button[aria-pressed="true"]');
      setThumb(b ? { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight } : null);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    // slide only after the first placement, so the thumb doesn't fly in from the corner
    const raf = requestAnimationFrame(() => setReady(true));
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value, options.length]);

  return (
    <div ref={row} id={id} className={`seg${ready ? " ready" : ""} ${className}`} role="group" aria-label={label}>
      {thumb && <span className="seg-thumb" aria-hidden="true" style={{ transform: `translate(${thumb.x}px, ${thumb.y}px)`, width: thumb.w, height: thumb.h }} />}
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          aria-label={o.ariaLabel}
          title={o.title}
          onClick={() => onChange(o.value)}
          onPointerEnter={onPeek && (() => onPeek(o.value))}
          onFocus={onPeek && (() => onPeek(o.value))}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
