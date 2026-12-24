/** Só para o modo de filmar: um gesto de gente, já ensaiado, que faz o disco chegar na mão de quem recebe. */
import type { Ponto } from "../src/gesto.ts";
import type { Jogo } from "./jogo.ts";
import type { Palco } from "./palco.ts";

/** Um arco que sai de `a` para o lado de `b` e termina embalado, em segundos `dura`. x e y em pixels da tela. */
function arrasto(a: { x: number; y: number }, b: { x: number; y: number }, barriga: number, dura: number, unidade: number): Ponto[] {
  const n = Math.max(Math.round(dura * 60), 6);
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = t * (0.4 + 0.6 * t);
    const fora = barriga * 4 * u * (1 - u);
    return { x: (a.x + dx * u - dy * fora) / unidade, y: -(a.y + dy * u + dx * fora) / unidade, t: t * dura * 1000 };
  });
}

/** Procura, entre os gestos possíveis neste campo, um que acerta. O do meio, para não acertar por um fio. */
export function gestoCerto(jogo: Jogo, palco: Palco): Ponto[] {
  const c = jogo.campoDeAgora();
  const lado = c.marcador && Math.atan2(c.mx, c.my) > Math.atan2(c.x, c.y) ? -1 : 1;
  const unidade = Math.min(palco.largura, palco.altura);
  const mao = palco.naTela(lado * 1.25, 0, 0.9);
  const a = { x: mao.x + lado * Math.max(unidade * 0.036, 18), y: mao.y };
  const alvo = palco.naTela(c.x, c.y, c.z);
  const certos: Ponto[][] = [];
  for (const barriga of c.marcador ? [0.2, 0.25, 0.3, 0.16, 0.35] : [0]) {
    for (const vira of [0, -0.05, 0.05, -0.1, 0.1]) {
      for (let dura = 0.24; dura < 0.8; dura += 0.02) {
        // solta a dois terços do caminho, que é onde a mão de verdade solta
        const b = { x: a.x + (alvo.x - a.x) * 0.66 + unidade * vira, y: a.y + (alvo.y - a.y) * 0.66 };
        const ps = arrasto(a, b, lado * barriga, dura, unidade);
        if (jogo.ensaiar(ps, lado)?.pegou) certos.push(ps);
      }
      if (certos.length) return certos[certos.length >> 1]!;
    }
  }
  throw new Error("nenhum gesto chega neste campo: tente outra semente");
}
