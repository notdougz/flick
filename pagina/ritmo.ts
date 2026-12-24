/**
 * Decide quando baixar a nitidez e quando trocar a cena em 3D pelo desenho em 2D.
 *
 * Trocar é caro para quem vê, então só acontece depois de vários segundos ruins seguidos, com a nitidez
 * já no mínimo. O que não conta como aparelho fraco: a página abrindo, um engasgo solto, o treino
 * dividindo o processador e o iPhone em modo de economia, que trava tudo em 30 quadros por segundo.
 */
export type Decisao = "segue" | "menos-nitidez" | "troca";

/** cada medida olha este tanto de tela, em ms, e pelo menos estes quadros */
const JANELA = 1200;
const QUADROS = 8;
/** depois de abrir, trocar de nitidez ou voltar para a aba, espera assentar */
const ASSENTAR = 1500;
/** quadro acima disto, em ms, é engasgo ou aba escondida */
const ENGASGO = 1000;
/** acima disto a nitidez cai: 24 quadros por segundo */
const PESADO = 42;
/** acima disto, com a nitidez no mínimo, o 3D não vale a pena: 15 quadros por segundo, ou 12 durante o treino */
const RUIM = 66;
const RUIM_TREINANDO = 80;
/** acima disto baixar a nitidez não salva */
const PERDIDO = 250;
const SEGUIDAS = 3;

export class Ritmo {
  private folga = ASSENTAR;
  private quadros: number[] = [];
  private soma = 0;
  private ruins = 0;

  recomecar(): void {
    this.folga = ASSENTAR;
    this.quadros = [];
    this.soma = this.ruins = 0;
  }

  /** @param ms quanto durou o último quadro. @param daParaBaixar ainda tem nitidez para tirar? */
  quadro(ms: number, daParaBaixar: boolean, treinando: boolean): Decisao {
    if (ms > ENGASGO) return "segue";
    if (this.folga > 0) {
      this.folga -= ms;
      return "segue";
    }
    this.quadros.push(ms);
    this.soma += ms;
    if (this.soma < JANELA || this.quadros.length < QUADROS) return "segue";
    // o do meio, e não a média: dois quadros longos não condenam cem bons
    const tipico = this.quadros.sort((a, b) => a - b)[this.quadros.length >> 1]!;
    this.quadros = [];
    this.soma = 0;
    if (daParaBaixar && tipico > PESADO && tipico < PERDIDO) {
      this.recomecar();
      return "menos-nitidez";
    }
    this.ruins = tipico > (treinando ? RUIM_TREINANDO : RUIM) ? this.ruins + 1 : 0;
    if (this.ruins < SEGUIDAS) return "segue";
    this.recomecar();
    return "troca";
  }
}
