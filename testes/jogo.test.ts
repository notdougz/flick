import assert from "node:assert/strict";
import { test } from "node:test";
import { aquecimento, doGesto, maoBoa, porQueErrou, quemPega, rodadas } from "../pagina/regra.ts";
import { Campo } from "../src/campo.ts";
import type { Ponto } from "../src/gesto.ts";
import { Sorte } from "../src/sorte.ts";

const GRAU = Math.PI / 180;
const ACHATA = 0.4;
/** o quanto a perspectiva abre os ângulos na tela */
const naTela = (a: number) => Math.atan(Math.tan(a) / ACHATA);

/** Um arco na tela, de 0,5 de comprimento, que termina na velocidade pedida. `barriga` é a sobra para o lado. */
function risco(rumo: number, v: number, barriga = 0, sorte?: Sorte): Ponto[] {
  const ps: Ponto[] = [];
  let u = 0;
  for (let t = 0; u < 1; t += 14) {
    const longe = 0.5 * u;
    const lado = 0.5 * barriga * 4 * u * (1 - u);
    const treme = () => (sorte ? 0.0012 * sorte.normal() : 0);
    ps.push({ x: longe * Math.sin(rumo) + lado * Math.cos(rumo) + treme(), y: longe * Math.cos(rumo) - lado * Math.sin(rumo) + treme(), t });
    u += (v * (0.5 + 0.5 * u) * 0.014) / 0.5;
  }
  return ps;
}

const campo = new Campo(1, true);
function jogar(ps: Ponto[], lado: 1 | -1, c: ReturnType<typeof aquecimento>, ritmo = 1) {
  const g = doGesto(ps, lado, ritmo, ACHATA);
  assert.ok(g.ok);
  campo.lancar(0, g.lancamento, c);
  campo.voar();
  return { ...quemPega(campo, 0, c), lancamento: g.lancamento };
}

test("arrastar reto na direção da pessoa, na velocidade certa, chega nela", () => {
  let pegou = 0;
  for (let s = 1; s <= 40; s++) {
    const c = aquecimento(s);
    if (jogar(risco(naTela(Math.atan2(c.x, c.y)), maoBoa(c, 1)), 1, c).pegou) pegou++;
  }
  assert.ok(pegou >= 36, `${pegou} de 40`);
});

test("o arco desenhado por fora dá a volta no marcador, e o risco reto bate nele", () => {
  let arco = 0;
  let reto = 0;
  let total = 0;
  for (let s = 1; s <= 30; s++) {
    for (const c of rodadas(s).slice(3)) {
      const rumo = Math.atan2(c.x, c.y);
      const lado = Math.atan2(c.mx, c.my) < rumo ? 1 : -1;
      const v = maoBoa({ ...c, marcador: false }, lado);
      total++;
      if (jogar(risco(naTela(rumo), v * 1.1, lado * 0.25), lado, c).pegou) arco++;
      if (jogar(risco(naTela(rumo), v), lado, c).pegou) reto++;
    }
  }
  assert.ok(arco > total * 0.7, `arco: ${arco} de ${total}`);
  assert.ok(reto < total * 0.4, `reto: ${reto} de ${total}`);
});

test("quem nunca jogou, com a mão tremendo, acerta perto de dois em cinco", () => {
  const s = new Sorte(4);
  let pegou = 0;
  const jogos = 150;
  for (let j = 1; j <= jogos; j++) {
    const natural = 2 * Math.exp(0.5 * s.normal());
    const c0 = aquecimento(j);
    const g0 = doGesto(risco(naTela(Math.atan2(c0.x, c0.y)), natural, 0, s), 1, 1, ACHATA);
    const ritmo = g0.ok ? Math.min(Math.max(g0.mao / maoBoa(c0, 1), 0.45), 2.6) : 0.45;
    for (const c of rodadas(j)) {
      const rumo = Math.atan2(c.x, c.y);
      const lado = c.marcador && Math.atan2(c.mx, c.my) >= rumo ? -1 : 1;
      const v = natural * (Math.hypot(c.x, c.y) / 17) ** 0.8 * Math.exp(0.3 * s.normal());
      const barriga = c.marcador ? lado * 0.25 * Math.exp(0.35 * s.normal()) : 0.03 * s.normal();
      const ps = risco(naTela(rumo) + 11 * GRAU * s.normal(), v, barriga, s);
      if (doGesto(ps, lado, ritmo, ACHATA).ok && jogar(ps, lado, c, ritmo).pegou) pegou++;
    }
  }
  const media = pegou / jogos;
  assert.ok(media > 1.6 && media < 3.2, `${media.toFixed(2)} de 5`);
});

test("a dica diz a verdade: fraco é fraco, torto é torto", () => {
  const c = aquecimento(3);
  const rumo = naTela(Math.atan2(c.x, c.y));
  const v = maoBoa(c, 1);
  const dica = (ps: Ponto[]) => porQueErrou(jogar(ps, 1, c).lancamento, c);
  assert.equal(dica(risco(rumo, v * 0.5)), "devagar");
  assert.equal(dica(risco(rumo, v * 3)), "forte");
  assert.equal(dica(risco(naTela(Math.atan2(c.x, c.y) + 28 * GRAU), v)), "direita");
  assert.equal(dica(risco(naTela(Math.atan2(c.x, c.y) - 28 * GRAU), v)), "esquerda");
});
