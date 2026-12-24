/** Os dois botões do canto, iguais nas duas páginas: língua e dia ou noite. */
import { lingua, rotular, trocarLingua } from "./lingua.ts";

export const noite = (): boolean => document.documentElement.dataset.tema === "noite";

/** @param aoVestir repinta as cenas quando muda o tema */
export function ligarCantos(aoVestir: () => void): void {
  document.getElementById("lingua")!.addEventListener("click", () => trocarLingua(lingua() === "pt" ? "en" : "pt"));
  document.getElementById("tema")!.addEventListener("click", () => {
    const novo = noite() ? "dia" : "noite";
    document.documentElement.dataset.tema = novo;
    try {
      localStorage.setItem("tema", novo);
    } catch {
      // navegador que não deixa guardar: vale só nesta visita
    }
    aoVestir();
  });
  rotular();
}
