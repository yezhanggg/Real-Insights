import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./": every asset and data file loads by relative path, so the build runs from any
// folder (Vercel, a static host, or a hosted artifact page).
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: { chunkSizeWarningLimit: 2000, assetsInlineLimit: 0 },
});
