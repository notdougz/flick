/**
 * A aula: que levas aparecem, em que ordem, e o que cada pessoa em campo faz enquanto os discos voam.
 *
 * Quem treina é o trabalhador, que anda na frente e guarda as levas prontas. Aqui só se passa o filme,
 * então voltar no tempo é mostrar de novo uma leva guardada.
 */
import type { Licao } from "../src/campo.ts";
import { atender, type LevaPronta, type Pedido } from "../src/trabalhador.ts";
import type { Humor, Pessoa } from "./bonecos.ts";
import { guardar, type Quadro } from "./quadro.ts";
import { nivelar, type Palco } from "./palco.ts";
import { CORES } from "./tema.ts";

const SEMENTE = 7;
const LIVRE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 26, 34, 45, 80, 120, 300];
const MARCADA = [1, 2, 3, 4, 6, 8, 11, 15, 20, 30, 45, 70, 110, 180, 300, 500, 800];

export interface Passo {
  licao: Licao;
  /** leva dentro da lição, ou a última quando é prova */
  numero: number;
  prova: boolean;
}

export const PASSOS: Passo[] = [
  ...LIVRE.map((numero) => ({ licao: "livre" as const, numero, prova: false })),
  { licao: "livre", numero: LIVRE.at(-1)!, prova: true },
  ...MARCADA.map((numero) => ({ licao: "marcada" as const, numero, prova: false })),
  { licao: "marcada", numero: MARCADA.at(-1)!, prova: true },
];
export const AULA_2 = LIVRE.length + 1;

/** armar o braço antes de soltar, e olhar o resultado depois, em segundos do relógio do voo */
const ARMAR = 0.3;
const OLHAR = 0.75;
/** acima disto por leva, o aparelho não dá conta do treino inteiro e pula para as redes guardadas */
const LENTO = 70;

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

function comTrabalhador(): Pedir {
  const t = new Worker(new URL("../src/trabalhador.ts", import.meta.url), { type: "module" });
  const fila: ((l: LevaPronta) => void)[] = [];
  t.onmessage = ({ data }: { data: LevaPronta }) => fila.shift()?.(data);
  return (p) => {
    t.postMessage(p);
    return p.tipo === "comecar" ? Promise.resolve(undefined) : new Promise((r) => fila.push(r));
  };
}

export class Aula {
  readonly quadros: Quadro[] = [];
  atual = 0;
  /** relógio do voo, em segundos; negativo enquanto o braço arma */
  agora = -ARMAR;
  tocando = true;
  ritmo = 1;
  /** chamado quando uma leva fica pronta e quando a leva da tela muda */
  aoGuardar: () => void = () => {};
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
    this.pedir = naHora ? (p) => Promise.resolve(atender(p)) : comTrabalhador();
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

  private pedidoDe(i: number): Pedido {
    const p = PASSOS[i]!;
    if (p.prova) return { tipo: "prova", licao: p.licao, semente: SEMENTE + i };
    const antes = PASSOS[i - 1];
    const ja = antes && antes.licao === p.licao ? antes.numero : 0;
    return { tipo: "leva", licao: p.licao, escondidas: p.numero - ja - 1 };
  }

  private anotar(i: number, l: LevaPronta): void {
    const p = PASSOS[i]!;
    this.quadros[i] = guardar(l, p.numero, p.licao, p.prova);
    this.aoGuardar();
  }

  /** Só no modo de filmar: treina até a leva `i` antes de voltar. */
  garantir(i: number): void {
    for (let k = this.quadros.length; k <= i; k++) this.anotar(k, atender(this.pedidoDe(k))!);
  }

  async treinar(): Promise<void> {
    if (this.naHora) return;
    void this.pedir({ tipo: "comecar", semente: SEMENTE });
    const comeco = performance.now();
    let redes: typeof import("../dados/redes.json") | undefined;
    for (let i = 0; i < PASSOS.length; i++) {
      const p = PASSOS[i]!;
      if (i === 10 && (performance.now() - comeco) / 10 > LENTO) redes = (await import("../dados/redes.json")).default as unknown as typeof redes;
      if (redes && !p.prova) {
        // a mais perto desta leva, já treinada, e ela segue dali
        const perto = [...redes[p.licao]].sort((a, b) => Math.abs(a.leva - p.numero) - Math.abs(b.leva - p.numero))[0]!;
        void this.pedir({ tipo: "comecar", semente: SEMENTE + i, pesos: perto.pesos, numero: p.licao === "livre" ? perto.leva : perto.leva + 40 });
      }
      const l = await this.pedir(redes && !p.prova ? { tipo: "leva", licao: p.licao } : this.pedidoDe(i));
      if (l) this.anotar(i, l);
      if (document.hidden) await new Promise<void>((r) => document.addEventListener("visibilitychange", () => r(), { once: true }));
    }
  }

  ir(i: number, agora = -ARMAR): void {
    this.atual = Math.min(Math.max(i, 0), Math.max(this.quadros.length - 1, 0));
    this.agora = agora;
    this.trocar();
  }

  get acabou(): boolean {
    return this.atual === PASSOS.length - 1 && !!this.quadro && this.agora > this.quadro.dura + OLHAR;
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
    const veloz = this.velocidade(q);
    if (parado) this.agora = q.dura + 0.6;
    else if (this.tocando) {
      this.agora += dt * veloz * this.ritmo;
      const fica = q.prova ? OLHAR + 1.6 : OLHAR;
      if (this.agora > q.dura + fica) {
        if (this.quadros[this.atual + 1]) return this.ir(this.atual + 1);
        if (this.atual === PASSOS.length - 1 && this.agora > q.dura + 4.5) return this.ir(this.atual);
      }
    }
    this.arrumar(q);
    this.palco.relogio(Math.max(this.agora, 0));
  }

  /** As primeiras devagar, para ver o erro. Depois o filme corre, e para de correr na hora da prova. */
  private velocidade(q: Quadro): number {
    if (q.prova) return 1.5;
    if (q.licao === "marcada") return this.atual - AULA_2 < 3 ? 1.15 : 2;
    return this.atual < 2 ? 1.5 : this.atual < 4 ? 2 : 2.5;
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
