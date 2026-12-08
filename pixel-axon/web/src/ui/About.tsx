import { useEffect, useRef } from "react";
import type { Data } from "../data";

export function About({ data, onClose }: { data: Data; onClose: () => void }) {
  const { meta } = data;
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [onClose]);
  const lid = meta.sources.lidar;
  const m = meta.sources.model;
  const c = meta.sources.city;
  const d = meta.stats.disagreement;
  const top = meta.stats.top_confusions.slice(0, 3);
  const name = (k: string) => meta.layers.find((l) => l.key === k)?.label.toLowerCase() ?? k;
  return (
    <div className="sheet-wrap" role="dialog" aria-modal="true" aria-labelledby="about-title" onClick={onClose}>
      <article className="sheet" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2 id="about-title">How the pixels were made</h2>
          <button ref={ref} type="button" className="close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <ol className="steps">
          <li>
            <strong>Photo.</strong> NAIP aerial imagery flown {meta.stats.dates.naip}, four bands (red, green, blue, near infrared) at {meta.grid.pixel_m} m, snapped onto one {meta.grid.cols * meta.grid.block}-pixel square grid in UTM 17N.
          </li>
          <li>
            <strong>Height.</strong> USGS 3DEP lidar ({lid?.project}, {lid?.points_per_m2 ?? "about 8"} points per m²). Ground and water points make the terrain; the highest point in each pixel minus the terrain is the height of a roof or a crown. Bridge decks float at deck height.
          </li>
          <li>
            <strong>Class.</strong> Each pixel is water, hard surface, open ground, trees or buildings. Two sources: {m?.label} ({m?.what}) and {c?.label} ({c?.what}).
          </li>
          <li>
            <strong>Disagreement.</strong> Where the two sources differ: {(d.all * 100).toFixed(1)}% of pixels. Split by the 1-pixel edge band of the second map, {(d.edge * 100).toFixed(1)}% sit on an edge (mostly alignment) and {(d.core * 100).toFixed(1)}% in the core (real differences). Most common:{" "}
            {top.map((t, i) => (
              <span key={i}>
                {name(t.city)} read as {name(t.model)}
                {i < top.length - 1 ? ", " : "."}
              </span>
            ))}
          </li>
          <li>
            <strong>Voxels.</strong> Every 3 × 3 block of pixels becomes one {meta.grid.voxel_m} m column: the most common class, the mean colour, the highest lidar height. Shades come from the photo's brightness, dithered with an 8 × 8 Bayer matrix within each class. A little smooth noise on height makes it look built rather than computed.
          </li>
          <li>
            <strong>Motion.</strong> One instanced draw call. The shader lifts each voxel to its class layer, flattens the terrain to {Math.round(meta.explode.terrain_exploded * 100)}% as the stack opens, and lets pixels drift on a curl-noise field halfway, so both rest states stay crisp.
          </li>
        </ol>
        <h3>Three dates</h3>
        <p>
          The photo is from {meta.stats.dates.naip}, the lidar from {meta.stats.dates.lidar}, the classes from {meta.stats.dates.model} and {meta.stats.dates.city}. A house built or a tree felled in between looks wrong in one of them. The photo also leans: tall roofs sit a little off their lidar footprint.
        </p>
        <h3>Credits</h3>
        <ul className="credits">
          <li>NAIP imagery: USDA Farm Production and Conservation, public domain, via Microsoft Planetary Computer.</li>
          <li>Lidar: USGS 3D Elevation Program, {lid?.project}, public domain, via the USGS Entwine point cloud on AWS.</li>
          {c?.kind === "uvm" && <li>City land cover: {c.credit}.</li>}
          <li>Simplex noise: Stefan Gustavson and Ian McEwan, webgl-noise (MIT).</li>
          <li>three.js, React Three Fiber, drei, three-custom-shader-material, N8AO.</li>
          <li>Pipeline, model and drawing: Ye Zhang, 2026.</li>
        </ul>
      </article>
    </div>
  );
}
