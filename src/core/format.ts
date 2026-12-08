// How values read on the page and in answers. One function per idea, so every channel formats the same way.
import type { Unit } from './types.js';

const int = (v: number) => Math.round(v).toLocaleString('en-US');

export function display(v: number | null | undefined, unit: Unit): string {
  if (v == null || !Number.isFinite(v)) return '—';
  switch (unit) {
    case 'usd':
    case 'usd_month':
      return `${v < 0 ? '−' : ''}$${int(Math.abs(v))}`;
    case 'usd_big': {
      const a = Math.abs(v);
      const s = a >= 1e12 ? `${(a / 1e12).toFixed(2)}T` : a >= 1e9 ? `${(a / 1e9).toFixed(1)}B` : a >= 1e6 ? `${(a / 1e6).toFixed(1)}M` : int(a);
      return `${v < 0 ? '−' : ''}$${s}`;
    }
    case 'pct':
      return `${v.toFixed(1)}%`;
    case 'years':
      return v.toFixed(1);
    case 'year':
      return String(Math.round(v));
    case 'per_sqmi':
      return Math.abs(v) < 10 ? v.toFixed(1) : int(v);
    case 'ratio':
      return Math.abs(v) < 10 ? v.toFixed(2) : v.toFixed(1);
    default:
      return int(v);
  }
}

/** A margin of error the way the value reads: "±$145", "±2.1 pts", "±412". */
export function moeDisplay(moe: number, unit: Unit): string {
  if (unit === 'pct') return `±${moe.toFixed(1)} pts`;
  return `±${display(moe, unit)}`;
}

/** A difference: "+15.6%" for levels, "+1.4 pts" for rates (percentage points). */
export function diffDisplay(v: number, unit: 'pct' | 'pts'): string {
  const sign = v > 0 ? '+' : v < 0 ? '−' : '';
  return unit === 'pct' ? `${sign}${Math.abs(v).toFixed(1)}%` : `${sign}${Math.abs(v).toFixed(1)} pts`;
}

/** A gap between two values of the same unit: "$2,213", "61.7 pts", "1,204". */
export function gapDisplay(v: number, unit: Unit): string {
  if (unit === 'pct') return `${Math.abs(v).toFixed(1)} pts`;
  return display(Math.abs(v), unit);
}

/** "a month" after monthly money, nothing otherwise. */
export const per = (unit: Unit) => (unit === 'usd_month' ? ' a month' : '');

/** Rounds for sentences: 1.7 → "1.7", 74.2 → "74". */
export const roundForText = (v: number) => (Math.abs(v) >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
