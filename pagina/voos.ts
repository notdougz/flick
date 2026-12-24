/** Os voos de uma leva, do jeito que quem desenha recebe. Fica fora do three.js para o desenho em 2D não carregar o 3D. */

export const MAXIMO = 200;

/** O que aconteceu com o disco. */
export const ERROU = 0;
export const PEGO = 1;
export const BARRADO = 2;

export interface Voos {
  quantos: number;
  /** quantos pontos cabem em cada linha de `dados` */
  passo: number;
  /** duas linhas por disco: x, y, z, 0 e depois nx, ny, nz, 0 */
  dados: Float32Array;
  /** por disco: quando acaba (s), o que aconteceu, qual listra e o último ponto */
  sortes: Float32Array;
}
