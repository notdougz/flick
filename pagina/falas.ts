/** O que a página conta em cada leva, em uma frase. */
import { AULA_2 } from "./aula.ts";
import { diz } from "./lingua.ts";
import type { Quadro } from "./quadro.ts";

export function fala(q: Quadro, i: number): string {
  if (q.licao === "livre") {
    if (q.prova)
      return diz(
        `Prova: 200 lugares novos, um disco para cada, sem ajuda. ${q.naMao} chegaram ao alcance.`,
        `Test: 200 new places, one disc each, no help. ${q.naMao} came within reach.`,
      );
    if (i === 0) return diz("Ela nunca viu um disco. Lança 200 de uma vez e quase todos se perdem.", "It has never seen a disc. It throws 200 at once and almost all of them get lost.");
    if (i < 4) return diz("De cada vinte discos, os seis melhores puxam a rede para o jeito deles.", "Out of every twenty discs, the best six pull the network towards their way.");
    if (i < 10) return diz("A cada leva as dez pessoas mudam de lugar, e cada uma tem o seu vento.", "Every round the ten people move, and each one has their own wind.");
    if (i < 15) return diz("Agora o filme pula algumas levas. Ela treinou em todas.", "Now the film skips some rounds. It trained in all of them.");
    return diz("Cada disco ainda sai mexido de propósito, para ela achar um jeito melhor.", "Each disc is still nudged on purpose, so it can find a better way.");
  }
  if (q.prova)
    return diz(
      `Prova com marcador, em 200 lugares novos: ${q.naMao} chegaram ao alcance. Agora é com você.`,
      `Test with a marker, in 200 new places: ${q.naMao} came within reach. Now it is up to you.`,
    );
  const k = i - AULA_2;
  if (k < 3) return diz("Segunda lição: entrou alguém marcando. O que ela sabia agora bate nele.", "Second lesson: someone steps in to mark. What it knew now hits them.");
  if (k < 8) return diz("Ela procura uma saída: soltar por fora, com o disco inclinado, e deixar a curva trazer de volta.", "It looks for a way out: release wide, with the disc tilted, and let the curve bring it back.");
  return diz("Achou. O disco passa por fora do marcador e volta para quem recebe.", "Found it. The disc goes around the marker and comes back to the receiver.");
}

export function resumo(q: Quadro): string {
  const onde = q.prova ? diz("Prova", "Test") : diz(`Leva ${q.numero}`, `Round ${q.numero}`);
  const marca = q.licao === "marcada" ? diz(`, ${q.barrados} bateram no marcador`, `, ${q.barrados} hit the marker`) : "";
  return diz(`${onde}: ${q.naMao} de 200 discos ao alcance${marca}.`, `${onde}: ${q.naMao} of 200 discs within reach${marca}.`);
}
