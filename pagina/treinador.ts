/**
 * O treino deste aparelho: quem lança e aprende é o trabalhador, em outra linha, e aqui ficam guardadas as
 * levas que alguém vai mostrar e a rede de cada uma. A história da abertura, a cena dos 200 discos e o jogo
 * usam o mesmo treino. O roteiro está em `src/licoes.ts`.
 */
import { ADVERSARIAS, AULA_2, LIVRE, MARCADA, PASSOS, SEMENTE } from "../src/licoes.ts";
import { atender, type LevaPronta, type Pedido } from "../src/trabalhador.ts";
import { Treino } from "../src/treino.ts";
import { guardar, type Quadro } from "./quadro.ts";

/** acima disto por leva, em ms, o treino passaria de dois minutos: o aparelho usa as redes guardadas */
const LENTO = 80;
/** a conta só vale com tantas levas medidas, e o motor do navegador esquenta nas primeiras */
const PARA_MEDIR = 25;
const AQUECE = 8;
/** de quantas em quantas levas o trabalhador conta em que pé está */
const PEDACO = 10;

type Pedir = (p: Pedido) => Promise<LevaPronta | undefined>;
type Redes = typeof import("../dados/redes.json");

/** O treino em outra linha. Se ela não abrir ou cair, chama `cair` uma vez, e quem esperava recebe `undefined`. */
function comTrabalhador(cair: () => void): Pedir {
  const fila: ((l: LevaPronta | undefined) => void)[] = [];
  let morto = false;
  const morrer = () => {
    if (morto) return;
    morto = true;
    cair();
    for (const r of fila.splice(0)) r(undefined);
  };
  let t: Worker | undefined;
  try {
    t = new Worker(new URL("../src/trabalhador.ts", import.meta.url), { type: "module" });
    t.onmessage = ({ data }: { data: LevaPronta | undefined }) => fila.shift()?.(data);
    t.onerror = morrer;
  } catch {
    morrer();
  }
  return (p) => {
    // sem trabalhador, a conta fica nesta linha, uma de cada vez para a tela respirar
    if (morto) return new Promise((r) => setTimeout(() => r(atender(p)), 0));
    t!.postMessage(p);
    return p.tipo === "comecar" ? Promise.resolve(undefined) : new Promise((r) => fila.push(r));
  };
}

export class Treinador {
  readonly quadros: Quadro[] = [];
  /** a rede de cada leva guardada, já com o que ela aprendeu nessa leva */
  readonly pesos: ArrayLike<number>[] = [];
  /** quantas levas o aparelho já treinou, e quanto tempo de conta isso levou, em segundos */
  treinadas = 0;
  segundos = 0;
  /** o aparelho não deu conta do treino, e daqui em diante as redes são as guardadas em dados/ */
  prontas = false;
  /** chamados quando uma leva fica pronta e quando o treino anda */
  aoGuardar: () => void = () => {};
  aoAndar: () => void = () => {};
  private readonly pedir: Pedir;
  readonly naHora: boolean;
  private crua: ArrayLike<number> | undefined;

  /** @param naHora treina na linha principal, só o que for pedido: é o modo de filmar */
  constructor(naHora = false) {
    this.naHora = naHora;
    this.pedir = naHora ? (p) => Promise.resolve(atender(p)) : comTrabalhador(() => (this.prontas = true));
    if (naHora) atender({ tipo: "comecar", semente: SEMENTE });
  }

  /** A rede depois de `leva` levas de campo livre, ou `undefined` se o treino não chegou lá. Zero é a rede crua. */
  rede(leva: number): ArrayLike<number> | undefined {
    if (!leva) return (this.crua ??= new Treino(SEMENTE).pesos);
    const i = LIVRE.indexOf(leva);
    if (this.naHora) this.garantir(i);
    return this.pesos[i];
  }

  private escondidas(i: number): number {
    const p = PASSOS[i]!;
    const antes = PASSOS[i - 1];
    return p.prova ? 0 : p.numero - (antes && antes.licao === p.licao ? antes.numero : 0) - 1;
  }

  private pedidoDe(i: number, escondidas = 0): Pedido {
    const p = PASSOS[i]!;
    return p.prova ? { tipo: "prova", licao: p.licao, semente: SEMENTE + i } : { tipo: "leva", licao: p.licao, escondidas };
  }

  private anotar(i: number, l: LevaPronta, pesos: ArrayLike<number> = l.pesos): void {
    const p = PASSOS[i]!;
    this.quadros[i] = guardar(l, p.numero, p.licao, p.prova);
    this.pesos[i] = pesos;
    this.aoGuardar();
  }

  /** Só no modo de filmar: treina até a leva `i` antes de voltar. */
  garantir(i: number): void {
    for (let k = this.quadros.length; k <= i; k++) {
      const escondidas = this.escondidas(k);
      this.anotar(k, atender(this.pedidoDe(k, escondidas))!);
      if (!PASSOS[k]!.prova) this.treinadas += escondidas + 1;
    }
  }

  /** A rede da adversária `nivel`, ou `undefined` se o treino ainda não chegou nela. */
  adversaria(nivel: number): ArrayLike<number> | undefined {
    const i = AULA_2 + MARCADA.indexOf(ADVERSARIAS[nivel]!);
    if (this.naHora) this.garantir(i);
    return this.pesos[i];
  }

  /** O treino terminou neste aparelho, ou as redes guardadas já chegaram todas? */
  get treinou(): boolean {
    return this.quadros.length === PASSOS.length;
  }

  /** Quantas levas de treino faltam para a adversária `nivel` ficar pronta. */
  faltamPara(nivel: number): number {
    return Math.max(LIVRE.at(-1)! + ADVERSARIAS[nivel]! - this.treinadas, 0);
  }

  async treinar(): Promise<void> {
    if (this.naHora) return;
    void this.pedir({ tipo: "comecar", semente: SEMENTE });
    let medidas = 0;
    let gasto = 0;
    let lentas = 0;
    const cronometrar = async (p: Pedido, levas: number) => {
      const antes = performance.now();
      const l = await this.pedir(p);
      const ms = performance.now() - antes;
      this.segundos += ms / 1000;
      if (this.treinadas >= AQUECE) {
        medidas += levas;
        gasto += ms;
      }
      this.treinadas += levas;
      // duas medidas seguidas acima do limite: uma só pode ser o aparelho ocupado com outra coisa
      if (medidas >= PARA_MEDIR) {
        lentas = gasto / medidas > LENTO ? lentas + 1 : 0;
        medidas = gasto = 0;
        if (lentas > 1) this.prontas = true;
      }
      return l;
    };
    let guardadas: Redes | undefined;
    for (let i = 0; i < PASSOS.length; i++) {
      const p = PASSOS[i]!;
      for (let falta = this.escondidas(i); falta > 0 && !this.prontas; falta -= PEDACO) {
        const levas = Math.min(falta, PEDACO);
        await cronometrar({ tipo: "adiantar", licao: p.licao, levas }, levas);
        this.aoAndar();
        await this.naFrente();
      }
      let l = this.prontas ? undefined : await cronometrar(this.pedidoDe(i), p.prova ? 0 : 1);
      if (l) this.anotar(i, l);
      else {
        // a mesma leva do mesmo treino, já feita: o aparelho só lança os discos com ela
        this.prontas = true;
        guardadas ??= (await import("../dados/redes.json")).default as unknown as Redes;
        const { leva, pesos } = guardadas[p.licao].find((r) => r.leva === p.numero)!;
        void this.pedir({ tipo: "comecar", semente: SEMENTE + i, pesos, numero: leva, licao: p.licao });
        l = await this.pedir(this.pedidoDe(i));
        // se o trabalhador caiu agora, esta conta se perdeu: refaz aqui
        if (!l) {
          i--;
          continue;
        }
        this.anotar(i, l, pesos);
      }
      await this.naFrente();
    }
  }

  /** Aba escondida não treina. */
  private async naFrente(): Promise<void> {
    if (document.hidden) await new Promise<void>((r) => document.addEventListener("visibilitychange", () => r(), { once: true }));
  }
}
