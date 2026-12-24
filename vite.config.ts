import { defineConfig } from "vite";

export default defineConfig({
  // o que vai em public/mao chega por scripts/mao.ts, e não pelo git
  build: { target: "es2022", assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
  worker: { format: "es" },
  server: { port: 4200, strictPort: true },
  preview: { port: 4201, strictPort: true },
});
