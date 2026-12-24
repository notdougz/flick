/**
 * Qual jeito de aprender aproveita melhor cada leva de 200 discos? Três jeitos, o mesmo campo, as
 * mesmas sementes. O que muda é onde se arrisca: nos 272 pesos da rede ou nos 7 números do lançamento.
 *
 *     node avaliacao/metodos.ts > dados/metodos.json
 */
import { Campo, sortear, type Cenario } from "../src/campo.ts";
import { medirRede } from "../src/medir.ts";
import { PESOS, decidir, novoLancamento } from "../src/rede.ts";
import { Sorte } from "../src/sorte.ts";
import { DISCOS_POR_LEVA, Treino } from "../src/treino.ts";

const LEVAS = [1, 3, 10, 30, 100, 300];
const SEMENTES = [1, 2, 3];
const l = novoLancamento();

interface Metodo {
  leva(): void;
  pesos: ArrayLike<number>;
}

/** Seleção de sempre: 50 redes, 4 alvos cada. As 10 melhores têm filhos misturados e um pouco mexidos. */
function genetico(semente: number): Metodo {
  const s = new Sorte(semente);
  const campo = new Campo(DISCOS_POR_LEVA);
  let mexida = 0.08;
  let redes = Array.from({ length: 50 }, () => Float64Array.from({ length: PESOS }, () => 0.7 * s.normal()));
  const m = {
    pesos: redes[0]!,
    leva() {
      const alvos = sortear(s, 4, "livre");
      redes.forEach((r, i) => alvos.forEach((c, k) => campo.lancar(i * 4 + k, decidir(r, c, l), c)));
      campo.voar();
      const nota = redes.map((_, i) => alvos.reduce((t, _c, k) => t + Math.log(campo.erro[i * 4 + k]! + 0.5), 0));
      const pais = redes.map((_, i) => i).sort((a, b) => nota[a]! - nota[b]!).slice(0, 10).map((i) => redes[i]!);
      m.pesos = pais[0]!;
      const umPai = () => pais[Math.floor(s.numero() * pais.length)]!;
      redes = redes.map((_, i) => {
        if (i < 2) return pais[i]!;
        const [a, b] = [umPai(), umPai()];
        return Float64Array.from(a, (v, j) => (s.numero() < 0.5 ? v : b[j]!) + mexida * s.normal());
      });
      mexida *= 0.995;
    },
  };
  return m;
}

/** Estratégia de evolução: 100 pares de redes, cada par com os pesos mexidos para um lado e para o outro. */
function nosPesos(semente: number): Metodo {
  const s = new Sorte(semente);
  const campo = new Campo(DISCOS_POR_LEVA);
  const pesos = new Float64Array(PESOS);
  const [media, variacao, x] = [new Float64Array(PESOS), new Float64Array(PESOS), new Float64Array(PESOS)];
  const mexida = new Float64Array(100 * PESOS);
  let k = 0;
  return {
    pesos,
    leva() {
      const alvos: Cenario[] = sortear(s, 10, "livre");
      const ousadia = 0.05 + 0.2 * Math.exp(-k / 5);
      for (let p = 0; p < 100; p++) {
        for (let i = 0; i < PESOS; i++) mexida[p * PESOS + i] = s.normal();
        for (const lado of [0, 1]) {
          for (let i = 0; i < PESOS; i++) x[i] = pesos[i]! + (lado ? -ousadia : ousadia) * mexida[p * PESOS + i]!;
          campo.lancar(p * 2 + lado, decidir(x, alvos[p % 10]!, l), alvos[p % 10]!);
        }
      }
      campo.voar();
      k++;
      for (let i = 0; i < PESOS; i++) {
        let g = 0;
        for (let p = 0; p < 100; p++) g += Math.log((campo.erro[p * 2 + 1]! + 0.5) / (campo.erro[p * 2]! + 0.5)) * mexida[p * PESOS + i]!;
        g /= 100;
        media[i] = 0.9 * media[i]! + 0.1 * g;
        variacao[i] = 0.99 * variacao[i]! + 0.01 * g * g;
        pesos[i]! += ((0.03 / (1 + k / 60)) * (media[i]! / (1 - 0.9 ** k))) / (Math.sqrt(variacao[i]! / (1 - 0.99 ** k)) + 1e-8);
      }
    },
  };
}

const METODOS: Record<string, (semente: number) => Metodo> = {
  "genético, mexendo nos pesos": genetico,
  "pares, mexendo nos pesos": nosPesos,
  "mexendo no lançamento (o escolhido)": (semente) => new Treino(semente),
};

const saida: Record<string, { leva: number; mediana: number; dentro: number }[]> = {};
for (const [nome, criar] of Object.entries(METODOS)) {
  const somas = LEVAS.map((leva) => ({ leva, mediana: 0, dentro: 0 }));
  for (const semente of SEMENTES) {
    const m = criar(semente);
    for (let g = 1; g <= LEVAS.at(-1)!; g++) {
      m.leva();
      const i = LEVAS.indexOf(g);
      if (i < 0) continue;
      const r = medirRede(m.pesos, "livre");
      somas[i]!.mediana += r.mediana / SEMENTES.length;
      somas[i]!.dentro += r.dentro / SEMENTES.length;
    }
  }
  saida[nome] = somas.map((x) => ({ leva: x.leva, mediana: Number(x.mediana.toFixed(2)), dentro: Number(x.dentro.toFixed(3)) }));
}
console.log(JSON.stringify({ discosPorLeva: DISCOS_POR_LEVA, sementes: SEMENTES.length, metodos: saida }, null, 1));
