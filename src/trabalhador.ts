/**
 * O treino fora da linha principal, para a página não engasgar.
 *
 *     const t = new Worker(new URL("./trabalhador.ts", import.meta.url), { type: "module" });
 *     t.postMessage({ tipo: "comecar", semente: 7 });
 *     t.postMessage({ tipo: "leva", licao: "livre", escondidas: 0 });
 *
 * `escondidas` são levas que rodam sem mandar as trilhas, para acelerar o meio do treino.
 */
import type { Cenario, Licao } from "./campo.ts";
import { Treino } from "./treino.ts";

export type Pedido =
  | { tipo: "comecar"; semente: number; pesos?: number[] }
  | { tipo: "leva"; licao: Licao; escondidas?: number };

export interface LevaPronta {
  numero: number;
  licao: Licao;
  cenarios: Cenario[];
  /** por disco: menor distância até quem recebe (m), quando foi (s) e se bateu em quem marca */
  erro: Float64Array;
  quando: Float64Array;
  barrado: Uint8Array;
  /** quantos pontos tem cada trilha, e as trilhas: PONTOS_POR_TRILHA * 6 números por disco */
  pontos: Uint16Array;
  trilhas: Float32Array;
  /** a rede depois de aprender com esta leva */
  pesos: Float64Array;
}

let treino: Treino | undefined;

/** O que o trabalhador faz com cada pedido. Separado da mensagem para dar para testar. */
export function atender(pedido: Pedido): LevaPronta | undefined {
  if (pedido.tipo === "comecar") {
    treino = new Treino(pedido.semente, { trilhas: true, ...(pedido.pesos && { pesos: pedido.pesos }) });
    return undefined;
  }
  treino ??= new Treino(1, { trilhas: true });
  for (let i = pedido.escondidas ?? 0; i > 0; i--) treino.leva(pedido.licao);
  const { numero, cenarios, campo } = treino.leva(pedido.licao);
  return {
    numero,
    licao: pedido.licao,
    cenarios,
    erro: campo.erro.slice(),
    quando: campo.quando.slice(),
    barrado: campo.barrado.slice(),
    pontos: campo.pontos.slice(),
    trilhas: campo.trilhas!.slice(),
    pesos: treino.pesos.slice(),
  };
}

const eu = globalThis as unknown as { WorkerGlobalScope?: unknown; onmessage: unknown; postMessage(m: unknown, passar: ArrayBufferLike[]): void };
if (eu.WorkerGlobalScope) {
  eu.onmessage = ({ data }: { data: Pedido }) => {
    const leva = atender(data);
    if (leva) eu.postMessage(leva, [leva.erro.buffer, leva.quando.buffer, leva.barrado.buffer, leva.pontos.buffer, leva.trilhas.buffer, leva.pesos.buffer]);
  };
}
