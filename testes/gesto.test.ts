import assert from "node:assert/strict";
import { test } from "node:test";
import { acharSoltura, lerGesto, type Ponto } from "../src/gesto.ts";
import { LIMITES } from "../src/rede.ts";
import { Sorte } from "../src/sorte.ts";

const GRAU = Math.PI / 180;

/** Gesto sintético: sai para `angulo`, vira `curva` até o fim e anda `v` áreas de jogo por segundo. */
function gesto({ v = 3, angulo = 0, curva = 0, ms = 220, hz = 60, tremor = 0, semente = 1 }): Ponto[] {
  const s = new Sorte(semente);
  const ps: Ponto[] = [{ x: 0.5, y: 0.2, t: 1000 }];
  const dt = 1000 / hz;
  for (let t = dt; t <= ms; t += dt) {
    const a = (angulo + (curva * t) / ms) * GRAU;
    const p = ps.at(-1)!;
    ps.push({ x: p.x + (v * Math.sin(a) * dt) / 1000, y: p.y + (v * Math.cos(a) * dt) / 1000, t: 1000 + t });
  }
  return ps.map((p) => ({ ...p, x: p.x + tremor * s.normal(), y: p.y + tremor * s.normal() }));
}

const lancar = (ps: Ponto[], lado: 1 | -1 = 1) => {
  const r = lerGesto(ps, lado);
  assert.ok(r.ok, JSON.stringify(r));
  return r.lancamento;
};

test("gesto reto sai reto, para onde a mão foi", () => {
  for (const angulo of [-40, -10, 0, 25]) {
    const l = lancar(gesto({ angulo }));
    assert.ok(Math.abs(l.direcao / GRAU - angulo) < 1, `${l.direcao / GRAU}`);
    assert.ok(Math.abs(l.inclinacao) < 4 * GRAU);
  }
});

test("mão mais rápida lança mais forte, sem passar do braço", () => {
  const forcas = [0.8, 1.5, 3, 5, 7, 40].map((v) => lancar(gesto({ v })).forca);
  for (let i = 1; i < forcas.length; i++) assert.ok(forcas[i]! >= forcas[i - 1]!);
  assert.ok(forcas[0]! < 9);
  assert.equal(forcas.at(-1), LIMITES.forca[1]);
});

test("a curva da mão vira a curva do disco", () => {
  const direita = lancar(gesto({ angulo: -30, curva: 60 }));
  const esquerda = lancar(gesto({ angulo: 30, curva: -60 }));
  assert.ok(direita.inclinacao > 15 * GRAU);
  assert.ok(esquerda.inclinacao < -15 * GRAU);
  assert.ok(lancar(gesto({ angulo: -180, curva: 200, v: 4 })).inclinacao <= LIMITES.inclinacao[1]);
});

test("mão tremida quase não muda o lançamento", () => {
  const limpo = lancar(gesto({}));
  for (let semente = 1; semente <= 50; semente++) {
    const l = lancar(gesto({ tremor: 0.004, semente }));
    assert.ok(Math.abs(l.forca - limpo.forca) < 2, `força ${l.forca} e ${limpo.forca}`);
    assert.ok(Math.abs(l.direcao - limpo.direcao) < 8 * GRAU, `direção ${l.direcao / GRAU}`);
    assert.ok(Math.abs(l.inclinacao - limpo.inclinacao) < 14 * GRAU, `inclinação ${l.inclinacao / GRAU}`);
  }
});

test("a mesma mão lança igual em tela de 60, 120 e câmera de 30 quadros", () => {
  const [a, b, c] = [60, 120, 30].map((hz) => lancar(gesto({ hz, angulo: 10, curva: 20 })));
  for (const l of [b!, c!]) {
    assert.ok(Math.abs(l.forca - a!.forca) < 0.5);
    assert.ok(Math.abs(l.direcao - a!.direcao) < 5 * GRAU);
  }
});

test("forehand e backhand saem de lados diferentes e giram ao contrário", () => {
  const forehand = lancar(gesto({}), 1);
  const backhand = lancar(gesto({}), -1);
  assert.equal(forehand.giro, -backhand.giro);
  assert.equal(forehand.x, -backhand.x);
});

test("o que não é lançamento não lança", () => {
  assert.deepEqual(lerGesto([]), { ok: false, motivo: "curto" });
  assert.deepEqual(lerGesto(gesto({ v: 0.1 })), { ok: false, motivo: "curto" });
  assert.deepEqual(lerGesto(gesto({ angulo: 180 })), { ok: false, motivo: "para-tras" });
  const repetido = gesto({}).flatMap((q) => [q, q]);
  assert.ok(lerGesto(repetido).ok);
});

/** o mesmo gesto, com a mão parada no fim por `ms` */
function parando(ps: Ponto[], ms: number, hz = 60): Ponto[] {
  const p = ps.at(-1)!;
  return [...ps, ...Array.from({ length: Math.ceil((ms * hz) / 1000) }, (_, i) => ({ ...p, t: p.t + ((i + 1) * 1000) / hz }))];
}

test("cada gesto que falha diz o motivo certo", () => {
  const motivo = (ps: Ponto[], ritmo = 1) => {
    const r = lerGesto(ps, 1, ritmo);
    return r.ok ? "lançou" : r.motivo;
  };
  // um toque, ou um arrasto que nem saiu do lugar
  assert.equal(motivo(gesto({ v: 1, ms: 50 })), "curto");
  // arrasto longo que parou antes de soltar: parou, e não curto, por mais que tenha esperado
  for (const espera of [120, 200, 600, 1400]) assert.equal(motivo(parando(gesto({ v: 1.7 }), espera)), "parou", `esperou ${espera} ms`);
  // o navegador só manda evento quando a mão mexe: a parada chega como um ponto só, na hora de soltar
  const solto = gesto({ v: 1.7 });
  assert.equal(motivo([...solto, { ...solto.at(-1)!, t: solto.at(-1)!.t + 200 }]), "parou");
  // foi devagar do começo ao fim
  assert.equal(motivo(gesto({ v: 0.3, ms: 900 })), "fraco");
  // quem é rápido no aquecimento não ganha um gesto "curto" por isso
  assert.equal(motivo(parando(gesto({ v: 1.7, ms: 150 }), 200), 2.6), "parou");
});

test("na câmera, acha a hora de soltar", () => {
  const ps: Ponto[] = [];
  let y = 0;
  for (let i = 0; i < 24; i++) {
    const v = 5 * Math.exp(-(((i - 14) / 4) ** 2));
    y += v / 30;
    ps.push({ x: 0.5, y, t: i * 33 });
  }
  assert.equal(acharSoltura(ps.slice(0, 13)), undefined);
  const onde = acharSoltura(ps)!;
  assert.ok(Math.abs(onde - 14) <= 1, `${onde}`);
  assert.equal(acharSoltura(ps.map((p) => ({ ...p, y: 0.5 }))), undefined);
});
