// Writes public/data/methods.json from the front matter of the method files in Real-Insights/content/methods/*.md,
// so the viewer's <MethodBadge id> can say "approved" or "modelled · not yet approved". Runs before dev and build.
//   node tools/methods.mjs [methods dir]   (default: ../../content/methods from this web folder; env CLM_METHODS_DIR)
// iCloud's "name 2.md" duplicates are skipped. A missing folder writes an empty list (the badge then says "not yet
// approved" for every method), so a copy of the viewer without the repo around it still builds.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dir = resolve(process.argv[2] ?? process.env.CLM_METHODS_DIR ?? join(web, "..", "..", "content", "methods"));
const out = join(web, "public", "data", "methods.json");

/** The flat `key: value` lines between the opening and closing `---` (the method files use no nesting). */
function frontMatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const meta = {};
  if (!m) return meta;
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    meta[kv[1]] = v === "true" ? true : v === "false" ? false : v;
  }
  return meta;
}

const methods = [];
if (existsSync(dir)) {
  for (const name of readdirSync(dir).filter((n) => n.endsWith(".md") && !n.includes(" 2.")).sort()) {
    const meta = frontMatter(readFileSync(join(dir, name), "utf8"));
    const id = basename(name, ".md");
    methods.push({
      id,
      title: typeof meta.title === "string" ? meta.title : id,
      approved: meta.approved === true,
      approved_by: typeof meta.approved_by === "string" ? meta.approved_by : null,
      summary: typeof meta.summary === "string" ? meta.summary : "",
    });
  }
} else {
  console.warn(`methods.mjs: no ${dir}; writing an empty list`);
}
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ methods }, null, 1) + "\n");
console.log(`methods.json: ${methods.length} methods (${methods.filter((m) => m.approved).length} approved) from ${dir}`);
