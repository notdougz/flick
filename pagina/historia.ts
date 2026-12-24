/**
 * A abertura: um jogador, uma pessoa esperando, um disco por vez. Quatro lançamentos da mesma rede para a
 * mesma pessoa, com o que ela sabia depois de tantos lançamentos de treino. Nada é ensaiado: o voo é o da
 * rede naquele ponto do treino, sem mexida nenhuma, e quem treina é este aparelho.
 *
 * O lugar de quem recebe foi escolhido porque ali os quatro voos contam a história: o primeiro passa a
 * 8,0 m, o segundo a 5,6 m, o terceiro a 1,9 m, e o último faz a curva e chega na mão
 * (testes/historia.test.ts confere).
 */
import { ALCANCE, Campo, SEGUNDOS_POR_PONTO, type Cenario } from "../src/campo.ts";
import { decidir } from "../src/rede.ts";
import { DISCOS_POR_LEVA } from "../src/treino.ts";
import { HORIZONTE, sente, suave } from "./aula.ts";
import { atras, nivelar, type Palco } from "./palco.ts";
import type { Pessoa } from "./pose.ts";
import { umVoo } from "./quadro.ts";
import { CORES } from "./tema.ts";

const RUMO = (-27 * Math.PI) / 180;
/** quem recebe: a 15 m, para a esquerda, com a mão na altura da cintura e uma brisa de 2,8 m/s */
export const ALVO: Cenario = { x: 15 * Math.sin(RUMO), y: 15 * Math.cos(RUMO), z: 1, ventoX: -2, ventoY: -2, marcador: false, mx: 0, my: 0 };
/** depois de quantas levas de treino sai cada lançamento da abertura */
export const LEVAS = [0, 5, 15, 30] as const;
/** a tentativa que a página anuncia: os lançamentos de treino que a rede já fez, e 1 para a rede crua */
export const TENTATIVAS = LEVAS.map((l) => l * DISCOS_POR_LEVA || 1);

/** em segundos: o número novo fica para ler enquanto o braço arma, o disco voa no máximo isto na tela, e o resultado fica */
const ARMAR = 1.3;
const VOO = 1.75;
const LER = 1.5;
/** antes do primeiro lançamento, o tempo de ler com calma o que a página é */
const TITULO = 2.6;

/** atrás de quem lança e um passo para a direita: os dois cabem na mesma coluna do celular */
const DEITADA = nivelar([1.5, 4, 10.1], [-4.6, -14], 35, HORIZONTE.deitada);
const emPe = (aspecto: number) => ({ ...atras(1.7, 4, [-4.4, -14], aspecto, HORIZONTE.emPe), sol: -58 });

export interface Tentativa {
  numero: number;
  voos: ReturnType<typeof umVoo>;
  naMao: boolean;
  /** a que distância passou de quem recebe, em metros */
  erro: number;
  /** quando o voo da tela acaba, em segundos do disco */
  fim: number;
  /** o caminho no campo: x, y e z, um ponto a cada 40 ms */
  caminho: [number, number, number][];
}

/** Lança para o alvo com a rede `pesos`, sem mexer em nada. */
export function tentar(pesos: ArrayLike<number>, numero: number): Tentativa {
  const campo = new Campo(1, true);
  campo.lancar(0, decidir(pesos, ALVO), ALVO);
  campo.voar();
  const erro = campo.erro[0]!;
  const naMao = erro <= ALCANCE;
  const pontos = campo.pontos[0]!;
  const fim = naMao ? campo.quando[0]! : (pontos - 1) * SEGUNDOS_POR_PONTO;
  const caminho = Array.from({ length: Math.min(Math.ceil(fim / SEGUNDOS_POR_PONTO) + 1, pontos) }, (_, p) => Array.from(campo.trilhas!.subarray(p * 6, p * 6 + 3)) as [number, number, number]);
  return { numero, naMao, erro, fim, caminho, voos: umVoo(campo, { pegou: naMao, bateu: false, quando: fim }, naMao ? 0 : 3) };
}

export type Verso = { numero: number; resultado: "" | "errou" | "na-mao" };

export class Historia {
  /** qual das quatro está na tela */
  qual = 0;
  acabou = false;
  /** chamado quando muda o que está escrito, e quando a história acaba */
  aoMudar: (v: Verso) => void = () => {};
  /** as tentativas que já erraram, para o rastro apagadinho */
  readonly passadas: Tentativa[] = [];
  private palco: Palco;
  private readonly rede: (leva: number) => ArrayLike<number> | undefined;
  private atual: Tentativa | undefined;
  private t = 0;
  private resolvida = false;
  /** quanto quem lança espera com o disco na mão */
  private armar = TITULO + ARMAR;

  constructor(palco: Palco, rede: (leva: number) => ArrayLike<number> | undefined) {
    this.palco = palco;
    this.rede = rede;
  }

  /** @param emCena é ela que está na tela, e não o jogo? */
  trocarPalco(palco: Palco, emCena: boolean): void {
    this.palco = palco;
    if (!emCena) return;
    this.entrar();
    if (this.atual && this.t >= this.armar) palco.mostrar(this.atual.voos);
  }

  /** Do começo, de novo. */
  recomecar(): void {
    this.qual = this.passadas.length = this.t = 0;
    this.atual = undefined;
    this.acabou = this.resolvida = false;
    // quem está vendo de novo já leu o título
    this.armar = ARMAR;
    this.entrar();
  }

  /** Põe os dois em campo e a câmera no lugar. */
  entrar(): void {
    const { palco } = this;
    const novo = (cor: number, x: number, y: number, tamanho: number, olha: number): Pessoa => ({ x, y, olha, humor: "esperando", quanto: 1, fase: cor * 2.3, cor, tamanho, lado: 1 });
    palco.gente.length = 0;
    palco.gente.push(novo(3, 0, 0, 1.15, 0), novo(1, 0, 2.6, 0, 0), novo(0, ALVO.x, ALVO.y, 1.65, Math.PI + RUMO));
    palco.ventos([]);
    palco.linhas(true);
    palco.ajustar({ cauda: 1.5, abre: 4, largura: 0.42, raio: 0.27 });
    palco.aro(0, ALVO.x, ALVO.y, 1, CORES.CREME);
    palco.quantosAros(1);
    this.reenquadrar();
  }

  reenquadrar(): void {
    const aspecto = this.palco.largura / this.palco.altura;
    this.palco.olhar(aspecto < 0.9 ? emPe(aspecto) : DEITADA, true);
  }

  /** Vai direto para o fim: o último disco na mão e, no campo, o rastro dos que erraram. */
  pular(): void {
    this.qual = LEVAS.length - 1;
    this.atual = undefined;
    this.armar = ARMAR;
    this.t = ARMAR + VOO;
    this.resolvida = false;
  }

  avancar(dt: number): void {
    if (!this.atual) {
      const pesos = this.rede(LEVAS[this.qual]!);
      // o treino deste aparelho ainda não chegou lá: quem lança espera com o disco na mão
      if (!pesos) return this.posar(-1);
      // quem pulou ainda não viu as outras: o rastro delas entra de uma vez
      for (let i = this.passadas.length; i < this.qual; i++) this.passadas.push(tentar(this.rede(LEVAS[i]!)!, TENTATIVAS[i]!));
      this.atual = tentar(pesos, TENTATIVAS[this.qual]!);
      this.palco.mostrar(undefined);
      this.aoMudar({ numero: this.atual.numero, resultado: "" });
    }
    this.t += dt;
    const { atual } = this;
    // disco que plana demais passa acelerado, para cada tentativa caber no mesmo tempo
    const passo = Math.max(atual.fim / VOO, 1);
    const voo = this.t - this.armar;
    const dura = atual.fim / passo;
    if (voo >= 0 && voo - dt < 0) this.palco.mostrar(atual.voos);
    this.palco.relogio(voo < dura ? Math.max(voo, 0) * passo : atual.fim + (voo - dura));
    if (voo >= dura && !this.resolvida) {
      this.palco.mostrar(atual.voos);
      this.resolvida = true;
      this.acabou = this.qual === LEVAS.length - 1;
      this.aoMudar({ numero: atual.numero, resultado: atual.naMao ? "na-mao" : "errou" });
    }
    this.posar(voo, dura);
    if (!this.acabou && voo > dura + LER) {
      this.passadas.push(atual);
      this.atual = undefined;
      this.qual++;
      this.t = 0;
      this.armar = ARMAR;
      this.resolvida = false;
      this.palco.mostrar(undefined);
    }
  }

  private posar(voo: number, dura = 0): void {
    const [lanca, , recebe] = this.palco.gente as [Pessoa, Pessoa, Pessoa];
    const naMao = this.atual?.naMao;
    lanca.disco = voo < 0 ? (naMao ? 0 : 3) : undefined;
    recebe.disco = undefined;
    // a câmera olha os dois quase de costas: quem lança fica virado para quem recebe
    lanca.olha = RUMO * 0.6;
    if (voo < 0) sente(lanca, "lancando", 0, 1);
    else if (voo < 0.7 || !this.resolvida) sente(lanca, "lancando", suave(voo / 0.14 + 0.3), 1);
    else sente(lanca, naMao ? "feliz" : "triste", suave((voo - dura) / 0.35));
    const falta = dura - voo;
    if (this.resolvida) {
      sente(recebe, naMao ? "feliz" : "triste", suave((voo - dura) / 0.3));
      if (naMao) recebe.disco = 0;
    } else if (naMao && voo > 0 && falta < 0.45) sente(recebe, "pegando", suave(1 - falta / 0.45), -0.6);
    else sente(recebe, "esperando", 1);
    // o disco que chegou passa para a mão de quem pegou
    this.palco.ajustar({ raio: this.resolvida && naMao ? 0 : 0.27 });
    this.palco.aro(0, ALVO.x, ALVO.y, 1, this.resolvida && naMao ? CORES.MOSTARDA : CORES.CREME);
    this.palco.quantosAros(1);
  }
}
