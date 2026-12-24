/**
 * Faz o mesmo treino da página, com a mesma semente e o mesmo roteiro, e guarda a rede de cada leva que
 * aparece na linha do tempo. Leva meio minuto.
 *
 *     node avaliacao/treinar.ts
 *
 * Quem usa: os números publicados (avaliacao/numeros.ts) e o aparelho lento demais para treinar.
 */
import { writeFileSync } from "node:fs";
import type { Licao } from "../src/campo.ts";
import { LIVRE, MARCADA, SEMENTE } from "../src/licoes.ts";
import { medirRede } from "../src/medir.ts";
import { Treino } from "../src/treino.ts";

const treino = new Treino(SEMENTE);
const redes: Record<Licao, { leva: number; pesos: number[] }[]> = { livre: [], marcada: [] };
for (const [licao, levas] of [["livre", LIVRE], ["marcada", MARCADA]] as const) {
  for (let leva = 0; leva <= levas.at(-1)!; leva++) {
    if (leva) treino.leva(licao);
    if (leva && !levas.includes(leva)) continue;
    const pesos = Array.from(treino.pesos, (p) => Number(p.toFixed(4)));
    redes[licao].push({ leva, pesos });
    const m = medirRede(pesos, licao);
    console.log(`${licao.padEnd(7)} ${String(leva).padStart(4)}: ${(m.dentro * 100).toFixed(1)}% ao alcance, ${(m.barrados * 100).toFixed(1)}% no marcador`);
  }
}
writeFileSync(new URL("../dados/redes.json", import.meta.url), JSON.stringify(redes));
