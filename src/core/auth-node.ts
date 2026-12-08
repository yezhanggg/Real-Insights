// Who is calling (server only). Two ways in, both through Supabase:
//   1. An OAuth access token from Supabase Auth's OAuth 2.1 server (Claude's custom connectors, Claude Code's /mcp),
//      or a website session token: checked with Supabase Auth's /user endpoint, cached for a minute.
//   2. A personal link key (/mcp/k/<key>) for hosts without OAuth: its SHA-256 is looked up in public.api_keys.
import { createHash } from 'node:crypto';

export interface Caller {
  userId: string;
  email?: string;
  via: 'oauth' | 'key' | 'dev';
}

const supabaseUrl = () => (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '');
const publishable = () => process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '';
const secret = () => process.env.SUPABASE_SECRET_KEY ?? '';

export const authConfigured = () => !!supabaseUrl() && !!publishable();
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

const seen = new Map<string, { caller: Caller | null; until: number }>();
function remember(k: string, caller: Caller | null, ms = 60_000) {
  if (seen.size > 2000) seen.delete(seen.keys().next().value as string);
  seen.set(k, { caller, until: Date.now() + ms });
  return caller;
}

export async function fromBearer(token: string): Promise<Caller | null> {
  if (!token || !authConfigured()) return null;
  const k = `t:${sha256(token)}`;
  const hit = seen.get(k);
  if (hit && hit.until > Date.now()) return hit.caller;
  try {
    const r = await fetch(`${supabaseUrl()}/auth/v1/user`, { headers: { authorization: `Bearer ${token}`, apikey: publishable() } });
    if (!r.ok) return remember(k, null, 10_000);
    const u = (await r.json()) as { id?: string; email?: string };
    return remember(k, u.id ? { userId: u.id, email: u.email, via: 'oauth' } : null);
  } catch {
    return null;
  }
}

export async function fromKey(key: string): Promise<Caller | null> {
  if (!/^vr_[A-Za-z0-9_-]{20,}$/.test(key) || !supabaseUrl() || !secret()) return null;
  const hash = sha256(key);
  const k = `k:${hash}`;
  const hit = seen.get(k);
  if (hit && hit.until > Date.now()) return hit.caller;
  try {
    const r = await fetch(`${supabaseUrl()}/rest/v1/api_keys?key_hash=eq.${hash}&revoked_at=is.null&select=owner`, { headers: { apikey: secret(), authorization: `Bearer ${secret()}` } });
    if (!r.ok) return null;
    const rows = (await r.json()) as { owner: string }[];
    return remember(k, rows[0] ? { userId: rows[0].owner, via: 'key' } : null);
  } catch {
    return null;
  }
}

/** The public address of the MCP resource and its OAuth metadata (RFC 9728). */
export function resourceUrl(req: Request): string {
  if (process.env.MCP_RESOURCE_URL) return process.env.MCP_RESOURCE_URL;
  const u = new URL(req.url);
  const host = req.headers.get('x-forwarded-host') ?? u.host;
  const proto = req.headers.get('x-forwarded-proto') ?? u.protocol.replace(':', '');
  return `${proto}://${host}/mcp`;
}
export function protectedResourceMetadata(req: Request) {
  const resource = resourceUrl(req);
  return {
    resource,
    authorization_servers: supabaseUrl() ? [`${supabaseUrl()}/auth/v1`] : [],
    scopes_supported: ['openid', 'email', 'profile'],
    bearer_methods_supported: ['header'],
    resource_name: 'Vision REAL',
    resource_documentation: resource.replace(/\/mcp$/, '/p'),
  };
}

/** Saves a file for a signed-in person from the server (MCP tools), with the secret key. Null when accounts are off. */
export async function saveFileFor(userId: string, file: { kind: string; title: string; place?: string; doc: unknown }): Promise<{ id: string } | null> {
  if (!supabaseUrl() || !secret() || !userId || userId === 'dev') return null;
  const r = await fetch(`${supabaseUrl()}/rest/v1/files`, {
    method: 'POST',
    headers: { apikey: secret(), authorization: `Bearer ${secret()}`, 'content-type': 'application/json', prefer: 'return=representation' },
    body: JSON.stringify({ owner: userId, kind: file.kind, title: file.title.slice(0, 300), place: file.place ?? null, doc: file.doc }),
  });
  if (!r.ok) return null;
  const rows = (await r.json()) as { id: string }[];
  return rows[0] ? { id: rows[0].id } : null;
}
