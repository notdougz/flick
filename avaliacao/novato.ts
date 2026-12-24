/**
 * Alguém que nunca jogou, de mentira: a mão treme, a mira sai torta e a força varia. O primeiro disco
 * é o do passo a passo, que ajusta a força ao braço, e na partida a mira ganha a mesma ajuda da página.
 */
import { AJUDA_NA_PARTIDA, LICOES, ajudar, doGesto, maoBoa, quemPega, rodadas } from "../pagina/regra.ts";
import { Campo, type Cenario } from "../src/campo.ts";
import type { Ponto } from "../src/gesto.ts";
import { Sorte } from "../src/sorte.ts";

const GRAU = Math.PI / 180;
export const ACHATA = 0.4;
/** o quanto a perspectiva abre os ângulos na tela */
export const naTela = (a: number): number => Math.atan(Math.tan(a) / ACHATA);

/** Um arco na tela, de 0,5 de comprimento, que termina na velocidade pedida. `barriga` é a sobra para o lado. */
export function risco(rumo: number, v: number, barriga = 0, sorte?: Sorte): Ponto[] {
  const ps: Ponto[] = [];
  let u = 0;
  for (let t = 0; u < 1; t += 14) {
    const longe = 0.5 * u;
    const lado = 0.5 * barriga * 4 * u * (1 - u);
    const treme = () => (sorte ? 0.0012 * sorte.normal() : 0);
    ps.push({ x: longe * Math.sin(rumo) + lado * Math.cos(rumo) + treme(), y: longe * Math.cos(rumo) - lado * Math.sin(rumo) + treme(), t });
    u += (v * (0.5 + 0.5 * u) * 0.014) / 0.5;
  }
  return ps;
}

/** @param sabeCurva de 0 a 1: em quantos discos com marcador a pessoa desenha o arco em vez de ir reto */
export function novato(s: Sorte, sabeCurva = 1) {
  const campo = new Campo(1, true);
  const natural = 2 * Math.exp(0.5 * s.normal());
  return (semente: number): boolean[] => {
    const c0 = LICOES[0]!;
    const g0 = doGesto(risco(naTela(Math.atan2(c0.x, c0.y)), natural, 0, s), 1, 1, ACHATA);
    const ritmo = g0.ok ? Math.min(Math.max(g0.mao / maoBoa(c0, 1), 0.45), 2.6) : 0.45;
    return rodadas(semente).map((c: Cenario) => {
      const rumo = Math.atan2(c.x, c.y);
      const lado = c.marcador && Math.atan2(c.mx, c.my) >= rumo ? -1 : 1;
      const v = natural * (Math.hypot(c.x, c.y) / 14) ** 0.8 * Math.exp(0.3 * s.normal());
      const curva = c.marcador && (sabeCurva >= 1 || s.numero() < sabeCurva);
      const barriga = curva ? lado * 0.25 * Math.exp(0.35 * s.normal()) : 0.03 * s.normal();
      const g = doGesto(risco(naTela(rumo) + 11 * GRAU * s.normal(), v, barriga, s), lado, ritmo, ACHATA);
      if (!g.ok) return false;
      campo.lancar(0, ajudar(g.lancamento, c, AJUDA_NA_PARTIDA), c);
      campo.voar();
      return quemPega(campo, 0, c).pegou;
    });
  };
}
