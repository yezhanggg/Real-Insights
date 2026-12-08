// Accounts: Google sign-in through Supabase Auth. The client loads only when someone signs in or opens an account
// page, so the rest of the site stays small. VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are public by design;
// row-level security (supabase/migrations/0002_platform.sql) keeps each person's rows to themselves.
import { useEffect, useState } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
export const accountsReady = !!URL_ && !!KEY;

let client: Promise<SupabaseClient> | null = null;
export function supabase(): Promise<SupabaseClient> {
  if (!accountsReady) return Promise.reject(new Error('Accounts are not set up on this site yet.'));
  client ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(URL_!, KEY!, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true } }));
  return client;
}

/** Sends the reader to Google and back to `next` (a path on this site). */
export async function signIn(next = location.pathname + location.search) {
  const sb = await supabase();
  await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}${next.startsWith('/') ? next : '/me'}` } });
}
export async function signOut() {
  await (await supabase()).auth.signOut();
}

/** Whether a Supabase session is stored in this browser, read without loading the client (for the header). */
export function looksSignedIn(): boolean {
  if (!accountsReady) return false;
  try {
    return Object.keys(localStorage).some((k) => k.startsWith('sb-') && k.endsWith('-auth-token'));
  } catch {
    return false;
  }
}

/** The current session (null when signed out; undefined while it is being read). */
export function useSession(): Session | null | undefined {
  const [s, setS] = useState<Session | null | undefined>(accountsReady ? undefined : null);
  useEffect(() => {
    if (!accountsReady) return;
    let off = () => {};
    supabase().then((sb) => {
      sb.auth.getSession().then(({ data }) => setS(data.session));
      off = sb.auth.onAuthStateChange((_e, session) => setS(session)).data.subscription.unsubscribe;
    });
    return () => off();
  }, []);
  return s;
}

/** A personal MCP link key: random, shown once; only its SHA-256 is stored. */
export async function makeKey(label: string): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const key = `vr_${btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const sb = await supabase();
  const { error } = await sb.from('api_keys').insert({ key_hash: hash, label });
  if (error) throw error;
  return key;
}

/** Saves a page (a place, a story, a screen, a comparison) to the reader's files. */
export async function saveFile(kind: string, title: string, doc: Record<string, unknown>, place?: string) {
  const sb = await supabase();
  const { error } = await sb.from('files').insert({ kind, title, doc, place: place ?? null });
  if (error) throw error;
}

export async function removeFile(id: string) {
  const { error } = await (await supabase()).from('files').delete().eq('id', id);
  if (error) throw error;
}
