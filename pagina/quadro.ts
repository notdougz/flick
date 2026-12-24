/** Uma leva guardada: o que a tela precisa para mostrar de novo quando quiser. */
import { ALCANCE, PONTOS_POR_TRILHA, SEGUNDOS_POR_PONTO, type Cenario, type Licao } from "../src/campo.ts";
import { alvoDoDisco } from "../src/treino.ts";
import { BARRADO, ERROU, PEGO, type Voos } from "./voos.ts";

export interface Quadro {
  /** número da leva dentro da lição, contando de 1 */
  numero: number;
  licao: Licao;
  /** leva de prova: sem mexer no lançamento, um lugar novo por disco */
  prova: boolean;
  cenarios: Cenario[];
  voos: Voos;
  naMao: number;
  barrados: number;
  /** até que segundo vale a pena olhar */
  dura: number;
  /** por pessoa: quando chegou o primeiro disco bom, ou Infinity */
  pegou: number[];
  /** a que horas cada disco bom chegou, e a que horas cada um bateu em quem marca, em ordem */
  chegadas: number[];
  batidas: number[];
  /** com que mão saiu a maioria: 1 forehand, -1 backhand */
  mao: 1 | -1;
}

export interface Resultado {
  cenarios: Cenario[];
  erro: ArrayLike<number>;
  quando: ArrayLike<number>;
  barrado: ArrayLike<number>;
  pontos: ArrayLike<number>;
  trilhas: Float32Array;
}

export function guardar(r: Resultado, numero: number, licao: Licao, prova = false): Quadro {
  const n = r.pontos.length;
  let passo = 2;
  for (let i = 0; i < n; i++) passo = Math.max(passo, r.pontos[i]!);
  const dados = new Float32Array(n * 2 * passo * 4);
  const sortes = new Float32Array(n * 4);
  const pegou = r.cenarios.map(() => Infinity);
  const fins: number[] = [];
  const chegadas: number[] = [];
  const batidas: number[] = [];
  let mao = 0;
  for (let i = 0; i < n; i++) {
    const pontos = r.pontos[i]!;
    const de = i * PONTOS_POR_TRILHA * 6;
    for (let p = 0; p < pontos; p++) {
      const a = de + p * 6;
      const b = (i * 2 * passo + p) * 4;
      const c = b + passo * 4;
      for (let k = 0; k < 3; k++) {
        dados[b + k] = r.trilhas[a + k]!;
        dados[c + k] = r.trilhas[a + 3 + k]!;
      }
    }
    const alvo = prova ? i : alvoDoDisco(i);
    const bateu = r.barrado[i]! > 0;
    const pego = !bateu && r.erro[i]! <= ALCANCE;
    const fim = pego || bateu ? r.quando[i]! : (pontos - 1) * SEGUNDOS_POR_PONTO;
    if (pego) {
      chegadas.push(fim);
      pegou[alvo] = Math.min(pegou[alvo]!, fim);
    }
    if (bateu) batidas.push(fim);
    mao += Math.sign(r.trilhas[de]!);
    fins.push(fim);
    sortes.set([fim, bateu ? BARRADO : pego ? PEGO : ERROU, (prova ? Math.floor((Math.atan2(r.cenarios[alvo]!.x, r.cenarios[alvo]!.y) + 0.62) * 4.8) : alvo) % 6, pontos - 1], i * 4);
  }
  for (const lista of [fins, chegadas, batidas]) lista.sort((a, b) => a - b);
  const dura = Math.min(fins[Math.floor(n * 0.94)]! + 0.15, 5.2);
  return { numero, licao, prova, cenarios: r.cenarios, voos: { quantos: n, passo, dados, sortes }, naMao: chegadas.length, barrados: batidas.length, dura, pegou, chegadas, batidas, mao: mao < 0 ? -1 : 1 };
}

/** Um disco só, com quem recebe correndo atrás: é o que o jogo mostra. */
export function umVoo(campo: { pontos: ArrayLike<number>; trilhas: Float32Array | undefined }, p: { pegou: boolean; bateu: boolean; quando: number }, listra: number): Voos {
  const pontos = campo.pontos[0]!;
  const dados = new Float32Array(2 * pontos * 4);
  for (let k = 0; k < pontos; k++) {
    dados.set(campo.trilhas!.subarray(k * 6, k * 6 + 3), k * 4);
    dados.set(campo.trilhas!.subarray(k * 6 + 3, k * 6 + 6), (pontos + k) * 4);
  }
  return { quantos: 1, passo: pontos, dados, sortes: new Float32Array([p.quando, p.bateu ? BARRADO : p.pegou ? PEGO : ERROU, listra, pontos - 1]) };
}
