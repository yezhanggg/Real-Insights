import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./": every asset and data file loads by relative path, so the build runs from any
// folder (a static host, or a hosted artifact page). The Vision REAL site serves it at /pixel-axon
// (no trailing slash), where relative paths would point at the site root, so `npm run pixel-axon`
// sets PIXEL_AXON_BASE=/pixel-axon/.
export default defineConfig({
  base: process.env.PIXEL_AXON_BASE || "./",
  plugins: [react()],
  build: { chunkSizeWarningLimit: 2000, assetsInlineLimit: 0 },
});
