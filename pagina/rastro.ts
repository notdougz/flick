/** O que se desenha por cima da cena: o rastro das tentativas passadas, a fita que segue a mão, o exemplo do gesto e a mira do teclado. */
import type { Cenario } from "../src/campo.ts";
import type { Tentativa } from "./historia.ts";
import type { Junta } from "../src/mao.ts";
import type { Jogo } from "./jogo.ts";
import { diz, numero } from "./lingua.ts";
import type { Palco } from "./palco.ts";
import { maoCheia } from "./pose.ts";
import { CORES, LISTRAS } from "./tema.ts";

const MAXIMO = 400;
const SOME = 0.7;
/** o exemplo do gesto, em segundos: até quando a mão só segura, quando solta, quando o disco chega e quando recomeça */
const [SEGURA, SOLTA, CHEGA, EXEMPLO] = [0.45, 1.15, 2, 2.8];
/** em que parte do caminho a mão solta o disco */
const SOLTOU = 0.55;

/** Por que lado o marcador deixa passar: 1 é a direita, do forehand, e -1 a esquerda, do backhand. */
export const ladoLivre = (c: Cenario): 1 | -1 => (c.marcador && Math.atan2(c.mx, c.my) > Math.atan2(c.x, c.y) ? -1 : 1);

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
  private exemploDesde = -1;
  segurando = false;
  /** desenha uma mão junto do disco: no filme não há ponteiro */
  comMao = false;
  /** a mão que a câmera vê, já em pontos da tela, e de quanto é o palmo dela */
  maoVista: { juntas: Junta[]; palmo: number } | undefined;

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

  private folhaLimpa(): void {
    const { g } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.tela.width, this.tela.height);
    g.setTransform(this.nitidez, 0, 0, this.nitidez, 0, 0);
  }

  /** Por onde passaram as tentativas de antes: um pontilhado apagado, com um xis e o número onde o disco caiu. */
  passadas(tentativas: readonly Tentativa[], palco: Palco): void {
    this.folhaLimpa();
    const { g } = this;
    const raio = Math.max(Math.min(this.largura, this.altura) * 0.012, 5);
    g.strokeStyle = g.fillStyle = CORES.CREME;
    g.lineCap = "round";
    g.textAlign = "center";
    g.font = `700 ${Math.max(raio * 2.4, 14)}px Rubik, sans-serif`;
    tentativas.forEach((t, i) => {
      g.globalAlpha = i === tentativas.length - 1 ? 0.75 : 0.5;
      g.lineWidth = raio * 0.55;
      g.setLineDash([0.1, raio * 1.7]);
      g.beginPath();
      let x = 0;
      let y = 0;
      t.caminho.forEach(([cx, cy, cz], k) => {
        ({ x, y } = palco.naTela(cx, cy, cz));
        if (k) g.lineTo(x, y);
        else g.moveTo(x, y);
      });
      g.stroke();
      g.setLineDash([]);
      g.lineWidth = raio * 0.7;
      g.beginPath();
      g.moveTo(x - raio, y - raio * 0.7);
      g.lineTo(x + raio, y + raio * 0.7);
      g.moveTo(x + raio, y - raio * 0.7);
      g.lineTo(x - raio, y + raio * 0.7);
      g.stroke();
      g.fillText(numero(t.numero), Math.min(Math.max(x, 24), this.largura - 24), y + raio * 4);
    });
    g.globalAlpha = 1;
    // o pontilhado fica atrás de quem lança
    const cabeca = palco.naTela(0.1, 0, 2.05);
    const quadril = palco.naTela(0.05, 0, 1);
    g.globalCompositeOperation = "destination-out";
    g.lineWidth = (quadril.y - cabeca.y) * 0.68;
    g.beginPath();
    g.moveTo(cabeca.x, cabeca.y);
    g.lineTo(quadril.x, quadril.y);
    g.stroke();
    g.globalCompositeOperation = "source-over";
  }

  desenhar(tempo: number, dt: number, jogo: Jogo, palco: Palco, parado: boolean): void {
    this.folhaLimpa();
    if (!this.segurando && this.solto > 0) this.solto = Math.max(this.solto - dt, 0);
    if (jogo.podeLancar && !this.segurando && jogo.fonte !== "camera") {
      if (jogo.mira.ligada) this.mirar(jogo, palco);
      else this.ensinar(tempo, jogo, palco, parado);
    }
    if (this.n > 1 && (this.segurando || this.solto > 0)) this.fita();
    if (this.maoVista && jogo.podeLancar) this.luva(this.maoVista.juntas, this.maoVista.palmo);
  }

  /** A mão da câmera, desenhada como a do cartaz: a palma cheia e os dedos grossos, com contorno. */
  private luva(juntas: Junta[], palmo: number): void {
    const { g } = this;
    if (this.segurando) this.disco(juntas[9]!.x, juntas[9]!.y - palmo * 0.35, palmo * 1.15);
    g.lineCap = g.lineJoin = "round";
    for (const [cor, sobra] of [[CORES.VINHO, 6], [CORES.CREME, 0]] as const) {
      g.strokeStyle = g.fillStyle = cor;
      g.lineWidth = palmo * 0.22 + sobra;
      g.beginPath();
      for (const k of [0, 1, 5, 9, 13, 17]) g.lineTo(juntas[k]!.x, juntas[k]!.y);
      g.closePath();
      g.fill();
      for (const dedo of [1, 5, 9, 13, 17]) {
        g.moveTo(juntas[dedo]!.x, juntas[dedo]!.y);
        for (let k = dedo + 1; k < dedo + 4; k++) g.lineTo(juntas[k]!.x, juntas[k]!.y);
      }
      g.stroke();
    }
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
    if (this.segurando) {
      if (!this.maoVista) this.disco(xs[n - 1]!, ys[n - 1]!, grosso * 3.6);
      if (this.comMao) this.mao(xs[n - 1]!, ys[n - 1]!, grosso * 3.6);
    }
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

  /** Onde pôr o dedo para cada mão e, enquanto é novidade, um lançamento de exemplo. */
  private ensinar(tempo: number, jogo: Jogo, palco: Palco, parado: boolean): void {
    const { g } = this;
    const raio = Math.max(Math.min(this.largura, this.altura) * 0.036, 18);
    g.font = "600 15px Rubik, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    g.fillStyle = CORES.CREME;
    g.strokeStyle = CORES.CREME;
    g.lineWidth = 2.5;
    g.setLineDash([6, 6]);
    // no passo a passo, um lugar só para pôr o dedo. As duas mãos ganham nome na partida
    const passoAPasso = jogo.licao !== undefined;
    for (const s of passoAPasso ? [ladoLivre(jogo.campoDeAgora())] : [-1, 1]) {
      const { x, y } = palco.naTela(...maoCheia(s as 1 | -1));
      g.beginPath();
      g.arc(x, y, raio + (parado ? 0 : Math.sin(tempo * 4) * 1.5), 0, 7);
      g.stroke();
      if (!passoAPasso) g.fillText(s > 0 ? "forehand" : "backhand", x, y + raio + 20);
    }
    g.setLineDash([]);
    if (!jogo.ensina) {
      this.exemploDesde = -1;
      return;
    }
    if (this.exemploDesde < 0) this.exemploDesde = tempo;
    this.exemplo(parado ? SOLTA : (tempo - this.exemploDesde) % EXEMPLO, jogo.campoDeAgora(), jogo.pedeArco, palco, raio, parado);
  }

  /**
   * O gesto inteiro, em laço: a mão segura o disco, arrasta, solta ainda em movimento, e o disco segue até
   * a pessoa. Com movimento reduzido fica parado no instante da soltura, que já conta tudo.
   */
  private exemplo(t: number, c: Cenario, arco: boolean, palco: Palco, raio: number, parado: boolean): void {
    const { g } = this;
    // sai pelo lado que o marcador deixa livre e termina na pessoa
    const lado = ladoLivre(c);
    const { x: ax, y: ay } = palco.naTela(...maoCheia(lado));
    const b = palco.naTela(c.x, c.y, c.z);
    const abre = arco ? lado * Math.min(this.largura * 0.2, 190) : 0;
    const [mx, my] = [(ax + b.x) / 2 + abre, (ay + b.y) / 2];
    const em = (f: number): [number, number] => {
      const q = 1 - f;
      return [q * q * ax + 2 * q * f * mx + f * f * b.x, q * q * ay + 2 * q * f * my + f * f * b.y];
    };
    // o caminho todo, largo e claro, com a ponta de flecha onde o disco chega
    const [px, py] = em(0.93);
    const rumo = Math.atan2(b.y - py, b.x - px);
    g.lineCap = g.lineJoin = "round";
    g.strokeStyle = "rgba(249, 238, 214, 0.5)";
    g.lineWidth = raio * 0.42;
    g.beginPath();
    g.moveTo(ax, ay);
    g.quadraticCurveTo(mx, my, b.x, b.y);
    for (const s of [2.5, -2.5]) {
      g.moveTo(b.x, b.y);
      g.lineTo(b.x + Math.cos(rumo + s) * raio * 0.85, b.y + Math.sin(rumo + s) * raio * 0.85);
    }
    g.stroke();

    // a mão embala: devagar no começo e no máximo ao soltar. O disco segue sem ela
    const puxa = Math.min(Math.max((t - SEGURA) / (SOLTA - SEGURA), 0), 1);
    const ate = SOLTOU * puxa * puxa;
    const voa = Math.min(Math.max((t - SOLTA) / (CHEGA - SOLTA), 0), 1);
    const some = Math.min(Math.max((EXEMPLO - t) / 0.3, 0), 1);
    g.globalAlpha = some;
    const fim = ate + (0.985 - SOLTOU) * voa;
    const grosso = raio * 0.21;
    LISTRAS[0]!.forEach((cor, k) => {
      g.strokeStyle = cor;
      for (let i = 1; i <= 24; i++) {
        const de = em((fim * (i - 1)) / 24);
        const para = em((fim * i) / 24);
        const l = Math.hypot(para[0] - de[0], para[1] - de[1]);
        if (l < 0.4) continue;
        // longe da mão a fita encolhe com a distância, como a do disco de verdade
        const w = grosso * (1 - ((fim * i) / 24) * 0.6);
        const [nx, ny] = [(-(para[1] - de[1]) / l) * (k - 2) * w, ((para[0] - de[0]) / l) * (k - 2) * w];
        g.lineWidth = w * 1.12;
        g.lineCap = "butt";
        g.beginPath();
        g.moveTo(de[0] + nx - (para[0] - de[0]) * 0.2, de[1] + ny - (para[1] - de[1]) * 0.2);
        g.lineTo(para[0] + nx, para[1] + ny);
        g.stroke();
      }
    });
    const [dx, dy] = em(fim);
    this.disco(dx, dy, raio * (1.05 - fim * 0.6));

    // solta, a mão ainda anda um pouco e some: é o que diz que ela não para
    const depois = Math.min(Math.max((t - SOLTA) / 0.35, 0), 1);
    const [hx, hy] = em(ate + depois * 0.1);
    g.globalAlpha = some * (parado ? 1 : 1 - depois) * Math.min(t / 0.15 + 0.2, 1);
    this.mao(hx, hy, raio * (t < SEGURA ? 1.25 - 0.25 * Math.min(t / 0.3, 1) : 1));

    const palavra = parado || (t > SOLTA - 0.12 && t < CHEGA) ? diz("solte", "let go") : t < SEGURA + 0.2 ? diz("segure", "hold") : "";
    if (palavra) {
      const [tx, ty] = em(t < SEGURA + 0.2 ? 0 : SOLTOU);
      g.globalAlpha = some;
      g.font = "700 17px Rubik, sans-serif";
      const larga = g.measureText(palavra).width;
      // do lado de fora do caminho, sem sair da tela
      const x = Math.min(Math.max(tx + lado * (raio * 1.9 + larga / 2), larga / 2 + 12), this.largura - larga / 2 - 12);
      g.strokeStyle = CORES.VINHO;
      g.lineWidth = 5;
      g.lineJoin = "round";
      g.strokeText(palavra, x, ty + 6);
      g.fillStyle = CORES.CREME;
      g.fillText(palavra, x, ty + 6);
    }
    g.globalAlpha = 1;
  }

  /** Uma mão de cartaz apontando: a ponta do dedo fica em (x, y). */
  private mao(x: number, y: number, raio: number): void {
    const { g } = this;
    const u = raio / 10;
    g.save();
    g.translate(x, y);
    g.rotate(-0.22);
    g.scale(u, u);
    g.beginPath();
    g.moveTo(-3, 1);
    g.arc(0, 1, 3, Math.PI, 0);
    g.lineTo(3, 11);
    g.lineTo(13, 13.5);
    g.quadraticCurveTo(16, 14.5, 15.6, 18);
    g.lineTo(14, 27);
    g.quadraticCurveTo(13.4, 30, 10, 30);
    g.lineTo(2, 30);
    g.quadraticCurveTo(-1, 30, -3, 27.4);
    g.lineTo(-9.5, 19);
    g.quadraticCurveTo(-10.6, 15.6, -7.4, 15.4);
    g.lineTo(-3, 18);
    g.closePath();
    g.lineJoin = "round";
    g.lineWidth = 2.6;
    g.strokeStyle = CORES.VINHO;
    g.stroke();
    g.fillStyle = CORES.CREME;
    g.fill();
    g.restore();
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
