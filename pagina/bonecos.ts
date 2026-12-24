/**
 * A gente em campo: bonecos de cartaz, feitos de cápsulas e bolas, com cabelo dos anos 70.
 *
 * São dois desenhos para todos juntos (cápsulas e bolas), mais a sombra dos dois. Nada é criado a cada
 * quadro: `osso` e `bola` escrevem direto na matriz de cada peça.
 */
import * as THREE from "three";
import { CABELOS, CORES, PELES } from "./tema.ts";

const POR_PESSOA = 11;
const BOLAS = 3;

export type Humor = "esperando" | "pegando" | "feliz" | "triste" | "correndo" | "marcando" | "lancando";

export interface Pessoa {
  x: number;
  y: number;
  /** para onde olha: 0 é de costas para quem lança, em radianos */
  olha: number;
  humor: Humor;
  /** de 0 a 1, o quanto entrou no humor de agora */
  quanto: number;
  /** relógio próprio, para ninguém se mexer igual */
  fase: number;
  /** qual listra veste */
  cor: number;
  tamanho: number;
  /** -1 a 1: para que lado estica o braço ao pegar */
  lado: number;
}

const VERTICE = /* glsl */ `
varying vec3 vCor;
varying float vLuz;
uniform float sombra;
uniform vec2 sol;
void main() {
  vec4 p = instanceMatrix * vec4(position, 1.);
  vec3 n = normalize(mat3(instanceMatrix) * normal);
  vLuz = dot(n, normalize(vec3(-.75, .55, .35)));
  vCor = instanceColor;
  if (sombra > .5) p = vec4(p.x + sol.x * p.y, .025, p.z + sol.y * p.y, 1.);
  gl_Position = projectionMatrix * viewMatrix * p;
}`;
const COR = /* glsl */ `
varying vec3 vCor;
varying float vLuz;
uniform float sombra;
uniform vec3 corDaSombra;
void main() {
  gl_FragColor = vec4(sombra > .5 ? corDaSombra : vCor * (vLuz > .05 ? 1. : .74), 1.);
}`;

export class Bonecos {
  readonly grupo = new THREE.Group();
  readonly gente: Pessoa[] = [];
  private readonly capsulas: THREE.InstancedMesh;
  private readonly bolas: THREE.InstancedMesh;
  private readonly uni = { corDaSombra: { value: new THREE.Vector3() }, sol: { value: new THREE.Vector2(1.5, -0.35) } };
  private c = 0;
  private b = 0;
  private readonly cor = new THREE.Color();
  // de onde o boneco de agora está: posição, tamanho e virada
  private ox = 0;
  private oz = 0;
  private tam = 1;
  private cosseno = 1;
  private seno = 0;
  private pulo = 0;

  constructor(maximo: number) {
    const capsula = new THREE.CapsuleGeometry(0.5, 1, 4, 10);
    const bola = new THREE.IcosahedronGeometry(1, 2);
    const material = (sombra: number) =>
      new THREE.ShaderMaterial({ vertexShader: VERTICE, fragmentShader: COR, uniforms: { ...this.uni, sombra: { value: sombra } }, defines: { USE_INSTANCING_COLOR: "" }, side: THREE.DoubleSide });
    const faz = (g: THREE.BufferGeometry, n: number) => {
      const frente = new THREE.InstancedMesh(g, material(0), n);
      frente.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      const atras = new THREE.InstancedMesh(g, material(1), n);
      atras.instanceMatrix = frente.instanceMatrix;
      atras.instanceColor = frente.instanceColor;
      frente.frustumCulled = atras.frustumCulled = false;
      frente.renderOrder = 3;
      atras.renderOrder = 1;
      this.grupo.add(atras, frente);
      return frente;
    };
    this.capsulas = faz(capsula, maximo * POR_PESSOA);
    this.bolas = faz(bola, maximo * BOLAS);
  }

  sombra(cor: string, sol: [number, number]): void {
    this.cor.set(cor);
    this.uni.corDaSombra.value.set(this.cor.r, this.cor.g, this.cor.b);
    this.uni.sol.value.set(...sol);
  }

  /** do corpo do boneco (x direita, y cima, z frente) para a cena */
  private lugar(x: number, y: number, z: number, alvo: Float32Array, em: number): void {
    const t = this.tam;
    alvo[em] = this.ox + (x * this.cosseno + z * this.seno) * t;
    alvo[em + 1] = (y + this.pulo) * t;
    alvo[em + 2] = this.oz + (x * this.seno - z * this.cosseno) * t;
  }

  private readonly pa = new Float32Array(3);
  private readonly pb = new Float32Array(3);

  private osso(ax: number, ay: number, az: number, bx: number, by: number, bz: number, raio: number, cor: string): void {
    const { pa, pb } = this;
    this.lugar(ax, ay, az, pa, 0);
    this.lugar(bx, by, bz, pb, 0);
    const dx = pb[0]! - pa[0]!;
    const dy = pb[1]! - pa[1]!;
    const dz = pb[2]! - pa[2]!;
    const l = Math.hypot(dx, dy, dz) || 1e-6;
    const ux = dx / l;
    const uy = dy / l;
    const uz = dz / l;
    // um eixo qualquer que não seja o do osso
    let rx = uy;
    let ry = -ux;
    let rz = 0;
    const r = Math.hypot(rx, ry, rz);
    if (r < 1e-3) [rx, ry, rz] = [1, 0, 0];
    else [rx, ry] = [rx / r, ry / r];
    const fx = ry * uz - rz * uy;
    const fy = rz * ux - rx * uz;
    const fz = rx * uy - ry * ux;
    const g = raio * 2 * this.tam;
    const c = l / 2 + raio * 0.5 * this.tam;
    const i = this.c++;
    const m = this.capsulas.instanceMatrix.array as Float32Array;
    const o = i * 16;
    m[o] = rx * g; m[o + 1] = ry * g; m[o + 2] = rz * g; m[o + 3] = 0;
    m[o + 4] = ux * c; m[o + 5] = uy * c; m[o + 6] = uz * c; m[o + 7] = 0;
    m[o + 8] = fx * g; m[o + 9] = fy * g; m[o + 10] = fz * g; m[o + 11] = 0;
    m[o + 12] = (pa[0]! + pb[0]!) / 2; m[o + 13] = (pa[1]! + pb[1]!) / 2; m[o + 14] = (pa[2]! + pb[2]!) / 2; m[o + 15] = 1;
    this.capsulas.setColorAt(i, this.cor.set(cor));
  }

  private bola(x: number, y: number, z: number, rx: number, ry: number, cor: string): void {
    const i = this.b++;
    const m = this.bolas.instanceMatrix.array as Float32Array;
    const o = i * 16;
    m.fill(0, o, o + 16);
    m[o] = rx * this.tam;
    m[o + 5] = ry * this.tam;
    m[o + 10] = rx * this.tam;
    this.lugar(x, y, z, m, o + 12);
    m[o + 15] = 1;
    this.bolas.setColorAt(i, this.cor.set(cor));
  }

  desenhar(tempo: number): void {
    this.c = this.b = 0;
    for (let i = 0; i < this.gente.length; i++) this.pessoa(this.gente[i]!, i, tempo);
    this.capsulas.count = (this.grupo.children[0] as THREE.InstancedMesh).count = this.c;
    this.bolas.count = (this.grupo.children[2] as THREE.InstancedMesh).count = this.b;
    this.capsulas.instanceMatrix.needsUpdate = this.bolas.instanceMatrix.needsUpdate = true;
    if (this.capsulas.instanceColor) this.capsulas.instanceColor.needsUpdate = true;
    if (this.bolas.instanceColor) this.bolas.instanceColor.needsUpdate = true;
  }

  private pessoa(p: Pessoa, i: number, tempo: number): void {
    const t = tempo + p.fase;
    const k = p.quanto;
    const camisa = [CORES.LARANJA, CORES.CREME, CORES.MOSTARDA, CORES.VERMELHO, CORES.CREME, CORES.MAR][p.cor % 6]!;
    const short = [CORES.VINHO, CORES.VERMELHO, CORES.CREME, CORES.MOSTARDA, CORES.LARANJA, CORES.CREME][p.cor % 6]!;
    const pele = PELES[(i * 7 + 2) % PELES.length]!;
    const cabelo = CABELOS[(i * 5) % CABELOS.length]!;
    this.ox = p.x;
    this.oz = -p.y;
    this.tam = p.tamanho;
    this.cosseno = Math.cos(p.olha);
    this.seno = Math.sin(p.olha);

    const corre = p.humor === "correndo" ? k : 0;
    const passada = Math.sin(t * 13);
    const respira = Math.sin(t * 2.2) * 0.012;
    this.pulo = p.humor === "feliz" ? Math.abs(Math.sin(t * 7)) * 0.28 * k : corre * Math.abs(Math.cos(t * 13)) * 0.09;
    if (p.humor === "pegando") this.pulo = Math.sin(Math.min(k, 1) * Math.PI) * 0.22;

    const inclina = corre * 0.2;
    const abre = p.humor === "marcando" ? 0.42 : p.humor === "lancando" ? 0.3 : 0.15;
    const agacha = p.humor === "marcando" ? 0.14 + 0.04 * Math.sin(t * 6) : p.humor === "triste" ? 0.05 * k : 0;
    const quadril = 0.92 - agacha;
    const ombro = 1.45 - agacha + respira;

    for (const s of [-1, 1]) {
      const vai = corre * passada * s;
      const joelhoZ = 0.1 + agacha * 0.8 + vai * 0.34;
      const peZ = vai * 0.5 - (vai < 0 ? corre * 0.22 : 0);
      const peY = 0.06 + Math.max(-vai, 0) * 0.34;
      this.osso(s * 0.1, quadril, 0, s * (0.1 + abre * 0.6), 0.5 - agacha * 0.4 + Math.max(vai, 0) * 0.12, joelhoZ, 0.085, pele);
      this.osso(s * (0.1 + abre * 0.6), 0.5 - agacha * 0.4 + Math.max(vai, 0) * 0.12, joelhoZ, s * (0.1 + abre), peY, peZ, 0.07, CORES.CREME);
    }
    this.osso(0, quadril + 0.02, 0, 0, quadril + 0.1, 0.01, 0.185, short);
    this.osso(0, quadril + 0.2, inclina * 0.4, 0, ombro - 0.06, inclina, 0.175, camisa);
    this.osso(0, ombro, inclina, 0, ombro + 0.16, inclina * 1.2, 0.06, pele);

    // os braços contam a história: é por eles que se vê de longe o que aconteceu
    for (const s of [-1, 1]) {
      let cx = s * 0.36, cy = ombro - 0.3, cz = 0.06;
      let mx = s * 0.34, my = ombro - 0.58, mz = 0.2;
      const mistura = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, q: number) => {
        cx += (x1 - cx) * q; cy += (y1 - cy) * q; cz += (z1 - cz) * q;
        mx += (x2 - mx) * q; my += (y2 - my) * q; mz += (z2 - mz) * q;
      };
      if (p.humor === "correndo") mistura(s * 0.32, ombro - 0.26, -passada * s * 0.26, s * 0.24, ombro - 0.2 + passada * s * 0.08, 0.26 - passada * s * 0.3, k);
      if (p.humor === "pegando") mistura(s * 0.3 + p.lado * 0.2, ombro + 0.12, 0.16, s * 0.1 + p.lado * 0.62, ombro + 0.5, 0.26, Math.min(k * 1.6, 1));
      if (p.humor === "feliz") mistura(s * 0.42, ombro + 0.22, 0, s * 0.36 + Math.sin(t * 9) * 0.07, ombro + 0.62, 0.04, k);
      if (p.humor === "triste") mistura(s * 0.46, ombro + 0.12, 0.02, s * 0.13, ombro + 0.36, 0.02, k);
      if (p.humor === "marcando") mistura(s * 0.5, ombro - 0.04 + 0.05 * Math.sin(t * 5 + s), 0.05, s * 0.98, ombro + 0.1 + 0.26 * Math.sin(t * 5 + s * 1.3), 0.08, 1);
      if (p.humor === "lancando") {
        // do braço recolhido à soltura, com o corpo todo
        const solta = Math.min(k, 1);
        if (s === Math.sign(p.lado || 1)) mistura(s * 0.52, ombro - 0.22, -0.2 + solta * 0.34, s * (0.86 - solta * 0.2), ombro - 0.34, -0.36 + solta * 0.86, 1);
        else mistura(s * 0.44, ombro - 0.2, 0.1, s * 0.56, ombro - 0.4, 0.3, 1);
      }
      this.osso(s * 0.2, ombro - 0.04, inclina, cx, cy, cz + inclina, 0.058, camisa);
      this.osso(cx, cy, cz + inclina, mx, my, mz + inclina, 0.05, pele);
    }

    const baixa = p.humor === "triste" ? 0.05 * k : 0;
    this.bola(0, ombro + 0.27 - baixa, inclina * 1.3 + baixa, 0.13, 0.155, pele);
    const estilo = i % 4;
    if (estilo === 0) this.bola(0, ombro + 0.36 - baixa, inclina * 1.3 - 0.03, 0.235, 0.215, cabelo);
    else if (estilo === 1) {
      this.bola(0, ombro + 0.34 - baixa, inclina * 1.3 - 0.03, 0.155, 0.13, cabelo);
      this.bola(0, ombro + 0.24 - baixa, inclina - 0.2 - corre * 0.1, 0.07, 0.14, cabelo);
    } else if (estilo === 2) this.bola(0, ombro + 0.27 - baixa, inclina * 1.3 - 0.06, 0.17, 0.24, cabelo);
    else this.bola(0, ombro + 0.36 - baixa, inclina * 1.3 - 0.02, 0.15, 0.1, cabelo);
  }
}
