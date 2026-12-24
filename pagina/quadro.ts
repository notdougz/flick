/** Uma leva guardada: o que a tela precisa para mostrar de novo quando quiser. */
import { ALCANCE, PONTOS_POR_TRILHA, SEGUNDOS_POR_PONTO, type Cenario, type Licao } from "../src/campo.ts";
import { alvoDoDisco } from "../src/treino.ts";
import { BARRADO, ERROU, PEGO, type Voos } from "./faixas.ts";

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
  let naMao = 0;
  let barrados = 0;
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
      naMao++;
      pegou[alvo] = Math.min(pegou[alvo]!, fim);
    }
    if (bateu) barrados++;
    fins.push(fim);
    sortes.set([fim, bateu ? BARRADO : pego ? PEGO : ERROU, (prova ? Math.floor((Math.atan2(r.cenarios[alvo]!.x, r.cenarios[alvo]!.y) + 0.62) * 4.8) : alvo) % 6, pontos - 1], i * 4);
  }
  fins.sort((a, b) => a - b);
  const dura = Math.min(fins[Math.floor(n * 0.94)]! + 0.15, 5.2);
  return { numero, licao, prova, cenarios: r.cenarios, voos: { quantos: n, passo, dados, sortes }, naMao, barrados, dura, pegou };
}
