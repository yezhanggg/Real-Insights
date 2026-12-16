import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./": every asset and data file loads by relative path, so the build runs from any
// folder (a static host, or a hosted artifact page). The Vision REAL site serves it at /pixel-axon
// (no trailing slash), where relative paths would point at the site root, so `npm run pixel-axon`
// sets PIXEL_AXON_BASE=/pixel-axon/.
//
// Chunks: the libraries leave the entry chunk (plan A2 "Load"), so the app's own code is a small file that changes
// with every release while three, React and the R3F/drei/postprocessing stack are long-cached files fetched in
// parallel (modulepreload). The model's own chunk (model/index.ts) stays lazy, as before; total bytes at load do not
// change, only how they are split.
const VENDOR: [RegExp, string][] = [
  [/[\\/]node_modules[\\/]three[\\/]build[\\/]/, "three"], // the core only: three/examples stays with whoever imports it
  [/[\\/]node_modules[\\/](@react-three|three-stdlib|postprocessing|n8ao|three-custom-shader-material|maath|troika-|camera-controls|meshline|@monogrid|stats-gl|suspend-react|its-fine|react-use-measure|zustand)/, "r3f"],
  [/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/, "react"],
];

export default defineConfig({
  base: process.env.PIXEL_AXON_BASE || "./",
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 2000,
    assetsInlineLimit: 0,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          for (const [re, name] of VENDOR) if (re.test(id)) return name;
          return undefined;
        },
      },
    },
  },
});
