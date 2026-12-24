/**
 * O treino fora da linha principal, para a página não engasgar.
 *
 *     const t = new Worker(new URL("./trabalhador.ts", import.meta.url), { type: "module" });
 *     t.postMessage({ tipo: "comecar", semente: 7 });
 *     t.postMessage({ tipo: "leva", licao: "livre", escondidas: 0 });
 *
 * `prova` lança uma vez para 200 lugares novos com a rede do jeito que está, sem ensinar nada.
 * `escondidas` são levas que rodam sem mandar as trilhas, para acelerar o meio do treino. `adiantar` faz
 * o mesmo e não manda leva nenhuma: serve para a página saber em que pé está o treino.
 */
import { Campo, sortear, type Cenario, type Licao } from "./campo.ts";
import { decidir } from "./rede.ts";
import { Sorte } from "./sorte.ts";
import { DISCOS_POR_LEVA, Treino } from "./treino.ts";

export type Pedido =
  | { tipo: "comecar"; semente: number; pesos?: number[]; numero?: number; licao?: Licao }
  | { tipo: "prova"; licao: Licao; semente: number }
  | { tipo: "adiantar"; licao: Licao; levas: number }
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
    treino = new Treino(pedido.semente, { trilhas: true, ...(pedido.pesos && { pesos: pedido.pesos }), ...(pedido.numero && { numero: pedido.numero }), ...(pedido.licao && { licao: pedido.licao }) });
    return undefined;
  }
  treino ??= new Treino(1, { trilhas: true });
  if (pedido.tipo === "prova") return copiar(treino, provar(treino.pesos, pedido.licao, pedido.semente), pedido.licao);
  if (pedido.tipo === "adiantar") {
    for (let i = pedido.levas; i > 0; i--) treino.leva(pedido.licao);
    return undefined;
  }
  for (let i = pedido.escondidas ?? 0; i > 0; i--) treino.leva(pedido.licao);
  return copiar(treino, treino.leva(pedido.licao), pedido.licao);
}

/** Duzentos lugares novos, um disco para cada, do jeito que a rede quer lançar: sem mexer em nada. */
export function provar(pesos: ArrayLike<number>, licao: Licao, semente: number): { cenarios: Cenario[]; campo: Campo } {
  const cenarios = sortear(new Sorte(semente), DISCOS_POR_LEVA, licao);
  const campo = new Campo(DISCOS_POR_LEVA, true);
  cenarios.forEach((c, i) => campo.lancar(i, decidir(pesos, c), c));
  campo.voar();
  return { cenarios, campo };
}

function copiar({ numero, pesos }: Treino, { cenarios, campo }: { cenarios: Cenario[]; campo: Campo }, licao: Licao): LevaPronta {
  return {
    numero,
    licao,
    cenarios,
    erro: campo.erro.slice(),
    quando: campo.quando.slice(),
    barrado: campo.barrado.slice(),
    pontos: campo.pontos.slice(),
    trilhas: campo.trilhas!.slice(),
    pesos: pesos.slice(),
  };
}

const eu = globalThis as unknown as { WorkerGlobalScope?: unknown; onmessage: unknown; postMessage(m: unknown, passar: ArrayBufferLike[]): void };
if (eu.WorkerGlobalScope) {
  eu.onmessage = ({ data }: { data: Pedido }) => {
    const leva = atender(data);
    if (!leva) data.tipo === "adiantar" && eu.postMessage(undefined, []);
    else eu.postMessage(leva, [leva.erro.buffer, leva.quando.buffer, leva.barrado.buffer, leva.pontos.buffer, leva.trilhas.buffer, leva.pesos.buffer]);
  };
}
