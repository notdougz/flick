/**
 * A mão na câmera, modo experimental. Só carrega quando a pessoa pede, roda inteiro no aparelho e solta a
 * câmera ao desligar. Quem decide a hora de pegar e de soltar o disco é `src/mao.ts`.
 */
import type { HandLandmarker } from "@mediapipe/tasks-vision";
import type { Ponto } from "../src/gesto.ts";
import { palma, Pega, type Fase, type Junta } from "../src/mao.ts";

/** pasta com o wasm e o modelo, preenchida por scripts/mao.ts */
declare const __MAO__: string;

export type EstadoDaCamera = Fase | "pedindo" | "carregando" | "negada" | "falhou" | "desligada";

export class Camera {
  estado: EstadoDaCamera = "desligada";
  /** os 21 pontos da mão, como em um espelho: x para a direita, y para cima, 1 é o lado menor da imagem */
  mao: Junta[] | undefined;
  /** largura e altura da imagem, na mesma medida */
  quadro = { largura: 1, altura: 1 };
  aoMudar: () => void = () => {};
  aoLancar: (pontos: Ponto[], lado: 1 | -1) => void = () => {};
  /** quanto custou ler a mão na última imagem, em ms */
  custo = 0;
  private readonly video: HTMLVideoElement;
  private readonly pega = new Pega();
  private leitor: HandLandmarker | undefined;
  private fluxo: MediaStream | undefined;
  private ultimo = -1;
  private vez = 0;

  /** @param caixa onde guardar o vídeo, que ninguém vê: o Safari só anda com ele na página */
  constructor(caixa: HTMLElement) {
    this.video = document.createElement("video");
    this.video.className = "olho";
    this.video.muted = this.video.playsInline = true;
    this.video.setAttribute("aria-hidden", "true");
    caixa.append(this.video);
  }

  get comDisco(): boolean {
    return this.pega.comDisco;
  }

  private passar(e: EstadoDaCamera): void {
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
      if (!this.leitor) {
        const { HandLandmarker } = await import("@mediapipe/tasks-vision");
        this.leitor = await HandLandmarker.createFromOptions(
          { wasmLoaderPath: `${__MAO__}/vision_wasm_internal.js`, wasmBinaryPath: `${__MAO__}/vision_wasm_internal.wasm` },
          { baseOptions: { modelAssetPath: `${__MAO__}/hand_landmarker.task`, delegate: "CPU" }, runningMode: "VIDEO", numHands: 1 },
        );
      }
      if (vez === this.vez) this.passar("procurando");
    } catch (erro) {
      console.warn("leitor de mãos:", erro);
      if (vez !== this.vez) return;
      this.desligar();
      this.passar("falhou");
    }
  }

  desligar(): void {
    this.vez++;
    this.fluxo?.getTracks().forEach((t) => t.stop());
    this.fluxo = undefined;
    this.video.srcObject = null;
    this.esquecer();
    this.passar("desligada");
  }

  private esquecer(): void {
    this.pega.esquecer();
    this.mao = undefined;
  }

  /** Chamado a cada quadro da cena. Só trabalha quando a câmera traz imagem nova e é a vez da pessoa. */
  olhar(podeLancar: boolean): void {
    const { leitor, video, pega } = this;
    if (!leitor || !this.fluxo || this.estado === "carregando") return;
    if (!podeLancar) return this.esquecer();
    if (video.currentTime === this.ultimo || video.readyState < 2) return;
    this.ultimo = video.currentTime;
    const { videoWidth: w, videoHeight: h } = video;
    const lado = Math.min(w, h);
    this.quadro = { largura: w / lado, altura: h / lado };
    const t = performance.now();
    const achou = leitor.detectForVideo(video, t).landmarks[0];
    this.custo = performance.now() - t;
    this.mao = achou?.map(({ x, y }) => ({ x: ((1 - x) * w) / lado, y: ((1 - y) * h) / lado }));
    const meio = this.quadro.largura / 2;
    const gesto = pega.ver(this.mao, this.ultimo * 1000);
    // a mão do lado direito do corpo lança de forehand
    if (gesto) this.aoLancar(gesto, gesto[0]!.x >= meio ? 1 : -1);
    this.passar(pega.fase);
  }

  /** Onde está a palma, na mesma medida de `mao`. */
  get palma(): Junta | undefined {
    return this.mao && palma(this.mao);
  }
}
