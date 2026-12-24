/** Mede uma rede, ou qualquer jeito de lançar, em campos que ela nunca viu. */
import { ALCANCE, Campo, prova, type Cenario, type Licao } from "./campo.ts";
import type { Lancamento } from "./disco.ts";
import { decidir } from "./rede.ts";
import { Sorte } from "./sorte.ts";

export interface Medida {
  /** metade dos discos passa mais perto que isto, em metros */
  mediana: number;
  /** de 0 a 1: quantos passam ao alcance de quem recebe */
  dentro: number;
  barrados: number;
  /** a que velocidade a metade mais lenta passa por quem recebe, em m/s */
  chegada: number;
  /** a que velocidade a metade mais lenta sai da mão, em m/s */
  saida: number;
  /** de 0 a 1: quantos saem de forehand; o resto é backhand */
  forehand: number;
}

const SEMENTE_DA_PROVA = 20261224;
export const provas: Record<Licao, Cenario[]> = {
  livre: prova(new Sorte(SEMENTE_DA_PROVA), 1000, "livre"),
  marcada: prova(new Sorte(SEMENTE_DA_PROVA + 1), 1000, "marcada"),
};

export function medir(lancar: (c: Cenario) => Lancamento, cenarios: Cenario[]): Medida {
  const campo = new Campo(cenarios.length);
  const saida = new Float64Array(cenarios.length);
  let forehand = 0;
  cenarios.forEach((c, i) => {
    const l = lancar(c);
    saida[i] = l.forca;
    if (l.giro > 0) forehand++;
    campo.lancar(i, l, c);
  });
  campo.voar();
  const erros = campo.erro.slice().sort();
  const conta = (f: (e: number) => boolean) => erros.reduce((n, e) => n + (f(e) ? 1 : 0), 0) / erros.length;
  return {
    mediana: erros[erros.length >> 1]!,
    dentro: conta((e) => e <= ALCANCE),
    barrados: campo.barrado.reduce((a, b) => a + b, 0) / erros.length,
    chegada: campo.chegada.slice().sort()[erros.length >> 1]!,
    saida: saida.sort()[erros.length >> 1]!,
    forehand: forehand / erros.length,
  };
}

export const medirRede = (pesos: ArrayLike<number>, licao: Licao): Medida => medir((c) => decidir(pesos, c), provas[licao]);
