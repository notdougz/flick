/**
 * Os números do README e da página, em 1.000 campos que nenhum treino viu. As levas são as do treino que
 * a página faz (dados/redes.json), e outras dez sementes dizem se ele foi sorte.
 *
 *     node avaliacao/numeros.ts > dados/numeros.json
 */
import { ALCANCE, Campo, type Cenario, type Licao } from "../src/campo.ts";
import type { Lancamento } from "../src/disco.ts";
import { LIVRE, MARCADA, SEMENTE } from "../src/licoes.ts";
import { medir, medirRede, provas } from "../src/medir.ts";
import { MAO, PESOS, SAIDAS, novoLancamento, soltar } from "../src/rede.ts";
import { Sorte } from "../src/sorte.ts";
import { Treino } from "../src/treino.ts";
import redes from "../dados/redes.json" with { type: "json" };

const GRAU = Math.PI / 180;
const arredonda = (m: ReturnType<typeof medir>) => ({
  mediana: Number(m.mediana.toFixed(2)),
  dentro: Number(m.dentro.toFixed(3)),
  barrados: Number(m.barrados.toFixed(3)),
  chegada: Number(m.chegada.toFixed(1)),
  forehand: Number(m.forehand.toFixed(3)),
});

/** Quem sabe lançar reto: força e mira de tabela para cada distância, feita sem vento. */
function deTabela(): (c: Cenario) => Lancamento {
  const base = (forca: number, desvio: number): Lancamento => ({
    forca, direcao: desvio, subida: 8 * GRAU, inclinacao: -5 * GRAU, nariz: 3 * GRAU, giro: -4 * forca, x: -MAO.x, y: MAO.y, z: MAO.z,
  });
  const tentativas = Array.from({ length: 69 * 21 }, (_, i) => base(7 + Math.floor(i / 21) * 0.25, ((i % 21) - 10) * GRAU));
  const campo = new Campo(tentativas.length);
  const tabela = Array.from({ length: 35 }, (_, i) => {
    const c: Cenario = { x: 0, y: 10 + i, z: 1.3, ventoX: 0, ventoY: 0, marcador: false, mx: 0, my: 1 };
    tentativas.forEach((l, k) => campo.lancar(k, l, c));
    campo.voar();
    return tentativas[campo.erro.indexOf(Math.min(...campo.erro))]!;
  });
  return (c) => {
    const l = tabela[Math.min(Math.max(Math.round(Math.hypot(c.x, c.y)) - 10, 0), 34)]!;
    return { ...l, direcao: l.direcao + Math.atan2(c.x, c.y) };
  };
}

/** A melhor de 200 redes de pesos sorteados: o que a sorte sozinha consegue. */
function sorteada(licao: Licao) {
  const s = new Sorte(99);
  const uma = () => medirRede(Float64Array.from({ length: PESOS }, () => 0.7 * s.normal()), licao);
  return Array.from({ length: 200 }, uma).reduce((a, b) => (b.mediana < a.mediana ? b : a));
}

/** O teto: procurar o lançamento de cada campo na tentativa, 2.400 discos para cada um. */
function teto(cenarios: Cenario[]) {
  const s = new Sorte(5);
  const campo = new Campo(200);
  const l = novoLancamento();
  const xs = Array.from({ length: 200 }, () => new Float64Array(SAIDAS));
  return cenarios.map((c) => {
    let pais = [1, -1].map((lado) => Float64Array.from({ length: SAIDAS }, (_, i) => (i === SAIDAS - 1 ? lado : 0)));
    let melhor = Infinity;
    for (let g = 0, passo = 1; g < 12; g++, passo *= 0.6) {
      xs.forEach((x, i) => {
        for (let o = 0; o < SAIDAS; o++) x[o] = pais[i % pais.length]![o]! + (o < SAIDAS - 1 ? passo * s.normal() : 0);
        campo.lancar(i, soltar(x, l), c);
      });
      campo.voar();
      const ordem = xs.map((_, i) => i).sort((a, b) => campo.erro[a]! - campo.erro[b]!);
      melhor = Math.min(melhor, campo.erro[ordem[0]!]!);
      pais = ordem.slice(0, 6).map((i) => xs[i]!.slice());
    }
    return melhor;
  }).sort((a, b) => a - b);
}

/** O treino inteiro com outras dez sementes. Demora uns cinco minutos. */
function outrasSementes() {
  const fim: Record<Licao, number[]> = { livre: [], marcada: [] };
  for (let semente = 101; semente <= 110; semente++) {
    const t = new Treino(semente);
    for (const [licao, levas] of [["livre", LIVRE], ["marcada", MARCADA]] as const) {
      for (let i = levas.at(-1)!; i > 0; i--) t.leva(licao);
      fim[licao].push(medirRede(t.pesos, licao).dentro);
    }
  }
  const resume = (v: number[]) => ({ media: Number((v.reduce((a, b) => a + b, 0) / v.length).toFixed(3)), pior: Math.min(...v), melhor: Math.max(...v) });
  return { quantas: fim.livre.length, livre: resume(fim.livre), marcada: resume(fim.marcada) };
}

const saida: Record<string, unknown> = { campos: 1000, alcance: ALCANCE, semente: SEMENTE, outrasSementes: outrasSementes() };
const reto = deTabela();
for (const licao of ["livre", "marcada"] as const) {
  const t = teto(provas[licao].slice(0, 100));
  saida[licao] = {
    levas: redes[licao].map((r) => ({ leva: r.leva, ...arredonda(medirRede(r.pesos, licao)) })),
    retoDeTabela: arredonda(medir(reto, provas[licao])),
    melhorDe200Sorteadas: arredonda(sorteada(licao)),
    teto: { campos: t.length, mediana: Number(t[t.length >> 1]!.toFixed(3)), dentro: t.filter((e) => e <= ALCANCE).length / t.length },
  };
}
console.log(JSON.stringify(saida, null, 1));
