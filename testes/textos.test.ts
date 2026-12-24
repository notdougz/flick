/** Os números escritos nas páginas e no README são os que estão em dados/. Mudou um, este teste cobra o outro. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import furos from "../dados/furos.json" with { type: "json" };
import metodos from "../dados/metodos.json" with { type: "json" };
import numeros from "../dados/numeros.json" with { type: "json" };
import partidas from "../dados/partidas.json" with { type: "json" };
import { FUNDO, GOL, LADO, OUTRO_FUNDO } from "../pagina/cenario.ts";
import { AJUDA_NA_PARTIDA } from "../pagina/regra.ts";
import { MARCADOR } from "../src/campo.ts";
import { ADVERSARIAS, TOTAL_DE_LEVAS } from "../src/licoes.ts";
import { DISCOS_POR_LEVA } from "../src/treino.ts";

const le = (arquivo: string) => readFileSync(new URL(`../${arquivo}`, import.meta.url), "utf8");
const principal = le("index.html");
const html = le("por-dentro/index.html");
const leia = le("README.md");
/** só o que está em cada língua, sem as etiquetas de dentro */
const em = (lingua: string) => [...html.matchAll(new RegExp(`<(p|span)[^>]*lang="${lingua}"[^>]*>(.*?)</\\1>`, "g"))].map((m) => m[2]!.replace(/<[^>]+>/g, "").replaceAll("&nbsp;", " ")).join("\n");
const pt = em("pt-BR");
const en = em("en");

const virgula = (v: number, casas: number) => v.toFixed(casas).replace(".", ",");
const pc = (v: number) => `${Math.round(v * 100)}%`;
function dizem(frases: { pt?: string; en?: string; leia?: string }): void {
  if (frases.pt) assert.ok(pt.includes(frases.pt), `falta na página em português: ${frases.pt}`);
  if (frases.en) assert.ok(en.includes(frases.en), `falta na página em inglês: ${frases.en}`);
  if (frases.leia) assert.ok(leia.includes(frases.leia), `falta no README: ${frases.leia}`);
}

test("os três jeitos de aprender", () => {
  const { "genético, mexendo nos pesos": classica, "pares, mexendo nos pesos": pares, "mexendo no lançamento (o escolhido)": escolhido } = metodos.metodos;
  const na = (m: { leva: number; dentro: number }[], leva: number) => m.find((l) => l.leva === leva)!.dentro;
  const [e30, p30, e100, p100] = [na(escolhido, 30), na(pares, 30), na(escolhido, 100), na(pares, 100)];
  dizem({ pt: `na leva 30 ele já põe ${pc(e30)} dos discos ao alcance, contra ${pc(p30)} do segundo. Na leva 100 os dois quase empatam, com ${pc(e100)} e ${pc(p100)}`, en: `by round 30 it already puts ${pc(e30)} of the discs within reach, against ${pc(p30)} for the second. By round 100 they are almost tied, at ${pc(e100)} and ${pc(p100)}` });
  for (const m of [classica, pares, escolhido]) dizem({ leia: [30, 100, 300].map((l) => `${virgula(na(m, l) * 100, 1)}%`).join(" | ") });
  // a frase só vale enquanto for verdade: vantagem grande no começo e empate depois
  assert.ok(e30 > p30 * 1.8 && Math.abs(e100 - p100) < 0.03);
});

test("a prova dos mil alvos e a hora em que ela passa de quem só lança reto", () => {
  const { livre, marcada, outrasSementes } = numeros;
  const passou = livre.levas.findIndex((l) => l.dentro > livre.retoDeTabela.dentro);
  const [antes, depois] = [livre.levas[passou - 1]!.leva, livre.levas[passou]!.leva];
  dizem({ pt: `Entre as levas ${antes} e ${depois} ela passa de quem só sabe lançar reto`, en: `Between rounds ${antes} and ${depois} it overtakes someone who can only throw straight`, leia: `entre as levas ${antes} e ${depois}` });
  // passou e não voltou
  assert.ok(livre.levas.slice(passou).every((l) => l.dentro > livre.retoDeTabela.dentro));
  const [comeca, pior] = [marcada.levas[0]!.dentro, Math.min(...marcada.levas.map((l) => l.dentro))];
  const [fimLivre, fimMarcada] = [livre.levas.at(-1)!.dentro, marcada.levas.at(-1)!.dentro];
  dizem({ pt: `primeiro piora, de ${pc(comeca)} para ${pc(pior)}`, en: `from ${pc(comeca)} to ${pc(pior)}` });
  dizem({ pt: `chega a ${pc(fimLivre)} em campo livre e a ${pc(fimMarcada)} com alguém marcando`, en: `reaches ${pc(fimLivre)} in open field and ${pc(fimMarcada)} with someone marking` });
  dizem({ leia: `${virgula(fimLivre * 100, 1)}% em campo livre e ${virgula(fimMarcada * 100, 1)}% com alguém marcando` });
  const [l, m] = [outrasSementes.livre, outrasSementes.marcada];
  dizem({ pt: `a média foi de ${pc(l.media)} em campo livre e de ${pc(m.media)} com marcador. O pior deles parou em ${pc(m.pior)}`, en: `the average was ${pc(l.media)} in open field and ${pc(m.media)} with a marker. The worst one stopped at ${pc(m.pior)}` });
  dizem({ leia: `${virgula(l.media * 100, 1)}% em campo livre (de ${virgula(l.pior * 100, 1)}% a ${virgula(l.melhor * 100, 1)}%) e ${virgula(m.media * 100, 1)}% com marcador (de ${virgula(m.pior * 100, 1)}% a ${virgula(m.melhor * 100, 1)}%)` });
});

test("os dois furos", () => {
  const { missil, umaSaida } = furos;
  const v = [missil.antes.saida, missil.antes.chegada, missil.hoje.chegada] as const;
  dizem({ pt: `saía a ${virgula(v[0], 1)} m/s em média e chegava a ${virgula(v[1], 1)}`, en: `left at ${v[0].toFixed(1)} m/s on average and arrived at ${v[1].toFixed(1)}`, leia: `saía a ${virgula(v[0], 1)} m/s e chegava a ${virgula(v[1], 1)}` });
  dizem({ pt: `começou a chegar a ${virgula(v[2], 1)}`, en: `began to arrive at ${v[2].toFixed(1)}`, leia: `chega a ${virgula(v[2], 1)}` });
  const [antes, hoje] = [umaSaida.antes.barrados, umaSaida.hoje.barrados];
  dizem({ pt: `${pc(antes)} dos discos batiam no marcador mesmo depois de ${umaSaida.marcadas} levas. Com uma saída para cada mão, caiu para ${pc(hoje)}`, en: `${pc(antes)} of the discs still hit the marker after ${umaSaida.marcadas} rounds. With one output for each hand, that dropped to ${pc(hoje)}`, leia: `${pc(antes)} dos discos` });
});

test("as mãos e as adversárias", () => {
  const [primeira, ultima] = [numeros.marcada.levas[0]!, numeros.marcada.levas.at(-1)!];
  assert.ok(numeros.livre.levas.at(-1)!.forehand > 0.95, "em campo livre, quase só forehand");
  dizem({ pt: `${pc(primeira.barrados)} desses discos bateram nele`, en: `${pc(primeira.barrados)} of those discs hit them` });
  dizem({ pt: `${pc(1 - ultima.forehand)} dos lançamentos são de backhand`, en: `${pc(1 - ultima.forehand)} of the throws are backhands` });
  dizem({ pt: `Só ${virgula(ultima.barrados * 100, 1)}% ainda bate`, en: `Only ${(ultima.barrados * 100).toFixed(1)}% still hit` });
  const ganha = partidas.adversarias.map((a) => a.contra.fazACurva.pessoaGanha);
  assert.deepEqual(partidas.adversarias.map((a) => a.leva), [...ADVERSARIAS]);
  dizem({ pt: `ganhou ${pc(ganha[0]!)} da primeira, ${pc(ganha[1]!)} da segunda e ${pc(ganha[2]!)} da última`, en: `won ${pc(ganha[0]!)} against the first, ${pc(ganha[1]!)} against the second and ${pc(ganha[2]!)} against the last` });
  for (const a of partidas.adversarias) for (const c of [a.contra.fazACurva, a.contra.metadeDasVezes]) dizem({ leia: `${pc(c.pessoaGanha)} / ${pc(c.empate)} / ${pc(c.redeGanha)}` });
  const [a, b, c] = ADVERSARIAS.map((l) => l.toLocaleString("pt-BR"));
  dizem({ pt: `com ${a}, ${b} e ${c} levas de marcador` });
  assert.ok(leia.includes(TOTAL_DE_LEVAS.toLocaleString("pt-BR")));
});

test("as regras do esporte e a ajuda na mira", () => {
  dizem({ pt: `${FUNDO - OUTRO_FUNDO} por ${LADO * 2} metros com zonas de pontuação de ${FUNDO - GOL}`, en: `${FUNDO - OUTRO_FUNDO} by ${LADO * 2} metres with end zones of ${FUNDO - GOL}` });
  dizem({ pt: `o marcador fica a ${virgula(MARCADOR.distancia, 1)} metros`, en: `the marker stands ${MARCADOR.distancia} metre` });
  assert.ok(MARCADOR.distancia < 3, "a regra 9.3.2 da WFDF pede menos de três metros");
  dizem({ pt: `só tem ${pc(AJUDA_NA_PARTIDA)} dessa folga`, en: `only ${pc(AJUDA_NA_PARTIDA)} of that room`, leia: pc(AJUDA_NA_PARTIDA) });
});

test("as 30 rodadas de 200 discos dão as 6.000 tentativas", () => {
  assert.equal(30 * DISCOS_POR_LEVA, 6000);
  assert.ok(principal.includes("200 discos de uma vez") && principal.includes("30 vezes") && principal.includes("6.000 tentativas"));
  assert.ok(principal.includes("200 discs at once") && principal.includes("30 times") && principal.includes("6,000 attempts"));
});

test("o lançamento se chama forehand em todo lugar, e Flick é só o nome do projeto", () => {
  const codigo = ["pagina/painel.ts", "pagina/falas.ts", "pagina/dentro.ts", "pagina/rastro.ts"].map(le).join("\n");
  for (const t of [principal, html, leia, codigo]) assert.doesNotMatch(t, /\b(o|do|no|de|um|the|a|com) flick\b/);
});

test("em inglês a adversária é a IA, e nenhum texto usa travessão", () => {
  const codigo = ["pagina/painel.ts", "pagina/falas.ts", "pagina/dentro.ts", "pagina/rastro.ts"].map(le).join("\n");
  assert.doesNotMatch(en + codigo, /\b[Tt]he net\b/);
  assert.doesNotMatch(principal + html + leia + codigo, /[—–]/);
});
