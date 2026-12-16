// Frame-time profile of the live viewer (plan A1): ten scripted paths on the machine's GPU, headed Chromium,
// 1440 x 900 at device scale 2, the real look, default layers. Reads window.axonPerf (src/perf/probe.ts, ?perf=1).
//
//   (build, then serve the build on a free port, e.g.)  node node_modules/vite/bin/vite.js preview --port 5301 --strictPort
//   node tools/perf.mjs [outdir] [url] [--label before] [--paths 1,2,3] [--trace] [--runs 1]
//
// Writes <outdir>/perf-<label>.json (every number) and prints a markdown table. --trace adds a Chrome trace per path
// (<outdir>/trace-<label>-<path>.json, tens of MB each). Path 10 (cold load) runs first, in a fresh context; the
// others follow in the same page, each from the iso fit unless it continues the one before (4 pans where 3 zoomed).
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  if (i < 0) return dflt;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const bool = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return false;
  args.splice(i, 1);
  return true;
};
const label = flag("--label", "run");
const only = flag("--paths", "1,2,3,4,5,6,7,8,9,10,11").split(",").map(Number);
const runs = Number(flag("--runs", "1"));
const trace = bool("--trace");
const profile = bool("--profile"); // a JS sampling profile per path: the top functions by self time
const noGpu = bool("--nogpu");
const extraQuery = flag("--query", ""); // look-dev knobs for ablations, e.g. "ao=0&msaa=0&dpr=1" // no GPU timer queries (they cost a little themselves)
const out = args[0] ?? "perf-out";
const base = args[1] ?? "http://localhost:5301/";
mkdirSync(out, { recursive: true });

const SECS = 8;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({
  headless: false,
  args: ["--use-angle=metal", "--ignore-gpu-blocklist", "--enable-gpu", "--enable-webgl-draft-extensions", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows"],
});

// counts React commits per renderer (react-dom, R3F) without the devtools
const HOOK = () => {
  window.__axonCommits = {};
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    renderers: new Map(),
    supportsFiber: true,
    isDisabled: false,
    inject(r) {
      const id = this.renderers.size + 1;
      this.renderers.set(id, r);
      return id;
    },
    onCommitFiberRoot(id) {
      window.__axonCommits[id] = (window.__axonCommits[id] ?? 0) + 1;
    },
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
    onScheduleFiberRoot() {},
    checkDCE() {},
  };
  performance.setResourceTimingBufferSize?.(5000);
};

const url = new URL(base);
for (const [k, v] of Object.entries({ site: "center-city", mode: "model", look: "real", perf: "1" })) url.searchParams.set(k, v);
if (noGpu) url.searchParams.set("gpu", "0");
for (const [k, v] of new URLSearchParams(extraQuery)) url.searchParams.set(k, v);

async function newPage() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(HOOK);
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  return { ctx, page, errors };
}

const ready = (page) =>
  page.waitForFunction(() => window.axon && window.axonPerf && window.axon.getState().modelIn > 0.999 && !window.axon.getState().lookBusy, null, { timeout: 240000 });

/** The canvas, and the open stage on it: the canvas runs full-bleed under the floating panels (ui/shell), so input
 *  for the drawing must land outside them (stagePad), or the panel takes it and the scene never moves. */
async function canvasBox(page) {
  return page.evaluate(() => {
    const r = document.querySelector("canvas").getBoundingClientRect();
    const pad = window.axon.getState().stagePad ?? { left: 0, right: 0, bottom: 0 };
    const stage = { x: r.left + pad.left, y: r.top, w: r.width - pad.left - pad.right, h: r.height - pad.bottom };
    return { x: r.left, y: r.top, w: r.width, h: r.height, stage };
  });
}

async function resetView(page, box) {
  await page.mouse.move(box.x + 4, box.y + box.h - 4);
  await page.evaluate(() => {
    const s = window.axon.getState();
    s.set({ playing: false, explode: 0, colorBy: "clay", cut: 1, pinned: null, probe: null, tool: "none", look: "real" });
    s.setCamera("iso");
  });
  await sleep(1800);
}

/** Move the mouse along f(t), t 0..1, over ms, about one step a frame. */
async function glideMouse(page, ms, f) {
  const t0 = Date.now();
  for (;;) {
    const t = Math.min(1, (Date.now() - t0) / ms);
    const [x, y] = f(t);
    await page.mouse.move(x, y);
    if (t >= 1) break;
    await sleep(14);
  }
}

const PATHS = {
  1: { name: "Idle", run: async (page) => sleep(SECS * 1000) },
  2: {
    name: "360° orbit",
    run: async (page, box) => {
      const st = box.stage;
      const cx = st.x + st.w / 2;
      const cy = st.y + st.h / 2;
      // OrbitControls turns 2π per canvas height of drag; the drag stays inside the open stage (a narrower stage turns
      // less than a full circle, reported as `turn`)
      const span = Math.min(box.h, st.w - 40);
      await page.mouse.move(cx - span / 2, cy);
      await page.mouse.down();
      await glideMouse(page, SECS * 1000, (t) => [cx - span / 2 + t * span, cy + Math.sin(t * Math.PI * 2) * 12]);
      await page.mouse.up();
      return { turn: Math.round((span / box.h) * 360) };
    },
  },
  3: {
    name: "Zoom fit → 8 on City Hall",
    run: async (page, box) => {
      const ch = await page.evaluate(() => window.axonPerf.find("^City Hall"));
      const z0 = await page.evaluate(() => window.axonPerf.snapshot().zoom);
      const x = ch ? ch.x : box.stage.x + box.stage.w / 2;
      const y = ch ? ch.y : box.stage.y + box.stage.h / 2;
      await page.mouse.move(x, y);
      const n = Math.round((SECS * 1000 * 0.8) / 16);
      const dy = Math.log(8 / z0) / (n * 0.0018);
      const t0 = Date.now();
      for (let i = 0; i < n; i++) {
        await page.mouse.wheel(0, -dy);
        const wait = t0 + (i + 1) * 16 - Date.now();
        if (wait > 0) await sleep(wait);
      }
      await sleep(Math.max(0, t0 + SECS * 1000 - Date.now()));
      return { cityHall: ch, zoomFrom: z0, zoomTo: await page.evaluate(() => window.axonPerf.snapshot().zoom) };
    },
  },
  4: {
    name: "Close-up pan",
    keep: true, // continues from path 3's close-up
    run: async (page, box) => {
      const st = box.stage;
      const cx = st.x + st.w / 2;
      const cy = st.y + st.h / 2;
      const ax = Math.min(300, st.w / 2 - 30);
      await page.mouse.move(cx, cy);
      await page.mouse.down({ button: "right" });
      await glideMouse(page, SECS * 1000, (t) => [cx + Math.sin(t * Math.PI * 4) * ax, cy + Math.sin(t * Math.PI * 2) * 180]);
      await page.mouse.up({ button: "right" });
    },
  },
  5: {
    name: "Pointer sweep (hover)",
    run: async (page, box) => {
      const x0 = box.stage.x + box.stage.w * 0.1;
      const x1 = box.stage.x + box.stage.w * 0.7;
      await glideMouse(page, SECS * 1000, (t) => {
        const k = (t * 6) % 2;
        const u = k < 1 ? k : 2 - k;
        return [x0 + u * (x1 - x0), box.y + box.h * (0.3 + 0.4 * t)];
      });
    },
  },
  6: {
    name: "Ten pins",
    run: async (page) => {
      const pts = await page.evaluate(() => window.axonPerf.buildings(10));
      for (const p of pts) {
        await page.mouse.move(p.x, p.y, { steps: 4 });
        await page.mouse.click(p.x, p.y);
        await sleep(SECS * 100 - 40);
      }
      await page.keyboard.press("Escape");
      return { buildings: pts.map((p) => p.name ?? p.i) };
    },
  },
  7: {
    name: "Explode 0→1→0",
    run: async (page) => {
      await page.evaluate(() => window.axonPerf.play());
      await sleep(9800);
    },
  },
  8: {
    name: "Sun tool Play",
    run: async (page) => {
      const ok = await page.evaluate(() => window.axonPerf.sunPlay?.(true));
      await sleep(SECS * 1000);
      await page.evaluate(() => window.axonPerf.sunPlay?.(false));
      return { started: ok ?? false };
    },
    before: async (page) => {
      await page.evaluate(() => window.axon.getState().set({ tool: "sun" }));
      await sleep(3000);
    },
  },
  9: {
    name: "Look switch",
    run: async (page) => {
      await page.evaluate(() => window.axon.getState().set({ look: "drawing" }));
      await sleep(3000);
      await page.evaluate(() => window.axon.getState().set({ look: "real" }));
      await sleep(5000);
    },
  },
  11: {
    name: "Traffic on (default caps, live, 17:00)",
    // traffic (web/src/mobility) at its default caps; window.__traffic and __sun are exposed with ?perf=1. 4 s fit, then
    // 4 s at zoom 4 on City Hall (people and bikes show from zoom 2.2)
    before: async (page) => {
      const ok = await page.evaluate(() => {
        if (!window.__traffic) return false;
        window.__sun.getState().set({ minutes: 17 * 60, playing: false });
        window.__traffic.getState().set({ on: true, playing: true, speed: 1, mode: "sim" });
        return true;
      });
      if (ok) await page.waitForFunction(() => window.__traffic.getState().running === "sim", null, { timeout: 30000 }).catch(() => {});
      await sleep(2000);
    },
    run: async (page, box) => {
      const on = await page.evaluate(() => !!window.__traffic && window.__traffic.getState().running === "sim");
      await sleep(4000);
      const ch = await page.evaluate(() => window.axonPerf.find("^City Hall"));
      await page.mouse.move(ch ? ch.x : box.stage.x + box.stage.w / 2, ch ? ch.y : box.stage.y + box.stage.h / 2);
      for (let i = 0; i < 40; i++) {
        if ((await page.evaluate(() => window.axonPerf.snapshot().zoom)) >= 4) break;
        await page.mouse.wheel(0, -120);
        await sleep(30);
      }
      await page.mouse.move(box.x + 4, box.y + box.h - 4);
      await sleep(Math.max(0, 4000 - 40 * 30));
      const t = await page.evaluate(() => {
        const s = window.__traffic?.getState();
        return s ? { running: s.running, alive: s.alive, oneIn: s.oneIn, stepMs: s.stepMs } : null;
      });
      await page.evaluate(() => window.__traffic?.getState().set({ on: false }));
      return { trafficOn: on, traffic: t };
    },
  },
};

const results = { label, url: url.href, date: new Date().toISOString(), runs: [] };

for (let run = 0; run < runs; run++) {
  const res = { cold: null, paths: {} };
  // 10: cold cache, fresh context
  const { page, errors } = await newPage();
  if (trace && only.includes(10)) await browser.startTracing(page, { path: `${out}/trace-${label}-10.json`, categories: ["devtools.timeline", "disabled-by-default-devtools.timeline.frame", "gpu"] });
  const t0 = Date.now();
  await page.goto(url.href);
  await ready(page);
  const wall = Date.now() - t0;
  if (trace && only.includes(10)) await browser.stopTracing();
  const snap = await page.evaluate(() => window.axonPerf.snapshot());
  const bytes = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    let total = nav ? nav.transferSize : 0;
    let js = 0;
    let allJs = 0;
    for (const e of performance.getEntriesByType("resource")) {
      total += e.transferSize || e.encodedBodySize || 0;
      if (/\/assets\/index-[^/]*\.js$/.test(e.name)) js = e.encodedBodySize || e.transferSize;
      if (/\.js$/.test(e.name)) allJs += e.encodedBodySize || e.transferSize;
    }
    return { total, entryJs: js, allJs };
  });
  res.cold = { wallMs: wall, ...snap.load, bytes: bytes.total, entryJsBytes: bytes.entryJs, allJsBytes: bytes.allJs, gpuTimer: snap.gpuTimer, dpr: snap.dpr };
  console.log(`cold load: model in ${snap.load.modelIn} ms, real look ready ${snap.load.notLookBusy} ms, first frame ${snap.load.firstFrame} ms, ${(bytes.total / 1e6).toFixed(1)} MB, GPU timer ${snap.gpuTimer}`);
  await sleep(3000); // photo tiles, detail, shader compiles settle
  const box = await canvasBox(page);
  for (const k of only.filter((k) => k !== 10)) {
    const p = PATHS[k];
    if (!p.keep) await resetView(page, box);
    if (p.before) await p.before(page, box);
    if (trace) await browser.startTracing(page, { path: `${out}/trace-${label}-${k}.json`, categories: ["devtools.timeline", "disabled-by-default-devtools.timeline.frame", "gpu"] });
    let cdp = null;
    if (profile) {
      cdp = await page.context().newCDPSession(page);
      await cdp.send("Profiler.enable");
      await cdp.send("Profiler.setSamplingInterval", { interval: 250 });
      await cdp.send("Profiler.start");
    }
    await page.evaluate(() => window.axonPerf.start());
    const extra = await p.run(page, box);
    const sum = await page.evaluate(() => window.axonPerf.stop());
    if (cdp) {
      const { profile: prof } = await cdp.send("Profiler.stop");
      const self = new Map();
      const dt = prof.timeDeltas;
      const byId = new Map(prof.nodes.map((n) => [n.id, n]));
      prof.samples.forEach((id, i) => {
        const n = byId.get(id);
        const f = n.callFrame;
        const key = `${f.functionName || "(anon)"} ${f.url.split("/").pop()}:${f.lineNumber + 1}`;
        self.set(key, (self.get(key) ?? 0) + (dt[i] ?? 0) / 1000);
      });
      const top = [...self.entries()].sort((a, b) => b[1] - a[1]).filter(([k]) => !/^\(idle\)|^\(program\)/.test(k)).slice(0, 18);
      sum.profileTop = top.map(([k, ms]) => [k, Math.round(ms)]);
      console.log(top.map(([k, ms]) => `    ${ms.toFixed(0).padStart(6)} ms  ${k}`).join("\n"));
      await cdp.detach();
    }
    if (trace) await browser.stopTracing();
    res.paths[k] = { name: p.name, ...sum, extra: extra ?? null };
    const d = sum.dt;
    console.log(
      `${k} ${p.name}: drawn ${sum.drawn}/${sum.vsyncs}, dt p50 ${d.p50} p95 ${d.p95} p99 ${d.p99} max ${d.max} >25 ${d.over25} >50 ${d.over50}, cpu p95 ${sum.cpu.p95}, gpu main ${sum.gpu?.main.avg ?? "-"} shadow ${sum.gpu?.shadow.avg ?? "-"} pick ${sum.gpu?.pick.avg ?? "-"} other ${sum.gpu?.other.avg ?? "-"}, long ${sum.longTasks.count}/${sum.longTasks.totalMs} ms, commits ${JSON.stringify(sum.commits)}${extra ? " " + JSON.stringify(extra) : ""}`,
    );
  }
  if (errors.length) console.log("console errors:", errors.slice(0, 6));
  res.errors = errors.slice(0, 20);
  results.runs.push(res);
  await page.context().close();
}

writeFileSync(`${out}/perf-${label}.json`, JSON.stringify(results, null, 2));

// the table (median of the runs per cell when --runs > 1)
const med = (a) => {
  const s = a.filter((x) => x != null).sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};
const cell = (k, f) => med(results.runs.map((r) => (r.paths[k] ? f(r.paths[k]) : null)));
const rows = [
  "| # | Path | drawn / vsyncs | dt p50 | p95 | p99 | max | >25 ms | >50 ms | CPU p95 | GPU main | GPU shadow | GPU pick | GPU other | long tasks (n / ms) | commits DOM / R3F |",
  "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|",
];
for (const k of only.filter((k) => k !== 10)) {
  const f = (fn) => cell(k, fn);
  rows.push(
    `| ${k} | ${PATHS[k].name} | ${f((p) => p.drawn)} / ${f((p) => p.vsyncs)} | ${f((p) => p.dt.p50)} | ${f((p) => p.dt.p95)} | ${f((p) => p.dt.p99)} | ${f((p) => p.dt.max)} | ${f((p) => p.dt.over25)} | ${f((p) => p.dt.over50)} | ${f((p) => p.cpu.p95)} | ${f((p) => p.gpu?.main.avg)} | ${f((p) => p.gpu?.shadow.avg)} | ${f((p) => p.gpu?.pick.avg)} | ${f((p) => p.gpu?.other.avg)} | ${f((p) => p.longTasks.count)} / ${f((p) => p.longTasks.totalMs)} | ${f((p) => p.commits?.["1"] ?? 0)} / ${f((p) => p.commits?.["2"] ?? 0)} |`,
  );
}
const c = (fn) => med(results.runs.map((r) => fn(r.cold)));
rows.push("");
rows.push(`Cold load (10): first frame ${c((x) => x.firstFrame)} ms, model first drawn ${c((x) => x.firstModel)} ms, modelIn > 0.999 at ${c((x) => x.modelIn)} ms, real look ready ${c((x) => x.notLookBusy)} ms, ${(c((x) => x.bytes) / 1e6).toFixed(1)} MB transferred, entry JS ${(c((x) => x.entryJsBytes) / 1e3).toFixed(0)} kB, all JS ${(c((x) => x.allJsBytes ?? 0) / 1e3).toFixed(0)} kB (encoded, as served).`);
console.log("\n" + rows.join("\n"));
writeFileSync(`${out}/perf-${label}.md`, rows.join("\n") + "\n");
await browser.close();
