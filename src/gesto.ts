/**
 * Do gesto para o disco. Serve para mouse, dedo na tela e mão na câmera.
 *
 * Quem chama entrega pontos com tempo. x cresce para a direita, y cresce para cima, e a unidade é o
 * lado menor da área de jogo (1 = atravessou a área). Assim o mesmo movimento vale igual no celular
 * e no computador.
 */
import type { Lancamento } from "./disco.ts";
import { LIMITES, MAO } from "./rede.ts";

export interface Ponto {
  x: number;
  y: number;
  /** milissegundos */
  t: number;
}

/**
 * Por que o gesto não virou lançamento: andou pouco, parou antes de soltar, foi lento o caminho inteiro
 * ou desceu a tela. Cada um pede uma coisa diferente de quem joga.
 */
export type Falha = "curto" | "parou" | "fraco" | "para-tras";
export type Resultado =
  | { ok: true; lancamento: Lancamento; /** velocidade da mão ao soltar */ mao: number; /** a maior velocidade do gesto */ pico: number }
  | { ok: false; motivo: Falha };

const GRAU = Math.PI / 180;
/** só o fim do gesto conta: o que veio antes era preparo */
const GESTO = 320;
const SOLTURA = 90;
const PONTOS_NA_SOLTURA = 5;
/** arrasto menor que isto, em partes da área, é toque e não gesto */
const CURTO = 0.06;
/** até onde olhar para trás para saber se a mão chegou a embalar, em ms */
const EMBALO = 1500;
/** velocidade da mão, em áreas de jogo por segundo, do lançamento mais fraco ao mais forte */
const MAO_LENTA = 0.7;
const MAO_RAPIDA = 7;

const preso = (v: number, de: number, ate: number) => Math.min(Math.max(v, de), ate);

/** O caminho de volta: que velocidade de mão daria esta força. Serve para achar o ritmo de cada pessoa. */
export const maoPara = (forca: number): number =>
  MAO_LENTA * (MAO_RAPIDA / MAO_LENTA) ** ((forca - LIMITES.forca[0]) / (LIMITES.forca[1] - LIMITES.forca[0]));

/** Velocidade por reta de mínimos quadrados: um ponto tremido não manda no resultado. */
function velocidade(ps: Ponto[], de: number, ate: number): { vx: number; vy: number } {
  const n = ate - de;
  let t = 0;
  let x = 0;
  let y = 0;
  for (let i = de; i < ate; i++) {
    t += ps[i]!.t / n;
    x += ps[i]!.x / n;
    y += ps[i]!.y / n;
  }
  let tt = 0;
  let tx = 0;
  let ty = 0;
  for (let i = de; i < ate; i++) {
    const d = ps[i]!.t - t;
    tt += d * d;
    tx += d * (ps[i]!.x - x);
    ty += d * (ps[i]!.y - y);
  }
  return tt ? { vx: (tx / tt) * 1000, vy: (ty / tt) * 1000 } : { vx: 0, vy: 0 };
}

/** Diferença entre dois ângulos, de -180 a 180 graus. */
const virada = (de: number, ate: number) => Math.atan2(Math.sin(ate - de), Math.cos(ate - de));

/** De onde começa a parte do gesto que conta. */
function inicio(ps: Ponto[], janela: number, minimo: number): number {
  const fim = ps.at(-1)!.t;
  let i = ps.length - 1;
  while (i > 0 && (fim - ps[i - 1]!.t <= janela || ps.length - i < minimo)) i--;
  return i;
}

/** O tamanho do gesto inteiro, de ponta a ponta da caixa em que ele cabe. */
function tamanho(ps: Ponto[]): number {
  const xs = ps.map((p) => p.x);
  const ys = ps.map((p) => p.y);
  return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
}

/** A maior velocidade da mão no gesto, em janelas do tamanho da soltura. */
function maiorVelocidade(ps: Ponto[]): number {
  const fim = ps.at(-1)!.t;
  let pico = 0;
  let de = 0;
  for (let i = 2; i < ps.length; i++) {
    while (ps[i]!.t - ps[de]!.t > SOLTURA && i - de > 2) de++;
    if (fim - ps[i]!.t > EMBALO) continue;
    const { vx, vy } = velocidade(ps, de, i + 1);
    pico = Math.max(pico, Math.hypot(vx, vy));
  }
  return pico;
}

/**
 * @param lado 1 é forehand de destro (sai pela direita do corpo), -1 é backhand
 * @param ritmo o quanto esta pessoa é mais rápida que a tabela; o tamanho do gesto não muda com ele
 */
export function lerGesto(pontos: Ponto[], lado: 1 | -1 = 1, ritmo = 1): Resultado {
  // aparelho que repete o mesmo instante estraga a conta da velocidade
  const ps = pontos.filter((p, i) => i === 0 || p.t > pontos[i - 1]!.t).map(({ x, y, t }) => ({ x: x / ritmo, y: y / ritmo, t }));
  // o arrasto inteiro conta: quem arrastou bastante e parou no fim não fez um gesto curto
  if (ps.length < 3 || tamanho(ps) * ritmo < CURTO) return { ok: false, motivo: "curto" };
  const g = inicio(ps, GESTO, 3);

  const s = Math.max(inicio(ps, SOLTURA, PONTOS_NA_SOLTURA), g);
  const { vx, vy } = velocidade(ps, s, ps.length);
  const v = Math.hypot(vx, vy);
  const pico = Math.max(maiorVelocidade(ps), v);
  const minima = MAO_LENTA * 0.6;
  if (v < minima) return { ok: false, motivo: pico > minima * 1.5 ? "parou" : "fraco" };
  if (vy <= 0) return { ok: false, motivo: "para-tras" };

  // mão duas vezes mais rápida não é disco duas vezes mais rápido: o braço satura
  const f = preso(Math.log(v / MAO_LENTA) / Math.log(MAO_RAPIDA / MAO_LENTA), 0, 1);
  const forca = LIMITES.forca[0] + (LIMITES.forca[1] - LIMITES.forca[0]) * f;
  const direcao = Math.atan2(vx, vy);

  // o gesto que faz curva inclina o disco, e o disco continua a curva da mão
  const quarto = Math.max(3, Math.ceil((ps.length - g) / 3));
  const saiu = velocidade(ps, g, Math.min(g + quarto, ps.length));
  const chegou = velocidade(ps, Math.max(ps.length - quarto, g), ps.length);
  const curva = virada(Math.atan2(saiu.vx, saiu.vy), Math.atan2(chegou.vx, chegou.vy));
  // tremor vira poucos graus de curva, e isso não pode inclinar nada
  const folga = 6 * GRAU;
  const limpa = Math.sign(curva) * Math.max(Math.abs(curva) - folga, 0);

  return { ok: true, mao: v, pico, lancamento: braco(forca, direcao, limpa * 0.75, lado) };
}

/** O que o braço completa sozinho: subida, nariz e giro saem da força. */
export function braco(forca: number, direcao: number, inclinacao: number, lado: 1 | -1): Lancamento {
  const f = (forca - LIMITES.forca[0]) / (LIMITES.forca[1] - LIMITES.forca[0]);
  return {
    forca,
    direcao: preso(direcao, ...LIMITES.direcao),
    // forte sai baixo, fraco precisa subir para não cair logo
    subida: (15 - 7 * f) * GRAU,
    // um pouco com a borda de fora baixa, que é o que segura o disco reto
    inclinacao: preso(inclinacao + lado * 3 * GRAU, ...LIMITES.inclinacao),
    nariz: (6 - 3 * f) * GRAU,
    giro: lado * forca * 4,
    x: lado * MAO.x,
    y: MAO.y,
    z: MAO.z,
  };
}

/**
 * Na câmera não existe soltar o botão. A mão solta quando chega na maior velocidade e começa a
 * frear: devolve em que ponto foi, ou `undefined` se ainda não foi.
 */
export function acharSoltura(ps: Ponto[]): number | undefined {
  if (ps.length < 5) return undefined;
  let pico = 0;
  let onde = -1;
  const vs: number[] = [];
  for (let i = 1; i < ps.length - 1; i++) {
    const v = velocidade(ps, i - 1, i + 2);
    vs[i] = v.vy > 0 ? Math.hypot(v.vx, v.vy) : 0;
    if (vs[i]! > pico) {
      pico = vs[i]!;
      onde = i;
    }
  }
  const agora = vs.at(-1)!;
  return pico > MAO_LENTA * 1.6 && agora < pico * 0.6 && onde < ps.length - 2 ? onde + 1 : undefined;
}
