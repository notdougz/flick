import assert from "node:assert/strict";
import { test } from "node:test";
import { ALCANCE, Campo, MARCADOR, prova, sortear, type Cenario } from "../src/campo.ts";
import type { Lancamento } from "../src/disco.ts";
import { Sorte } from "../src/sorte.ts";

const GRAU = Math.PI / 180;
const reto: Lancamento = { forca: 18, direcao: 0, subida: 6 * GRAU, inclinacao: -5 * GRAU, nariz: 4 * GRAU, giro: -72, x: 0, y: 0.3, z: 1 };
const campo: Cenario = { x: 0, y: 25, z: 1.3, ventoX: 0, ventoY: 0, marcador: false, mx: 0, my: MARCADOR.distancia };

function lancar(l: Partial<Lancamento>, c: Partial<Cenario>) {
  const v = new Campo(1, true);
  v.lancar(0, { ...reto, ...l }, { ...campo, ...c });
  v.voar();
  return v;
}

test("mede quão perto passou, não onde caiu", () => {
  const v = lancar({}, {});
  assert.ok(v.discos.y[0]! > 30, "caiu bem depois");
  assert.ok(v.erro[0]! < 2.5, `${v.erro[0]}`);
  assert.ok(v.quando[0]! > 1 && v.quando[0]! < 2.5);
  assert.ok(v.chegada[0]! > 5 && v.chegada[0]! < 18);
});

test("o disco não atravessa quem marca, mas passa do lado e por cima", () => {
  assert.equal(lancar({}, { marcador: true }).barrado[0], 1);
  assert.equal(lancar({}, { marcador: false }).barrado[0], 0);
  assert.equal(lancar({ direcao: 30 * GRAU }, { marcador: true }).barrado[0], 0);
  assert.equal(lancar({ subida: 40 * GRAU }, { marcador: true }).barrado[0], 0);
  assert.ok(lancar({}, { marcador: true }).discos.y[0]! < 3.2, "para em cima do marcador");
});

test("a trilha começa na mão e termina no chão", () => {
  const v = lancar({}, {});
  const n = v.pontos[0]!;
  const t = v.trilhas!;
  assert.ok(n > 20 && n < 256);
  assert.deepEqual([...t.slice(0, 3)].map((x) => Math.round(x * 10)), [0, 3, 10]);
  assert.ok(t[(n - 1) * 6 + 2]! < 0.15);
  for (let i = 0; i < n; i++) assert.ok(Math.abs(Math.hypot(t[i * 6 + 3]!, t[i * 6 + 4]!, t[i * 6 + 5]!) - 1) < 1e-5);
});

test("o sorteio se repete com a mesma semente e espalha os alvos", () => {
  assert.deepEqual(sortear(new Sorte(7), 10, "marcada"), sortear(new Sorte(7), 10, "marcada"));
  const distancias = sortear(new Sorte(7), 10, "livre").map((c) => Math.hypot(c.x, c.y));
  distancias.forEach((d, i) => assert.ok(d >= 10 + 3.4 * i && d <= 10 + 3.4 * (i + 1)));
  const um = new Set(sortear(new Sorte(7), 10, "marcada").map((c) => c.mx));
  assert.equal(um.size, 1, "numa leva, quem marca é um só");
  assert.ok(new Set(prova(new Sorte(7), 50, "marcada").map((c) => c.mx)).size > 40, "na prova, cada campo tem o seu");
  assert.equal(ALCANCE, 1.5);
});

test("acertar com um míssil vale menos do que acertar com um disco que se pega", () => {
  const missil = lancar({ forca: 24, giro: -96 }, { y: 12 });
  const comum = lancar({ forca: 13, giro: -52 }, { y: 12 });
  assert.ok(missil.nota(0) > missil.erro[0]! + 1, `chegou a ${missil.chegada[0]} m/s`);
  assert.equal(comum.nota(0), comum.erro[0]);
});
