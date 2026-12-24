/**
 * A pose de cada boneco de cartaz: onde fica cada osso e cada bola, conforme o humor. Quem desenha entra
 * com o pincel: em 3D os ossos viram cápsulas, em 2D viram traços grossos.
 */
import { CABELOS, CORES, LISTRAS, PELES } from "./tema.ts";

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
  /** -1 a 1: para que lado estica o braço ao pegar. Ao lançar, 1 é forehand e -1 é backhand */
  lado: number;
  /** está com o disco na mão, e com qual listra? */
  disco?: number | undefined;
}

/** Onde está o disco na mão de quem vai lançar, parado em (0, 0): x, y e z do campo. */
export const maoCheia = (lado: 1 | -1): [number, number, number] => (lado > 0 ? [1.17, -0.38, 1.1] : [-0.97, -0.1, 1.18]);

/** Tudo já nos eixos da cena: x direita, y cima, z para trás, em metros. */
export interface Pincel {
  osso(ax: number, ay: number, az: number, bx: number, by: number, bz: number, raio: number, cor: string): void;
  bola(x: number, y: number, z: number, rx: number, ry: number, cor: string): void;
}

export function posar(p: Pessoa, i: number, tempo: number, pincel: Pincel): void {
  const t = tempo + p.fase;
  const k = p.quanto;
  const camisa = [CORES.LARANJA, CORES.CREME, CORES.MOSTARDA, CORES.VERMELHO, CORES.CREME, CORES.MAR][p.cor % 6]!;
  const short = [CORES.VINHO, CORES.VERMELHO, CORES.CREME, CORES.MOSTARDA, CORES.LARANJA, CORES.VINHO][p.cor % 6]!;
  const pele = PELES[(i * 7 + 2) % PELES.length]!;
  const cabelo = CABELOS[(i * 5) % CABELOS.length]!;
  const tam = p.tamanho;
  const cosseno = Math.cos(p.olha);
  const seno = Math.sin(p.olha);

  const corre = p.humor === "correndo" ? k : 0;
  const passada = Math.sin(t * 13);
  const respira = Math.sin(t * 2.2) * 0.012;
  let pulo = p.humor === "feliz" ? Math.abs(Math.sin(t * 7)) * 0.28 * k : corre * Math.abs(Math.cos(t * 13)) * 0.09;
  if (p.humor === "pegando") pulo = Math.sin(Math.min(k, 1) * Math.PI) * 0.22;

  // do corpo do boneco (x direita, y cima, z frente) para a cena
  const osso = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, raio: number, cor: string) =>
    pincel.osso(
      p.x + (ax * cosseno + az * seno) * tam, (ay + pulo) * tam, -p.y + (ax * seno - az * cosseno) * tam,
      p.x + (bx * cosseno + bz * seno) * tam, (by + pulo) * tam, -p.y + (bx * seno - bz * cosseno) * tam,
      raio * tam, cor,
    );
  const bola = (x: number, y: number, z: number, rx: number, ry: number, cor: string) =>
    pincel.bola(p.x + (x * cosseno + z * seno) * tam, (y + pulo) * tam, -p.y + (x * seno - z * cosseno) * tam, rx * tam, ry * tam, cor);

  const inclina = corre * 0.2;
  const marca = p.humor === "marcando";
  const lanca = p.humor === "lancando" ? 1 : 0;
  const mao = Math.sign(p.lado || 1);
  const agacha = marca ? 0.17 + 0.03 * Math.sin(t * 6) : lanca ? 0.1 : p.humor === "triste" ? 0.05 * k : 0;
  const quadril = 0.92 - agacha;
  const ombro = 1.45 - agacha + respira;
  // quem lança é destro: o pé esquerdo é o pivô e não sai do lugar. No forehand o direito abre para a
  // direita; no backhand ele cruza na frente do corpo, e o tronco vai junto
  const pende = lanca * mao * 0.13;
  const tronco = pende * 1.7;

  for (const s of [-1, 1]) {
    const vai = corre * passada * s;
    const joelhoZ = 0.1 + agacha * 0.8 + vai * 0.34;
    let peX = s * (0.1 + (marca ? 0.3 : 0.15));
    let peZ = vai * 0.5 - (vai < 0 ? corre * 0.22 : 0);
    const peY = 0.06 + Math.max(-vai, 0) * 0.34;
    if (lanca) [peX, peZ] = s < 0 ? [-0.2, 0] : mao > 0 ? [0.62, 0.12] : [-0.5, 0.42];
    const joelhoX = lanca ? (pende + s * 0.1 + peX) / 2 + 0.04 * mao : s * (0.1 + (marca ? 0.24 : 0.09));
    const joelhoY = 0.5 - agacha * 0.4 + Math.max(vai, 0) * 0.12;
    const frente = lanca ? joelhoZ + peZ * 0.45 : joelhoZ;
    osso(pende + s * 0.1, quadril, 0, joelhoX, joelhoY, frente, 0.085, pele);
    osso(joelhoX, joelhoY, frente, peX, peY, peZ, 0.07, CORES.CREME);
  }
  osso(pende, quadril + 0.02, 0, pende, quadril + 0.1, 0.01, 0.185, short);
  osso(pende, quadril + 0.2, inclina * 0.4, tronco, ombro - 0.06, inclina, 0.175, camisa);
  osso(tronco, ombro, inclina, tronco, ombro + 0.16, inclina * 1.2, 0.06, pele);

  // os braços contam a história: é por eles que se vê de longe o que aconteceu
  let palma: [number, number, number] | undefined;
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
    // quem marca abre os braços na altura em que o disco sai, e balança com quem lança
    if (marca) mistura(s * 0.47, ombro - 0.2, 0.12, s * 0.92, ombro - 0.42 + 0.16 * Math.sin(t * 5 + s * 1.3), 0.24, 1);
    if (lanca) {
      // do braço recolhido, atrás, à soltura, na frente. É sempre o braço direito: no backhand ele cruza o corpo
      const solta = Math.min(k, 1);
      if (s > 0 && mao > 0) mistura(tronco + 0.34, ombro - 0.32, -0.12 + solta * 0.2, tronco + 0.62 - solta * 0.06, ombro - 0.42, -0.34 + solta * 0.88, 1);
      else if (s > 0) mistura(tronco - 0.02 + solta * 0.12, ombro - 0.2, 0.3, tronco - 0.5 + solta * 0.24, ombro - 0.34, -0.06 + solta * 0.74, 1);
      else if (mao > 0) mistura(tronco - 0.42, ombro - 0.2, 0.06, tronco - 0.62, ombro - 0.42, 0.24, 1);
      else mistura(tronco - 0.3, ombro - 0.26, -0.22, tronco - 0.2, ombro - 0.5, -0.36, 1);
    }
    osso(tronco + s * 0.2, ombro - 0.04, inclina, cx, cy, cz + inclina, 0.058, camisa);
    osso(cx, cy, cz + inclina, mx, my, mz + inclina, 0.05, pele);
    if (s > 0) palma = [mx, my, mz + inclina];
  }
  if (p.disco !== undefined && palma) {
    // o disco fica na ponta dos dedos: no forehand para fora do corpo, no backhand junto da barriga
    const [x, y, z] = palma;
    const fora = lanca ? mao * 0.17 : 0.05;
    const cores = LISTRAS[p.disco]!;
    bola(x + fora, y + 0.02, z + 0.06, 0.2, 0.045, CORES.CREME);
    bola(x + fora, y + 0.045, z + 0.06, 0.135, 0.034, cores[2]!);
  }

  const baixa = p.humor === "triste" ? 0.05 * k : 0;
  bola(tronco, ombro + 0.27 - baixa, inclina * 1.3 + baixa, 0.13, 0.155, pele);
  const estilo = i % 4;
  if (estilo === 0) bola(tronco, ombro + 0.36 - baixa, inclina * 1.3 - 0.03, 0.235, 0.215, cabelo);
  else if (estilo === 1) {
    bola(tronco, ombro + 0.34 - baixa, inclina * 1.3 - 0.03, 0.155, 0.13, cabelo);
    bola(tronco, ombro + 0.24 - baixa, inclina - 0.2 - corre * 0.1, 0.07, 0.14, cabelo);
  } else if (estilo === 2) bola(tronco, ombro + 0.27 - baixa, inclina * 1.3 - 0.06, 0.17, 0.24, cabelo);
  else bola(tronco, ombro + 0.36 - baixa, inclina * 1.3 - 0.02, 0.15, 0.1, cabelo);
}
