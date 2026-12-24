/** O rodapé do cartaz: escreve no HTML o que a história e o jogo contam. Só mexe na página quando algo mudou. */
import type { EstadoDaCamera } from "./camera.ts";
import type { Verso } from "./historia.ts";
import type { Jogo, Recado } from "./jogo.ts";
import { diz, numero } from "./lingua.ts";
import { LICOES, RODADAS } from "./regra.ts";

const pega = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;

/** Escreve só o que mudou: mexer no texto a cada quadro custa caro. */
function escreve(e: HTMLElement, texto: string): void {
  if (e.textContent !== texto) e.textContent = texto;
}

/** O que aconteceu e o que fazer, em uma frase curta. */
const DICAS: Record<Exclude<Recado, "">, () => string> = {
  devagar: () => diz("Faltou força: arraste mais rápido.", "Not enough power: drag faster."),
  forte: () => diz("Foi longe demais: arraste mais devagar.", "Too far: drag slower."),
  esquerda: () => diz("Foi para a esquerda: mire mais à direita.", "Went left: aim further right."),
  direita: () => diz("Foi para a direita: mire mais à esquerda.", "Went right: aim further left."),
  inclinou: () => diz("Curvou demais: arraste mais reto.", "Too much curve: drag straighter."),
  "faltou-curva": () => diz("Faltou curva: abra mais o arco.", "Not enough curve: draw a wider arc."),
  vento: () => diz("O vento levou: mire um pouco contra ele.", "The wind took it: aim slightly into it."),
  curto: () => diz("Gesto curto: leve o disco mais longe antes de soltar.", "Short gesture: take the disc further before you let go."),
  parou: () => diz("A mão parou: solte com ela ainda andando.", "Your hand stopped: let go while it is still moving."),
  fraco: () => diz("Devagar demais: arraste mais rápido.", "Too slow: drag faster."),
  "para-tras": () => diz("Arraste para cima, na direção dele.", "Drag upwards, towards the receiver."),
  fora: () => diz("Solte antes da borda da tela.", "Let go before the edge of the screen."),
  bateu: () => diz("Bateu no marcador: passe por fora, com um arco.", "It hit the marker: go around, with an arc."),
  reto: () => diz("Chegou, mas foi reto: desenhe um arco.", "It got there, but straight: draw an arc."),
  pegou: () => diz("Boa!", "Nice!"),
};

/** O passo a passo, em uma linha cada. */
const PASSOS = [
  () => diz("Segure o disco, arraste na direção dele e solte.", "Hold the disc, drag towards the receiver and let go."),
  () => diz("Agora com curva: desenhe um arco.", "Now with a curve: draw an arc."),
  () => diz("Tem alguém marcando: passe por fora, com um arco.", "Someone is marking you: go around, with an arc."),
];
/** Na câmera, cada linha pede uma coisa só, e muda quando a mão fez. */
const NA_CAMERA: Record<EstadoDaCamera, () => string> = {
  desligada: () => "",
  pedindo: () => diz("Permita a câmera. A imagem não sai do seu aparelho.", "Allow the camera. The picture never leaves your device."),
  carregando: () => diz("Preparando a câmera. Na primeira vez demora um pouco.", "Getting the camera ready. The first time takes a while."),
  procurando: () => diz("Mostre a mão aberta para a câmera.", "Show your open hand to the camera."),
  aberta: () => diz("Feche a mão para pegar o disco.", "Close your hand to take the disc."),
  segurando: () => diz("Puxe para trás, com a mão fechada.", "Pull back, with your hand closed."),
  puxou: () => diz("Jogue para cima e abra a mão.", "Throw upwards and open your hand."),
  negada: () => diz("A câmera está bloqueada. Dá para jogar com o mouse ou o dedo.", "The camera is blocked. You can play with the mouse or your finger."),
  falhou: () => diz("A câmera não funcionou aqui. Dá para jogar com o mouse ou o dedo.", "The camera did not work here. You can play with the mouse or your finger."),
};
const SEM_EMBALO = () => diz("Faltou embalo: feche a mão, puxe e jogue mais rápido.", "Not enough swing: close your hand, pull and throw faster.");
const ERROU_NA_CAMERA = () => diz("Não chegou. Pegue o disco e jogue de novo.", "It did not get there. Take the disc and throw again.");
const NO_TECLADO = () => diz("Setas miram, A e D fazem curva, espaço lança.", "Arrows aim, A and D add curve, space throws.");

/** O resultado para colar em uma conversa. */
export function placarEmTexto(j: Jogo): string {
  const [eu, ela] = j.pontos;
  const linha = (q: 0 | 1) => j.marcas[q].map((v) => (v ? "🥏" : "▫️")).join("");
  const abre =
    eu > ela
      ? diz(`Ganhei de ${eu} a ${ela} de uma IA que aprendeu a lançar frisbee na minha frente.`, `I won ${eu} to ${ela} against an AI that learned to throw a frisbee in front of me.`)
      : eu < ela
        ? diz(`Perdi de ${ela} a ${eu} para uma IA que aprendeu a lançar frisbee na minha frente.`, `I lost ${ela} to ${eu} to an AI that learned to throw a frisbee in front of me.`)
        : diz(`Empatei em ${eu} a ${ela} com uma IA que aprendeu a lançar frisbee na minha frente.`, `I tied ${eu} to ${ela} with an AI that learned to throw a frisbee in front of me.`);
  return `${abre}\n${linha(0)} ${diz("eu", "me")}\n${linha(1)} ${diz("a IA", "the AI")}\nhttps://flick.techdoug.com`;
}

export class Painel {
  private readonly palco = pega("palco");
  private readonly carimbo = pega("carimbo");
  private ultimo = "";
  private verso: Verso = { numero: 1, resultado: "" };

  constructor() {
    for (const id of ["marcas-0", "marcas-1"]) pega(id).append(...Array.from({ length: RODADAS }, () => document.createElement("i")));
  }

  // ---- a história

  historia(v: Verso = this.verso, acabou = !pega("jogar").hidden): void {
    this.verso = v;
    escreve(pega("numero"), numero(v.numero));
    const e = pega("verso");
    e.className = `verso ${v.resultado}`;
    escreve(e, v.resultado === "na-mao" ? diz("Na mão!", "Caught!") : v.resultado ? diz("Errou.", "Missed.") : "");
    pega("jogar").hidden = !acabou;
    pega("pular-historia").hidden = acabou;
  }

  // ---- o jogo

  modo(jogando: boolean): void {
    this.palco.dataset.modo = jogando ? "jogo" : "historia";
    pega("da-historia").hidden = jogando;
    pega("do-jogo").hidden = pega("area").hidden = !jogando;
    if (!jogando) this.carimbar("");
  }

  private carimbar(texto: string): void {
    if (texto === this.ultimo) return;
    this.ultimo = texto;
    this.carimbo.textContent = texto;
    this.carimbo.classList.remove("bate");
    if (texto) {
      void this.carimbo.offsetWidth;
      this.carimbo.classList.add("bate");
    }
  }

  jogo(j: Jogo): void {
    const pontos = j.pontos;
    const passo = j.licao;
    const fim = j.estado === "fim";
    pega("qual").hidden = passo === undefined;
    if (passo !== undefined) escreve(pega("qual"), j.fonte === "camera" ? diz("Treino", "Practice") : diz(`${passo + 1} de ${LICOES.length}`, `${passo + 1} of ${LICOES.length}`));
    pega("tabela").hidden = passo !== undefined;
    for (const q of [0, 1] as const) {
      escreve(pega(`pontos-${q}`), String(pontos[q]));
      [...pega(`marcas-${q}`).children].forEach((m, i) => {
        const v = j.marcas[q][i];
        m.className = v === undefined ? (i === j.rodada && q === j.vez && !fim && j.estado !== "pronto" ? "vez-dele" : "") : v ? "pegou" : "errou";
      });
    }
    pega("tabela").setAttribute("aria-label", diz(`Você ${pontos[0]}, IA ${pontos[1]}`, `You ${pontos[0]}, AI ${pontos[1]}`));
    pega("do-jogo").classList.toggle("fim", fim);
    escreve(pega("dica"), this.recadoDe(j));
    this.carimbar(this.carimboDe(j));
    pega("pular-passos").hidden = passo === undefined;
    pega("voltar").hidden = passo !== undefined;
    pega("de-novo").hidden = !fim;
    const copiar = pega("copiar");
    if (copiar.hidden === fim) {
      copiar.hidden = !fim;
      this.copiou();
    }
    escreve(pega("de-novo"), j.subiu ? diz("Jogar contra uma melhor", "Play a better one") : diz("Jogar de novo", "Play again"));
  }

  /** Diz no próprio botão se copiou; sem resposta, volta ao começo. */
  copiou(deu?: boolean): void {
    escreve(pega("copiar"), deu === undefined ? diz("Copiar", "Copy") : deu ? diz("Copiado!", "Copied!") : diz("Não deu", "Could not"));
  }

  private recadoDe(j: Jogo): string {
    const [eu, ela] = j.pontos;
    if (j.estado === "fim") {
      if (eu > ela) return j.subiu ? diz("A próxima treinou mais.", "The next one trained longer.") : diz("E essa era a mais treinada de todas.", "And that was the best trained one.");
      return eu === ela ? diz("Mais cinco discos decidem.", "Five more discs will settle it.") : diz("Agora você já conhece o disco.", "Now you know the disc.");
    }
    if (j.estado === "pronto") return diz("Agora vale: cinco discos seus, cinco da IA.", "Now it counts: five discs each, you and the AI.");
    if (j.esperando) return diz("Ela ainda está treinando neste aparelho. Já lança.", "It is still training on this device. One moment.");
    if (j.vez) {
      if (j.estado !== "respiro") return diz("Vez da IA: mesmo lugar, mesmo vento.", "The AI's turn: same spot, same wind.");
      return j.ultima!.pegou ? diz("Ela acertou.", "It got there.") : j.ultima!.bateu ? diz("Ela bateu no marcador.", "It hit the marker.") : diz("Ela também erra.", "It misses too.");
    }
    if (j.fonte === "camera") {
      if (j.estado === "mirar") return j.recado ? SEM_EMBALO() : NA_CAMERA[j.camera]();
      if (j.estado !== "respiro") return "";
      return j.recado === "pegou" ? DICAS.pegou() : j.recado === "bateu" ? diz("Bateu no marcador.", "It hit the marker.") : j.licao === undefined ? diz("Não chegou.", "It did not get there.") : ERROU_NA_CAMERA();
    }
    if (j.recado && j.estado !== "voo") return DICAS[j.recado]();
    if (j.fonte === "teclado") return NO_TECLADO();
    if (j.licao !== undefined) return PASSOS[j.licao]!();
    return j.campoDeAgora().marcador ? diz("Sua vez: contorne o marcador.", "Your turn: go around the marker.") : diz("Sua vez.", "Your turn.");
  }

  private carimboDe(j: Jogo): string {
    if (j.estado === "fim") {
      const [eu, ela] = j.pontos;
      return eu > ela ? diz("Você ganhou!", "You win!") : eu === ela ? diz("Empatou!", "A tie!") : diz("Deu IA!", "The AI wins!");
    }
    if (j.estado !== "respiro") return "";
    if (j.ultima!.pegou) return j.recado === "reto" ? diz("Quase!", "Almost!") : j.vez ? diz("Ponto dela", "AI scores") : diz("Na mão!", "Caught!");
    return diz("Errou", "Missed");
  }
}
