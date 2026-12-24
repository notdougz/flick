/** A abertura conta a verdade? Quatro lançamentos da rede deste treino, cada um melhor que o anterior. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { SEMENTE } from "../src/licoes.ts";
import { DISCOS_POR_LEVA, Treino } from "../src/treino.ts";

// a página tem outro tsconfig, por isso entra sem tipos
const [ondeFica, quemTreina] = ["../pagina/historia.ts", "../pagina/treinador.ts"];
const { ALVO, Historia, LEVAS, TENTATIVAS, tentar } = await import(ondeFica);
const { Treinador } = await import(quemTreina);
const treinador = new Treinador(true);
const tentativas = LEVAS.map((leva: number, i: number) => tentar(treinador.rede(leva), TENTATIVAS[i]));

test("o número de cada tentativa é a conta de lançamentos que a rede já tinha feito", () => {
  assert.deepEqual(TENTATIVAS, [1, 1000, 3000, 6000]);
  const treino = new Treino(SEMENTE);
  let feitas = 0;
  LEVAS.forEach((leva: number, i: number) => {
    for (; feitas < leva; feitas++) treino.leva();
    if (leva) assert.equal(TENTATIVAS[i], leva * DISCOS_POR_LEVA);
    const daTela = Array.from(treinador.rede(leva) as ArrayLike<number>);
    // a rede da tela é a deste treino, sem retoque
    daTela.forEach((v, k) => assert.ok(Math.abs(v - treino.pesos[k]!) < 1e-6, `leva ${leva}, peso ${k}`));
  });
});

test("as três primeiras erram, cada vez por menos, e a última chega na mão fazendo curva", () => {
  const erros = tentativas.map((t: { erro: number }) => t.erro);
  assert.deepEqual(tentativas.map((t: { naMao: boolean }) => t.naMao), [false, false, false, true], JSON.stringify(erros));
  // os metros que o comentário de historia.ts conta
  [8.0, 5.6, 1.9].forEach((m, i) => assert.ok(Math.abs(erros[i]! - m) < 0.06, `tentativa ${TENTATIVAS[i]}: ${erros[i]}`));
  assert.ok(erros[3]! < 0.5);
  // o quanto o caminho sai da reta entre a mão e quem recebe, visto de cima
  const longe = Math.hypot(ALVO.x, ALVO.y);
  const barriga = Math.max(...tentativas[3].caminho.map(([x, y]: [number, number]) => Math.abs(x * ALVO.y - y * ALVO.x) / longe));
  assert.ok(barriga > 1, `curva de ${barriga.toFixed(2)} m`);
});

const nada = () => {};
const palco = { gente: [], largura: 390, altura: 480, vestir: nada, medir: nada, olhar: nada, naTela: () => ({ x: 0, y: 0 }), mostrar: nada, relogio: nada, ajustar: nada, aro: nada, quantosAros: nada, ventos: nada, linhas: nada, desenhar: nada };

test("a história dá tempo de ler o título e cada resultado, em menos de 21 segundos, na ordem, e quem pula vai direto para o fim", () => {
  const h = new Historia(palco, (leva: number) => treinador.rede(leva));
  const versos: string[] = [];
  h.aoMudar = (v: { numero: number; resultado: string }) => versos.push(`${v.numero} ${v.resultado}`.trim());
  h.entrar();
  let t = 0;
  for (; t < 30 && !h.acabou; t += 1 / 60) h.avancar(1 / 60);
  assert.ok(t > 16 && t < 21, `${t.toFixed(1)} s`);
  const inteira = ["1", "1 errou", "1000", "1000 errou", "3000", "3000 errou", "6000", "6000 na-mao"];
  assert.deepEqual(versos, inteira);
  assert.equal(h.passadas.length, 3);
  versos.length = 0;
  h.recomecar();
  h.avancar(0.5);
  h.pular();
  h.avancar(0);
  assert.equal(versos.at(-1), "6000 na-mao");
  assert.deepEqual([h.acabou, h.passadas.length], [true, 3]);
});

test("a primeira tela tem poucas palavras, e nenhuma é do ofício", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const palcoHtml = html.slice(html.indexOf('<section class="palco"'), html.indexOf("<noscript>")).replace(/\s(data-pt|data-en)="[^"]*"/g, "");
  assert.doesNotMatch(palcoHtml, /agente|semente|rede|neural|leva\b|network|round\b|seed/i);
});
