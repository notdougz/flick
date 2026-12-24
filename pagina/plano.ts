/**
 * O mesmo cartaz em desenho 2D, para aparelho sem placa de vídeo: a mesma câmera, o mesmo sol e a mesma
 * gente do 3D, com a perspectiva feita aqui, na mão. Não usa o three.js.
 *
 * Eixos da cena, iguais aos do 3D: x para a direita, y para cima, z para trás de quem lança. O campo
 * (x direita, y frente, z cima) entra como (x, z, -y).
 */
import { SEGUNDOS_POR_PONTO } from "../src/campo.ts";
import { CONES, FUNDO, GOL, LADO, LINHA, LUA, OUTRO_FUNDO, SERRAS, SERRA_ATE, SOL, astro } from "./cenario.ts";
import type { Lugar, Olhar, Palco } from "./palco.ts";
import { posar, type Pessoa, type Pincel } from "./pose.ts";
import { CORES, DIA, LISTRAS, NOITE, type Tema } from "./tema.ts";
import { BARRADO, PEGO, type Voos } from "./voos.ts";

/** mais perto da câmera que isto, em metros, não se desenha */
const PERTO = 0.6;
/** em quantos trechos cada fita se divide */
const TRECHOS = 14;
const TRECHOS_SIMPLES = 8;

/** cor mais escura, para o lado que o sol não pega */
const escura = (hex: string, k = 0.74): string =>
  `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k)).join()})`;
const ESCURAS = new Map<string, string>();
const naSombra = (cor: string): string => {
  let e = ESCURAS.get(cor);
  if (!e) ESCURAS.set(cor, (e = escura(cor)));
  return e;
};
/** as listras com o disco deitado e com ele inclinado, que pega menos luz */
const INCLINADAS = LISTRAS.map((l) => l.map((c) => escura(c, 0.84)));

const suave = (de: number, ate: number, v: number) => {
  const x = Math.min(Math.max((v - de) / (ate - de), 0), 1);
  return x * x * (3 - 2 * x);
};

type Traco = { fundo: number; osso: boolean; ax: number; ay: number; bx: number; by: number; rx: number; ry: number; cor: string };

export class Plano implements Palco, Pincel {
  readonly gente: Pessoa[] = [];
  largura = 1;
  altura = 1;
  /** aparelho que nem assim acompanha: menos listras e sem sombra das fitas */
  simples = false;
  private g: CanvasRenderingContext2D;
  private readonly frente: CanvasRenderingContext2D;
  private readonly tela: HTMLCanvasElement;
  /** céu, sol, morros e campo só mudam com a câmera: ficam prontos em uma tela à parte */
  private readonly fundo = document.createElement("canvas");
  private fundoVale = false;
  private tema: Tema = DIA;
  private sol = SOL;
  private voos: Voos | undefined;
  private agora = 0;
  private fita = { cauda: 1.1, abre: 12, largura: 0.62, raio: 0.36 };
  private nitidez = 1;
  private aros: { x: number; y: number; raio: number; cor: string }[] = [];
  private mastros: Lugar[] = [];
  private oficial = false;

  // a câmera: onde está, para onde vai e os três eixos dela
  private readonly olhando = { de: [0, 9, 13], para: [0, 0, -19], lente: 36 };
  private alvo: Olhar = { de: [0, 9, 13], para: [0, 0, -19], lente: 36 };
  private dir = [1, 0, 0];
  private cima = [0, 1, 0];
  private rumo = [0, 0, -1];
  private foco = 1;
  // o último ponto projetado: lugar na tela, pixels por metro ali e distância da câmera
  private px = 0;
  private py = 0;
  private pk = 0;
  private pz = 0;

  private tracos: Traco[] = [];
  private readonly es = new Float32Array((TRECHOS + 1) * 2);
  private readonly ds = new Float32Array((TRECHOS + 1) * 2);

  constructor(tela: HTMLCanvasElement) {
    this.tela = tela;
    this.g = this.frente = tela.getContext("2d", { alpha: false })!;
  }

  vestir(noite: boolean): void {
    this.tema = noite ? NOITE : DIA;
    this.sol = noite ? LUA : SOL;
    this.fundoVale = false;
  }

  medir(largura: number, altura: number, nitidez: number): void {
    Object.assign(this, { largura, altura, nitidez });
    for (const t of [this.tela, this.fundo]) {
      t.width = Math.round(largura * nitidez);
      t.height = Math.round(altura * nitidez);
    }
    this.apontar();
  }

  olhar(o: Olhar, ja = false): void {
    this.alvo = o;
    if (!ja) return;
    this.olhando.de = [...o.de];
    this.olhando.para = [...o.para];
    this.olhando.lente = o.lente;
    this.apontar();
  }

  private apontar(): void {
    const { de, para, lente } = this.olhando;
    const [fx, fy, fz] = [para[0]! - de[0]!, para[1]! - de[1]!, para[2]! - de[2]!];
    const l = Math.hypot(fx, fy, fz);
    const chao = Math.hypot(fx, fz);
    this.rumo = [fx / l, fy / l, fz / l];
    this.dir = [-fz / chao, 0, fx / chao];
    const [dx, , dz] = this.dir as [number, number, number];
    const [rx, ry, rz] = this.rumo as [number, number, number];
    this.cima = [-dz * ry, dz * rx - dx * rz, dx * ry];
    this.foco = this.altura / 2 / Math.tan((lente * Math.PI) / 360);
    this.fundoVale = false;
  }

  /** Põe em px, py, pk e pz onde cai na tela um ponto da cena. */
  private ver(x: number, y: number, z: number): void {
    const { de } = this.olhando;
    const a = x - de[0]!;
    const b = y - de[1]!;
    const c = z - de[2]!;
    const { dir, cima, rumo } = this;
    this.pz = a * rumo[0]! + b * rumo[1]! + c * rumo[2]!;
    this.pk = this.foco / Math.max(this.pz, PERTO);
    this.px = this.largura / 2 + (a * dir[0]! + c * dir[2]!) * this.pk;
    this.py = this.altura / 2 - (a * cima[0]! + b * cima[1]! + c * cima[2]!) * this.pk;
  }

  naTela(x: number, y: number, z: number): { x: number; y: number } {
    this.ver(x, z, -y);
    return { x: this.px, y: this.py };
  }

  mostrar(voos: Voos | undefined): void {
    this.voos = voos;
  }

  relogio(agora: number): void {
    this.agora = agora;
  }

  ajustar(o: { cauda?: number; abre?: number; largura?: number; raio?: number }): void {
    Object.assign(this.fita, o);
  }

  aro(i: number, x: number, y: number, raio: number, cor: string): void {
    this.aros[i] = { x, y, raio, cor };
  }

  quantosAros(n: number): void {
    this.aros.length = n;
  }

  ventos(lista: Lugar[]): void {
    this.mastros = lista;
  }

  desenhar(tempo: number, dt: number): void {
    this.andar(dt);
    if (!this.fundoVale) this.pintarFundo();
    const g = (this.g = this.frente);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.fundo, 0, 0);
    this.inteiro();
    this.pintarAros();
    this.sombras(tempo);
    // de trás para a frente. Quem lança e quem marca ficam perto da câmera, na frente das fitas
    const [lanca, marca, ...recebem] = this.gente;
    const nomes = new Map(this.gente.map((p, i) => [p, i]));
    const pinta = (p: Pessoa | undefined) => p?.tamanho && this.pessoa(p, nomes.get(p)!, tempo);
    const longe: { y: number; pinta(): unknown }[] = [
      ...recebem.filter((p) => p.y > 1).map((p) => ({ y: p.y, pinta: () => pinta(p) })),
      ...this.mastros.map((m) => ({ y: m.y, pinta: () => this.mastro(m, tempo) })),
    ];
    for (const c of longe.sort((a, b) => b.y - a.y)) c.pinta();
    this.discos(false);
    pinta(marca);
    this.discos(true);
    for (const p of [lanca, ...recebem.filter((r) => r.y <= 1)].sort((a, b) => (b?.y ?? 0) - (a?.y ?? 0))) pinta(p);
  }

  private inteiro(): void {
    this.g.setTransform(this.nitidez, 0, 0, this.nitidez, 0, 0);
  }

  private andar(dt: number): void {
    const { olhando: o, alvo: a } = this;
    const longe = Math.abs(a.lente - o.lente) + a.de.reduce((t, v, i) => t + Math.abs(v - o.de[i]!) + Math.abs(a.para[i]! - o.para[i]!), 0);
    if (longe === 0) return;
    // no fim do caminho encosta de vez, para o fundo parar de ser refeito
    const k = longe < 0.02 ? 1 : 1 - Math.exp(-dt * 2.2);
    if (!k) return;
    for (let i = 0; i < 3; i++) {
      o.de[i]! += (a.de[i]! - o.de[i]!) * k;
      o.para[i]! += (a.para[i]! - o.para[i]!) * k;
    }
    o.lente += (a.lente - o.lente) * k;
    if (k === 1) Object.assign(o, { de: [...a.de], para: [...a.para], lente: a.lente });
    this.apontar();
  }

  // ---- fundo

  /** Um contorno no chão, cortado onde passa por trás da câmera. */
  private noChao(pontos: [number, number][]): void {
    const { g } = this;
    const { de } = this.olhando;
    const { rumo } = this;
    const fundo = (x: number, z: number) => (x - de[0]!) * rumo[0]! - de[1]! * rumo[1]! + (z - de[2]!) * rumo[2]! - PERTO;
    let primeiro = true;
    const poe = (x: number, z: number) => {
      this.ver(x, 0, z);
      if (primeiro) g.moveTo(this.px, this.py);
      else g.lineTo(this.px, this.py);
      primeiro = false;
    };
    for (let i = 0; i < pontos.length; i++) {
      const [ax, az] = pontos[i]!;
      const [bx, bz] = pontos[(i + 1) % pontos.length]!;
      const a = fundo(ax, az);
      const b = fundo(bx, bz);
      if (a >= 0) poe(ax, az);
      if (a >= 0 !== b >= 0) {
        const f = a / (a - b);
        poe(ax + f * (bx - ax), az + f * (bz - az));
      }
    }
    g.closePath();
  }

  private oval(x: number, z: number, rx: number, rz: number): void {
    this.g.beginPath();
    this.noChao(Array.from({ length: 96 }, (_, i) => [x + rx * Math.sin((i * Math.PI) / 48), z - rz * Math.cos((i * Math.PI) / 48)]));
  }

  private pintarFundo(): void {
    this.fundoVale = true;
    const g = (this.g = this.fundo.getContext("2d", { alpha: false })!);
    const { tema, largura, altura } = this;
    this.inteiro();
    g.fillStyle = tema.ceu;
    g.fillRect(0, 0, largura, altura);
    const s = astro(tema === NOITE, largura / altura);
    this.ver(s.x + (this.alvo.sol ?? 0), s.y, s.z);
    for (let k = 4; k >= 0; k--) {
      g.fillStyle = tema.sol[k]!;
      g.beginPath();
      g.arc(this.px, this.py, ((k + 1) / 5) * (s.tamanho / 2) * this.pk, 0, 7);
      g.fill();
    }
    for (const k of [1, 0] as const) {
      const { z, altura: alto } = SERRAS[k];
      g.fillStyle = k ? tema.serraDeTras : tema.serra;
      g.beginPath();
      for (let x = -SERRA_ATE; x <= SERRA_ATE; x += 5) {
        this.ver(x, alto(x), z);
        g.lineTo(this.px, this.py);
      }
      g.lineTo(largura * 3, altura);
      g.lineTo(-largura * 3, altura);
      g.fill();
    }
    this.ver(0, 0, SERRAS[0].z);
    g.fillStyle = tema.campoFora;
    g.fillRect(0, this.py, largura, altura - this.py);

    g.save();
    if (tema.refletor) {
      this.oval(0, -21, 27, 31);
      g.clip();
    }
    if (this.oficial) {
      this.retangulo(LADO, OUTRO_FUNDO, FUNDO);
      g.clip();
    }
    [50, 45, 35, 25, 15, 5].forEach((raio, i) => {
      this.oval(0, 0, raio, raio);
      g.fillStyle = i % 2 ? tema.campoA : tema.campoB;
      g.fill();
    });
    g.restore();
    if (!this.oficial) return;
    g.fillStyle = tema.linha;
    g.globalAlpha = 0.85;
    // a linha tem a largura dela no chão, e nunca menos de um ponto na tela
    for (const y of [GOL, FUNDO]) {
      this.ver(0, 0, -y);
      const alto = Math.max(LINHA, (0.6 * this.pz) / (this.pk * Math.max(this.olhando.de[1]!, 1)));
      this.retangulo(LADO, y - alto, y + alto);
      g.fill();
    }
    for (const s of [-1, 1]) {
      this.ver(s * LADO, 0, -FUNDO);
      const meia = Math.max(LINHA, 0.6 / this.pk);
      g.beginPath();
      this.noChao([[s * LADO - LINHA, -OUTRO_FUNDO], [s * LADO + LINHA, -OUTRO_FUNDO], [s * LADO + meia, -FUNDO], [s * LADO - meia, -FUNDO]]);
      g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = CORES.LARANJA;
    for (const [x, y] of CONES) {
      this.ver(x, 0, -y);
      const k = this.pk;
      g.beginPath();
      g.moveTo(this.px - 0.22 * k, this.py);
      g.lineTo(this.px, this.py - 0.42 * k);
      g.lineTo(this.px + 0.22 * k, this.py);
      g.fill();
    }
  }

  /** Um pedaço do campo, de um lado ao outro, entre duas distâncias de quem lança. */
  private retangulo(lado: number, de: number, ate: number): void {
    this.g.beginPath();
    this.noChao([[-lado, -de], [lado, -de], [lado, -ate], [-lado, -ate]]);
  }

  linhas(sim: boolean): void {
    this.oficial = sim;
    this.fundoVale = false;
  }

  private pintarAros(): void {
    const { g } = this;
    for (const a of this.aros) {
      this.ver(a.x, 0, -a.y - a.raio);
      const topo = this.py;
      this.ver(a.x, 0, -a.y + a.raio);
      const base = this.py;
      this.ver(a.x, 0, -a.y);
      const rx = a.raio * this.pk;
      const ry = (base - topo) / 2;
      g.fillStyle = a.cor;
      g.beginPath();
      g.ellipse(this.px, (topo + base) / 2, rx, ry, 0, 0, 7);
      g.ellipse(this.px, (topo + base) / 2, rx * 0.72, ry * 0.72, 0, 0, 7, true);
      g.fill("evenodd");
    }
  }

  // ---- gente

  private pessoa(p: Pessoa, i: number, tempo: number): void {
    const { g } = this;
    this.tracos = [];
    posar(p, i, tempo, this);
    for (const t of this.tracos.sort((a, b) => b.fundo - a.fundo)) {
      if (t.osso) {
        // a luz vem da esquerda: o traço inteiro na cor da sombra, e outro mais fino por cima
        for (const [cor, largo, fora] of [[naSombra(t.cor), 2, 0], [t.cor, 1.46, 0.27]] as const) {
          g.strokeStyle = cor;
          g.lineWidth = t.rx * largo;
          g.beginPath();
          g.moveTo(t.ax - t.rx * fora, t.ay - t.rx * fora * 0.6);
          g.lineTo(t.bx - t.rx * fora, t.by - t.rx * fora * 0.6);
          g.stroke();
        }
      } else {
        g.fillStyle = naSombra(t.cor);
        g.beginPath();
        g.ellipse(t.ax, t.ay, t.rx, t.ry, 0, 0, 7);
        g.fill();
        g.fillStyle = t.cor;
        g.beginPath();
        g.ellipse(t.ax - t.rx * 0.13, t.ay - t.ry * 0.09, t.rx * 0.86, t.ry * 0.89, 0, 0, 7);
        g.fill();
      }
    }
  }

  osso(ax: number, ay: number, az: number, bx: number, by: number, bz: number, raio: number, cor: string): void {
    this.ver(ax, ay, az);
    const [x, y, z, k] = [this.px, this.py, this.pz, this.pk];
    this.ver(bx, by, bz);
    this.tracos.push({ fundo: (z + this.pz) / 2, osso: true, ax: x, ay: y, bx: this.px, by: this.py, rx: (raio * (k + this.pk)) / 2, ry: 0, cor });
  }

  bola(x: number, y: number, z: number, rx: number, ry: number, cor: string): void {
    this.ver(x, y, z);
    this.tracos.push({ fundo: this.pz, osso: false, ax: this.px, ay: this.py, bx: 0, by: 0, rx: rx * this.pk, ry: ry * this.pk, cor });
  }

  /** Um mastro com a fitinha que mostra o vento, com a mesma conta do 3D. */
  private mastro(m: Lugar, tempo: number): void {
    const { g } = this;
    const x = m.x + (m.x >= 0 ? 1.7 : -1.7);
    this.ver(x, 0, -m.y);
    const [bx, by] = [this.px, this.py];
    this.ver(x, 2.95, -m.y);
    g.strokeStyle = CORES.CREME;
    g.lineWidth = Math.max(0.09 * this.pk, 1);
    g.beginPath();
    g.moveTo(bx, by);
    g.lineTo(this.px, this.py);
    g.stroke();
    const v = Math.hypot(m.ventoX, m.ventoY);
    const [rx, ry] = v > 0.05 ? [m.ventoX / v, m.ventoY / v] : [1, 0];
    const forca = suave(0, 4, v);
    for (const [cor, de, ate] of [[CORES.LARANJA, 0, 1], [CORES.CREME, 0.33, 0.67]] as const) {
      g.fillStyle = cor;
      g.beginPath();
      for (let i = 0; i < 16; i++) {
        const u = (i < 8 ? i : 15 - i) / 7;
        const borda = i < 8 ? de : ate;
        const mexe = Math.sin(u * 7 - tempo * (3 + v * 2) + x) * 0.16 * u;
        const fora = u * (0.35 + 1.55 * forca);
        const cai = u * u * (1.3 - 1.18 * forca);
        this.ver(x + rx * fora - ry * mexe, 2.75 - cai + (borda - 0.5) * 0.42 * (1 - u * 0.35), -(m.y + ry * fora + rx * mexe));
        g.lineTo(this.px, this.py);
      }
      g.fill();
    }
  }

  // ---- discos

  /** Que parte da trilha do disco `i` aparece agora, em segundos. */
  private trecho({ sortes }: Voos, i: number): [rabo: number, cabeca: number, inteira: number, depois: number] {
    const fim = sortes[i * 4]!;
    const pego = sortes[i * 4 + 1] === PEGO;
    const cabeca = Math.min(this.agora, fim);
    const depois = Math.max(this.agora - fim, 0);
    // quem chegou na mão ganha a fita inteira, da mão de um à mão do outro
    const inteira = pego ? suave(0, 0.4, depois) : 0;
    return [Math.max(cabeca - Math.max(this.fita.cauda - (pego ? 0 : depois * 1.6), 0), 0) * (1 - inteira), cabeca, inteira, depois];
  }

  /** As duas bordas da fita na tela, em `es` e `ds`. Devolve a largura maior, em pixels, e quanto ela está deitada. */
  private bordas(v: Voos, i: number, rabo: number, cabeca: number, inteira: number, trechos: number, sombra: boolean): [largo: number, deitada: number] {
    const { es, ds, fita } = this;
    const { dados, passo } = v;
    const ultimo = v.sortes[i * 4 + 3]!;
    const de = i * 2 * passo * 4;
    let largo = 0;
    let deitada = 0;
    for (let s = 0; s <= trechos; s++) {
      const u = s / trechos;
      const k = Math.min((rabo + (cabeca - rabo) * u) / SEGUNDOS_POR_PONTO, ultimo);
      const a = Math.floor(k);
      const f = k - a;
      const o = de + a * 4;
      const q = de + Math.min(a + 1, ultimo) * 4;
      const n = passo * 4;
      const no = (c: number) => dados[o + c]! + (dados[q + c]! - dados[o + c]!) * f;
      const [x, y, z, nx, ny, nz] = [no(0), no(1), no(2), no(n), no(n + 1), no(n + 2)];
      // a borda fica de lado para o rumo, no plano do disco
      const r = de + Math.max(a - 2, 0) * 4;
      const t = de + Math.min(a + 2, ultimo) * 4;
      const [vx, vy, vz] = [dados[t]! - dados[r]!, dados[t + 1]! - dados[r + 1]!, dados[t + 2]! - dados[r + 2]!];
      let [bx, by, bz] = [vy * nz - vz * ny, vz * nx - vx * nz, vx * ny - vy * nx];
      const l = Math.hypot(bx, by, bz);
      if (l > 1e-6) [bx, by, bz] = [bx / l, by / l, bz / l];
      else [bx, by, bz] = [1, 0, 0];
      const abre = 0.2 + 0.8 * suave(0, fita.abre, Math.hypot(x, y));
      const w = (fita.largura * abre * (inteira + (1 - inteira) * suave(0, 0.35, u))) / 2;
      deitada += Math.abs(nz) / (trechos + 1);
      for (const [lado, alvo] of [[-1, es], [1, ds]] as const) {
        const [cx, cy, cz] = [x + bx * w * lado, y + by * w * lado, z + bz * w * lado];
        if (sombra) this.ver(cx + this.sol[0] * cz, 0.03, -cy + this.sol[1] * cz);
        else this.ver(cx, cz, -cy);
        alvo[s * 2] = this.px;
        alvo[s * 2 + 1] = this.py;
      }
      largo = Math.max(largo, Math.hypot(es[s * 2]! - ds[s * 2]!, es[s * 2 + 1]! - ds[s * 2 + 1]!));
    }
    return [largo, deitada];
  }

  /** Contorno da fita, de `corta` (0 a 1) até a borda direita. */
  private contorno(trechos: number, corta: number): void {
    const { g, es, ds } = this;
    for (let s = 0; s <= trechos; s++) {
      const x = es[s * 2]! + (ds[s * 2]! - es[s * 2]!) * corta;
      const y = es[s * 2 + 1]! + (ds[s * 2 + 1]! - es[s * 2 + 1]!) * corta;
      if (s) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    for (let s = trechos; s >= 0; s--) g.lineTo(ds[s * 2]!, ds[s * 2 + 1]!);
    g.closePath();
  }

  /** As sombras são um desenho só: onde uma cobre a outra não escurece de novo. */
  private sombras(tempo: number): void {
    const { g, sol, voos: v, tema } = this;
    g.fillStyle = g.strokeStyle = tema.sombra;
    g.lineCap = "round";
    if (v && !this.simples) {
      g.beginPath();
      for (let i = 0; i < v.quantos; i++) {
        const [rabo, cabeca, inteira] = this.trecho(v, i);
        if (cabeca - rabo < 0.03) continue;
        // um disco sozinho no campo tem a sombra olhada de perto
        const trechos = v.quantos > 4 ? 6 : TRECHOS;
        this.bordas(v, i, rabo, cabeca, inteira, trechos, true);
        this.contorno(trechos, 0);
      }
      g.fill();
    }
    const cai: Pincel = {
      osso: (ax, ay, az, bx, by, bz, raio) => {
        this.ver(ax + sol[0] * ay, 0, az + sol[1] * ay);
        const [x, y, k] = [this.px, this.py, this.pk];
        this.ver(bx + sol[0] * by, 0, bz + sol[1] * by);
        g.lineWidth = raio * (k + this.pk) * 0.62;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(this.px, this.py);
        g.stroke();
      },
      bola: (x, y, z, rx) => {
        this.ver(x + sol[0] * y, 0, z + sol[1] * y);
        g.beginPath();
        g.ellipse(this.px, this.py, rx * this.pk * 1.25, rx * this.pk * 0.42, 0, 0, 7);
        g.fill();
      },
    };
    this.gente.forEach((p, i) => p.tamanho && posar(p, i, tempo, cai));
  }

  /** @param barrados os que bateram em quem marca se desenham depois dele, porque ficam na frente */
  private discos(barrados: boolean): void {
    const { g, voos: v, simples } = this;
    if (!v) return;
    const trechos = simples ? TRECHOS_SIMPLES : TRECHOS;
    for (let i = 0; i < v.quantos; i++) {
      const sorte = v.sortes[i * 4 + 1];
      if ((sorte === BARRADO) !== barrados) continue;
      const [rabo, cabeca, inteira, depois] = this.trecho(v, i);
      if (cabeca <= 1e-3) continue;
      const qual = v.sortes[i * 4 + 2]!;
      if (cabeca - rabo > 0.02) {
        const [largo, deitada] = this.bordas(v, i, rabo, cabeca, inteira, trechos, false);
        const cores = (deitada < 0.8 ? INCLINADAS : LISTRAS)[qual]!;
        // de longe cabem menos listras: fita fina fica com uma ou três
        const listras = largo < 2.6 ? [[0, 2]] : largo < 7 || simples ? [[0, 0], [0.3, 2], [0.72, 3]] : [[0, 0], [0.2, 1], [0.4, 2], [0.6, 3], [0.8, 4]];
        for (const [corta, cor] of listras as [number, number][]) {
          g.fillStyle = cores[cor]!;
          g.beginPath();
          this.contorno(trechos, corta);
          g.fill();
        }
      }
      this.disco(v, i, cabeca, depois, qual);
    }
    this.inteiro();
  }

  private disco({ dados, passo, sortes }: Voos, i: number, t: number, depois: number, qual: number): void {
    const { g, nitidez: q } = this;
    const o = (i * 2 * passo + Math.min(Math.round(t / SEGUNDOS_POR_PONTO), sortes[i * 4 + 3]!)) * 4;
    const [x, y] = [dados[o]!, dados[o + 1]!];
    let z = dados[o + 2]!;
    // quem bateu no marcador cai ali mesmo
    if (sortes[i * 4 + 1] === BARRADO) z = Math.max(z - 4.9 * depois * depois, 0.06);
    const n = o + passo * 4;
    const [nx, ny, nz] = [dados[n]!, dados[n + 1]!, dados[n + 2]!];
    this.ver(x, z, -y);
    const [cx, cy, k] = [this.px, this.py, this.pk];
    // dois eixos no plano do disco, levados para a tela: é o que faz o círculo virar a elipse certa
    const l = Math.hypot(nz, nx) || 1;
    const [ax, az] = [nz / l, -nx / l];
    const [bx, by, bz] = [ny * az, nz * ax - nx * az, -ny * ax];
    this.ver(x + ax, z + az, -y);
    const [ux, uy] = [this.px - cx, this.py - cy];
    this.ver(x + bx, z + bz, -(y + by));
    const [wx, wy] = [this.px - cx, this.py - cy];
    const raio = this.fita.raio * (sortes[i * 4 + 1] === PEGO ? 1 - suave(0, 0.25, depois - 0.1) * 0.25 : 1);
    const cores = LISTRAS[qual]!;
    // visto de quina o disco some: a grossura dele segura um risco
    g.setTransform(ux * q, uy * q, wx * q, wy * q, cx * q, cy * q);
    for (const [r, cor] of raio * k < 4 ? [[1, CORES.CREME] as const, [0.6, cores[2]!] as const] : [[1, CORES.CREME] as const, [0.86, cores[4]!] as const, [0.68, cores[2]!] as const, [0.52, cores[3]!] as const, [0.34, cores[0]!] as const]) {
      g.fillStyle = cor;
      g.beginPath();
      g.arc(0, 0, raio * r, 0, 7);
      g.fill();
    }
    this.inteiro();
  }
}
