/** Os desenhos de "Como foi feito". Tudo em SVG: a rede é a deste aparelho, e o resto sai dos números guardados em dados/. */
import furos from "../dados/furos.json";
import metodos from "../dados/metodos.json";
import numeros from "../dados/numeros.json";
import redes from "../dados/redes.json";
import { Discos, PASSO } from "../src/disco.ts";
import { ENTRADAS, ESCONDIDOS, SAIDAS } from "../src/rede.ts";
import referencia from "../testes/referencia.json";
import { diz, numero } from "./lingua.ts";
import { LISTRAS } from "./tema.ts";
import type { Treinador } from "./treinador.ts";

const caixa = (id: string) => document.getElementById(id)!;
const svg = (w: number, h: number, titulo: string, dentro: string) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${titulo}">${dentro}</svg>`;
const texto = (x: number, y: number, t: string, o = "") => `<text x="${x}" y="${y}" ${o}>${t}</text>`;
const n1 = (v: number) => v.toFixed(1);
const listras = (x: number, y: number, w: number, h: number, qual: number) => LISTRAS[qual]!.map((c, i) => `<rect x="${n1(x)}" y="${n1(y + (i * h) / 5)}" width="${n1(w)}" height="${n1(h / 5 + 0.4)}" fill="${c}"/>`).join("");
/** disco verde, para o forehand não se confundir com o backhand */
const VERDE = ["#174b4d", "", "#2f8a83", "#f9eed6"];
const disco = (x: number, y: number, r: number, qual = 0) => {
  const c = qual < 0 ? VERDE : LISTRAS[qual]!;
  return [[1, "#f9eed6"], [0.82, c[2]], [0.6, c[3]], [0.36, c[0]]].map(([k, cor]) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r * Number(k))}" fill="${cor}"/>`).join("") + `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r)}" fill="none" stroke="var(--tinta)" stroke-width="1.5"/>`;
};

const pc = (v: number, c = 0) => `${numero(v * 100, c)}%`;

function rede(pesos: ArrayLike<number>, largo: boolean): string {
  const [w, h] = largo ? [760, 560] : [380, 560];
  const xE = largo ? 176 : 122;
  const xM = largo ? 370 : 198;
  const xS = largo ? 560 : 272;
  const ve = [diz("distância", "distance"), diz("direção", "direction"), diz("altura da mão", "hand height"), diz("vento de frente", "head wind"), diz("vento de lado", "side wind"), diz("marcador no meio", "marker in the way"), diz("lado do marcador", "marker's side"), diz("sempre 1", "always 1")];
  const faz = [diz("força", "power"), diz("mira", "aim"), diz("subida", "climb"), diz("inclinação", "tilt"), diz("nariz", "nose"), diz("giro", "spin")];
  const yE = (i: number) => 66 + i * 62;
  const yM = (i: number) => 88 + i * 55;
  const yS = (o: number) => (o === 12 ? 530 : 56 + o * 33 + (o >= 6 ? 34 : 0));
  const fios: { w: number; d: string }[] = [];
  const liga = (x1: number, y1: number, x2: number, y2: number, v: number) => {
    const m = (x1 + x2) / 2;
    fios.push({ w: v, d: `M${x1} ${n1(y1)}C${m} ${n1(y1)} ${m} ${n1(y2)} ${x2} ${n1(y2)}` });
  };
  let p = 0;
  for (let k = 0; k < ESCONDIDOS; k++) for (let i = 0; i < ENTRADAS; i++) liga(xE, yE(i), xM, yM(k), pesos[p++]!);
  for (let o = 0; o < SAIDAS; o++) {
    for (let k = 0; k < ESCONDIDOS; k++) liga(xM, yM(k), xS, yS(o), pesos[p++]!);
    for (let i = 0; i < ENTRADAS; i++) liga(xE, yE(i), xS, yS(o), pesos[p++]!);
  }
  const maior = Math.max(...fios.map((f) => Math.abs(f.w)));
  const fio = fios
    .sort((a, b) => Math.abs(a.w) - Math.abs(b.w))
    .map((f) => {
      const k = Math.abs(f.w) / maior;
      return `<path d="${f.d}" fill="none" stroke="var(${f.w > 0 ? "--livre" : "--marcada"})" stroke-width="${(0.5 + 7 * k).toFixed(2)}" opacity="${(0.16 + 0.8 * Math.sqrt(k)).toFixed(2)}"/>`;
    })
    .join("");
  const t = `font-size="${largo ? 15 : 13}"`;
  const forte = `font-size="${largo ? 17 : 14}" font-weight="700"`;
  return svg(
    w,
    h,
    diz("A rede: 8 entradas, 8 neurônios no meio e 13 saídas, ligados por 272 pesos. Fios laranja somam, fios verdes tiram, e os mais grossos pesam mais.", "The network: 8 inputs, 8 hidden neurons and 13 outputs, joined by 272 weights. Orange links add, green links subtract, and thicker ones weigh more."),
    fio +
      ve.map((v, i) => disco(xE, yE(i), 9) + texto(xE - 16, yE(i) + 5, v, `${t} text-anchor="end"`)).join("") +
      Array.from({ length: ESCONDIDOS }, (_, k) => disco(xM, yM(k), 13, 4)).join("") +
      Array.from({ length: SAIDAS }, (_, o) => disco(xS, yS(o), 9, o < 6 ? -1 : 0) + texto(xS + 16, yS(o) + 5, o === 12 ? diz("qual mão", "which hand") : faz[o % 6]!, t)).join("") +
      texto(xE, 24, diz("o que ela vê", "what it sees"), `${forte} text-anchor="end"`) +
      texto(xS - 8, 24, diz("se for forehand", "if it's a forehand"), forte) +
      texto(xS - 8, 266, diz("se for backhand", "if it's a backhand"), forte),
  );
}

/** De quem são os pesos do desenho: ele muda enquanto o treino anda. */
function deQuem(t: Treinador): string {
  if (t.prontas) return diz("Este aparelho não deu conta de treinar até o fim. O desenho mostra a rede do mesmo treino, só que já feito.", "This device could not finish the training. The drawing shows the network from the same training, done beforehand.");
  return t.treinou
    ? diz(`O desenho mostra a rede que o seu aparelho acabou de treinar, em ${numero(t.treinadas)} levas.`, `The drawing shows the network your device has just trained, in ${numero(t.treinadas)} rounds.`)
    : diz(`O desenho mostra a sua rede agora, com ${numero(t.treinadas)} levas. Ele muda enquanto ela treina.`, `The drawing shows your network right now, after ${numero(t.treinadas)} rounds. It changes as it trains.`);
}

/** Linha que segue o ponteiro e balão com os números da leva mais perto. `x` e `w` nas medidas do desenho. */
function espiar(alvo: HTMLElement, w: number, levas: number[], x: (leva: number) => number, linhas: (leva: number) => string[]): void {
  const balao = alvo.querySelector<HTMLElement>(".balao")!;
  const mira = alvo.querySelector<SVGLineElement>(".mira")!;
  const desenho = mira.ownerSVGElement!;
  desenho.onpointermove = (e) => {
    const r = desenho.getBoundingClientRect();
    const aqui = ((e.clientX - r.left) / r.width) * w;
    const leva = levas.reduce((a, b) => (Math.abs(x(b) - aqui) < Math.abs(x(a) - aqui) ? b : a));
    balao.hidden = false;
    balao.innerText = [diz(`leva ${numero(leva)}`, `round ${numero(leva)}`), ...linhas(leva)].join("\n");
    const px = (x(leva) / w) * r.width;
    balao.style.transform = `translate(${Math.min(px + 14, r.width - balao.offsetWidth)}px, ${r.top - alvo.getBoundingClientRect().top + r.height * 0.42}px)`;
    mira.setAttribute("x1", n1(x(leva)));
    mira.setAttribute("x2", n1(x(leva)));
    mira.setAttribute("visibility", "visible");
  };
  desenho.onpointerleave = () => {
    balao.hidden = true;
    mira.setAttribute("visibility", "hidden");
  };
}
const MIRA = (topo: number, base: number) => `<line class="mira" y1="${topo}" y2="${base}" stroke="var(--tinta)" stroke-width="1.5" visibility="hidden"/>`;
const tabela = (cabeca: string[], linhas: string[][]) =>
  `<table><thead><tr>${cabeca.map((c) => `<th scope="col">${c}</th>`).join("")}</tr></thead><tbody>${linhas.map(([a, ...resto]) => `<tr><th scope="row">${a}</th>${resto.map((v) => `<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

/** Os três jeitos de aprender, na mesma prova. Na leva 30 a diferença é a que se vê na tela. */
function jeitos(alvo: HTMLElement): void {
  const w = Math.max(Math.round(alvo.clientWidth), 320);
  const h = w < 620 ? 330 : 380;
  const [esq, dir, topo, base] = [46, 22, 26, h - 46];
  const x = (l: number) => esq + ((w - esq - dir) * Math.log(l)) / Math.log(300);
  const y = (v: number) => base - (base - topo) * v;
  const { "genético, mexendo nos pesos": classica, "pares, mexendo nos pesos": pares, "mexendo no lançamento (o escolhido)": escolhido } = metodos.metodos;
  const tres = [
    { nome: diz("mexer no lançamento, o desta página", "nudging the throw, used on this page"), pontos: escolhido, cor: "--livre", traco: "", grosso: 5 },
    { nome: diz("mexer nos pesos, aos pares", "nudging the weights, in pairs"), pontos: pares, cor: "--tinta-2", traco: "", grosso: 3 },
    { nome: diz("evolução clássica", "classic evolution"), pontos: classica, cor: "--tinta-2", traco: "3 7", grosso: 3 },
  ];
  const risco = (q: (typeof tres)[number]) => `stroke="var(${q.cor})" stroke-width="${q.grosso}" stroke-dasharray="${q.traco}" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
  const levas = escolhido.map((p) => p.leva);
  const em = (q: (typeof tres)[number], leva: number) => q.pontos.find((p) => p.leva === leva)!.dentro;
  alvo.innerHTML =
    `<p class="legenda">${tres.map((q) => `<span><svg viewBox="0 0 30 10" width="30" height="10" class="chave"><path d="M2 5H28" ${risco(q)}/></svg> ${q.nome}</span>`).join("")}</p>` +
    svg(
      w,
      h,
      diz(
        `Discos ao alcance por leva, nos três jeitos de aprender. Na leva 30: ${tres.map((q) => `${q.nome}, ${pc(em(q, 30))}`).join("; ")}.`,
        `Discs within reach by round, for the three ways of learning. At round 30: ${tres.map((q) => `${q.nome}, ${pc(em(q, 30))}`).join("; ")}.`,
      ),
      [0, 0.25, 0.5, 0.75, 1].map((v) => `<line x1="${esq}" x2="${w - dir}" y1="${n1(y(v))}" y2="${n1(y(v))}" stroke="var(--apagado)" stroke-width="1"/>` + texto(esq - 8, y(v) + 5, pc(v), 'font-size="13" text-anchor="end" class="fraco"')).join("") +
        levas.map((l) => texto(x(l), base + 22, numero(l), `font-size="13" text-anchor="middle" ${l === 30 ? 'font-weight="700"' : 'class="fraco"'}`)).join("") +
        texto(esq, h - 4, diz("levas de treino, 200 discos em cada", "training rounds, 200 discs each"), 'font-size="14" class="fraco"') +
        `<line x1="${n1(x(30))}" x2="${n1(x(30))}" y1="${topo}" y2="${base}" stroke="var(--traco)" stroke-width="1.5"/>` +
        [...tres].reverse().map((q) => `<path d="${q.pontos.map((p, i) => `${i ? "L" : "M"}${n1(x(p.leva))} ${n1(y(p.dentro))}`).join("")}" ${risco(q)}/>`).join("") +
        tres
          .map((q) => `<circle cx="${n1(x(30))}" cy="${n1(y(em(q, 30)))}" r="6" fill="var(${q.cor})" stroke="var(--papel)" stroke-width="2"/>` + texto(x(30) + 12, y(em(q, 30)) + (q.pontos === classica ? -9 : 20), pc(em(q, 30)), 'font-size="17" font-weight="700"'))
          .join("") +
        MIRA(topo, base),
    ) +
    '<div class="balao" hidden></div>';
  espiar(alvo, w, levas, x, (leva) => tres.map((q) => `${q.nome}: ${pc(em(q, leva), 1)}`));
  caixa("tabela-metodos").innerHTML = tabela([diz("Leva", "Round"), ...tres.map((q) => q.nome)], levas.map((l) => [numero(l), ...tres.map((q) => pc(em(q, l), 1))]));
}

type Linha = "livre" | "marcada";
function curva(alvo: HTMLElement): void {
  const w = Math.max(Math.round(alvo.clientWidth), 320);
  const h = w < 620 ? 400 : 440;
  const [esq, dir, topo, base] = [46, w < 620 ? 14 : 190, 34, h - 46];
  const maxima = Math.log(1201);
  const x = (l: number) => esq + ((w - esq - dir) * Math.log(l + 1)) / maxima;
  const y = (v: number) => base - (base - topo) * v;
  const estreito = w < 620;
  const linha = (q: Linha) => numeros[q].levas.map((l, i) => `${i ? "L" : "M"}${n1(x(l.leva))} ${n1(y(l.dentro))}`).join("");
  // o canto direito, abaixo das curvas, é o lugar livre para os nomes das retas
  const nome = (y: number, t: string) => texto(w - dir, y, t, 'font-size="14" text-anchor="end" class="fraco"');
  const reta = (v: number, t: string, cor: string) =>
    `<line x1="${esq}" x2="${w - dir}" y1="${n1(y(v))}" y2="${n1(y(v))}" stroke="var(${cor})" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/>` + nome(y(v) + 19, t);
  const fim = (q: Linha, t: string, dy: number) => {
    const { leva, dentro: v } = numeros[q].levas.at(-1)!;
    const r = `<circle cx="${n1(x(leva))}" cy="${n1(y(v))}" r="6" fill="var(--${q === "livre" ? "livre" : "marcada"})" stroke="var(--papel)" stroke-width="2"/>`;
    return estreito ? r : r + texto(x(leva) + 14, y(v) + dy, `${t}: ${pc(v)}`, 'font-size="15" font-weight="700" stroke="var(--papel)" stroke-width="5" paint-order="stroke"');
  };
  const legenda = [["livre", diz("campo livre", "open field")], ["marcada", diz("com marcador", "with a marker")]] as const;
  alvo.innerHTML =
    (estreito ? `<p class="legenda">${legenda.map(([q, t]) => `<span><svg viewBox="0 0 24 10" width="24" height="10" class="chave"><path d="M0 5H24" stroke="var(--${q})" stroke-width="4"/></svg> ${t}: ${pc(numeros[q].levas.at(-1)!.dentro)}</span>`).join("")}</p>` : "") +
    svg(
      w,
      h,
      diz(
        `Discos ao alcance em mil alvos novos, por leva de treino: em campo livre vai de ${pc(numeros.livre.levas[0]!.dentro)} a ${pc(numeros.livre.levas.at(-1)!.dentro)}; com marcador chega a ${pc(numeros.marcada.levas.at(-1)!.dentro)}.`,
        `Discs within reach on a thousand new targets, by training round: from ${pc(numeros.livre.levas[0]!.dentro)} to ${pc(numeros.livre.levas.at(-1)!.dentro)} in open field, up to ${pc(numeros.marcada.levas.at(-1)!.dentro)} with a marker.`,
      ),
      [0, 0.25, 0.5, 0.75, 1].map((v) => `<line x1="${esq}" x2="${w - dir}" y1="${n1(y(v))}" y2="${n1(y(v))}" stroke="var(--apagado)" stroke-width="1"/>` + texto(esq - 8, y(v) + 5, pc(v), 'font-size="13" text-anchor="end" class="fraco"')).join("") +
        [1, 3, 10, 30, 100, 300, 1200].map((l) => texto(x(l), base + 22, numero(l), 'font-size="13" text-anchor="middle" class="fraco"')).join("") +
        texto(esq, h - 4, diz("levas de treino, 200 discos em cada", "training rounds, 200 discs each"), 'font-size="14" class="fraco"') +
        reta(numeros.livre.retoDeTabela.dentro, (estreito ? diz("só reto: ", "straight: ") : diz("só lançar reto, campo livre: ", "only throwing straight, open field: ")) + pc(numeros.livre.retoDeTabela.dentro), "--livre") +
        reta(numeros.marcada.retoDeTabela.dentro, (estreito ? diz("só reto: ", "straight: ") : diz("só lançar reto, com marcador: ", "only throwing straight, with a marker: ")) + pc(numeros.marcada.retoDeTabela.dentro), "--marcada") +
        texto(esq + 8, y(1) - 9, diz("teto: o melhor disco possível em cada alvo", "ceiling: the best possible disc for each target"), 'font-size="14" class="fraco"') +
        nome(y(0) - 9, (estreito ? diz("melhor de 200 sorteios: ", "best of 200 random: ") : diz("melhor de 200 redes sorteadas: ", "best of 200 random networks: ")) + pc(numeros.livre.melhorDe200Sorteadas.dentro, 1)) +
        `<path d="${linha("marcada")}" fill="none" stroke="var(--marcada)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/><path d="${linha("livre")}" fill="none" stroke="var(--livre)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>` +
        fim("livre", legenda[0][1], 5) +
        fim("marcada", legenda[1][1], 5) +
        MIRA(topo, base),
    ) +
    '<div class="balao" hidden></div>';
  const levas = [...new Set([...numeros.livre.levas, ...numeros.marcada.levas].map((l) => l.leva))].sort((a, b) => a - b);
  espiar(alvo, w, levas, x, (leva) =>
    legenda.flatMap(([q, t]) => {
      const l = numeros[q].levas.find((k) => k.leva === leva);
      return l ? [`${t}: ${pc(l.dentro, 1)}, ${diz("erro do meio", "median miss")} ${numero(l.mediana, 2)} m`] : [];
    }),
  );
  caixa("tabela-curva").innerHTML = tabela(
    [diz("Leva", "Round"), diz("Campo livre", "Open field"), diz("Erro do meio", "Median miss"), diz("Com marcador", "With a marker"), diz("Erro do meio", "Median miss"), diz("Bateram no marcador", "Blocked")],
    levas.map((leva) => {
      const a = numeros.livre.levas.find((l) => l.leva === leva);
      const b = numeros.marcada.levas.find((l) => l.leva === leva);
      return [numero(leva), a ? pc(a.dentro, 1) : "", a ? `${numero(a.mediana, 2)} m` : "", b ? pc(b.dentro, 1) : "", b ? `${numero(b.mediana, 2)} m` : "", b ? pc(b.barrados, 1) : ""];
    }),
  );
}

/** Refaz os voos da referência com o motor da página e acha o pior ponto de todos, em metros. */
export function conferir(): { pior: number; nosso: [number, number][]; dela: [number, number][] } {
  let pior = 0;
  let nosso: [number, number][] = [];
  referencia.voos.forEach((v, qual) => {
    const s = new Discos(1);
    [s.x[0], s.y[0], s.z[0]] = v.partida.p as [number, number, number];
    [s.vx[0], s.vy[0], s.vz[0]] = v.partida.v as [number, number, number];
    [s.nx[0], s.ny[0], s.nz[0]] = v.partida.n as [number, number, number];
    [s.ventoX[0], s.ventoY[0]] = v.ar as [number, number];
    s.giro[0] = v.partida.giro;
    s.voando[0] = 1;
    let k = 1;
    const caminho: [number, number][] = [[s.y[0]!, s.z[0]!]];
    for (let t = PASSO; s.voando[0] && t < 12; t += PASSO) {
      const [x, y, z] = [s.x[0]!, s.y[0]!, s.z[0]!];
      s.passo();
      caminho.push([s.y[0]!, s.z[0]!]);
      for (; k < v.pontos.length - 1 && v.pontos[k]![0]! <= t; k++) {
        const [tt, rx, ry, rz] = v.pontos[k] as [number, number, number, number];
        const f = (tt - t + PASSO) / PASSO;
        pior = Math.max(pior, Math.hypot(x + f * (s.x[0]! - x) - rx, y + f * (s.y[0]! - y) - ry, z + f * (s.z[0]! - z) - rz));
      }
    }
    // e o pouso, que é onde a diferença mais aparece
    const [, fx, fy] = v.pontos.at(-1) as [number, number, number, number];
    pior = Math.max(pior, Math.hypot(s.x[0]! - fx, s.y[0]! - fy));
    if (!qual) nosso = caminho;
  });
  return { pior, nosso, dela: referencia.voos[0]!.pontos.map((p) => [p[2]!, p[3]!]) };
}

function fisica(largo: boolean): string {
  const { pior, nosso, dela } = conferir();
  for (const id of ["pior", "worst"]) caixa(id).textContent = numero(pior * 100, 1);
  const [w, h] = largo ? [680, 360] : [360, 350];
  const e = (w - 40) / Math.max(...nosso.map((p) => p[0]));
  const chao = largo ? 150 : 110;
  const px = ([y, z]: [number, number]) => `${n1(20 + y * e)} ${n1(chao - z * e * 1.6)}`;
  const nossa = nosso.map((p, i) => (i ? "L" : "M") + px(p)).join("");
  const r = largo ? 78 : 62;
  const cx = largo ? 130 : 86;
  const cy = h - r - 14;
  // um disco tem 27 cm: o erro cabe nesta folga
  const folga = (pior / 0.27) * 2 * r;
  return svg(
    w,
    h,
    diz("O voo publicado na tese visto de lado, com o nosso por cima, e a diferença do pior ponto desenhada no tamanho de um disco.", "The flight published in the thesis seen from the side, with ours on top, and the worst difference drawn at the scale of a disc."),
    `<line x1="0" x2="${w}" y1="${chao + 3}" y2="${chao + 3}" stroke="var(--apagado)" stroke-width="3"/>` +
      LISTRAS[0]!.map((c, i) => `<path d="${nossa}" fill="none" stroke="${c}" stroke-width="${17 - i * 3.4}" stroke-linecap="round"/>`).join("") +
      dela.map((p) => `<circle cx="${px(p).split(" ")[0]}" cy="${px(p).split(" ")[1]}" r="5" fill="var(--papel)" stroke="var(--tinta)" stroke-width="2.5"/>`).join("") +
      texto(0, chao + 26, diz("fita: o voo da página. bolinhas: a rotação completa", "ribbon: this page's flight. dots: the full rotation"), 'font-size="14" class="fraco"') +
      `<circle cx="${n1(cx + folga)}" cy="${cy}" r="${r}" fill="none" stroke="var(--tinta)" stroke-width="2.5" stroke-dasharray="3 6"/>` +
      disco(cx, cy, r) +
      texto(cx + r + folga + 20, cy - 8, `${numero(pior * 100, 1)} cm`, 'font-size="34" font-family="Shrikhand"') +
      texto(cx + r + folga + 20, cy + 18, diz("no pior ponto, o pouso,", "at the worst point, landing,"), 'font-size="15"') +
      texto(cx + r + folga + 20, cy + 38, diz("com um disco de 27 cm", "next to a 27 cm disc"), 'font-size="15"'),
  );
}

function furo(): string {
  const w = 520;
  const { missil, umaSaida } = furos;
  // cada grupo tem a sua escala: metros por segundo em cima, parte dos discos embaixo
  const barra = (y: number, v: number, cheio: number, t: string, valor: string, qual: number) => {
    const fim = (v / cheio) * (w - 40);
    const cabe = fim > 300;
    return texto(0, y, t, 'font-size="16" font-weight="600"') + listras(0, y + 17, fim, 24, qual) + disco(fim, y + 29, 19, qual) + texto(fim + (cabe ? -32 : 30), y + 36, valor, `font-size="19" font-weight="700" ${cabe ? 'text-anchor="end" class="na-faixa" stroke="#f9eed6" stroke-width="5" paint-order="stroke"' : ""}`);
  };
  const ms = (v: number) => `${numero(v, 1)} m/s`;
  const [sai, chega, hoje] = [missil.antes.saida, missil.antes.chegada, missil.hoje.chegada];
  const [batia, bate] = [umaSaida.antes.barrados, umaSaida.hoje.barrados];
  return svg(
    w,
    466,
    diz(
      `Primeiro furo: o disco saía a ${ms(sai)} e chegava a ${ms(chega)}; com a nota nova, chega a ${ms(hoje)}. Segundo furo: ${pc(batia)} dos discos batiam no marcador; com uma saída para cada mão, ${pc(bate)}.`,
      `First flaw: the disc left at ${ms(sai)} and arrived at ${ms(chega)}; with the new score, it arrives at ${ms(hoje)}. Second flaw: ${pc(batia)} of the discs hit the marker; with one output for each hand, ${pc(bate)}.`,
    ),
    barra(16, sai, sai, diz("com o furo na nota, saía da mão a", "with the flawed score, it left the hand at"), ms(sai), 0) +
      barra(106, chega, sai, diz("e chegava a", "and arrived at"), ms(chega), 0) +
      barra(196, hoje, sai, diz("com a nota nova, chega a", "with the new score, it arrives at"), ms(hoje), 1) +
      barra(312, batia, 0.3, diz("uma saída para as duas mãos: batiam no marcador", "one output for both hands: hit the marker"), pc(batia), 0) +
      barra(402, bate, 0.3, diz("uma saída para cada mão", "one output for each hand"), pc(bate), 1),
  );
}

function maos(largo: boolean): string {
  const colunas = largo ? 50 : 20;
  const passo = largo ? 24 : 18;
  const r = passo * 0.43;
  const linhas = 100 / colunas;
  const de100 = (v: number) => Math.round(v * 100);
  const [livre, marcada] = [de100(numeros.livre.levas.at(-1)!.forehand), de100(numeros.marcada.levas.at(-1)!.forehand)];
  const bloco = (y: number, forehand: number, t: string) =>
    texto(0, y, t, `font-size="${largo ? 19 : 15}" font-weight="600"`) + Array.from({ length: 100 }, (_, i) => disco(r + 1 + (i % colunas) * passo, y + 24 + Math.floor(i / colunas) * passo, r, i < forehand ? -1 : 0)).join("");
  const alto = 44 + linhas * passo + 18;
  const conta = (f: number) => (f === 100 ? diz("100 de forehand", "100 forehands") : diz(`${f} de forehand, ${100 - f} de backhand`, `${f} forehands, ${100 - f} backhands`));
  const [a, b] = [diz(`Campo livre: ${conta(livre)}`, `Open field: ${conta(livre)}`), diz(`Com marcador: ${conta(marcada)}`, `With a marker: ${conta(marcada)}`)];
  return svg(colunas * passo, alto * 2 + 6, diz(`De cada cem lançamentos. ${a}. ${b}.`, `Out of every hundred throws. ${a}. ${b}.`), bloco(20, livre, a) + bloco(20 + alto, marcada, b));
}

/** @returns o que chamar quando o treino anda, para o desenho da rede acompanhar */
export function desenhar(t: Treinador): () => void {
  const largo = () => innerWidth >= 720;
  const aRede = () => {
    caixa("de-quem").textContent = deQuem(t);
    caixa("desenho-rede").innerHTML = rede(t.pesos.at(-1) ?? redes.marcada.at(-1)!.pesos, largo());
  };
  const tudo = () => {
    aRede();
    jeitos(caixa("desenho-metodos"));
    curva(caixa("desenho-curva"));
    caixa("desenho-fisica").innerHTML = fisica(largo());
    caixa("desenho-furo").innerHTML = furo();
    caixa("desenho-maos").innerHTML = maos(largo());
  };
  tudo();
  addEventListener("lingua", tudo);
  let largura = innerWidth;
  addEventListener("resize", () => {
    if (innerWidth !== largura) tudo();
    largura = innerWidth;
  });
  return aRede;
}
