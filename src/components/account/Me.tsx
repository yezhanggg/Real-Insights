// /me — your files and projects, and how to connect your own AI model (Claude, ChatGPT…) to Vision REAL over MCP.
import { useEffect, useState } from 'react';
import { Copy, KeyRound, LogOut, Trash2 } from 'lucide-react';
import { accountsReady, makeKey, removeFile, signIn, signOut, supabase, useSession } from '../../lib/auth';
import { linkClick, placeHref } from '../../lib/router';
import { site } from '../../lib/content';

interface FileRow {
  id: string;
  kind: string;
  title: string;
  place: string | null;
  doc: { href?: string };
  updated_at: string;
}
interface KeyRow {
  id: string;
  label: string | null;
  created_at: string;
  revoked_at: string | null;
}

function CopyLine({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="mt-2 flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 ring-1 ring-stone-200">
      <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap text-small text-slate-800">{text}</code>
      <button
        type="button"
        onClick={() => navigator.clipboard.writeText(text).then(() => (setDone(true), setTimeout(() => setDone(false), 1500)))}
        className="inline-flex shrink-0 items-center gap-1 text-caption font-semibold text-violet-700"
      >
        <Copy className="h-3.5 w-3.5" /> {done ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

export default function Me() {
  const session = useSession();
  const [files, setFiles] = useState<FileRow[]>([]);
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [fresh, setFresh] = useState('');
  const [err, setErr] = useState('');
  const mcpUrl = `${location.origin}/mcp`;
  useEffect(() => {
    document.title = `Your files · ${site.title}`;
  }, []);
  useEffect(() => {
    if (!session) return;
    supabase().then(async (sb) => {
      const f = await sb.from('files').select('id,kind,title,place,doc,updated_at').order('updated_at', { ascending: false }).limit(100);
      if (f.data) setFiles(f.data as FileRow[]);
      const k = await sb.from('api_keys').select('id,label,created_at,revoked_at').order('created_at', { ascending: false });
      if (k.data) setKeys(k.data as KeyRow[]);
    });
  }, [session]);

  const revoke = async (id: string) => {
    const sb = await supabase();
    await sb.from('api_keys').update({ revoked_at: new Date().toISOString() }).eq('id', id);
    setKeys(keys.map((k) => (k.id === id ? { ...k, revoked_at: new Date().toISOString() } : k)));
  };

  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_6%_0%,#fffdfb_0%,#fcfbff_40%,#f6f2ff_100%)]">
      <main className="mx-auto max-w-3xl px-6 pb-20 pt-[calc(var(--header-h)+2rem)]">
        <p className="text-xs font-medium uppercase tracking-[0.36em] text-violet-500">Your Vision REAL</p>
        <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-slate-950">Your files, and your AI.</h1>
        {!accountsReady && <p className="mt-6 rounded-2xl bg-amber-50 p-4 text-small text-amber-900 ring-1 ring-amber-200">Accounts are not switched on for this site yet (Supabase keys are missing). See docs/LAUNCH.md.</p>}
        {accountsReady && session === null && (
          <div className="mt-8 rounded-2xl bg-white p-6 ring-1 ring-stone-200">
            <p className="text-slate-700">Sign in to save places, Visions and screens, and to connect your own AI model to Vision REAL.</p>
            <button type="button" onClick={() => signIn('/me')} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 font-semibold text-white hover:bg-violet-700">
              Sign in with Google
            </button>
          </div>
        )}
        {session && (
          <>
            <div className="mt-6 flex items-center justify-between text-small text-slate-600">
              <span>Signed in as {session.user.email}</span>
              <button type="button" onClick={() => signOut()} className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-violet-700">
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            </div>
            <section className="mt-6 rounded-2xl bg-white p-5 ring-1 ring-stone-200">
              <h2 className="font-display text-title font-bold text-slate-900">Saved</h2>
              {files.length === 0 ? (
                <p className="mt-2 text-small text-slate-500">Nothing saved yet. Use Save on a place, its Visions or a screen.</p>
              ) : (
                <ul className="mt-2 divide-y divide-stone-100">
                  {files.map((f) => (
                    <li key={f.id} className="flex items-baseline justify-between gap-3 py-2.5">
                      <a href={f.kind === 'sketch' ? `/deal?file=${f.id}` : (f.doc.href ?? (f.place ? placeHref(f.place) : '/me'))} onClick={linkClick} className="font-semibold text-slate-900 hover:text-violet-700">
                        {f.title}
                      </a>
                      <span className="flex items-center gap-2 text-caption text-slate-500">
                        {f.kind} · {f.updated_at.slice(0, 10)}
                        <button
                          type="button"
                          onClick={() => removeFile(f.id).then(() => setFiles((all) => all.filter((x) => x.id !== f.id)), (e) => setErr(e instanceof Error ? e.message : String(e)))}
                          className="rounded p-1 text-slate-400 hover:text-rose-600"
                          aria-label={`Remove ${f.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
        <section className="mt-6 rounded-2xl bg-white p-5 ring-1 ring-stone-200">
          <h2 className="font-display text-title font-bold text-slate-900">Connect your AI model</h2>
          <p className="mt-1 text-small text-slate-600">Vision REAL is an MCP server: your model can look up any place, compare, screen and read Visions, with every number sourced.</p>
          <h3 className="mt-4 text-small font-semibold text-slate-900">Claude (web, desktop, mobile)</h3>
          <p className="text-small text-slate-600">Settings → Connectors → Add custom connector. Name it Vision REAL and paste this address, then sign in with Google when asked:</p>
          <CopyLine text={mcpUrl} />
          <h3 className="mt-4 text-small font-semibold text-slate-900">Claude Code</h3>
          <CopyLine text={`claude mcp add --transport http vision-real ${mcpUrl}`} />
          <p className="mt-1 text-caption text-slate-500">Then type /mcp in Claude Code to sign in.</p>
          <h3 className="mt-4 text-small font-semibold text-slate-900">ChatGPT, Perplexity and other hosts</h3>
          <p className="text-small text-slate-600">Make a personal link and paste it where the host asks for a remote MCP server (authentication: none). Anyone with the link can use it as you, so keep it private; you can revoke it here.</p>
          {session ? (
            <>
              <button
                type="button"
                onClick={async () => {
                  setErr('');
                  try {
                    const k = await makeKey('Personal link');
                    setFresh(`${mcpUrl}/k/${k}`);
                    setKeys([{ id: 'new', label: 'Personal link', created_at: new Date().toISOString(), revoked_at: null }, ...keys]);
                  } catch (e) {
                    setErr(e instanceof Error ? e.message : String(e));
                  }
                }}
                className="mt-3 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 font-semibold text-white hover:bg-violet-700"
              >
                <KeyRound className="h-4 w-4" /> Make a personal link
              </button>
              {fresh && (
                <>
                  <p className="mt-3 text-caption font-semibold text-amber-800">Copy it now: it is shown only once.</p>
                  <CopyLine text={fresh} />
                </>
              )}
              {err && <p className="mt-2 text-caption text-rose-700">{err}</p>}
              {keys.length > 0 && (
                <ul className="mt-3 space-y-1 text-caption text-slate-600">
                  {keys.map((k) => (
                    <li key={k.id} className="flex justify-between">
                      <span>
                        {k.label ?? 'Link'} · made {k.created_at.slice(0, 10)}
                        {k.revoked_at && ' · revoked'}
                      </span>
                      {!k.revoked_at && k.id !== 'new' && (
                        <button type="button" onClick={() => revoke(k.id)} className="font-semibold text-rose-700 hover:underline">
                          Revoke
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="mt-2 text-caption text-slate-500">Sign in to make one.</p>
          )}
        </section>
      </main>
    </div>
  );
}
