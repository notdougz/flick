/**
 * Da mão na câmera para o gesto: fechar a mão pega o disco, abrir a mão solta.
 *
 * Recebe os 21 pontos que o leitor acha em cada imagem. Não sabe nada de câmera nem de tela, e por isso dá
 * para testar com mãos inventadas.
 */
import { acharSoltura, type Ponto } from "./gesto.ts";

export interface Junta {
  x: number;
  y: number;
}
/** `aberta` está à vista e sem disco; `segurando` fechou e pegou; `puxou` já levou o disco para trás */
export type Fase = "procurando" | "aberta" | "segurando" | "puxou";

const PULSO = 0;
const PONTAS = [8, 12, 16, 20];
const PALMA = [0, 5, 17];
/**
 * Da ponta dos dedos ao pulso, em palmos. Nas fotos de teste a mão aberta deu de 1,9 a 2,1 e a fechada de 0,6
 * a 1,0. Entre os dois limites a mão continua como estava, para um dedo mal lido não derrubar o disco.
 */
export const FECHOU = 1.3;
export const ABRIU = 1.65;
/** leituras seguidas de mão fechada para pegar; quem já chega de mão fechada espera um pouco mais */
const FIRME = 2;
const FIRME_SEM_ABRIR = 8;
/** o quanto a mão anda para trás até valer como puxada, e para cima até valer como lançamento */
const PUXADA = 0.06;
const SUBIDA = 0.12;
/** a mão rápida borra e some da imagem por um instante, em ms */
const PISCOU = 160;
/** subindo a mais de um lado da imagem por segundo, quem sumiu já jogou */
const EMBALO = 1 / 1000;
const PERDEU = 700;

const entre = (a: Junta, b: Junta) => Math.hypot(a.x - b.x, a.y - b.y);

/** O quanto a mão está aberta, sem depender do tamanho nem da distância dela. */
export function abertura(m: readonly Junta[]): number {
  const palmo = (entre(m[PULSO]!, m[5]!) + entre(m[PULSO]!, m[9]!) + entre(m[PULSO]!, m[17]!)) / 3;
  return PONTAS.reduce((s, k) => s + entre(m[k]!, m[PULSO]!), 0) / PONTAS.length / (palmo || 1);
}

/** O meio da palma: treme menos que os dedos e quase não muda quando a mão abre. */
export const palma = (m: readonly Junta[]): Junta => ({ x: PALMA.reduce((s, k) => s + m[k]!.x, 0) / 3, y: PALMA.reduce((s, k) => s + m[k]!.y, 0) / 3 });

/** O gesto até a hora em que a mão subia mais rápido, que é quando o disco sai de verdade. */
function ateOPico(ps: Ponto[]): Ponto[] {
  const fim = ps.at(-1)!.t;
  let onde = ps.length - 1;
  let pico = 0;
  for (let i = 1; i < ps.length; i++) {
    const v = (ps[i]!.y - ps[i - 1]!.y) / Math.max(ps[i]!.t - ps[i - 1]!.t, 1);
    if (fim - ps[i]!.t < 500 && v > pico) [pico, onde] = [v, i];
  }
  return ps.slice(0, onde + 1);
}

/** o quanto a mão subiu desde o ponto mais baixo do último segundo */
function subiu(ps: Ponto[]): number {
  const u = ps.at(-1)!;
  return u.y - Math.min(...ps.filter((p) => u.t - p.t < 1000).map((p) => p.y));
}

/** A mão estava no embalo, para cima, na última vez que apareceu? */
function embalada(ps: Ponto[]): boolean {
  const [a, b] = ps.slice(-2);
  return !!b && (b.y - a!.y) / Math.max(b.t - a!.t, 1) > EMBALO;
}

export class Pega {
  fase: Fase = "procurando";
  /** por onde a mão passou desde que pegou o disco */
  pontos: Ponto[] = [];
  private firme = 0;
  private abriu = false;
  private visto = -Infinity;

  get comDisco(): boolean {
    return this.fase === "segurando" || this.fase === "puxou";
  }

  /** Começa de novo, sem disco. */
  esquecer(): void {
    this.fase = "procurando";
    this.pontos = [];
    this.firme = 0;
    this.abriu = false;
  }

  /**
   * Uma imagem da câmera. x cresce para a direita, y para cima, e 1 é o lado menor da imagem.
   * @returns o gesto, quando o disco acabou de sair da mão
   */
  ver(mao: readonly Junta[] | undefined, t: number): Ponto[] | undefined {
    if (!mao) return this.sumiu(t);
    this.visto = t;
    const quanto = abertura(mao);
    if (!this.comDisco) {
      this.fase = "aberta";
      if (quanto > ABRIU) this.abriu = true;
      this.firme = quanto < FECHOU ? this.firme + 1 : 0;
      if (this.firme >= (this.abriu ? FIRME : FIRME_SEM_ABRIR)) {
        this.fase = "segurando";
        this.pontos = [{ ...palma(mao), t }];
      }
      return undefined;
    }
    const ps = this.pontos;
    const p = { ...palma(mao), t };
    ps.push(p);
    if (ps.length > 120) ps.splice(0, 40);
    if (quanto > ABRIU) {
      if (subiu(ps) > SUBIDA) return this.soltar(ateOPico(ps));
      // abriu sem jogar: o disco volta, e a pessoa pega de novo
      this.esquecer();
      this.fase = "aberta";
      this.abriu = true;
      return undefined;
    }
    // quem joga e esquece de abrir a mão também lança: vale a hora em que ela começou a frear
    const onde = acharSoltura(ps);
    if (onde) return this.soltar(ps.slice(0, onde + 1));
    if (this.fase === "segurando" && Math.max(...ps.map((q) => q.y)) - p.y > PUXADA) this.fase = "puxou";
    return undefined;
  }

  private sumiu(t: number): Ponto[] | undefined {
    const ha = t - this.visto;
    if (this.comDisco && ha > PISCOU && (subiu(this.pontos) > SUBIDA || embalada(this.pontos))) return this.soltar(ateOPico(this.pontos));
    if (ha > PERDEU || (!this.comDisco && ha > PISCOU)) this.esquecer();
    return undefined;
  }

  private soltar(gesto: Ponto[]): Ponto[] {
    this.esquecer();
    return gesto;
  }
}
