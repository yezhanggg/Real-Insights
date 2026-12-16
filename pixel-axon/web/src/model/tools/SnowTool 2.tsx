// The snow tool's part of the 3D scene (inside the R3F canvas, model mode): the storm's snow on what faces up
// (ground, roofs, a little on the tree crowns), thinning and gone where the melt model (snowModel.ts) says it has
// melted by the chosen day; or the days-until-clear map. Both read the hours of direct sun on the day the storm ended
// from the shared shadow engine (made by SunTool), with bare trees.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useStore } from "../../state";
import type { LoadedModel } from "../load";
import { shadowEngine } from "./shadowEngine";
import { SurfaceOverlay } from "./shadowOverlay";
import { MELT_RAMP } from "./shadowRamps";
import { coverLine, daysToClear } from "./snowModel";
import { loadSnowClimate, scenarioOf, useSnow } from "./snowStore";

export function SnowTool({ model }: { model: LoadedModel; size: number }) {
  const cover = useMemo(() => new SurfaceOverlay(model, "snow"), [model]);
  const melt = useMemo(() => {
    const o = new SurfaceOverlay(model, "ramp");
    o.uniforms.uRamp.value = MELT_RAMP.map((c) => new THREE.Color(c));
    o.uniforms.uMode.value = 1;
    return o;
  }, [model]);
  useEffect(
    () => () => {
      cover.dispose();
      melt.dispose();
    },
    [cover, melt],
  );
  const tool = useStore((s) => s.tool);
  useEffect(() => {
    if (tool === "snow") void loadSnowClimate(model.ref.base);
  }, [tool, model]);

  useFrame(() => {
    const st = useStore.getState();
    const s = useSnow.getState();
    const sc = st.tool === "snow" && st.mode === "model" && s.data ? scenarioOf(s, s.data.point.lat, s.data.point.lon) : null;
    // the storm day's map, asked for every frame while the snow tool is open (made by the shared engine)
    const eng = shadowEngine();
    const j = eng && sc ? eng.hours(sc.sunDate, false, true) : null;
    const ready = !!j && !!eng && !!sc && j.ready && st.modelIn > 0.999 && sc.waterMm > 0;
    if (ready) {
      // the cover on the chosen day: the shader's melt line, uDays x (uAir + uSunK x hours)
      const line = coverLine(sc, s.days, j.dayLength);
      // the days-until-clear ramp: the shader's water / (uAir + uSunK x hours), through the exact ends
      const n = sc.days.length;
      const slow = daysToClear(sc, 0) ?? n;
      const fast = Math.min(slow, daysToClear(sc, 1) ?? n);
      for (const o of [cover, melt]) {
        const u = o.uniforms;
        u.uTex.value = j.rt.texture;
        u.uHeight.value = eng.height().texture;
        u.uScale.value = j.stepHours;
        u.uWater.value = sc.waterMm;
        u.uCover.value = Math.min(1, 0.35 + sc.depthCm / 12); // a dusting lies in patches
      }
      // uDays stays the real day count (the tree crowns read it: they hold a little snow for a day or so, drawing
      // only), so the line's melt is spread over it
      const d = Math.max(0, s.days);
      cover.uniforms.uDays.value = d;
      cover.uniforms.uAir.value = d > 0 ? line.air / d : 1e-6;
      cover.uniforms.uSunK.value = d > 0 ? line.sunK / d : 0;
      melt.uniforms.uAir.value = sc.waterMm / Math.max(slow, 1e-3);
      melt.uniforms.uSunK.value = Math.max(0, sc.waterMm / Math.max(fast, 1e-3) - sc.waterMm / Math.max(slow, 1e-3)) / Math.max(j.dayLength, 1e-3);
      melt.uniforms.uDays.value = s.days;
      melt.uniforms.uMin.value = fast;
      melt.uniforms.uMax.value = slow;
    }
    cover.show(ready && s.view === "cover");
    melt.show(ready && s.view === "melt");
  });
  return null;
}
