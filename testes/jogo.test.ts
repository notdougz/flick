import assert from "node:assert/strict";
import { test } from "node:test";
import { FUNDO, GOL } from "../pagina/cenario.ts";
import { ARCO, LICOES, ajudar, barrigaDe, doGesto, maoBoa, porQueErrou, quemPega, rodadas } from "../pagina/regra.ts";
import { Campo, type Cenario } from "../src/campo.ts";
import type { Ponto } from "../src/gesto.ts";
import { ADVERSARIAS } from "../src/licoes.ts";
import { Sorte } from "../src/sorte.ts";
import { ACHATA, naTela, novato, risco } from "../avaliacao/novato.ts";
import { daRede } from "../avaliacao/partidas.ts";
import redes from "../dados/redes.json" with { type: "json" };

const GRAU = Math.PI / 180;
const campo = new Campo(1, true);
function jogar(ps: Ponto[], lado: 1 | -1, c: Cenario, ritmo = 1) {
  const g = doGesto(ps, lado, ritmo, ACHATA);
  assert.ok(g.ok);
  campo.lancar(0, g.lancamento, c);
  campo.voar();
  return { ...quemPega(campo, 0, c), lancamento: g.lancamento };
}

test("arrastar reto na direção da pessoa, na velocidade certa, chega nela", () => {
  let pegou = 0;
  for (let s = 1; s <= 40; s++) {
    const c = rodadas(s)[0]!;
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

test("em toda rodada quem recebe está dentro da zona de pontuação, até onde a corrida leva", () => {
  for (let s = 1; s <= 200; s++) for (const c of rodadas(s)) assert.ok(c.y > GOL && c.y < FUNDO - 3.9 && Math.abs(c.x) < 18.5, JSON.stringify(c));
});

test("no passo a passo a ajuda faz a primeira tentativa de um iniciante torto dar certo", () => {
  const s = new Sorte(3);
  LICOES.forEach((c, k) => {
    let [sozinho, ajudado] = [0, 0];
    for (let i = 0; i < 40; i++) {
      const barriga = k ? 0.25 * Math.exp(0.35 * s.normal()) : 0.03 * s.normal();
      const g = doGesto(risco(naTela(Math.atan2(c.x, c.y)) + 0.3 * s.normal(), 2 * Math.exp(0.5 * s.normal()), barriga, s), 1, 1, ACHATA);
      assert.ok(g.ok);
      for (const folga of [0, 1]) {
        campo.lancar(0, ajudar(g.lancamento, c, folga), c);
        campo.voar();
        if (quemPega(campo, 0, c).pegou) folga ? ajudado++ : sozinho++;
      }
    }
    assert.ok(sozinho < 34 && ajudado >= 38, `passo ${k + 1}: ${sozinho} sem ajuda e ${ajudado} com ela, de 40`);
  });
});

test("a ajuda não mexe em quem já acertaria, e sem folga não mexe em ninguém", () => {
  const c = LICOES[0]!;
  const certo = jogar(risco(naTela(Math.atan2(c.x, c.y)), maoBoa(c, 1)), 1, c);
  assert.ok(certo.pegou);
  assert.equal(ajudar(certo.lancamento, c, 1), certo.lancamento);
  const torto = jogar(risco(naTela(0.6), 1.2), 1, c);
  assert.ok(!torto.pegou);
  assert.equal(ajudar(torto.lancamento, c, 0), torto.lancamento);
});

test("risco tremido não conta como arco, e arco desenhado conta", () => {
  const s = new Sorte(9);
  for (let i = 0; i < 30; i++) {
    assert.ok(Math.abs(barrigaDe(risco(0.2, 2, 0, s))) < ARCO);
    assert.ok(Math.abs(barrigaDe(risco(0.2, 2, 0.2, s))) > ARCO);
  }
});

const media = (jogos: boolean[][]) => jogos.flat().filter(Boolean).length / jogos.length;
const JOGOS = 100;

test("quem nunca jogou, com a mão tremendo, acerta perto de quatro em cinco, com a pouca ajuda da partida", () => {
  const s = new Sorte(4);
  const m = media(Array.from({ length: JOGOS }, (_, j) => novato(s)(j + 1)));
  assert.ok(m > 3.6 && m < 4.6, `${m.toFixed(2)} de 5`);
});

test("a adversária de estreia deixa um iniciante ganhar mais do que perder, e a última quase não erra", () => {
  const rede = (leva: number) => redes.marcada.find((r) => r.leva === leva)!.pesos;
  const s = new Sorte(4);
  const saldo = Array.from({ length: JOGOS }, (_, j) => {
    const eu = novato(s, j % 2 ? 1 : 0.5)(j + 1);
    return eu.filter(Boolean).length;
  });
  const estreia = daRede(rede(ADVERSARIAS[0]), JOGOS);
  const parte = (quem: (d: number) => boolean) => saldo.filter((eu, j) => quem(eu - estreia[j]!.filter(Boolean).length)).length / JOGOS;
  const [ganha, perde] = [parte((d) => d > 0), parte((d) => d < 0)];
  assert.ok(ganha > 0.4 && ganha < 0.7 && perde > 0.1 && perde < 0.35, `a pessoa ganha ${ganha} e perde ${perde}`);
  // nas duas rodadas com marcador ela já dá a volta às vezes, mas não sempre
  const volta = media(estreia.map((j) => j.slice(3))) / 2;
  assert.ok(volta > 0.4 && volta < 0.8, `dá a volta em ${volta}`);
  assert.ok(media(daRede(rede(ADVERSARIAS[1]), JOGOS)) > media(estreia) + 0.5);
  assert.ok(media(daRede(rede(ADVERSARIAS[2]), JOGOS)) > 4.6);
});

test("a dica diz a verdade: fraco é fraco, torto é torto", () => {
  const c = LICOES[0]!;
  const rumo = naTela(Math.atan2(c.x, c.y));
  const v = maoBoa(c, 1);
  const dica = (ps: Ponto[]) => {
    const p = jogar(ps, 1, c);
    assert.ok(!p.pegou, "só há o que explicar em quem errou");
    return porQueErrou(p.lancamento, c);
  };
  assert.equal(dica(risco(rumo, v * 0.5)), "devagar");
  assert.equal(dica(risco(rumo, v * 3)), "forte");
  // o forehand volta para a direita no fim do voo: para errar pela esquerda precisa sair mais torto
  assert.equal(dica(risco(naTela(Math.atan2(c.x, c.y) + 28 * GRAU), v)), "direita");
  assert.equal(dica(risco(naTela(Math.atan2(c.x, c.y) - 40 * GRAU), v)), "esquerda");
});
