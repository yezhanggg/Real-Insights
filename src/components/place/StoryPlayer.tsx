// /p/<token>/story — a place as a run of cards you tap through, like a phone story. Tap the right side (or →) for the
// next card, the left side (or ←) for the one before; hold to pause. It plays on its own unless the reader prefers
// reduced motion. "Read as a page" shows every card as plain text. Every number on a card names its source and year.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import SaveButton from '../account/SaveButton';
import { Download, FileText, Pause, Play, Presentation, Share2, X } from 'lucide-react';
import { api, isNoRelease, useData } from '../../lib/api';
import { DataProblem, tokenName } from './DataSoon';
import { linkClick, navigate, placeHref } from '../../lib/router';
import type { StoryCard, StoryKind } from '../../core/story';
import { cx } from '../../lib/format';
import { site } from '../../lib/content';
import { Bars, Columns, LineChart, Pair, Split } from './charts';
import { craftApi, download, editorUrl, PPTX_TYPE } from '../../lib/craft';
import { storyDeck } from '../../core/deck';
import type { StorySpec } from '../../core/story';

const SECONDS = 7;
const THEME: Record<StoryCard['theme'], { bg: string; tone: 'light' | 'dark'; kicker: string; text: string; sub: string }> = {
  violet: { bg: 'bg-[linear-gradient(160deg,#7c3aed_0%,#5b21b6_100%)]', tone: 'dark', kicker: 'text-violet-200', text: 'text-white', sub: 'text-violet-100/85' },
  ink: { bg: 'bg-[linear-gradient(160deg,#1e1b2e_0%,#0f0c1d_100%)]', tone: 'dark', kicker: 'text-violet-300', text: 'text-white', sub: 'text-white/70' },
  paper: { bg: 'bg-[#fbfaf8]', tone: 'light', kicker: 'text-violet-600', text: 'text-slate-950', sub: 'text-slate-600' },
  lilac: { bg: 'bg-[linear-gradient(160deg,#f5f0ff_0%,#ede4ff_100%)]', tone: 'light', kicker: 'text-violet-700', text: 'text-violet-950', sub: 'text-violet-900/70' },
  mint: { bg: 'bg-[linear-gradient(160deg,#f0faf5_0%,#e3f4ea_100%)]', tone: 'light', kicker: 'text-emerald-700', text: 'text-slate-950', sub: 'text-slate-600' },
};

function Chart({ c, tone }: { c: StoryCard; tone: 'light' | 'dark' }) {
  if (!c.chart) return null;
  const p = c.chart.points;
  if (c.chart.type === 'line') return <LineChart points={p} tone={tone} />;
  if (c.chart.type === 'columns') return <Columns points={p} tone={tone} />;
  if (c.chart.type === 'bars') return <Bars points={p} tone={tone} />;
  if (c.chart.type === 'pair') return <Pair points={p} tone={tone} />;
  return <Split points={p} tone={tone} />;
}

export function Card({ c, index, total }: { c: StoryCard; index: number; total: number }) {
  const t = THEME[c.theme];
  const cover = c.id === 'cover';
  return (
    <div className={cx('flex h-full w-full flex-col px-7 pb-7 pt-[92px]', t.bg)}>
      <p className={cx('text-[11px] font-semibold uppercase tracking-[0.25em]', t.kicker)}>{c.kicker}</p>
      <h2 className={cx('mt-3 font-display font-bold leading-[1.08] tracking-tight', t.text, cover ? 'text-[40px]' : 'text-[27px]')}>{c.headline}</h2>
      {c.big && (
        <div className="mt-6">
          <div className={cx('font-display text-[54px] font-bold leading-none tracking-tight tnum', t.text)}>{c.big.display}</div>
          <div className={cx('mt-1.5 text-[14px]', t.sub)}>{c.big.label}</div>
        </div>
      )}
      <div className="mt-6 flex-1">{c.chart && <Chart c={c} tone={t.tone} />}</div>
      {c.context && <p className={cx('mt-4 text-[15px] leading-snug', t.sub)}>{c.context}</p>}
      {c.sources && <p className={cx('mt-4 border-t pt-3 text-[11.5px] leading-snug', t.tone === 'dark' ? 'border-white/15 text-white/60' : 'border-black/10 text-slate-500')}>{c.sources}</p>}
      <p className={cx('mt-3 text-[11px]', t.tone === 'dark' ? 'text-white/45' : 'text-slate-400')}>
        {site.title} · {index + 1}/{total}
      </p>
    </div>
  );
}

export default function StoryPlayer({ token, kind = 'full' }: { token: string; kind?: StoryKind }) {
  const s = useData(`${token}|${kind}`, () => api.story(token, kind));
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(!!reduce);
  const [page, setPage] = useState(false);
  const [progress, setProgress] = useState(0);
  const [note, setNote] = useState('');
  const [slides, setSlides] = useState(false);
  const held = useRef(false);
  const cards = s.data?.cards ?? [];
  const n = cards.length;

  const go = useCallback(
    (d: number) => {
      setProgress(0);
      setI((x) => Math.max(0, Math.min(n - 1, x + d)));
    },
    [n],
  );
  useEffect(() => {
    if (s.data) document.title = `${s.data.title}: Visions · ${site.title}`;
  }, [s.data]);
  // The clock: one card every SECONDS, paused while held, hidden or reading as a page.
  useEffect(() => {
    if (paused || page || !n) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (!held.current && document.visibilityState === 'visible')
        setProgress((p) => {
          const np = p + dt / SECONDS;
          if (np >= 1) {
            if (i < n - 1) {
              setI(i + 1);
              return 0;
            }
            setPaused(true);
            return 1;
          }
          return np;
        });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused, page, n, i]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === 'Escape') navigate(placeHref(token));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [go, token]);

  const share = async () => {
    const url = location.origin + placeHref(token, 'story', kind);
    try {
      if (navigator.share) await navigator.share({ title: s.data?.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setNote('Link copied');
        setTimeout(() => setNote(''), 1800);
      }
    } catch {
      /* the reader closed the share sheet */
    }
  };

  if (s.error)
    return (
      <div className="grid min-h-full place-items-center bg-[#0f0c1d] p-8 text-center text-white">
        <div className="grid justify-items-center gap-5">
          <DataProblem variant="dark" error={s.error} retry={s.retry} title={isNoRelease(s.error) ? `${tokenName(token)}: Visions are on their way` : undefined} />
          <a href={placeHref(token)} onClick={linkClick} className="text-small font-semibold text-violet-300 hover:underline">
            Back to the place
          </a>
        </div>
      </div>
    );
  if (!s.data) return <div className="grid min-h-full place-items-center bg-[#0f0c1d] text-white/60">Loading the Visions…</div>;

  if (page)
    return (
      <div className="min-h-full bg-[#f6f5f3]">
        <main className="mx-auto max-w-2xl px-6 py-10">
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => setPage(false)} className="font-semibold text-violet-700 hover:underline">
              ← Back to the Visions
            </button>
            <a href={placeHref(token)} onClick={linkClick} className="text-small text-slate-500 hover:text-violet-700">
              The full datasheet
            </a>
          </div>
          <h1 className="mt-6 font-display text-display font-bold text-slate-950">{s.data.title}</h1>
          {cards.slice(1, -1).map((c) => (
            <section key={c.id} className="mt-6 rounded-2xl bg-white p-5 ring-1 ring-stone-200">
              <p className="text-caption font-semibold uppercase tracking-[0.2em] text-violet-600">{c.kicker}</p>
              <h2 className="mt-1 font-display text-title font-bold text-slate-900">{c.headline}</h2>
              {c.big && (
                <p className="mt-2 text-slate-700">
                  <b className="tnum text-slate-950">{c.big.display}</b> {c.big.label}
                </p>
              )}
              {c.chart && (
                <ul className="mt-2 flex flex-wrap gap-x-4 text-small text-slate-600">
                  {c.chart.points.map((p) => (
                    <li key={p.label} className="tnum">
                      {p.label}: <b className="text-slate-800">{p.display}</b>
                    </li>
                  ))}
                </ul>
              )}
              {c.context && <p className="mt-2 text-slate-600">{c.context}</p>}
              <p className="mt-3 text-caption text-slate-500">{c.sources}</p>
            </section>
          ))}
          <p className="mt-6 text-small text-slate-600">{cards[cards.length - 1]?.context}</p>
        </main>
      </div>
    );

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-[#0f0c1d] sm:bg-[radial-gradient(ellipse_at_50%_0%,#2a1f4d_0%,#0f0c1d_70%)]">
      <div className="relative h-full w-full overflow-hidden sm:h-[min(92vh,820px)] sm:w-auto sm:aspect-[9/16] sm:rounded-[28px] sm:shadow-2xl">
        {/* progress */}
        <div className="absolute inset-x-3 top-3 z-20 flex gap-1" aria-hidden>
          {cards.map((_, k) => (
            <div key={k} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
              <div className="h-full rounded-full bg-white" style={{ width: `${k < i ? 100 : k === i ? progress * 100 : 0}%` }} />
            </div>
          ))}
        </div>
        <div className="absolute inset-x-3 top-6 z-20 flex items-center justify-between">
          <span className="rounded-full bg-black/25 px-2.5 py-1 text-[12px] font-semibold text-white backdrop-blur">{s.data.title}</span>
          <span className="flex gap-1">
            <button type="button" onClick={() => setPaused((p) => !p)} className="rounded-full bg-black/25 p-1.5 text-white backdrop-blur" aria-label={paused ? 'Play' : 'Pause'}>
              {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
            <button type="button" onClick={share} className="rounded-full bg-black/25 p-1.5 text-white backdrop-blur" aria-label="Share these Visions">
              <Share2 className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => (setPaused(true), setSlides(true))} className="rounded-full bg-black/25 p-1.5 text-white backdrop-blur" aria-label="Open as slides">
              <Presentation className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setPage(true)} className="rounded-full bg-black/25 p-1.5 text-white backdrop-blur" aria-label="Read as a page">
              <FileText className="h-4 w-4" />
            </button>
            <a href={placeHref(token)} onClick={linkClick} className="rounded-full bg-black/25 p-1.5 text-white backdrop-blur" aria-label="Close the Visions">
              <X className="h-4 w-4" />
            </a>
          </span>
        </div>
        {note && <div className="absolute left-1/2 top-16 z-30 -translate-x-1/2 rounded-full bg-white px-3 py-1 text-[12px] font-semibold text-slate-900 shadow">{note}</div>}
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div key={i} className="absolute inset-0" initial={reduce ? false : { opacity: 0, scale: 0.985 }} animate={{ opacity: 1, scale: 1 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: 0.22 }}>
            <Card c={cards[i]} index={i} total={n} />
          </motion.div>
        </AnimatePresence>
        {/* tap zones: left third back, the rest forward; holding pauses */}
        <div className="absolute inset-x-0 bottom-0 top-16 z-10 flex">
          {[-1, 1].map((d) => (
            <button
              key={d}
              type="button"
              aria-label={d < 0 ? 'Previous card' : 'Next card'}
              className={cx('h-full outline-none', d < 0 ? 'w-1/3' : 'w-2/3')}
              onPointerDown={() => (held.current = true)}
              onPointerUp={() => (held.current = false)}
              onPointerLeave={() => (held.current = false)}
              onClick={() => go(d)}
            />
          ))}
        </div>
        {slides && <SlidesEditor story={s.data} onClose={() => setSlides(false)} />}
        {i === n - 1 && (
          <div className="absolute inset-x-7 bottom-20 z-20 flex flex-col gap-2">
            <a href={placeHref(token)} onClick={linkClick} className="rounded-xl bg-white px-4 py-2.5 text-center font-semibold text-violet-700">
              Open the full datasheet
            </a>
            <button type="button" onClick={() => setPage(true)} className="rounded-xl bg-white/15 px-4 py-2.5 font-semibold text-white">
              Read it as a page
            </button>
            <SaveButton kind="story" tone="dark" className="justify-center" title={s.data.title} place={token} doc={() => ({ kind, release: s.data!.release })} />
          </div>
        )}
      </div>
    </div>
  );
}

/** The story as slides in DeckCraft: the commands from storyDeck() are replayed in the editor, then the person edits
 *  and downloads a .pptx (or saves from DeckCraft's own File menu). */
function SlidesEditor({ story, onClose }: { story: StorySpec; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [state, setState] = useState('Loading the slide editor…');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const deck = await craftApi(frame.current!, 'deckcraft', 60000);
        const info = (await deck.execute('file.info', {})) as { slides?: number };
        const before = info?.slides ?? 0;
        setState('Building the slides…');
        let at = before;
        for (const c of storyDeck(story)) {
          if (!live) return;
          if (c.command === 'slide.new') await deck.execute(c.command, { ...c.params, at: at++ });
          else if (c.command === 'slide.notes') await deck.execute(c.command, { ...c.params, index: at - 1 });
          else await deck.execute(c.command, c.params);
        }
        for (let k = 0; k < before; k++) await deck.execute('slide.delete', { index: 0 });
        await deck.execute('slide.go', { index: 0 });
        setState('');
        setReady(true);
      } catch (e) {
        setState(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      live = false;
    };
  }, [story]);
  const save = async () => {
    const deck = await craftApi(frame.current!, 'deckcraft');
    const r = (await deck.execute('file.saveBytes', { format: 'pptx' })) as { data?: string };
    if (!r?.data) return setState('The editor did not return the file.');
    const bin = atob(r.data);
    const bytes = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
    download(`${story.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-visions.pptx`, bytes, PPTX_TYPE);
  };
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white">
      <div className="flex items-center justify-between border-b border-stone-200 px-4 py-2">
        <span className="text-small font-semibold text-slate-800">
          {story.title}: slides <span className="font-normal text-slate-500">· slide editor (DeckCraft){state && ` · ${state}`}</span>
        </span>
        <span className="flex items-center gap-2">
          <button type="button" disabled={!ready} onClick={save} className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-small font-semibold text-white disabled:opacity-50">
            <Download className="h-4 w-4" /> PowerPoint
          </button>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-stone-100" aria-label="Close the slide editor">
            <X className="h-5 w-5" />
          </button>
        </span>
      </div>
      <iframe ref={frame} src={editorUrl('deckcraft')} title="Slide editor" className="w-full flex-1 border-0" />
    </div>
  );
}
