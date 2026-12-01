(function () {
  const N = (window.Nuvi = window.Nuvi || {});
  N.cfg = Object.assign(
    { supabaseUrl: "", supabaseChave: "", whatsapp: "", mensagemAprovado: "Fui aprovado(a) no Nuvi", mensagemPremium: "Quero o Nuvi Premium", demoAcesso: "nuvem", demoAdmin: "tempestade-demo" },
    window.NUVI_CONFIG || {}
  );

  N.$ = (s, r = document) => r.querySelector(s);
  N.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  N.esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  N.reais = (centavos) => moeda.format((centavos || 0) / 100);

  const memoria = {};
  N.guarda = {
    ler(k, padrao) {
      try {
        const v = localStorage.getItem(k);
        if (v !== null) return JSON.parse(v);
      } catch (e) { /* sem armazenamento: usa a memória */ }
      return k in memoria ? memoria[k] : padrao;
    },
    por(k, v) {
      memoria[k] = v;
      try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; }
    },
    tirar(k) {
      delete memoria[k];
      try { localStorage.removeItem(k); } catch (e) { /* ok */ }
    }
  };

  N.id = function () {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
      (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));
  };

  N.quieto = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)").matches : false;
  N.zap = (texto, numero) => "https://wa.me/" + (numero || N.cfg.whatsapp) + "?text=" + encodeURIComponent(texto);

  /* Campo de dinheiro: a pessoa digita só números e os centavos andam sozinhos. */
  N.campoDinheiro = function (input, centavosIniciais) {
    input.inputMode = "numeric";
    input.autocomplete = "off";
    const pintar = (c) => { input.dataset.centavos = c; input.value = c ? N.reais(c) : ""; };
    pintar(centavosIniciais || 0);
    input.addEventListener("input", () => {
      const d = input.value.replace(/\D/g, "").slice(0, 10);
      const c = d ? parseInt(d, 10) : 0;
      pintar(c);
      if (N.som) N.som.tocar("tecla", c % 10);
    });
    return () => parseInt(input.dataset.centavos || "0", 10);
  };

  N.copiar = async function (texto) {
    try { await navigator.clipboard.writeText(texto); return true; } catch (e) { /* tenta o jeito antigo */ }
    const t = document.createElement("textarea");
    t.value = texto; t.style.position = "fixed"; t.style.opacity = "0";
    document.body.appendChild(t); t.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    t.remove();
    return ok;
  };

  N.aviso = function (texto, acao) {
    let area = N.$("#avisos");
    if (!area) {
      area = document.createElement("div");
      area.id = "avisos"; area.setAttribute("role", "status"); area.setAttribute("aria-live", "polite");
      document.body.appendChild(area);
    }
    area.innerHTML = "";
    const el = document.createElement("div");
    el.className = "aviso";
    el.innerHTML = "<span>" + N.esc(texto) + "</span>";
    const acoes = [].concat(acao || []);
    acoes.forEach((a) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = a.rotulo;
      b.onclick = () => { el.remove(); a.fazer(); };
      el.appendChild(b);
    });
    area.appendChild(el);
    setTimeout(() => el.remove(), acoes.length ? 7000 : 3200);
  };

  /* Folha que sobe de baixo (janela). Só uma por vez. */
  let aberta = null;
  // o botão "voltar" do Android fecha a janela em vez de sair do app
  const naFolha = () => !!(history.state && history.state.nuviFolha);
  window.addEventListener("popstate", () => { if (aberta) N.folha.fechar(); });
  try { if (naFolha()) history.replaceState(null, ""); } catch (e) { /* recarregou com janela aberta */ }
  N.folha = {
    abrir(titulo, html, montar) {
      const mesma = aberta && aberta.titulo === titulo;
      const rolagem = mesma ? N.$(".miolo", aberta.fundo).scrollTop : 0;
      const antes = mesma ? aberta.antes : document.activeElement;
      this.fechar(true);
      const avisos = N.$("#avisos");
      if (avisos && !mesma) avisos.innerHTML = "";
      const fundo = document.createElement("div");
      fundo.className = "fundo-folha" + (mesma ? " parada" : "");
      fundo.innerHTML =
        '<section class="janela" role="dialog" aria-modal="true" aria-label="' + N.esc(titulo) + '">' +
        '<header><h2>' + N.esc(titulo) + '</h2><button type="button" class="fechar" aria-label="Fechar" data-som="fechar">&times;</button></header>' +
        '<div class="miolo">' + html + "</div></section>";
      document.body.appendChild(fundo);
      const tecla = (e) => {
        if (e.key === "Escape") this.fechar();
        if (e.key === "Tab") {
          const f = N.$$('button,input,textarea,select,a[href]', fundo).filter((x) => !x.disabled && x.offsetParent !== null);
          if (!f.length) return;
          if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
        }
      };
      document.addEventListener("keydown", tecla);
      fundo.addEventListener("click", (e) => { if (e.target === fundo || e.target.closest(".fechar")) this.fechar(); });
      // Enter no teclado do celular aciona o botão principal
      fundo.addEventListener("keydown", (e) => {
        const alvo = e.target;
        if (e.key !== "Enter" || alvo.tagName !== "INPUT" || alvo.type === "checkbox" || alvo.closest("form") || "semEnter" in alvo.dataset) return;
        const b = (alvo.closest("details") || fundo).querySelector("button.botao");
        if (b && !b.disabled) { e.preventDefault(); b.click(); }
      });
      aberta = { fundo, tecla, antes, titulo };
      try { if (!naFolha()) history.pushState({ nuviFolha: true }, ""); } catch (e) { /* ok */ }
      if (N.som && !mesma) N.som.tocar("abrir");
      if (montar) montar(N.$(".miolo", fundo));
      N.$(".miolo", fundo).scrollTop = rolagem;
      N.$(".fechar", fundo).focus({ preventScroll: true });
      return fundo;
    },
    fechar(semFoco) {
      if (!aberta) return;
      const { fundo, tecla, antes } = aberta;
      aberta = null;
      document.removeEventListener("keydown", tecla);
      fundo.remove();
      if (!semFoco && antes && antes.focus && document.contains(antes)) antes.focus({ preventScroll: true });
      // desfaz a entrada do histórico, a menos que outra janela abra em seguida
      setTimeout(() => { try { if (!aberta && naFolha()) history.back(); } catch (e) { /* ok */ } }, 0);
    }
  };

  /* troca de página (a prévia, que junta tudo num arquivo, usa a própria) */
  N.ir = (destino) => {
    if (window.NUVI_IR) return window.NUVI_IR(destino);
    location.replace({ painel: "../admin/", porta: "../app/#painel", inicio: "../app/" }[destino]);
  };
})();
