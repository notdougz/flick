/**
 * O jogo: cinco discos para a pessoa, cinco para a rede, no mesmo campo e com o mesmo vento. A rede é a
 * que acabou de treinar neste aparelho; se o treino ainda não chegou nela, o jogo começa e ela se atrasa.
 *
 * Tudo anda pelo relógio que vem de fora, nada por setTimeout: assim dá para pausar quando a aba some
 * e para filmar quadro a quadro.
 */
import { Campo, type Cenario } from "../src/campo.ts";
import type { Lancamento } from "../src/disco.ts";
import { braco, type Falha, type Ponto, type Resultado } from "../src/gesto.ts";
import { ADVERSARIAS } from "../src/licoes.ts";
import { LIMITES, decidir } from "../src/rede.ts";
import { HORIZONTE, sente, suave } from "./aula.ts";
import type { Pessoa } from "./pose.ts";
import { nivelar, type Olhar, type Palco } from "./palco.ts";
import { umVoo } from "./quadro.ts";
import { CORRE_ATE, REACAO, RODADAS, aquecimento, doGesto, maoBoa, porQueErrou, quemPega, rodadas, type Motivo, type Pegada } from "./regra.ts";
import { CORES } from "./tema.ts";

const GRAU = Math.PI / 180;
export type Vez = 0 | 1;
export type Fonte = "ponteiro" | "camera" | "teclado";
export type Estado = "mirar" | "armar" | "voo" | "respiro" | "fim";
export type Recado = Motivo | Falha | "fora" | "pegou" | "aqueceu" | "";

type Jeito = { mira: Olhar; voo: Olhar };
const DEITADA: Jeito = {
  mira: nivelar([0, 4.4, 8.6], [0, -14], 46, HORIZONTE.deitada),
  voo: nivelar([0, 4.6, 6], [0, -17], 40, HORIZONTE.deitada),
};
const EM_PE: Jeito = {
  mira: nivelar([0, 6.4, 8.8], [0, -14], 60, HORIZONTE.emPe),
  voo: nivelar([0, 6.8, 6.4], [0, -16], 54, HORIZONTE.emPe),
};
const NA_VEZ = { x: 0.1, y: -0.35 };
/** quem espera a vez fica fora do caminho do gesto */
const ESPERA = { x: -4.7, y: 0.6 };
const ESPERA_EM_PE = { x: -2.5, y: -1.7 };

export class Jogo {
  nivel = 0;
  estado: Estado = "mirar";
  vez: Vez = 0;
  /** de 0 a 4; -1 é antes da primeira */
  rodada = 0;
  aquecendo = true;
  marcas: [boolean[], boolean[]] = [[], []];
  recado: Recado = "";
  /** é a vez da rede, e ela ainda está treinando */
  esperando = false;
  ultima: Pegada | undefined;
  /** de que mão o disco vai sair: 1 flick, -1 backhand */
  lado: 1 | -1 = 1;
  /** a mira de quem joga no teclado */
  mira = { forca: 13, direcao: 0, inclinacao: 0, ligada: false };
  aoMudar: () => void = () => {};
  readonly campoDeAgora: () => Cenario = () => this.c;
  private palco: Palco;
  private readonly rede: (nivel: number) => ArrayLike<number> | undefined;
  private readonly voo = new Campo(1, true);
  private readonly ritmo: Partial<Record<Fonte, number>> = {};
  private readonly sabe = { reto: false, arco: false };
  private fonte: Fonte = "ponteiro";
  private semente = 1;
  private jogadas: Cenario[] = [];
  private c!: Cenario;
  private t = 0;
  private demora = 0;
  private parado = false;
  private receber = { x: 0, y: 0 };

  /** @param rede a adversária de cada nível, ou `undefined` enquanto o treino não chegou nela */
  constructor(palco: Palco, rede: (nivel: number) => ArrayLike<number> | undefined) {
    this.palco = palco;
    this.rede = rede;
  }

  trocarPalco(palco: Palco): void {
    palco.gente.length = 0;
    palco.gente.push(...this.palco.gente);
    this.palco = palco;
    this.montar();
  }

  comecar(semente: number, parado = false): void {
    this.semente = semente;
    this.parado = parado;
    this.jogadas = rodadas(semente);
    this.marcas = [[], []];
    this.rodada = 0;
    this.vez = 0;
    const novo = (cor: number, x: number, y: number, tamanho: number): Pessoa => ({ x, y, olha: 0, humor: "esperando", quanto: 0, fase: cor * 2.3, cor, tamanho, lado: 1 });
    const g = this.palco.gente;
    g.length = 0;
    g.push(novo(3, NA_VEZ.x, NA_VEZ.y, 1.15), novo(1, 0, 2.6, 0), novo(0, 0, 20, 1.5), novo(5, ESPERA.x, ESPERA.y, 1.15));
    this.mirar();
  }

  /** Lança com esta fonte sem ter o ritmo dela? Então o próximo disco é de aquecimento. */
  usar(fonte: Fonte): void {
    if (this.estado !== "mirar" || this.vez) return;
    this.fonte = fonte;
    const falta = fonte !== "teclado" && !this.ritmo[fonte];
    if (falta !== this.aquecendo) {
      this.aquecendo = falta;
      this.mirar();
    }
  }

  private mirar(recado: Recado = ""): void {
    this.estado = "mirar";
    this.vez = 0;
    this.t = 0;
    this.recado = recado;
    this.c = this.aquecendo ? aquecimento(this.semente) : this.jogadas[this.rodada]!;
    this.mira.ligada = false;
    this.palco.mostrar(undefined);
    this.montar();
    this.aoMudar();
  }

  private montar(): void {
    const { c, palco } = this;
    const jeito = this.jeito;
    palco.olhar(jeito.mira, this.parado);
    palco.ventos([c]);
    palco.aro(0, c.x, c.y, 1.5, CORES.CREME);
    palco.quantosAros(1);
    const recebe = palco.gente[2]!;
    recebe.x = c.x;
    recebe.y = c.y;
    const marca = palco.gente[1]!;
    marca.tamanho = c.marcador ? 1.15 : 0;
    marca.x = c.mx;
    marca.y = c.my;
    marca.olha = Math.PI + Math.atan2(c.mx, c.my);
    sente(marca, "marcando", 1);
  }

  private get jeito(): Jeito {
    return this.palco.largura < this.palco.altura * 0.9 ? EM_PE : DEITADA;
  }

  reenquadrar(): void {
    this.palco.olhar(this.jeito.mira, true);
  }

  /** Quanto o ângulo na tela é mais aberto que o ângulo no campo. */
  private get achata(): number {
    const a = this.palco.naTela(0, 0.3, 1);
    const ax = a.x;
    const ay = a.y;
    const b = this.palco.naTela(20 * Math.sin(20 * GRAU), 20 * Math.cos(20 * GRAU), 1);
    return Math.tan(20 * GRAU) / Math.max((b.x - ax) / Math.max(ay - b.y, 1), 0.05);
  }

  private get ladoDela(): number {
    const rede = this.rede(this.nivel);
    return rede ? Math.sign(decidir(rede, this.c).giro) : 1;
  }

  get podeLancar(): boolean {
    return this.estado === "mirar" && this.vez === 0 && this.t > 0.25;
  }

  /** O exemplo animado do gesto: aparece na primeira vez de cada jeito, reto e em arco, e some no primeiro toque. */
  get ensina(): boolean {
    return this.estado === "mirar" && this.fonte === "ponteiro" && !this.sabe[this.c.marcador ? "arco" : "reto"] && (this.aquecendo || this.c.marcador);
  }

  /** A pessoa pôs a mão: o exemplo já fez o que tinha de fazer. */
  tocou(): void {
    if (!this.ensina) return;
    this.sabe[this.c.marcador ? "arco" : "reto"] = true;
    this.aoMudar();
  }

  /** O gesto não valeu, e o disco continua na mão. */
  falhou(porque: Falha | "fora"): void {
    if (!this.podeLancar) return;
    this.recado = porque;
    this.aoMudar();
  }

  /**
   * O gesto acabou. Pontos na unidade de `lerGesto`: 1 é o lado menor da área.
   * @param fora a mão terminou na borda da tela, onde o ponteiro para mesmo com a mão andando
   */
  gesto(pontos: Ponto[], fonte: Fonte, lado = this.lado, fora = false): void {
    if (!this.podeLancar) return;
    this.lado = lado;
    const { r, ritmo } = this.ler(pontos, fonte, lado);
    if (ritmo) this.ritmo[fonte] = ritmo;
    if (!r.ok) return this.falhou(fora && r.motivo !== "para-tras" ? "fora" : r.motivo);
    this.soltar(r.lancamento, r.mao < r.pico * 0.5);
  }

  /** Do gesto para o lançamento, com a perspectiva da tela e o ritmo da pessoa. */
  private ler(pontos: Ponto[], fonte: Fonte, lado: 1 | -1): { r: Resultado; ritmo: number | undefined } {
    const achata = fonte === "camera" ? 0.6 : this.achata;
    let ritmo = this.ritmo[fonte];
    if (!ritmo) {
      // o primeiro disco mostra o embalo natural da pessoa, e é ele que vira a força certa
      const cru = doGesto(pontos, lado, 1, achata);
      if (cru.ok) ritmo = Math.min(Math.max(cru.mao / maoBoa(this.c, lado), 0.45), 2.6);
    }
    return { r: doGesto(pontos, lado, ritmo ?? 1, achata), ritmo };
  }

  /** No que daria este gesto, sem lançar o disco. Quem usa é o modo de filmar. */
  ensaiar(pontos: Ponto[], lado: 1 | -1): Pegada | undefined {
    const { r } = this.ler(pontos, "ponteiro", lado);
    if (!r.ok) return undefined;
    this.voo.lancar(0, r.lancamento, this.c);
    this.voo.voar();
    return quemPega(this.voo, 0, this.c);
  }

  /** Vai direto para a rodada `n`, de 0 a 4. Também é só para filmar. */
  pular(n: number): void {
    this.aquecendo = false;
    this.rodada = n;
    this.mirar();
  }

  /** O lançamento de quem joga no teclado. */
  tecla(tecla: string): boolean {
    if (!this.podeLancar) return false;
    const m = this.mira;
    const passo = { ArrowLeft: ["direcao", -2 * GRAU], ArrowRight: ["direcao", 2 * GRAU], ArrowUp: ["forca", 0.5], ArrowDown: ["forca", -0.5], a: ["inclinacao", -4 * GRAU], d: ["inclinacao", 4 * GRAU] } as const;
    if (tecla === "f") this.lado = this.lado > 0 ? -1 : 1;
    else if (tecla === " " || tecla === "Enter") {
      this.soltar(braco(m.forca, m.direcao, m.inclinacao, this.lado));
      return true;
    } else if (tecla in passo) {
      const [qual, quanto] = passo[tecla as keyof typeof passo];
      const [de, ate] = LIMITES[qual];
      m[qual] = Math.min(Math.max(m[qual] + quanto, de), ate);
    } else return false;
    this.usar("teclado");
    this.sabe.reto = this.sabe.arco = true;
    m.ligada = true;
    this.aoMudar();
    return true;
  }

  /** @param freou a mão perdeu metade do embalo antes de soltar */
  private soltar(l: Lancamento, freou = false): void {
    const { c, voo, palco } = this;
    this.lado = l.giro > 0 ? 1 : -1;
    voo.lancar(0, l, c);
    voo.voar();
    const p = (this.ultima = quemPega(voo, 0, c));
    if (p.bateu) p.quando = voo.quando[0]!;
    // corre para onde o disco vai estar, até onde a perna deixa
    const longe = Math.hypot(p.x - c.x, p.y - c.y);
    const corre = p.bateu ? 0 : Math.min(longe, CORRE_ATE) / (longe || 1);
    this.receber.x = c.x + (p.x - c.x) * corre;
    this.receber.y = c.y + (p.y - c.y) * corre;
    palco.mostrar(umVoo(voo, p, this.vez ? 5 : 0));
    palco.ajustar({ cauda: 1.4, abre: 5, largura: 0.46, raio: 0.3 });
    palco.relogio(0);
    const v = this.jeito.voo;
    if (!this.parado) palco.olhar({ ...v, para: [c.x * 0.45, v.para[1], v.para[2]] });
    this.recado = p.pegou ? "pegou" : this.vez ? "" : porQueErrou(l, c);
    // faltou força porque a mão freou: pedir mais rapidez não ajuda, pedir para não frear ajuda
    if (this.recado === "devagar" && freou) this.recado = "parou";
    this.estado = "voo";
    this.t = this.parado ? p.quando : 0;
    this.mira.ligada = false;
    this.aoMudar();
  }

  private resolver(): void {
    const p = this.ultima!;
    if (this.aquecendo) {
      if (p.pegou) this.recado = "aqueceu";
    } else this.marcas[this.vez][this.rodada] = p.pegou;
    this.estado = "respiro";
    this.t = 0;
    this.demora = this.vez ? 1.3 : p.pegou ? 1.5 : 2.6;
    this.aoMudar();
  }

  private seguir(): void {
    if (this.aquecendo) {
      this.aquecendo = false;
      return this.mirar();
    }
    if (!this.vez) {
      this.vez = 1;
      this.estado = "armar";
      this.esperando = false;
      this.t = 0;
      this.palco.mostrar(undefined);
      this.montar();
      return this.aoMudar();
    }
    this.vez = 0;
    if (++this.rodada < RODADAS) return this.mirar();
    this.rodada = RODADAS - 1;
    this.estado = "fim";
    this.t = 0;
    this.palco.mostrar(undefined);
    this.montar();
    this.aoMudar();
  }

  get pontos(): [number, number] {
    return [this.marcas[0].filter(Boolean).length, this.marcas[1].filter(Boolean).length];
  }

  /** Ganhou e ainda tem rede mais treinada para enfrentar? */
  get subiu(): boolean {
    const [eu, ela] = this.pontos;
    return eu > ela && this.nivel < ADVERSARIAS.length - 1;
  }

  avancar(dt: number): void {
    this.t += dt;
    if (this.estado === "armar" && this.t > (this.parado ? 0.4 : 1)) {
      const rede = this.rede(this.nivel);
      if (rede) this.soltar(decidir(rede, this.c));
      else if (!this.esperando) {
        this.esperando = true;
        this.aoMudar();
      }
    } else if (this.estado === "voo" && this.t >= this.ultima!.quando) this.resolver();
    else if (this.estado === "respiro" && this.t > this.demora) this.seguir();
    this.arrumar(dt);
  }

  private arrumar(dt: number): void {
    const { t, estado, palco, c, receber } = this;
    const g = palco.gente;
    const espera = palco.largura < palco.altura * 0.9 ? ESPERA_EM_PE : ESPERA;
    const anda = this.parado ? 1 : 1 - Math.exp(-dt * 7);
    for (const q of [0, 1] as const) {
      const p = g[q ? 3 : 0]!;
      const onde = q === this.vez ? NA_VEZ : espera;
      p.x += (onde.x - p.x) * anda;
      p.y += (onde.y - p.y) * anda;
      if (estado === "fim") {
        const [eu, ela] = this.pontos;
        const ganhou = q ? ela > eu : eu > ela;
        sente(p, ganhou ? "feliz" : eu === ela ? "esperando" : "triste", suave(t / 0.4));
        p.olha = Math.PI;
        continue;
      }
      p.olha = 0;
      if (q !== this.vez) sente(p, "esperando", 1);
      else if (estado === "mirar") sente(p, "lancando", 0, this.lado);
      else if (estado === "armar") sente(p, "lancando", 0, this.ladoDela);
      else sente(p, "lancando", estado === "voo" ? suave(t / 0.12 + 0.3) : 1, this.lado);
    }
    const r = g[2]!;
    r.olha = Math.PI + Math.atan2(r.x, r.y);
    if (estado === "mirar" || estado === "armar" || estado === "fim") {
      r.x += (c.x - r.x) * anda;
      r.y += (c.y - r.y) * anda;
      sente(r, "esperando", 1);
      return;
    }
    const p = this.ultima!;
    const k = estado === "respiro" ? 1 : suave((t - REACAO) / Math.max(p.quando - REACAO - 0.1, 0.1));
    r.x = c.x + (receber.x - c.x) * k;
    r.y = c.y + (receber.y - c.y) * k;
    const falta = p.quando - t;
    if (estado === "respiro") sente(r, p.pegou ? "feliz" : "triste", suave(t / 0.25));
    else if (p.pegou && falta < 0.4) sente(r, "pegando", suave(1 - falta / 0.4), p.x > c.x ? 1 : -1);
    else if (t > REACAO && Math.hypot(receber.x - r.x, receber.y - r.y) > 0.3) {
      sente(r, "correndo", 1);
      r.olha = Math.atan2(receber.x - c.x, receber.y - c.y);
    } else sente(r, "esperando", 1);
    palco.aro(0, c.x, c.y, 1.5, estado === "respiro" && p.pegou ? CORES.MOSTARDA : CORES.CREME);
    palco.quantosAros(1);
    palco.relogio(estado === "respiro" ? p.quando + t : t);
  }
}
