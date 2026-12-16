# CLM viewer: frame-time profile and fixes (update plan A1, A2)

Measured 2026-12-15. Raw numbers: `perf-baseline-before.json` and `perf-baseline-after.json` next to this file.

## How it was measured

- `web/tools/perf.mjs` (Playwright, headed Chromium, `--use-angle=metal --ignore-gpu-blocklist --enable-gpu`, 1440 × 900 at device scale 2, `?site=center-city&mode=model&look=real&perf=1`), against a production build served by `vite preview`. `?perf=1` mounts `web/src/perf/probe.ts`, which exposes `window.axonPerf`.
- Machine: Apple M3 Pro, built-in 120 Hz Liquid Retina XDR display. Three runs per build; every cell is the median of the three.
- Path 10 (cold load) runs first in a fresh browser context. Paths 1–9 then run in the same page, each from the iso fit, except 4, which pans the close-up that 3 leaves behind. Each path runs for 8 s; 7 runs 9.8 s, one full explode loop.
- Both builds were made from one frozen copy of the rest of the viewer. Only the files workstream A owns differ between them, so work happening in other workstreams at the same time does not affect the comparison.
- Columns:
  - **rAF dt**: the time between requestAnimationFrame callbacks. This catches main-thread stalls. Before, the loop drew every frame and Chrome paced rAF to the frames it presented, so this was also the frame interval. After, rAF still runs at 120 Hz while the loop is drawing, even on vsyncs it skips.
  - **drawn-frame interval**: the time between frames R3F actually rendered, which is what the screen shows. It is only given for paths that draw continuously.
  - **CPU**: from the first useFrame to the end of the last `gl.render` in that frame.
  - **Long tasks**: from PerformanceObserver.
  - **React commits**: counted through a devtools-hook stub, summed over react-dom and R3F.
- Caveats:
  - **GPU time per pass is not reported.** The probe can time each `gl.render` (shadow, main, pick, other) with `EXT_disjoint_timer_query_webgl2`. Under ANGLE-Metal the queries return inflated values (for example 80 ms of "post" in a 17 ms frame), and running them added about 7 ms to every frame. So all reported runs use `--nogpu`. GPU cost was estimated instead with ablations (`--query "ao=0&msaa=0&dpr=1"`, perf builds only).
  - **The machine was shared.** Other agents ran headless Chromium during these runs, which caused noise: one ablation run saw rAF fall to 52 Hz. Single maxima vary a lot from run to run; the medians are steadier.
  - **The CDP trace option was not used for these runs.** `perf.mjs --trace` writes a Chrome trace per path. The JS sampling profiles (`--profile`, on unminified builds) were used for attribution instead.

## Baseline (before)

| # | Path | drawn / vsyncs | rAF dt p50 / p95 / p99 / max (ms) | rAF >25 / >50 | drawn-frame interval p95 / p99 / max (ms) | drawn >33 | CPU p95 (ms) | long tasks (n / ms) | React commits |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Idle | 415 / 415 | 17 / 25.6 / 25.9 / 75.8 | 48 / 1 | 21.1 / 24.4 / 81.2 | 1 | 3.5 | 0 / 0 | 0 |
| 2 | 360° orbit | 419 / 419 | 17 / 25.7 / 33.3 / 83.7 | 67 / 3 | 23.1 / 35.1 / 88 | 5 | 4.8 | 1 / 72 | 0 |
| 3 | Zoom fit → 8 on City Hall | 1271 / 1271 | 17.3 / 25.8 / 40.9 / 233.5 | 248 / 6 | 24.8 / 36.8 / 248.2 | 14 | 5.3 | 4 / 449 | 3 |
| 4 | Close-up pan | 440 / 440 | 16.8 / 25.5 / 25.9 / 70.3 | 49 / 1 | 21.2 / 23.1 / 80.6 | 2 | 4.3 | 1 / 78 | 2 |
| 5 | Pointer sweep (hover) | 397 / 397 | 9.2 / 57.6 / 75.3 / 99.7 | 110 / 30 | 59.5 / 76.7 / 105.4 | 83 | 2.9 | 38 / 2424 | 138 |
| 6 | Ten pins | 481 / 481 | 17 / 49.1 / 91.8 / 434.3 | 83 / 21 | 53.3 / 97.5 / 250.9 | 29 | 4.2 | 21 / 1710 | 57 |
| 7 | Explode 0→1→0 | 471 / 471 | 17.4 / 25.9 / 42.1 / 758.9 | 102 / 4 | 24.7 / 48.6 / 145.1 | 8 | 5.5 | 2 / 226 | 379 |
| 8 | Sun tool Play | 570 / 570 | 8.6 / 34.2 / 59 / 225.7 | 35 / 4 | 35.8 / 54.7 / 225.8 | 28 | 33.2 | 5 / 1095 | 284 |
| 9 | Look switch | 402 / 402 | 17.1 / 25.8 / 50.8 / 292.5 | 70 / 5 | 24.4 / 59.4 / 288.3 | 7 | 4.1 | 2 / 192 | 11 |

**Cold load** (path 10, median of 3):

| Measure | Value |
|---|---|
| First frame | 1058 ms |
| Model first drawn | 2618 ms |
| `modelIn > 0.999` | 4653 ms |
| Real look ready | 4687 ms |
| Transferred | 14.8 MB |
| Entry chunk | 1,659 kB raw, 509 kB gzip (the only startup chunk) |

**Pins:** every click was highlighted in the next drawn frame.

### What the profile ranks (JS sampling profiles, unminified build)

1. **Hover picking.** `readPixels` took 5.8 s of main-thread time over the 8 s sweep: the synchronous 1 × 1 `readRenderTargetPixels` in `ModelPicking` waits for the GPU queue on every pick (about 25 a second). Path 5 had 38 long tasks totalling 2.4 s, and its p95 was 58 ms.
2. **Pins.** `readPixels` took 1.5 s over the ten clicks (hover picks on the way, plus the click pick). `PinOutline` scanned every triangle (`getX` and `EdgesGeometry`, about 200 ms in total). Path 6: p95 49 ms, 21 long tasks.
3. **Every frame drawn, GPU-bound.** Idle drew 415 frames in 8 s at about 21 ms each: an uneven mix of 17 ms and 25 ms frames on a 120 Hz screen. drei's `PerformanceMonitor` kept moving the pixel ratio between 1, 1.375, 1.56 and 1.75. Each change resizes the canvas and every composer target: `WebGLRenderer.setSize` took 190 ms over the zoom path.
4. **First explode.** A 0.5–1 s stall the first time the stack opens: shader compiles (`getProgramInfoLog`) for the layers that arrive after the first picture, and for the layer frames.
5. **Sun play.** The 4096 shadow map is redrawn every frame while the sun moves. Outside workstream A: `real/sky.ts` reads its irradiance back synchronously (`readPixels`, up to 2.5 s per run), and the live-sun shader variants compile at the first Play.
6. **Zoom.** Photo tiles upload on the main thread (`texSubImage2D`, about 140 ms). The real trees' `update` builds a string key and re-tests every tree on every moving frame (0.3 ms a frame, but about 250 ms on the first camera move after load).
7. **Per-frame waste**, small but constant:
   - the shadow key string;
   - `visibleSurface` (49 rays) every frame, plus `seen.map` allocations;
   - the Rig's `new Vector3` and DOM writes every frame;
   - `THREE.warn` firing every frame. Every real-look frame logs "Trying to use 17 texture units while this GPU supports only 16", so one sampler is silently unbound. This is a visible bug as well as a cost.
8. **Store churn.** The explode loop commits to the store every frame (379 React commits in 9.8 s). It showed no long tasks and CPU p95 stayed at 5.5 ms, so it ranks low.

## Fixes (A2), in the order the profile ranked them

1. **Hover and click picking** (`model/ModelScene.tsx` `ModelPicking`).
   - The buildings and trees are drawn into an id buffer at half the canvas's CSS resolution. The buffer is redrawn only when the view, explode, Cut, layers, look or edits have changed, and only after the view has been still for 120 ms. It is then copied back once, asynchronously, with `readRenderTargetPixelsAsync`.
   - Hover and click read that CPU copy, so they do no GPU work and never stall.
   - The highlight uniform is set directly on click, so the pin shows in the next frame.
   - The store's `hover` changes only its x and y while the building under the pointer stays the same. The frame loop ignores changes that touch only `hover`, so the tooltip moving does not draw the canvas.
2. **Pins** (`model/load.ts` `parts()`, `PinOutline`).
   - Each building's runs of triangles and its box are built in one pass at idle time after load, and kept. The outline then reads one building instead of the whole city.
   - A pinned building that is hidden is flown into view. That includes a building a panel covers once `stagePad` changes; see `flyTo`.
3. **Frame loop and pacing** (`scene/frameloop.ts`, `scene/Scene.tsx`).
   - The Canvas now runs with `frameloop="never"` and draws only when something changed or is moving. R3F's own `invalidate`, store changes, canvas input, open tools, the probe marker, the voxels, flights, fades and tiles streaming in all keep it drawing, as do `wake()` and `keepAwake()` for other modules.
   - On a fast screen it keeps the full 120 Hz only if the 95th percentile frame fits in one vsync. Otherwise it draws every second vsync, so frames come at a steady 60 instead of mixing 60 and 120. The choice is made once and kept for the session.
   - `?fps=full|half` forces either.
4. **Quality tier** (`Scene.tsx` `QualityTier`). This replaces the `PerformanceMonitor` that kept changing the pixel ratio. The tier is chosen once:
   - While the model first shows, the loop draws continuously for a moment.
   - It starts at the full pixel ratio (at most 1.75). Each 1.2 s window whose 90th percentile frame is over 19 ms lowers it by 0.25. Two windows in a row within budget settle it.
   - The result is kept in sessionStorage.
   - The Canvas's `dpr` prop holds the tier, so a re-render does not reset it.
   - On this machine it settles at 1.5.
5. **First explode** (`ModelScene.tsx` `precompile`). The layers that arrive after the first picture, the layer frames and the Cut's ghosts and caps are compiled in parallel (`compileAsync`) as soon as they exist. They are briefly marked visible for the call, because `compile` skips hidden objects.
6. **Shadows** (`ModelScene.tsx`).
   - The map is drawn at half size (2048) while anything it sees animates: explode, the rise, a moving sun, the Cut moving.
   - It is drawn at full size (4096) again on the first still frame. Both render targets are kept, so switching between them costs nothing.
   - The string key is now numeric comparisons.
7. **Per-frame waste.**
   - `visibleSurface`, the photo tiles wanted and the trees' cull run only when the camera matrices or the explode changed. `visibleSurface` reuses its points (`real/view.ts`).
   - The height grid is built at idle time.
   - The Rig reuses its vectors and writes the north needle and scale bar only when they change.
8. **Camera** (`scene/Rig.tsx`, `scene/camera.ts`).
   - Critically damped, dt-based springs for the orbit target, log zoom and view direction (with the shear and label room). A new request mid-flight retargets from the current velocity. This replaces the fixed 1.1 s glide.
   - Orbit and pan damping is per second: `1 - (1 - 0.12) ** (dt * 60)`. OrbitControls' damping provides the pan fling.
   - `stagePad` padding is applied through the projection, with a spring.
   - `flyTo`, double-click zoom (shift zooms out), arrow-key pan and +/- zoom.
   - With reduced motion, flights jump.
9. **Load** (`vite.config.ts`). `manualChunks` takes the libraries out of the entry chunk. Rolldown merged three, React, R3F, drei and postprocessing into one `r3f` chunk. The model chunk stays lazy. Total JavaScript at startup is unchanged (see the cold-load line below).
10. **UI motion** (`motion.ts`). Adds `springTo` (a spring variant of `tweenTo` for `out` and `modelIn`) and `useSprung` (a spring variant of `useTweened`). Both reuse `springStep` from `scene/camera.ts`.

Not done, and why:

- **Explode through a transient ref.** It ranked last (see 8 above). Several readers outside workstream A take `explode` from the store every frame, so they would lag at 10 Hz.
- **A lower tier while the camera moves.** Changing the pixel ratio reallocates every render target, which is the hitch item 3 removed. N8AO quality changes recompile its shader.
- **Workers for `facadeGeometry` and `HeightGrid`.** `facadeGeometry` is in `realLook.ts`, outside workstream A. The height grid and the per-building runs moved to idle time instead.
- **Skipping trees in the shadow pass while moving.** Shadows would visibly pop.

## After

| # | Path | drawn / vsyncs | rAF dt p50 / p95 / p99 / max (ms) | rAF >25 / >50 | drawn-frame interval p95 / p99 / max (ms) | drawn >33 | CPU p95 (ms) | long tasks (n / ms) | React commits |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Idle | 0 / 962 | 8.3 / 10 / 10.3 / 17.1 | 0 / 0 | (sparse) | – | – | 0 / 0 | 0 |
| 2 | 360° orbit | 478 / 960 | 8.3 / 10.2 / 10.4 / 49.9 | 2 / 0 | 19.8 / 24.8 / 64 | 2 | 2.6 | 0 / 0 | 0 |
| 3 | Zoom fit → 8 on City Hall | 610 / 1227 | 8.4 / 17.4 / 18.6 / 66.6 | 5 / 1 | 24.8 / 30.8 / 66.1 | 4 | 3.8 | 1 / 61 | 1 |
| 4 | Close-up pan | 480 / 960 | 8.3 / 10.1 / 10.4 / 17.8 | 0 / 0 | 18.7 / 22.4 / 39.5 | 1 | 2.2 | 0 / 0 | 1 |
| 5 | Pointer sweep (hover) | 148 / 962 | 8.3 / 10.1 / 10.3 / 11.8 | 0 / 0 | (sparse) | – | – | 0 / 0 | 179 |
| 6 | Ten pins | 34 / 926 | 8.3 / 10.2 / 17.4 / 290 | 6 / 2 | (sparse) | – | – | 2 / 117 | 66 |
| 7 | Explode 0→1→0 | 509 / 1045 | 8.4 / 16.5 / 18.3 / 85 | 6 / 2 | 26.7 / 34.8 / 90.5 | 10 | 3.3 | 1 / 61 | 425 |
| 8 | Sun tool Play | 465 / 930 | 8.3 / 10.2 / 10.4 / 151.7 | 3 / 1 | 18.7 / 26.9 / 159.1 | 3 | 2.5 | 1 / 184 | 180 |
| 9 | Look switch | 4 / 894 | 8.3 / 10.2 / 10.4 / 275.4 | 5 / 2 | (sparse) | – | – | 1 / 106 | 11 |

**Reading the after table:**

- The loop draws every second vsync (half of 120 Hz) at a pixel ratio of 1.5, so a drawn-frame interval of 16.7 ms is on time.
- For paths that draw only now and then, the gaps between drawn frames are idle time, not frame time, so those cells are marked sparse.
- **Path 1:** 0 of 962 vsyncs drawn.
- **Path 9:** only 4 frames drawn. The look switch is two state changes and needs no animation.
- **Path 7:** 425 React commits. The explode store writes are unchanged (see "Not done").

**Cold load** (median of 3):

| Measure | Value |
|---|---|
| First frame | 599 ms |
| Model first drawn | 1119 ms |
| `modelIn > 0.999` | 3026 ms |
| Real look ready | 3026 ms |
| Transferred | 14.8 MB |
| Entry chunk | 201 kB raw, 67 kB gzip |
| All JavaScript at startup | 1,673 kB raw, 515 kB gzip (before: 1,659 kB raw, 509 kB gzip, all in the entry chunk) |

The roughly 1.6 s faster `modelIn` probably comes mostly from the frame loop no longer drawing frames nobody needs during load; this was not isolated. Load times are the noisiest numbers in this file.

**Pins:** every click (27 of 27) was highlighted in the next drawn frame.

Visual check (`tools/shoot-real.mjs`, plus extra shots of a look switch back to real, a wheel close-up with tiles streamed in, and a pinned and hovered building). Before and after builds, pixels differing by more than 24 levels:

| Shot | Differing pixels |
|---|---|
| The five `shoot-real.mjs` shots | 0.00 % |
| Look switch | 0.00 % |
| Close-up | 0.04 % |
| Pin and hover | 0.12 % |

All are under the 1 % limit.

## Acceptance (plan A)

| Target | Before | After | Met? |
|---|---|---|---|
| Paths 2–4, p95 ≤ 16.7 ms | 23.1 / 24.8 / 21.2 (frame interval) | Drawn frames: 19.8 / 24.8 / 18.7<br>rAF: 10.2 / 17.4 / 10.1 | **No** for drawn frames: still GPU-bound. Close-ups and the open stack sometimes take 3 vsyncs at a pixel ratio of 1.5. Yes for main-thread pacing. |
| Paths 2–4, p99 ≤ 25 ms | 35.1 / 36.8 / 23.1 | 24.8 / 30.8 / 22.4 | Orbit and pan yes, zoom no. |
| Paths 2–4, no frame over 50 ms | max 88 / 248 / 81 | max 64 / 66 / 39.5 | Pan yes, orbit and zoom no. The orbit's maximum is the first camera move after load; a second orbit in the same page peaked at 40 ms. |
| Path 5 adds ≤ 1 ms to p95 | +32 ms (57.6 vs 25.6) | +0.1 ms (10.1 vs 10.0) | Yes. |
| Path 6, no frame over 33 ms | max 434 | median of the three runs' maxima 290 (one run 25 ms) | **No.** About 0.1 s of long tasks remain on some pins, outside the picking path; the 290 ms one was not attributed. |
| Path 6, highlight in the frame after the click | 1 frame | 1 frame (27 of 27) | Yes (held). |
| Idle: 0 frames drawn in 5 s with Traffic off | 415 in 8 s | 0 in 8 s | Yes. |
| Load: `modelIn` and entry JS no worse; entry ≤ 1.0 MB | 4653 ms; 1,659 kB | 3026 ms; 201 kB | Yes. Total startup JavaScript is unchanged; lazy-loading `Scene` from `App.tsx` would cut it. |
| Traffic on, p95 ≤ 16.7 ms | – | not measured | No traffic simulation exists in the measured tree yet. The traffic tool keeps the loop drawing (`tool !== "none"`). |
| Visual: under 1 % difference outside animated regions | – | 0.00–0.12 % | Yes. |

## Problems found outside workstream A (for their owners)

- **Texture units.** Every real-look frame warns "THREE.WebGLTextures: Trying to use 17 texture units while this GPU supports only 16", so one sampler is unbound. This is in the real look's building or ground material (`realLook.ts`, `real/glsl.ts`) and needs one texture fewer.
- **Sky readback.** `model/real/sky.ts:238` reads its irradiance back with the synchronous `readRenderTargetPixels`, up to ten times a second while the sun moves. It should use `readRenderTargetPixelsAsync`, as `shadowEngine.ts` does.
- **Real trees.** `model/real/trees.ts` `update` builds a key string from 32 matrix elements and re-tests every tree whenever the view moves. Its first run after load costs about 250 ms.
- **Photo tiles.** `model/real/assets.ts` uploads 4096 px photo tiles (`texSubImage2D`) on the frame that first uses them, 30–50 ms each. Uploading them at idle time (`gl.initTexture`) would avoid that.
- **Sun tool.** The live-sun shader variants compile at the first Play (0.4–3 s). They could be precompiled when the tool opens.
- **Startup JavaScript.** `App.tsx` imports `Scene` statically, so three, R3F and drei load at startup even on the start screen. Lazy-loading `Scene` would cut startup JavaScript.

## Integration (after workstreams A–F, 2026-12-15)

The whole tree after A, B, C, D, E and F, plus the integration fixes below. Raw numbers: `perf-baseline-integration.json`.

**How it was measured:** same harness and flags as above (`perf.mjs --runs 3 --nogpu`, production build, `vite preview`), with two changes to `perf.mjs`. The canvas now runs full-bleed under the floating panels (F), so:

- Paths 2, 4 and 5 drive the pointer inside the open stage (`stagePad`), not the whole canvas.
- `axonPerf.buildings()` and `find()` skip points under a panel.

In C's earlier run, path 2 drew 0 frames. Its drag started at x = 270 px, on the left panel, so OrbitControls never received it. Real orbiting was never broken: a drag in the stage draws every frame, and damping keeps drawing after release (checked separately, below). Path 2 now reports `turn: 360`.

**Machine load:** only run 1 had the machine to itself. During runs 2 and 3 other agents' jobs pushed the load average to 16–18 (a SwiftShader Chromium, Python jobs), and rAF fell as low as 15 Hz on some paths. The table therefore gives **run 1**, the comparable one; the medians of all three runs are in the JSON.

| # | Path | drawn / vsyncs | rAF dt p95 / max (ms) | drawn-frame interval p95 / p99 / max (ms) | drawn >33 | CPU p95 (ms) | long tasks (n / ms) | React commits | vs "After" above |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Idle | 0 / 962 | 9 / 9.4 | (none drawn) | – | – | 0 / 0 | 0 | held |
| 2 | 360° orbit (in the stage) | 477 / 794 | 16.9 / 282.5 | 17.9 / 22.5 / 310.1 | 2 | 2 | 0 / 0 | 0 | p95 and p99 better (19.8 / 24.8). The max is the first camera move after load, as before |
| 3 | Zoom fit → 8 on City Hall | 616 / 1236 | 17 / 59.3 | 23.3 / 35.3 / 66.3 | 8 | 3.2 | 1 / 62 | 1 | about the same (24.8 / 30.8 / 66.1) |
| 4 | Close-up pan | 481 / 962 | 9.2 / 17.2 | 17.7 / 18.8 / 22.2 | 0 | 1.5 | 0 / 0 | 1 | better (18.7 / 22.4 / 39.5) |
| 5 | Pointer sweep (hover) | 131 / 964 | 9.2 / 10.5 | (sparse) | – | 1.4 | 0 / 0 | 139 | held |
| 6 | Ten pins | 245 / 938 | 9.2 / 116.8 | (sparse) | – | 1.9 | 5 / 486 | 43 | rAF max better (290); more long tasks (2 / 117 before) |
| 7 | Explode 0→1→0 | 567 / 1163 | 9.2 / 58.4 | 17.7 / 24.7 / 65.7 | 2 | 2 | 1 / 60 | 6 | better (26.7 / 34.8 / 90.5; 425 commits) |
| 8 | Sun tool Play | 474 / 949 | 9.2 / 92.6 | 18.9 / 25.9 / 91 | 2 | 1.9 | 1 / 68 | 496 | max better (159.1; long tasks 1 / 184). Run 3: 18.6 / 19.9 / 39.3, no long tasks |
| 9 | Look switch | 4 / 887 | 9.2 / 249.3 | (sparse) | – | – | 2 / 158 | 11 | about the same (max 275.4) |
| 11 | Traffic on (default caps, live, 17:00) | 450 / 900 | 9.3 / 308.4 | 21.4 / 31.9 / 243.3 | 4 | 2.6 | 2 / 214 | 30 | new. 1,500 vehicles, 3,422 people, 178 bikes, 29 buses; worker step 0.75 ms |

- **Cold load, run 1:** first frame 1062 ms, model first drawn 1922 ms, `modelIn > 0.999` at 3923 ms, real look ready at 3923 ms.
  - Run 2 measured 654 / 1270 / 3750 / 4691 ms. Load times are the noisiest numbers here.
  - Transferred: 15.0 MB (14.8 MB before).
  - Encoded JavaScript: entry 120 kB (67 kB before); all JavaScript at startup 687 kB (595 kB before). The growth comes from the workstreams' UI (motion, lucide, panels, dossier, traffic and edit UI).
- **Pins:** highlighted in the next drawn frame in run 1 (and in run 3). Run 2 took 3 frames twice, under load.
- **Console errors:** none in any run. A `favicon.ico` 404 from `vite preview` is gone: index.html now has an inline icon.

**Acceptance against plan A after integration** (run 1):

- Idle: 0 frames. Met.
- Path 5 adds ≤ 1 ms: met.
- Pin highlight in the next frame: met.
- Traffic on, p95 ≤ 16.7 ms: **not met** (21.4 ms drawn-frame p95). The loop draws every second vsync and is GPU-bound, as paths 2–4 are.
- Paths 2–4, p95 ≤ 16.7 ms: still not met for drawn frames (17.9 / 23.3 / 17.7), but closer than before.

### Fixed during integration

1. **Texture units.**
   - Every real-look frame warned "Trying to use 17 texture units while this GPU supports only 16". The program left unbound was three.js's `dfgLUT`, the environment-BRDF lookup, which ended up on unit 16. Found by hooking `uniform1i`.
   - D's per-building state (`uFeatState`, gone and ghost) no longer has its own sampler. `featureState.ts` keeps it on the CPU and packs it into `uFeatA`'s spare alpha (ghost byte × 256 + gone byte, exact in a float; `packStateTexel`); the shaders unpack it.
   - Result: no warning in any state: default, Cut, Colour by, sun at night, traffic, edit.
   - Stage pixels match the old build within run-to-run noise: 0.000 % of pixels over 24 levels in all six real-look shots; mean difference 0.04 levels or less.
2. **Sky read-back.**
   - Making it `readRenderTargetPixelsAsync` did not help in Chrome: `getBufferSubData` after the fence still waited up to 280 ms while the GPU was busy (measured).
   - `real/sky.ts` now measures the sky's light on level ground on the CPU instead: the same Preetham formula, at the same 32 × 16 sample centres. The skyline hash `fract(sin(x) * 43758.5453)` depends on the GPU's own `sin`, so those 32 values are drawn by the GPU once, at load.
   - Checked against the GPU read-back for eight suns, from 60° up to 30° below the horizon: the clean sky agrees exactly, the city sky within 0.08 %.
   - Sun Play no longer reads anything back.
3. **First Play and opening the sun tool.**
   - The stall was not the tool's own shaders. When the sun tool's sun is below the horizon (opening it after dusk, or a day playing into the night), `light.castShadow` went false, and every lit program relinked: 7 programs at tool open, with long tasks of 0.6–1.9 s.
   - The light now stays a shadow caster at zero intensity, and its map is not redrawn while it is dark (`ModelScene.tsx`).
   - Tool open now links 0 programs; its long tasks are 0.1–0.2 s. First Play's long tasks went from 70–316 ms to 54–73 ms.
4. **Real trees.** `trees.ts` `update` compares the view as numbers (no string key). It culls by 60 m grid cells first: a cell wholly inside the view takes its trees without testing them, a cell outside skips them all. Each tree's two sets are looked up once, not by building a string per tree.
5. **Photo tiles.** A decoded 4096 px tile is uploaded with `gl.initTexture` at idle time before a slot may use it (`real/assets.ts`); the frame loop is woken when it is ready.
6. **Frame loop.**
   - The `perf.mjs` orbit is fixed (above).
   - `EditLayer` now wakes the loop when a demolish or rise tween starts, and while dust is in the air. The dust outlasts the 1 s collapse by 0.8 s, so with no tool open it used to freeze mid-air.
   - Checked with a script, drawn frames: orbit drag in the stage 166 in 3 s plus 87 after release; pan 109; wheel zoom 36; explode 554 of 1112 vsyncs; sun Play 421 of 842; snow, flood, traffic and edit tools each draw continuously while open; traffic on with no tool 181 of 361; demolish with no tool 109 in 2.2 s; idle 0.
   - `ModelPicking.read()` (`if (pending) await pending`) reviewed. A click awaits only the copy for its own redraw, a newer redraw makes the answer "none" rather than a wrong building, and a failed read clears `pending`. No regression found: pins highlight in the next frame.
7. **Not done:** lazy-loading `Scene` in `App.tsx`. Every route draws the canvas as soon as its data arrives, and `Labels` (scene/Stack) needs drei and R3F too, so no startup bytes would leave the critical path; it would only add a round trip.
