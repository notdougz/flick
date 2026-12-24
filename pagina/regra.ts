/**
 * As regras do jogo, iguais para a pessoa e para a rede: mesmo lugar, mesmo vento, e quem recebe
 * corre do mesmo jeito atrás dos dois discos. O voo é a mesma física do treino, sem empurrãozinho.
 */
import { Campo, PONTOS_POR_TRILHA, SEGUNDOS_POR_PONTO, sortear, type Cenario } from "../src/campo.ts";
import type { Lancamento } from "../src/disco.ts";
import { braco, lerGesto, maoPara, type Ponto, type Resultado } from "../src/gesto.ts";
import { LIMITES } from "../src/rede.ts";
import { Sorte } from "../src/sorte.ts";

const GRAU = Math.PI / 180;
export const RODADAS = 5;
/** quem recebe demora a reagir, corre a esta velocidade e vai no máximo até aqui */
export const REACAO = 0.25;
export const CORRIDA = 5.5;
export const CORRE_ATE = 4;
const BRACO = 1.2;
const ALTO = 2.6;

export interface Pegada {
  pegou: boolean;
  bateu: boolean;
  /** quando a jogada se resolve, em segundos */
  quando: number;
  /** onde o disco estava nessa hora */
  x: number;
  y: number;
  /** quantos metros faltaram para dar */
  faltou: number;
}

/** Dá para chegar no disco? Olha a trilha ponto a ponto e para no primeiro em que dá. */
export function quemPega(campo: Campo, i: number, c: Cenario): Pegada {
  const t = campo.trilhas!;
  const pontos = campo.pontos[i]!;
  const de = i * PONTOS_POR_TRILHA * 6;
  const melhor: Pegada = { pegou: false, bateu: campo.barrado[i]! > 0, quando: (pontos - 1) * SEGUNDOS_POR_PONTO, x: 0, y: 0, faltou: Infinity };
  for (let p = 5; p < pontos; p++) {
    const o = de + p * 6;
    const x = t[o]!;
    const y = t[o + 1]!;
    const z = t[o + 2]!;
    if (z > ALTO) continue;
    const quando = p * SEGUNDOS_POR_PONTO;
    const corre = Math.min(CORRE_ATE, Math.max(quando - REACAO, 0) * CORRIDA);
    const faltou = Math.hypot(x - c.x, y - c.y) - BRACO - corre;
    if (faltou < melhor.faltou) Object.assign(melhor, { faltou: Math.max(faltou, 0), x, y });
    if (faltou <= 0 && !melhor.bateu) return { ...melhor, pegou: true, quando };
  }
  return melhor;
}

/** Cinco jogadas: três de campo aberto e duas com alguém marcando. Perto o bastante para um braço comum. */
export function rodadas(semente: number): Cenario[] {
  const sorte = new Sorte(semente);
  const sai: Cenario[] = [];
  const distancias = [14, 21, 27, 16, 22];
  for (let r = 0; r < RODADAS; r++) {
    const marcada = r >= 3;
    for (;;) {
      const c = sortear(sorte, 1, marcada ? "marcada" : "livre")[0]!;
      const d = Math.hypot(c.x, c.y);
      const a = Math.atan2(c.x, c.y);
      if (Math.abs(d - distancias[r]!) > 3 || Math.abs(a) > 26 * GRAU) continue;
      // quem marca fica no caminho, senão não é marcação
      if (marcada && Math.abs(Math.atan2(c.mx, c.my) - a) > 12 * GRAU) continue;
      sai.push(c);
      break;
    }
  }
  return sai;
}

/** O disco do aquecimento: perto, quase de frente e sem marcador. */
export function aquecimento(semente: number): Cenario {
  const sorte = new Sorte(semente);
  const a = sorte.entre(-10, 10) * GRAU;
  return { x: 17 * Math.sin(a), y: 17 * Math.cos(a), z: 1.3, ventoX: sorte.entre(-1, 1), ventoY: sorte.entre(-1, 1), marcador: false, mx: 0, my: 2.6 };
}

/** Que velocidade de mão chega bem neste campo, mirando reto: o meio das forças que dão certo. */
export function maoBoa(c: Cenario, lado: 1 | -1): number {
  const forcas = Array.from({ length: 33 }, (_, i) => 7.5 + i * 0.5);
  const campo = new Campo(forcas.length, true);
  forcas.forEach((f, i) => campo.lancar(i, braco(f, Math.atan2(c.x, c.y), 0, lado), c));
  campo.voar();
  const boas = forcas.filter((_, i) => quemPega(campo, i, c).pegou);
  return maoPara(boas[Math.floor(boas.length / 2)] ?? 12);
}

/** o arco que a mão desenhou: para onde vai de ponta a ponta, e quanto a barriga dele sai da reta */
function arco(ps: Ponto[]): { rumo: number; barriga: number } {
  const fim = ps.at(-1)!;
  // o preparo desce antes de subir: o arco começa no ponto mais baixo do último segundo
  let i = ps.length - 1;
  for (let k = i; k >= 0 && fim.t - ps[k]!.t < 900; k--) if (ps[k]!.y <= ps[i]!.y) i = k;
  const de = ps[i]!;
  const dx = fim.x - de.x;
  const dy = fim.y - de.y;
  const longe = Math.hypot(dx, dy) || 1;
  let barriga = 0;
  for (let k = i; k < ps.length; k++) {
    const fora = ((ps[k]!.x - de.x) * dy - (ps[k]!.y - de.y) * dx) / longe;
    if (Math.abs(fora) > Math.abs(barriga)) barriga = fora;
  }
  return { rumo: Math.atan2(dx, dy), barriga: barriga / longe };
}

/** o disco sai até tanto para fora da reta, e inclina este tanto a mais para voltar */
const ABRE = 21 * GRAU;
const VOLTA = 1.4;

/**
 * Do gesto na tela para o lançamento. É só leitura da mão: daí para a frente quem manda é a física.
 *
 * `ritmo` é o quanto esta pessoa é mais rápida ou mais lenta que a tabela; sai do disco de aquecimento.
 * `achata` desfaz a perspectiva: quem arrasta em direção à pessoa na tela lança em direção a ela no campo.
 *
 * Arco desenhado é o caminho que a pessoa quer: o disco sai para o lado da barriga, inclinado para
 * voltar. A abertura e a inclinação que dão a volta no marcador saíram de uma busca com 100 campos.
 */
export function doGesto(pontos: Ponto[], lado: 1 | -1, ritmo: number, achata: number): Resultado {
  const r = lerGesto(pontos.map(({ x, y, t }) => ({ x: x / ritmo, y: y / ritmo, t })), lado);
  if (!r.ok) return r;
  const { rumo, barriga } = arco(pontos);
  const k = preso((Math.abs(barriga) - 0.04) / 0.08, [0, 1]);
  const l = r.lancamento;
  const reto = l.direcao * (1 - k) + rumo * k;
  const abre = k * ABRE * Math.tanh(barriga / 0.13);
  const inclina = (l.inclinacao - lado * 3 * GRAU) * (1 - k) - VOLTA * abre;
  return { ...r, lancamento: braco(l.forca, Math.atan(Math.tan(preso(reto, [-80 * GRAU, 80 * GRAU])) * achata) + abre, inclina, lado) };
}

export type Motivo = "devagar" | "forte" | "esquerda" | "direita" | "inclinou" | "faltou-curva" | "vento";

const preso = (v: number, [de, ate]: readonly [number, number]) => Math.min(Math.max(v, de), ate);

/**
 * Por que errou, de verdade: refaz o mesmo lançamento mudando uma coisa por vez e fica com a menor
 * mudança que faria o disco chegar na mão.
 */
export function porQueErrou(l: Lancamento, c: Cenario): Motivo {
  const troca: { motivo: Motivo; custo: number; l: Lancamento }[] = [];
  const poe = (motivo: Motivo, custo: number, muda: Partial<Lancamento>) => troca.push({ motivo, custo, l: { ...l, ...muda } });
  for (const k of [0.08, 0.16, 0.25, 0.4, 0.6]) {
    poe("devagar", k / 0.2, { forca: preso(l.forca * (1 + k), LIMITES.forca), giro: l.giro * (1 + k) });
    poe("forte", k / 0.2, { forca: preso(l.forca * (1 - k * 0.75), LIMITES.forca), giro: l.giro * (1 - k * 0.75) });
  }
  for (const g of [4, 8, 13, 20, 30]) {
    poe("esquerda", g / 9, { direcao: l.direcao + g * GRAU });
    poe("direita", g / 9, { direcao: l.direcao - g * GRAU });
  }
  if (Math.abs(l.inclinacao) > 9 * GRAU) for (const f of [0.6, 0.3, 0]) poe("inclinou", (1 - f) * 1.1, { inclinacao: l.inclinacao * f });
  for (const g of [12, 20, 28]) for (const s of [-1, 1]) if (c.marcador) poe("faltou-curva", g / 14, { inclinacao: preso(l.inclinacao + s * g * GRAU, LIMITES.inclinacao), direcao: l.direcao - s * g * 0.8 * GRAU });
  const campo = new Campo(troca.length, true);
  troca.forEach((t, i) => campo.lancar(i, t.l, c));
  campo.voar();
  let melhor: Motivo = c.marcador ? "faltou-curva" : "vento";
  let nota = Infinity;
  troca.forEach((t, i) => {
    const p = quemPega(campo, i, c);
    const n = p.pegou ? t.custo : p.bateu ? 1000 : 20 + p.faltou * 10 + t.custo;
    if (n < nota) [nota, melhor] = [n, t.motivo];
  });
  return melhor;
}
