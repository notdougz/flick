import assert from "node:assert/strict";
import { test } from "node:test";
import { aquecimento, doGesto, maoBoa, porQueErrou, quemPega, rodadas } from "../pagina/regra.ts";
import { Campo } from "../src/campo.ts";
import type { Ponto } from "../src/gesto.ts";
import { ADVERSARIAS } from "../src/licoes.ts";
import { Sorte } from "../src/sorte.ts";
import { ACHATA, naTela, novato, risco } from "../avaliacao/novato.ts";
import { daRede } from "../avaliacao/partidas.ts";
import redes from "../dados/redes.json" with { type: "json" };

const GRAU = Math.PI / 180;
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

const media = (jogos: boolean[][]) => jogos.flat().filter(Boolean).length / jogos.length;
const JOGOS = 200;

test("quem nunca jogou, com a mão tremendo, acerta perto de três em cinco", () => {
  const s = new Sorte(4);
  const m = media(Array.from({ length: JOGOS }, (_, j) => novato(s)(j + 1)));
  assert.ok(m > 2.5 && m < 3.6, `${m.toFixed(2)} de 5`);
});

test("a adversária de estreia ganha e perde de um iniciante, e a última quase não erra", () => {
  const rede = (leva: number) => redes.marcada.find((r) => r.leva === leva)!.pesos;
  const s = new Sorte(4);
  const saldo = Array.from({ length: JOGOS }, (_, j) => {
    const eu = novato(s, j % 2 ? 1 : 0.5)(j + 1);
    return eu.filter(Boolean).length;
  });
  const estreia = daRede(rede(ADVERSARIAS[0]), JOGOS);
  const parte = (quem: (d: number) => boolean) => saldo.filter((eu, j) => quem(eu - estreia[j]!.filter(Boolean).length)).length / JOGOS;
  const [ganha, perde] = [parte((d) => d > 0), parte((d) => d < 0)];
  assert.ok(ganha > 0.25 && ganha < 0.5 && perde > 0.25 && perde < 0.5, `a pessoa ganha ${ganha} e perde ${perde}`);
  // nas duas rodadas com marcador ela já dá a volta às vezes, mas não sempre
  const volta = media(estreia.map((j) => j.slice(3))) / 2;
  assert.ok(volta > 0.4 && volta < 0.8, `dá a volta em ${volta}`);
  assert.ok(media(daRede(rede(ADVERSARIAS[1]), JOGOS)) > media(estreia) + 0.5);
  assert.ok(media(daRede(rede(ADVERSARIAS[2]), JOGOS)) > 4.6);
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
