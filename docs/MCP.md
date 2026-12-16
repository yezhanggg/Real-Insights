# The MCP server

Vision REAL is a remote MCP server at **`https://www.vision-real.co/mcp`**. Any MCP host can connect to it: Claude (web, desktop, mobile), Claude Code, ChatGPT, Perplexity. The connected model can then look up any place, compare, screen, read history and edges, get a place's Visions cards, sketch a deal, start and check a market brief, and look up an address. Every number comes back with its source and vintage.

## Tools (`src/core/mcp.ts`)

| Tool | What it does |
|---|---|
| `get_playbook` | The rules for connected models and the order to use the tools |
| `about_the_data` | Sources, the loaded release, levels, and the field catalog |
| `search_places`, `top_places` | Names → tokens ("Pittsburgh metro" finds the metro area); the largest towns, or metro areas |
| `get_place` | A datasheet: every value with source, vintage, margin, reliability, benchmarks, missing reasons |
| `compare_places` | 2–6 places, rates in points and amounts in percent against a baseline |
| `rank_within` | The places inside a place ranked by one value: a city's ZIPs or tracts, a county's towns, ZIPs or tracts, a state's counties or towns, a metro area's counties, towns, ZIPs or tracts, the nation's states or metro areas |
| `top_owners` | The largest institutional owners (companies only, never people) in Philadelphia, or the counts for Allegheny County, which publishes no owner names |
| `screen_places` | Criteria → ranked metro areas, towns, counties or ZIPs, with the criteria in words and what was left out |
| `get_series` | One field's history, nominal and after inflation, with unusual years flagged |
| `find_edges` | The sharpest differences between neighboring tracts that are beyond the margins of error |
| `get_story` | The Visions cards for a place |
| `deal_sketch` | A first-pass deal (new construction or acquisition), each line with its formula |
| `build_brief`, `finish_brief` | A market brief: a pre-filled section 1, research slots, and a check that keeps server lines intact (saved to the person's files when signed in) |
| `lookup_address` | One address: tract, ZIP and town tokens, FEMA flood zone, parcel record (Philadelphia, Allegheny County) |

Every tool returns two things:
- JSON text
- the same object as `structuredContent`

A wrong input comes back as a tool result with `isError` and a hint, such as the list of valid fields or the fields with history, so the model can correct itself.

## Protocol

**Streamable HTTP, stateless:**
- A POST carries one JSON-RPC message (or a batch) and gets one JSON answer.
- Notifications get `202`.
- There is no session id and no server stream; `GET` answers `405`.

**Supported protocol versions:** `2025-06-18`, `2025-03-26` and `2024-11-05`.

**The server's `instructions` field** repeats the core rules:
- cite source and vintage
- missing is not zero
- never recompute server numbers

## Sign-in: Google through Supabase

This is the same arrangement Almanac uses with Clerk, built here on Supabase Auth.

1. An MCP request without a token gets `401` with `WWW-Authenticate: Bearer resource_metadata="<site>/.well-known/oauth-protected-resource/mcp"`.
2. That document (`api/wellknown.ts`) names the authorization server: `https://<project>.supabase.co/auth/v1`. This is Supabase Auth's OAuth 2.1 server.
3. The MCP client discovers Supabase's endpoints and registers itself (dynamic client registration). It then sends the person to Supabase's authorize endpoint with PKCE.
4. Supabase sends the person to **`/oauth/consent`** on this site (`src/components/account/Consent.tsx`). They sign in with Google, see which app is asking, and press Allow. The app gets a code, then tokens.
5. Each MCP request carries the access token. `api/mcp.ts` checks it with Supabase (`/auth/v1/user`, cached for a minute).

**Personal links,** for hosts without OAuth (ChatGPT, Perplexity, scripts):
- A signed-in person makes one on `/me`: `https://<site>/mcp/k/vr_…`.
- Only its SHA-256 is stored (`api_keys` table).
- It can be revoked.

### Supabase settings (one time)

1. **Google sign-in:**
   - Authentication → Providers → Google: enable it.
   - Paste the client id and secret from a Google Cloud OAuth client.
   - The client's authorized redirect URI is `https://<project>.supabase.co/auth/v1/callback`.
2. **URL configuration:**
   - Authentication → URL Configuration: the site URL is `https://www.vision-real.co`.
   - Add it, and `http://localhost:5180/**`, to the redirect URLs.
3. **OAuth server:**
   - Authentication → OAuth Server: enable it.
   - Turn on **dynamic client registration**.
   - Set the **authorization path** to `/oauth/consent`.
4. **Database:** in the SQL editor, run `supabase/migrations/0002_platform.sql`.
5. **Vercel environment variables:** `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `DATA_BASE_URL`. Optionally `MCP_RESOURCE_URL`.

## Connecting

**Claude (web, desktop, mobile):**
1. Settings → Connectors → Add custom connector.
2. Name it Vision REAL, URL `https://www.vision-real.co/mcp`.
3. Add → Connect → sign in with Google → Allow.

**Claude Code:**
```bash
claude mcp add --transport http vision-real https://www.vision-real.co/mcp
# then /mcp in Claude Code to sign in
```

**ChatGPT, Perplexity, others:**
- On `/me`, make a personal link.
- Paste it as a remote MCP server URL with "Authentication: none".

## Local testing

```bash
MCP_DEV_NOAUTH=1 npm run dev        # the local server answers without a sign-in (never in production)
curl -s localhost:5180/mcp -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_place","arguments":{"place":"pa/philadelphia"}}}' | jq '.result.structuredContent.place'
claude mcp add --transport http vision-real-local http://localhost:5180/mcp
```

`src/core/core.test.ts` covers `initialize`, `tools/list`, tool calls and errors.
