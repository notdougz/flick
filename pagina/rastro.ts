/** O que se desenha por cima da cena no jogo: a fita que segue a mão, de onde sai cada disco e a mira do teclado. */
import type { Jogo } from "./jogo.ts";
import type { Palco } from "./palco.ts";
import { CORES, LISTRAS } from "./tema.ts";

const MAXIMO = 400;
const SOME = 0.7;

export class Rastro {
  private readonly g: CanvasRenderingContext2D;
  private readonly tela: HTMLCanvasElement;
  private readonly xs = new Float32Array(MAXIMO);
  private readonly ys = new Float32Array(MAXIMO);
  private n = 0;
  private solto = 0;
  private largura = 1;
  private altura = 1;
  private nitidez = 1;
  segurando = false;

  constructor(tela: HTMLCanvasElement) {
    this.tela = tela;
    this.g = tela.getContext("2d")!;
  }

  medir(largura: number, altura: number, nitidez: number): void {
    Object.assign(this, { largura, altura, nitidez });
    this.tela.width = Math.round(largura * nitidez);
    this.tela.height = Math.round(altura * nitidez);
  }

  pegar(x: number, y: number): void {
    this.n = 0;
    this.solto = 0;
    this.segurando = true;
    this.mais(x, y);
  }

  mais(x: number, y: number): void {
    if (this.n && Math.hypot(x - this.xs[this.n - 1]!, y - this.ys[this.n - 1]!) < 3) return;
    if (this.n === MAXIMO) {
      this.xs.copyWithin(0, 1);
      this.ys.copyWithin(0, 1);
      this.n--;
    }
    this.xs[this.n] = x;
    this.ys[this.n++] = y;
  }

  largar(): void {
    this.segurando = false;
    this.solto = SOME;
  }

  limpar(): void {
    this.n = 0;
    this.segurando = false;
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.clearRect(0, 0, this.tela.width, this.tela.height);
  }

  desenhar(tempo: number, dt: number, jogo: Jogo, palco: Palco, parado: boolean): void {
    const { g } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.tela.width, this.tela.height);
    g.setTransform(this.nitidez, 0, 0, this.nitidez, 0, 0);
    if (!this.segurando && this.solto > 0) this.solto = Math.max(this.solto - dt, 0);
    if (jogo.podeLancar && !this.segurando) {
      if (jogo.mira.ligada) this.mirar(jogo, palco);
      else this.ensinar(tempo, jogo, palco, parado);
    }
    if (this.n > 1 && (this.segurando || this.solto > 0)) this.fita();
  }

  /** cinco listras lado a lado, mais grossas perto da mão */
  private fita(): void {
    const { g, xs, ys, n } = this;
    const de = Math.floor((this.segurando ? 0 : 1 - this.solto / SOME) * (n - 1));
    const grosso = Math.min(this.largura, this.altura) * 0.011;
    g.lineCap = "butt";
    g.lineJoin = "round";
    LISTRAS[0]!.forEach((cor, k) => {
      g.strokeStyle = cor;
      for (let i = Math.max(de, 1); i < n; i++) {
        const dx = xs[i]! - xs[i - 1]!;
        const dy = ys[i]! - ys[i - 1]!;
        const l = Math.hypot(dx, dy) || 1;
        const w = grosso * (0.25 + (0.75 * i) / n);
        const fora = (k - 2) * w;
        const px = (-dy / l) * fora;
        const py = (dx / l) * fora;
        g.lineWidth = w * 1.12;
        g.beginPath();
        // passa um pouco para trás, para não abrir fresta na curva
        g.moveTo(xs[i - 1]! + px - dx * 0.25, ys[i - 1]! + py - dy * 0.25);
        g.lineTo(xs[i]! + px, ys[i]! + py);
        g.stroke();
      }
    });
    if (this.segurando) this.disco(xs[n - 1]!, ys[n - 1]!, grosso * 3.6);
  }

  private disco(x: number, y: number, raio: number): void {
    const { g } = this;
    for (const [r, cor] of [[1, CORES.CREME], [0.8, CORES.LARANJA], [0.6, CORES.MOSTARDA], [0.36, CORES.VINHO]] as const) {
      g.fillStyle = cor;
      g.beginPath();
      g.ellipse(x, y, raio * r, raio * r * 0.72, 0, 0, 7);
      g.fill();
    }
  }

  /** Onde pôr o dedo para cada mão e, enquanto é novidade, o caminho do gesto. */
  private ensinar(tempo: number, jogo: Jogo, palco: Palco, parado: boolean): void {
    const { g } = this;
    const c = jogo.campoDeAgora();
    const raio = Math.max(Math.min(this.largura, this.altura) * 0.036, 18);
    g.font = "600 15px Rubik, sans-serif";
    g.textAlign = "center";
    g.fillStyle = CORES.CREME;
    g.strokeStyle = CORES.CREME;
    g.lineWidth = 2.5;
    g.setLineDash([6, 6]);
    for (const s of [-1, 1]) {
      const p = palco.naTela(s * 1.25, 0, 0.9);
      const x = p.x + s * raio;
      const y = p.y;
      g.beginPath();
      g.arc(x, y, raio + (parado ? 0 : Math.sin(tempo * 4) * 1.5), 0, 7);
      g.stroke();
      g.fillText(s > 0 ? "flick" : "backhand", x, y + raio + 20);
    }
    g.setLineDash([]);
    if (!jogo.aquecendo && !(jogo.rodada === 3 && c.marcador)) return;
    // sai pelo lado que o marcador deixa livre e termina na pessoa
    const lado = c.marcador && Math.atan2(c.mx, c.my) > Math.atan2(c.x, c.y) ? -1 : 1;
    const a = palco.naTela(lado * 1.25, 0, 0.9);
    const ax = a.x + lado * raio;
    const ay = a.y;
    const b = palco.naTela(c.x, c.y, c.z);
    const abre = c.marcador ? lado * Math.min(this.largura * 0.2, 190) : 0;
    const mx = (ax + b.x) / 2 + abre;
    const my = (ay + b.y) / 2;
    const u = parado ? 0.7 : Math.min(((tempo * 0.75) % 1.35) / 1, 1);
    const f = u * u * (3 - 2 * u);
    g.lineWidth = 4;
    g.setLineDash([2, 11]);
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(ax, ay);
    g.quadraticCurveTo(mx, my, b.x, b.y);
    g.stroke();
    g.setLineDash([]);
    const q = 1 - f;
    this.disco(q * q * ax + 2 * q * f * mx + f * f * b.x, q * q * ay + 2 * q * f * my + f * f * b.y, raio * (1 - f * 0.55));
  }

  private mirar(jogo: Jogo, palco: Palco): void {
    const { g } = this;
    const { forca, direcao, inclinacao } = jogo.mira;
    g.strokeStyle = g.fillStyle = CORES.MOSTARDA;
    g.lineWidth = 5;
    g.lineCap = "round";
    g.beginPath();
    let x = 0;
    let y = 0;
    // a seta mostra a mira e a inclinação, não o voo: descobrir o voo é o jogo
    for (let k = 0; k <= 12; k++) {
      const d = (forca * 0.85 * k) / 12;
      const a = direcao + inclinacao * 0.35 * (k / 12) ** 2;
      const p = palco.naTela(jogo.lado * 0.6 + d * Math.sin(a), 0.3 + d * Math.cos(a), 1);
      if (k) g.lineTo(p.x, p.y);
      else g.moveTo(p.x, p.y);
      x = p.x;
      y = p.y;
    }
    g.stroke();
    g.beginPath();
    g.arc(x, y, 9, 0, 7);
    g.fill();
  }
}
