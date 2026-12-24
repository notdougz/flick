/**
 * O voo de um disco de ultimate, 175 gramas.
 *
 * Eixos: x para a direita de quem lança, y para a frente, z para cima. Tudo em metros, segundos e
 * radianos. Giro positivo é anti-horário visto de cima (o forehand de um destro); negativo é o backhand.
 *
 * O disco é um pião. O vento empurra o nariz para baixo, e ele responde caindo para o lado. É por
 * isso que um lançamento chato começa indo para um lado e termina voltando para o outro. Aqui a
 * resposta do pião já entra pronta, sem o bamboleio dos primeiros décimos de segundo, o que deixa o
 * passo grande e a conta barata. testes/disco.test.ts compara com a rotação completa.
 */
import { CD, CL, CM, CR, PONTOS, POR_GRAU, POR_RAZAO, RAZOES, ROLAGENS } from "./tunel.ts";

export const MASSA = 0.175;
export const GRAVIDADE = 9.7935;
const AREA = 0.057;
const DENSIDADE = 1.23;
const INERCIA = 0.002352;
export const DIAMETRO = 2 * Math.sqrt(AREA / Math.PI);
export const RAIO = DIAMETRO / 2;

/** freio do nariz, freio da rolagem e perda de giro: os três que a tese mediu em lançamentos filmados */
const FREIO_NARIZ = -1.44e-2;
const FREIO_ROLAGEM = -1.25e-2;
const PERDA_DE_GIRO = -3.41e-5;

const GRAUS = 180 / Math.PI;

/** tamanho do passo usado no treino e na tela */
export const PASSO = 1 / 50;

export interface Lancamento {
  /** velocidade do disco ao sair da mão, m/s */
  forca: number;
  /** para onde sai: 0 é em frente, positivo é para a direita */
  direcao: number;
  /** quanto sobe ao sair da mão */
  subida: number;
  /** inclinação do disco. Positivo é a borda direita para baixo, que puxa a curva para a direita */
  inclinacao: number;
  /** nariz em relação ao caminho. Positivo é a borda da frente para cima */
  nariz: number;
  /** rad/s. Positivo é forehand de destro, negativo é backhand */
  giro: number;
  /** de onde sai */
  x: number;
  y: number;
  z: number;
}

const d = new Float64Array(7);

/** Aceleração do disco. `v` já é a velocidade em relação ao vento. O resultado fica em `d`. */
function acelerar(vx: number, vy: number, vz: number, nx: number, ny: number, nz: number, giro: number): void {
  const v2 = vx * vx + vy * vy + vz * vz;
  const v = Math.sqrt(v2) || 1e-9;
  const ux = vx / v;
  const uy = vy / v;
  const uz = vz / v;
  let un = ux * nx + uy * ny + uz * nz;
  if (un > 1) un = 1;
  else if (un < -1) un = -1;
  const plano = Math.sqrt(1 - un * un) || 1e-9;
  const grau = -Math.asin(un) * GRAUS;

  // tabelas finas, com reta entre dois pontos
  const p = (grau + 90) * POR_GRAU;
  const i = p < PONTOS - 1 ? p | 0 : PONTOS - 1;
  const f = p - i;
  const cl = CL[i]! + (CL[i + 1]! - CL[i]!) * f;
  const cd = CD[i]! + (CD[i + 1]! - CD[i]!) * f;
  const cm = CM[i]! + (CM[i + 1]! - CM[i]!) * f;

  const q = 0.5 * DENSIDADE * v2 * AREA;
  // sustentação: perpendicular ao vento, para o lado de cima do disco
  const l = (q * cl) / (MASSA * plano);
  const a = (q * cd) / MASSA + l * un;
  d[0] = l * nx - a * ux;
  d[1] = l * ny - a * uy;
  d[2] = l * nz - a * uz - GRAVIDADE;

  // rolagem por causa do giro
  const razao = Math.min(Math.abs((DIAMETRO * giro) / (2 * v)), 1.9999) * POR_RAZAO;
  const r = razao | 0;
  const rf = razao - r;
  const g = Math.min(Math.max(grau + 5, 0), ROLAGENS - 1.001);
  const gi = g | 0;
  const gf = g - gi;
  const k = r * ROLAGENS + gi;
  const r1 = r + 1 < RAZOES ? k + ROLAGENS : k;
  const cr = (CR[k]! * (1 - gf) + CR[k + 1]! * gf) * (1 - rf) + (CR[r1]! * (1 - gf) + CR[r1 + 1]! * gf) * rf;

  // o pião: o eixo do disco anda na direção do momento
  const qd = q * DIAMETRO;
  const L = INERCIA * giro;
  const tNariz = qd * cm;
  const tRolar = giro < 0 ? qd * cr : -qd * cr;
  const fN = qd * FREIO_NARIZ;
  const fR = qd * FREIO_ROLAGEM;
  const aLado = (tNariz * L - fN * tRolar) / (L * L + fN * fR);
  const aFrente = (tRolar + fR * aLado) / L;
  const px = (ux - un * nx) / plano;
  const py = (uy - un * ny) / plano;
  const pz = (uz - un * nz) / plano;
  d[3] = aLado * (py * nz - pz * ny) + aFrente * px;
  d[4] = aLado * (pz * nx - px * nz) + aFrente * py;
  d[5] = aLado * (px * ny - py * nx) + aFrente * pz;
  d[6] = (qd * PERDA_DE_GIRO * giro) / INERCIA;
}

/** Um lote de discos no ar ao mesmo tempo. Nada é criado durante o voo. */
export class Discos {
  readonly n: number;
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly z: Float64Array;
  readonly vx: Float64Array;
  readonly vy: Float64Array;
  readonly vz: Float64Array;
  /** para onde aponta a parte de cima do disco */
  readonly nx: Float64Array;
  readonly ny: Float64Array;
  readonly nz: Float64Array;
  readonly giro: Float64Array;
  /** quanto o disco já girou, só para desenhar */
  readonly volta: Float64Array;
  readonly ventoX: Float64Array;
  readonly ventoY: Float64Array;
  readonly voando: Uint8Array;

  constructor(n: number) {
    this.n = n;
    const nova = () => new Float64Array(n);
    [this.x, this.y, this.z, this.vx, this.vy, this.vz] = [nova(), nova(), nova(), nova(), nova(), nova()];
    [this.nx, this.ny, this.nz, this.giro, this.volta, this.ventoX, this.ventoY] = [nova(), nova(), nova(), nova(), nova(), nova(), nova()];
    this.voando = new Uint8Array(n);
  }

  lancar(i: number, l: Lancamento, ventoX = 0, ventoY = 0): void {
    const sd = Math.sin(l.direcao);
    const cd = Math.cos(l.direcao);
    const ss = Math.sin(l.subida);
    const cs = Math.cos(l.subida);
    const sp = Math.sin(l.subida + l.nariz);
    const cp = Math.cos(l.subida + l.nariz);
    const si = Math.sin(l.inclinacao);
    const ci = Math.cos(l.inclinacao);
    this.x[i] = l.x;
    this.y[i] = l.y;
    this.z[i] = l.z;
    this.vx[i] = l.forca * sd * cs;
    this.vy[i] = l.forca * cd * cs;
    this.vz[i] = l.forca * ss;
    // de lado: a direita de quem lança; em pé: o que sobra depois de levantar o nariz
    this.nx[i] = -sd * sp * ci + cd * si;
    this.ny[i] = -cd * sp * ci - sd * si;
    this.nz[i] = cp * ci;
    this.giro[i] = l.giro;
    this.volta[i] = 0;
    this.ventoX[i] = ventoX;
    this.ventoY[i] = ventoY;
    this.voando[i] = 1;
  }

  /** Anda `dt` segundos com todos os discos que ainda voam. Devolve quantos continuam no ar. */
  passo(dt = PASSO): number {
    let noAr = 0;
    for (let i = 0; i < this.n; i++) {
      if (!this.voando[i]) continue;
      const x = this.x[i]!;
      const y = this.y[i]!;
      const z = this.z[i]!;
      const ax = this.ventoX[i]!;
      const ay = this.ventoY[i]!;
      const vx = this.vx[i]! - ax;
      const vy = this.vy[i]! - ay;
      const vz = this.vz[i]!;
      const nx = this.nx[i]!;
      const ny = this.ny[i]!;
      const nz = this.nz[i]!;
      const w = this.giro[i]!;
      const h = dt / 2;

      // Runge-Kutta de quarta ordem, escrito por extenso para não criar vetor nenhum
      acelerar(vx, vy, vz, nx, ny, nz, w);
      const a0 = d[0]!, a1 = d[1]!, a2 = d[2]!, a3 = d[3]!, a4 = d[4]!, a5 = d[5]!, a6 = d[6]!;
      acelerar(vx + h * a0, vy + h * a1, vz + h * a2, nx + h * a3, ny + h * a4, nz + h * a5, w + h * a6);
      const b0 = d[0]!, b1 = d[1]!, b2 = d[2]!, b3 = d[3]!, b4 = d[4]!, b5 = d[5]!, b6 = d[6]!;
      acelerar(vx + h * b0, vy + h * b1, vz + h * b2, nx + h * b3, ny + h * b4, nz + h * b5, w + h * b6);
      const c0 = d[0]!, c1 = d[1]!, c2 = d[2]!, c3 = d[3]!, c4 = d[4]!, c5 = d[5]!, c6 = d[6]!;
      acelerar(vx + dt * c0, vy + dt * c1, vz + dt * c2, nx + dt * c3, ny + dt * c4, nz + dt * c5, w + dt * c6);
      const s = dt / 6;
      let nnx = nx + s * (a3 + 2 * b3 + 2 * c3 + d[3]!);
      let nny = ny + s * (a4 + 2 * b4 + 2 * c4 + d[4]!);
      let nnz = nz + s * (a5 + 2 * b5 + 2 * c5 + d[5]!);
      const tam = 1 / Math.sqrt(nnx * nnx + nny * nny + nnz * nnz);
      nnx *= tam;
      nny *= tam;
      nnz *= tam;
      // a posição usa as velocidades do meio do passo, que já estão calculadas
      const px = x + dt * (vx + ax + s * (a0 + b0 + c0));
      const py = y + dt * (vy + ay + s * (a1 + b1 + c1));
      const pz = z + dt * (vz + s * (a2 + b2 + c2));

      // o chão pega primeiro na borda mais baixa
      const altura = pz - RAIO * Math.sqrt(Math.max(1 - nnz * nnz, 0));
      let parte = 1;
      if (altura <= 0) {
        const antes = z - RAIO * Math.sqrt(Math.max(1 - nz * nz, 0));
        parte = antes > 0 ? antes / (antes - altura) : 0;
        this.voando[i] = 0;
      } else noAr++;
      this.x[i] = x + parte * (px - x);
      this.y[i] = y + parte * (py - y);
      this.z[i] = z + parte * (pz - z);
      this.vx[i] = vx + ax + s * (a0 + 2 * b0 + 2 * c0 + d[0]!);
      this.vy[i] = vy + ay + s * (a1 + 2 * b1 + 2 * c1 + d[1]!);
      this.vz[i] = vz + s * (a2 + 2 * b2 + 2 * c2 + d[2]!);
      this.nx[i] = nnx;
      this.ny[i] = nny;
      this.nz[i] = nnz;
      this.giro[i] = w + s * (a6 + 2 * b6 + 2 * c6 + d[6]!);
      this.volta[i]! += dt * w;
    }
    return noAr;
  }
}
