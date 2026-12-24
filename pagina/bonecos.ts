/**
 * A gente em campo: bonecos de cartaz, feitos de cápsulas e bolas, com cabelo dos anos 70.
 *
 * São dois desenhos para todos juntos (cápsulas e bolas), mais a sombra dos dois. Nada é criado a cada
 * quadro: `osso` e `bola` escrevem direto na matriz de cada peça.
 */
import * as THREE from "three";
import { posar, type Pessoa, type Pincel } from "./pose.ts";

const POR_PESSOA = 11;
/** cabeça, cabelo e o disco na mão */
const BOLAS = 5;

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

export class Bonecos implements Pincel {
  readonly grupo = new THREE.Group();
  readonly gente: Pessoa[] = [];
  private readonly capsulas: THREE.InstancedMesh;
  private readonly bolas: THREE.InstancedMesh;
  private readonly uni = { corDaSombra: { value: new THREE.Vector3() }, sol: { value: new THREE.Vector2(1.5, -0.35) } };
  private c = 0;
  private b = 0;
  private readonly cor = new THREE.Color();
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

  osso(ax: number, ay: number, az: number, bx: number, by: number, bz: number, raio: number, cor: string): void {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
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
    const g = raio * 2;
    const c = l / 2 + raio * 0.5;
    const i = this.c++;
    const m = this.capsulas.instanceMatrix.array as Float32Array;
    const o = i * 16;
    m[o] = rx * g; m[o + 1] = ry * g; m[o + 2] = rz * g; m[o + 3] = 0;
    m[o + 4] = ux * c; m[o + 5] = uy * c; m[o + 6] = uz * c; m[o + 7] = 0;
    m[o + 8] = fx * g; m[o + 9] = fy * g; m[o + 10] = fz * g; m[o + 11] = 0;
    m[o + 12] = (ax + bx) / 2; m[o + 13] = (ay + by) / 2; m[o + 14] = (az + bz) / 2; m[o + 15] = 1;
    this.capsulas.setColorAt(i, this.cor.set(cor));
  }

  bola(x: number, y: number, z: number, rx: number, ry: number, cor: string): void {
    const i = this.b++;
    const m = this.bolas.instanceMatrix.array as Float32Array;
    const o = i * 16;
    m.fill(0, o, o + 16);
    m[o] = rx;
    m[o + 5] = ry;
    m[o + 10] = rx;
    m[o + 12] = x;
    m[o + 13] = y;
    m[o + 14] = z;
    m[o + 15] = 1;
    this.bolas.setColorAt(i, this.cor.set(cor));
  }

  desenhar(tempo: number): void {
    this.c = this.b = 0;
    for (let i = 0; i < this.gente.length; i++) posar(this.gente[i]!, i, tempo, this);
    this.capsulas.count = (this.grupo.children[0] as THREE.InstancedMesh).count = this.c;
    this.bolas.count = (this.grupo.children[2] as THREE.InstancedMesh).count = this.b;
    this.capsulas.instanceMatrix.needsUpdate = this.bolas.instanceMatrix.needsUpdate = true;
    if (this.capsulas.instanceColor) this.capsulas.instanceColor.needsUpdate = true;
    if (this.bolas.instanceColor) this.bolas.instanceColor.needsUpdate = true;
  }
}
