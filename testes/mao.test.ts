import assert from "node:assert/strict";
import { test } from "node:test";
import { lerGesto, type Ponto } from "../src/gesto.ts";
import { abertura, ABRIU, FECHOU, palma, Pega, type Junta } from "../src/mao.ts";

/** Uma mão inventada, de 21 pontos, com o pulso embaixo. `aberta` vai de 0 (punho) a 1 (dedos esticados). */
function mao(x: number, y: number, aberta: number, palmo = 0.18): Junta[] {
  const js: Junta[] = [{ x, y: y - palmo / 2 }];
  for (let k = 1; k <= 4; k++) js.push({ x: x - palmo * (0.3 + 0.12 * k), y: y - palmo * 0.4 + palmo * 0.2 * k * (0.3 + 0.7 * aberta) });
  for (let dedo = 0; dedo < 4; dedo++) {
    const dx = palmo * (-0.35 + 0.23 * dedo);
    // esticado, cada osso continua para cima; dobrado, a ponta volta para perto da palma
    for (const [esticado, dobrado] of [[0.5, 0.5], [0.9, 0.7], [1.2, 0.45], [1.45, 0.25]] as const) js.push({ x: x + dx, y: y + palmo * (dobrado + (esticado - dobrado) * aberta) });
  }
  return js;
}

/** Uma cena da câmera a 30 imagens por segundo: devolve os gestos que saíram e em que instante. */
function passar(pega: Pega, cena: (t: number) => Junta[] | undefined, ate: number, hz = 30): { gesto: Ponto[]; t: number }[] {
  const saiu: { gesto: Ponto[]; t: number }[] = [];
  for (let t = 0; t <= ate; t += 1000 / hz) {
    const gesto = pega.ver(cena(t), t);
    if (gesto) saiu.push({ gesto, t });
  }
  return saiu;
}

/** aberta, fecha em 500, puxa de 900 a 1300, joga em 1400 em `ms` e abre no fim */
const lancamento = (ms: number, abre = true, some = false) => (t: number) => {
  if (t < 500) return mao(0.7, 0.45, 1);
  if (t < 900) return mao(0.7, 0.45, 0);
  if (t < 1400) return mao(0.7, 0.45 - 0.15 * Math.min((t - 900) / 400, 1), 0);
  const k = Math.min((t - 1400) / ms, 1);
  if (some && k > 0.35) return undefined;
  return mao(0.7, 0.3 + 0.5 * (0.5 - 0.5 * Math.cos(Math.PI * k)), abre && k > 0.7 ? 1 : 0);
};

test("aberta e fechada ficam longe uma da outra, perto ou longe da câmera", () => {
  for (const palmo of [0.06, 0.18, 0.4]) {
    assert.ok(abertura(mao(0.6, 0.5, 1, palmo)) > ABRIU + 0.15);
    assert.ok(abertura(mao(0.6, 0.5, 0, palmo)) < FECHOU - 0.15);
  }
  assert.ok(Math.abs(palma(mao(0.6, 0.5, 1)).y - palma(mao(0.6, 0.5, 0)).y) < 0.01);
});

test("mostra, fecha, puxa e joga: cada passo aparece na ordem e o gesto vira lançamento para a frente", () => {
  const pega = new Pega();
  const fases: string[] = [];
  const cena = lancamento(300);
  const [saiu, ...resto] = passar(pega, (t) => {
    if (fases.at(-1) !== pega.fase) fases.push(pega.fase);
    return cena(t);
  }, 1750);
  assert.deepEqual(fases.slice(0, 4), ["procurando", "aberta", "segurando", "puxou"]);
  assert.equal(resto.length, 0);
  assert.ok(saiu!.t > 1500 && saiu!.t < 1700, `saiu em ${saiu!.t}`);
  const r = lerGesto(saiu!.gesto);
  assert.ok(r.ok && Math.abs(r.lancamento.direcao) < 0.1, JSON.stringify(r));
});

test("solta também quando a pessoa esquece de abrir a mão, e quando a mão rápida some da imagem", () => {
  assert.equal(passar(new Pega(), lancamento(300, false), 2000).length, 1);
  assert.equal(passar(new Pega(), lancamento(250, true, true), 2000).length, 1);
  // aparelho lento, com 15 imagens por segundo
  assert.equal(passar(new Pega(), lancamento(300), 2000, 15).length, 1);
});

test("abrir a mão sem jogar devolve o disco, e dá para pegar de novo", () => {
  const pega = new Pega();
  const cena = (t: number) => mao(0.7, 0.45, (t > 500 && t < 1000) || t > 1500 ? 0 : 1);
  assert.equal(passar(pega, cena, 1200).length, 0);
  assert.equal(pega.fase, "aberta");
  pega.esquecer();
  passar(pega, cena, 2000);
  assert.equal(pega.comDisco, true);
});

test("uma leitura errada no meio não pega nem derruba o disco", () => {
  const pega = new Pega();
  passar(pega, (t) => mao(0.7, 0.45, t > 400 && t < 420 ? 0 : 1), 800);
  assert.equal(pega.comDisco, false);
  passar(pega, () => mao(0.7, 0.45, 0), 400);
  // a mão sumiu por três imagens, parada: o disco continua nela
  passar(pega, (t) => (t < 90 ? undefined : mao(0.7, 0.45, 0)), 200);
  assert.equal(pega.comDisco, true);
});
