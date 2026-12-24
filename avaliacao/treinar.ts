/**
 * Treina as redes que vêm prontas com o projeto, para a linha do tempo da página e para quem abre em
 * aparelho lento. Leva uns dois minutos.
 *
 *     node avaliacao/treinar.ts
 *
 * A semente que fica é a que vai melhor em uma prova de validação, sorteada à parte. A prova dos
 * números publicados (src/medir.ts) não entra na escolha.
 */
import { writeFileSync } from "node:fs";
import { prova, type Licao } from "../src/campo.ts";
import { medir, medirRede } from "../src/medir.ts";
import { decidir } from "../src/rede.ts";
import { Sorte } from "../src/sorte.ts";
import { Treino } from "../src/treino.ts";

const MARCOS: Record<Licao, number[]> = {
  livre: [0, 1, 2, 3, 5, 8, 12, 20, 30, 50, 80, 120, 200, 300, 600, 1200],
  marcada: [0, 5, 10, 20, 40, 80, 150, 300, 600, 1200],
};
const SEMENTES = [1, 2, 3];

type Foto = { leva: number; pesos: number[] };

function treinar(licao: Licao, partida?: ArrayLike<number>): Foto[] {
  const validacao = prova(new Sorte(555), 600, licao);
  let melhor: { nota: number; semente: number; fotos: Foto[] } | undefined;
  for (const semente of SEMENTES) {
    const t = new Treino(semente, partida ? { pesos: partida } : {});
    const fotos: Foto[] = [];
    const fotografar = (leva: number) => fotos.push({ leva, pesos: Array.from(t.pesos, (p) => Number(p.toFixed(4))) });
    fotografar(0);
    for (let g = 1; g <= MARCOS[licao].at(-1)!; g++) {
      t.leva(licao);
      if (MARCOS[licao].includes(g)) fotografar(g);
    }
    const { mediana, dentro } = medir((c) => decidir(fotos.at(-1)!.pesos, c), validacao);
    console.log(`${licao}, semente ${semente}: validação ${mediana.toFixed(2)} m, ${(dentro * 100).toFixed(1)}% ao alcance`);
    if (!melhor || mediana < melhor.nota) melhor = { nota: mediana, semente, fotos };
  }
  for (const f of melhor!.fotos) {
    const m = medirRede(f.pesos, licao);
    console.log(`  leva ${String(f.leva).padStart(4)}: ${m.mediana.toFixed(2)} m, ${(m.dentro * 100).toFixed(1)}%, chega a ${m.chegada.toFixed(1)} m/s`);
  }
  return melhor!.fotos;
}

const livre = treinar("livre");
const marcada = treinar("marcada", livre.at(-1)!.pesos);
writeFileSync(new URL("../dados/redes.json", import.meta.url), JSON.stringify({ livre, marcada }));
