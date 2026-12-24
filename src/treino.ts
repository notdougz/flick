/**
 * A rede aprende em levas de 200 discos.
 *
 * Em cada leva, dez pessoas esperam em lugares diferentes. Para cada uma a rede diz como lançaria, e
 * vinte discos saem com esse lançamento mexido de propósito: dez jeitos sorteados e os dez jeitos
 * contrários. Os seis que chegam mais perto puxam a rede para o jeito deles.
 *
 * Mexer no lançamento (7 números) ensina muito mais por disco do que mexer nos pesos da rede (272),
 * que é a evolução de sempre. A comparação está em avaliacao/metodos.ts.
 */
import { Campo, sortear, type Cenario, type Licao } from "./campo.ts";
import { ENTRADAS, ESCONDIDOS, PESOS, POR_MAO, QUAL_MAO, SAIDAS, entrada, meio, novoLancamento, pensar, saida, soltar } from "./rede.ts";
import { Sorte } from "./sorte.ts";

export const DISCOS_POR_LEVA = 200;
export const ALVOS_POR_LEVA = 10;
const PARES = DISCOS_POR_LEVA / 2;
const DISCOS_POR_ALVO = DISCOS_POR_LEVA / ALVOS_POR_LEVA;
const MELHORES = 6;

/** quanto o lançamento é mexido: muito no começo, que é quando ela não sabe nada, e pouco depois */
const OUSADIA = 0.3;
const CUIDADO = 0.05;
/** tamanho do passo que os pesos dão, e em quantas levas ele cai pela metade */
const PASSO_DOS_PESOS = 0.03;
const MEIA_VIDA = 60;

/**
 * O último bit de Math.exp, log e seno muda de um navegador para outro, e o treino amplia essa diferença
 * até virar outra rede. Cortar o que se acumula em 17 bits a cada leva apaga o ruído: a mesma semente dá
 * o mesmo treino no Chrome e no Safari. São só soma e multiplicação, que todos fazem igual.
 */
const CORTE = 2 ** 36 + 1;
const cortar = (v: number): number => {
  const c = CORTE * v;
  return c - (c - v);
};

export interface Leva {
  numero: number;
  cenarios: Cenario[];
  /** o resultado dos 200 discos; é o mesmo objeto a cada leva, então copie o que for guardar */
  campo: Campo;
}

/** Volta atrás em uma decisão do treino, para medir o que ela mudou (avaliacao/furos.ts). A página não usa. */
export interface SemConserto {
  /** a nota só olha a distância, e não a velocidade de chegada */
  semPressa?: boolean;
  /** forehand e backhand dividem a mesma saída da rede */
  umaSaida?: boolean;
}

/** Os pares ficam lado a lado: 2p é o jeito sorteado, 2p + 1 é o contrário. */
export const alvoDoDisco = (i: number): number => (i >> 1) % ALVOS_POR_LEVA;

export class Treino {
  readonly pesos = new Float64Array(PESOS);
  numero = 0;
  private readonly sorte: Sorte;
  private readonly campo: Campo;
  private readonly media = new Float64Array(PESOS);
  private readonly variacao = new Float64Array(PESOS);
  private readonly puxao = new Float64Array(PESOS);
  private readonly mexida = new Float64Array(PARES * SAIDAS);
  private readonly tentativa = new Float64Array(SAIDAS);
  private readonly acerto = new Float64Array(SAIDAS);
  private readonly nota = new Float64Array(DISCOS_POR_LEVA);
  private readonly fila = new Array<number>(DISCOS_POR_ALVO);
  private readonly l = novoLancamento();
  /** leva em que a lição começou: matéria nova pede ousadia de novo */
  private desde = 0;
  private licao: Licao = "livre";
  private readonly sem: SemConserto;

  /** Com `pesos`, `numero` e `licao`, continua de uma rede guardada como se tivesse treinado até ali. */
  constructor(semente: number, { trilhas = false, pesos, numero = 0, licao = "livre", sem = {} }: { trilhas?: boolean; pesos?: ArrayLike<number>; numero?: number; licao?: Licao; sem?: SemConserto } = {}) {
    this.sem = sem;
    this.sorte = new Sorte(semente);
    this.numero = numero;
    this.licao = licao;
    this.campo = new Campo(DISCOS_POR_LEVA, trilhas);
    if (pesos) this.pesos.set(pesos);
    // a camada de dentro não pode começar em zero, senão nenhum acerto chega nela
    else for (let i = 0; i < ENTRADAS * ESCONDIDOS; i++) this.pesos[i] = 0.5 * this.sorte.normal();
  }

  /** Lança os 200 discos e aprende com eles. */
  leva(licao: Licao = "livre"): Leva {
    if (licao !== this.licao) {
      this.licao = licao;
      this.desde = this.numero;
    }
    const idade = this.numero++ - this.desde;
    const ousadia = CUIDADO + (OUSADIA - CUIDADO) * Math.exp(-idade / 10);
    const cenarios = sortear(this.sorte, ALVOS_POR_LEVA, licao);
    this.lancar(cenarios, ousadia);
    this.campo.voar();
    this.aprender(cenarios, PASSO_DOS_PESOS / (1 + idade / MEIA_VIDA));
    if (this.sem.umaSaida) this.igualar();
    return { numero: this.numero, cenarios, campo: this.campo };
  }

  private lancar(cenarios: Cenario[], ousadia: number): void {
    const { mexida, tentativa, campo, l } = this;
    for (let p = 0; p < PARES; p++) {
      const c = cenarios[p % ALVOS_POR_LEVA]!;
      pensar(this.pesos, c);
      for (let o = 0; o < SAIDAS; o++) mexida[p * SAIDAS + o] = this.sorte.normal();
      for (let lado = 0; lado < 2; lado++) {
        const quanto = lado ? -ousadia : ousadia;
        for (let o = 0; o < SAIDAS; o++) tentativa[o] = saida[o]! + quanto * mexida[p * SAIDAS + o]!;
        if (this.sem.umaSaida) tentativa.copyWithin(POR_MAO, 0, POR_MAO);
        campo.lancar(p * 2 + lado, soltar(tentativa, l), c);
      }
    }
  }

  private aprender(cenarios: Cenario[], passo: number): void {
    const { pesos, puxao, acerto, mexida, media, variacao, campo, nota } = this;
    for (let i = 0; i < DISCOS_POR_LEVA; i++) nota[i] = this.sem.semPressa ? campo.erro[i]! : campo.nota(i);
    puxao.fill(0);
    for (let t = 0; t < ALVOS_POR_LEVA; t++) {
      for (let k = 0; k < DISCOS_POR_ALVO; k++) this.fila[k] = (t + (k >> 1) * ALVOS_POR_LEVA) * 2 + (k & 1);
      this.fila.sort((a, b) => nota[a]! - nota[b]!);
      const comum = nota[this.fila[DISCOS_POR_ALVO / 2]!]!;
      // para que lado cada saída deveria ir. Só a mão que lançou aprende com o lançamento
      acerto.fill(0);
      for (let j = 0; j < MELHORES; j++) {
        const i = this.fila[j]!;
        const vantagem = Math.log((comum + 0.5) / (nota[i]! + 0.5));
        const forca = vantagem * Math.log((MELHORES + 0.5) / (j + 1)) * (i & 1 ? -1 : 1);
        const m = (i >> 1) * SAIDAS;
        const mao = campo.discos.giro[i]! > 0 || this.sem.umaSaida ? 0 : POR_MAO;
        for (let o = mao; o < mao + POR_MAO; o++) acerto[o]! += forca * mexida[m + o]!;
        acerto[QUAL_MAO]! += forca * mexida[m + QUAL_MAO]!;
      }
      // e quanto cada peso tem a ver com isso
      pensar(pesos, cenarios[t]!);
      const deSaida = ENTRADAS * ESCONDIDOS;
      let p = 0;
      for (let h = 0; h < ESCONDIDOS; h++) {
        let volta = 0;
        for (let o = 0; o < SAIDAS; o++) volta += acerto[o]! * pesos[deSaida + o * (ESCONDIDOS + ENTRADAS) + h]!;
        volta *= 1 - meio[h]! * meio[h]!;
        for (let i = 0; i < ENTRADAS; i++) puxao[p++]! += volta * entrada[i]!;
      }
      for (let o = 0; o < SAIDAS; o++) {
        for (let h = 0; h < ESCONDIDOS; h++) puxao[p++]! += acerto[o]! * meio[h]!;
        for (let i = 0; i < ENTRADAS; i++) puxao[p++]! += acerto[o]! * entrada[i]!;
      }
    }
    // Adam: cada peso anda no seu ritmo
    const k = this.numero;
    for (let i = 0; i < PESOS; i++) {
      const g = puxao[i]! / PARES;
      media[i] = cortar(0.9 * media[i]! + 0.1 * g);
      variacao[i] = cortar(0.99 * variacao[i]! + 0.01 * g * g);
      pesos[i] = cortar(pesos[i]! + (passo * (media[i]! / (1 - 0.9 ** k))) / (Math.sqrt(variacao[i]! / (1 - 0.99 ** k)) + 1e-8));
    }
  }

  /** Uma saída só para as duas mãos: o backhand fica com os pesos do forehand. */
  private igualar(): void {
    const linha = ESCONDIDOS + ENTRADAS;
    const de = ENTRADAS * ESCONDIDOS;
    this.pesos.copyWithin(de + POR_MAO * linha, de, de + POR_MAO * linha);
  }
}
