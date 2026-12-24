import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { PASTA } from "./scripts/mao.ts";

/** Os cabeçalhos de produção moram no .htaccess. O `vite preview` usa os mesmos, para testar a página com eles. */
const headers = Object.fromEntries(
  [...readFileSync(new URL("public/.htaccess", import.meta.url), "utf8").matchAll(/^ {2}Header always set (\S+) "(.*)"$/gm)].map(([, nome, valor]) => [nome!, valor!]),
);

export default defineConfig({
  define: { __MAO__: JSON.stringify(PASTA) },
  build: { target: "es2022", assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
  worker: { format: "es" },
  server: { port: 4200, strictPort: true },
  preview: { port: 4201, strictPort: true, headers },
});
