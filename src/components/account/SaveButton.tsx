// Save to your files: one button for places, stories, screens, comparisons and deal sketches. Hidden until accounts
// are switched on (Supabase keys set). Signed out, it sends the reader to Google and back to the same page.
import { useState } from 'react';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { accountsReady, saveFile, signIn, useSession } from '../../lib/auth';
import { cx } from '../../lib/format';

export type FileKind = 'place' | 'story' | 'screen' | 'compare' | 'sketch';

export default function SaveButton({
  kind,
  title,
  doc,
  place,
  className,
  tone = 'light',
}: {
  kind: FileKind;
  title: string;
  /** What to keep. `href` is added so /me can open it again. */
  doc: () => Record<string, unknown>;
  place?: string;
  className?: string;
  tone?: 'light' | 'dark';
}) {
  const session = useSession();
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [err, setErr] = useState('');
  if (!accountsReady) return null;
  const click = async () => {
    if (!session) return signIn(location.pathname + location.search);
    setState('busy');
    try {
      await saveFile(kind, title, { href: location.pathname + location.search, ...doc() }, place);
      setState('done');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setState('error');
    }
  };
  const Icon = state === 'done' ? BookmarkCheck : Bookmark;
  return (
    <button
      type="button"
      onClick={click}
      disabled={state === 'busy' || state === 'done' || session === undefined}
      title={state === 'error' ? err : session === null ? 'Sign in with Google to save' : undefined}
      className={cx(
        'inline-flex items-center gap-2 rounded-xl px-4 py-2.5 font-semibold disabled:opacity-70',
        tone === 'light' ? 'bg-white text-slate-800 ring-1 ring-stone-200 hover:ring-violet-200' : 'bg-white/15 text-white',
        className,
      )}
    >
      <Icon className={cx('h-4 w-4', tone === 'light' && 'text-violet-600')} />
      {state === 'done' ? 'Saved' : state === 'busy' ? 'Saving…' : state === 'error' ? 'Not saved, retry' : session === null ? 'Sign in to save' : 'Save'}
    </button>
  );
}
