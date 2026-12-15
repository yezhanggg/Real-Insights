// The sun tool's part of the 3D scene (inside the R3F canvas, model mode): it makes the shadow engine for the open
// model (shared with the snow tool and the probe), runs its work a few steps each frame, plays the day (or the year at
// one clock time), and drapes the maps on the ground and roofs: hours of sun over the chosen day, or the sunlight
// energy of a typical year or month (Solar). The live sun itself is getSunLight() (sun.ts), read by ModelScene.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { prefersReducedMotion, useStore } from "../../state";
import type { LoadedModel } from "../load";
import { setShadowEngine, ShadowEngine } from "./shadowEngine";
import { SurfaceOverlay } from "./shadowOverlay";
import { HOURS_RAMP, SOLAR_RAMP } from "./shadowRamps";
import { sunDay, ymd } from "./sunMath";
import { dateOfDay, dayOfYear, daysInYear, setSunGeo, useSun, useSunSources } from "./sunStore";

const PLAY_SECONDS = 14; // sunrise to sunset
const YEAR_SECONDS = 24; // January 1 to December 31

const hoursRamp = HOURS_RAMP.map((c) => new THREE.Color(c));
const solarRamp = SOLAR_RAMP.map((c) => new THREE.Color(c));
let dayFrac = 0; // the year play's day, with its fraction

export function SunTool({ model }: { model: LoadedModel; size: number }) {
  const { gl } = useThree();
  useEffect(() => setSunGeo(model.ref.info), [model]);

  const engine = useMemo(() => new ShadowEngine(gl, model), [gl, model]);
  useEffect(() => {
    setShadowEngine(engine);
    // the validation script (model3d/sun_validate.py via web/tools/validate-sun.mjs) reads the engine in dev builds
    if (import.meta.env.DEV) (window as unknown as { axonSun?: unknown }).axonSun = { engine, useSun };
    engine.settled.then(() => {
      const d = engine.solarData;
      const c = engine.canopy;
      const years = d ? d.source.months_selected.map((m) => m.year) : [];
      useSunSources.setState({
        solar: d
          ? { ghi: d.monthly_kwh.ghi, dhi: d.monthly_kwh.dhi, annualGhi: d.annual_kwh.ghi, dataset: d.source.dataset, credit: d.source.credit, years: `${Math.min(...years)}–${Math.max(...years)}` }
          : null,
        canopy: c
          ? {
              area: Number(c.info.stats.canopy_m2 ?? 0),
              share: Number(c.info.stats.canopy_share ?? 0),
              extent: "2018 City / UVM land cover and NAIP 2022",
              height: "USGS 3DEP lidar, winter 2024–25",
            }
          : null,
      });
    });
    return () => {
      setShadowEngine(null);
      engine.dispose();
    };
  }, [engine]);

  const overlay = useMemo(() => {
    const o = new SurfaceOverlay(model, "ramp");
    o.uniforms.uRamp.value = hoursRamp;
    o.uniforms.uMode.value = 0;
    return o;
  }, [model]);
  useEffect(() => () => overlay.dispose(), [overlay]);

  useFrame((_, dt) => {
    engine.tick();
    const st = useStore.getState();
    const s = useSun.getState();
    // play the day (sunrise to sunset in PLAY_SECONDS, then stop at sunset), or the year at the chosen clock time
    if (s.playing && s.geo) {
      if (st.tool !== "sun" || st.mode !== "model") s.set({ playing: false });
      else if (s.playMode === "year") {
        const [y] = ymd(s.date);
        const n = daysInYear(y);
        const now = dayOfYear(s.date);
        if (Math.floor(dayFrac) !== now) dayFrac = now;
        dayFrac += (Math.min(dt, 0.1) * n) / (prefersReducedMotion ? YEAR_SECONDS * 2 : YEAR_SECONDS);
        if (dayFrac >= n) s.set({ date: dateOfDay(y, n), playing: false });
        else if (Math.floor(dayFrac) !== now) s.set({ date: dateOfDay(y, Math.floor(dayFrac)) });
      } else {
        const d = sunDay(s.date, s.geo);
        const span = d.sunset - d.sunrise;
        const next = s.minutes + (Math.min(dt, 0.1) * span) / (prefersReducedMotion ? PLAY_SECONDS * 2 : PLAY_SECONDS);
        if (next >= d.sunset) s.set({ minutes: Math.floor(d.sunset), playing: false });
        else s.set({ minutes: next });
      }
    }
    // the map on screen, asked for every frame while its view is open (first in the queue, kept cached)
    const open = st.tool === "sun" && st.mode === "model";
    const u = overlay.uniforms;
    let on = false;
    if (open && s.view === "hours") {
      const j = engine.hours(s.date, s.trees, true);
      on = !!j && j.ready && st.modelIn > 0.999;
      if (on && j) {
        u.uTex.value = j.rt.texture;
        u.uHeight.value = engine.height().texture;
        u.uScale.value = j.stepHours;
        u.uMin.value = 0;
        u.uMax.value = Math.max(0.25, j.dayLength);
        u.uRamp.value = hoursRamp;
      }
    } else if (open && s.view === "solar") {
      const j = engine.solar(s.trees, true);
      on = !!j && j.ready && st.modelIn > 0.999;
      if (on && j) {
        const ghi = engine.combine(j, s.solarMonth);
        u.uTex.value = j.out.texture;
        u.uHeight.value = engine.height().texture;
        u.uScale.value = 1;
        u.uMin.value = 0;
        u.uMax.value = Math.max(1, ghi);
        u.uRamp.value = solarRamp;
      }
    }
    overlay.show(on);
  });
  return null;
}
