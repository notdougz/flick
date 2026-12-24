/**
 * A rede que lança: olha o campo e devolve como soltar o disco.
 *
 * Uma camada escondida, mais uma ligação direta da entrada para a saída. Todos os pesos ficam em
 * um vetor só, que é o que a evolução mexe. O que sai já vem dentro do que um braço faz.
 */
import type { Lancamento } from "./disco.ts";
import type { Cenario } from "./campo.ts";

export const ENTRADAS = 8;
export const ESCONDIDOS = 8;
export const SAIDAS = 7;
export const PESOS = ENTRADAS * ESCONDIDOS + (ESCONDIDOS + ENTRADAS) * SAIDAS;

const GRAU = Math.PI / 180;

/**
 * O que um braço faz. A tese da Hummel mediu 12,7 m/s e 46,5 rad/s em lançamentos comuns e 22,4 m/s
 * no esforço máximo; quem joga ultimate a sério passa um pouco disso.
 */
export const LIMITES = {
  forca: [7, 24],
  direcao: [-70 * GRAU, 70 * GRAU],
  subida: [-4 * GRAU, 32 * GRAU],
  inclinacao: [-50 * GRAU, 50 * GRAU],
  nariz: [-3 * GRAU, 14 * GRAU],
  /** giro por metro andado, rad/m. O lançamento filmado da tese deu 4,0 */
  giroPorMetro: [3.2, 4.6],
} as const;

/** a mão fica de um lado do corpo: flick de destro sai pela direita, backhand pela esquerda */
export const MAO = { x: 0.6, y: 0.3, z: 1 } as const;

const entrada = new Float64Array(ENTRADAS);
const meio = new Float64Array(ESCONDIDOS);
const saida = new Float64Array(SAIDAS);

/** O campo do jeito que a rede vê: tudo perto de -1 a 1, com o vento medido na linha do alvo. */
export function olhar(c: Cenario, para: Float64Array = entrada): Float64Array {
  const distancia = Math.hypot(c.x, c.y);
  const angulo = Math.atan2(c.x, c.y);
  const s = Math.sin(angulo);
  const k = Math.cos(angulo);
  para[0] = (distancia - 27) / 18;
  para[1] = angulo / (35 * GRAU);
  para[2] = (c.z - 1.3) / 0.6;
  para[3] = (c.ventoX * s + c.ventoY * k) / 4;
  para[4] = (c.ventoX * k - c.ventoY * s) / 4;
  para[5] = c.marcador ? 1 : 0;
  para[6] = c.marcador ? (c.mx * k - c.my * s) / 0.8 : 0;
  para[7] = 1;
  return para;
}

const faixa = ([de, ate]: readonly [number, number], v: number) => de + ((ate - de) * (Math.tanh(v) + 1)) / 2;

/** Decide o lançamento. Escreve em `l` para não criar objeto a cada disco. */
export function decidir(pesos: ArrayLike<number>, c: Cenario, l: Lancamento, de = 0): Lancamento {
  olhar(c);
  let p = de;
  for (let h = 0; h < ESCONDIDOS; h++) {
    let soma = 0;
    for (let i = 0; i < ENTRADAS; i++) soma += pesos[p++]! * entrada[i]!;
    meio[h] = Math.tanh(soma);
  }
  for (let o = 0; o < SAIDAS; o++) {
    let soma = 0;
    for (let h = 0; h < ESCONDIDOS; h++) soma += pesos[p++]! * meio[h]!;
    for (let i = 0; i < ENTRADAS; i++) soma += pesos[p++]! * entrada[i]!;
    saida[o] = soma;
  }
  l.forca = faixa(LIMITES.forca, saida[0]!);
  l.direcao = faixa(LIMITES.direcao, saida[1]!);
  l.subida = faixa(LIMITES.subida, saida[2]!);
  l.inclinacao = faixa(LIMITES.inclinacao, saida[3]!);
  l.nariz = faixa(LIMITES.nariz, saida[4]!);
  const lado = saida[6]! >= 0 ? 1 : -1;
  l.giro = lado * l.forca * faixa(LIMITES.giroPorMetro, saida[5]!);
  l.x = lado * MAO.x;
  l.y = MAO.y;
  l.z = MAO.z;
  return l;
}

export const novoLancamento = (): Lancamento => ({ forca: 0, direcao: 0, subida: 0, inclinacao: 0, nariz: 0, giro: 1, x: 0, y: 0, z: 0 });
