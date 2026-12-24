/**
 * A vez da pessoa: primeiro um passo a passo jogável, de três lançamentos, e depois a partida de cinco
 * discos contra a IA, no mesmo campo e com o mesmo vento. A IA é a que acabou de treinar neste aparelho; se
 * o treino ainda não chegou nela, o jogo começa e ela se atrasa.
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
import { atras, nivelar, type Olhar, type Palco } from "./palco.ts";
import { umVoo } from "./quadro.ts";
import { AJUDA_NA_PARTIDA, ARCO, CORRE_ATE, LICOES, REACAO, RODADAS, ajudar, barrigaDe, doGesto, maoBoa, porQueErrou, quemPega, rodadas, type Motivo, type Pegada } from "./regra.ts";
import { CORES } from "./tema.ts";
import type { EstadoDaCamera } from "./camera.ts";

const GRAU = Math.PI / 180;
export type Vez = 0 | 1;
export type Fonte = "ponteiro" | "camera" | "teclado";
/** `pronto` é o respiro entre o passo a passo e a partida */
export type Estado = "mirar" | "armar" | "voo" | "respiro" | "pronto" | "fim";
export type Recado = Motivo | Falha | "fora" | "bateu" | "reto" | "pegou" | "";

const DEITADA: Olhar = nivelar([0, 3.6, 8.6], [0, -14], 34, HORIZONTE.deitada);
const emPe = (aspecto: number): Olhar => atras(0, 4.6, [0, -14], aspecto, HORIZONTE.emPe);
/** o pé de pivô de quem lança fica na origem do campo */
const NA_VEZ = { x: 0, y: 0 };
/** quem espera a vez fica fora do caminho do gesto; em tela estreita não cabe, e sai de cena */
const ESPERA = { x: -4, y: 1.4 };
/** no fim, os dois lado a lado */
const NO_FIM = [{ x: -0.95, y: 0 }, { x: 0.95, y: 0 }] as const;
/** na câmera a mira é bem mais solta, e a ajuda acompanha */
export const AJUDA_NA_CAMERA = 1;

export class Jogo {
  nivel = 0;
  estado: Estado = "mirar";
  vez: Vez = 0;
  /** de 0 a 4 */
  rodada = 0;
  /** em qual dos três passos está, ou `undefined` na partida */
  licao: number | undefined;
  marcas: [boolean[], boolean[]] = [[], []];
  recado: Recado = "";
  /** é a vez da IA, e ela ainda está treinando */
  esperando = false;
  ultima: Pegada | undefined;
  /** de que mão o disco vai sair: 1 forehand, -1 backhand */
  lado: 1 | -1 = 1;
  /** a mira de quem joga no teclado */
  mira = { forca: 13, direcao: 0, inclinacao: 0, ligada: false };
  fonte: Fonte = "ponteiro";
  /** o que a câmera está vendo, para a instrução certa aparecer */
  camera: EstadoDaCamera = "desligada";
  aoMudar: () => void = () => {};
  readonly campoDeAgora: () => Cenario = () => this.c;
  private palco: Palco;
  private readonly rede: (nivel: number) => ArrayLike<number> | undefined;
  private readonly voo = new Campo(1, true);
  private readonly ritmo: Partial<Record<Fonte, number>> = {};
  private readonly sabe = { reto: false, arco: false };
  /** a pessoa já pôs a mão neste disco: o exemplo some */
  private tocado = false;
  /** quantas vezes errou este passo: a ajuda cresce com elas */
  private erros = 0;
  private fezArco = false;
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

  /** @param passoAPasso começa pelos três lançamentos guiados, ou vai direto para a partida */
  comecar(semente: number, passoAPasso: boolean, parado = false): void {
    this.parado = parado;
    this.jogadas = rodadas(semente);
    this.marcas = [[], []];
    this.rodada = 0;
    this.vez = 0;
    this.licao = passoAPasso ? 0 : undefined;
    this.erros = 0;
    const novo = (cor: number, x: number, y: number, tamanho: number): Pessoa => ({ x, y, olha: 0, humor: "esperando", quanto: 0, fase: cor * 2.3, cor, tamanho, lado: 1 });
    const g = this.palco.gente;
    g.length = 0;
    g.push(novo(3, NA_VEZ.x, NA_VEZ.y, 1.15), novo(1, 0, 2.6, 0), novo(0, 0, 20, 1.6), novo(5, ESPERA.x, ESPERA.y, 0));
    this.palco.linhas(true);
    this.mirar();
    this.reenquadrar();
  }

  /** Pula o que falta do passo a passo. */
  irParaPartida(): void {
    this.licao = undefined;
    this.estado = "pronto";
    this.vez = 0;
    this.t = 0;
    this.recado = "";
    this.palco.mostrar(undefined);
    this.c = this.jogadas[0]!;
    this.montar();
    this.aoMudar();
  }

  /** De onde vem o gesto: mouse e dedo, teclado ou a mão na câmera. */
  usar(fonte: Fonte): void {
    if (fonte === this.fonte) return;
    this.fonte = fonte;
    this.mira.ligada = false;
    this.aoMudar();
  }

  private mirar(recado: Recado = ""): void {
    this.estado = "mirar";
    this.vez = 0;
    this.t = 0;
    this.recado = recado;
    this.tocado = false;
    this.c = this.licao === undefined ? this.jogadas[this.rodada]! : LICOES[this.licao]!;
    this.mira.ligada = false;
    this.palco.mostrar(undefined);
    this.montar();
    this.aoMudar();
  }

  private montar(): void {
    const { c, palco } = this;
    palco.ventos(c.ventoX || c.ventoY ? [c] : []);
    palco.aro(0, c.x, c.y, 1.2, CORES.CREME);
    palco.quantosAros(1);
    const [, marca, recebe] = palco.gente as [Pessoa, Pessoa, Pessoa];
    recebe.x = c.x;
    recebe.y = c.y;
    marca.tamanho = c.marcador && this.estado !== "fim" ? 1.15 : 0;
    marca.x = c.mx;
    marca.y = c.my;
    marca.olha = Math.PI + Math.atan2(c.mx, c.my);
    sente(marca, "marcando", 1);
  }

  reenquadrar(): void {
    const aspecto = this.palco.largura / this.palco.altura;
    this.palco.olhar(aspecto < 0.9 ? emPe(aspecto) : DEITADA, true);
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

  /** Este disco pede curva: é o passo da curva, ou tem marcador na frente. */
  get pedeArco(): boolean {
    return this.licao === 1 || this.c.marcador;
  }

  /** O exemplo animado do gesto: em todo passo, até a pessoa pôr a mão. Na partida, só para quem pulou o passo a passo. */
  get ensina(): boolean {
    return this.estado === "mirar" && this.fonte === "ponteiro" && !this.tocado && (this.licao !== undefined || !this.sabe[this.pedeArco ? "arco" : "reto"]);
  }

  /** A pessoa pôs a mão: o exemplo já fez o que tinha de fazer. */
  tocou(): void {
    this.tocado = true;
    if (this.fonte === "camera") this.recado = "";
    this.sabe[this.pedeArco ? "arco" : "reto"] = true;
    this.aoMudar();
  }

  /** Na câmera a pessoa abriu a mão sem jogar: o disco volta para quem lança. */
  devolveu(): void {
    this.tocado = false;
    this.aoMudar();
  }

  /** O gesto não valeu, e o disco continua na mão. */
  falhou(porque: Falha | "fora"): void {
    if (!this.podeLancar) return;
    this.recado = porque;
    this.tocado = false;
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
    this.fezArco = Math.abs(barrigaDe(pontos)) > ARCO;
    this.soltar(ajudar(r.lancamento, this.c, this.folga(fonte)), r.mao < r.pico * 0.5);
  }

  /** O quanto a mira é ajudada: muito no passo a passo e quase nada na partida, que vale ponto. */
  private folga(fonte: Fonte): number {
    if (this.licao === undefined) return fonte === "camera" ? AJUDA_NA_CAMERA : AJUDA_NA_PARTIDA;
    // com marcador, o risco reto tem de bater nele: é assim que se descobre o arco. Depois de dois erros, ajuda igual
    if (this.licao === 2 && !this.fezArco && this.erros < 2) return 0;
    return 1 + this.erros * 0.3;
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

  /** No que daria este gesto, sem ajuda e sem lançar o disco. Quem usa é o modo de filmar. */
  ensaiar(pontos: Ponto[], lado: 1 | -1): Pegada | undefined {
    const { r } = this.ler(pontos, "ponteiro", lado);
    if (!r.ok) return undefined;
    this.voo.lancar(0, r.lancamento, this.c);
    this.voo.voar();
    return quemPega(this.voo, 0, this.c);
  }

  /** Vai direto para o passo `n` (0 a 2) ou para a rodada `n` (0 a 4). Só para filmar e testar. */
  pular(n: number, passo = false): void {
    this.licao = passo ? n : undefined;
    if (!passo) this.rodada = n;
    this.erros = 0;
    this.mirar();
  }

  /** O lançamento de quem joga no teclado. */
  tecla(tecla: string): boolean {
    if (!this.podeLancar) return false;
    const m = this.mira;
    const passo = { ArrowLeft: ["direcao", -2 * GRAU], ArrowRight: ["direcao", 2 * GRAU], ArrowUp: ["forca", 0.5], ArrowDown: ["forca", -0.5], a: ["inclinacao", -4 * GRAU], d: ["inclinacao", 4 * GRAU] } as const;
    if (tecla === "f") this.lado = this.lado > 0 ? -1 : 1;
    else if (tecla === " " || tecla === "Enter") {
      this.usar("teclado");
      this.fezArco = Math.abs(m.inclinacao) > 9 * GRAU;
      this.soltar(ajudar(braco(m.forca, m.direcao, m.inclinacao, this.lado), this.c, this.folga("teclado")));
      return true;
    } else if (tecla in passo) {
      const [qual, quanto] = passo[tecla as keyof typeof passo];
      const [de, ate] = LIMITES[qual];
      m[qual] = Math.min(Math.max(m[qual] + quanto, de), ate);
    } else return false;
    this.usar("teclado");
    this.sabe.reto = this.sabe.arco = true;
    this.recado = "";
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
    palco.ajustar({ cauda: 1.4, abre: 5, largura: 0.42, raio: 0.27 });
    palco.relogio(0);
    this.recado = this.vez ? "" : p.pegou ? "pegou" : p.bateu ? "bateu" : porQueErrou(l, c);
    // faltou força porque a mão freou: pedir mais rapidez não ajuda, pedir para não frear ajuda
    if (this.recado === "devagar" && freou) this.recado = "parou";
    this.estado = "voo";
    this.t = this.parado ? p.quando : 0;
    this.mira.ligada = false;
    this.aoMudar();
  }

  private resolver(): void {
    const p = this.ultima!;
    if (this.licao === undefined) this.marcas[this.vez][this.rodada] = p.pegou;
    // no passo da curva, reto não vale: a pessoa só passa depois de ver o disco dobrar
    else if (this.licao === 1 && p.pegou && !this.fezArco && this.erros < 3) this.recado = "reto";
    this.estado = "respiro";
    this.t = 0;
    // no passo a passo o motivo do erro continua na tela depois; na partida e na câmera, só durante o respiro
    const some = this.licao === undefined || this.fonte === "camera";
    this.demora = this.vez || (p.pegou && this.recado !== "reto") ? 1.5 : some ? 2.8 : 1.8;
    this.aoMudar();
  }

  private seguir(): void {
    if (this.licao !== undefined) {
      if (this.recado !== "pegou") {
        this.erros++;
        // o motivo do erro fica na tela enquanto a pessoa tenta de novo
        return this.mirar(this.fonte === "camera" ? "" : this.recado);
      }
      this.erros = 0;
      // na câmera o que se aprende é pegar e soltar, e um disco basta
      if (++this.licao < (this.fonte === "camera" ? 1 : LICOES.length)) return this.mirar();
      return this.irParaPartida();
    }
    if (!this.vez) {
      this.vez = 1;
      this.estado = "armar";
      this.esperando = false;
      this.recado = "";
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

  /** Ganhou e ainda tem IA mais treinada para enfrentar? */
  get subiu(): boolean {
    const [eu, ela] = this.pontos;
    return eu > ela && this.nivel < ADVERSARIAS.length - 1;
  }

  avancar(dt: number): void {
    this.t += dt;
    if (this.estado === "pronto" && this.t > 2.4) this.mirar();
    else if (this.estado === "armar" && this.t > (this.parado ? 0.4 : 1)) {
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
    const estreita = palco.largura < palco.altura * 0.9;
    const anda = this.parado ? 1 : 1 - Math.exp(-dt * 7);
    for (const q of [0, 1] as const) {
      const p = g[q ? 3 : 0]!;
      const onde = estado === "fim" ? NO_FIM[q] : q === this.vez ? NA_VEZ : ESPERA;
      const cabe = q === this.vez || estado === "fim" || (!estreita && this.licao === undefined);
      p.tamanho = cabe ? 1.15 : 0;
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
      // no exemplo e enquanto a pessoa arrasta, o disco está no dedo ou na mão da câmera
      const naMao = estado === "mirar" && !this.ensina && !(this.tocado && this.fonte !== "teclado");
      const comDisco = q === this.vez && (estado === "armar" || naMao);
      p.disco = comDisco ? (q ? 5 : 0) : undefined;
      if (q !== this.vez || estado === "pronto") sente(p, "esperando", 1);
      else if (estado === "mirar") sente(p, "lancando", 0, this.lado);
      else if (estado === "armar") sente(p, "lancando", 0, this.ladoDela);
      else sente(p, "lancando", estado === "voo" ? suave(t / 0.12 + 0.3) : 1, this.lado);
    }
    const r = g[2]!;
    r.olha = Math.PI + Math.atan2(r.x, r.y);
    r.disco = undefined;
    if (estado === "mirar" || estado === "armar" || estado === "pronto" || estado === "fim") {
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
    // o disco que chegou passa para a mão de quem pegou
    palco.ajustar({ raio: estado === "respiro" && p.pegou ? 0 : 0.27 });
    if (estado === "respiro") {
      sente(r, p.pegou ? "feliz" : "triste", suave(t / 0.25));
      if (p.pegou) r.disco = this.vez ? 5 : 0;
    }
    else if (p.pegou && falta < 0.4) sente(r, "pegando", suave(1 - falta / 0.4), p.x > c.x ? 1 : -1);
    else if (t > REACAO && Math.hypot(receber.x - r.x, receber.y - r.y) > 0.3) {
      sente(r, "correndo", 1);
      r.olha = Math.atan2(receber.x - c.x, receber.y - c.y);
    } else sente(r, "esperando", 1);
    palco.aro(0, c.x, c.y, 1.2, estado === "respiro" && p.pegou ? CORES.MOSTARDA : CORES.CREME);
    palco.quantosAros(1);
    palco.relogio(estado === "respiro" ? p.quando + t : t);
  }
}
