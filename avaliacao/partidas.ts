/**
 * Mil partidas de um novato de mentira contra cada adversária do jogo, no mesmo campo e no mesmo vento.
 *
 *     node avaliacao/partidas.ts > dados/partidas.json
 */
import { quemPega, rodadas } from "../pagina/regra.ts";
import { Campo } from "../src/campo.ts";
import { ADVERSARIAS } from "../src/licoes.ts";
import { decidir } from "../src/rede.ts";
import { Sorte } from "../src/sorte.ts";
import redes from "../dados/redes.json" with { type: "json" };
import { novato } from "./novato.ts";

const PARTIDAS = 1000;
const campo = new Campo(1, true);
const conta = (v: boolean[]) => v.filter(Boolean).length;
const casas = (v: number, n = 3) => Number(v.toFixed(n));

/** quantas vezes em cada disco, de 0 a 1 */
const porDisco = (jogos: boolean[][]) => [0, 1, 2, 3, 4].map((k) => casas(jogos.filter((j) => j[k]).length / jogos.length));

function pessoas(sabeCurva: number): boolean[][] {
  const s = new Sorte(4);
  return Array.from({ length: PARTIDAS }, (_, i) => novato(s, sabeCurva)(i + 1));
}
export function daRede(pesos: ArrayLike<number>, partidas = PARTIDAS): boolean[][] {
  return Array.from({ length: partidas }, (_, i) =>
    rodadas(i + 1).map((c) => {
      campo.lancar(0, decidir(pesos, c), c);
      campo.voar();
      return quemPega(campo, 0, c).pegou;
    }),
  );
}
function placar(eu: boolean[][], ela: boolean[][]) {
  const saldo = eu.map((j, i) => Math.sign(conta(j) - conta(ela[i]!)));
  const parte = (v: number) => casas(saldo.filter((s) => s === v).length / saldo.length);
  return { pessoaGanha: parte(1), empate: parte(0), redeGanha: parte(-1) };
}
const media = (jogos: boolean[][]) => casas(jogos.reduce((t, j) => t + conta(j), 0) / jogos.length, 2);

if (import.meta.main ?? process.argv[1]?.endsWith("partidas.ts")) {
  const quem = { fazACurva: pessoas(1), metadeDasVezes: pessoas(0.5) };
  console.log(
    JSON.stringify(
      {
        partidas: PARTIDAS,
        novato: Object.fromEntries(Object.entries(quem).map(([nome, j]) => [nome, { media: media(j), porDisco: porDisco(j) }])),
        adversarias: ADVERSARIAS.map((leva) => {
          const ela = daRede(redes.marcada.find((r) => r.leva === leva)!.pesos);
          return { leva, media: media(ela), porDisco: porDisco(ela), contra: Object.fromEntries(Object.entries(quem).map(([nome, j]) => [nome, placar(j, ela)])) };
        }),
      },
      null,
      1,
    ),
  );
}
