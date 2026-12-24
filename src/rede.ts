/**
 * A rede que lança: olha o campo e devolve como soltar o disco.
 *
 * Uma camada escondida, mais uma ligação direta da entrada para a saída. Todos os pesos ficam em
 * um vetor só. O que sai já vem dentro do que um braço faz.
 *
 * Ela tem uma saída para cada mão, porque forehand e backhand são dois lançamentos diferentes. Com uma
 * saída só para os dois, o que servia para um atrapalhava o outro, e ela seguia batendo em quem marca:
 * 13% dos discos, contra 3% (avaliacao/furos.ts).
 */
import type { Lancamento } from "./disco.ts";
import type { Cenario } from "./campo.ts";

export const ENTRADAS = 8;
export const ESCONDIDOS = 8;
/** força, direção, subida, inclinação, nariz e giro */
export const POR_MAO = 6;
/** o forehand, o backhand e qual dos dois usar */
export const SAIDAS = 2 * POR_MAO + 1;
export const QUAL_MAO = SAIDAS - 1;
/** a escolha da mão nunca fica tão certa que uma mexida grande não teste a outra */
const CERTEZA = 0.3;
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

/** a mão fica de um lado do corpo: forehand de destro sai pela direita, backhand pela esquerda */
export const MAO = { x: 0.6, y: 0.3, z: 1 } as const;

/** o que passou pela rede na última conta; o treino usa para saber em que peso mexer */
export const entrada = new Float64Array(ENTRADAS);
export const meio = new Float64Array(ESCONDIDOS);
export const saida = new Float64Array(SAIDAS);

/** O campo do jeito que a rede vê: tudo perto de -1 a 1, com vento e marcador medidos na linha do alvo. */
function olhar(c: Cenario): void {
  const distancia = Math.hypot(c.x, c.y);
  const s = c.x / distancia;
  const k = c.y / distancia;
  entrada[0] = (distancia - 27) / 18;
  entrada[1] = Math.atan2(c.x, c.y) / (35 * GRAU);
  entrada[2] = (c.z - 1.3) / 0.6;
  entrada[3] = (c.ventoX * s + c.ventoY * k) / 4;
  entrada[4] = (c.ventoX * k - c.ventoY * s) / 4;
  // quem marca longe da linha é igual a ninguém marcando
  const fora = c.mx * k - c.my * s;
  const cobre = c.marcador && c.mx * s + c.my * k > 0 ? Math.exp(-((fora / 1.2) ** 2)) : 0;
  entrada[5] = cobre;
  entrada[6] = cobre * Math.tanh(2.5 * fora);
  entrada[7] = 1;
}

const faixa = ([de, ate]: readonly [number, number], v: number) => de + ((ate - de) * (Math.tanh(v) + 1)) / 2;

/** Passa o campo pela rede. O resultado fica em `saida`, ainda sem limite. */
export function pensar(pesos: ArrayLike<number>, c: Cenario): void {
  olhar(c);
  let p = 0;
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
  saida[QUAL_MAO] = CERTEZA * Math.tanh(saida[QUAL_MAO]!);
}

/** As saídas viram um lançamento que um braço consegue. Escreve em `l` para não criar objeto. */
export function soltar(o: ArrayLike<number>, l: Lancamento): Lancamento {
  const forehand = o[QUAL_MAO]! >= 0;
  const m = forehand ? 0 : POR_MAO;
  const lado = forehand ? 1 : -1;
  l.forca = faixa(LIMITES.forca, o[m]!);
  l.direcao = faixa(LIMITES.direcao, o[m + 1]!);
  l.subida = faixa(LIMITES.subida, o[m + 2]!);
  l.inclinacao = faixa(LIMITES.inclinacao, o[m + 3]!);
  l.nariz = faixa(LIMITES.nariz, o[m + 4]!);
  l.giro = lado * l.forca * faixa(LIMITES.giroPorMetro, o[m + 5]!);
  l.x = lado * MAO.x;
  l.y = MAO.y;
  l.z = MAO.z;
  return l;
}

/** O lançamento que a rede escolhe para este campo. */
export function decidir(pesos: ArrayLike<number>, c: Cenario, l = novoLancamento()): Lancamento {
  pensar(pesos, c);
  return soltar(saida, l);
}

export const novoLancamento = (): Lancamento => ({ forca: 0, direcao: 0, subida: 0, inclinacao: 0, nariz: 0, giro: 1, x: 0, y: 0, z: 0 });
