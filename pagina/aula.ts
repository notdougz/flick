/**
 * A aula: que levas aparecem, em que ordem, e o que cada pessoa em campo faz enquanto os discos voam.
 *
 * Quem treina é o trabalhador, que anda na frente e guarda as levas prontas, com a rede de cada uma. Aqui
 * só se passa o filme, então voltar no tempo é mostrar de novo uma leva guardada. O roteiro está em
 * `src/licoes.ts`.
 */
import { ADVERSARIAS, AULA_2, LIVRE, MARCADA, PASSOS, SEMENTE, type Passo } from "../src/licoes.ts";
import { atender, type LevaPronta, type Pedido } from "../src/trabalhador.ts";
import type { Humor, Pessoa } from "./pose.ts";
import { guardar, type Quadro } from "./quadro.ts";
import { nivelar, type Palco } from "./palco.ts";
import { CORES } from "./tema.ts";

/** armar o braço antes de soltar, e olhar o resultado depois, em segundos do relógio do voo */
const ARMAR = 0.3;
const OLHAR = 0.75;
const OLHAR_A_PROVA = 3;
/** acima disto por leva, em ms, o treino passaria de dois minutos: o aparelho usa as redes guardadas */
const LENTO = 80;
/** a conta só vale com tantas levas medidas, e o motor do navegador esquenta nas primeiras */
const PARA_MEDIR = 25;
const AQUECE = 8;
/** de quantas em quantas levas o trabalhador conta em que pé está */
const PEDACO = 10;
/** na linha do tempo cada leva passa perto da velocidade de verdade */
const DEVAGAR = 1.25;

/** onde fica o horizonte, contado do alto da tela */
export const HORIZONTE = { deitada: 0.36, emPe: 0.32 } as const;
const DEITADA = {
  aula: nivelar([0, 6.6, 13.8], [0, -24], 40, HORIZONTE.deitada),
  prova: nivelar([0, 12.5, 25], [0, -22], 38, HORIZONTE.deitada),
  perto: nivelar([3.3, 3.5, 7.4], [-0.6, -12], 44, HORIZONTE.deitada),
  curva: nivelar([-2.2, 6.4, 12.4], [0.3, -14], 42, HORIZONTE.deitada),
};
const EM_PE = {
  aula: nivelar([0, 13, 18.5], [0, -20], 62, HORIZONTE.emPe),
  prova: nivelar([0, 19, 25], [0, -20], 60, HORIZONTE.emPe),
  perto: nivelar([2.6, 5.4, 7.6], [-0.4, -8], 62, HORIZONTE.emPe),
  curva: nivelar([-1.4, 11, 14.5], [0, -12], 62, HORIZONTE.emPe),
};

/** Na prova são 200 lugares, do mais perto ao mais longe, e só dez pessoas: elas se espalham por eles. */
const deQuem = (q: Quadro, i: number) => (q.prova ? i * 20 + 9 : i);

export const suave = (x: number) => {
  const v = Math.min(Math.max(x, 0), 1);
  return v * v * (3 - 2 * v);
};

export function sente(p: Pessoa, humor: Humor, quanto: number, lado = p.lado): void {
  p.humor = humor;
  p.quanto = quanto;
  p.lado = lado;
}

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

export class Aula {
  readonly quadros: Quadro[] = [];
  /** a rede de cada leva guardada, já com o que ela aprendeu nessa leva */
  readonly pesos: ArrayLike<number>[] = [];
  /** quantas levas o aparelho já treinou, e quanto tempo de conta isso levou, em segundos */
  treinadas = 0;
  segundos = 0;
  /** o aparelho não deu conta do treino, e daqui em diante as redes são as guardadas em dados/ */
  prontas = false;
  atual = 0;
  /** relógio do voo, em segundos; negativo enquanto o braço arma */
  agora = -ARMAR;
  tocando = true;
  /** quem mexe na linha do tempo quer ver com calma: passa todas as levas, uma por uma */
  comCalma = false;
  /** chamado quando uma leva fica pronta, quando o treino anda e quando a leva da tela muda */
  aoGuardar: () => void = () => {};
  aoAndar: () => void = () => {};
  aoMudar: () => void = () => {};
  private palco: Palco;
  private readonly pedir: Pedir;
  private readonly naHora: boolean;
  private mostrado = -1;
  private deOnde: { x: number; y: number }[] = [];
  private quadro: Quadro | undefined;

  /** @param naHora treina na linha principal, só o que for pedido: é o modo de filmar */
  constructor(palco: Palco, naHora = false) {
    this.palco = palco;
    this.naHora = naHora;
    this.pedir = naHora ? (p) => Promise.resolve(atender(p)) : comTrabalhador(() => (this.prontas = true));
    if (naHora) atender({ tipo: "comecar", semente: SEMENTE });
    this.entrarEmCampo();
  }

  /** Troca quem desenha, quando o aparelho não dá conta do 3D. */
  trocarPalco(palco: Palco): void {
    this.palco = palco;
    this.entrarEmCampo();
  }

  /** Volta com a gente da aula, que o jogo tinha tirado do campo. */
  entrarEmCampo(): void {
    const gente = this.palco.gente;
    gente.length = 0;
    const novo = (cor: number, tamanho: number, x: number, y: number): Pessoa => ({ x, y, olha: 0, humor: "esperando", quanto: 0, fase: gente.length * 1.7, cor, tamanho, lado: 1 });
    for (let i = 0; i < 12; i++) gente.push(i ? novo(i - 2 < 0 ? 1 : (i - 2) % 6, i === 1 ? 1.15 : 1.5, -20 + i * 3.4, 24 + (i % 3) * 5) : novo(3, 1.15, 0.1, -0.35));
    this.deOnde = gente.slice(2).map(({ x, y }) => ({ x, y }));
    this.mostrado = -1;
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

  ir(i: number, agora = -ARMAR): void {
    this.atual = Math.min(Math.max(i, 0), Math.max(this.quadros.length - 1, 0));
    this.agora = agora;
    this.trocar();
  }

  /** O voo desta leva já se resolveu? A prova só diz o resultado depois disso. */
  get resolveu(): boolean {
    return !!this.quadro && this.agora >= (this.quadro.chegadas.at(-1) ?? this.quadro.dura);
  }

  /** Quanto tempo o resultado fica na tela depois do voo. */
  private get olhar(): number {
    return PASSOS[this.atual]!.prova ? OLHAR_A_PROVA : OLHAR;
  }

  /** O filme chegou na ponta do treino e espera o aparelho. */
  get esperando(): boolean {
    return this.tocando && this.atual < PASSOS.length - 1 && !!this.quadro && this.agora > this.quadro.dura + this.olhar;
  }

  /** Que leva vem depois: a próxima do filme, ou a que já estiver pronta para não deixar a tela parada. */
  private get depois(): number | undefined {
    const seguinte = this.atual + 1;
    if (!this.quadros[seguinte]) return undefined;
    if (this.comCalma) return seguinte;
    const doFilme = PASSOS.findIndex((p, i) => i > this.atual && p.filme > 0);
    return this.quadros[doFilme] ? doFilme : seguinte;
  }

  /** o que a câmera mostra em cada parte da aula */
  private enquadrar(ja = false): void {
    const jeito = this.palco.largura < this.palco.altura * 0.9 ? EM_PE : DEITADA;
    const p = PASSOS[this.atual]!;
    this.palco.olhar(p.prova ? jeito.prova : p.licao === "livre" ? jeito.aula : this.atual - AULA_2 < 5 ? jeito.perto : jeito.curva, ja);
  }

  private trocar(): void {
    const q = this.quadros[this.atual];
    if (!q) return;
    const primeira = this.mostrado < 0;
    if (this.quadro && !primeira) this.deOnde = this.palco.gente.slice(2).map(({ x, y }) => ({ x, y }));
    this.quadro = q;
    this.mostrado = this.atual;
    this.palco.mostrar(q.voos);
    this.palco.ajustar(q.licao === "marcada" ? { cauda: q.prova ? 0.9 : 1, abre: 9, largura: 0.5, raio: 0.3 } : { cauda: q.prova ? 1 : 1.1, abre: 12, largura: 0.62, raio: 0.36 });
    this.palco.ventos(Array.from({ length: 10 }, (_, i) => q.cenarios[deQuem(q, i)]!));
    this.enquadrar(primeira);
    this.aoMudar();
  }

  reenquadrar(): void {
    this.enquadrar(true);
  }

  /** Anda o relógio e arruma a gente em campo. `parado` mostra só o resultado da leva. */
  avancar(dt: number, parado = false): void {
    if (this.mostrado !== this.atual) this.trocar();
    const q = this.quadro;
    if (!q) return;
    if (parado) this.agora = q.dura + 0.6;
    else if (this.tocando) {
      this.agora += dt * this.velocidade(q, PASSOS[this.atual]!);
      if (this.agora > q.dura + this.olhar) {
        const depois = this.depois;
        if (depois) return this.ir(depois);
        if (this.atual === PASSOS.length - 1 && this.agora > q.dura + 6) return this.ir(this.atual);
      }
    }
    this.arrumar(q);
    this.palco.relogio(Math.max(this.agora, 0));
  }

  /** No filme cada leva tem o seu tempo de tela; na linha do tempo, todas andam no mesmo passo. */
  private velocidade(q: Quadro, p: Passo): number {
    if (this.comCalma || !p.filme) return DEVAGAR;
    return (ARMAR + q.dura + this.olhar) / p.filme;
  }

  private arrumar(q: Quadro): void {
    const t = this.agora;
    const gente = this.palco.gente;
    const lanca = gente[0]!;
    lanca.humor = "lancando";
    lanca.lado = q.mao;
    lanca.quanto = t < 0 ? suave(1 + t / ARMAR) : 1 - suave((t - 0.5) / 0.8) * 0.85;
    const marca = gente[1]!;
    if (q.licao === "marcada") {
      const c = q.cenarios[0]!;
      marca.x = c.mx;
      marca.y = c.my;
      marca.olha = Math.PI + Math.atan2(c.mx, c.my);
      marca.tamanho = 1.15;
      sente(marca, "marcando", 1);
    } else marca.tamanho = 0;

    for (let i = 0; i < 10; i++) {
      const p = gente[i + 2]!;
      const a = deQuem(q, i);
      const c = q.cenarios[a]!;
      const de = this.deOnde[i]!;
      const anda = suave((t + ARMAR) / 1.15);
      p.x = de.x + (c.x - de.x) * anda;
      p.y = de.y + (c.y - de.y) * anda;
      const chega = q.pegou[a]!;
      const longe = Math.hypot(c.x - de.x, c.y - de.y);
      const deFrente = Math.PI + Math.atan2(c.x, c.y);
      p.tamanho = q.prova ? 1.4 : 1.5;
      if (anda < 0.97 && longe > 0.5 && t < chega) {
        p.humor = "correndo";
        p.quanto = 1;
        p.olha = Math.atan2(c.x - de.x, c.y - de.y);
      } else {
        p.olha = deFrente;
        if (t >= chega) sente(p, "feliz", suave((t - chega) / 0.25));
        else if (chega - t < 0.5) sente(p, "pegando", suave(1 - (chega - t) / 0.5), i % 2 ? 1 : -1);
        else if (t > q.dura * 0.86) sente(p, "triste", suave((t - q.dura * 0.86) / 0.4));
        else sente(p, "esperando", 1);
      }
    }
    // na prova são 200 lugares, um aro para cada
    q.cenarios.forEach((c, i) => {
      const chegou = q.prova ? q.voos.sortes[i * 4 + 1] === 1 && t >= q.voos.sortes[i * 4]! : t >= q.pegou[i]!;
      this.palco.aro(i, c.x, c.y, q.prova ? 0.75 : 1.5, chegou ? CORES.MOSTARDA : CORES.CREME);
    });
    this.palco.quantosAros(q.cenarios.length);
  }

  /** Quantos já caíram na mão, e quantos bateram em quem marca, até agora. */
  get conta(): { naMao: number; barrados: number } {
    const q = this.quadro;
    if (!q) return { naMao: 0, barrados: 0 };
    let naMao = 0;
    while (naMao < q.chegadas.length && q.chegadas[naMao]! <= this.agora) naMao++;
    let barrados = 0;
    while (barrados < q.batidas.length && q.batidas[barrados]! <= this.agora) barrados++;
    return { naMao, barrados };
  }

  get daTela(): Quadro | undefined {
    return this.quadro;
  }
}
