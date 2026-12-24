// Roda antes do desenho da página, para ela não piscar na língua ou no tema errado.
(function () {
  var html = document.documentElement;
  var pega = function (chave) {
    try {
      return localStorage.getItem(chave);
    } catch (e) {
      return null;
    }
  };
  var pedida = new URLSearchParams(location.search).get("lang");
  html.lang = pedida === "en" ? "en" : pedida === "pt" ? "pt-BR" : pega("lingua") || (/^pt/i.test(navigator.language) ? "pt-BR" : "en");
  html.dataset.tema = pega("tema") || (matchMedia("(prefers-color-scheme: dark)").matches ? "noite" : "dia");
})();
