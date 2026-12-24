/** A página principal: a história de quatro lançamentos, a vez da pessoa e, embaixo, a cena dos 200 discos. */
import type { Ponto } from "../src/gesto.ts";
import { LIVRE } from "../src/licoes.ts";
import { DISCOS_POR_LEVA } from "../src/treino.ts";
import { Aula } from "./aula.ts";
import { ligarCantos, noite } from "./botoes.ts";
import { Historia } from "./historia.ts";
import type { Jogo } from "./jogo.ts";
import { diz, numero } from "./lingua.ts";
import { Painel, placarEmTexto } from "./painel.ts";
import { Rastro } from "./rastro.ts";
import { Tela } from "./tela.ts";
import { Treinador } from "./treinador.ts";

const pega = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
const pedido = new URLSearchParams(location.search);
/** relógio na mão de quem filma, e o mesmo treino dá sempre o mesmo filme */
const filme = pedido.has("filme");
const quieto = matchMedia("(prefers-reduced-motion: reduce)");

const palcoHtml = pega("palco");
const area = pega("area");
const placar = palcoHtml.querySelector<HTMLElement>(".placar")!;
if (pedido.has("cartaz")) palcoHtml.classList.add("so-cartaz");

const treinador = new Treinador(filme);
const painel = new Painel();
const rastro = new Rastro(pega<HTMLCanvasElement>("gesto"));
const tela = await Tela.abrir(pega<HTMLCanvasElement>("cena"), { caixa: palcoHtml, rodape: () => placar.offsetHeight, filme, plano: pedido.has("plano"), quieto, ocupado: () => !treinador.treinou });
tela.palco.vestir(noite());

// ---- a história

const historia = new Historia(tela.palco, (leva) => treinador.rede(leva));
historia.aoMudar = (v) => painel.historia(v, historia.acabou);
historia.entrar();
if (quieto.matches) historia.pular();
treinador.aoGuardar = () => {
  if (quieto.matches && !jogando) tela.andar(0);
};

// ---- o jogo

let jogo: Jogo | undefined;
let jogando = false;
/** o passo a passo aparece uma vez por visita */
let sabeJogar = false;

async function carregarJogo(): Promise<Jogo> {
  const { Jogo } = await import("./jogo.ts");
  // dois cliques seguidos esperam o mesmo arquivo: só o primeiro monta
  if (!jogo) {
    jogo = new Jogo(tela.palco, (nivel) => treinador.adversaria(nivel));
    jogo.aoMudar = () => {
      if (jogo!.licao === undefined) sabeJogar = true;
      painel.jogo(jogo!);
    };
  }
  return jogo;
}

/** @param noTeclado quem abriu pelo teclado já começa com as instruções dele */
async function jogar(noTeclado = false, semente = filme ? 11 : Math.floor(Math.random() * 1e6) + 1): Promise<void> {
  const j = await carregarJogo();
  j.fonte = noTeclado ? "teclado" : "ponteiro";
  // o campo vem antes de tudo: com o relógio parado, medir já desenha
  j.comecar(semente, !sabeJogar, quieto.matches);
  jogando = true;
  painel.modo(true);
  tela.medir();
  if (!filme) {
    area.focus({ preventScroll: true });
    palcoHtml.scrollIntoView({ behavior: quieto.matches ? "auto" : "smooth" });
  }
  tela.ligar();
}

function sair(): void {
  jogando = false;
  rastro.limpar();
  painel.modo(false);
  historia.recomecar();
  if (quieto.matches) historia.pular();
  tela.medir();
  tela.ligar();
}

// ---- relógio

tela.andaMesmoQuieto = () => jogando;
tela.passo = (dt) => {
  if (jogando) {
    encenar(dt);
    jogo!.avancar(dt);
    rastro.desenhar(tela.tempo, dt, jogo!, tela.palco, quieto.matches);
  } else {
    historia.avancar(dt);
    rastro.passadas(historia.passadas, tela.palco);
  }
};
tela.aoMedir = (largura, altura) => {
  pega("gesto").style.height = `${altura}px`;
  rastro.medir(largura, altura, filme ? devicePixelRatio : Math.min(devicePixelRatio, 2));
  if (jogando) jogo!.reenquadrar();
  else historia.reenquadrar();
};
tela.aoTrocar = (palco) => {
  palco.vestir(noite());
  // o jogo leva a gente dele; a história põe a dela
  if (jogando) jogo!.trocarPalco(palco);
  historia.trocarPalco(palco, !jogando);
  document.documentElement.dataset.pronto = "plano";
};

// ---- gesto com mouse ou dedo

let pontos: Ponto[] = [];
let dedo = -1;

const caixa = () => area.getBoundingClientRect();
function anotar(e: PointerEvent, r: DOMRect): void {
  const lado = Math.min(r.width, r.height);
  for (const p of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
    pontos.push({ x: (p.clientX - r.left) / lado, y: -(p.clientY - r.top) / lado, t: p.timeStamp });
    rastro.mais(p.clientX - r.left, p.clientY - r.top);
  }
  if (pontos.length > 600) pontos.splice(0, 300);
}
area.addEventListener("pointerdown", (e) => {
  if (dedo >= 0 || !jogo?.podeLancar || e.button) return;
  dedo = e.pointerId;
  area.setPointerCapture(dedo);
  const r = caixa();
  jogo.usar("ponteiro");
  jogo.tocou();
  jogo.lado = e.clientX - r.left >= tela.palco.naTela(0, 0, 1).x ? 1 : -1;
  pontos = [];
  rastro.pegar(e.clientX - r.left, e.clientY - r.top);
  anotar(e, r);
});
area.addEventListener("pointermove", (e) => {
  if (e.pointerId === dedo) anotar(e, caixa());
});
const largar = (e: PointerEvent, vale: boolean) => {
  if (e.pointerId !== dedo) return;
  dedo = -1;
  rastro.largar();
  // o sistema tomou o gesto: foi uma borda da tela, uma notificação ou outro dedo
  if (!vale) return jogo?.falhou("fora");
  // o dedo que parou antes de sair da tela conta a parada: o último ponto é a hora de soltar
  const u = pontos.at(-1)!;
  if (e.timeStamp - u.t > 40) pontos.push({ ...u, t: e.timeStamp });
  const r = caixa();
  const fora = e.clientX <= r.left + 2 || e.clientX >= r.right - 2 || e.clientY <= r.top + 2;
  jogo?.gesto(pontos, "ponteiro", undefined, fora);
};
area.addEventListener("pointerup", (e) => largar(e, true));
area.addEventListener("pointercancel", (e) => largar(e, false));
area.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (jogo?.tecla(e.key.length === 1 ? e.key.toLowerCase() : e.key)) e.preventDefault();
});

// ---- gesto encenado, para o filme

let cena: Ponto[] = [];
let relogioDaCena = 0;
function encenar(dt: number): void {
  if (!cena.length) return;
  const r = caixa();
  const lado = Math.min(r.width, r.height);
  if (!pontos.length) {
    jogo!.tocou();
    rastro.pegar(cena[0]!.x * lado, -cena[0]!.y * lado);
    jogo!.lado = cena[0]!.x * lado >= r.width / 2 ? 1 : -1;
  }
  relogioDaCena += dt * 1000;
  while (cena.length && cena[0]!.t <= relogioDaCena) {
    const p = cena.shift()!;
    pontos.push(p);
    rastro.mais(p.x * lado, -p.y * lado);
  }
  if (!cena.length) {
    rastro.largar();
    jogo!.gesto(pontos, "ponteiro");
  }
}

// ---- botões

pega("jogar").addEventListener("click", (e) => void jogar(e.detail === 0 && !filme));
pega("pular-historia").addEventListener("click", () => {
  historia.pular();
  tela.andar(0);
});
pega("pular-passos").addEventListener("click", () => {
  jogo!.irParaPartida();
  area.focus({ preventScroll: true });
});
pega("voltar").addEventListener("click", sair);
pega("de-novo").addEventListener("click", (e) => {
  if (jogo!.subiu) jogo!.nivel++;
  void jogar(e.detail === 0);
});
pega("copiar").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(placarEmTexto(jogo!));
    painel.copiou(true);
  } catch {
    painel.copiou(false);
  }
});

// ---- os 200 discos, só quando a pessoa chega neles

/** as levas da cena, em volta, com o tempo de tela de cada uma */
const CENA = new Map([1, 5, 12, 30].map((leva) => [LIVRE.indexOf(leva), leva === 30 ? 4 : 3.2]));
const treinoHtml = pega("treino");
let aula: Aula | undefined;
let tela2: Tela | undefined;
/** o que está escrito embaixo dos 200 discos */
function legenda(): void {
  const q = aula?.daTela;
  const e = pega("treino-diz");
  if (!q) return;
  const { naMao } = aula!.conta;
  const texto = diz(
    `Tentativas ${numero((q.numero - 1) * DISCOS_POR_LEVA + 1)} a ${numero(q.numero * DISCOS_POR_LEVA)}\n${naMao} de 200 chegaram`,
    `Attempts ${numero((q.numero - 1) * DISCOS_POR_LEVA + 1)} to ${numero(q.numero * DISCOS_POR_LEVA)}\n${naMao} of 200 got there`,
  );
  if (e.textContent !== texto) e.textContent = texto;
}
async function abrirTreino(): Promise<void> {
  const t = await Tela.abrir(pega<HTMLCanvasElement>("cena-2"), { caixa: treinoHtml, filme, plano: pedido.has("plano") || !tela.em3D, quieto, ocupado: () => !treinador.treinou });
  tela2 = t;
  t.palco.vestir(noite());
  if (filme) treinador.garantir(LIVRE.indexOf(30));
  aula = new Aula(t.palco, treinador, CENA);
  if (quieto.matches) aula.atual = LIVRE.indexOf(30);
  t.passo = (dt) => {
    aula!.avancar(dt, quieto.matches);
    legenda();
  };
  t.aoMedir = () => aula!.reenquadrar();
  t.aoTrocar = (palco) => {
    palco.vestir(noite());
    aula!.trocarPalco(palco);
  };
  // quem chega vê do começo
  let viu = false;
  t.aoVer = (naTela) => {
    if (naTela && !viu && !quieto.matches) aula!.ir(LIVRE.indexOf(1));
    viu = naTela;
  };
  t.medir();
  t.ligar();
}
const espia = new IntersectionObserver(
  ([e]) => {
    if (!e!.isIntersecting) return;
    espia.disconnect();
    void abrirTreino();
  },
  { rootMargin: "400px" },
);
espia.observe(treinoHtml);

// ---- tema e língua

ligarCantos(() => {
  for (const t of [tela, tela2]) {
    t?.palco.vestir(noite());
    if (quieto.matches || filme) t?.andar(0);
  }
});
addEventListener("lingua", () => {
  painel.historia();
  if (jogo && jogando) painel.jogo(jogo);
  legenda();
  tela.medir();
});
painel.historia({ numero: 1, resultado: "" }, false);

// ---- começa

if (filme) {
  const { dirigir } = await import("./filme.ts");
  const j = await carregarJogo();
  rastro.comMao = true;
  tela.medir();
  const andar = (ms: number) => {
    for (let falta = ms; falta > 0; falta -= 40) tela.andar(Math.min(falta, 40) / 1000);
  };
  const flick = {
    historia,
    jogo: j,
    treinador,
    jogar: (passoAPasso = true, semente?: number) => {
      sabeJogar = !passoAPasso;
      return jogar(false, semente);
    },
    sair,
    /** a pessoa lança, com um gesto já ensaiado que chega em quem recebe */
    async lancar() {
      const { gestoCerto } = await import("./ensaio.ts");
      flick.gesto(gestoCerto(j, tela.palco));
    },
    /** pontos com x e y de 0 a 1 do lado menor da área (y negativo desce) e t em ms */
    gesto(ps: Ponto[]) {
      pontos = [];
      relogioDaCena = 0;
      cena = [...ps];
    },
    get custo() {
      return (tela.palco as { custo?: unknown }).custo;
    },
    naTela: (x: number, y: number, z: number) => tela.palco.naTela(x, y, z),
  };
  Object.assign(window, { flick, avancar: dirigir(flick, andar, () => jogando) });
} else {
  void treinador.treinar();
  tela.medir();
  tela.ligar();
}
document.documentElement.dataset.pronto = tela.em3D ? "3d" : "plano";
