/**
 * O jogo abre por todos os caminhos, explica cada erro e não trava? Roda a página pronta (dist/) em um
 * navegador de verdade.
 *
 *     npm run teste-pagina
 *
 * Precisa do Playwright, que não é dependência do projeto: `npm i --no-save playwright`.
 */
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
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

const dica = (p: any): Promise<string> => p.textContent("#dica");
const espera = (p: any, id: string, texto: RegExp, timeout = 12000) =>
  p.waitForFunction(([i, t]: [string, string]) => new RegExp(t).test(document.querySelector(i)!.textContent!), [id, texto.source], { timeout });

/** Pula a história e abre o jogo. */
async function entrar(p: any): Promise<void> {
  await espera(p, "#numero", /^1$/);
  await p.click("#pular-historia");
  await p.waitForSelector("#jogar:not([hidden])", { timeout: 15000 });
  await p.click("#jogar");
  await espera(p, "#qual", /^1 de 3$/);
}

/** Arrasta de um ponto ao outro da área, em partes dela. `barriga` faz arco; `espera` é a parada antes de soltar, em ms. */
async function arrastar(p: any, de: [number, number], para: [number, number], { passos = 9, pausa = 14, barriga = 0, parada = 0 } = {}): Promise<void> {
  const a = await p.locator("#area").boundingBox();
  const lado = Math.min(a.width, a.height);
  const em = (f: number): [number, number] => [a.x + a.width * (de[0] + (para[0] - de[0]) * f) + barriga * 4 * f * (1 - f) * lado, a.y + a.height * (de[1] + (para[1] - de[1]) * f)];
  await p.mouse.move(...em(0));
  await p.mouse.down();
  for (let i = 1; i <= passos; i++) {
    await p.mouse.move(...em(i / passos));
    await p.waitForTimeout(pausa);
  }
  if (parada) await p.waitForTimeout(parada);
  await p.mouse.up();
}

test("a história toca sozinha e termina no botão, e o passo a passo se joga até a partida", async () => {
  const { p, erros } = await abrir();
  await espera(p, "#verso", /^Errou\.$/);
  assert.equal(await p.textContent("#numero"), "1");
  assert.equal(await p.locator("#jogar").isHidden(), true);
  await p.waitForSelector("#jogar:not([hidden])", { timeout: 30000 });
  assert.deepEqual([await p.textContent("#numero"), await p.textContent("#verso")], ["6.000", "Na mão!"]);
  await p.click("#jogar");
  await espera(p, "#qual", /^1 de 3$/);
  assert.match(await dica(p), /arraste na direção dele e solte/);
  await p.waitForTimeout(400);
  // torto e fraco de propósito: a primeira vez tem de dar certo
  await arrastar(p, [0.6, 0.8], [0.66, 0.5]);
  await espera(p, "#qual", /^2 de 3$/);
  assert.match(await dica(p), /desenhe um arco/);
  await p.waitForTimeout(400);
  await arrastar(p, [0.58, 0.8], [0.52, 0.45]);
  await espera(p, "#dica", /foi reto/);
  await p.waitForTimeout(2600);
  await arrastar(p, [0.58, 0.8], [0.51, 0.45], { barriga: 0.18 });
  await espera(p, "#qual", /^3 de 3$/);
  await p.waitForTimeout(400);
  await arrastar(p, [0.55, 0.8], [0.51, 0.45]);
  await espera(p, "#dica", /Bateu no marcador: passe por fora/);
  await p.waitForTimeout(2600);
  await arrastar(p, [0.58, 0.8], [0.51, 0.45], { barriga: 0.2 });
  await espera(p, "#dica", /^Agora vale/);
  await espera(p, "#dica", /^Sua vez/);
  assert.equal(await p.locator("#tabela").isVisible(), true);
  assert.deepEqual(erros, []);
  await p.context().close();
});

test("com movimento reduzido tudo já está na tela, e o jogo abre e abre de novo", async () => {
  const { p, erros } = await abrir({ reducedMotion: "reduce" });
  await p.waitForSelector("#jogar:not([hidden])", { timeout: 15000 });
  assert.equal(await p.textContent("#numero"), "6.000");
  await p.click("#jogar");
  await espera(p, "#qual", /^1 de 3$/);
  await p.click("#pular-passos");
  await espera(p, "#dica", /^Sua vez/);
  await p.click("#voltar");
  await p.waitForSelector("#jogar:not([hidden])");
  await p.click("#jogar");
  // quem já passou pelo passo a passo vai direto para a partida
  await espera(p, "#dica", /^Sua vez/);
  assert.equal(await p.locator("#qual").isHidden(), true);
  assert.deepEqual(erros, []);
  await p.context().close();
});

test("em tela de celular o dedo lança", async () => {
  const { p, erros } = await abrir({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
  await entrar(p);
  await p.waitForTimeout(500);
  const a = await p.locator("#area").boundingBox();
  const cdp = await p.context().newCDPSession(p);
  const toque = (type: string, f: number) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: a.x + a.width * (0.68 - 0.1 * f), y: a.y + a.height * (0.8 - 0.4 * f) }] });
  await toque("touchStart", 0);
  for (let i = 1; i <= 10; i++) {
    await toque("touchMove", i / 10);
    await p.waitForTimeout(18);
  }
  await toque("touchEnd", 1);
  await espera(p, "#qual", /^2 de 3$/);
  assert.deepEqual(erros, []);
  await p.context().close();
});

test("dá para jogar só com o teclado, e a instrução muda para ele", async () => {
  const { p, erros } = await abrir();
  await p.waitForFunction(() => document.querySelector("#numero")!.textContent === "1");
  await p.focus("#pular-historia");
  await p.keyboard.press("Enter");
  await p.waitForSelector("#jogar:not([hidden])", { timeout: 15000 });
  await p.focus("#jogar");
  await p.keyboard.press("Enter");
  await espera(p, "#dica", /^Setas miram/);
  await p.waitForTimeout(500);
  await p.keyboard.press("ArrowUp");
  await p.keyboard.press("Space");
  await espera(p, "#qual", /^2 de 3$/);
  assert.deepEqual(erros, []);
  await p.context().close();
});

test("cada gesto que falha tem a sua dica, em uma frase curta", async () => {
  const { p, erros } = await abrir();
  await entrar(p);
  await p.waitForTimeout(500);
  await arrastar(p, [0.56, 0.8], [0.565, 0.78], { passos: 3 });
  assert.match(await dica(p), /leve o disco mais longe/);
  await arrastar(p, [0.56, 0.8], [0.53, 0.38], { parada: 200 });
  assert.match(await dica(p), /solte com ela ainda andando/);
  await arrastar(p, [0.56, 0.8], [0.55, 0.62], { passos: 30, pausa: 30 });
  assert.match(await dica(p), /Devagar demais/);
  await arrastar(p, [0.56, 0.35], [0.56, -0.02], { parada: 250 });
  assert.match(await dica(p), /antes da borda/);
  await arrastar(p, [0.56, 0.4], [0.56, 0.8]);
  assert.match(await dica(p), /Arraste para cima/);
  // e nenhuma dessas tentativas gastou o disco
  assert.equal(await p.textContent("#qual"), "1 de 3");
  assert.deepEqual(erros, []);
  await p.context().close();
});

test("no modo de filmar, sozinho, a história emenda em dois lançamentos da pessoa em menos de 38 segundos", async () => {
  const { p, erros } = await abrir({ viewport: { width: 720, height: 900 } }, "plano&filme=1");
  const visto = await p.evaluate(async () => {
    const { flick, avancar } = window as any;
    const visto: string[] = [];
    let t = 0;
    for (; t < 50 && document.querySelector("#dica")!.textContent!.indexOf("Agora vale") < 0; t += 0.1) {
      await avancar(100);
      const agora = document.querySelector<HTMLElement>("#do-jogo")!.hidden ? `${document.querySelector("#numero")!.textContent} ${document.querySelector("#verso")!.textContent}`.trim() : `${document.querySelector("#qual")!.textContent} ${document.querySelector("#carimbo")!.textContent}`.trim();
      if (!visto.includes(agora)) visto.push(agora);
    }
    return { visto, t, estado: flick.jogo.estado };
  });
  assert.deepEqual(visto.visto, ["1", "1 Errou.", "1.000", "1.000 Errou.", "3.000", "3.000 Errou.", "6.000", "6.000 Na mão!", "1 de 3", "1 de 3 Na mão!", "3 de 3", "3 de 3 Na mão!"]);
  assert.ok(visto.t > 28 && visto.t < 38, `${visto.t.toFixed(1)} s`);
  assert.deepEqual(erros, []);
  await p.context().close();
});

test("a partida filmada vai até o fim, e o resultado sai copiado com o placar e o link", async () => {
  const { p, erros } = await abrir({ permissions: ["clipboard-read", "clipboard-write"] }, "plano&filme=1");
  const fim = await p.evaluate(async () => {
    const { flick, avancar } = window as any;
    await flick.jogar(false, 11);
    for (let k = 0; k < 200 && flick.jogo.estado !== "fim"; k++) {
      if (flick.jogo.podeLancar) await flick.lancar();
      // o gesto ensaiado dura menos que isto: chamar de novo antes do fim começaria outro
      await avancar(900);
    }
    return { estado: flick.jogo.estado, pontos: flick.jogo.pontos };
  });
  assert.equal(fim.estado, "fim");
  assert.equal(fim.pontos[0], 5, "todo gesto ensaiado tem de chegar");
  await p.click("#copiar");
  await espera(p, "#copiar", /Copiado/);
  const texto = await p.evaluate(() => navigator.clipboard.readText());
  assert.match(texto, new RegExp(`de 5 a ${fim.pontos[1]}`));
  assert.match(texto, /https:\/\/flick\.techdoug\.com/);
  assert.deepEqual(erros, []);
  await p.context().close();
});

test("os 200 discos só tocam quando a pessoa chega neles, e a segunda página abre com o treino andando", async () => {
  const { p, erros } = await abrir({}, "");
  assert.equal(await p.getAttribute("html", "data-pronto"), "plano");
  assert.equal(await p.textContent("#treino-diz"), "");
  await p.locator("#treino").scrollIntoViewIfNeeded();
  await espera(p, "#treino-diz", /^Tentativas 1 a 200/);
  await p.click('a[href="/por-dentro/"]:visible');
  await p.waitForSelector("html[data-pronto]");
  await espera(p, "#leva", /^Leva ([2-9]|\d\d)/, 20000);
  await p.waitForSelector("#desenho-rede svg");
  assert.deepEqual(erros, []);
  await p.context().close();
});

test("sem câmera, o modo experimental avisa e deixa jogar com o mouse", async () => {
  const { p } = await abrir({ permissions: [] }, "plano&camera");
  await p.waitForSelector("#jogar:not([hidden])", { timeout: 15000 });
  assert.match(await p.textContent("#jogar"), /Jogar com a câmera/);
  await p.click("#jogar");
  await espera(p, "#dica", /A câmera está bloqueada\. Dá para jogar com o mouse/);
  await p.waitForTimeout(400);
  await arrastar(p, [0.6, 0.8], [0.62, 0.45]);
  await espera(p, "#dica", /^Boa!$/);
  await p.context().close();
});

test("a câmera só entra pela segunda página, que diz quanto ela pesa", async () => {
  const { p } = await abrir();
  assert.doesNotMatch(await p.textContent("main"), /câmera/);
  const pedidos: string[] = [];
  p.on("request", (r: { url(): string }) => pedidos.push(r.url()));
  await p.goto(`${endereco}por-dentro/`);
  assert.equal(await p.locator('a[href="/?camera"]').isVisible(), true);
  assert.equal(pedidos.some((u) => u.includes("/mao/")), false);
  const pasta = new URL("../../dist/mao/", import.meta.url);
  const peso = readdirSync(pasta, { recursive: true, withFileTypes: true }).reduce((s, a) => s + (a.isFile() ? statSync(`${a.parentPath}/${a.name}`).size : 0), 0);
  assert.match(await p.textContent("#camera"), new RegExp(`uns ${Math.round(peso / 1e6)} MB`));
  await p.context().close();
});
