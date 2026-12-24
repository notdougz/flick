/**
 * O jogo abre por todos os caminhos, explica cada erro e não trava? Roda a página pronta (dist/) em um
 * navegador de verdade.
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
async function abrir(o: object = {}, pedido = "plano"): Promise<{ p: any; erros: string[] }> {
  const contexto = await navegador.newContext({ viewport: { width: 1366, height: 768 }, locale: "pt-BR", ...o });
  const p = await contexto.newPage();
  const erros: string[] = [];
  p.on("pageerror", (e: Error) => erros.push(e.message));
  p.on("console", (m: { type(): string; text(): string }) => m.type() === "error" && erros.push(m.text()));
  await p.goto(`${endereco}?${pedido}`);
  await p.waitForSelector("html[data-pronto]");
  return { p, erros };
}

/** O campo abriu, tem instrução, e um arrasto de verdade lança o disco. */
async function daParaJogar(p: any, erros: string[]): Promise<void> {
  await p.waitForFunction(() => document.querySelector("#onde")!.textContent!.startsWith("Aquecimento"), undefined, { timeout: 5000 });
  assert.match(await p.textContent("#dica"), /arrasta para cima/);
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

/** Arrasta de um ponto ao outro da área, em partes dela, com pausas em ms no caminho e antes de soltar. */
async function arrastar(p: any, de: [number, number], para: [number, number], { passos = 8, pausa = 14, espera = 0 } = {}): Promise<void> {
  const a = await p.locator("#area").boundingBox();
  const em = (f: number): [number, number] => [a.x + a.width * (de[0] + (para[0] - de[0]) * f), a.y + a.height * (de[1] + (para[1] - de[1]) * f)];
  await p.mouse.move(...em(0));
  await p.mouse.down();
  for (let i = 1; i <= passos; i++) {
    await p.mouse.move(...em(i / passos));
    await p.waitForTimeout(pausa);
  }
  if (espera) await p.waitForTimeout(espera);
  await p.mouse.up();
}

test("o exemplo do gesto some no primeiro toque, e cada gesto que falha tem a sua dica", async () => {
  const { p, erros } = await abrir();
  await p.click("#jogar");
  await p.waitForFunction(() => /^Arrasta o disco até a pessoa/.test(document.querySelector("#como")!.textContent!));
  await p.waitForFunction(() => !(document.querySelector("#como") as HTMLElement).hidden, undefined, { timeout: 5000 });
  await p.waitForTimeout(500);
  const dica = () => p.textContent("#dica");
  await arrastar(p, [0.56, 0.8], [0.565, 0.78], { passos: 3 });
  assert.match(await dica(), /muito curto/);
  assert.equal(await p.locator("#como").isHidden(), true);
  // 260 pixels de arrasto e a mão parada por 0,2 s antes de soltar
  await arrastar(p, [0.56, 0.8], [0.53, 0.38], { espera: 200 });
  assert.match(await dica(), /mão parou antes de soltar/);
  await arrastar(p, [0.56, 0.8], [0.55, 0.62], { passos: 30, pausa: 30 });
  assert.match(await dica(), /devagar demais/);
  await arrastar(p, [0.56, 0.35], [0.56, -0.02], { passos: 8, espera: 250 });
  assert.match(await dica(), /saiu da tela/);
  await arrastar(p, [0.56, 0.4], [0.56, 0.8]);
  assert.match(await dica(), /precisa subir/);
  // e nenhuma dessas tentativas gastou o disco
  assert.match(await p.textContent("#onde"), /Aquecimento/);
  assert.deepEqual(erros, []);
  await p.context().close();
});

test("quem joga antes de o treino acabar espera a rede certa, e o jogo segue", async () => {
  const { p, erros } = await abrir();
  await p.click("#jogar");
  await p.locator("[name=nivel]").nth(2).check({ force: true });
  await p.waitForTimeout(600);
  const lancar = () => arrastar(p, [0.56, 0.82], [0.52, 0.3], { passos: 9 });
  await lancar();
  await p.waitForFunction(() => document.querySelector("#onde")!.textContent!.startsWith("Disco 1 de 5"), undefined, { timeout: 12000 });
  await p.waitForTimeout(500);
  await lancar();
  await p.waitForFunction(() => /ainda está treinando no seu aparelho. Faltam \d/.test(document.querySelector("#dica")!.textContent!), undefined, { timeout: 12000 });
  // termina o treino, ela lança, e a vez volta para a pessoa
  await p.waitForFunction(() => document.querySelector("#onde")!.textContent!.startsWith("Disco 2 de 5"), undefined, { timeout: 120_000 });
  assert.equal(await p.locator("#marcas-1 i.pegou, #marcas-1 i.errou").count(), 1);
  assert.deepEqual(erros, []);
  await p.context().close();
});

test("no modo de filmar a partida vai até o fim, e o resultado sai copiado com o placar e o link", async () => {
  const { p, erros } = await abrir({ permissions: ["clipboard-read", "clipboard-write"] }, "plano&filme=1");
  const fim = await p.evaluate(async () => {
    const { flick, avancar } = window as any;
    await flick.jogar(11);
    for (let disco = 0; disco < 6; disco++) {
      avancar(600);
      flick.lancar();
      for (let k = 0; k < 40 && !(flick.jogo.podeLancar && k > 5) && flick.jogo.estado !== "fim"; k++) avancar(500);
    }
    return { estado: flick.jogo.estado, pontos: flick.jogo.pontos };
  });
  assert.equal(fim.estado, "fim");
  assert.equal(fim.pontos[0], 5, "todo gesto ensaiado tem de chegar");
  await p.click("#copiar");
  await p.waitForFunction(() => /Copiado/.test(document.querySelector("#copiar")!.textContent!));
  const texto = await p.evaluate(() => navigator.clipboard.readText());
  assert.match(texto, new RegExp(`de 5 a ${fim.pontos[1]}`));
  assert.match(texto, /https:\/\/flick\.techdoug\.com/);
  assert.deepEqual(erros, []);
  await p.context().close();
});

test("sem placa de vídeo a página abre em desenho 2D, e o treino anda", async () => {
  const { p, erros } = await abrir({}, "");
  assert.equal(await p.getAttribute("html", "data-pronto"), "plano");
  await p.waitForFunction(() => Number(document.querySelector("#leva")!.textContent) > 1, undefined, { timeout: 15000 });
  assert.deepEqual(erros, []);
  await p.context().close();
});
