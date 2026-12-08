// Vercel function: OAuth protected-resource metadata for the MCP server (RFC 9728), served at
// /.well-known/oauth-protected-resource and /.well-known/oauth-protected-resource/mcp. It tells an MCP client which
// authorization server signs people in: this project's Supabase Auth (its OAuth 2.1 server).
import { protectedResourceMetadata } from '../src/core/auth-node.js';

export function GET(req: Request): Response {
  return new Response(JSON.stringify(protectedResourceMetadata(req)), {
    headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=3600' },
  });
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS' } });
}
