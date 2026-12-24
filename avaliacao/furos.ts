/**
 * O que acontece sem cada conserto: treina de novo do jeito antigo e compara com o de hoje, nas mesmas
 * sementes e em mil campos nunca vistos. Leva uns seis minutos.
 *
 *     node avaliacao/furos.ts > dados/furos.json
 */
import { medirRede, type Medida } from "../src/medir.ts";
import { Treino, type SemConserto } from "../src/treino.ts";

function media(sementes: number, livres: number, marcadas: number, sem: SemConserto): Medida {
  const soma: Medida = { mediana: 0, dentro: 0, barrados: 0, chegada: 0, saida: 0, forehand: 0 };
  const campos = Object.keys(soma) as (keyof Medida)[];
  for (let semente = 1; semente <= sementes; semente++) {
    const t = new Treino(semente, { sem });
    for (let i = 0; i < livres; i++) t.leva("livre");
    for (let i = 0; i < marcadas; i++) t.leva("marcada");
    const m = medirRede(t.pesos, marcadas ? "marcada" : "livre");
    for (const k of campos) soma[k] += m[k] / sementes;
  }
  for (const k of campos) soma[k] = Number(soma[k].toFixed(3));
  return soma;
}

const comparar = (sementes: number, livres: number, marcadas: number, sem: SemConserto) => ({
  sementes,
  livres,
  marcadas,
  antes: media(sementes, livres, marcadas, sem),
  hoje: media(sementes, livres, marcadas, {}),
});

console.log(
  JSON.stringify(
    {
      // a nota só olhava a distância, e lançar no limite do braço errava menos
      missil: comparar(3, 1200, 0, { semPressa: true }),
      // forehand e backhand dividiam a mesma saída da rede
      umaSaida: comparar(6, 300, 600, { umaSaida: true }),
    },
    null,
    1,
  ),
);
