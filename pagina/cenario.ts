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

/** Onde fica pintado cada número na grama, e o quanto ele gira. */
export function numeroNoChao(m: number): { x: number; z: number; gira: number } {
  const a = (m === 10 ? 47 : 40) * (Math.PI / 180);
  return { x: Math.sin(a) * (m - 2.6), z: -Math.cos(a) * (m - 2.6), gira: -a * 0.75 };
}
export const NUMEROS = [10, 20, 30, 40];
