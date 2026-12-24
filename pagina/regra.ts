/**
 * As regras do jogo, iguais para a pessoa e para a IA: mesmo lugar, mesmo vento, e quem recebe corre do
 * mesmo jeito atrás dos dois discos. O voo é a mesma física do treino. A mira da pessoa ganha uma ajuda
 * (`ajudar`), grande no passo a passo e pequena na partida, e a página "Como foi feito" conta isso.
 */
import { Campo, MARCADOR, PONTOS_POR_TRILHA, SEGUNDOS_POR_PONTO, sortear, type Cenario } from "../src/campo.ts";
import type { Lancamento } from "../src/disco.ts";
import { braco, lerGesto, maoPara, type Ponto, type Resultado } from "../src/gesto.ts";
import { LIMITES } from "../src/rede.ts";
import { Sorte } from "../src/sorte.ts";
import { FUNDO, GOL } from "./cenario.ts";

const GRAU = Math.PI / 180;
export const RODADAS = 5;
/** quem recebe demora a reagir, corre a esta velocidade e vai no máximo até aqui */
export const REACAO = 0.25;
export const CORRIDA = 5.5;
export const CORRE_ATE = 4;
const BRACO = 1.2;
const ALTO = 2.6;

export interface Pegada {
  pegou: boolean;
  bateu: boolean;
  /** quando a jogada se resolve, em segundos */
  quando: number;
  /** onde o disco estava nessa hora */
  x: number;
  y: number;
  /** quantos metros faltaram para dar */
  faltou: number;
}

/** Dá para chegar no disco? Olha a trilha ponto a ponto e para no primeiro em que dá. */
export function quemPega(campo: Campo, i: number, c: Cenario): Pegada {
  const t = campo.trilhas!;
  const pontos = campo.pontos[i]!;
  const de = i * PONTOS_POR_TRILHA * 6;
  const melhor: Pegada = { pegou: false, bateu: campo.barrado[i]! > 0, quando: (pontos - 1) * SEGUNDOS_POR_PONTO, x: 0, y: 0, faltou: Infinity };
  for (let p = 5; p < pontos; p++) {
    const o = de + p * 6;
    const x = t[o]!;
    const y = t[o + 1]!;
    const z = t[o + 2]!;
    if (z > ALTO) continue;
    const quando = p * SEGUNDOS_POR_PONTO;
    const corre = Math.min(CORRE_ATE, Math.max(quando - REACAO, 0) * CORRIDA);
    const faltou = Math.hypot(x - c.x, y - c.y) - BRACO - corre;
    if (faltou < melhor.faltou) Object.assign(melhor, { faltou: Math.max(faltou, 0), x, y });
    if (faltou <= 0 && !melhor.bateu) return { ...melhor, pegou: true, quando };
  }
  return melhor;
}

/**
 * Cinco jogadas: três de campo aberto e duas com marcador. Quem recebe está sempre dentro da zona de
 * pontuação, então disco na mão é ponto, como no jogo de verdade.
 */
export function rodadas(semente: number): Cenario[] {
  const sorte = new Sorte(semente);
  const sai: Cenario[] = [];
  const distancias = [14, 18, 22, 15, 19];
  for (let r = 0; r < RODADAS; r++) {
    const marcada = r >= 3;
    for (;;) {
      const c = sortear(sorte, 1, marcada ? "marcada" : "livre")[0]!;
      const d = Math.hypot(c.x, c.y);
      const a = Math.atan2(c.x, c.y);
      if (Math.abs(d - distancias[r]!) > 2 || Math.abs(a) > 20 * GRAU || c.y < GOL + 0.8 || c.y > FUNDO - CORRE_ATE) continue;
      // quem marca fica no caminho, senão não é marcação
      if (marcada && Math.abs(Math.atan2(c.mx, c.my) - a) > 12 * GRAU) continue;
      sai.push(c);
      break;
    }
  }
  return sai;
}

const lugar = (longe: number, graus: number): Cenario => ({ x: longe * Math.sin(graus * GRAU), y: longe * Math.cos(graus * GRAU), z: 1.3, ventoX: 0, ventoY: 0, marcador: false, mx: 0, my: 0 });
/** O passo a passo, um campo para cada: reto, com curva, e com alguém marcando. Perto, quase de frente e sem vento. */
export const LICOES: readonly Cenario[] = [lugar(14, 4), lugar(16, -7), { ...lugar(15, 3), marcador: true, mx: MARCADOR.distancia * Math.sin(-6 * GRAU), my: MARCADOR.distancia * Math.cos(-6 * GRAU) }];

/** Que velocidade de mão chega bem neste campo, mirando reto: o meio das forças que dão certo. */
export function maoBoa(c: Cenario, lado: 1 | -1): number {
  const forcas = Array.from({ length: 33 }, (_, i) => 7.5 + i * 0.5);
  const campo = new Campo(forcas.length, true);
  forcas.forEach((f, i) => campo.lancar(i, braco(f, Math.atan2(c.x, c.y), 0, lado), c));
  campo.voar();
  const boas = forcas.filter((_, i) => quemPega(campo, i, c).pegou);
  return maoPara(boas[Math.floor(boas.length / 2)] ?? 12);
}

/** o arco que a mão desenhou: para onde vai de ponta a ponta, e quanto a barriga dele sai da reta */
function arco(ps: Ponto[]): { rumo: number; barriga: number } {
  const fim = ps.at(-1)!;
  // o preparo desce antes de subir: o arco começa no ponto mais baixo do último segundo
  let i = ps.length - 1;
  for (let k = i; k >= 0 && fim.t - ps[k]!.t < 900; k--) if (ps[k]!.y <= ps[i]!.y) i = k;
  const de = ps[i]!;
  const dx = fim.x - de.x;
  const dy = fim.y - de.y;
  const longe = Math.hypot(dx, dy) || 1;
  let barriga = 0;
  for (let k = i; k < ps.length; k++) {
    const fora = ((ps[k]!.x - de.x) * dy - (ps[k]!.y - de.y) * dx) / longe;
    if (Math.abs(fora) > Math.abs(barriga)) barriga = fora;
  }
  return { rumo: Math.atan2(dx, dy), barriga: barriga / longe };
}

/** A partir daqui o traço é um arco, e não uma reta que tremeu. */
export const ARCO = 0.07;
export const barrigaDe = (ps: Ponto[]): number => (ps.length > 2 ? arco(ps).barriga : 0);

/** o disco sai até tanto para fora da reta, e inclina este tanto a mais para voltar */
const ABRE = 21 * GRAU;
const VOLTA = 1.4;

/**
 * Do gesto na tela para o lançamento. É só leitura da mão: daí para a frente quem manda é a física.
 *
 * `ritmo` é o quanto esta pessoa é mais rápida ou mais lenta que a tabela; sai do primeiro disco dela.
 * `achata` desfaz a perspectiva: quem arrasta em direção à pessoa na tela lança em direção a ela no campo.
 *
 * Arco desenhado é o caminho que a pessoa quer: o disco sai para o lado da barriga, inclinado para
 * voltar. A abertura e a inclinação que dão a volta no marcador saíram de uma busca com 100 campos.
 */
export function doGesto(pontos: Ponto[], lado: 1 | -1, ritmo: number, achata: number): Resultado {
  const r = lerGesto(pontos, lado, ritmo);
  if (!r.ok) return r;
  const { rumo, barriga } = arco(pontos);
  const k = preso((Math.abs(barriga) - 0.04) / 0.08, [0, 1]);
  const l = r.lancamento;
  const reto = l.direcao * (1 - k) + rumo * k;
  const abre = k * ABRE * Math.tanh(barriga / 0.13);
  const inclina = (l.inclinacao - lado * 3 * GRAU) * (1 - k) - VOLTA * abre;
  return { ...r, lancamento: braco(l.forca, Math.atan(Math.tan(preso(reto, [-80 * GRAU, 80 * GRAU])) * achata) + abre, inclina, lado) };
}

export type Motivo = "devagar" | "forte" | "esquerda" | "direita" | "inclinou" | "faltou-curva" | "vento";

const preso = (v: number, [de, ate]: readonly [number, number]) => Math.min(Math.max(v, de), ate);

/**
 * Por que errou, de verdade: refaz o mesmo lançamento mudando uma coisa por vez e fica com a menor
 * mudança que faria o disco chegar na mão.
 */
export function porQueErrou(l: Lancamento, c: Cenario): Motivo {
  const troca: { motivo: Motivo; custo: number; l: Lancamento }[] = [];
  const poe = (motivo: Motivo, custo: number, muda: Partial<Lancamento>) => troca.push({ motivo, custo, l: { ...l, ...muda } });
  for (const k of [0.08, 0.16, 0.25, 0.4, 0.6]) {
    poe("devagar", k / 0.2, { forca: preso(l.forca * (1 + k), LIMITES.forca), giro: l.giro * (1 + k) });
    poe("forte", k / 0.2, { forca: preso(l.forca * (1 - k * 0.75), LIMITES.forca), giro: l.giro * (1 - k * 0.75) });
  }
  for (const g of [4, 8, 13, 20, 30]) {
    poe("esquerda", g / 9, { direcao: l.direcao + g * GRAU });
    poe("direita", g / 9, { direcao: l.direcao - g * GRAU });
  }
  if (Math.abs(l.inclinacao) > 9 * GRAU) for (const f of [0.6, 0.3, 0]) poe("inclinou", (1 - f) * 1.1, { inclinacao: l.inclinacao * f });
  for (const g of [12, 20, 28]) for (const s of [-1, 1]) if (c.marcador) poe("faltou-curva", g / 14, { inclinacao: preso(l.inclinacao + s * g * GRAU, LIMITES.inclinacao), direcao: l.direcao - s * g * 0.8 * GRAU });
  const campo = new Campo(troca.length, true);
  troca.forEach((t, i) => campo.lancar(i, t.l, c));
  campo.voar();
  let melhor: Motivo = c.marcador ? "faltou-curva" : "vento";
  let nota = Infinity;
  troca.forEach((t, i) => {
    const p = quemPega(campo, i, c);
    const n = p.pegou ? t.custo : p.bateu ? 1000 : 20 + p.faltou * 10 + t.custo;
    if (n < nota) [nota, melhor] = [n, t.motivo];
  });
  return melhor;
}

/** o máximo que a ajuda mexe quando `folga` é 1: na mira, na força (em logaritmo) e na inclinação */
const MEXE = { mira: 34 * GRAU, forca: Math.log(1.9), inclinacao: 26 * GRAU } as const;
export const AJUDA_NA_PARTIDA = 0.06;

/**
 * A mão amiga: procura, em volta do lançamento da pessoa, o mais parecido que chega na mão. `folga` diz até
 * onde pode procurar, de 0 a 1 ou mais. Quem já acertaria sozinho fica com o próprio lançamento.
 */
export function ajudar(l: Lancamento, c: Cenario, folga: number): Lancamento {
  const um = new Campo(1, true);
  um.lancar(0, l, c);
  um.voar();
  if (!folga || quemPega(um, 0, c).pegou) return l;
  const passos = [0, -0.25, 0.25, -0.5, 0.5, -0.75, 0.75, -1, 1];
  const jeitos: { l: Lancamento; custo: number }[] = [];
  for (const m of passos)
    for (const f of passos)
      for (const i of [0, -0.5, 0.5, -1, 1]) {
        const k = Math.exp(f * folga * MEXE.forca);
        const forca = preso(l.forca * k, LIMITES.forca);
        jeitos.push({
          custo: Math.hypot(m, f, i),
          l: { ...l, forca, giro: (l.giro * forca) / l.forca, direcao: preso(l.direcao + m * folga * MEXE.mira, LIMITES.direcao), inclinacao: preso(l.inclinacao + i * folga * MEXE.inclinacao, LIMITES.inclinacao) },
        });
      }
  const campo = new Campo(jeitos.length, true);
  jeitos.forEach((j, i) => campo.lancar(i, j.l, c));
  campo.voar();
  let melhor = l;
  let nota = Infinity;
  jeitos.forEach((j, i) => {
    const p = quemPega(campo, i, c);
    if (!p.pegou || j.custo >= nota) return;
    nota = j.custo;
    melhor = j.l;
  });
  return melhor;
}
