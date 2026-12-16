// What a page shows when the place data can't be read: "on its way" before the data release is published (api/data.ts
// answers "no_release"), or a short "couldn't load, try again" for anything else. Never a raw error or a dead end.
import { ArrowRight, Hourglass, RotateCcw, Unplug } from 'lucide-react';
import type { ReactNode } from 'react';
import { ApiError, isNoRelease } from '../../lib/api';
import { cx } from '../../lib/format';
import { linkClick } from '../../lib/router';
import { useApp } from '../../lib/store';
import { openSubscribe } from '../../lib/subscribe';

type Variant = 'page' | 'panel' | 'inline' | 'dark';

/** A readable name for a token, for a heading while its datasheet can't load: "Pittsburgh, PA", "ZIP 15213". */
export function tokenName(token: string): string {
  const t = token.toLowerCase();
  if (t === 'us') return 'United States';
  if (t.startsWith('zip/')) return `ZIP ${t.slice(4)}`;
  if (t.startsWith('tract/')) {
    const c = t.slice(-6);
    return `Tract ${c.slice(0, 4).replace(/^0+(?=\d)/, '')}${c.slice(4) === '00' ? '' : `.${c.slice(4)}`}`;
  }
  if (t.startsWith('county/')) return 'This county';
  if (t.startsWith('metro/')) return `${t.slice(6).replace(/-/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase())} metro area`;
  if (t.startsWith('region/')) return `The ${t.slice(7).replace(/^./, (c) => c.toUpperCase())}`;
  const m = t.match(/^([a-z]{2})\/(.+)$/);
  if (m) return `${m[2].replace(/-/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase())}, ${m[1].toUpperCase()}`;
  return t.length === 2 ? t.toUpperCase() : token;
}

const tones: Record<Variant, { box: string; icon: string; title: string; body: string; quiet: string }> = {
  page: {
    box: 'rounded-2xl bg-white p-6 ring-1 ring-stone-200 sm:p-8',
    icon: 'bg-violet-50 text-violet-600 ring-1 ring-violet-100',
    title: 'font-display text-[26px] font-bold leading-tight tracking-tight text-slate-950',
    body: 'text-body text-slate-600',
    quiet: 'text-small text-slate-500',
  },
  panel: {
    box: 'px-5 py-6',
    icon: 'bg-violet-50 text-violet-600 ring-1 ring-violet-100',
    title: 'font-display text-lead font-bold text-slate-950',
    body: 'text-small text-slate-600',
    quiet: 'text-caption text-slate-500',
  },
  inline: {
    box: 'rounded-2xl bg-white p-5 ring-1 ring-stone-200',
    icon: 'bg-violet-50 text-violet-600 ring-1 ring-violet-100',
    title: 'font-display text-title font-bold text-slate-950',
    body: 'text-small text-slate-600',
    quiet: 'text-caption text-slate-500',
  },
  dark: {
    box: 'max-w-sm text-center',
    icon: 'mx-auto bg-white/10 text-violet-200 ring-1 ring-white/15',
    title: 'font-display text-title font-bold text-white',
    body: 'text-small text-white/70',
    quiet: 'text-caption text-white/50',
  },
};

/** The place data isn't published yet. */
export function DataSoon({ variant = 'page', title, lead, children, className }: { variant?: Variant; title?: string; lead?: ReactNode; children?: ReactNode; className?: string }) {
  const subscribed = useApp((s) => s.subscribed);
  const t = tones[variant];
  const dark = variant === 'dark';
  return (
    <div className={cx(t.box, className)} role="status">
      <div className={cx('grid h-11 w-11 place-items-center rounded-2xl', t.icon)}>
        <Hourglass className="h-5 w-5" aria-hidden />
      </div>
      <p className={cx('mt-3', t.title)}>{title ?? 'Place data is on its way'}</p>
      <p className={cx('mt-1.5', t.body)}>Datasheets for every state, county, city, ZIP code and census tract are built and being published to the site. Check back soon.</p>
      {lead && <p className={cx('mt-1.5', t.body)}>{lead}</p>}
      {children}
      {(variant !== 'panel' || !subscribed) && (
        <div className={cx('mt-4 flex flex-wrap items-center gap-2', dark && 'justify-center')}>
          {variant !== 'panel' && (
            <a
              href="/map"
              onClick={linkClick}
              className={cx(
                'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-small font-semibold transition',
                dark ? 'bg-white text-slate-900 hover:bg-violet-50' : 'bg-violet-600 text-white shadow-sm shadow-violet-500/30 hover:bg-violet-700',
              )}
            >
              Explore the map <ArrowRight className="h-3.5 w-3.5" />
            </a>
          )}
          {!subscribed && (
            <button
              type="button"
              onClick={() => openSubscribe(null)}
              className={cx(
                'rounded-full px-3.5 py-1.5 text-small font-semibold ring-1 transition',
                dark ? 'text-white ring-white/25 hover:bg-white/10' : 'bg-white text-slate-700 ring-stone-200 hover:text-violet-700 hover:ring-violet-300',
              )}
            >
              Email me when it’s live
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Any read that failed: "on its way" when there is no release yet, else a short note with Try again. */
export function DataProblem({ error, retry, variant = 'page', title, lead }: { error: ApiError | null; retry?: () => void; variant?: Variant; title?: string; lead?: ReactNode }) {
  if (isNoRelease(error)) return <DataSoon variant={variant} title={title} lead={lead} />;
  const t = tones[variant];
  const dark = variant === 'dark';
  return (
    <div className={t.box} role="alert">
      <div className={cx('grid h-11 w-11 place-items-center rounded-2xl', dark ? t.icon : 'bg-stone-100 text-slate-500 ring-1 ring-stone-200')}>
        <Unplug className="h-5 w-5" aria-hidden />
      </div>
      <p className={cx('mt-3', t.title)}>{title ?? 'This didn’t load'}</p>
      {error?.message && <p className={cx('mt-1.5', t.body)}>{error.message}</p>}
      {error?.hint && error.code !== 'error' && <p className={cx('mt-1', t.quiet)}>{error.hint}</p>}
      {retry && (
        <button
          type="button"
          onClick={retry}
          className={cx(
            'mt-4 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-small font-semibold ring-1 transition',
            dark ? 'text-white ring-white/25 hover:bg-white/10' : 'bg-white text-slate-700 ring-stone-200 hover:text-violet-700 hover:ring-violet-300',
          )}
        >
          <RotateCcw className="h-3.5 w-3.5" /> Try again
        </button>
      )}
    </div>
  );
}
