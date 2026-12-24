/** O placar: escreve no HTML o que a aula e o jogo contam. Só mexe na página quando algo mudou. */
import { ADVERSARIAS, AULA_2, PASSOS } from "../src/licoes.ts";
import type { Aula } from "./aula.ts";
import type { EstadoDaMao } from "./camera.ts";
import { fala, resumo } from "./falas.ts";
import type { Jogo, Recado } from "./jogo.ts";
import { diz, numero } from "./lingua.ts";
import { RODADAS } from "./regra.ts";

const pega = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;

/** Escreve só o que mudou: mexer no texto a cada quadro custa caro. */
function escreve(e: HTMLElement, texto: string): void {
  if (e.textContent !== texto) e.textContent = texto;
}

const DICAS: Record<Exclude<Recado, "">, () => string> = {
  devagar: () => diz("Faltou força. Faz o mesmo gesto, mais rápido.", "Not enough power. Same gesture, faster."),
  forte: () => diz("Passou da pessoa. Faz o mesmo gesto, mais devagar.", "It flew past. Same gesture, slower."),
  esquerda: () => diz("Saiu muito para a esquerda. Mira mais à direita.", "Too far left. Aim further right."),
  direita: () => diz("Saiu muito para a direita. Mira mais à esquerda.", "Too far right. Aim further left."),
  inclinou: () => diz("Fez curva demais. Arrasta mais reto.", "Too much curve. Drag in a straighter line."),
  "faltou-curva": () => diz("Faltou curva. Abre mais para o lado e termina virando para a pessoa.", "Not enough curve. Go wider, then finish turning towards the receiver."),
  vento: () => diz("O vento levou. A fitinha no mastro mostra para onde ele sopra.", "The wind took it. The ribbon on the pole shows which way it blows."),
  curto: () => diz("O gesto foi muito curto. Leva o disco mais longe antes de soltar.", "That gesture was too short. Take the disc further before you let go."),
  parou: () => diz("A mão parou antes de soltar. Solta com ela ainda em movimento.", "Your hand stopped before you let go. Release while it is still moving."),
  fraco: () => diz("O gesto foi devagar demais para virar lançamento. Faz o mesmo caminho, mais rápido.", "Too slow to be a throw. Follow the same path, faster."),
  "para-tras": () => diz("O gesto precisa subir na tela, na direção da pessoa.", "The gesture has to go up the screen, towards the receiver."),
  fora: () => diz("A mão saiu da tela antes de soltar. Começa mais embaixo e solta antes da borda.", "Your hand left the screen before you let go. Start lower and release before the edge."),
  pegou: () => diz("Na mão! Agora é a vez dela, no mesmo campo.", "Caught! Now it is the AI's turn, on the same field."),
  aqueceu: () => diz("Já ajustei a força ao seu braço. Agora vale ponto.", "I have matched the power to your arm. Now it counts."),
};

/** O resultado para colar em uma conversa. */
export function placarEmTexto(j: Jogo): string {
  const [eu, ela] = j.pontos;
  const linha = (q: 0 | 1) => j.marcas[q].map((v) => (v ? "🥏" : "▫️")).join("");
  const abre =
    eu > ela
      ? diz(`Ganhei de ${eu} a ${ela} de uma rede neural que aprendeu a lançar frisbee no meu navegador.`, `I won ${eu} to ${ela} against a neural network that learned to throw a frisbee in my browser.`)
      : eu < ela
        ? diz(`Perdi de ${ela} a ${eu} para uma rede neural que aprendeu a lançar frisbee no meu navegador.`, `I lost ${ela} to ${eu} to a neural network that learned to throw a frisbee in my browser.`)
        : diz(`Empatei em ${eu} a ${ela} com uma rede neural que aprendeu a lançar frisbee no meu navegador.`, `I tied ${eu} to ${ela} with a neural network that learned to throw a frisbee in my browser.`);
  return `${abre}\n${linha(0)} ${diz("eu", "me")}\n${linha(1)} ${diz(`ela, com ${numero(ADVERSARIAS[j.nivel]!)} levas de marcador`, `the AI, after ${numero(ADVERSARIAS[j.nivel]!)} rounds with a marker`)}\nhttps://flick.techdoug.com`;
}

export class Painel {
  private readonly palco = pega("palco");
  private readonly barras: HTMLElement[];
  private readonly linha = pega<HTMLInputElement>("linha");
  private readonly carimbo = pega("carimbo");
  private readonly dica = pega("dica");
  private readonly aula: Aula;
  private ultimo = "";
  /** movimento reduzido: nada anda sozinho, e a frase ensina a usar a linha do tempo */
  parado = false;

  constructor(aula: Aula) {
    this.aula = aula;
    const caixa = pega("barras");
    this.barras = PASSOS.map((p, i) => {
      const b = document.createElement("i");
      if (p.licao === "marcada") b.className = i === AULA_2 ? "marcada primeira" : "marcada";
      caixa.append(b);
      return b;
    });
    this.linha.max = String(PASSOS.length - 1);
    for (const id of ["marcas-0", "marcas-1"]) pega(id).append(...Array.from({ length: RODADAS }, () => document.createElement("i")));
  }

  // ---- aula

  guardou(): void {
    this.barras.forEach((b, i) => {
      const q = this.aula.quadros[i];
      b.style.setProperty("--alto", String(q ? 0.04 + (0.96 * q.naMao) / 200 : 0));
    });
  }

  /** Trocou de leva. */
  leva(): void {
    const { aula } = this;
    const q = aula.daTela;
    if (!q) return;
    this.barras.forEach((b, i) => {
      b.classList.toggle("agora", i === aula.atual);
      b.classList.toggle("passou", i <= aula.atual);
    });
    this.linha.value = String(aula.atual);
    this.linha.setAttribute("aria-valuetext", resumo(q));
    pega("caixa-barrados").hidden = q.licao === "livre";
    escreve(pega("leva"), numero(q.numero));
    escreve(pega("na-hora"), aula.prontas ? diz("Leva pronta", "Saved round") : diz("Leva", "Round"));
    this.contar();
    pega("jogar").classList.toggle("chama", aula.atual === PASSOS.length - 1);
    if (aula.atual % 5 === 0 || q.prova || !aula.tocando) escreve(pega("resumo"), resumo(q));
  }

  contar(): void {
    const { naMao, barrados } = this.aula.conta;
    escreve(pega("na-mao"), String(naMao));
    escreve(pega("barrados"), String(barrados));
    const q = this.aula.daTela;
    if (!q) return;
    escreve(pega("fala"), fala(q, this.aula, this.parado));
    pega("na-mao").classList.toggle("provou", q.prova && this.aula.resolveu);
  }

  tocando(sim: boolean): void {
    const b = pega("tocar");
    b.classList.toggle("parado", !sim);
    b.dataset.pt = sim ? "Pausar" : "Continuar";
    b.dataset.en = sim ? "Pause" : "Play";
    b.setAttribute("aria-label", diz(b.dataset.pt, b.dataset.en));
  }

  // ---- jogo

  modo(jogando: boolean): void {
    this.palco.dataset.modo = jogando ? "jogo" : "aula";
    pega("da-aula").hidden = jogando;
    pega("do-jogo").hidden = pega("area").hidden = !jogando;
    pega<HTMLElement>("palco").querySelector<HTMLElement>(".cartaz")!.style.opacity = jogando ? "0" : "";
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

  jogo(j: Jogo, mao: EstadoDaMao): void {
    const pontos = j.pontos;
    for (const q of [0, 1] as const) {
      escreve(pega(`pontos-${q}`), String(pontos[q]));
      [...pega(`marcas-${q}`).children].forEach((m, i) => {
        const v = j.marcas[q][i];
        m.className = v === undefined ? (i === j.rodada && q === j.vez && !j.aquecendo && j.estado !== "fim" ? "vez" : "") : v ? "pegou" : "errou";
      });
    }
    pega("tabela").setAttribute("aria-label", diz(`Você ${pontos[0]}, a rede ${pontos[1]}`, `You ${pontos[0]}, the AI ${pontos[1]}`));
    const c = j.campoDeAgora();
    const vento = Math.hypot(c.ventoX, c.ventoY);
    const qual = j.aquecendo ? diz("Aquecimento", "Warm-up") : diz(`Disco ${j.rodada + 1} de ${RODADAS}`, `Disc ${j.rodada + 1} of ${RODADAS}`);
    escreve(pega("onde"), `${qual} · ${numero(Math.hypot(c.x, c.y))} m · ${diz("vento", "wind")} ${numero(vento, 1)} m/s`);
    pega("biruta").style.transform = `rotate(${Math.atan2(c.ventoX, c.ventoY)}rad)`;
    escreve(this.dica, this.recadoDe(j, mao));
    this.carimbar(this.carimboDe(j));
    const fim = pega("de-novo");
    fim.hidden = j.estado !== "fim";
    const copiar = pega("copiar");
    if (copiar.hidden !== (j.estado !== "fim")) {
      copiar.hidden = j.estado !== "fim";
      this.copiou();
    }
    pega("do-jogo").classList.toggle("fim", j.estado === "fim");
    pega("como").hidden = !j.ensina;
    escreve(pega("como"), j.campoDeAgora().marcador ? diz("Passa por fora do marcador e volta para a pessoa", "Go around the marker and curve back to the receiver") : diz("Arrasta o disco até a pessoa e solta sem parar a mão", "Drag the disc to the receiver and let go without stopping"));
    fim.textContent = j.subiu ? diz("Subir de nível", "Level up") : pontos[0] < pontos[1] ? diz("Quero revanche", "Rematch") : diz("Jogar de novo", "Play again");
  }

  /** Diz no próprio botão se copiou; sem resposta, volta ao começo. */
  copiou(deu?: boolean): void {
    escreve(pega("copiar"), deu === undefined ? diz("Copiar o resultado", "Copy the result") : deu ? diz("Copiado, é só colar", "Copied, now paste it") : diz("O navegador não deixou copiar", "The browser blocked the copy"));
  }

  private recadoDe(j: Jogo, mao: EstadoDaMao): string {
    if (j.estado === "fim") {
      const [eu, ela] = j.pontos;
      if (eu > ela) return j.subiu ? diz("Essa ficou para trás. A próxima é a mesma rede, com mais treino.", "You beat this one. Next up is the same network, with more training.") : diz("Você ganhou da rede com o treino completo. Já pode pedir vaga no time.", "You beat the fully trained AI. You belong on the team.");
      return eu === ela ? diz("Tudo igual. Mais cinco discos decidem.", "All square. Five more discs will settle it.") : diz("A rede levou essa. Agora você já conhece o embalo do disco.", "The AI took this one. Now you know how the disc feels.");
    }
    if (j.esperando) return diz(`Ela ainda está treinando no seu aparelho. Faltam ${numero(this.aula.faltamPara(j.nivel))} levas, e já lança.`, `The AI is still training on your device. ${numero(this.aula.faltamPara(j.nivel))} rounds to go, then it throws.`);
    if (j.vez) return j.estado === "respiro" ? (j.ultima!.pegou ? diz("Ela acertou.", "The AI got it there.") : j.ultima!.bateu ? diz("Ela bateu no marcador.", "The AI hit the marker.") : diz("Ela também erra.", "The AI misses too.")) : diz("Vez da rede: mesmo lugar, mesmo vento.", "The AI's turn: same spot, same wind.");
    if (j.estado === "voo") return "";
    if (j.recado) return (j.ultima?.bateu && j.estado === "respiro" ? diz("Bateu no marcador. ", "It hit the marker. ") : "") + DICAS[j.recado]();
    if (j.mira.ligada) {
      const g = (r: number) => numero((r * 180) / Math.PI);
      return diz(`${j.lado > 0 ? "Flick" : "Backhand"}, ${numero(j.mira.forca, 1)} m/s, mira ${g(j.mira.direcao)}°, inclinação ${g(j.mira.inclinacao)}°. Espaço lança.`, `${j.lado > 0 ? "Flick" : "Backhand"}, ${numero(j.mira.forca, 1)} m/s, aim ${g(j.mira.direcao)}°, tilt ${g(j.mira.inclinacao)}°. Space throws.`);
    }
    if (mao === "procurando") return diz("Mostra a mão para a câmera.", "Show your hand to the camera.");
    if (mao === "segura") return diz("Segura a mão parada um instante.", "Hold your hand still for a moment.");
    if (mao === "armada") return diz("Pronto. Lança para cima, na direção da pessoa.", "Ready. Throw upwards, towards the receiver.");
    if (j.aquecendo)
      return this.aula.prontas
        ? diz("Este disco é só para aquecer. Seu aparelho não deu conta do treino, então a rede já veio treinada.", "This disc is just a warm-up. Your device could not keep up with training, so the AI came already trained.")
        : diz("Este disco é só para aquecer: arrasta para cima, na direção da pessoa. Não vale ponto.", "This disc is just a warm-up: drag up, towards the receiver. It does not count.");
    if (j.campoDeAgora().marcador) return diz("Tem marcador na frente. Desenha um arco por fora dele, que o disco segue.", "Someone is marking you. Draw an arc around them and the disc will follow it.");
    return diz("Sua vez. Quanto mais rápido o gesto, mais longe o disco vai.", "Your turn. The faster the gesture, the further the disc goes.");
  }

  private carimboDe(j: Jogo): string {
    if (j.estado === "fim") {
      const [eu, ela] = j.pontos;
      return eu > ela ? diz("Você ganhou!", "You win!") : eu === ela ? diz("Empatou!", "It's a tie!") : diz("Deu a rede!", "The AI wins!");
    }
    if (j.estado !== "respiro") return "";
    const p = j.ultima!;
    if (p.pegou) return j.vez ? diz("Ela acertou", "AI scores") : diz("Pegou!", "Caught!");
    return p.bateu ? diz("Barrado!", "Blocked!") : j.vez ? diz("Ela errou", "AI misses") : diz("No chão", "Dropped");
  }

  camera(e: EstadoDaMao): void {
    const ligada = e !== "desligada" && e !== "negada" && e !== "falhou";
    pega("camera").hidden = !ligada;
    pega("ligar").hidden = ligada;
    pega("desligar").hidden = !ligada;
    escreve(
      pega("camera-diz"),
      e === "pedindo" ? diz("Esperando você liberar a câmera", "Waiting for camera permission")
      : e === "carregando" ? diz("Carregando o leitor de mãos", "Loading the hand reader")
      : e === "procurando" ? diz("Cadê a mão?", "Where is your hand?")
      : e === "armada" ? diz("Armou. Pode lançar", "Ready to throw")
      : diz("Segura a mão parada", "Hold your hand still"),
    );
    if (e === "negada") escreve(this.dica, diz("A câmera não foi liberada. Dá para jogar com o mouse ou o dedo.", "The camera was not allowed. You can play with the mouse or your finger."));
    if (e === "falhou") escreve(this.dica, diz("O leitor de mãos não abriu aqui. Dá para jogar com o mouse ou o dedo.", "The hand reader did not open here. You can play with the mouse or your finger."));
  }
}
