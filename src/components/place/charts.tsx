// Small SVG charts for place pages and Story cards. No chart library: every mark is drawn here, so the look stays
// with the design system (violet for "this place", stone for the others) and every label is a real value.
import type { StoryPoint } from '../../core/story';
import { cx } from '../../lib/format';

type Tone = 'light' | 'dark';
const ink = (t: Tone) => (t === 'dark' ? '#ffffff' : '#0f172a');
const soft = (t: Tone) => (t === 'dark' ? 'rgba(255,255,255,0.55)' : '#94a3b8');
const accent = (t: Tone) => (t === 'dark' ? '#ddd6fe' : 'rgb(124 58 237)');

/** A line with dots at each point; the last point is labeled. `alt` draws a second, dashed line (after inflation). */
export function LineChart({ points, alt, tone = 'light', height = 120, className }: { points: StoryPoint[]; alt?: (number | null)[]; tone?: Tone; height?: number; className?: string }) {
  const vals = [...points.map((p) => p.value), ...(alt ?? [])].filter((v): v is number => v != null);
  if (vals.length < 2) return null;
  const W = 320;
  const H = height;
  const pad = { l: 6, r: 6, t: 18, b: 22 };
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || Math.abs(max) || 1;
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(1, points.length - 1);
  const y = (v: number) => pad.t + (1 - (v - min) / span) * (H - pad.t - pad.b);
  const path = (vs: (number | null)[]) =>
    vs
      .map((v, i) => (v == null ? null : `${x(i)},${y(v)}`))
      .filter(Boolean)
      .map((p, i) => `${i ? 'L' : 'M'}${p}`)
      .join(' ');
  const last = points.length - 1;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={cx('w-full', className)} role="img" aria-label={points.map((p) => `${p.label}: ${p.display}`).join(', ')}>
      {alt && <path d={path(alt)} fill="none" stroke={soft(tone)} strokeWidth={1.5} strokeDasharray="4 4" />}
      <path d={path(points.map((p) => p.value))} fill="none" stroke={accent(tone)} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (p.value == null ? null : <circle key={i} cx={x(i)} cy={y(p.value)} r={i === last ? 4 : 2.5} fill={accent(tone)} />))}
      <text x={pad.l} y={H - 6} fontSize={11} fill={soft(tone)}>
        {points[0].label}
      </text>
      <text x={W - pad.r} y={H - 6} fontSize={11} fill={soft(tone)} textAnchor="end">
        {points[last].label}
      </text>
      {points[last].value != null && (
        <text x={x(last)} y={y(points[last].value!) - 9} fontSize={12} fontWeight={700} fill={ink(tone)} textAnchor="end">
          {points[last].display}
        </text>
      )}
    </svg>
  );
}

/** Vertical bars, labeled underneath; highlighted bars are the accent color. */
export function Columns({ points, tone = 'light', height = 130 }: { points: StoryPoint[]; tone?: Tone; height?: number }) {
  const vals = points.map((p) => p.value ?? 0);
  const max = Math.max(...vals, 1);
  const W = 320;
  const H = height;
  const gap = 6;
  const bw = (W - gap * (points.length - 1)) / points.length;
  const few = points.length <= 5;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={points.map((p) => `${p.label}: ${p.display}`).join(', ')}>
      {points.map((p, i) => {
        const h = ((p.value ?? 0) / max) * (H - 38);
        const x = i * (bw + gap);
        return (
          <g key={i}>
            <rect x={x} y={H - 20 - h} width={bw} height={h} rx={3} fill={p.highlight ? accent(tone) : tone === 'dark' ? 'rgba(255,255,255,0.28)' : '#e7e5e4'} />
            {(few || p.highlight) && (
              <text x={x + bw / 2} y={H - 26 - h} fontSize={few ? 12 : 10} fontWeight={700} fill={ink(tone)} textAnchor="middle">
                {p.display}
              </text>
            )}
            {(few || i === 0 || i === points.length - 1 || p.highlight) && (
              <text x={x + bw / 2} y={H - 5} fontSize={few ? 11 : 10} fill={soft(tone)} textAnchor="middle">
                {few ? p.label.replace(/^(\d{4})-(\d{4})$/, '$1–$2') : p.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Horizontal bars with the value at the end: this place against its county, state and the nation. */
export function Bars({ points, tone = 'light' }: { points: StoryPoint[]; tone?: Tone }) {
  const max = Math.max(...points.map((p) => p.value ?? 0), 1);
  return (
    <div className="space-y-2.5">
      {points.map((p, i) => (
        <div key={i}>
          <div className={cx('flex justify-between text-[13px]', tone === 'dark' ? 'text-white/80' : 'text-slate-600')}>
            <span className={cx(p.highlight && 'font-semibold', p.highlight && (tone === 'dark' ? 'text-white' : 'text-slate-900'))}>{p.label}</span>
            <span className={cx('tnum font-semibold', tone === 'dark' ? 'text-white' : 'text-slate-900')}>{p.display}</span>
          </div>
          <div className={cx('mt-1 h-2 rounded-full', tone === 'dark' ? 'bg-white/15' : 'bg-stone-100')}>
            <div className="h-2 rounded-full" style={{ width: `${Math.max(2, ((p.value ?? 0) / max) * 100)}%`, background: p.highlight ? accent(tone) : tone === 'dark' ? 'rgba(255,255,255,0.45)' : '#a8a29e' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Two neighbors side by side (the Story "line" card). */
export function Pair({ points, tone = 'light' }: { points: StoryPoint[]; tone?: Tone }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {points.map((p, i) => (
        <div key={i} className={cx('rounded-2xl px-4 py-4 text-center', tone === 'dark' ? (p.highlight ? 'bg-white text-violet-700' : 'bg-white/15 text-white') : p.highlight ? 'bg-violet-600 text-white' : 'bg-stone-100 text-slate-800')}>
          <div className="font-display text-[26px] font-bold tnum">{p.display}</div>
          <div className="mt-1 text-[13px] opacity-80">{p.label}</div>
        </div>
      ))}
    </div>
  );
}

/** One bar split in two (rent / own). */
export function Split({ points, tone = 'light' }: { points: StoryPoint[]; tone?: Tone }) {
  const [a, b] = points;
  const total = (a.value ?? 0) + (b.value ?? 0) || 1;
  return (
    <div>
      <div className="flex h-4 overflow-hidden rounded-full">
        <div style={{ width: `${((a.value ?? 0) / total) * 100}%`, background: accent(tone) }} />
        <div style={{ width: `${((b.value ?? 0) / total) * 100}%`, background: tone === 'dark' ? 'rgba(255,255,255,0.3)' : '#d6d3d1' }} />
      </div>
      <div className={cx('mt-2 flex justify-between text-[13px]', tone === 'dark' ? 'text-white/85' : 'text-slate-600')}>
        <span>
          <b className="tnum">{a.display}</b> {a.label.toLowerCase()}
        </span>
        <span>
          <b className="tnum">{b.display}</b> {b.label.toLowerCase()}
        </span>
      </div>
    </div>
  );
}

/** A 64×20 trend line for a table row. */
export function Spark({ values }: { values: (number | null)[] }) {
  const vs = values.filter((v): v is number => v != null);
  if (vs.length < 2) return null;
  const min = Math.min(...vs);
  const max = Math.max(...vs);
  const span = max - min || 1;
  const pts = values.map((v, i) => (v == null ? null : `${(i * 60) / (values.length - 1) + 2},${18 - ((v - min) / span) * 16}`)).filter(Boolean);
  return (
    <svg viewBox="0 0 64 20" className="h-5 w-16" aria-hidden>
      <polyline points={pts.join(' ')} fill="none" stroke="rgb(124 58 237)" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
