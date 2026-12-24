/** As cores do cartaz, de dia e de noite. Tudo chapado: quem dá o volume é a sombra. */
export interface Tema {
  ceu: string;
  /** os anéis do sol (de noite, da lua), de dentro para fora */
  sol: string[];
  serra: string;
  serraDeTras: string;
  campoA: string;
  campoB: string;
  /** o campo fora do alcance dos arcos e, de noite, fora do refletor */
  campoFora: string;
  sombra: string;
  linha: string;
  /** de noite o refletor acende só um pedaço do campo */
  refletor: boolean;
}

export const DIA: Tema = {
  ceu: "#f4deb0",
  sol: ["#f7ead0", "#f0ad2e", "#e8692c", "#c23a2e", "#8c1d3c"],
  serra: "#174b4d",
  serraDeTras: "#2f7873",
  campoA: "#237270",
  campoB: "#1d6463",
  campoFora: "#1a5a5a",
  sombra: "#123f42",
  linha: "#f7ead0",
  refletor: false,
};

export const NOITE: Tema = {
  ceu: "#24132b",
  sol: ["#f7ead0", "#f0ad2e", "#a8482f", "#6d2338", "#431a37"],
  serra: "#0d2c30",
  serraDeTras: "#3a1d3f",
  campoA: "#1c6564",
  campoB: "#175756",
  campoFora: "#0f3a3d",
  sombra: "#0b2c2f",
  linha: "#f7ead0",
  refletor: true,
};

const VINHO = "#8c1d3c";
const VERMELHO = "#c8402f";
const LARANJA = "#ec7230";
const MOSTARDA = "#f3b431";
const CREME = "#f9eed6";
const MAR = "#6db7aa";

/** Cinco faixas por disco, da borda esquerda para a direita. Cada pessoa em campo tem a sua listra. */
export const LISTRAS: string[][] = [
  [VINHO, VERMELHO, LARANJA, MOSTARDA, CREME],
  [CREME, MAR, CREME, LARANJA, VERMELHO],
  [MOSTARDA, CREME, VERMELHO, VINHO, LARANJA],
  [LARANJA, CREME, VINHO, CREME, LARANJA],
  [CREME, MOSTARDA, LARANJA, VERMELHO, VINHO],
  [MAR, CREME, MOSTARDA, LARANJA, VINHO],
];

export const PELES = ["#5b3322", "#8a5233", "#b97a4e", "#dba97e"];
export const CABELOS = ["#2a1420", "#3b1a22", "#8a3b20", "#1c1a24"];
export const CORES = { VINHO, VERMELHO, LARANJA, MOSTARDA, CREME, MAR } as const;
