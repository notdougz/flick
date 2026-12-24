/** O fundo do cartaz: onde ficam o sol, a lua e os morros, em metros. Vale para o 3D e para o desenho em 2D. */

/** para que lado cai a sombra, por metro de altura */
export const SOL: [number, number] = [1.5, -0.35];
export const LUA: [number, number] = [-0.9, -0.5];

export interface Astro {
  x: number;
  y: number;
  z: number;
  tamanho: number;
}

/** O sol fica atrás da serra; a lua, menor, no alto. Em tela estreita os dois encolhem e saem de trás do título. */
export function astro(noite: boolean, aspecto: number): Astro {
  // metade do que a tela mostra lá no fundo, em metros
  const meia = 83 * aspecto;
  const emPe = aspecto < 0.9;
  if (noite) return emPe ? { x: 50, y: 27, z: -215, tamanho: 36 } : { x: Math.min(62, meia * 0.6), y: 52, z: -215, tamanho: Math.min(54, meia * 0.5) };
  return emPe ? { x: 45, y: 0, z: -215, tamanho: aspecto > 0.75 ? 88 : 66 } : { x: aspecto < 1.6 ? meia * 0.55 : 34, y: 9, z: -215, tamanho: Math.min(124, meia) };
}

/** As duas serras, da frente para trás: a que distância ficam e a altura em cada ponto. */
export const SERRAS = [
  { z: -195, altura: (x: number) => 4.5 + 3 * Math.sin(x / 31 + 4) + 1.4 * Math.sin(x / 11) },
  { z: -205, altura: (x: number) => 9 + 6 * Math.sin(x / 47 + 1) + 3 * Math.sin(x / 19) },
] as const;
export const SERRA_ATE = 330;

/**
 * O campo oficial, em metros: 100 por 37, com uma zona de pontuação de 18 em cada ponta (figura 1 das
 * regras da WFDF). Quem lança está em (0, 0), a dez metros da linha do gol.
 */
export const LADO = 18.5;
export const GOL = 10;
export const FUNDO = GOL + 18;
export const OUTRO_FUNDO = FUNDO - 100;
/** meia largura da linha pintada */
export const LINHA = 0.09;
/** os cones ficam nos cantos da zona de pontuação */
export const CONES: [x: number, y: number][] = [-LADO, LADO].flatMap((x) => [[x, GOL] as [number, number], [x, FUNDO] as [number, number]]);
