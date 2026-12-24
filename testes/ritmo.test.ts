import assert from "node:assert/strict";
import { test } from "node:test";
import { Ritmo } from "../pagina/ritmo.ts";

/** Roda `segundos` de quadros e conta quantas vezes a nitidez caiu e em que segundo o 3D foi embora. */
function rodar(quadro: (t: number) => number, segundos: number, treinaAte = 0): { baixou: number; trocou: number | undefined } {
  const r = new Ritmo();
  let niveis = 2;
  let baixou = 0;
  for (let t = 0; t < segundos * 1000; ) {
    const ms = quadro(t);
    t += ms;
    const d = r.quadro(ms, niveis > 0, t < treinaAte * 1000);
    if (d === "menos-nitidez") niveis--, baixou++;
    if (d === "troca") return { baixou, trocou: t / 1000 };
  }
  return { baixou, trocou: undefined };
}

test("aparelho a 60 ou travado em 30 quadros por segundo fica no 3D, sem perder nitidez", () => {
  assert.deepEqual(rodar(() => 16.7, 60), { baixou: 0, trocou: undefined });
  // é o iPhone em modo de economia: 33 ms por quadro, faça a página o que fizer
  assert.deepEqual(rodar(() => 33.3, 120), { baixou: 0, trocou: undefined });
});

test("engasgo solto e abertura lenta não trocam nada", () => {
  assert.deepEqual(rodar((t) => (Math.floor(t / 1000) % 3 === 0 && t % 1000 < 120 ? 120 : 17), 60), { baixou: 0, trocou: undefined });
  assert.deepEqual(rodar((t) => (t < 1400 ? 200 : 17), 30), { baixou: 0, trocou: undefined });
});

test("aparelho que não acompanha perde nitidez primeiro e só troca depois de vários segundos", () => {
  const { baixou, trocou } = rodar(() => 90, 60);
  assert.equal(baixou, 2);
  assert.ok(trocou! > 8 && trocou! < 20, `trocou em ${trocou} s`);
});

test("lentidão que é só do treino não condena o aparelho", () => {
  assert.equal(rodar((t) => (t < 25_000 ? 75 : 30), 60, 25).trocou, undefined);
});
