/** O que a aula e o jogo pedem de quem desenha. Tem dois: a cena em 3D e o mesmo campo em desenho 2D. */
import type { Pessoa } from "./pose.ts";
import type { Voos } from "./voos.ts";

export interface Olhar {
  de: [number, number, number];
  para: [number, number, number];
  /** abertura vertical, em graus */
  lente: number;
}

/**
 * Câmera com o horizonte sempre na mesma altura da tela (0 é o topo), para o título ficar no céu.
 * `para` só diz a direção no chão.
 */
export function nivelar(de: [number, number, number], para: [number, number], lente: number, horizonte: number): Olhar {
  const longe = Math.hypot(para[0] - de[0], para[1] - de[2]);
  return { de, para: [para[0], de[1] - longe * (1 - 2 * horizonte) * Math.tan((lente * Math.PI) / 360), para[1]], lente };
}

export interface Lugar {
  x: number;
  y: number;
  ventoX: number;
  ventoY: number;
}

export interface Palco {
  readonly gente: Pessoa[];
  largura: number;
  altura: number;
  vestir(noite: boolean): void;
  medir(largura: number, altura: number, nitidez: number, sobe?: number): void;
  olhar(o: Olhar, ja?: boolean): void;
  naTela(x: number, y: number, z: number): { x: number; y: number };
  mostrar(voos: Voos | undefined): void;
  relogio(agora: number): void;
  ajustar(o: { cauda?: number; abre?: number; largura?: number; raio?: number }): void;
  aro(i: number, x: number, y: number, raio: number, cor: string): void;
  quantosAros(n: number): void;
  ventos(lista: Lugar[]): void;
  desenhar(tempo: number, dt: number): void;
}
