/** Os desenhos de "Por dentro". Tudo em SVG, feito com os números guardados em dados/. */
import numeros from "../dados/numeros.json";
import redes from "../dados/redes.json";
import { Discos, PASSO } from "../src/disco.ts";
import { ENTRADAS, ESCONDIDOS, SAIDAS } from "../src/rede.ts";
import referencia from "../testes/referencia.json";
import { diz, numero } from "./lingua.ts";
import { LISTRAS } from "./tema.ts";

const caixa = (id: string) => document.getElementById(id)!;
const svg = (w: number, h: number, titulo: string, dentro: string) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${titulo}">${dentro}</svg>`;
const texto = (x: number, y: number, t: string, o = "") => `<text x="${x}" y="${y}" ${o}>${t}</text>`;
const n1 = (v: number) => v.toFixed(1);
const listras = (x: number, y: number, w: number, h: number, qual: number) => LISTRAS[qual]!.map((c, i) => `<rect x="${n1(x)}" y="${n1(y + (i * h) / 5)}" width="${n1(w)}" height="${n1(h / 5 + 0.4)}" fill="${c}"/>`).join("");
/** disco verde, para o flick não se confundir com o backhand */
const VERDE = ["#174b4d", "", "#2f8a83", "#f9eed6"];
const disco = (x: number, y: number, r: number, qual = 0) => {
  const c = qual < 0 ? VERDE : LISTRAS[qual]!;
  return [[1, "#f9eed6"], [0.82, c[2]], [0.6, c[3]], [0.36, c[0]]].map(([k, cor]) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r * Number(k))}" fill="${cor}"/>`).join("") + `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r)}" fill="none" stroke="var(--tinta)" stroke-width="1.5"/>`;
};

function rede(largo: boolean): string {
  const pesos = redes.marcada.at(-1)!.pesos;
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
      texto(xS - 8, 24, diz("se for flick", "if it's a flick"), forte) +
      texto(xS - 8, 266, diz("se for backhand", "if it's a backhand"), forte),
  );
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
  const pc = (v: number, c = 0) => `${numero(v * 100, c)}%`;
  // o canto direito, abaixo das curvas, é o lugar livre para os nomes das retas
  const nome = (y: number, t: string) => texto(w - dir, y, t, 'font-size="14" text-anchor="end" class="fraco"');
  const reta = (v: number, t: string, cor: string) =>
    `<line x1="${esq}" x2="${w - dir}" y1="${n1(y(v))}" y2="${n1(y(v))}" stroke="var(${cor})" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/>` + nome(y(v) + 19, t);
  const fim = (q: Linha, t: string, dy: number) => {
    const v = numeros[q].levas.at(-1)!.dentro;
    const r = `<circle cx="${n1(x(1200))}" cy="${n1(y(v))}" r="6" fill="var(--${q === "livre" ? "livre" : "marcada"})" stroke="var(--papel)" stroke-width="2"/>`;
    return estreito ? r : r + texto(x(1200) + 14, y(v) + dy, `${t}: ${pc(v)}`, 'font-size="15" font-weight="700"');
  };
  const legenda = [["livre", diz("campo livre", "open field")], ["marcada", diz("com marcador", "with a marker")]] as const;
  alvo.innerHTML =
    (estreito ? `<p class="legenda">${legenda.map(([q, t]) => `<span><svg viewBox="0 0 24 10" width="24" height="10" class="chave"><path d="M0 5H24" stroke="var(--${q})" stroke-width="4"/></svg> ${t}: ${pc(numeros[q].levas.at(-1)!.dentro)}</span>`).join("")}</p>` : "") +
    svg(
      w,
      h,
      diz("Discos ao alcance em mil alvos novos, por leva de treino: em campo livre vai de 1% a 98%; com marcador chega a 92%.", "Discs within reach on a thousand new targets, by training round: from 1% to 98% in open field, up to 92% with a marker."),
      [0, 0.25, 0.5, 0.75, 1].map((v) => `<line x1="${esq}" x2="${w - dir}" y1="${n1(y(v))}" y2="${n1(y(v))}" stroke="var(--apagado)" stroke-width="1"/>` + texto(esq - 8, y(v) + 5, pc(v), 'font-size="13" text-anchor="end" class="fraco"')).join("") +
        [1, 3, 10, 30, 100, 300, 1200].map((l) => texto(x(l), base + 22, numero(l), 'font-size="13" text-anchor="middle" class="fraco"')).join("") +
        texto(esq, h - 4, diz("levas de treino, 200 discos em cada", "training rounds, 200 discs each"), 'font-size="14" class="fraco"') +
        reta(numeros.livre.retoDeTabela.dentro, (estreito ? diz("só reto: ", "straight: ") : diz("só lançar reto, campo livre: ", "only throwing straight, open field: ")) + pc(numeros.livre.retoDeTabela.dentro), "--livre") +
        reta(numeros.marcada.retoDeTabela.dentro, (estreito ? diz("só reto: ", "straight: ") : diz("só lançar reto, com marcador: ", "only throwing straight, with a marker: ")) + pc(numeros.marcada.retoDeTabela.dentro), "--marcada") +
        texto(esq + 8, y(1) - 9, diz("teto: o melhor disco possível em cada alvo", "ceiling: the best possible disc for each target"), 'font-size="14" class="fraco"') +
        nome(y(0) - 9, (estreito ? diz("melhor de 200 sorteios: ", "best of 200 random: ") : diz("melhor de 200 redes sorteadas: ", "best of 200 random networks: ")) + pc(numeros.livre.melhorDe200Sorteadas.dentro, 1)) +
        `<path d="${linha("marcada")}" fill="none" stroke="var(--marcada)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/><path d="${linha("livre")}" fill="none" stroke="var(--livre)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>` +
        fim("livre", legenda[0][1], -4) +
        fim("marcada", legenda[1][1], 16) +
        `<line class="mira" y1="${topo}" y2="${base}" stroke="var(--tinta)" stroke-width="1.5" visibility="hidden"/>`,
    ) +
    '<div class="balao" hidden></div>';
  const balao = alvo.querySelector<HTMLElement>(".balao")!;
  const mira = alvo.querySelector<SVGLineElement>(".mira")!;
  const desenho = mira.ownerSVGElement!;
  const levas = [...new Set([...numeros.livre.levas, ...numeros.marcada.levas].map((l) => l.leva))].sort((a, b) => a - b);
  desenho.onpointermove = (e) => {
    const r = desenho.getBoundingClientRect();
    const aqui = ((e.clientX - r.left) / r.width) * w;
    const leva = levas.reduce((a, b) => (Math.abs(x(b) - aqui) < Math.abs(x(a) - aqui) ? b : a));
    const linhas = legenda.flatMap(([q, t]) => {
      const l = numeros[q].levas.find((k) => k.leva === leva);
      return l ? [`${t}: ${pc(l.dentro, 1)}, ${diz("erro do meio", "median miss")} ${numero(l.mediana, 2)} m`] : [];
    });
    balao.hidden = false;
    balao.innerText = [diz(`leva ${numero(leva)}`, `round ${numero(leva)}`), ...linhas].join("\n");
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
  const cab = [diz("Leva", "Round"), diz("Campo livre", "Open field"), diz("Erro do meio", "Median miss"), diz("Com marcador", "With a marker"), diz("Erro do meio", "Median miss"), diz("Bateram no marcador", "Blocked")];
  caixa("tabela-curva").innerHTML =
    `<table><thead><tr>${cab.map((c) => `<th scope="col">${c}</th>`).join("")}</tr></thead><tbody>` +
    levas
      .map((leva) => {
        const a = numeros.livre.levas.find((l) => l.leva === leva);
        const b = numeros.marcada.levas.find((l) => l.leva === leva);
        return `<tr><th scope="row">${numero(leva)}</th><td>${a ? pc(a.dentro, 1) : ""}</td><td>${a ? `${numero(a.mediana, 2)} m` : ""}</td><td>${b ? pc(b.dentro, 1) : ""}</td><td>${b ? `${numero(b.mediana, 2)} m` : ""}</td><td>${b ? pc(b.barrados, 1) : ""}</td></tr>`;
      })
      .join("") +
    "</tbody></table>";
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
  const e = (w - 40) / 23.6;
  const barra = (y: number, v: number, t: string, qual: number) => texto(0, y, t, 'font-size="16" font-weight="600"') + listras(0, y + 12, v * e, 26, qual) + disco(v * e, y + 25, 21, qual) + texto(v * e + (v > 20 ? -34 : 32), y + 32, `${numero(v, 1)} m/s`, v > 20 ? `font-size="19" font-weight="700" text-anchor="end" class="na-faixa" stroke="#f9eed6" stroke-width="5" paint-order="stroke"` : 'font-size="19" font-weight="700"');
  return svg(w, 300, diz("Velocidades médias: saía a 23,6 m/s e chegava a 14,7. Depois da correção, chega a 11,4.", "Average speeds: it left at 23.6 m/s and arrived at 14.7. After the fix, it arrives at 11.4."), barra(18, 23.6, diz("com o furo, saía da mão a", "with the loophole, it left the hand at"), 0) + barra(118, 14.7, diz("com o furo, chegava a", "with the loophole, it arrived at"), 0) + barra(218, 11.4, diz("com a nota nova, chega a", "with the new score, it arrives at"), 1));
}

function maos(largo: boolean): string {
  const colunas = largo ? 50 : 20;
  const passo = largo ? 24 : 18;
  const r = passo * 0.43;
  const linhas = 100 / colunas;
  const bloco = (y: number, flick: number, t: string) =>
    texto(0, y, t, `font-size="${largo ? 19 : 15}" font-weight="600"`) + Array.from({ length: 100 }, (_, i) => disco(r + 1 + (i % colunas) * passo, y + 24 + Math.floor(i / colunas) * passo, r, i < flick ? -1 : 0)).join("");
  const alto = 44 + linhas * passo + 18;
  return svg(colunas * passo, alto * 2 + 6, diz("De cada cem lançamentos: em campo livre, cem de backhand. Com marcador, 53 de flick e 47 de backhand.", "Out of every hundred throws: a hundred backhands in open field. With a marker, 53 flicks and 47 backhands."), bloco(20, 0, diz("Campo livre: 100 de backhand", "Open field: 100 backhands")) + bloco(20 + alto, 53, diz("Com marcador: 53 de flick, 47 de backhand", "With a marker: 53 flicks, 47 backhands")));
}

export function desenhar(): void {
  const tudo = () => {
    const largo = innerWidth >= 720;
    caixa("desenho-rede").innerHTML = rede(largo);
    curva(caixa("desenho-curva"));
    caixa("desenho-fisica").innerHTML = fisica(largo);
    caixa("desenho-furo").innerHTML = furo();
    caixa("desenho-maos").innerHTML = maos(largo);
  };
  tudo();
  addEventListener("lingua", tudo);
  let largura = innerWidth;
  addEventListener("resize", () => {
    if (innerWidth !== largura) tudo();
    largura = innerWidth;
  });
}
