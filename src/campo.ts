/**
 * O campo: onde está quem recebe, como está o vento e, na segunda lição, quem marca o lançador.
 *
 * Mesmos eixos do disco: x para a direita, y para a frente, z para cima, com quem lança em (0, 0).
 */
import { Discos, PASSO, RAIO, type Lancamento } from "./disco.ts";
import type { Sorte } from "./sorte.ts";

export interface Cenario {
  /** onde a mão de quem recebe espera o disco */
  x: number;
  y: number;
  z: number;
  ventoX: number;
  ventoY: number;
  /** tem alguém de braços abertos na frente de quem lança? */
  marcador: boolean;
  mx: number;
  my: number;
}

/** alcance de quem recebe, contado do meio do corpo */
export const ALCANCE = 1.5;
/**
 * Disco que chega até esta velocidade se pega bem, em m/s: é a média dos lançamentos comuns medidos na
 * tese da Hummel. Sem isto a rede descobriu que lançar no limite do braço erra menos, e mandava míssil.
 */
const CHEGADA_BOA = 12.7;
/** quanto custa cada m/s acima disso, em metros de erro */
const PRESSA = 0.3;
export const MARCADOR = { distancia: 2.6, meiaLargura: 0.95, altura: 2.2 } as const;
const GRAU = Math.PI / 180;

export type Licao = "livre" | "marcada";

/**
 * Sorteia `quantos` lugares para quem recebe, espalhados: as distâncias e os lados não se amontoam.
 * Cada um tem o seu vento, para a rede não decorar o de uma leva. Quem marca é um só para todos.
 */
export function sortear(sorte: Sorte, quantos: number, licao: Licao): Cenario[] {
  const lados = Array.from({ length: quantos }, (_, i) => i);
  for (let i = quantos - 1; i > 0; i--) {
    const j = Math.floor(sorte.numero() * (i + 1));
    [lados[i], lados[j]] = [lados[j]!, lados[i]!];
  }
  const marca = sorte.entre(-20, 20) * GRAU;
  return lados.map((lado, i) => {
    const d = 10 + 34 * ((i + sorte.numero()) / quantos);
    const a = (-35 + 70 * ((lado + sorte.numero()) / quantos)) * GRAU;
    const vento = 4 * Math.sqrt(sorte.numero());
    const deOnde = sorte.entre(0, 2 * Math.PI);
    return {
      x: d * Math.sin(a),
      y: d * Math.cos(a),
      z: sorte.entre(0.8, 1.8),
      ventoX: vento * Math.cos(deOnde),
      ventoY: vento * Math.sin(deOnde),
      marcador: licao === "marcada",
      mx: MARCADOR.distancia * Math.sin(marca),
      my: MARCADOR.distancia * Math.cos(marca),
    };
  });
}

/** Campos independentes, cada um com o seu marcador também: é com eles que se mede. */
export function prova(sorte: Sorte, quantos: number, licao: Licao): Cenario[] {
  return sortear(sorte, quantos, licao).map((c) => {
    const { mx, my } = sortear(sorte, 1, licao)[0]!;
    return { ...c, mx, my };
  });
}

/** um ponto da trilha a cada dois passos: 25 por segundo */
export const PONTOS_POR_TRILHA = 256;
export const SEGUNDOS_POR_PONTO = 2 * PASSO;
const LIMITE = PONTOS_POR_TRILHA * 2 - 2;

/** Um lote de lançamentos, cada um no seu campo, com a conta de quão perto passou de quem recebe. */
export class Campo {
  readonly discos: Discos;
  /** menor distância entre o disco e a mão de quem recebe, em metros */
  readonly erro: Float64Array;
  /** em que segundo isso aconteceu */
  readonly quando: Float64Array;
  /** a que velocidade o disco passou ali */
  readonly chegada: Float64Array;
  /** 1 quando bateu em quem marca */
  readonly barrado: Uint8Array;
  /** quantos pontos tem cada trilha, só quando `trilhas` foi pedido */
  readonly pontos: Uint16Array;
  /** x, y, z e para onde aponta o disco (nx, ny, nz), um ponto atrás do outro */
  readonly trilhas: Float32Array | undefined;
  private readonly cenarios: Cenario[] = [];

  constructor(n: number, trilhas = false) {
    this.discos = new Discos(n);
    this.erro = new Float64Array(n);
    this.quando = new Float64Array(n);
    this.chegada = new Float64Array(n);
    this.barrado = new Uint8Array(n);
    this.pontos = new Uint16Array(n);
    this.trilhas = trilhas ? new Float32Array(n * PONTOS_POR_TRILHA * 6) : undefined;
  }

  lancar(i: number, l: Lancamento, c: Cenario): void {
    this.discos.lancar(i, l, c.ventoX, c.ventoY);
    this.cenarios[i] = c;
    this.erro[i] = Infinity;
    this.barrado[i] = 0;
    this.pontos[i] = 0;
    this.gravar(i);
  }

  private gravar(i: number): void {
    const t = this.trilhas;
    if (!t || this.pontos[i]! >= PONTOS_POR_TRILHA) return;
    const s = this.discos;
    let p = (i * PONTOS_POR_TRILHA + this.pontos[i]!++) * 6;
    t[p++] = s.x[i]!;
    t[p++] = s.y[i]!;
    t[p++] = s.z[i]!;
    t[p++] = s.nx[i]!;
    t[p++] = s.ny[i]!;
    t[p] = s.nz[i]!;
  }

  /** A nota do disco `i`, em metros, quanto menor melhor: o erro mais o que ele chega rápido demais. */
  nota(i: number): number {
    return this.erro[i]! + PRESSA * Math.max(0, this.chegada[i]! - CHEGADA_BOA);
  }

  /** Solta todos e espera o último cair. */
  voar(): void {
    const s = this.discos;
    const n = s.n;
    for (let passo = 1; passo <= LIMITE; passo++) {
      // a posição de antes é a do fim do passo anterior; cabe em três variáveis por disco
      const { x, y, z, vx, vy, vz, voando } = s;
      antes.x.length < n && crescer(n);
      antes.x.set(x);
      antes.y.set(y);
      antes.z.set(z);
      antes.voando.set(voando);
      const noAr = s.passo();
      for (let i = 0; i < n; i++) {
        if (!antes.voando[i]) continue;
        const c = this.cenarios[i]!;
        const ax = antes.x[i]!;
        const ay = antes.y[i]!;
        const az = antes.z[i]!;
        const dx = x[i]! - ax;
        const dy = y[i]! - ay;
        const dz = z[i]! - az;
        // o ponto do trecho mais perto da mão de quem recebe
        const tam = dx * dx + dy * dy + dz * dz || 1e-12;
        const f = Math.min(Math.max(((c.x - ax) * dx + (c.y - ay) * dy + (c.z - az) * dz) / tam, 0), 1);
        const e = Math.hypot(ax + f * dx - c.x, ay + f * dy - c.y, az + f * dz - c.z);
        if (e < this.erro[i]!) {
          this.erro[i] = e;
          this.quando[i] = (passo - 1 + f) * PASSO;
          this.chegada[i] = Math.hypot(vx[i]!, vy[i]!, vz[i]!);
        }
        if (c.marcador && passo < 40 && bateu(c, ax, ay, az, x[i]!, y[i]!, z[i]!)) {
          this.barrado[i] = 1;
          voando[i] = 0;
          this.erro[i] = Math.hypot(x[i]! - c.x, y[i]! - c.y);
          this.quando[i] = passo * PASSO;
          this.chegada[i] = 0;
        }
        if (passo % 2 === 0 || !voando[i]) this.gravar(i);
      }
      if (!noAr) break;
    }
  }
}

const antes = { x: new Float64Array(0), y: new Float64Array(0), z: new Float64Array(0), voando: new Uint8Array(0) };
function crescer(n: number): void {
  antes.x = new Float64Array(n);
  antes.y = new Float64Array(n);
  antes.z = new Float64Array(n);
  antes.voando = new Uint8Array(n);
}

/** Quem marca é uma parede da largura dos braços abertos, virada para quem lança. */
function bateu(c: Cenario, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  const m = Math.hypot(c.mx, c.my);
  const fx = c.mx / m;
  const fy = c.my / m;
  const da = ax * fx + ay * fy - m;
  const db = bx * fx + by * fy - m;
  if (da > 0 || db <= 0) return false;
  const f = da / (da - db);
  const lado = (ax + f * (bx - ax)) * fy - (ay + f * (by - ay)) * fx;
  const altura = az + f * (bz - az);
  return Math.abs(lado) < MARCADOR.meiaLargura + RAIO && altura < MARCADOR.altura;
}
