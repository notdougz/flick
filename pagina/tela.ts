/**
 * Uma cena da página: escolhe quem desenha (3D com placa de vídeo, 2D sem ela), cuida do tamanho, da
 * nitidez e do relógio, e só trabalha enquanto está à vista. A página tem duas: a do jogo e a do treino.
 */
import type { Palco } from "./palco.ts";
import { Plano } from "./plano.ts";
import { Ritmo } from "./ritmo.ts";

const NITIDEZ = [2, 1.5, 1, 0.75];

export interface Opcoes {
  /** a caixa que manda no tamanho */
  caixa: HTMLElement;
  /** desconta isto da altura, para o rodapé */
  rodape?: () => number;
  /** relógio na mão de quem filma */
  filme: boolean;
  plano: boolean;
  quieto: MediaQueryList;
  /** ainda está treinando? Nessa hora o aparelho tem o direito de engasgar */
  ocupado: () => boolean;
}

export class Tela {
  palco: Palco;
  em3D = false;
  /** anda a cena: recebe os segundos que passaram */
  passo: (dt: number) => void = () => {};
  /** com movimento reduzido a cena fica parada, a não ser que isto diga o contrário */
  andaMesmoQuieto: () => boolean = () => false;
  aoMedir: (largura: number, altura: number) => void = () => {};
  aoTrocar: (palco: Palco) => void = () => {};
  aoVer: (naTela: boolean) => void = () => {};
  tempo = 0;
  private tela: HTMLCanvasElement;
  private readonly o: Opcoes;
  private nivel = 0;
  private antes = 0;
  private correndo = false;
  private naTela = false;
  private readonly ritmo = new Ritmo();

  private constructor(tela: HTMLCanvasElement, o: Opcoes, palco: Palco | undefined) {
    this.tela = tela;
    this.o = o;
    this.em3D = !!palco;
    this.palco = palco ?? new Plano(this.telaNova());
    this.nivel = NITIDEZ.findIndex((n) => n <= Math.min(Math.max(devicePixelRatio, 1), this.em3D ? 2 : 1.5));
  }

  static async abrir(tela: HTMLCanvasElement, o: Opcoes): Promise<Tela> {
    const t = !o.plano && temPlaca(tela, o.filme) ? new Tela(tela, o, new (await import("./cena.ts")).Cena(tela)) : new Tela(tela, o, undefined);
    new ResizeObserver(() => t.medir()).observe(o.caixa);
    new IntersectionObserver(([e]) => {
      t.naTela = e!.isIntersecting;
      t.aoVer(t.naTela);
      t.ligar();
    }).observe(o.caixa);
    document.addEventListener("visibilitychange", () => t.ligar());
    o.quieto.addEventListener("change", () => t.ligar());
    return t;
  }

  private telaNova(): HTMLCanvasElement {
    const nova = this.tela.cloneNode() as HTMLCanvasElement;
    this.tela.replaceWith(nova);
    return (this.tela = nova);
  }

  medir(): void {
    const largura = this.o.caixa.clientWidth;
    const altura = this.o.caixa.clientHeight - (this.o.rodape?.() ?? 0);
    if (!largura || altura < 1) return;
    this.tela.style.height = `${altura}px`;
    this.palco.medir(largura, altura, this.o.filme ? devicePixelRatio : Math.min(devicePixelRatio, NITIDEZ[this.nivel]!));
    this.aoMedir(largura, altura);
    if (!this.correndo && !this.o.filme) this.andar(0);
  }

  andar(dt: number): void {
    this.tempo += this.o.quieto.matches ? 0 : dt;
    this.passo(dt);
    this.palco.desenhar(this.tempo, dt);
  }

  /** Liga ou desliga o relógio, conforme a cena está à vista. */
  ligar(): void {
    const deve = !this.o.filme && this.naTela && !document.hidden && (!this.o.quieto.matches || this.andaMesmoQuieto());
    if (deve && !this.correndo) {
      this.correndo = true;
      this.antes = 0;
      this.ritmo.recomecar();
      requestAnimationFrame(this.quadro);
    } else if (!deve) {
      this.correndo = false;
      if (!this.o.filme) this.andar(0);
    }
  }

  private readonly quadro = (agora: number): void => {
    if (!this.correndo) return;
    requestAnimationFrame(this.quadro);
    const dt = Math.min((agora - this.antes) / 1000, 0.05);
    if (this.antes && !this.o.quieto.matches) this.medirRitmo(agora - this.antes);
    this.antes = agora;
    this.andar(dt);
  };

  /** Aparelho que não acompanha perde nitidez aos poucos; se nem assim der, passa para o desenho em 2D. */
  private medirRitmo(ms: number): void {
    const oQue = this.ritmo.quadro(ms, this.nivel < NITIDEZ.length - 1, this.o.ocupado());
    if (oQue === "segue") return;
    if (oQue === "menos-nitidez") this.nivel++;
    else if (this.em3D) {
      this.em3D = false;
      this.palco = new Plano(this.telaNova());
      this.aoTrocar(this.palco);
    } else (this.palco as Plano).simples = true;
    this.medir();
  }
}

/**
 * Dá para fazer o 3D em uma placa de vídeo? Sem ela alguns navegadores fazem no processador, a poucos
 * quadros por segundo, e nem todos avisam: o nome do desenhista entrega. Nesse caso o 2D é bem melhor.
 */
function temPlaca(tela: HTMLCanvasElement, filme: boolean): boolean {
  const gl = tela.getContext("webgl2", { antialias: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: !filme });
  if (!gl || filme) return !!gl;
  const nome = gl.getExtension("WEBGL_debug_renderer_info");
  return !nome || !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(gl.getParameter(nome.UNMASKED_RENDERER_WEBGL)));
}
