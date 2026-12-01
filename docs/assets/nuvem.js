/* Nuvi · a nuvem. Imagens renderizadas (ferramentas/gerar_nuvens.py) que acompanham a previsão. */
(function () {
  const N = window.Nuvi;
  const CEUS = ["sol", "nublado", "chuva", "tempestade"];
  const DE_HUMOR = { feliz: "sol", tranquilo: "sol", festa: "sol", atento: "nublado", dormindo: "nublado", preocupado: "chuva", tempestade: "tempestade" };

  // as imagens ficam ao lado deste arquivo; a prévia em arquivo único entrega os dados prontos
  const aqui = (document.currentScript && document.currentScript.src) || "";
  const imagem = (c) => (window.NUVI_IMAGENS && window.NUVI_IMAGENS[c]) ||
    (aqui ? new URL("../img/nuvi-" + c + ".webp", aqui).href : "img/nuvi-" + c + ".webp");

  // pingos finos, espalhados sempre do mesmo jeito
  const PINGOS = Array.from({ length: 22 }, (_, i) => {
    const esquerda = ((i * 61) % 100), atraso = ((i * 37) % 90) / 100, alto = 10 + ((i * 13) % 12);
    return `<i style="left:${esquerda}%;animation-delay:-${atraso}s;height:${alto}px"></i>`;
  }).join("");

  N.nuvem = function (el, opcoes) {
    const o = Object.assign({ humor: "feliz", toque: true, rotulo: "Nuvem do Nuvi" }, opcoes);
    el.classList.add("nuvem");
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", o.rotulo);
    el.innerHTML = '<span class="nuvem-chuva" aria-hidden="true">' + PINGOS + "</span>" +
      '<span class="nuvem-corpo">' + CEUS.map((c) =>
        '<img src="' + imagem(c) + '" data-c="' + c + '" alt="" width="840" height="464" draggable="false" decoding="async">').join("") + "</span>";
    const api = {
      el,
      humor(h) {
        el.dataset.humor = h;
        el.dataset.ceu = DE_HUMOR[h] || "sol";
        return api;
      },
      pular() {
        el.classList.remove("pulso");
        void el.offsetWidth;
        el.classList.add("pulso");
        return api;
      }
    };
    api.humor(o.humor);
    el.onclick = o.toque ? () => { api.pular(); N.som.tocar("nuvem"); N.som.vibrar(14); } : null;
    return api;
  };
  N.humorDoCeu = { sol: "feliz", nublado: "atento", chuva: "preocupado", tempestade: "tempestade" };

  // símbolo da marca
  N.MARCA = '<svg class="marca-simbolo" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#101a38"/>' +
    '<path d="M10.500 21.500a4.500 4.500 0 0 1-.4-8.98A6.500 6.500 0 0 1 22.600 11.900a4.800 4.800 0 0 1-.6 9.600z" fill="#fff"/>' +
    '<rect x="8" y="24" width="16" height="2.400" rx="1.200" fill="#ff1f8f"/></svg>';
})();
