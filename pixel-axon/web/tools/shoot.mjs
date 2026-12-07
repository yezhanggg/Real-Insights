// Screenshots of the built viewer at a few states, for checks and the README.
//   npx vite preview --port 4173 &   then   node tools/shoot.mjs [outdir] [url]
import { chromium } from "playwright";

const out = process.argv[2] ?? "shots";
const url = process.argv[3] ?? "http://localhost:4173/";
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const shots = [
  { name: "assembled", w: 1440, h: 900, state: { explode: 0, dissolve: 0 } },
  { name: "exploded", w: 1440, h: 900, state: { explode: 1 } },
  { name: "dissolve", w: 1440, h: 900, state: { explode: 0.5, dissolve: 60 } },
  { name: "truecolour", w: 1440, h: 900, state: { explode: 0.75, dissolve: 0, color: "true" } },
  { name: "section", w: 1440, h: 900, state: { explode: 1 }, camera: "section" },
  { name: "oblique", w: 1440, h: 900, state: { explode: 1 }, camera: "oblique" },
  { name: "phone", w: 390, h: 844, state: { explode: 1 } },
  { name: "dark", w: 1440, h: 900, state: { explode: 1 }, dark: true },
];
for (const s of shots) {
  const page = await browser.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 1, colorScheme: s.dark ? "dark" : "light" });
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(url);
  await page.waitForFunction(() => window.axon && document.querySelector("canvas"), null, { timeout: 120000 });
  await page.evaluate((st) => window.axon.getState().set({ playing: false, ...st }), s.state);
  if (s.camera) await page.evaluate((c) => window.axon.getState().setCamera(c), s.camera);
  await page.waitForTimeout(s.camera ? 3500 : 2500);
  await page.evaluate((st) => window.axon.getState().set({ playing: false, ...st }), s.state);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${s.name}.png` });
  console.log(s.name, errors.length ? errors.slice(0, 3) : "no console errors");
  await page.close();
}
await browser.close();
