/**
 * O roteiro do treino que a página faz: que levas ficam guardadas, quais o filme mostra e contra quais
 * se joga. `avaliacao/treinar.ts` segue o mesmo roteiro, então os números publicados são deste treino.
 */
import type { Licao } from "./campo.ts";

export const SEMENTE = 7;
export const LIVRE = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 26, 30, 45, 60, 80, 120, 180, 300];
export const MARCADA = [1, 2, 3, 4, 6, 8, 11, 15, 20, 30, 45, 70, 110, 180, 300, 500, 800, 1200];
export const TOTAL_DE_LEVAS = LIVRE.at(-1)! + MARCADA.at(-1)!;
/** As três adversárias, em levas da segunda lição. A última é a rede do fim do treino. */
export const ADVERSARIAS = [15, 70, 1200] as const;

/** Quantos segundos cada leva fica na tela do filme. As que não estão aqui moram só na linha do tempo. */
const NO_FILME: Record<Licao, Record<number, number>> = {
  livre: { 1: 3.6, 5: 2.6, 12: 2.5, 30: 2.5 },
  marcada: { 1: 5, 3: 3.8, 11: 3.6, 15: 4.4, 30: 4, 110: 4, 500: 3.8, 1200: 3.6 },
};
const PROVA_NO_FILME: Record<Licao, number> = { livre: 5, marcada: 7 };

export interface Passo {
  licao: Licao;
  /** leva dentro da lição, ou a última quando é prova */
  numero: number;
  prova: boolean;
  /** segundos na tela do filme, ou 0 quando o filme pula */
  filme: number;
}

export const PASSOS: Passo[] = ([["livre", LIVRE], ["marcada", MARCADA]] as const).flatMap(([licao, levas]) => [
  ...levas.map((numero) => ({ licao, numero, prova: false, filme: NO_FILME[licao][numero] ?? 0 })),
  { licao, numero: levas.at(-1)!, prova: true, filme: PROVA_NO_FILME[licao] },
]);
/** onde começa a segunda lição, na lista de cima */
export const AULA_2 = LIVRE.length + 1;
