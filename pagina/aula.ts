/**
 * A cena do treino: as levas de 200 discos, uma atrás da outra, e o que cada pessoa em campo faz enquanto
 * eles voam. Quem treina é o `Treinador`; aqui só se passa o filme, então voltar no tempo é mostrar de novo
 * uma leva guardada.
 */
import { AULA_2, PASSOS, type Passo } from "../src/licoes.ts";
import { nivelar, type Palco } from "./palco.ts";
import type { Humor, Pessoa } from "./pose.ts";
import type { Quadro } from "./quadro.ts";
import { CORES } from "./tema.ts";
import type { Treinador } from "./treinador.ts";

/** armar o braço antes de soltar, e olhar o resultado depois, em segundos do relógio do voo */
const ARMAR = 0.3;
const OLHAR = 0.75;
const OLHAR_A_PROVA = 3;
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

export class Aula {
  atual = 0;
  /** relógio do voo, em segundos; negativo enquanto o braço arma */
  agora = -ARMAR;
  tocando = true;
  /** quem mexe na linha do tempo quer ver com calma: passa todas as levas, uma por uma */
  comCalma = false;
  /** chamado quando a leva da tela muda */
  aoMudar: () => void = () => {};
  readonly treinador: Treinador;
  private palco: Palco;
  /** só estas levas, em volta, cada uma com o seu tempo de tela em segundos */
  private readonly roteiro: ReadonlyMap<number, number> | undefined;
  private mostrado = -1;
  private deOnde: { x: number; y: number }[] = [];
  private quadro: Quadro | undefined;

  constructor(palco: Palco, treinador: Treinador, roteiro?: ReadonlyMap<number, number>) {
    this.palco = palco;
    this.treinador = treinador;
    this.roteiro = roteiro;
    if (roteiro) this.atual = [...roteiro.keys()][0]!;
    this.entrarEmCampo();
  }

  private get quadros(): Quadro[] {
    return this.treinador.quadros;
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

  ir(i: number, agora = -ARMAR): void {
    this.atual = this.roteiro ? i : Math.min(Math.max(i, 0), Math.max(this.quadros.length - 1, 0));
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
    if (this.roteiro) {
      const levas = [...this.roteiro.keys()];
      const i = levas[(levas.indexOf(this.atual) + 1) % levas.length]!;
      return this.quadros[i] && i;
    }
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
    this.palco.linhas(false);
    // na página principal o vento não entra na conversa
    this.palco.ventos(this.roteiro ? [] : Array.from({ length: 10 }, (_, i) => q.cenarios[deQuem(q, i)]!));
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
        if (depois !== undefined) return this.ir(depois);
        if (this.atual === PASSOS.length - 1 && this.agora > q.dura + 6) return this.ir(this.atual);
      }
    }
    this.arrumar(q);
    this.palco.relogio(Math.max(this.agora, 0));
  }

  /** No filme cada leva tem o seu tempo de tela; na linha do tempo, todas andam no mesmo passo. */
  private velocidade(q: Quadro, p: Passo): number {
    const tela = this.roteiro ? this.roteiro.get(this.atual)! : p.filme;
    if (this.comCalma || !tela) return DEVAGAR;
    return (ARMAR + q.dura + this.olhar) / tela;
  }

  private arrumar(q: Quadro): void {
    const t = this.agora;
    const gente = this.palco.gente;
    const lanca = gente[0]!;
    lanca.humor = "lancando";
    lanca.lado = q.mao;
    lanca.disco = undefined;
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
