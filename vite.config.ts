import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import { PASTA } from "./scripts/mao.ts";

/** Os cabeçalhos de produção moram no .htaccess. O `vite preview` usa os mesmos, para testar a página com eles. */
const headers = Object.fromEntries(
  [...readFileSync(new URL("public/.htaccess", import.meta.url), "utf8").matchAll(/^ {2}Header always set (\S+) "(.*)"$/gm)].map(([, nome, valor]) => [nome!, valor!]),
);

/**
 * O leitor de mãos manda uma contagem de uso para o Google de minuto em minuto. Aqui nada sai do
 * aparelho, nem isso: o envio vira nada no build, e a CSP barra se algum dia voltar.
 */
const ENVIO = 'flush(t,e){if(this.error)e?.("net-send-failed");';
const semContagem: Plugin = {
  name: "sem-contagem-de-uso",
  transform(codigo, id) {
    if (!id.includes("tasks-vision/vision_bundle")) return;
    if (!codigo.includes(ENVIO)) throw new Error("o MediaPipe mudou: confira se ele ainda manda contagem de uso");
    return { code: codigo.replace(ENVIO, `flush(t,e){this.j=[];t?.();return;${ENVIO.slice(11)}`), map: null };
  },
};

export default defineConfig({
  plugins: [semContagem],
  optimizeDeps: { exclude: ["@mediapipe/tasks-vision"] },
  define: { __MAO__: JSON.stringify(PASTA) },
  build: {
    rolldownOptions: { input: ["index.html", "por-dentro/index.html"] },
    target: "es2022",
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 700,
  },
  worker: { format: "es" },
  server: { port: 4200, strictPort: true },
  preview: { port: 4201, strictPort: true, headers },
});
