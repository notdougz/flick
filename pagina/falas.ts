/** O que a página conta em cada leva, em uma ou duas frases curtas: no filme, cada uma fica uns três segundos. */
import { ADVERSARIAS, AULA_2, TOTAL_DE_LEVAS } from "../src/licoes.ts";
import type { Aula } from "./aula.ts";
import { diz, numero } from "./lingua.ts";
import type { Quadro } from "./quadro.ts";

export function fala(q: Quadro, aula: Aula, parado = false): string {
  const { treinadas, prontas } = aula.treinador;
  if (aula.esperando)
    return diz(
      `O seu aparelho ainda está treinando: já fez ${numero(treinadas)} de ${numero(TOTAL_DE_LEVAS)} levas.`,
      `Your device is still training: ${numero(treinadas)} of ${numero(TOTAL_DE_LEVAS)} rounds done.`,
    );
  if (prontas && !q.prova && aula.atual < AULA_2)
    return diz("Este aparelho não deu conta do treino ao vivo. Daqui em diante a rede é do mesmo treino, só que já feito.", "This device could not keep up with live training. From here on, the network comes from the same training, done beforehand.");
  const n = q.numero;
  if (q.licao === "livre") {
    if (q.prova)
      return aula.resolveu
        ? diz(`${q.naMao} de 200 chegaram, em lugares que ela nunca viu.`, `${q.naMao} of 200 got there, in places it had never seen.`)
        : diz("Primeira prova: 200 lugares novos, um disco para cada, sem ajuda.", "First test: 200 new places, one disc each, no help.");
    if (n === 1)
      return (
        diz("A rede neural nunca viu um disco. Lança 200 de uma vez, e quase todos se perdem.", "The neural network has never seen a disc. It throws 200 at once, and almost all of them get lost.") +
        (parado ? diz(" Use a linha do tempo para ver ela melhorar.", " Use the timeline to watch it improve.") : "")
      );
    if (n < 8)
      return (
        diz("De cada vinte discos, os seis melhores puxam a rede para o jeito deles.", "Out of every twenty discs, the best six pull the network their way.") +
        (prontas ? "" : diz(` Seu aparelho já treinou ${numero(treinadas)} levas.`, ` Your device has already trained ${numero(treinadas)} rounds.`))
      );
    if (n < 26) return diz("Os discos já procuram as pessoas. Ninguém explicou a ela como um disco voa.", "The discs are finding the people. Nobody told it how a disc flies.");
    return diz(`${q.naMao} de 200 ao alcance. E cada disco ainda sai mexido de propósito, para ela achar um jeito melhor.`, `${q.naMao} of 200 within reach. And each disc is still nudged on purpose, so it can find a better way.`);
  }
  if (q.prova)
    return aula.resolveu
      ? diz(`${q.naMao} de 200 chegaram, com alguém marcando. Agora é com você.`, `${q.naMao} of 200 got there, with someone marking. Now it is up to you.`)
      : diz("Última prova: 200 lugares novos, e um marcador na frente.", "Final test: 200 new places, and a marker in the way.");
  if (n < 3) return diz("Segunda lição: entrou alguém marcando, de braços abertos. O que ela sabia agora bate nele.", "Second lesson: someone steps in to mark, arms wide. What it knew now hits them.");
  if (n < ADVERSARIAS[0]) return diz("Ela larga o que sabia e procura uma saída. No começo, só aprende a não bater.", "It drops what it knew and looks for a way out. At first it only learns not to hit the marker.");
  if (n === ADVERSARIAS[0]) return diz("Ela já desvia do marcador, mas ainda erra bastante. É contra esta leva que você estreia no jogo.", "It now avoids the marker but still misses a lot. This is the round you face first in the game.");
  if (n < 110) return diz("A saída que ela achou: soltar por fora, com o disco inclinado, e deixar a curva trazer de volta.", "The way out it found: release wide, with the disc tilted, and let the curve bring it back.");
  return diz("O disco passa por fora do marcador e volta para quem recebe.", "The disc goes around the marker and comes back to the receiver.");
}

export function resumo(q: Quadro): string {
  const onde = q.prova ? diz("Prova", "Test") : diz(`Leva ${q.numero}`, `Round ${q.numero}`);
  const marca = q.licao === "marcada" ? diz(`, com marcador, ${q.barrados} bateram nele`, `, with a marker, ${q.barrados} hit them`) : "";
  return diz(`${onde}${marca}: ${q.naMao} de 200 discos ao alcance.`, `${onde}${marca}: ${q.naMao} of 200 discs within reach.`);
}

