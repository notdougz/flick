/**
 * A mão na câmera. Só carrega quando a pessoa pede, roda inteiro no aparelho e solta a câmera ao desligar.
 *
 * Na câmera não existe apertar o botão. A mão arma quando fica parada um instante, e o disco sai
 * quando ela chega na maior velocidade e começa a frear (`acharSoltura`).
 */
import type { HandLandmarker, NormalizedLandmark } from "@mediapipe/tasks-vision";
import { acharSoltura, type Ponto } from "../src/gesto.ts";

/** pasta com o wasm e o modelo, preenchida por scripts/mao.ts */
declare const __MAO__: string;

export type EstadoDaMao = "pedindo" | "carregando" | "procurando" | "segura" | "armada" | "negada" | "falhou" | "desligada";

/** o meio da palma: treme menos que a ponta dos dedos */
const PALMA = 9;
const PARADA = 0.55;
const SEGURAR = 280;
const OSSOS = [0, 1, 2, 3, 4, -1, 0, 5, 6, 7, 8, -1, 5, 9, 10, 11, 12, -1, 9, 13, 14, 15, 16, -1, 13, 17, 18, 19, 20, -1, 0, 17];

export class Camera {
  estado: EstadoDaMao = "desligada";
  aoMudar: () => void = () => {};
  aoLancar: (pontos: Ponto[], lado: 1 | -1) => void = () => {};
  /** quanto custou ler a mão no último quadro, em ms */
  custo = 0;
  private readonly video: HTMLVideoElement;
  private readonly g: CanvasRenderingContext2D;
  private leitor: HandLandmarker | undefined;
  private fluxo: MediaStream | undefined;
  private pontos: Ponto[] = [];
  private desde = 0;
  private lado: 1 | -1 = 1;
  private quadro = -1;
  private vez = 0;

  constructor(video: HTMLVideoElement, tela: HTMLCanvasElement) {
    this.video = video;
    this.g = tela.getContext("2d")!;
  }

  get ligada(): boolean {
    return !!this.fluxo;
  }

  private passar(e: EstadoDaMao): void {
    if (e === this.estado) return;
    this.estado = e;
    this.aoMudar();
  }

  async ligar(): Promise<void> {
    if (this.fluxo || this.estado === "pedindo") return;
    const vez = ++this.vez;
    this.passar("pedindo");
    try {
      const fluxo = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 } } });
      if (vez !== this.vez) return fluxo.getTracks().forEach((t) => t.stop());
      this.fluxo = fluxo;
    } catch {
      if (vez === this.vez) this.passar("negada");
      return;
    }
    this.passar("carregando");
    try {
      this.video.srcObject = this.fluxo;
      await this.video.play();
      const { HandLandmarker } = await import("@mediapipe/tasks-vision");
      const leitor = await HandLandmarker.createFromOptions(
        { wasmLoaderPath: `${__MAO__}/vision_wasm_internal.js`, wasmBinaryPath: `${__MAO__}/vision_wasm_internal.wasm` },
        { baseOptions: { modelAssetPath: `${__MAO__}/hand_landmarker.task`, delegate: "CPU" }, runningMode: "VIDEO", numHands: 1 },
      );
      if (vez !== this.vez) return leitor.close();
      this.leitor = leitor;
      this.passar("procurando");
    } catch (erro) {
      console.warn("leitor de mãos:", erro);
      if (vez === this.vez) {
        this.desligar();
        this.passar("falhou");
      }
    }
  }

  desligar(): void {
    this.vez++;
    this.fluxo?.getTracks().forEach((t) => t.stop());
    this.fluxo = undefined;
    this.video.srcObject = null;
    this.leitor?.close();
    this.leitor = undefined;
    this.pontos = [];
    this.passar("desligada");
  }

  /** Chamado a cada quadro. Só trabalha quando a câmera traz imagem nova e é a vez da pessoa. */
  olhar(podeLancar: boolean): void {
    const { leitor, video } = this;
    if (!leitor || !podeLancar) {
      this.pontos.length = 0;
      return;
    }
    if (video.currentTime === this.quadro || video.readyState < 2) return;
    this.quadro = video.currentTime;
    const antes = performance.now();
    const mao = leitor.detectForVideo(video, antes).landmarks[0];
    this.custo = performance.now() - antes;
    this.rabiscar(mao);
    const agora = this.quadro * 1000;
    if (!mao) return this.sumiu(agora);
    const p = mao[PALMA]!;
    const largo = video.videoWidth / video.videoHeight;
    this.seguir({ x: (1 - p.x) * largo, y: 1 - p.y, t: agora }, largo);
  }

  private sumiu(agora: number): void {
    const ultimo = this.pontos.at(-1);
    if (!ultimo || agora - ultimo.t < 130) return;
    // a mão rápida borra e some da imagem: se ela sumiu no embalo, o disco já saiu
    if (this.estado === "armada" && this.pontos.length > 4 && ultimo.y - this.pontos[0]!.y > 0.18) return this.soltar(this.pontos.length);
    this.pontos = [];
    this.passar("procurando");
  }

  private seguir(p: Ponto, largo: number): void {
    const ps = this.pontos;
    ps.push(p);
    if (ps.length > 90) ps.splice(0, 30);
    const antes = ps[Math.max(ps.length - 4, 0)]!;
    const v = p.t > antes.t ? (Math.hypot(p.x - antes.x, p.y - antes.y) / (p.t - antes.t)) * 1000 : 0;
    if (this.estado !== "armada") {
      if (v > PARADA || ps.length < 4) {
        this.desde = p.t;
        this.passar("segura");
      } else if (p.t - this.desde > SEGURAR) {
        this.lado = p.x > largo / 2 ? 1 : -1;
        this.pontos = [p];
        this.passar("armada");
      }
      return;
    }
    const onde = acharSoltura(ps);
    if (onde) this.soltar(onde + 1);
    // ficou parada depois de armar: esquece o que passou, para o gesto começar daqui
    else if (v < PARADA && ps.length > 12) {
      this.pontos = ps.slice(-3);
      this.lado = p.x > largo / 2 ? 1 : -1;
    }
  }

  private soltar(ate: number): void {
    const gesto = this.pontos.slice(0, ate);
    this.pontos = [];
    this.passar("segura");
    this.aoLancar(gesto, this.lado);
  }

  private rabiscar(mao: NormalizedLandmark[] | undefined): void {
    const { g } = this;
    const { width: w, height: h } = g.canvas;
    g.clearRect(0, 0, w, h);
    if (!mao) return;
    // traço do tamanho da mão, para não virar um borrão quando ela está longe
    const palmo = Math.hypot((mao[0]!.x - mao[9]!.x) * w, (mao[0]!.y - mao[9]!.y) * h);
    const grossura = Math.min(Math.max(palmo * 0.09, 1.5), 6);
    g.lineCap = g.lineJoin = "round";
    for (const [cor, grosso] of [["#3a1020", 1.9], [this.estado === "armada" ? "#f3b431" : "#f9eed6", 1]] as const) {
      g.strokeStyle = cor;
      g.lineWidth = grosso * grossura;
      g.beginPath();
      let solto = true;
      for (const k of OSSOS) {
        if (k < 0) solto = true;
        else {
          const { x, y } = mao[k]!;
          if (solto) g.moveTo(x * w, y * h);
          else g.lineTo(x * w, y * h);
          solto = false;
        }
      }
      g.stroke();
    }
    g.fillStyle = "#ec7230";
    for (const { x, y } of mao) {
      g.beginPath();
      g.arc(x * w, y * h, grossura, 0, 7);
      g.fill();
    }
  }
}
