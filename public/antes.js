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
  // o robô de busca se diz americano: sem isto, o título em inglês iria para a descrição em português
  var buscador = /bot|crawler|spider/i.test(navigator.userAgent);
  var pedida = new URLSearchParams(location.search).get("lang");
  html.lang = pedida === "en" ? "en" : pedida === "pt" ? "pt-BR" : pega("lingua") || (/^pt/i.test(navigator.language) || buscador ? "pt-BR" : "en");
  html.dataset.tema = pega("tema") || (matchMedia("(prefers-color-scheme: dark)").matches ? "noite" : "dia");
})();
