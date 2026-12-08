// The number check: every figure in a piece of text must come from the values it cites. Used by "Ask the map"
// (api/agent.ts), Story cards, briefs and the MCP server, so no channel can publish a number nobody can trace.

const NUMBER = /\d[\d,]*(?:\.\d+)?/g;
const norm = (s: string) => s.replace(/,/g, '').replace(/^0+(?=\d)/, '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');

/** Numbers in `text` that appear in none of `sources` (rounded forms of a source figure are allowed; 0–12 pass as counts). */
export function untraced(text: string, sources: string[]): string[] {
  const allowed = new Set<string>();
  for (let i = 0; i <= 12; i++) allowed.add(String(i));
  for (const src of sources)
    for (const raw of src.match(NUMBER) ?? []) {
      const n = norm(raw);
      allowed.add(n);
      const v = Number(n);
      if (Number.isFinite(v)) {
        allowed.add(String(Math.round(v)));
        allowed.add(norm(v.toFixed(1)));
        allowed.add(norm(v.toFixed(2)));
        // A share written as a percent: 0.983 → 98.3 / 98.
        if (v > 0 && v <= 1) {
          allowed.add(norm((v * 100).toFixed(1)));
          allowed.add(String(Math.round(v * 100)));
        }
      }
    }
  return [...new Set((text.match(NUMBER) ?? []).map(norm).filter((n) => !allowed.has(n)))];
}
