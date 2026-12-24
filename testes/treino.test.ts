import assert from "node:assert/strict";
import { test } from "node:test";
import { PONTOS_POR_TRILHA, sortear } from "../src/campo.ts";
import { medirRede } from "../src/medir.ts";
import { LIMITES, MAO, PESOS, decidir } from "../src/rede.ts";
import { Sorte } from "../src/sorte.ts";
import { atender } from "../src/trabalhador.ts";
import { ALVOS_POR_LEVA, DISCOS_POR_LEVA, Treino, alvoDoDisco } from "../src/treino.ts";
import redes from "../dados/redes.json" with { type: "json" };

test("nenhuma rede pede o que um braço não faz", () => {
  const s = new Sorte(8);
  for (let i = 0; i < 300; i++) {
    const tamanho = 10 ** s.entre(-1, 2);
    const pesos = Float64Array.from({ length: PESOS }, () => tamanho * s.normal());
    for (const c of sortear(s, 10, i % 2 ? "marcada" : "livre")) {
      const l = decidir(pesos, c);
      const dentro = (v: number, [de, ate]: readonly [number, number]) => v >= de - 1e-9 && v <= ate + 1e-9;
      assert.ok(dentro(l.forca, LIMITES.forca), `força ${l.forca}`);
      assert.ok(dentro(l.direcao, LIMITES.direcao), `direção ${l.direcao}`);
      assert.ok(dentro(l.subida, LIMITES.subida), `subida ${l.subida}`);
      assert.ok(dentro(l.inclinacao, LIMITES.inclinacao), `inclinação ${l.inclinacao}`);
      assert.ok(dentro(l.nariz, LIMITES.nariz), `nariz ${l.nariz}`);
      assert.ok(dentro(Math.abs(l.giro) / l.forca, LIMITES.giroPorMetro), `giro ${l.giro}`);
      // forehand sai pela direita girando para um lado, backhand pela esquerda girando para o outro
      assert.equal(l.x, Math.sign(l.giro) * MAO.x);
    }
  }
});

test("a leva tem 200 discos, vinte para cada pessoa", () => {
  const { cenarios, campo } = new Treino(1).leva();
  assert.equal(DISCOS_POR_LEVA, 200);
  assert.equal(campo.erro.length, 200);
  assert.equal(cenarios.length, ALVOS_POR_LEVA);
  const conta = new Array<number>(ALVOS_POR_LEVA).fill(0);
  for (let i = 0; i < DISCOS_POR_LEVA; i++) conta[alvoDoDisco(i)]!++;
  assert.deepEqual(conta, new Array(ALVOS_POR_LEVA).fill(20));
});

test("a mesma semente dá o mesmo treino, e outra semente dá outro", () => {
  const treinar = (semente: number) => {
    const t = new Treino(semente);
    for (let i = 0; i < 15; i++) t.leva(i < 10 ? "livre" : "marcada");
    return Array.from(t.pesos);
  };
  assert.deepEqual(treinar(4), treinar(4));
  assert.notDeepEqual(treinar(4), treinar(5));
});

test("em 100 levas ela aprende a achar gente que nunca viu", () => {
  const t = new Treino(2);
  t.leva();
  const comeco = medirRede(t.pesos, "livre");
  while (t.numero < 100) t.leva();
  const fim = medirRede(t.pesos, "livre");
  assert.ok(comeco.dentro < 0.1, `começou com ${comeco.dentro}`);
  assert.ok(fim.dentro > 0.75, `terminou com ${fim.dentro}`);
});

test("o que ela lança dá para pegar: chega perto de um lançamento comum, não no limite do braço", () => {
  const m = medirRede(redes.livre.at(-1)!.pesos, "livre");
  assert.ok(m.dentro > 0.95, `acerta ${m.dentro}`);
  assert.ok(m.chegada < 14, `chega a ${m.chegada} m/s`);
});

test("com alguém marcando, ela troca bater nos braços por fazer a curva", () => {
  const livre = redes.livre.at(-1)!.pesos;
  const marcada = redes.marcada.at(-1)!.pesos;
  const antes = medirRede(livre, "marcada");
  const depois = medirRede(marcada, "marcada");
  assert.ok(antes.barrados > 0.2, `antes batia em ${antes.barrados}`);
  assert.ok(depois.barrados < 0.05, `depois ainda bate em ${depois.barrados}`);
  assert.ok(depois.dentro > 0.75, `depois acerta ${depois.dentro}`);
});

test("o trabalhador devolve cópias, com as trilhas começando na mão de quem lança", () => {
  atender({ tipo: "comecar", semente: 3 });
  const a = atender({ tipo: "leva", licao: "livre" })!;
  const guardado = Array.from(a.trilhas.slice(0, 600));
  const b = atender({ tipo: "leva", licao: "livre", escondidas: 4 })!;
  assert.equal(b.numero, 6);
  assert.deepEqual(Array.from(a.trilhas.slice(0, 600)), guardado);
  for (let i = 0; i < DISCOS_POR_LEVA; i++) {
    const p = i * PONTOS_POR_TRILHA * 6;
    assert.ok(Math.abs(Math.abs(a.trilhas[p]!) - MAO.x) < 1e-6 && Math.abs(a.trilhas[p + 2]! - MAO.z) < 1e-6);
    assert.ok(a.pontos[i]! > 5 && a.pontos[i]! <= PONTOS_POR_TRILHA);
  }
});

test("quem continua de uma rede guardada com marcador não desaprende na primeira leva", () => {
  for (const guardada of redes.marcada.slice(-3)) {
    const t = new Treino(5, { pesos: guardada.pesos, numero: guardada.leva, licao: "marcada" });
    t.leva("marcada");
    assert.ok(medirRede(t.pesos, "marcada").dentro > 0.55, `leva ${guardada.leva}`);
  }
});
