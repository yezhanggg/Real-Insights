// Vercel function: the MCP server, at https://<site>/mcp (vercel.json rewrites /mcp here).
//
// Streamable HTTP, stateless: each POST carries one JSON-RPC message (or a batch) and gets one JSON answer; there is
// no session and no server-to-client stream, so GET answers 405. Sign-in is OAuth 2.1 through Supabase Auth: an
// unsigned request gets 401 with a WWW-Authenticate header pointing at /.well-known/oauth-protected-resource, which
// names Supabase as the authorization server (dynamic client registration lets Claude register itself). Hosts
// without OAuth use a personal link, /mcp/k/<key>, made on the /me page. MCP_DEV_NOAUTH=1 skips sign-in locally.
import { authConfigured, fromBearer, fromKey, resourceUrl, saveFileFor, type Caller } from '../src/core/auth-node.js';
import { handleRpc } from '../src/core/mcp.js';
import { serverData } from '../src/core/source-node.js';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, GET, DELETE, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization, mcp-session-id, mcp-protocol-version, last-event-id',
  'access-control-expose-headers': 'mcp-session-id, www-authenticate',
};
const reply = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(body == null ? null : JSON.stringify(body), { status, headers: { ...CORS, ...(body == null ? {} : { 'content-type': 'application/json' }), 'cache-control': 'no-store', ...extra } });

// A small per-instance limit; the Postgres usage table is the durable count once accounts exist.
const calls = new Map<string, number[]>();
function limited(who: string, perMinute = 120): boolean {
  const now = Date.now();
  const recent = (calls.get(who) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  calls.set(who, recent);
  if (calls.size > 5000) calls.delete(calls.keys().next().value as string);
  return recent.length > perMinute;
}

async function caller(req: Request): Promise<Caller | null> {
  const url = new URL(req.url);
  const path = url.searchParams.get('path') ?? url.pathname.replace(/^\/(api\/)?mcp\/?/, '');
  const key = path.match(/^k\/([^/]+)$/)?.[1];
  if (key) return fromKey(key);
  const bearer = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (bearer) return fromBearer(bearer);
  if (process.env.MCP_DEV_NOAUTH === '1' && process.env.VERCEL_ENV !== 'production') return { userId: 'dev', via: 'dev' };
  return null;
}

function unauthorized(req: Request) {
  const meta = `${resourceUrl(req).replace(/\/mcp$/, '')}/.well-known/oauth-protected-resource/mcp`;
  const msg = authConfigured() ? 'Sign in required.' : 'Sign-in is not set up on this server yet (Supabase Auth). Use MCP_DEV_NOAUTH=1 locally.';
  return reply({ jsonrpc: '2.0', id: null, error: { code: -32001, message: msg } }, 401, { 'www-authenticate': `Bearer resource_metadata="${meta}"` });
}

export async function POST(req: Request): Promise<Response> {
  const who = await caller(req);
  if (!who) return unauthorized(req);
  if (limited(who.userId)) return reply({ jsonrpc: '2.0', id: null, error: { code: -32002, message: 'Too many requests; try again in a minute.' } }, 429);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return reply({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
  }
  const data = serverData();
  const log = (name: string, args: Record<string, unknown>) => console.log(JSON.stringify({ mcp: name, via: who.via, place: args.place ?? args.places ?? null }));
  const ctx = { userId: who.userId, saveFile: (f: { kind: string; title: string; place?: string; doc: unknown }) => saveFileFor(who.userId, f) };
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => handleRpc(data, m, log, ctx)))).filter(Boolean);
    return out.length ? reply(out) : reply(null, 202);
  }
  const out = await handleRpc(data, body as Parameters<typeof handleRpc>[1], log, ctx);
  return out ? reply(out) : reply(null, 202);
}

export async function GET(req: Request): Promise<Response> {
  // No server-initiated stream on a stateless server; an unsigned GET still learns how to sign in.
  if (!(await caller(req))) return unauthorized(req);
  return reply({ error: 'This MCP server is stateless: POST JSON-RPC messages to it.' }, 405, { allow: 'POST, OPTIONS' });
}

export async function DELETE(): Promise<Response> {
  return reply(null, 405, { allow: 'POST, OPTIONS' });
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: CORS });
}
