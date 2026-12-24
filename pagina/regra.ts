/**
 * As regras do jogo, iguais para a pessoa e para a rede: mesmo lugar, mesmo vento, e quem recebe
 * corre do mesmo jeito atrás dos dois discos. O voo é a mesma física do treino, sem empurrãozinho.
 */
import { Campo, PONTOS_POR_TRILHA, SEGUNDOS_POR_PONTO, sortear, type Cenario } from "../src/campo.ts";
import type { Lancamento } from "../src/disco.ts";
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

export type Motivo = "marcador" | "devagar" | "forte" | "esquerda" | "direita" | "inclinou" | "faltou-curva" | "vento";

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
