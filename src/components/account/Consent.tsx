// /oauth/consent?authorization_id=… — where Supabase Auth's OAuth 2.1 server sends someone whose AI app (Claude,
// Claude Code, another MCP client) asked to use Vision REAL on their behalf. Sign in with Google, see which app is
// asking, then allow or deny. Set this page as the "authorization path" in Supabase → Authentication → OAuth Server.
import { useEffect, useState } from 'react';
import { accountsReady, signIn, supabase, useSession } from '../../lib/auth';
import { site } from '../../lib/content';

interface Details {
  authorization_id: string;
  redirect_uri: string;
  client: { name: string; uri: string; logo_uri: string };
  user: { email: string };
  scope?: string;
}

export default function Consent() {
  const id = new URLSearchParams(location.search).get('authorization_id') ?? '';
  const session = useSession();
  const [d, setD] = useState<Details | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    document.title = `Allow access · ${site.title}`;
  }, []);
  useEffect(() => {
    if (!session || !id) return;
    supabase().then(async (sb) => {
      const { data, error } = await sb.auth.oauth.getAuthorizationDetails(id);
      if (error) return setErr(error.message);
      if (data && 'redirect_url' in data) return void location.assign(data.redirect_url);
      setD(data as unknown as Details);
    });
  }, [session, id]);

  const decide = async (allow: boolean) => {
    setBusy(true);
    const sb = await supabase();
    const { data, error } = allow ? await sb.auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true }) : await sb.auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true });
    if (error || !data) {
      setBusy(false);
      return setErr(error?.message ?? 'Something went wrong.');
    }
    location.assign(data.redirect_url);
  };

  return (
    <div className="grid min-h-full place-items-center bg-[radial-gradient(ellipse_at_50%_0%,#fffdfb_0%,#f6f2ff_100%)] px-6 py-[calc(var(--header-h)+1rem)]">
      <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-sm ring-1 ring-stone-200">
        <p className="text-xs font-medium uppercase tracking-[0.3em] text-violet-500">Connect to {site.title}</p>
        {!accountsReady && <p className="mt-4 text-slate-700">Accounts are not set up on this site yet.</p>}
        {accountsReady && !id && <p className="mt-4 text-slate-700">This page is opened by an app asking for access. There is no request here.</p>}
        {accountsReady && id && session === null && (
          <>
            <h1 className="mt-3 font-display text-display font-bold text-slate-950">Sign in to continue</h1>
            <p className="mt-2 text-slate-600">An app wants to use {site.title} for you. Sign in first; you'll see which app before anything is shared.</p>
            <button type="button" onClick={() => signIn(location.pathname + location.search)} className="mt-5 w-full rounded-xl bg-violet-600 px-4 py-3 font-semibold text-white hover:bg-violet-700">
              Sign in with Google
            </button>
          </>
        )}
        {d && (
          <>
            <h1 className="mt-3 font-display text-display font-bold text-slate-950">Allow {d.client.name || 'this app'}?</h1>
            <p className="mt-2 text-slate-600">
              {d.client.name || 'The app'} wants to use {site.title} as <b>{d.user.email}</b>: look up places and read their public data, and later your saved files. It will not see your Google password.
            </p>
            {d.client.uri && <p className="mt-2 break-all text-caption text-slate-500">{d.client.uri}</p>}
            <p className="mt-1 break-all text-caption text-slate-500">Returns to {d.redirect_uri}</p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button type="button" disabled={busy} onClick={() => decide(false)} className="rounded-xl bg-white px-4 py-3 font-semibold text-slate-700 ring-1 ring-stone-300 hover:bg-stone-50">
                Deny
              </button>
              <button type="button" disabled={busy} onClick={() => decide(true)} className="rounded-xl bg-violet-600 px-4 py-3 font-semibold text-white hover:bg-violet-700">
                Allow
              </button>
            </div>
          </>
        )}
        {err && <p className="mt-4 text-small text-rose-700">{err}</p>}
      </div>
    </div>
  );
}
