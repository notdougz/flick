/**
 * O modo de filmar: `?filme=1` deixa o relógio na mão de quem filma, e `await avancar(ms)` anda a página.
 * Sozinho, o filme passa a história da abertura, aperta o botão e lança dois discos no lugar da pessoa: um
 * reto e um em curva, por fora do marcador. Dá uns 33 segundos. O README diz como gravar.
 */
import type { Historia } from "./historia.ts";
import type { Jogo } from "./jogo.ts";

interface NaMao {
  historia: Historia;
  jogo: Jogo;
  jogar(passoAPasso?: boolean): Promise<void>;
  lancar(): Promise<void>;
}

/** em segundos: o fim da história na tela, o botão apertado, e o exemplo do gesto antes de a pessoa lançar */
const FICA = 2.1;
const APERTA = 0.35;
const EXEMPLO = 2.3;

export function dirigir(n: NaMao, andar: (ms: number) => void, jogando: () => boolean): (ms: number) => Promise<void> {
  const botao = document.getElementById("jogar")!;
  /** a página está na mão do diretor? Quem chama `flick.jogar` ou `flick.lancar` por conta própria assume */
  let espera = 0;
  let lancou = false;
  let sozinho = true;
  const { jogar, lancar } = n;
  Object.assign(n, {
    jogar: (...a: Parameters<typeof jogar>) => ((sozinho = false), jogar(...a)),
    lancar: () => ((sozinho = false), lancar()),
  });

  async function dirigirUm(s: number): Promise<void> {
    if (!jogando()) {
      if (!n.historia.acabou) return;
      espera += s;
      botao.classList.toggle("apertado", espera > FICA);
      if (espera < FICA + APERTA) return;
      botao.classList.remove("apertado");
      espera = 0;
      return jogar(true);
    }
    const j = n.jogo;
    if (j.licao === undefined) return;
    if (!j.podeLancar) {
      espera = 0;
      lancou = false;
      return;
    }
    espera += s;
    if (espera < EXEMPLO || lancou) return;
    lancou = true;
    await lancar();
  }

  return async (ms) => {
    for (let falta = ms; falta > 0; falta -= 40) {
      const pedaco = Math.min(falta, 40);
      if (sozinho) await dirigirUm(pedaco / 1000);
      andar(pedaco);
      // o filme mostra o reto e o marcador: o passo do meio fica para quem joga
      if (sozinho && jogando() && n.jogo.licao === 1) n.jogo.pular(2, true);
    }
    // as animações do CSS andam no mesmo relógio
    for (const a of document.getAnimations()) {
      a.pause();
      const fim = Number(a.effect?.getComputedTiming().endTime ?? 0);
      a.currentTime = Math.min(Number(a.currentTime ?? 0) + ms, fim);
      if (Number(a.currentTime) >= fim) a.finish();
    }
  };
}
