/** Junta tudo: escolhe quem desenha, roda o relógio e liga os botões. */
import type { Ponto } from "../src/gesto.ts";
import { AULA_2, Aula, PASSOS } from "./aula.ts";
import { Camera } from "./camera.ts";
import type { Jogo } from "./jogo.ts";
import { lingua, rotular, trocarLingua } from "./lingua.ts";
import { Painel } from "./painel.ts";
import type { Palco } from "./palco.ts";
import { Plano } from "./plano.ts";
import { Rastro } from "./rastro.ts";

const pega = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
const pedido = new URLSearchParams(location.search);
/** relógio na mão de quem filma, e a mesma semente dá o mesmo filme */
const filme = pedido.has("filme");
const quieto = matchMedia("(prefers-reduced-motion: reduce)");

const palcoHtml = pega("palco");
const area = pega("area");
const rastro = new Rastro(pega<HTMLCanvasElement>("gesto"));
const noite = () => document.documentElement.dataset.tema === "noite";

let tela = pega<HTMLCanvasElement>("cena");
let palco: Palco;
let em3D = false;
if (!pedido.has("plano") && tela.getContext("webgl2", { antialias: true, powerPreference: "high-performance" })) {
  const { Cena } = await import("./cena.ts");
  const cena = new Cena(tela);
  palco = cena;
  em3D = true;
  void document.fonts.load("40px Shrikhand").then(() => {
    cena.pintarNumeros();
    if (quieto.matches) passo(0);
  });
} else palco = new Plano((tela = telaNova()));
palco.vestir(noite());

function telaNova(): HTMLCanvasElement {
  const nova = document.createElement("canvas");
  nova.id = "cena";
  nova.setAttribute("aria-hidden", "true");
  tela.replaceWith(nova);
  return nova;
}

// ---- tamanho e nitidez

const NITIDEZ = [2, 1.5, 1, 0.75];
let nivel = NITIDEZ.findIndex((n) => n <= Math.max(devicePixelRatio, 1));

function medir(): void {
  const largura = palcoHtml.clientWidth;
  const placar = palcoHtml.classList.contains("so-cartaz") ? 0 : palcoHtml.querySelector<HTMLElement>(".placar")!.offsetHeight;
  const altura = palcoHtml.clientHeight - placar;
  tela.style.height = `${altura}px`;
  pega("gesto").style.height = `${altura}px`;
  const nitidez = filme ? devicePixelRatio : Math.min(devicePixelRatio, NITIDEZ[nivel]!);
  palco.medir(largura, altura, nitidez);
  rastro.medir(largura, altura, Math.min(devicePixelRatio, 2));
  if (jogando) jogo!.reenquadrar();
  else aula.reenquadrar();
  if (!correndo && !filme) passo(0);
}

// ---- aula e jogo

const aula = new Aula(palco, filme);
const painel = new Painel(aula);
const camera = new Camera(pega<HTMLVideoElement>("video"), pega<HTMLCanvasElement>("pontos"));
let jogo: Jogo | undefined;
let jogando = false;

aula.aoGuardar = () => {
  painel.guardou();
  if (quieto.matches && !jogando) passo(0);
};
aula.aoMudar = () => painel.leva();

async function jogar(semente = filme ? 11 : Math.floor(Math.random() * 1e6) + 1): Promise<void> {
  if (!jogo) {
    const [{ Jogo }, { default: redes }] = await Promise.all([import("./jogo.ts"), import("../dados/redes.json")]);
    const da = (lista: { leva: number; pesos: number[] }[], leva: number) => lista.find((r) => r.leva === leva)!.pesos;
    jogo = new Jogo(palco, [da(redes.livre, 8), da(redes.marcada, 40), da(redes.marcada, 1200)]);
    jogo.aoMudar = () => painel.jogo(jogo!, camera.estado);
  }
  // o campo vem antes de tudo: com o relógio parado, `medir` desenha na hora
  jogo.comecar(semente, quieto.matches);
  jogando = true;
  painel.modo(true);
  medir();
  jogo.reenquadrar();
  if (!filme) area.focus({ preventScroll: true });
  ligarLaco();
}

function voltar(): void {
  jogando = false;
  camera.desligar();
  rastro.limpar();
  painel.modo(false);
  aula.entrarEmCampo();
  medir();
  aula.ir(aula.atual);
  ligarLaco();
}

// ---- relógio

let tempo = 0;
let antes = 0;
let correndo = false;
let naTela = true;
let quadros = 0;
let soma = 0;

function passo(dt: number): void {
  tempo += quieto.matches ? 0 : dt;
  if (jogando) {
    camera.olhar(jogo!.podeLancar);
    encenar(dt);
    jogo!.avancar(dt);
    rastro.desenhar(tempo, dt, jogo!, palco, quieto.matches);
  } else {
    aula.avancar(dt, quieto.matches);
    painel.contar();
  }
  palco.desenhar(tempo, dt);
}

function quadro(agora: number): void {
  if (!correndo) return;
  requestAnimationFrame(quadro);
  const dt = Math.min((agora - antes) / 1000, 0.05);
  if (antes && !quieto.matches) medirRitmo(agora - antes);
  antes = agora;
  passo(dt);
}

/** Aparelho que não acompanha perde nitidez aos poucos; se nem assim der, passa para o campo visto de cima. */
function medirRitmo(ms: number): void {
  if (!em3D || ms > 1000) return;
  soma += ms;
  if (++quadros < 24) return;
  const media = soma / quadros;
  soma = quadros = 0;
  if (media < 30) return;
  if (nivel < NITIDEZ.length - 1 && media < 90) nivel++;
  else {
    em3D = false;
    palco = new Plano((tela = telaNova()));
    palco.vestir(noite());
    aula.trocarPalco(palco);
    jogo?.trocarPalco(palco);
    if (!jogando) aula.ir(aula.atual);
  }
  medir();
}

/** Movimento reduzido: na aula só desenha quando algo muda. */
function ligarLaco(): void {
  const deve = !filme && naTela && !document.hidden && (jogando || !quieto.matches);
  if (deve && !correndo) {
    correndo = true;
    antes = 0;
    requestAnimationFrame(quadro);
  } else if (!deve) {
    correndo = false;
    if (!filme) passo(0);
  }
}

document.addEventListener("visibilitychange", () => {
  // aba escondida não fica com a câmera aberta
  if (document.hidden) camera.desligar();
  ligarLaco();
});
new IntersectionObserver(([e]) => {
  naTela = e!.isIntersecting;
  ligarLaco();
}).observe(palcoHtml);
quieto.addEventListener("change", ligarLaco);
new ResizeObserver(medir).observe(palcoHtml);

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
  jogo.lado = e.clientX - r.left >= palco.naTela(0, 0, 1).x ? 1 : -1;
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
  // o dedo que parou antes de sair da tela conta a parada: o último ponto é a hora de soltar
  if (vale) {
    const u = pontos.at(-1)!;
    if (e.timeStamp - u.t > 40) pontos.push({ ...u, t: e.timeStamp });
    jogo?.gesto(pontos, "ponteiro");
  }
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

// ---- câmera

camera.aoMudar = () => {
  painel.camera(camera.estado);
  if (!jogo || !jogando) return;
  if (camera.estado === "segura") jogo.usar("camera");
  if (camera.ligada && jogo.podeLancar) {
    if (camera.estado === "armada") jogo.recado = "";
    painel.jogo(jogo, camera.estado);
  }
};
camera.aoLancar = (ps, lado) => jogo?.gesto(ps, "camera", lado);
pega("ligar").addEventListener("click", () => void camera.ligar());
pega("desligar").addEventListener("click", () => {
  camera.desligar();
  jogo?.usar("ponteiro");
});

// ---- botões

pega("jogar").addEventListener("click", () => void jogar());
pega("jogar-2").addEventListener("click", () => void jogar());
pega("voltar").addEventListener("click", voltar);
pega("de-novo").addEventListener("click", () => {
  if (jogo!.subiu) {
    jogo!.nivel++;
    document.querySelectorAll<HTMLInputElement>("[name=nivel]")[jogo!.nivel]!.checked = true;
  }
  void jogar();
});
for (const n of document.querySelectorAll<HTMLInputElement>("[name=nivel]"))
  n.addEventListener("change", () => {
    jogo!.nivel = Number(n.value);
    void jogar();
  });
pega("tocar").addEventListener("click", () => {
  aula.tocando = !aula.tocando;
  painel.tocando(aula.tocando);
});
pega<HTMLInputElement>("linha").addEventListener("input", (e) => {
  aula.ir(Number((e.target as HTMLInputElement).value));
  pega<HTMLInputElement>("linha").value = String(aula.atual);
  if (quieto.matches) passo(0);
});
pega("lingua").addEventListener("click", () => trocarLingua(lingua() === "pt" ? "en" : "pt"));
addEventListener("lingua", () => {
  painel.leva();
  if (jogo && jogando) painel.jogo(jogo, camera.estado);
});
pega("tema").addEventListener("click", () => {
  const novo = noite() ? "dia" : "noite";
  document.documentElement.dataset.tema = novo;
  try {
    localStorage.setItem("tema", novo);
  } catch {
    // navegador que não deixa guardar: vale só nesta visita
  }
  palco.vestir(noite());
  if (!correndo) passo(0);
});

rotular();
if (pedido.has("cartaz")) palcoHtml.classList.add("so-cartaz");
pega("tocar").hidden = quieto.matches;

/** Anda o relógio de quem filma, e junto com ele as animações do CSS. */
function avancar(ms: number): void {
  if (!jogando) aula.garantir(Math.min(aula.atual + 1, PASSOS.length - 1));
  for (let falta = ms; falta > 0; falta -= 40) passo(Math.min(falta, 40) / 1000);
  for (const a of document.getAnimations()) {
    a.pause();
    const fim = Number(a.effect?.getComputedTiming().endTime ?? 0);
    a.currentTime = Math.min(Number(a.currentTime ?? 0) + ms, fim);
    if (Number(a.currentTime) >= fim) a.finish();
  }
}

if (filme) {
  aula.garantir(0);
  aula.ir(0);
  medir();
  Object.assign(window, {
    avancar,
    flick: {
      /** vai para a posição `i` da linha do tempo, no segundo `quando` do voo */
      ir(i: number, quando?: number) {
        aula.garantir(i);
        aula.ir(i, quando);
        aula.reenquadrar();
      },
      jogar,
      voltar,
      nivel: (n: number) => void (jogo!.nivel = n),
      /** pontos com x e y de 0 a 1 do lado menor da área (y negativo desce) e t em ms */
      gesto(ps: Ponto[]) {
        pontos = [];
        relogioDaCena = 0;
        cena = [...ps];
      },
      get jogo() {
        return jogo;
      },
      aula,
      segundaLicao: AULA_2,
      get custo() {
        return (palco as { custo?: unknown }).custo;
      },
      naTela: (x: number, y: number, z: number) => palco.naTela(x, y, z),
    },
  });
} else {
  void aula.treinar();
  ligarLaco();
}
document.documentElement.dataset.pronto = em3D ? "3d" : "plano";

const dentro = pega("dentro");
const espia = new IntersectionObserver(
  ([e]) => {
    if (!e!.isIntersecting) return;
    espia.disconnect();
    void import("./dentro.ts").then((m) => m.desenhar());
  },
  { rootMargin: "900px" },
);
espia.observe(dentro);
