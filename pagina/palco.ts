/** O que a aula e o jogo pedem de quem desenha. Tem dois: a cena em 3D e o plano visto de cima. */
import type { Pessoa } from "./bonecos.ts";
import type { Voos } from "./faixas.ts";

export interface Olhar {
  de: [number, number, number];
  para: [number, number, number];
  /** abertura vertical, em graus */
  lente: number;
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
