/**
 * Deixa em public/mao/ o que o leitor de mãos precisa: o wasm, que já veio com o pacote, e o modelo
 * oficial do MediaPipe. O modelo tem 8 MB, então não mora no git: é baixado uma vez e conferido.
 *
 *     node scripts/mao.ts
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const MODELO = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const SHA256 = "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1";

const raiz = new URL("../", import.meta.url);
const pacote = new URL("node_modules/@mediapipe/tasks-vision/", raiz);
const { version } = JSON.parse(readFileSync(new URL("package.json", pacote), "utf8")) as { version: string };
/** a versão no caminho deixa o navegador guardar para sempre */
export const PASTA = `/mao/${version}`;

export async function preparar(): Promise<void> {
  const destino = new URL(`public${PASTA}/`, raiz);
  mkdirSync(destino, { recursive: true });
  for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) copyFileSync(new URL(`wasm/${f}`, pacote), new URL(f, destino));
  const modelo = new URL("hand_landmarker.task", destino);
  const confere = (dados: Uint8Array) => createHash("sha256").update(dados).digest("hex") === SHA256;
  if (existsSync(modelo) && confere(readFileSync(modelo))) return;
  const r = await fetch(MODELO);
  if (!r.ok) throw new Error(`o modelo não veio: ${r.status}`);
  const dados = new Uint8Array(await r.arrayBuffer());
  if (!confere(dados)) throw new Error("o modelo que veio não é o esperado, não vou usar");
  writeFileSync(modelo, dados);
}

if (import.meta.main) await preparar();
