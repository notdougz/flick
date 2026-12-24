/** O que a aula e o jogo pedem de quem desenha. Tem dois: a cena em 3D e o mesmo campo em desenho 2D. */
import type { Pessoa } from "./pose.ts";
import type { Voos } from "./voos.ts";

export interface Olhar {
  de: [number, number, number];
  para: [number, number, number];
  /** abertura vertical, em graus */
  lente: number;
  /** empurra o sol para o lado, em metros, para ele não sair da tela quando a câmera olha de lado */
  sol?: number;
}

/**
 * Câmera com o horizonte sempre na mesma altura da tela (0 é o topo), para o título ficar no céu.
 * `para` só diz a direção no chão.
 */
export function nivelar(de: [number, number, number], para: [number, number], lente: number, horizonte: number): Olhar {
  const longe = Math.hypot(para[0] - de[0], para[1] - de[2]);
  return { de, para: [para[0], de[1] - longe * (1 - 2 * horizonte) * Math.tan((lente * Math.PI) / 360), para[1]], lente };
}

/**
 * A câmera atrás de quem lança, em tela em pé: a lente mostra sempre a mesma largura de campo, da tela quase
 * quadrada à comprida, e a distância põe os pés de quem lança logo acima da faixa.
 */
export function atras(x: number, altura: number, para: [number, number], aspecto: number, horizonte: number): Olhar {
  const meia = Math.min(0.32 / aspecto, 0.62);
  return nivelar([x, altura, altura / (2 * (1 - horizonte) * meia)], para, (360 / Math.PI) * Math.atan(meia), horizonte);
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
  /** pinta as linhas do campo oficial? No treino com dez pessoas a grama fica lisa */
  linhas(sim: boolean): void;
  desenhar(tempo: number, dt: number): void;
}
