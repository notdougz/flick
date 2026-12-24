/** Português e inglês. O texto parado mora no HTML, nas duas línguas; o que muda sai daqui. */
export type Lingua = "pt" | "en";

export const lingua = (): Lingua => (document.documentElement.lang.startsWith("pt") ? "pt" : "en");

export const diz = (pt: string, en: string): string => (lingua() === "pt" ? pt : en);

export const numero = (v: number, casas = 0): string =>
  v.toLocaleString(lingua() === "pt" ? "pt-BR" : "en", { minimumFractionDigits: casas, maximumFractionDigits: casas });

/** Rótulos que só o leitor de tela lê ficam em data-pt e data-en. */
export function rotular(): void {
  for (const e of document.querySelectorAll<HTMLElement>("[data-pt]")) e.setAttribute("aria-label", diz(e.dataset.pt!, e.dataset.en!));
  document.title = document.body.dataset.pagina === "por-dentro" ? diz("Flick: como foi feito", "Flick: how it was made") : diz("Flick: uma IA aprende a lançar frisbee na sua frente", "Flick: an AI learns to throw a frisbee in front of you");
}

export function trocarLingua(para: Lingua): void {
  document.documentElement.lang = para === "pt" ? "pt-BR" : "en";
  try {
    localStorage.setItem("lingua", document.documentElement.lang);
  } catch {
    // navegador que não deixa guardar: vale só nesta visita
  }
  rotular();
  dispatchEvent(new Event("lingua"));
}
