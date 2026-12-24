/** A segunda página, "Como foi feito": o treino inteiro com a linha do tempo, e os desenhos do que foi medido. */
import { AULA_2, PASSOS } from "../src/licoes.ts";
import { Aula } from "./aula.ts";
import { ligarCantos, noite } from "./botoes.ts";
import { desenhar } from "./dentro.ts";
import { fala, resumo } from "./falas.ts";
import { diz, numero } from "./lingua.ts";
import { Tela } from "./tela.ts";
import { Treinador } from "./treinador.ts";

const pega = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
const pedido = new URLSearchParams(location.search);
const quieto = matchMedia("(prefers-reduced-motion: reduce)");
const escreve = (e: HTMLElement, texto: string) => {
  if (e.textContent !== texto) e.textContent = texto;
};

const treinador = new Treinador();
const tela = await Tela.abrir(pega<HTMLCanvasElement>("cena"), { caixa: pega("tela"), filme: false, plano: pedido.has("plano"), quieto, ocupado: () => !treinador.treinou });
tela.palco.vestir(noite());
const aula = new Aula(tela.palco, treinador);
const redesenhar = desenhar(treinador);

const linha = pega<HTMLInputElement>("linha");
linha.max = String(PASSOS.length - 1);
const barras = PASSOS.map((p, i) => {
  const b = document.createElement("i");
  if (p.licao === "marcada") b.className = i === AULA_2 ? "marcada primeira" : "marcada";
  pega("barras").append(b);
  return b;
});

/** O que muda enquanto os discos voam. */
function contar(): void {
  const q = aula.daTela;
  if (!q) return;
  const { naMao, barrados } = aula.conta;
  escreve(pega("leva"), q.prova ? diz("Prova", "Test") : diz(`Leva ${numero(q.numero)}`, `Round ${numero(q.numero)}`));
  escreve(pega("conta"), diz(`${naMao} de 200 ao alcance`, `${naMao} of 200 within reach`) + (q.licao === "marcada" ? diz(`, ${barrados} no marcador`, `, ${barrados} hit the marker`) : ""));
  escreve(pega("fala"), fala(q, aula, quieto.matches));
}
/** Trocou de leva. */
function trocou(): void {
  const q = aula.daTela;
  if (!q) return;
  barras.forEach((b, i) => {
    b.classList.toggle("agora", i === aula.atual);
    b.classList.toggle("passou", i <= aula.atual);
  });
  linha.value = String(aula.atual);
  linha.setAttribute("aria-valuetext", resumo(q));
  if (!aula.tocando) escreve(pega("resumo"), resumo(q));
  contar();
}
aula.aoMudar = trocou;
treinador.aoGuardar = () => {
  barras.forEach((b, i) => {
    const q = treinador.quadros[i];
    b.style.setProperty("--alto", String(q ? 0.04 + (0.96 * q.naMao) / 200 : 0));
  });
  redesenhar();
  if (quieto.matches) tela.andar(0);
};

tela.passo = (dt) => {
  aula.avancar(dt, quieto.matches);
  contar();
};
tela.aoMedir = () => aula.reenquadrar();
tela.aoTrocar = (palco) => {
  palco.vestir(noite());
  aula.trocarPalco(palco);
};

pega("tocar").hidden = quieto.matches;
pega("tocar").addEventListener("click", (e) => {
  aula.tocando = !aula.tocando;
  const b = e.currentTarget as HTMLElement;
  b.classList.toggle("parado", !aula.tocando);
  b.dataset.pt = aula.tocando ? "Pausar" : "Continuar";
  b.dataset.en = aula.tocando ? "Pause" : "Play";
  b.setAttribute("aria-label", diz(b.dataset.pt, b.dataset.en));
});
linha.addEventListener("input", () => {
  aula.comCalma = true;
  aula.ir(Number(linha.value));
  linha.value = String(aula.atual);
  if (quieto.matches) tela.andar(0);
});
ligarCantos(() => {
  tela.palco.vestir(noite());
  if (quieto.matches) tela.andar(0);
});
addEventListener("lingua", trocou);

void treinador.treinar();
tela.medir();
tela.ligar();
document.documentElement.dataset.pronto = tela.em3D ? "3d" : "plano";
