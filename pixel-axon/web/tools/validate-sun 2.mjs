// The GPU sun engine at the validation sample points (model3d/sun_validate.py prep writes them, check compares).
//   npx vite --port 5252 &   then   node tools/validate-sun.mjs [samples.json] [out.json] [url]
// Reads window.axonSun (dev builds only, SunTool.tsx): hours of sun on each day with no trees and trees in leaf, and
// the year's sunlight (kWh/m²) and sky view factor with trees in leaf, and the top surface (height, normal).
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const work = new URL("../../data/center-city/model3d/sun_validate/", import.meta.url).pathname;
const samples = process.argv[2] ?? `${work}samples.json`;
const out = process.argv[3] ?? `${work}gpu.json`;
const url = process.argv[4] ?? "http://localhost:5252/";
const s = JSON.parse(readFileSync(samples, "utf8"));

const browser = await chromium.launch({ args: ["--use-angle=metal", "--ignore-gpu-blocklist", "--enable-gpu"] });
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const u = new URL(url);
u.searchParams.set("site", "center-city");
u.searchParams.set("mode", "model");
await page.goto(u.href);
await page.waitForFunction(() => window.axon && window.axon.getState().modelIn > 0.999, null, { timeout: 180000 });
await page.evaluate(() => window.axon.getState().set({ tool: "sun" }));
await page.waitForFunction(() => window.axonSun, null, { timeout: 60000 });
await page.evaluate(() => window.axonSun.engine.settled);
const t0 = Date.now();
const res = await page.evaluate(
  async ({ pts, days }) => {
    const eng = window.axonSun.engine;
    const hours = {};
    for (const day of days)
      for (const mode of ["off", "leaf"]) {
        const v = [];
        for (const p of pts) {
          const r = await eng.hoursAt(day, mode, p.x, p.z);
          v.push(r ? r.hours : null);
        }
        hours[`${day}|${mode}`] = v;
      }
    const year = [];
    const svf = [];
    const tops = [];
    for (const p of pts) {
      const r = await eng.solarAt("leaf", p.x, p.z);
      year.push(r ? r.year : null);
      svf.push(r ? r.svf : null);
      const t = await eng.topAt(p.x, p.z);
      tops.push([t.h, t.nx, t.nz]);
    }
    return { hours, solar_year: year, solar_svf: svf, tops, canopy: eng.treeSource() };
  },
  { pts: s.points, days: s.days },
);
writeFileSync(out, JSON.stringify(res));
// the engine's own top surface (height above the lowest ground, 1024 x 1024, row 0 at the south edge), so the check
// can ray-cast the same surface and tell the shadow test's error from the model's
const top = await page.evaluate(async () => {
  const eng = window.axonSun.engine;
  const rt = eng.height();
  const n = rt.width;
  const buf = new Float32Array(n * n * 4);
  await window.axon3d.gl.readRenderTargetPixelsAsync(rt, 0, 0, n, n, buf);
  const h = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) h[i] = buf[i * 4 + 3] > 0.5 ? buf[i * 4] : NaN;
  const b = new Uint8Array(h.buffer);
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return { n, data: btoa(s) };
});
writeFileSync(out.replace(/gpu\.json$/, "engine_top.f32"), Buffer.from(top.data, "base64"));
console.log(`wrote ${out} in ${((Date.now() - t0) / 1000).toFixed(1)} s; trees: ${res.canopy}`, errors.length ? errors.slice(0, 4) : "no page errors");
await browser.close();
