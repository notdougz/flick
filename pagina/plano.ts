/** O mesmo campo visto de cima, em desenho 2D: para aparelho sem WebGL. */
import { SEGUNDOS_POR_PONTO } from "../src/campo.ts";
import type { Pessoa } from "./bonecos.ts";
import { BARRADO, PEGO, type Voos } from "./faixas.ts";
import type { Lugar, Olhar, Palco } from "./palco.ts";
import { CABELOS, CORES, DIA, LISTRAS, NOITE, type Tema } from "./tema.ts";

const CAMISAS = [CORES.LARANJA, CORES.CREME, CORES.MOSTARDA, CORES.VERMELHO, CORES.CREME, CORES.MAR];

export class Plano implements Palco {
  readonly gente: Pessoa[] = [];
  largura = 1;
  altura = 1;
  private readonly g: CanvasRenderingContext2D;
  private readonly tela: HTMLCanvasElement;
  private tema: Tema = DIA;
  private voos: Voos | undefined;
  private agora = 0;
  private cauda = 1.1;
  private sobe = 0;
  private nitidez = 1;
  private giro = 0;
  private alcance = 46;
  private aros: { x: number; y: number; raio: number; cor: string }[] = [];
  private mastros: Lugar[] = [];

  constructor(tela: HTMLCanvasElement) {
    this.tela = tela;
    this.g = tela.getContext("2d")!;
  }

  vestir(noite: boolean): void {
    this.tema = noite ? NOITE : DIA;
  }

  medir(largura: number, altura: number, nitidez: number, sobe = 0): void {
    Object.assign(this, { largura, altura, nitidez, sobe });
    this.tela.width = Math.round(largura * nitidez);
    this.tela.height = Math.round(altura * nitidez);
  }

  /** De cima não tem câmera: só para que lado virar e até onde mostrar. */
  olhar({ de, para }: Olhar): void {
    this.giro = Math.atan2(para[0] - de[0], de[2] - para[2]);
    this.alcance = Math.min(Math.max(Math.hypot(para[0], para[2]) * 2, 24), 47);
  }

  private get escala(): number {
    return Math.min((this.altura * 0.72 - this.sobe) / this.alcance, this.largura / (this.alcance * 1.12));
  }

  naTela(x: number, y: number): { x: number; y: number } {
    const c = Math.cos(this.giro);
    const s = Math.sin(this.giro);
    return { x: this.largura / 2 + (x * c - y * s) * this.escala, y: this.altura * 0.86 - this.sobe - (x * s + y * c) * this.escala };
  }

  mostrar(voos: Voos | undefined): void {
    this.voos = voos;
  }

  relogio(agora: number): void {
    this.agora = agora;
  }

  ajustar(o: { cauda?: number }): void {
    if (o.cauda !== undefined) this.cauda = o.cauda;
  }

  aro(i: number, x: number, y: number, raio: number, cor: string): void {
    this.aros[i] = { x, y, raio, cor };
  }

  quantosAros(n: number): void {
    this.aros.length = n;
  }

  ventos(lista: Lugar[]): void {
    this.mastros = lista;
  }

  private bola(x: number, y: number, raio: number, cor: string): void {
    this.g.fillStyle = cor;
    this.g.beginPath();
    this.g.arc(x, y, raio, 0, 7);
    this.g.fill();
  }

  desenhar(tempo: number): void {
    const { g, tema, escala: e } = this;
    g.setTransform(this.nitidez, 0, 0, this.nitidez, 0, 0);
    g.fillStyle = tema.campoFora;
    g.fillRect(0, 0, this.largura, this.altura);
    const meio = this.naTela(0, 0);
    for (let m = 50; m > 0; m -= 10) {
      this.bola(meio.x, meio.y, m * e, (m / 10) % 2 ? tema.campoA : tema.campoB);
      g.strokeStyle = tema.linha;
      g.globalAlpha = 0.4;
      g.stroke();
      g.globalAlpha = 1;
    }
    for (const a of this.aros) {
      const p = this.naTela(a.x, a.y);
      g.strokeStyle = a.cor;
      g.lineWidth = Math.max(0.28 * e, 1.5);
      g.beginPath();
      g.arc(p.x, p.y, a.raio * e * 0.86, 0, 7);
      g.stroke();
    }
    g.lineWidth = 1;
    if (this.voos) this.discos(this.voos, e);
    for (const m of this.mastros) {
      const v = Math.hypot(m.ventoX, m.ventoY);
      const a = this.naTela(m.x + 1.8, m.y);
      const b = this.naTela(m.x + 1.8 + m.ventoX * 0.8, m.y + m.ventoY * 0.8 + Math.sin(tempo * 5 + m.x) * 0.1 * v);
      g.strokeStyle = CORES.LARANJA;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
      this.bola(a.x, a.y, 2.5, CORES.CREME);
    }
    this.gente.forEach((p, i) => {
      if (!p.tamanho) return;
      const l = this.naTela(p.x, p.y);
      const t = Math.max(e * 0.8, 9);
      g.save();
      g.translate(l.x, l.y);
      g.rotate(p.olha - this.giro);
      g.fillStyle = CAMISAS[p.cor % 6]!;
      g.beginPath();
      g.ellipse(0, 0, t * (p.humor === "marcando" ? 1.5 : 1), t * 0.5, 0, 0, 7);
      g.fill();
      if (p.humor === "feliz") g.fillRect(-t * 1.5, -t * 0.2, t * 3, t * 0.4);
      g.restore();
      this.bola(l.x, l.y, t * 0.52, CABELOS[(i * 5) % 4]!);
    });
  }

  private discos({ quantos, passo, dados, sortes }: Voos, e: number): void {
    const { g } = this;
    g.lineCap = "butt";
    g.lineJoin = "round";
    for (let i = 0; i < quantos; i++) {
      const fim = sortes[i * 4]!;
      const sorte = sortes[i * 4 + 1];
      const cores = LISTRAS[sortes[i * 4 + 2]!]!;
      const cabeca = Math.min(this.agora, fim);
      if (cabeca <= 0) continue;
      const depois = Math.max(this.agora - fim, 0);
      const rabo = sorte === PEGO && depois > 0 ? 0 : Math.max(cabeca - Math.max(this.cauda - depois * 1.6, 0), 0);
      const de = Math.floor(rabo / SEGUNDOS_POR_PONTO);
      const ate = Math.min(Math.floor(cabeca / SEGUNDOS_POR_PONTO), passo - 1);
      const largo = Math.max(e * 0.62, 3.5);
      const o = (i * 2 * passo + ate) * 4;
      const p = this.naTela(dados[o]!, dados[o + 1]!);
      if (ate > de) {
        const caminho = new Path2D();
        for (let k = de; k <= ate; k++) {
          const q = (i * 2 * passo + k) * 4;
          const l = this.naTela(dados[q]!, dados[q + 1]!);
          if (k === de) caminho.moveTo(l.x, l.y);
          else caminho.lineTo(l.x, l.y);
        }
        for (const [k, w] of [[0, 1], [2, 0.66], [3, 0.3]] as const) {
          g.strokeStyle = cores[k]!;
          g.lineWidth = largo * w;
          g.stroke(caminho);
        }
      }
      this.bola(p.x, p.y, largo * 0.62, CORES.CREME);
      this.bola(p.x, p.y, largo * 0.36, sorte === BARRADO ? CORES.VINHO : cores[2]!);
    }
  }
}
