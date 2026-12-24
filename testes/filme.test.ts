/** O filme do treino, na segunda página e na cena dos 200 discos, andado quadro a quadro com um palco de mentira: quando cada coisa aparece. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ADVERSARIAS, AULA_2, LIVRE, PASSOS } from "../src/licoes.ts";
import redes from "../dados/redes.json" with { type: "json" };

// a página tem outro tsconfig, por isso entra sem tipos
const [ondeFica, quemTreina] = ["../pagina/aula.ts", "../pagina/treinador.ts"];
const { Aula } = await import(ondeFica);
const { Treinador } = await import(quemTreina);

const nada = () => {};
const palco = { gente: [], largura: 1366, altura: 620, vestir: nada, medir: nada, olhar: nada, naTela: () => ({ x: 0, y: 0 }), mostrar: nada, relogio: nada, ajustar: nada, aro: nada, quantosAros: nada, ventos: nada, linhas: nada, desenhar: nada };
const treinador = new Treinador(true);
treinador.garantir(PASSOS.length - 1);
const aula = new Aula(palco, treinador);

test("em 15 segundos o filme mostra a leva perdida, a melhora e o resultado da primeira prova", () => {
  const visto: { i: number; de: number; placar: number }[] = [];
  let provada = 0;
  let fim = 0;
  aula.ir(0);
  const dt = 1 / 60;
  for (let t = 0; t < 120 && !fim; t += dt) {
    aula.avancar(dt);
    // com tudo treinado, ninguém pode dizer que o aparelho está atrasado por cima do resultado
    assert.ok(!aula.esperando, `esperando em ${t.toFixed(1)} s`);
    if (visto.at(-1)?.i !== aula.atual) visto.push({ i: aula.atual, de: t, placar: treinador.quadros[aula.atual].naMao });
    if (PASSOS[aula.atual]!.prova && aula.resolveu) {
      if (aula.atual < AULA_2) provada ||= t;
      else fim = t;
    }
  }
  const livres = visto.filter((v) => v.i < AULA_2);
  assert.ok(livres[0]!.placar <= 5, `a primeira leva acertou ${livres[0]!.placar}`);
  // cada leva que o filme mostra é claramente melhor que a de antes
  for (let k = 1; k < livres.length; k++) assert.ok(livres[k]!.placar > livres[k - 1]!.placar * 1.3 + 3, JSON.stringify(livres));
  // é o número que o README conta
  assert.match(readFileSync(new URL("../README.md", import.meta.url), "utf8"), new RegExp(`${livres.at(-1)!.placar} de 200`));
  assert.ok(provada > 8 && provada < 15, `a primeira prova terminou em ${provada.toFixed(1)} s`);
  assert.ok(fim > 45 && fim < 62, `o filme terminou em ${fim.toFixed(1)} s`);
});

test("quem mexe na linha do tempo vê todas as levas, uma por uma e mais devagar", () => {
  aula.comCalma = true;
  aula.ir(0);
  const vistas = new Set<number>();
  for (let t = 0; t < 60; t += 1 / 30) {
    aula.avancar(1 / 30);
    vistas.add(aula.atual);
  }
  aula.comCalma = false;
  assert.deepEqual([...vistas], Array.from({ length: vistas.size }, (_, i) => i));
  assert.ok(vistas.size > 10);
});

test("na página principal a cena passa só as levas do roteiro, em volta, no tempo de cada uma", () => {
  const levas = [1, 5, 30];
  const cena = new Aula(palco, treinador, new Map(levas.map((l) => [LIVRE.indexOf(l), 3])));
  const vistas: number[] = [];
  let t = 0;
  for (; vistas.length < 5 && t < 60; t += 1 / 60) {
    cena.avancar(1 / 60);
    if (vistas.at(-1) !== PASSOS[cena.atual]!.numero) vistas.push(PASSOS[cena.atual]!.numero);
  }
  assert.deepEqual(vistas, [1, 5, 30, 1, 5]);
  assert.ok(Math.abs(t - 12) < 0.5, `quatro levas em ${t.toFixed(1)} s`);
});

test("as adversárias saem deste treino, e as redes guardadas são exatamente as dele", () => {
  ADVERSARIAS.forEach((leva, nivel) => {
    const guardada = redes.marcada.find((r) => r.leva === leva)!.pesos;
    const daTela = Array.from(treinador.adversaria(nivel) as ArrayLike<number>);
    assert.equal(daTela.length, guardada.length);
    daTela.forEach((v, i) => assert.ok(Math.abs(v - guardada[i]!) < 1e-4, `nível ${nivel}, peso ${i}: ${v} e ${guardada[i]}`));
  });
});
