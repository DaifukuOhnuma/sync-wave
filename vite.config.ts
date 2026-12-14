import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  // Pre-bundle the module worker on the first dev boot, before the audio gesture.
  optimizeDeps: { include: ["ogg-opus-decoder", "fflate"] },
  worker: { format: "es" },
  build: { target: "es2022" },
});
