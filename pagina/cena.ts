/** O palco: campo em arcos de dez em dez metros, sol listrado, gente, vento e discos. */
import * as THREE from "three";
import { Bonecos, type Pessoa } from "./bonecos.ts";
import { Faixas, type Voos } from "./faixas.ts";
import type { Lugar, Olhar, Palco } from "./palco.ts";
import { DIA, NOITE, type Tema } from "./tema.ts";

THREE.ColorManagement.enabled = false;

const SOL: [number, number] = [1.5, -0.35];
const LUA: [number, number] = [-0.9, -0.5];

const vetor = (hex: string) => {
  const c = new THREE.Color(hex);
  return new THREE.Vector3(c.r, c.g, c.b);
};

const CHAO_COR = /* glsl */ `
varying vec3 vP;
uniform vec3 campoA, campoB, campoFora, linha;
uniform float refletor;
void main() {
  float d = length(vP.xz);
  float f = fwidth(d);
  float faixa = d / 10.;
  // arcos de dez metros, um tom sim, outro não, com a emenda sem serrilhado
  float lado = abs(fract(faixa / 2.) - .5) * 2. - .5;
  vec3 cor = mix(campoB, campoA, smoothstep(-f / 10., f / 10., lado));
  float fora = smoothstep(50. - f, 50. + f, d);
  if (refletor > .5) {
    vec2 e = (vP.xz - vec2(0., -21.)) / vec2(27., 31.);
    float l = length(e);
    fora = max(fora, smoothstep(1. - fwidth(l), 1. + fwidth(l), l));
  }
  cor = mix(cor, campoFora, fora);
  float perto = abs(d - 10. * floor(faixa + .5));
  float risco = (1. - smoothstep(.07, .07 + f, perto)) * step(5., d) * step(d, 45.);
  cor = mix(cor, linha, risco * .55);
  gl_FragColor = vec4(cor, 1.);
}`;

const SOL_COR = /* glsl */ `
varying vec2 vUv;
uniform vec3 aneis[5];
void main() {
  float r = length(vUv - .5) * 2.;
  float f = fwidth(r);
  if (r > 1.) discard;
  float x = r * 5.;
  int k = int(min(x, 4.999));
  vec3 cor = aneis[k];
  if (k < 4) cor = mix(cor, aneis[k + 1], smoothstep(1. - f * 5., 1., fract(x)));
  gl_FragColor = vec4(cor, 1. - smoothstep(1. - f * 1.5, 1., r));
}`;

const FITINHA = /* glsl */ `
attribute vec3 onde;
attribute vec2 vento;
uniform float tempo;
varying float vV;
varying float vU;
void main() {
  float v = length(vento);
  vec2 rumo = v > .05 ? vento / v : vec2(1., 0.);
  // vento fraco deixa a fitinha caída; forte estica
  float forca = smoothstep(0., 4., v);
  float u = position.x;
  float mexe = sin(u * 7. - tempo * (3. + v * 2.) + onde.x) * .16 * u;
  float fora = u * mix(.35, 1.9, forca);
  float cai = u * u * mix(1.3, .12, forca);
  vec2 lado = vec2(-rumo.y, rumo.x);
  vec2 chao = rumo * fora + lado * mexe;
  vV = position.y;
  vU = u;
  vec3 p = onde + vec3(chao.x, 2.75 - cai + (position.y - .5) * .42 * (1. - u * .35), -chao.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const FITINHA_COR = /* glsl */ `
varying float vV;
varying float vU;
uniform vec3 a, b;
void main() {
  if (vU < .02) { gl_FragColor = vec4(b, 1.); return; }
  gl_FragColor = vec4(abs(vV - .5) < .17 ? b : a, 1.);
}`;

export class Cena implements Palco {
  private readonly faixas = new Faixas();
  private readonly bonecos = new Bonecos(14);
  private readonly camera = new THREE.PerspectiveCamera(36, 1, 0.5, 500);
  private readonly render: THREE.WebGLRenderer;
  private readonly mundo = new THREE.Scene();
  private readonly chao: THREE.ShaderMaterial;
  private readonly sol: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly serras: THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial>[];
  private readonly numeros: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly aros: THREE.InstancedMesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly mastros: THREE.InstancedMesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  private readonly fitinhas: THREE.InstancedBufferGeometry;
  private readonly fitinha: THREE.ShaderMaterial;
  private readonly olhando = { de: new THREE.Vector3(0, 9, 13), para: new THREE.Vector3(0, 0, -19), lente: 36 };
  private readonly alvo = { de: new THREE.Vector3(0, 9, 13), para: new THREE.Vector3(0, 0, -19), lente: 36 };
  private readonly m = new THREE.Matrix4();
  private readonly ponto = new THREE.Vector3();
  private readonly cor = new THREE.Color();
  private noite = false;
  largura = 1;
  altura = 1;

  constructor(tela: HTMLCanvasElement) {
    this.render = new THREE.WebGLRenderer({ canvas: tela, antialias: true, powerPreference: "high-performance" });
    this.render.outputColorSpace = THREE.LinearSRGBColorSpace;

    this.chao = new THREE.ShaderMaterial({
      vertexShader: "varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }",
      fragmentShader: CHAO_COR,
      uniforms: { campoA: { value: vetor("#000") }, campoB: { value: vetor("#000") }, campoFora: { value: vetor("#000") }, linha: { value: vetor("#000") }, refletor: { value: 0 } },
    });
    const plano = new THREE.Mesh(new THREE.PlaneGeometry(700, 420), this.chao);
    plano.rotation.x = -Math.PI / 2;
    plano.position.z = -170;
    this.mundo.add(plano);

    this.sol = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
        fragmentShader: SOL_COR,
        uniforms: { aneis: { value: DIA.sol.map(vetor) } },
        transparent: true,
        depthWrite: false,
      }),
    );
    this.sol.renderOrder = -3;
    this.mundo.add(this.sol);

    this.serras = [0, 1].map((k) => {
      const s = new THREE.Shape();
      s.moveTo(-330, -30);
      for (let x = -330; x <= 330; x += 10) s.lineTo(x, k ? 9 + 6 * Math.sin(x / 47 + 1) + 3 * Math.sin(x / 19) : 4.5 + 3 * Math.sin(x / 31 + 4) + 1.4 * Math.sin(x / 11));
      s.lineTo(330, -30);
      const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial());
      m.position.z = k ? -205 : -195;
      m.renderOrder = k ? -2 : -1;
      this.mundo.add(m);
      return m;
    });

    this.aros = new THREE.InstancedMesh(new THREE.RingGeometry(0.72, 1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 200);
    this.aros.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(600), 3);
    this.aros.frustumCulled = false;
    this.aros.renderOrder = 0;
    this.aros.count = 0;
    this.mundo.add(this.aros);

    this.mastros = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 2.95, 6).translate(0, 1.475, 0), new THREE.MeshBasicMaterial({ color: "#f9eed6" }), 12);
    this.mastros.frustumCulled = false;
    this.mastros.count = 0;
    this.mundo.add(this.mastros);

    const g = (this.fitinhas = new THREE.InstancedBufferGeometry());
    const pos: number[] = [];
    const idx: number[] = [];
    for (let s = 0; s <= 14; s++) {
      pos.push(s / 14, 0, 0, s / 14, 1, 0);
      if (s < 14) idx.push(s * 2, s * 2 + 1, s * 2 + 2, s * 2 + 1, s * 2 + 3, s * 2 + 2);
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.setAttribute("onde", new THREE.InstancedBufferAttribute(new Float32Array(36), 3));
    g.setAttribute("vento", new THREE.InstancedBufferAttribute(new Float32Array(24), 2));
    g.instanceCount = 0;
    this.fitinha = new THREE.ShaderMaterial({ vertexShader: FITINHA, fragmentShader: FITINHA_COR, side: THREE.DoubleSide, uniforms: { tempo: { value: 0 }, a: { value: vetor("#ec7230") }, b: { value: vetor("#f9eed6") } } });
    const fitas = new THREE.Mesh(g, this.fitinha);
    fitas.frustumCulled = false;
    fitas.renderOrder = 3;
    this.mundo.add(fitas);

    this.mundo.add(this.faixas.grupo, this.bonecos.grupo);
    this.vestir(false);
  }

  /** Os números pintados na grama. Espera a letra do cartaz carregar. */
  pintarNumeros(): void {
    for (const m of [10, 20, 30, 40]) {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 128;
      const g = c.getContext("2d")!;
      g.font = "104px Shrikhand";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "#f7ead0";
      g.fillText(String(m), 128, 70);
      const textura = new THREE.CanvasTexture(c);
      textura.anisotropy = 8;
      const n = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.2 * 1.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: textura, transparent: true, opacity: 0.7, depthWrite: false }));
      const a = (m === 10 ? 47 : 40) * (Math.PI / 180);
      n.position.set(Math.sin(a) * (m - 2.6), 0.015, -Math.cos(a) * (m - 2.6));
      n.rotation.y = -a * 0.75;
      n.renderOrder = 0;
      this.numeros.push(n);
      this.mundo.add(n);
    }
  }

  get gente(): Pessoa[] {
    return this.bonecos.gente;
  }

  mostrar(voos: Voos | undefined): void {
    this.faixas.mostrar(voos);
  }

  relogio(agora: number): void {
    this.faixas.relogio(agora);
  }

  ajustar(o: { cauda?: number; abre?: number; largura?: number; raio?: number }): void {
    this.faixas.ajustar(o);
  }

  vestir(noite: boolean): void {
    const t: Tema = noite ? NOITE : DIA;
    this.render.setClearColor(new THREE.Color(t.ceu), 1);
    const u = this.chao.uniforms;
    u.campoA!.value = vetor(t.campoA);
    u.campoB!.value = vetor(t.campoB);
    u.campoFora!.value = vetor(t.campoFora);
    u.linha!.value = vetor(t.linha);
    u.refletor!.value = t.refletor ? 1 : 0;
    this.sol.material.uniforms.aneis!.value = t.sol.map(vetor);
    this.noite = noite;
    this.pendurar();
    this.serras[0]!.material.color.set(t.serra);
    this.serras[1]!.material.color.set(t.serraDeTras);
    const s = noite ? LUA : SOL;
    this.faixas.sombra(t.sombra, s);
    this.bonecos.sombra(t.sombra, s);
  }

  /** O sol fica atrás da serra; a lua, menor, no alto. Em tela estreita os dois encolhem e saem de trás do título. */
  private pendurar(): void {
    const aspecto = this.largura / this.altura;
    // metade do que a tela mostra lá no fundo, em metros
    const meia = 83 * aspecto;
    const { position: p, scale } = this.sol;
    if (this.noite) {
      if (aspecto < 0.9) p.set(50, 27, -215);
      else p.set(Math.min(62, meia * 0.6), 52, -215);
      scale.setScalar(aspecto < 0.9 ? 36 : Math.min(54, meia * 0.5));
    } else {
      if (aspecto < 0.9) p.set(34, 0, -215);
      else p.set(aspecto < 1.6 ? meia * 0.55 : 34, 9, -215);
      scale.setScalar(aspecto < 0.9 ? 88 : Math.min(124, meia));
    }
  }

  /** `sobe` empurra a cena para cima, em pixels, para o placar caber embaixo. */
  medir(largura: number, altura: number, nitidez: number, sobe = 0): void {
    this.largura = largura;
    this.altura = altura;
    this.render.setPixelRatio(nitidez);
    this.render.setSize(largura, altura, false);
    this.camera.aspect = largura / altura;
    this.camera.setViewOffset(largura, altura, 0, sobe, largura, altura);
    this.pendurar();
  }

  /** Para onde a câmera vai. Com `ja`, corta em vez de andar. */
  olhar(o: Olhar, ja = false): void {
    this.alvo.de.set(...o.de);
    this.alvo.para.set(...o.para);
    this.alvo.lente = o.lente;
    if (ja) {
      this.olhando.de.copy(this.alvo.de);
      this.olhando.para.copy(this.alvo.para);
      this.olhando.lente = this.alvo.lente;
      this.apontar(0);
    }
  }

  private apontar(tempo: number): void {
    const { de, para, lente } = this.olhando;
    // um balanço de mão, quase nada, para o cartaz não parecer foto
    this.camera.position.set(de.x + Math.sin(tempo * 0.23) * 0.35, de.y + Math.sin(tempo * 0.17) * 0.12, de.z);
    this.camera.lookAt(para);
    this.camera.fov = lente;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  /** Onde fica na tela um ponto do campo, em pixels. */
  naTela(x: number, y: number, z: number): { x: number; y: number } {
    const p = this.ponto.set(x, z, -y).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.largura, y: ((1 - p.y) / 2) * this.altura };
  }

  /** Um aro no chão por alvo: vazado enquanto ninguém chegou, cheio de cor quando chegou. */
  aro(i: number, x: number, y: number, raio: number, cor: string): void {
    this.m.makeScale(raio, 1, raio).setPosition(x, 0.02, -y);
    this.aros.setMatrixAt(i, this.m);
    this.aros.setColorAt(i, this.cor.set(cor));
  }

  quantosAros(n: number): void {
    this.aros.count = n;
    this.aros.instanceMatrix.needsUpdate = true;
    if (this.aros.instanceColor) this.aros.instanceColor.needsUpdate = true;
  }

  /** Um mastro com fitinha para cada vento. */
  ventos(lista: Lugar[]): void {
    const onde = this.fitinhas.getAttribute("onde") as THREE.InstancedBufferAttribute;
    const vento = this.fitinhas.getAttribute("vento") as THREE.InstancedBufferAttribute;
    lista.forEach((v, i) => {
      const lado = v.x >= 0 ? 1 : -1;
      const x = v.x + lado * 1.7;
      onde.setXYZ(i, x, 0, -v.y);
      vento.setXY(i, v.ventoX, v.ventoY);
      this.mastros.setMatrixAt(i, this.m.makeTranslation(x, 0, -v.y));
    });
    onde.needsUpdate = vento.needsUpdate = this.mastros.instanceMatrix.needsUpdate = true;
    this.fitinhas.instanceCount = this.mastros.count = lista.length;
  }

  desenhar(tempo: number, dt: number): void {
    const k = 1 - Math.exp(-dt * 2.2);
    this.olhando.de.lerp(this.alvo.de, k);
    this.olhando.para.lerp(this.alvo.para, k);
    this.olhando.lente += (this.alvo.lente - this.olhando.lente) * k;
    this.apontar(tempo);
    this.fitinha.uniforms.tempo!.value = tempo;
    this.bonecos.desenhar(tempo);
    this.render.render(this.mundo, this.camera);
  }

  /** Quantos triângulos e chamadas o último quadro custou. */
  get custo(): { chamadas: number; triangulos: number } {
    const { calls, triangles } = this.render.info.render;
    return { chamadas: calls, triangulos: triangles };
  }
}
