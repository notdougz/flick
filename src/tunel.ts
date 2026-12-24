/**
 * Medidas de túnel de vento de um disco de verdade.
 *
 * Potts e Crowther (2002), do jeito que a tese de Sarah Hummel transcreve ("Frisbee Throw
 * Biomechanics", UC Davis, 2003). As medidas vão de -10 a 30 graus. Depois disso o disco vira uma
 * placa de lado no vento, e a passagem de um para o outro é minha, não é medida.
 */
const GRAU = Math.PI / 180;

type Tabela = readonly (readonly [grau: number, valor: number])[];

export const SUSTENTACAO: Tabela = [[-10, -0.225], [-3, 0], [0, 0.15], [5, 0.45], [10, 0.725], [15, 0.975], [20, 1.2], [25, 1.45], [30, 1.675]];
export const ARRASTO: Tabela = [[-10, 0.15], [-3, 0.08], [0, 0.1], [5, 0.15], [10, 0.26], [15, 0.39], [20, 0.57], [25, 0.75], [30, 0.92]];
/** momento que levanta ou abaixa o nariz. Muda de sinal em 9 graus, e é isso que faz a curva virar no fim */
export const NARIZ: Tabela = [
  [-10, -0.038], [-5, -0.022], [-3, -0.014], [0, -0.006], [3, -0.006], [6, -0.002], [9, 0], [12, 0.01], [15, 0.022], [20, 0.044], [23, 0.06], [26, 0.084], [30, 0.11],
];

/** momento de rolagem, por ângulo (colunas) e por quanto a borda gira em relação ao avanço (linhas) */
const ROLAGEM_GRAUS = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 30];
const ROLAGEM_RAZAO = [0, 0.17, 0.35, 0.69, 1.04, 2];
const ROLAGEM = [
  [-12, -12, -4, -8, -8, -8, 4, 4, 4, 8, 4, 8, -4, 0, 0, 4, 0, 0, 4, -20, -12, -30],
  [-12, -12, -16, -16, -12, -4, 4, 8, 8, 16, 4, 20, 4, 16, 20, 20, 20, 12, 12, 0, -12, -30],
  [-12, -16, -4, -28, -16, -16, -4, 4, 4, 8, 4, 8, 12, 8, 20, 28, 32, 24, 28, 4, -12, -30],
  [-56, -64, -64, -68, -64, -64, -52, -64, -28, -28, -40, -20, -40, -20, -16, 0, 0, 0, 0, -20, -48, -30],
  [-112, -132, -120, -132, -120, -112, -112, -108, -128, -104, -96, -68, -72, -76, -52, -48, -48, -28, -32, -48, -64, -30],
  [-172, -192, -180, -192, -180, -172, -172, -168, -188, -164, -136, -100, -104, -108, -84, -80, -80, -60, -48, -64, -80, -30],
];

/** Valor entre dois pontos medidos; fora da tabela, segue a reta da ponta. */
function ler(t: Tabela, grau: number): number {
  let i = 1;
  while (i < t.length - 1 && grau > t[i]![0]) i++;
  const [g0, v0] = t[i - 1]!;
  const [g1, v1] = t[i]!;
  return v0 + ((v1 - v0) * (grau - g0)) / (g1 - g0);
}

function posicao(xs: number[], x: number): [number, number] {
  const preso = Math.min(Math.max(x, xs[0]!), xs.at(-1)!);
  let i = 1;
  while (i < xs.length - 1 && preso > xs[i]!) i++;
  return [i - 1, (preso - xs[i - 1]!) / (xs[i]! - xs[i - 1]!)];
}

/** 0 enquanto vale a medida, 1 quando o disco já é uma placa */
function placa(grau: number): number {
  const x = grau >= 0 ? (grau - 34) / 18 : (-grau - 14) / 18;
  const p = Math.min(Math.max(x, 0), 1);
  return p * p * (3 - 2 * p);
}

/** a força em uma placa redonda de frente para o vento */
const DE_FRENTE = 1.17;

/** Tabelas finas, para o motor não procurar ponto a cada passo: um valor a cada meio grau, de -90 a 90. */
export const POR_GRAU = 2;
export const PONTOS = 180 * POR_GRAU + 1;
export const CL = new Float64Array(PONTOS + 1);
export const CD = new Float64Array(PONTOS + 1);
export const CM = new Float64Array(PONTOS + 1);

for (let i = 0; i <= PONTOS; i++) {
  const grau = Math.min(i / POR_GRAU - 90, 90);
  const a = grau * GRAU;
  const p = placa(grau);
  CL[i] = (1 - p) * ler(SUSTENTACAO, grau) + p * DE_FRENTE * Math.sign(a) * Math.cos(a);
  CD[i] = (1 - p) * ler(ARRASTO, grau) + p * DE_FRENTE * Math.abs(Math.sin(a));
  CM[i] = (1 - p) * ler(NARIZ, grau);
}

export const RAZOES = 41;
export const POR_RAZAO = 20;
export const ROLAGENS = 36;
/** rolagem[razao * ROLAGENS + (grau + 5)], com grau de -5 a 30 e razão de 0 a 2 */
export const CR = new Float64Array(RAZOES * ROLAGENS);
for (let r = 0; r < RAZOES; r++) {
  const [ri, rf] = posicao(ROLAGEM_RAZAO, r / POR_RAZAO);
  for (let g = 0; g < ROLAGENS; g++) {
    const [gi, gf] = posicao(ROLAGEM_GRAUS, g - 5);
    const linha = (k: number) => ROLAGEM[k]![gi]! * (1 - gf) + ROLAGEM[k]![gi + 1]! * gf;
    CR[r * ROLAGENS + g] = (linha(ri) * (1 - rf) + linha(ri + 1) * rf) * 1e-4;
  }
}
