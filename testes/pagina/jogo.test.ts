/**
 * O jogo abre por todos os caminhos? Roda a página pronta (dist/) em um navegador de verdade.
 *
 *     npm run teste-pagina
 *
 * Precisa do Playwright, que não é dependência do projeto: `npm i --no-save playwright`.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { preview, type PreviewServer } from "vite";

const { chromium } = createRequire(import.meta.url)("playwright");

let servidor: PreviewServer;
let navegador: { newContext(o: object): Promise<any>; close(): Promise<void> };
let endereco = "";

before(async () => {
  servidor = await preview({ preview: { port: 4287, strictPort: false }, logLevel: "error" });
  endereco = servidor.resolvedUrls!.local[0]!;
  navegador = await chromium.launch();
});
after(async () => {
  await navegador?.close();
  await servidor?.close();
});

/** Abre a página em desenho 2D, que é o que anda sem placa de vídeo, e anota todo erro. */
async function abrir(o: object = {}): Promise<{ p: any; erros: string[] }> {
  const contexto = await navegador.newContext({ viewport: { width: 1366, height: 768 }, locale: "pt-BR", ...o });
  const p = await contexto.newPage();
  const erros: string[] = [];
  p.on("pageerror", (e: Error) => erros.push(e.message));
  p.on("console", (m: { type(): string; text(): string }) => m.type() === "error" && erros.push(m.text()));
  await p.goto(`${endereco}?plano=1&lang=pt`);
  await p.waitForSelector("html[data-pronto]");
  return { p, erros };
}

/** O campo abriu, tem instrução, e um arrasto de verdade lança o disco. */
async function daParaJogar(p: any, erros: string[]): Promise<void> {
  await p.waitForFunction(() => document.querySelector("#onde")!.textContent!.startsWith("Aquecimento"), undefined, { timeout: 5000 });
  assert.match(await p.textContent("#dica"), /Arrasta/);
  // o campo tem de estar na tela, e não só ter começado lá em cima
  await p.waitForFunction(() => Math.abs(document.querySelector("#palco")!.getBoundingClientRect().top) < 2, undefined, { timeout: 5000 });
  const area = await p.locator("#area").boundingBox();
  await p.waitForTimeout(500);
  const [x, y] = [area.x + area.width * 0.56, area.y + area.height * 0.82];
  await p.mouse.move(x, y);
  await p.mouse.down();
  for (let i = 1; i <= 9; i++) {
    await p.mouse.move(x - i * 5, y - i * 34);
    await p.waitForTimeout(14);
  }
  await p.mouse.up();
  await p.waitForFunction(() => document.querySelector("#onde")!.textContent!.startsWith("Disco 1 de 5"), undefined, { timeout: 12000 });
  assert.deepEqual(erros, []);
}

test("o botão do fim da página abre o jogo", async () => {
  const { p, erros } = await abrir();
  await p.locator("#jogar-2").scrollIntoViewIfNeeded();
  await p.waitForTimeout(400);
  await p.click("#jogar-2");
  await daParaJogar(p, erros);
  await p.context().close();
});

test("com movimento reduzido o jogo abre pelo botão de cima, e abre de novo depois de voltar", async () => {
  const { p, erros } = await abrir({ reducedMotion: "reduce" });
  await p.click("#jogar");
  await daParaJogar(p, erros);
  await p.click("#voltar");
  await p.click("#jogar");
  await p.waitForFunction(() => document.querySelector("#onde")!.textContent!.startsWith("Disco 1 de 5"));
  assert.deepEqual(erros, []);
  await p.context().close();
});

test("com movimento reduzido, em tela de celular, o botão do fim da página também abre", async () => {
  const { p, erros } = await abrir({ reducedMotion: "reduce", viewport: { width: 390, height: 664 } });
  await p.locator("#jogar-2").scrollIntoViewIfNeeded();
  await p.waitForTimeout(400);
  await p.click("#jogar-2");
  await daParaJogar(p, erros);
  await p.context().close();
});
