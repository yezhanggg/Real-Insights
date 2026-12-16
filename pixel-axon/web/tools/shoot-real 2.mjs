// Screenshots of the live real look (plan.md P2), on the machine's GPU, for look-dev against the Blender renders.
//   npx vite --port 5199 &   then   node tools/shoot-real.mjs [outdir] [url]
import { chromium } from "playwright";

const out = process.argv[2] ?? "shots";
const url = process.argv[3] ?? "http://localhost:5199/";
const browser = await chromium.launch({ args: ["--use-angle=metal", "--ignore-gpu-blocklist", "--enable-gpu"] });
const shots = [
  { name: "real-assembled", state: { explode: 0 } },
  { name: "real-oblique", state: { explode: 0 }, camera: "oblique" },
  { name: "real-exploded", state: { explode: 1 } },
  { name: "real-use", state: { explode: 0, colorBy: "use" } },
  { name: "drawing-assembled", state: { explode: 0, look: "drawing" } },
];
for (const s of shots) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  const u = new URL(url);
  u.searchParams.set("site", "center-city");
  u.searchParams.set("mode", "model");
  u.searchParams.set("look", "real");
  const t0 = Date.now();
  await page.goto(u.href);
  await page.waitForFunction(() => window.axon && window.axon.getState().modelIn > 0.999, null, { timeout: 180000 });
  await page.evaluate((st) => window.axon.getState().set({ playing: false, colorBy: "clay", cut: 1, ...st }), s.state);
  await page.waitForFunction(() => !window.axon.getState().lookBusy, null, { timeout: 60000 });
  if (s.camera) await page.evaluate((c) => window.axon.getState().setCamera(c), s.camera);
  await page.waitForTimeout(s.camera ? 3500 : 2500);
  await page.screenshot({ path: `${out}/${s.name}.png` });
  console.log(s.name, `${((Date.now() - t0) / 1000).toFixed(1)} s`, errors.length ? errors.slice(0, 4) : "no console errors");
  await page.close();
}
await browser.close();
