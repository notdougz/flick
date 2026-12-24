/**
 * As trilhas dos discos: uma fita listrada por disco, deitada no mesmo plano do disco, então ela
 * torce quando ele inclina.
 *
 * O voo inteiro de uma leva vai para a placa de vídeo uma vez só, como textura. Depois disso, a cada
 * quadro muda um número: o relógio. Três desenhos dão conta de tudo: fitas, sombras e discos.
 */
import * as THREE from "three";
import { PONTOS_POR_TRILHA, SEGUNDOS_POR_PONTO } from "../src/campo.ts";
import { LISTRAS } from "./tema.ts";

const TRECHOS = 72;
export const MAXIMO = 200;

/** O que aconteceu com o disco. */
export const ERROU = 0;
export const PEGO = 1;
export const BARRADO = 2;

const COMUM = /* glsl */ `
uniform sampler2D voos;
uniform sampler2D sortes;
uniform float agora;
uniform float cauda;
uniform float abre;
uniform float largura;
flat varying int vListra;

const float PASSO = ${SEGUNDOS_POR_PONTO.toFixed(4)};

void ler(float t, int i, float ultimo, out vec3 p, out vec3 n) {
  float k = clamp(t / PASSO, 0., ultimo);
  int a = int(floor(k));
  int b = min(a + 1, int(ultimo));
  float f = k - float(a);
  p = mix(texelFetch(voos, ivec2(a, 2 * i), 0).xyz, texelFetch(voos, ivec2(b, 2 * i), 0).xyz, f);
  n = normalize(mix(texelFetch(voos, ivec2(a, 2 * i + 1), 0).xyz, texelFetch(voos, ivec2(b, 2 * i + 1), 0).xyz, f));
}

/** campo (x direita, y frente, z cima) para a cena (y cima, z para trás) */
vec3 virar(vec3 v) { return vec3(v.x, v.z, -v.y); }
`;

const FITA = /* glsl */ `
${COMUM}
uniform vec2 sol;
uniform float sombra;
varying float vLado;
varying float vLuz;

void main() {
  int i = gl_InstanceID;
  vec4 s = texelFetch(sortes, ivec2(i, 0), 0);
  float fim = s.x;
  float cabeca = min(agora, fim);
  float depois = max(agora - fim, 0.);
  // quem chegou na mão ganha a fita inteira, da mão de um à mão do outro
  float inteira = s.y == 1. ? smoothstep(0., .4, depois) : 0.;
  float rabo = max(cabeca - max(cauda - (s.y == 1. ? 0. : depois * 1.6), 0.), 0.) * (1. - inteira);
  float t = mix(rabo, cabeca, position.x);
  vec3 p, n, antes, adiante, nada;
  ler(t, i, s.w, p, n);
  ler(max(t - .06, 0.), i, s.w, antes, nada);
  ler(t + .06, i, s.w, adiante, nada);
  vec3 rumo = adiante - antes;
  vec3 borda = cross(rumo, n);
  borda = dot(borda, borda) > 1e-9 ? normalize(borda) : vec3(1., 0., 0.);
  // sai fina da mão e abre no caminho, senão duzentas fitas viram um borrão em quem lança
  float w = largura * mix(.1, 1., smoothstep(0., abre, length(p.xy)));
  w *= mix(smoothstep(0., .35, position.x), 1., inteira);
  w *= step(1e-4, cabeca - rabo);
  vLado = position.y * .5 + .5;
  vListra = int(s.z);
  vLuz = .8 + .2 * smoothstep(.55, 1., abs(n.z));
  vec3 q = virar(p + borda * position.y * w * .5);
  if (sombra > .5) q = vec3(q.x + sol.x * q.y, .03, q.z + sol.y * q.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.);
}`;

const FITA_COR = /* glsl */ `
uniform vec3 listras[${LISTRAS.length * 5}];
uniform vec3 corDaSombra;
uniform float sombra;
flat varying int vListra;
varying float vLado;
varying float vLuz;

void main() {
  if (sombra > .5) { gl_FragColor = vec4(corDaSombra, 1.); return; }
  float x = clamp(vLado, 0., .9999) * 5.;
  int k = int(x);
  float f = fract(x);
  float borrao = fwidth(x);
  vec3 cor = listras[vListra * 5 + k];
  vec3 outra = listras[vListra * 5 + min(k + 1, 4)];
  cor = mix(cor, outra, smoothstep(1. - borrao, 1. + borrao * .001, f) * .5);
  // de longe a listra é mais fina que um ponto da tela: vale a mistura das cinco
  vec3 mistura = (listras[vListra * 5] + listras[vListra * 5 + 1] + listras[vListra * 5 + 2] + listras[vListra * 5 + 3] + listras[vListra * 5 + 4]) / 5.;
  gl_FragColor = vec4(mix(cor, mistura, smoothstep(.9, 2.6, borrao)) * vLuz, 1.);
}`;

const DISCO = /* glsl */ `
${COMUM}
uniform vec2 sol;
uniform float sombra;
uniform float raio;
varying vec2 vMeio;
varying float vFace;

void main() {
  int i = gl_InstanceID;
  vec4 s = texelFetch(sortes, ivec2(i, 0), 0);
  float t = min(agora, s.x);
  vec3 p, n;
  ler(t, i, s.w, p, n);
  float depois = max(agora - s.x, 0.);
  // quem bateu no marcador cai ali mesmo
  if (s.y == 2.) p.z = max(p.z - 4.9 * depois * depois, .06);
  vec3 lado = normalize(cross(vec3(0., 1., 0.), n));
  vec3 frente = cross(n, lado);
  float g = t * 14.;
  vec2 giro = mat2(cos(g), sin(g), -sin(g), cos(g)) * position.xz;
  float tam = raio * (s.y == 1. ? 1. - smoothstep(.0, .25, depois - .1) * .25 : 1.) * step(1e-3, agora);
  vec3 q = virar(p + (lado * giro.x + frente * giro.y + n * position.y) * tam);
  vMeio = position.xz;
  vFace = position.y;
  vListra = int(s.z);
  if (sombra > .5) q = vec3(q.x + sol.x * q.y, .035, q.z + sol.y * q.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.);
}`;

const DISCO_COR = /* glsl */ `
uniform vec3 listras[${LISTRAS.length * 5}];
uniform vec3 corDaSombra;
uniform float sombra;
flat varying int vListra;
varying vec2 vMeio;
varying float vFace;

void main() {
  if (sombra > .5) { gl_FragColor = vec4(corDaSombra, 1.); return; }
  float r = length(vMeio);
  vec3 cor = listras[vListra * 5 + (r < .34 ? 0 : r < .52 ? 3 : r < .68 ? 2 : 4)];
  gl_FragColor = vec4(mix(vec3(.976, .933, .839), cor, step(r, .86)) * (vFace < -.05 ? .72 : 1.), 1.);
}`;

const vetor = (hex: string) => {
  const c = new THREE.Color(hex);
  return new THREE.Vector3(c.r, c.g, c.b);
};

export interface Voos {
  quantos: number;
  /** quantos pontos cabem em cada linha de `dados` */
  passo: number;
  /** duas linhas por disco: x, y, z, 0 e depois nx, ny, nz, 0 */
  dados: Float32Array;
  /** por disco: quando acaba (s), o que aconteceu, qual listra e o último ponto */
  sortes: Float32Array;
}

export class Faixas {
  readonly grupo = new THREE.Group();
  private readonly voos = new THREE.DataTexture(new Float32Array(PONTOS_POR_TRILHA * MAXIMO * 2 * 4), PONTOS_POR_TRILHA, MAXIMO * 2, THREE.RGBAFormat, THREE.FloatType);
  private readonly sortes = new THREE.DataTexture(new Float32Array(MAXIMO * 4), MAXIMO, 1, THREE.RGBAFormat, THREE.FloatType);
  private readonly fita = new THREE.InstancedBufferGeometry();
  private readonly disco = new THREE.InstancedBufferGeometry();
  private readonly uni = {
    voos: { value: this.voos },
    sortes: { value: this.sortes },
    agora: { value: 0 },
    cauda: { value: 1.1 },
    abre: { value: 16 },
    largura: { value: 0.62 },
    raio: { value: 0.36 },
    sol: { value: new THREE.Vector2(1.5, -0.35) },
    corDaSombra: { value: new THREE.Vector3() },
    listras: { value: LISTRAS.flat().map(vetor) },
  };

  constructor() {
    const pos = new Float32Array((TRECHOS + 1) * 2 * 3);
    const idx: number[] = [];
    for (let s = 0; s <= TRECHOS; s++) {
      pos.set([s / TRECHOS, -1, 0, s / TRECHOS, 1, 0], s * 6);
      if (s < TRECHOS) idx.push(s * 2, s * 2 + 1, s * 2 + 2, s * 2 + 1, s * 2 + 3, s * 2 + 2);
    }
    this.fita.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.fita.setIndex(idx);
    const perfil = [[0, 0.16], [0.6, 0.15], [0.86, 0.08], [1, -0.08], [0.9, -0.12], [0, -0.06]].map(([x, y]) => new THREE.Vector2(x, y));
    const torno = new THREE.LatheGeometry(perfil, 22);
    this.disco.setAttribute("position", torno.getAttribute("position"));
    this.disco.setIndex(torno.getIndex());

    const material = (vertexShader: string, fragmentShader: string, sombra: number) =>
      new THREE.ShaderMaterial({ vertexShader, fragmentShader, side: THREE.DoubleSide, uniforms: { ...this.uni, sombra: { value: sombra } } });
    const peca = (g: THREE.BufferGeometry, v: string, f: string, sombra: number, ordem: number) => {
      const m = new THREE.Mesh(g, material(v, f, sombra));
      m.frustumCulled = false;
      m.renderOrder = ordem;
      this.grupo.add(m);
    };
    peca(this.fita, FITA, FITA_COR, 1, 1);
    peca(this.disco, DISCO, DISCO_COR, 1, 1);
    peca(this.fita, FITA, FITA_COR, 0, 3);
    peca(this.disco, DISCO, DISCO_COR, 0, 3);
    this.quantos(0);
  }

  private quantos(n: number): void {
    this.fita.instanceCount = n;
    this.disco.instanceCount = n;
    this.grupo.visible = n > 0;
  }

  /** Troca a leva inteira. É a única hora em que vai dado grande para a placa. */
  mostrar(v: Voos | undefined): void {
    if (!v) return this.quantos(0);
    const alvo = this.voos.image.data as Float32Array;
    for (let l = 0; l < v.quantos * 2; l++) alvo.set(v.dados.subarray(l * v.passo * 4, (l + 1) * v.passo * 4), l * PONTOS_POR_TRILHA * 4);
    (this.sortes.image.data as Float32Array).set(v.sortes);
    this.voos.needsUpdate = true;
    this.sortes.needsUpdate = true;
    this.quantos(v.quantos);
  }

  relogio(agora: number): void {
    this.uni.agora.value = agora;
  }

  ajustar(o: { cauda?: number; abre?: number; largura?: number; raio?: number }): void {
    for (const [k, v] of Object.entries(o)) this.uni[k as "cauda"].value = v;
  }

  sombra(cor: string, sol: [number, number]): void {
    this.uni.corDaSombra.value.copy(vetor(cor));
    this.uni.sol.value.set(...sol);
  }
}
