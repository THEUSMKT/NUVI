/* Nuvi · o sisteminha. Os valores ficam só neste aparelho; ao servidor vão apenas nomes de ações. */
(function () {
  const N = window.Nuvi, M = N.motor, $ = N.$, $$ = N.$$, esc = N.esc, R = N.reais;
  const raiz = $("#raiz");
  const K = { token: "nuvi_token", dados: "nuvi_dados", sessao: "nuvi_sessao" };
  const SESSAO_PADRAO = { codigo: null, premium: false, premium_ate: null, premium_liberado: false, preco: "14,90", recado: "", link_grupo: "" };

  let token = N.guarda.ler(K.token, null);
  let dados = N.guarda.ler(K.dados, null);
  let sessao = Object.assign({}, SESSAO_PADRAO, N.guarda.ler(K.sessao, {}));
  let aba = "hoje", hoje = M.hoje(), nuvi = null, horizonte = 30, ultimaVez = Date.now(), valorAnterior = null, ultimoClimaCeu = null;

  // Premium é por mês: vale até a data que o servidor informou, mesmo sem internet
  const fimPremium = () => Date.parse(sessao.premium_ate || "") || 0;
  const premium = () => !!sessao.premium && fimPremium() > Date.now();
  const venceu = () => !premium() && fimPremium() > 0 && fimPremium() <= Date.now();
  const diasDePremium = () => Math.ceil((fimPremium() - Date.now()) / 86400000);
  const dataFim = () => new Date(fimPremium()).toLocaleDateString("pt-BR");
  const temPremium = () => premium() || venceu() || !!sessao.premium_liberado;   // mostra a vitrine
  // cada ação vira um evento (sem valores); o servidor pode devolver medalhas novas
  const evento = (nome) => {
    if (!token) return;
    N.api.evento(token, nome).then((r) => { if (r && r.novas && r.novas.length) celebrarMedalhas(r.novas); }).catch(() => {});
  };
  const reagir = (nome) => { if (nuvi) nuvi.reagir(nome); };
  const conquistas = () => sessao.conquistas || null;
  const minhasMedalhas = () => new Set(((conquistas() || {}).medalhas || []).map((m) => m.id));
  const visual = () => Object.assign({ enfeite: "", brilho: "classico", medalha: "" }, (dados && dados.visual) || {});
  const madrugada = () => { const h = new Date().getHours(); return h >= 0 && h < 5; };
  const salvar = () => { if (!N.guarda.por(K.dados, dados)) N.aviso("Este navegador não está guardando os dados."); };
  const novosDados = () => ({ v: 1, nome: "", criadoEm: M.hoje(), saldo: 0, rendas: [], contas: [], gastos: [], metas: [], dividas: [], diasVistos: [], tema: "", vistos: {}, configurado: false, visual: {} });

  N.vigiarErros("app", () => token);

  /* ---------- textos e ícones ---------- */
  const SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const diaCurto = (s) => { const d = M.data(s); return d.getDate() + " " + MES[d.getMonth()]; };
  function quando(s) {
    const n = M.entre(hoje, s);
    if (n === 0) return "hoje";
    if (n === 1) return "amanhã";
    if (n === -1) return "ontem";
    return SEM[M.data(s).getDay()] + ", " + diaCurto(s);
  }
  const NOME_CLIMA = { sol: "Céu aberto", nublado: "Céu nublado", chuva: "Vai chover", tempestade: "Temporal" };
  const CATS = ["Mercado", "Comida", "Transporte", "Casa", "Lazer", "Saúde", "Outros"];
  const I = {
    hoje: '<path d="M7 18h10a4 4 0 0 0 .6-8A6 6 0 0 0 6 11.2 3.4 3.4 0 0 0 7 18z"/>',
    contas: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
    guardar: '<path d="M3 12a9 9 0 0 1 18 0zM12 12v7a2.5 2.5 0 0 1-5 0M12 3V2"/>',
    mais: '<path d="M6.6 18.5c-2.3 0-3.900-1.7-3.900-3.800 0-1.800 1.200-3.300 2.900-3.700C6 7.900 8.600 5.500 12 5.500s6 2.400 6.400 5.500c1.700.4 2.900 1.900 2.900 3.700 0 2.100-1.600 3.800-3.900 3.800z"/><circle cx="9.500" cy="13" r=".6"/><circle cx="14.500" cy="13" r=".6"/>',
    medalha: '<circle cx="12" cy="14.500" r="5.500"/><path d="M8.500 10L6 3.500h4l2 4 2-4h4L15.500 10M12 12v5"/>',
    ceu: '<path d="M5 17.500h11a3.500 3.500 0 0 0 .5-7A5 5 0 0 0 7 11.300 3.100 3.100 0 0 0 5 17.500z"/><path d="M18.500 3.500l.5 1.300 1.300.5-1.300.5-.5 1.300-.5-1.300-1.300-.5 1.300-.5z"/>',
    gota: '<path d="M12 3c4 5 6.5 8.5 6.5 11.5a6.5 6.5 0 0 1-13 0C5.500 11.5 8 8 12 3z"/>',
    ok: '<path d="M5 12.5l4.5 4.5L19 7.500"/>',
    lixo: '<path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/>',
    seta: '<path d="M9 5l7 7-7 7"/>',
    soma: '<path d="M12 5v14M5 12h14"/>',
    som: '<path d="M4 9.5h3.500L12 5.500v13l-4.500-4H4zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
    mudo: '<path d="M4 9.5h3.500L12 5.500v13l-4.500-4H4zM16 9.500l5 5M21 9.500l-5 5"/>'
  };
  const logo = () => '<span class="logo">' + N.MARCA + "Nuvi</span>";
  const ESTRELAS = '<div class="estrelas" aria-hidden="true"></div>';
  const vestir = (n) => { const v = visual(); n.enfeite(v.enfeite, v.brilho, v.medalha, v.efeito); return n; };
  const TEMAS = [["", "Padrão"], ["crepusculo", "Crepúsculo"], ["oceano", "Oceano"], ["grafite", "Grafite"]];
  const icone = (n) => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + I[n] + "</svg>";

  /* ---------- porta (palavra-chave) ---------- */
  function noIphoneForaDoIcone() {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const noIcone = navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches;
    return ios && !noIcone && location.protocol === "https:";
  }

  /* aberta por /admin/: mostra a porta mesmo para quem já tem um Nuvi neste aparelho */
  const soPainel = () => location.hash === "#painel" || !!window.NUVI_SO_PAINEL;

  function porta(mensagem) {
    N.folha.fechar(true);
    let aviso = "";
    try { aviso = sessionStorage.getItem("nuvi_porta_aviso") || ""; sessionStorage.removeItem("nuvi_porta_aviso"); } catch (e) { /* ok */ }
    const convite = (location.hash.match(/convite=([A-Za-z0-9-]+)/) || [])[1] || "";
    document.body.dataset.clima = "nublado";
    document.body.dataset.tema = "";
    raiz.innerHTML =
      '<main class="ceu cheia porta">' + ESTRELAS + '<span class="nuvenzinha" style="top:14%;left:8%" aria-hidden="true"></span><span class="nuvenzinha" style="top:30%;right:6%;width:44px;animation-delay:-14s" aria-hidden="true"></span>' +
      '<div class="porta-marca">' + logo() + '<div class="nuvi-porta" id="nuvi-porta"></div></div>' +
      '<div class="cartao-porta"><h1>Entrar no Nuvi</h1>' +
      '<p class="suave" id="porta-texto">' + (convite ? (noIphoneForaDoIcone() ? "Seu convite chegou. Leia o aviso abaixo antes de entrar." : "Seu convite já está preenchido. É só entrar.") : "Digite a palavra-chave que você recebeu.") + "</p>" +
      '<form id="form-porta" novalidate><label class="campo" for="palavra"><span>Palavra-chave</span>' +
      '<input class="entrada" id="palavra" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="120" value="' + esc(convite) + '"></label>' +
      '<p class="erro-campo" id="erro-porta" role="alert">' + esc(mensagem || aviso) + "</p>" +
      '<button class="botao largo" type="submit" data-som="nao">Entrar</button></form>' +
      (soPainel() && token ? '<button type="button" class="elo" id="voltar-nuvi">Voltar ao meu Nuvi</button>' : "") +
      // No iPhone o ícone da tela inicial guarda dados separados do Safari: avisar antes de entrar.
      (noIphoneForaDoIcone() ? '<p class="dica">No iPhone? Antes de entrar, abra no Safari, toque em <b>Compartilhar</b> e em <b>Adicionar à Tela de Início</b>. Depois abra pelo ícone e digite ' +
        (convite ? "o código <b>" + esc(convite) + "</b>" : "a sua palavra") + ". Assim seus dados não se perdem.</p>" : "") +
      "</div></main>";
    // o Nuvi da porta dá oi, tapa os olhos enquanto a palavra é digitada e comemora quando entra
    const n = N.nuvem($("#nuvi-porta"), { humor: madrugada() ? "sono" : "feliz", seguir: true, dormir: true, rotulo: "Nuvi na porta de entrada" });
    setTimeout(() => { n.reagir("acenar"); n.dizer(convite ? "Seu convite chegou!" : "Oi! Qual é a palavra?", 2400); }, 450);
    const campo = $("#palavra");
    let tampando = false, espiada = 0;
    const tampar = () => {
      if (!campo.value) { if (tampando) { n.parar("tampar"); n.humor("feliz"); tampando = false; } return; }
      if (!tampando) { tampando = true; n.humor("sorrindo"); n.acao("tampar"); }
      clearTimeout(espiada);
      espiada = setTimeout(() => { if (tampando && document.activeElement === campo) n.acao("espiar"); }, 1600);
    };
    campo.addEventListener("input", () => { tampar(); N.som.tocar("tecla", campo.value.length % 8); });
    campo.addEventListener("blur", () => { if (tampando) { n.parar("tampar"); n.humor("feliz"); tampando = false; } });
    const destampar = () => { clearTimeout(espiada); if (tampando) { n.parar("tampar"); tampando = false; } };
    if ($("#voltar-nuvi")) $("#voltar-nuvi").onclick = () => N.ir("inicio");
    $("#form-porta").onsubmit = async (e) => {
      e.preventDefault();
      const palavra = $("#palavra").value.trim();
      if (!palavra) { $("#erro-porta").textContent = "Digite a palavra-chave que você recebeu."; N.som.tocar("erro"); n.reagir("pensar"); return; }
      const b = $("#form-porta button");
      b.disabled = true;
      N.som.tocar("toque");
      try {
        // quem já tem um Nuvi aqui e veio abrir o painel não cria uma segunda conta
        const r = soPainel() && token ? { ok: false, motivo: "errada" } : await N.api.entrar(palavra);
        if (!r.ok) {
          // uma porta só: a palavra do administrador, digitada no mesmo campo, abre o painel
          const painel = await N.api.adminEntrar(palavra);
          if (painel.ok) {
            try { sessionStorage.setItem("nuvi_admin", painel.token); } catch (e) { /* ok */ }
            destampar(); n.humor("animado"); n.reagir("comemorar"); N.som.tocar("sucesso");
            setTimeout(() => N.ir("painel"), 700);
            return;
          }
          $("#erro-porta").textContent = r.motivo === "espera" || (soPainel() && token && painel.motivo === "espera")
            ? "Muitas tentativas. Espere 15 minutos e tente de novo."
            : "Palavra-chave não reconhecida. Confira no WhatsApp e tente de novo.";
          destampar();
          n.humor("feliz");
          if (r.motivo === "espera") n.reagir("pensar"); else { n.reagir("erro"); n.dizer("Hmm, não conheço essa…", 2200); }
          N.som.tocar("erro"); b.disabled = false;
          return;
        }
        token = r.token;
        N.guarda.por(K.token, token);
        try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* ok */ }
        destampar(); n.humor("animado"); n.reagir("comemorar"); N.confete(40); N.som.tocar("sucesso"); N.som.vibrar([20, 40, 20]);
        await atualizarSessao(true).catch(() => {});
        setTimeout(() => (dados && dados.configurado ? principal() : boasVindas()), 1150);
      } catch (erro) {
        $("#erro-porta").textContent = "Sem conexão agora. Verifique a internet e tente de novo.";
        destampar(); n.reagir("medo"); n.dizer("Cadê a internet?", 2200);
        N.som.tocar("erro"); b.disabled = false;
      }
    };
  }

  /* ---------- primeiro acesso ---------- */
  function boasVindas() {
    dados = dados || novosDados();
    let passo = 0, freq = "mensal", lerCampo = null;
    document.body.dataset.clima = "sol";
    raiz.innerHTML =
      '<main class="boas"><header class="ceu">' + ESTRELAS + '<div class="topo">' + logo() + '<div class="nuvi-boas" id="nuvi-boas"></div></div>' +
      '<div class="andamento" id="andamento"><i></i><i></i><i></i><i></i></div><h1 id="titulo" tabindex="-1"></h1><p id="sub"></p></header>' +
      '<form class="corpo-boas" id="form-boas" novalidate><div id="campos"></div><p class="erro-campo" id="erro" role="alert"></p>' +
      '<button class="botao largo" id="seguir" type="submit" data-som="aba">Continuar</button>' +
      '<button class="elo" type="button" id="volta" data-som="apagar">Voltar</button></form></main>';
    const n = N.nuvem($("#nuvi-boas"), { humor: "feliz", seguir: true, cena: false, rotulo: "Nuvi te ajudando a começar" });
    setTimeout(() => n.reagir("acenar"), 300);
    let animouRenda = false;

    function pintar() {
      $$("#andamento i").forEach((el, i) => (el.className = i <= passo ? "feito" : ""));
      $("#erro").textContent = "";
      $("#volta").hidden = passo === 0;
      const c = $("#campos");
      $("#seguir").textContent = passo === 3 ? "Ver minha previsão" : "Continuar";
      if (passo === 0) {
        $("#titulo").textContent = "Vamos montar sua previsão";
        $("#sub").textContent = "São 4 passos, cerca de 1 minuto.";
        c.innerHTML = '<label class="campo"><span>Seu nome ou apelido</span><input class="entrada" id="nome" maxlength="24" autocomplete="given-name" value="' + esc(dados.nome) + '"></label><p class="suave">Fica só neste aparelho.</p>';
        $("#nome").addEventListener("input", () => n.humor($("#nome").value.trim() ? "sorrindo" : "feliz"));
      } else if (passo === 1) {
        $("#titulo").textContent = "Quanto você tem hoje?";
        $("#sub").textContent = "Some conta e carteira. Pode ser aproximado.";
        c.innerHTML = '<label class="campo"><span class="so-leitor">Dinheiro agora</span><input class="entrada grande" id="saldo" placeholder="R$ 0,00"></label>' + marcaVermelho("negativo", dados.saldo < 0);
        const v = N.campoDinheiro($("#saldo"), Math.abs(dados.saldo));
        lerCampo = () => ($("#negativo").checked ? -v() : v());
        n.humor("atento");
        $("#negativo").addEventListener("change", () => n.humor($("#negativo").checked ? "preocupado" : "atento"));
      } else if (passo === 2) {
        $("#titulo").textContent = "Quando o dinheiro entra?";
        $("#sub").textContent = "Salário, benefício ou pró-labore: o principal.";
        const r = dados.rendas[0] || {};
        freq = r.freq || freq;
        c.innerHTML = camposRenda(r, freq);
        lerCampo = ligarRenda(c, (f) => (freq = f));
        n.humor("feliz");
        $("#r-valor").addEventListener("input", () => { if (!animouRenda && parseInt($("#r-valor").dataset.centavos || "0", 10) >= 10000) { animouRenda = true; n.reagir("dinheiro"); } });
      } else {
        $("#titulo").textContent = "Quais contas vêm por aí?";
        $("#sub").textContent = "Toque para adicionar. Dá para incluir mais depois.";
        const pintarContas = () => {
          c.innerHTML = '<div class="opcoes">' + ["Aluguel", "Luz", "Água", "Internet", "Celular", "Cartão", "Parcela", "Outra"]
            .map((x) => '<button type="button" class="opcao" data-nova="' + x + '">+ ' + x + "</button>").join("") + "</div>" +
            '<ul class="lista">' + dados.contas.map((x) => '<li><div><b>' + esc(x.nome) + "</b><small>vence " + quando(x.inicio) + "</small></div><span>" + R(x.valor) + '</span><button type="button" class="redondo" data-tirar="' + x.id + '" aria-label="Remover ' + esc(x.nome) + '">' + icone("lixo") + "</button></li>").join("") + "</ul>";
          $$("[data-nova]", c).forEach((b) => (b.onclick = () => formConta(null, b.dataset.nova, () => { pintarContas(); n.reagir("pisca"); })));
          $$("[data-tirar]", c).forEach((b) => (b.onclick = () => { dados.contas = dados.contas.filter((x) => x.id !== b.dataset.tirar); salvar(); pintarContas(); }));
        };
        pintarContas();
      }
      $("#titulo").focus({ preventScroll: true });
    }

    $("#volta").onclick = () => { passo--; pintar(); };
    $("#form-boas").onsubmit = (e) => {
      e.preventDefault();
      const erro = (t) => { $("#erro").textContent = t; N.som.tocar("erro"); n.reagir("pensar"); };
      if (passo === 0) {
        dados.nome = $("#nome").value.trim();
        if (!dados.nome) return erro("Escreva um nome ou apelido.");
      } else if (passo === 1) {
        dados.saldo = lerCampo();
      } else if (passo === 2) {
        const r = lerCampo();
        if (r.erro) return erro(r.erro);
        dados.rendas = [r];
      } else {
        dados.configurado = true;
        dados.criadoEm = M.hoje();
        dados.diasVistos = [dados.criadoEm];
        salvar();
        evento("configurou");
        principal();
        N.som.tocar("festa"); N.som.vibrar([20, 60, 30]);
        reagir("festa"); N.confete(70);
        N.aviso("Sua primeira previsão está pronta, " + dados.nome + ".");
        return;
      }
      salvar();
      passo++;
      n.reagir("ok");
      pintar();
    };
    pintar();
  }

  /* ---------- tela principal ---------- */
  function pintarSom() {
    const b = $("#som");
    if (!b) return;
    b.innerHTML = icone(N.som.ligado ? "som" : "mudo");
    b.setAttribute("aria-label", N.som.ligado ? "Som ligado" : "Som desligado");
    b.setAttribute("aria-pressed", String(!!N.som.ligado));
  }

  function principal() {
    hoje = M.hoje();
    valorAnterior = null; ultimoClimaCeu = null;
    raiz.innerHTML =
      '<div class="app">' +
      '<header class="ceu palco" id="palco">' + ESTRELAS + '<span class="chuva-ceu" aria-hidden="true">' + Array.from({ length: 26 }, (_, i) => '<i style="left:' + ((i * 41) % 104) + "%;height:" + (12 + (i * 7) % 14) + "px;animation-delay:-" + ((i * 0.13) % 0.9).toFixed(2) + 's"></i>').join("") + "</span>" +
      '<div class="topo">' + logo() + '<div class="topo-acoes"><button type="button" class="chip-medalhas" id="chip-medalhas" aria-label="Minhas medalhas"></button><button type="button" class="icone-botao" id="som" data-som="nao"></button></div></div>' +
      '<div class="resumo-topo"><div class="saudacao"><p id="ola"></p><p class="clima-nome" id="clima"></p></div><div class="nuvi-palco" id="nuvi"></div></div>' +
      '<div class="leitura" aria-live="polite"><p class="legenda" id="legenda"></p><p class="valor" id="valor"></p><p class="explica" id="explica"></p></div>' +
      '<button type="button" class="saldo" id="saldo"></button>' +
      "</header>" +
      '<main class="folha" id="folha"></main>' +
      '<nav class="barra" aria-label="Partes do Nuvi">' +
      [["hoje", "Hoje"], ["contas", "Contas"], ["gastei", "Gastei"], ["guardar", "Guardar"], ["mais", "Meu Nuvi"]].map(([id, nome], i) =>
        id === "gastei"
          ? '<button type="button" class="gastei" id="gastei" data-som="abrir"><span>' + icone("soma") + "</span>Gastei</button>"
          : '<button type="button" data-aba="' + id + '" data-som="aba" data-som-arg="' + i + '">' + icone(id) + nome + "</button>").join("") +
      "</nav></div>";
    nuvi = vestir(N.nuvem($("#nuvi"), { humor: "feliz", seguir: true, dormir: true, cena: window.innerWidth >= 900, rotulo: "Nuvi, o seu mascote" }));
    $$("[data-aba]").forEach((b) => (b.onclick = () => irPara(b.dataset.aba)));
    $("#chip-medalhas").onclick = () => irPara("mais");
    pintarChip();
    $("#gastei").onclick = folhaGasto;
    $("#saldo").onclick = folhaSaldo;
    $("#som").onclick = () => { N.som.alternar(); pintarSom(); };
    pintarSom();
    verDia();
    irPara(aba);
    // pede ao navegador para não apagar os dados quando faltar espaço
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }

  /* o ritual do dia: na primeira vez que abre no dia, o Nuvi dá bom dia e mostra o caminho até a próxima medalha */
  function verDia() {
    if (!dados.diasVistos.includes(hoje)) {
      dados.diasVistos = dados.diasVistos.concat(hoje).slice(-90);
      salvar();
      const n = M.sequencia(dados.diasVistos, hoje);
      const h = new Date().getHours();
      const oi = (h < 5 ? "Boa madrugada" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite") + ", " + dados.nome + "!";
      setTimeout(() => {
        if (!nuvi) return;
        if ([3, 7, 14, 30, 60].includes(n)) { reagir("festa"); N.aviso(n + " dias seguidos com o Nuvi."); }
        else { reagir("acenar"); nuvi.dizer(oi, 2600); }
        const prox = N.proximaMedalha(conquistas());
        if (prox && n > 1 && ![3, 7, 14, 30, 60].includes(n)) setTimeout(() => N.aviso("Dia " + n + " seguido. Próxima medalha: " + prox.m.nome + "."), 1400);
      }, 700);
    }
  }

  function pintarChip() {
    const b = $("#chip-medalhas");
    if (!b) return;
    const t = minhasMedalhas().size;
    b.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + I.medalha + "</svg><b>" + t + "</b>";
    b.setAttribute("aria-label", t + (t === 1 ? " medalha. Abrir Meu Nuvi" : " medalhas. Abrir Meu Nuvi"));
  }

  /* medalha nova: o Nuvi dança, cai confete e a medalha aparece no meio da tela */
  let filaMedalhas = [], mostrandoMedalha = false;
  function celebrarMedalhas(ids) {
    const c = conquistas() || { medalhas: [], contagens: {} };
    c.medalhas = c.medalhas || [];
    ids.forEach((id) => { if (!c.medalhas.some((m) => m.id === id)) c.medalhas.push({ id, em: hoje }); });
    sessao.conquistas = c; N.guarda.por(K.sessao, Object.assign({}, sessao, { novas: [] }));
    pintarChip();
    filaMedalhas = filaMedalhas.concat(ids.filter((id) => N.medalha(id)));
    if (!mostrandoMedalha) proximaCelebracao();
    atualizarSessao(false).then(() => { pintarChip(); if (aba === "mais" && !$(".fundo-folha")) pintar(); }).catch(() => {});
  }
  function proximaCelebracao() {
    // espera a pessoa terminar o que está fazendo (janela aberta) antes de comemorar
    if ($(".fundo-folha")) { mostrandoMedalha = true; setTimeout(proximaCelebracao, 700); return; }
    const id = filaMedalhas.shift();
    if (!id) { mostrandoMedalha = false; return; }
    mostrandoMedalha = true;
    const m = N.medalha(id), c = conquistas() || {};
    const el = document.createElement("button");
    el.type = "button";
    el.className = "celebra";
    el.setAttribute("aria-label", "Nova medalha: " + m.nome + ". Toque para ver.");
    el.innerHTML = '<span class="celebra-raios" aria-hidden="true"></span>' + N.medalhaHTML(id, true, "nova") +
      '<span class="celebra-texto"><small>Nova medalha!</small><b>' + esc(m.nome) + (id === "fundador" && c.fundador ? " nº " + c.fundador : "") + "</b><span>" + esc(m.como) + "</span></span>";
    document.body.appendChild(el);
    N.som.tocar("medalha"); N.som.vibrar([30, 50, 30, 50, 80]); N.confete(90);
    reagir("festa");
    let fechou = false;
    const fechar = (ir) => {
      if (fechou) return;
      fechou = true;
      el.classList.add("saindo");
      setTimeout(() => { el.remove(); if (ir) { irPara("mais"); folhaMedalha(id); } setTimeout(proximaCelebracao, 300); }, 260);
    };
    el.onclick = () => fechar(true);
    setTimeout(() => fechar(false), 4200);
  }

  function irPara(nova) {
    if (nova !== aba) evento("viu_" + nova);
    aba = nova;
    $$("[data-aba]").forEach((b) => b.setAttribute("aria-current", b.dataset.aba === aba ? "page" : "false"));
    $(".app").dataset.aba = aba;
    pintar();
    window.scrollTo({ top: 0 });
  }

  function pintar() {
    if (!$("#folha")) return;
    pintarCeu();
    ({ hoje: abaHoje, contas: abaContas, guardar: abaGuardar, mais: abaMais }[aba])($("#folha"));
  }

  function contarAte(el, de, para) {
    if (N.quieto || de === null || de === para) { el.textContent = R(para); return; }
    const t0 = performance.now();
    el.dataset.alvo = para;
    const passo = (t) => {
      if (+el.dataset.alvo !== para) return;
      const k = Math.min(1, (t - t0) / 450), s = 1 - Math.pow(1 - k, 3);
      el.textContent = R(Math.round(de + (para - de) * s));
      if (k < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
    setTimeout(() => { if (+el.dataset.alvo === para) el.textContent = R(para); }, 600);
  }

  function pintarCeu() {
    if (!$("#palco")) return;
    const r = M.resumo(dados, hoje);
    document.body.dataset.clima = r.clima;
    $("#ola").textContent = "Olá, " + dados.nome;
    $("#clima").textContent = NOME_CLIMA[r.clima];
    const mostrado = r.clima === "tempestade" ? r.falta : Math.max(0, r.restaHoje);
    contarAte($("#valor"), valorAnterior, mostrado);
    valorAnterior = mostrado;
    let legenda = "Disponível para gastar hoje", explica;
    if (r.clima === "tempestade") {
      legenda = "Falta para pagar as contas";
      explica = "Nesse passo o dinheiro acaba " + quando(r.diaDaFalta) + ".";
    } else {
      if (r.restaHoje < 0) legenda = "Hoje passou " + R(-r.restaHoje) + " do limite";
      explica = r.proxima
        ? "Até o próximo dinheiro, " + quando(r.proxima.data) + " (" + r.dias + (r.dias === 1 ? " dia)" : " dias)")
        : "Olhando os próximos " + r.dias + " dias";
      if (r.reservado > 0 && r.proxima) explica = "Separei " + R(r.reservado) + " para o que vence depois de " + quando(r.proxima.data) + ".";
      if (r.apertoFuturo) explica = "O próximo dinheiro não cobre tudo: vão faltar " + R(r.falta) + " " + quando(r.diaDaFalta) + ".";
      else if (r.clima === "chuva") explica = "No ritmo dos últimos dias, o dinheiro acaba " + quando(r.diaDaFalta) + ".";
    }
    if (r.aguardando && r.clima !== "tempestade") explica = "Sem contar os " + R(r.aguardando) + " que ainda não caíram.";
    $("#legenda").textContent = legenda;
    $("#explica").textContent = explica;
    $("#saldo").innerHTML = "<span>Saldo atual <b>" + R(dados.saldo) + "</b></span><em>Corrigir</em>";
    document.body.dataset.tema = premium() ? dados.tema || "" : "";
    // de madrugada, com céu tranquilo, o Nuvi fica com sono
    nuvi.humor(madrugada() && (r.clima === "sol" || r.clima === "nublado") ? "sono" : N.humorDoCeu[r.clima]);
    if (ultimoClimaCeu && ultimoClimaCeu !== r.clima) {
      const ordem = ["tempestade", "chuva", "nublado", "sol"], melhor = ordem.indexOf(r.clima) > ordem.indexOf(ultimoClimaCeu);
      if (r.clima === "tempestade") nuvi.acao("tremer", 1200); else if (melhor) { nuvi.pular(); if (r.clima === "sol") nuvi.efeito("brilhos"); }
    }
    ultimoClimaCeu = r.clima;
  }

  /* ---------- aba Hoje ---------- */
  function abaHoje(f) {
    const r = M.resumo(dados, hoje);
    const aReceber = M.paraConfirmar(dados, hoje);
    const confirmar = aReceber.find((o) => dados.vistos["adiado_" + o.rendaId + o.data] !== hoje);
    const esperando = confirmar ? null : aReceber.find((o) => M.adiada(dados, o, hoje));
    const pedirCopia = dados.diasVistos.length >= 6 && (!dados.vistos.copia || M.entre(dados.vistos.copia, hoje) >= 21);
    let h = "";
    if (esperando) {
      h += '<section class="bloco chamada"><h3>Esperando: ' + esc(esperando.nome) + ' de hoje</h3><button type="button" class="botao mini" id="agora-caiu">Agora caiu</button></section>';
    }
    if (confirmar) {
      h += '<section class="bloco chamada"><h3>' + esc(confirmar.nome) + " de " + quando(confirmar.data) + " caiu?</h3><p>Confirme para a previsão ficar certa.</p>" +
        '<div class="dupla"><button type="button" class="botao mini" id="caiu">Caiu</button><button type="button" class="botao mini claro" id="nao-caiu">Ainda não</button></div></section>';
    }
    if (sessao.recado && dados.vistos.recado !== sessao.recado) {
      h += '<section class="bloco recado"><h3>Aviso do Nuvi</h3><p>' + esc(sessao.recado) + '</p><button type="button" class="elo" id="li-recado">Entendi</button></section>';
    }
    if (premium() && diasDePremium() <= 5 && dados.vistos.vencendo !== sessao.premium_ate) {
      h += '<section class="bloco vitrine-premium"><h3>Seu Premium vence ' + (diasDePremium() <= 1 ? "em menos de 1 dia" : "em " + diasDePremium() + " dias") + '</h3><p>Vale até ' + dataFim() + '. Renove pelo WhatsApp se quiser continuar.</p><div class="dupla"><button type="button" class="botao mini" id="renovar">Renovar</button><button type="button" class="elo" id="renovar-depois">Depois</button></div></section>';
    } else if (venceu() && dados.vistos.vencido !== sessao.premium_ate) {
      h += '<section class="bloco vitrine-premium"><h3>Seu Premium venceu em ' + dataFim() + '</h3><p>Seus dados continuam guardados neste aparelho.</p><div class="dupla"><button type="button" class="botao mini" id="renovar">Renovar</button><button type="button" class="elo" id="renovar-depois">Agora não</button></div></section>';
    } else if (sessao.premium_liberado && !premium() && !venceu() && !dados.vistos.premium) {
      h += '<section class="bloco vitrine-premium"><h3>Nuvi Premium disponível</h3><p>Veja 6 meses à frente, simule parcelas e monte seu plano de dívidas.</p><button type="button" class="botao mini" id="ver-premium">Conhecer</button></section>';
    }
    h += '<section class="bloco"><div class="titulo-linha"><h2>Próximos dias</h2>' +
      (premium() ? '<div class="troca"><button type="button" data-h="30" aria-pressed="' + (horizonte === 30) + '">30 dias</button><button type="button" data-h="180" aria-pressed="' + (horizonte === 180) + '">6 meses</button></div>' : "") +
      '</div><p class="suave">Arraste no gráfico para ver cada dia.</p>' +
      '<div class="grafico" id="grafico" tabindex="0" role="slider" aria-label="Previsão de saldo por dia. Use as setas." aria-valuemin="0"></div>' +
      '<p class="detalhe" id="detalhe"></p>' +
      '<div class="legendas"><span class="l-entra">entra dinheiro</span><span class="l-vence">vence conta</span><button type="button" class="elo" id="em-lista">ver em lista</button></div></section>';

    h += '<div class="dupla acoes"><button type="button" class="botao escuro" id="comprar">Posso comprar?</button>' +
      '<button type="button" class="botao claro" id="sem-gasto" data-som="nao"' + (r.gastoHoje || dados.vistos.semGasto === hoje ? " disabled" : "") + ">" +
      (dados.vistos.semGasto === hoje ? "Dia sem gasto ✓" : "Hoje não gastei") + "</button></div>";

    const proximas = M.pendentes(dados, M.mais(hoje, 45)).slice(0, 4);
    h += '<section class="bloco"><h2>Próximas contas</h2>' + (proximas.length ? listaContas(proximas) : '<p class="vazio">Nenhuma conta à vista. Adicione na aba Contas.</p>') + "</section>";

    const doDia = dados.gastos.filter((g) => g.data === hoje).slice().reverse();
    h += '<section class="bloco"><h2>Gastos de hoje</h2>' + (doDia.length
      ? '<ul class="lista">' + doDia.map((g) => "<li><div><b>" + esc(g.cat) + "</b></div><span>" + R(g.valor) + '</span><button type="button" class="redondo" data-apagar="' + g.id + '" aria-label="Apagar gasto de ' + R(g.valor) + '">' + icone("lixo") + "</button></li>").join("") + "</ul>"
      : '<p class="vazio">Nada anotado. Toque em Gastei quando gastar.</p>') + "</section>";

    const seq = M.sequencia(dados.diasVistos, hoje);
    const prox = N.proximaMedalha(conquistas());
    h += '<section class="bloco ritual"><div class="titulo-linha"><h2><span class="chama" aria-hidden="true"></span>' + seq + (seq === 1 ? " dia" : " dias") + ' de acompanhamento</h2>' +
      '<button type="button" class="elo" id="ver-medalhas">' + minhasMedalhas().size + " de " + N.MEDALHAS.length + " medalhas</button></div>" +
      (prox ? '<div class="proxima">' + N.medalhaHTML(prox.m.id, false, "mini") + '<div><b>Próxima: ' + esc(prox.m.nome) + "</b><small>" + esc(prox.m.como) + '</small><div class="progresso fino" aria-hidden="true"><i style="width:' + Math.round(prox.frac * 100) + '%"></i></div></div></div>' : "") +
      '<div class="semana">' +
      Array.from({ length: 7 }, (_, i) => {
        const d = M.mais(hoje, i - 6), viu = dados.diasVistos.includes(d);
        return '<span class="' + (viu ? "viu" : "") + '"><i></i>' + SEM[M.data(d).getDay()] + "</span>";
      }).join("") + '</div><p class="suave">Esqueceu um dia? Tudo bem, a contagem continua.</p></section>';

    if (pedirCopia) {
      h += '<section class="bloco"><h3>Guarde uma cópia</h3><p>Seus números moram só neste aparelho. Se o navegador for limpo, eles somem.</p><div class="dupla"><button type="button" class="botao mini" id="copia-ja">Fazer cópia</button><button type="button" class="elo" id="copia-depois">Depois</button></div></section>';
    }
    if (sessao.link_grupo && !dados.vistos.grupo) {
      h += '<section class="bloco"><h3>Grupo do Nuvi</h3><p>Dicas curtas e enquetes para decidir o que vem depois.</p><div class="dupla"><a class="botao mini" id="grupo" target="_blank" rel="noopener" href="' + esc(sessao.link_grupo) + '">Entrar no grupo</a><button type="button" class="elo" id="sem-grupo">Agora não</button></div></section>';
    }
    f.innerHTML = h;

    grafico($("#grafico"));
    $("#ver-medalhas").onclick = () => irPara("mais");
    $$("[data-h]", f).forEach((b) => (b.onclick = () => { horizonte = +b.dataset.h; pintar(); }));
    $("#em-lista").onclick = folhaLista;
    $("#comprar").onclick = folhaComprar;
    $("#sem-gasto").onclick = () => {
      dados.vistos.semGasto = hoje; salvar(); evento("sem_gasto");
      N.som.tocar("festa"); pintar(); reagir("festa");
    };
    ligarContas(f);
    $$("[data-apagar]", f).forEach((b) => (b.onclick = () => {
      const g = dados.gastos.find((x) => x.id === b.dataset.apagar);
      dados.gastos = dados.gastos.filter((x) => x !== g); dados.saldo += g.valor; salvar(); pintar(); reagir("tristeza");
    }));
    if (esperando) $("#agora-caiu").onclick = () => folhaReceber(esperando);
    if (pedirCopia) {
      $("#copia-ja").onclick = () => { fazerCopia(); pintar(); };
      $("#copia-depois").onclick = () => { dados.vistos.copia = hoje; salvar(); pintar(); };
    }
    if (confirmar) {
      $("#caiu").onclick = () => folhaReceber(confirmar);
      $("#nao-caiu").onclick = () => { dados.vistos["adiado_" + confirmar.rendaId + confirmar.data] = hoje; salvar(); pintar(); };
    }
    if ($("#li-recado")) $("#li-recado").onclick = () => { dados.vistos.recado = sessao.recado; salvar(); pintar(); };
    if ($("#ver-premium")) $("#ver-premium").onclick = () => { dados.vistos.premium = true; salvar(); folhaPremium(); pintar(); };
    if ($("#renovar")) $("#renovar").onclick = folhaPremium;
    if ($("#renovar-depois")) $("#renovar-depois").onclick = () => { dados.vistos[premium() ? "vencendo" : "vencido"] = sessao.premium_ate; salvar(); pintar(); };
    if ($("#grupo")) $("#grupo").onclick = () => { evento("clicou_grupo"); dados.vistos.grupo = true; salvar(); };
    if ($("#sem-grupo")) $("#sem-grupo").onclick = () => { dados.vistos.grupo = true; salvar(); pintar(); };
  }

  /* gráfico que se arrasta: o céu lá em cima acompanha o dedo */
  function grafico(el) {
    const dias = premium() ? horizonte : 30;
    const ritmo = M.resumo(dados, hoje).media || 0;
    const p = M.projecao(dados, hoje, dias, { ritmo });
    const porDia = M.resumo(dados, hoje).porDia;
    const L = Math.max(260, el.clientWidth), A = 150, mx = 8, topo = 14, base = A - 22;
    const max = Math.max(...p.map((x) => x.saldo), 100), min = Math.min(...p.map((x) => x.saldo), 0);
    const X = (i) => mx + (i * (L - mx * 2)) / (p.length - 1);
    const Y = (v) => topo + ((max - v) * (base - topo)) / (max - min || 1);
    const linha = p.map((x, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(x.saldo).toFixed(1)).join("");
    const area = linha + "L" + X(p.length - 1) + " " + Y(0) + "L" + X(0) + " " + Y(0) + "Z";
    const marcas = p.map((x, i) =>
      (x.entrada ? '<circle class="m-entra" cx="' + X(i) + '" cy="' + Y(x.saldo) + '" r="4.5"/>' : "") +
      (x.saida && dias <= 31 ? '<circle class="m-vence" cx="' + X(i) + '" cy="' + Y(x.saldo) + '" r="4"/>' : "")).join("");
    const rotulos = [0, Math.floor((p.length - 1) / 2), p.length - 1].map((i, k) =>
      '<text x="' + X(i) + '" y="' + (A - 5) + '" text-anchor="' + ["start", "middle", "end"][k] + '">' + (i === 0 ? "hoje" : diaCurto(p[i].data)) + "</text>").join("");
    el.innerHTML =
      '<svg width="' + L + '" height="' + A + '" viewBox="0 0 ' + L + " " + A + '" aria-hidden="true">' +
      '<defs><clipPath id="acima"><rect x="0" y="0" width="' + L + '" height="' + Y(0) + '"/></clipPath><clipPath id="abaixo"><rect x="0" y="' + Y(0) + '" width="' + L + '" height="' + A + '"/></clipPath></defs>' +
      '<path class="g-area" d="' + area + '" clip-path="url(#acima)"/><path class="g-area neg" d="' + area + '" clip-path="url(#abaixo)"/>' +
      '<line class="g-zero" x1="0" x2="' + L + '" y1="' + Y(0) + '" y2="' + Y(0) + '"/>' +
      '<path class="g-linha" d="' + linha + '"/>' + marcas + rotulos +
      '<text class="g-escala" x="' + mx + '" y="10">' + R(max).replace(",00", "") + "</text>" +
      '<g class="g-mira" hidden><line y1="' + topo + '" y2="' + base + '"/><circle r="7"/></g></svg>';
    el.setAttribute("aria-valuemax", p.length - 1);
    const detalhe = $("#detalhe"), mira = $(".g-mira", el);
    const padrao = ritmo ? "Já contando seu ritmo de " + R(ritmo) + " por dia." : "Mostra contas e entradas, sem contar gastos do dia a dia.";
    detalhe.textContent = padrao;
    let atual = 0, volta = null, ultimoClima = null, contou = false;

    function marcar(i) {
      atual = Math.max(0, Math.min(p.length - 1, i));
      const x = p[atual], clima = M.climaDoPonto(x.saldo, porDia);
      mira.removeAttribute("hidden");
      $("line", mira).setAttribute("x1", X(atual)); $("line", mira).setAttribute("x2", X(atual));
      $("circle", mira).setAttribute("cx", X(atual)); $("circle", mira).setAttribute("cy", Y(x.saldo));
      document.body.dataset.clima = clima;
      $("#clima").textContent = NOME_CLIMA[clima];
      $("#valor").dataset.alvo = "x"; $("#valor").textContent = R(x.saldo); valorAnterior = x.saldo;
      $("#legenda").textContent = "Saldo previsto para " + quando(x.data);
      $("#explica").textContent = [x.entrada ? "Entram " + R(x.entrada) : "", x.contas.length ? "Vence: " + x.contas.slice(0, 3).join(", ") : ""].filter(Boolean).join(" · ") || "Dia sem movimento";
      detalhe.textContent = quando(x.data) + ": " + R(x.saldo);
      el.setAttribute("aria-valuenow", atual); el.setAttribute("aria-valuetext", quando(x.data) + ", " + R(x.saldo));
      nuvi.humor(N.humorDoCeu[clima]);
      if (clima !== ultimoClima && ultimoClima) { nuvi.pular(); N.som.vibrar(18); }
      ultimoClima = clima;
      N.som.tocar("arrasto", atual % 40);
      if (!contou) { contou = true; evento("arrastou_previsao"); }
    }
    function soltar() {
      clearTimeout(volta);
      volta = setTimeout(() => {
        if (!el.isConnected) return;
        mira.setAttribute("hidden", ""); ultimoClima = null; detalhe.textContent = padrao; valorAnterior = null; pintarCeu();
      }, 2200);
    }
    const indice = (e) => Math.round(((e.clientX - el.getBoundingClientRect().left - mx) / (L - mx * 2)) * (p.length - 1));
    let apertado = false;
    el.onpointerdown = (e) => { apertado = true; clearTimeout(volta); el.setPointerCapture(e.pointerId); marcar(indice(e)); };
    el.onpointermove = (e) => {
      if (!apertado) return;
      clearTimeout(volta);
      const i = Math.max(0, Math.min(p.length - 1, indice(e)));
      if (i !== atual) marcar(i);
    };
    el.onpointerup = el.onpointercancel = () => { apertado = false; soltar(); };
    el.onkeydown = (e) => {
      const passo = { ArrowLeft: -1, ArrowRight: 1, Home: -999, End: 999 }[e.key];
      if (passo) { e.preventDefault(); clearTimeout(volta); marcar(atual + passo); soltar(); }
    };
  }

  function folhaLista() {
    const dias = premium() ? horizonte : 30;
    const p = M.projecao(dados, hoje, dias, { ritmo: M.resumo(dados, hoje).media || 0 }).filter((x, i) => i === 0 || x.entrada || x.saida || i === dias - 1);
    N.folha.abrir("Previsão em lista", '<ul class="lista">' + p.map((x) =>
      "<li><div><b>" + quando(x.data) + "</b><small>" + esc([x.entrada ? "entra " + R(x.entrada) : "", x.contas.join(", ")].filter(Boolean).join(" · ") || "saldo do dia") + "</small></div><span" + (x.saldo < 0 ? ' class="negativo"' : "") + ">" + R(x.saldo) + "</span></li>").join("") + "</ul>");
  }

  /* ---------- contas ---------- */
  function listaContas(itens) {
    return '<ul class="lista">' + itens.map((o) => {
      const atrasada = o.data < hoje;
      return '<li class="' + (atrasada ? "atrasada" : "") + '"><button type="button" class="marcar" data-pagar="' + o.contaId + "|" + o.data + '" aria-label="Marcar ' + esc(o.nome) + ' como paga" data-som="nao">' + icone("ok") + "</button>" +
        "<div><b>" + esc(o.nome) + (o.parcela ? " " + o.parcela + "/" + o.total : "") + "</b><small>" + (atrasada ? "atrasada, venceu " : "vence ") + quando(o.data) + "</small></div><span>" + R(o.valor) + "</span></li>";
    }).join("") + "</ul>";
  }

  function ligarContas(f) {
    $$("[data-pagar]", f).forEach((b) => (b.onclick = () => {
      const [id, data] = b.dataset.pagar.split("|");
      const c = dados.contas.find((x) => x.id === id);
      if (!c || c.pagas.includes(data)) return;
      b.closest("li").classList.add("paga");
      N.som.tocar("sucesso"); N.som.vibrar([12, 30, 24]); reagir("ok"); if (nuvi) nuvi.efeito("brilhos");
      c.pagas.push(data); dados.saldo -= c.valor; salvar(); evento("conta_paga");
      if (data >= hoje) evento("conta_em_dia");
      setTimeout(() => {
        pintar();
        N.aviso(c.nome + " marcada como paga.", [
          { rotulo: "Desfazer", fazer: () => { c.pagas = c.pagas.filter((d) => d !== data); dados.saldo += c.valor; salvar(); pintar(); } },
          // pagou antes e já tinha corrigido o saldo: não descontar de novo
          { rotulo: "Já estava no saldo", fazer: () => { dados.saldo += c.valor; salvar(); pintar(); N.aviso("Certo. Marcada como paga, sem descontar."); } }
        ]);
      }, 420);
    }));
  }

  function abaContas(f) {
    const r = M.resumo(dados, hoje);
    const todas = M.pendentes(dados, M.mais(hoje, 45));
    const grupos = [
      ["Atrasadas", todas.filter((o) => o.data < hoje)],
      [r.proxima ? "Antes do próximo dinheiro" : "Nos próximos dias", todas.filter((o) => o.data >= hoje && o.data <= r.fim)],
      ["Depois", todas.filter((o) => o.data > r.fim && o.data >= hoje)]
    ].filter((g) => g[1].length);
    let h = '<button type="button" class="botao largo" id="nova-conta">Adicionar conta</button>';
    h += grupos.length ? grupos.map(([nome, itens]) => '<section class="bloco"><div class="titulo-linha"><h2>' + nome + "</h2><b>" + R(itens.reduce((s, o) => s + o.valor, 0)) + "</b></div>" + listaContas(itens) + "</section>").join("")
      : '<p class="vazio">Sem contas nos próximos 45 dias. Adicione a primeira.</p>';
    if (dados.contas.length) {
      h += '<section class="bloco"><h2>Cadastradas</h2><ul class="lista">' + dados.contas.map((c) =>
        '<li><div><b>' + esc(c.nome) + "</b><small>" + (c.tipo === "mensal" ? "todo dia " + c.dia : c.tipo === "parcelada" ? Math.min(c.total, (c.jaPagas || 0) + c.pagas.length) + " de " + c.total + " pagas, dia " + c.dia : "uma vez, " + diaCurto(c.inicio)) + "</small></div><span>" + R(c.valor) + '</span><button type="button" class="redondo" data-editar="' + c.id + '" aria-label="Editar ' + esc(c.nome) + '">' + icone("seta") + "</button></li>").join("") + "</ul></section>";
    }
    const renda = dados.rendas[0];
    h += '<section class="bloco"><h2>Dinheiro que entra</h2><ul class="lista"><li><div><b>' + esc(renda ? renda.nome : "Nada cadastrado") + "</b><small>" + descreverRenda(renda) + "</small></div><span>" + (renda && renda.valor ? R(renda.valor) : "") + '</span><button type="button" class="redondo" id="editar-renda" aria-label="Editar entrada de dinheiro">' + icone("seta") + "</button></li></ul></section>";
    f.innerHTML = h;
    $("#nova-conta").onclick = () => formConta(null, "", pintar);
    $$("[data-editar]", f).forEach((b) => (b.onclick = () => formConta(dados.contas.find((c) => c.id === b.dataset.editar), "", pintar)));
    $("#editar-renda").onclick = folhaRenda;
    ligarContas(f);
  }

  function formConta(conta, sugestao, depois) {
    let tipo = conta ? conta.tipo : sugestao === "Parcela" ? "parcelada" : "mensal";
    const nome = conta ? conta.nome : ["Outra", "Parcela"].includes(sugestao) ? "" : sugestao;
    const proximo = conta ? M.proximoVencimento(conta) || conta.inicio : M.mais(hoje, 5);
    const jaPagas = conta && conta.tipo === "parcelada" ? Math.min(conta.total, (conta.jaPagas || 0) + conta.pagas.length) : 0;
    N.folha.abrir(conta ? "Editar conta" : "Nova conta",
      '<form id="form-conta" class="grade" novalidate>' +
      '<label class="campo"><span>Nome</span><input class="entrada" id="c-nome" maxlength="30" value="' + esc(nome) + '" placeholder="Ex.: Luz"></label>' +
      '<label class="campo"><span>' + (tipo === "parcelada" ? "Valor de cada parcela" : "Valor (pode ser aproximado)") + '</span><input class="entrada" id="c-valor" placeholder="R$ 0,00"></label>' +
      '<div class="opcoes" role="group" aria-label="Repetição">' + [["mensal", "Todo mês"], ["parcelada", "Parcelada"], ["unica", "Só uma vez"]].map(([v, t]) => '<button type="button" class="opcao" data-tipo="' + v + '" aria-pressed="' + (v === tipo) + '">' + t + "</button>").join("") + "</div>" +
      '<label class="campo"><span>Próximo vencimento</span><input class="entrada" type="date" id="c-data" value="' + proximo + '"></label>' +
      '<div class="dupla" id="parcelas"><label class="campo"><span>Total de parcelas</span><input class="entrada" id="c-total" inputmode="numeric" value="' + (conta && conta.total ? conta.total : "") + '"></label>' +
      '<label class="campo"><span>Já pagas</span><input class="entrada" id="c-ja" inputmode="numeric" value="' + jaPagas + '"></label></div>' +
      '<p class="erro-campo" id="c-erro" role="alert"></p><button class="botao largo" type="submit" data-som="nao">Salvar conta</button>' +
      (conta ? '<button type="button" class="elo perigo" id="c-apagar">Apagar esta conta</button>' : "") + "</form>",
      (m) => {
        const valor = N.campoDinheiro($("#c-valor", m), conta ? conta.valor : 0);
        const pintarTipo = () => { $("#parcelas", m).hidden = tipo !== "parcelada"; $$("[data-tipo]", m).forEach((b) => b.setAttribute("aria-pressed", b.dataset.tipo === tipo)); };
        $$("[data-tipo]", m).forEach((b) => (b.onclick = () => { tipo = b.dataset.tipo; pintarTipo(); }));
        pintarTipo();
        $("#form-conta", m).onsubmit = (e) => {
          e.preventDefault();
          const falha = (t) => { $("#c-erro", m).textContent = t; N.som.tocar("erro"); };
          const n = $("#c-nome", m).value.trim(), data = $("#c-data", m).value;
          const total = parseInt($("#c-total", m).value, 10) || 0, ja = parseInt($("#c-ja", m).value, 10) || 0;
          if (!n) return falha("Dê um nome para a conta.");
          if (!valor()) return falha("Informe o valor.");
          if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return falha("Escolha o próximo vencimento.");
          if (tipo === "parcelada" && (total < 1 || total > 420 || ja >= total)) return falha("Confira o total de parcelas e quantas já pagou.");
          // quem não mexeu na data mantém o dia original (dia 31 continua 31 depois de fevereiro)
          const dia = conta && data === proximo ? conta.dia : M.data(data).getDate();
          let pagas = conta ? conta.pagas : [];
          if (tipo === "parcelada") pagas = [];                                   // o total já pago está em "Já pagas"
          else if (conta && (tipo !== "unica" || data !== conta.inicio)) pagas = pagas.filter((d) => tipo === "mensal" && d >= data);
          const nova = Object.assign(conta || { id: N.id() }, { nome: n, valor: valor(), tipo, inicio: data, dia, pagas, total: tipo === "parcelada" ? total : 0, jaPagas: tipo === "parcelada" ? ja : 0 });
          if (!conta) { dados.contas.push(nova); evento("conta_nova"); }
          salvar(); N.som.tocar("sucesso"); N.folha.fechar(); depois();
        };
        if (conta) $("#c-apagar", m).onclick = () => { dados.contas = dados.contas.filter((c) => c !== conta); salvar(); N.folha.fechar(); depois(); reagir("tristeza"); N.aviso("Conta apagada", { rotulo: "Desfazer", fazer: () => { dados.contas.push(conta); salvar(); pintar(); } }); };
      });
  }

  /* ---------- entradas de dinheiro ---------- */
  function descreverRenda(r) {
    if (!r || r.freq === "varia") return "valor varia: o Nuvi olha 15 dias à frente";
    if (r.freq === "semanal") return "toda semana, " + SEM[r.semana];
    if (r.freq === "quinzenal") return "dias " + r.dia + " e " + r.dia2;
    return "todo mês, dia " + r.dia;
  }

  function camposRenda(r, freq) {
    return '<div class="opcoes" role="group" aria-label="Frequência">' + [["mensal", "Todo mês"], ["quinzenal", "De 15 em 15"], ["semanal", "Toda semana"], ["varia", "Varia"]].map(([v, t]) => '<button type="button" class="opcao" data-freq="' + v + '" aria-pressed="' + (v === freq) + '">' + t + "</button>").join("") + "</div>" +
      '<div id="r-fixo" class="grade"><label class="campo"><span id="r-rotulo">Quanto entra</span><input class="entrada" id="r-valor" placeholder="R$ 0,00"></label>' +
      '<div class="dupla"><label class="campo" id="r-c-dia"><span>Dia do mês</span><input class="entrada" id="r-dia" inputmode="numeric" maxlength="2" value="' + (r.dia || 5) + '"></label>' +
      '<label class="campo" id="r-c-dia2"><span>Segundo dia</span><input class="entrada" id="r-dia2" inputmode="numeric" maxlength="2" value="' + (r.dia2 || 20) + '"></label>' +
      '<label class="campo" id="r-c-semana"><span>Dia da semana</span><select class="entrada" id="r-semana">' + SEM.map((s, i) => '<option value="' + i + '"' + (i === (r.semana ?? 5) ? " selected" : "") + ">" + s + "</option>").join("") + "</select></label></div></div>" +
      '<p class="suave" id="r-varia">Sem problema. Quando entrar dinheiro, é só tocar em "corrigir" no saldo.</p>';
  }

  function ligarRenda(c, aoMudar) {
    const r = dados.rendas[0] || {};
    let freq = ($('[data-freq][aria-pressed="true"]', c) || {}).dataset.freq;
    const valor = N.campoDinheiro($("#r-valor", c), r.valor || 0);
    const pintarFreq = () => {
      $$("[data-freq]", c).forEach((b) => b.setAttribute("aria-pressed", b.dataset.freq === freq));
      $("#r-fixo", c).hidden = freq === "varia";
      $("#r-varia", c).hidden = freq !== "varia";
      $("#r-c-dia", c).hidden = !(freq === "mensal" || freq === "quinzenal");
      $("#r-c-dia2", c).hidden = freq !== "quinzenal";
      $("#r-c-semana", c).hidden = freq !== "semanal";
      $("#r-rotulo", c).textContent = freq === "mensal" ? "Quanto entra por mês" : "Quanto entra de cada vez";
    };
    $$("[data-freq]", c).forEach((b) => (b.onclick = () => { freq = b.dataset.freq; aoMudar && aoMudar(freq); pintarFreq(); }));
    pintarFreq();
    return () => {
      const dia = parseInt($("#r-dia", c).value, 10), dia2 = parseInt($("#r-dia2", c).value, 10);
      if (freq !== "varia") {
        if (!valor()) return { erro: "Informe quanto entra, ou escolha Varia." };
        if (freq !== "semanal" && !(dia >= 1 && dia <= 31)) return { erro: "O dia do mês vai de 1 a 31." };
        if (freq === "quinzenal" && !(dia2 >= 1 && dia2 <= 31 && dia2 !== dia)) return { erro: "Informe um segundo dia diferente." };
      }
      return { id: r.id || N.id(), nome: "Salário", freq, valor: freq === "varia" ? 0 : valor(), dia: dia || 5, dia2: dia2 || 20, semana: +$("#r-semana", c).value, resolvidas: r.resolvidas || [] };
    };
  }

  function folhaRenda() {
    const r = dados.rendas[0] || {};
    N.folha.abrir("Dinheiro que entra", camposRenda(r, r.freq || "mensal") + '<p class="erro-campo" id="r-erro" role="alert"></p><button type="button" class="botao largo" id="r-salvar" data-som="nao">Salvar</button>', (m) => {
      const ler = ligarRenda(m);
      $("#r-salvar", m).onclick = () => {
        const nova = ler();
        if (nova.erro) { $("#r-erro", m).textContent = nova.erro; N.som.tocar("erro"); return; }
        dados.rendas = [nova]; salvar(); N.som.tocar("sucesso"); N.folha.fechar(); pintar();
      };
    });
  }

  function folhaReceber(o) {
    N.folha.abrir("Dinheiro caiu", '<p>Quanto entrou de verdade?</p><input class="entrada grande" id="rec" aria-label="Valor que entrou"><button type="button" class="botao largo" id="rec-ok" data-som="nao">Somar ao saldo</button><button type="button" class="elo" id="rec-ja">Meu saldo já tem esse dinheiro</button>', (m) => {
      const v = N.campoDinheiro($("#rec", m), o.valor);
      const confirmar = (somar) => {
        resolverRenda(o);
        dados.saldo += somar; salvar(); evento("renda_confirmada");
        N.folha.fechar(); N.som.tocar("festa"); pintar(); reagir("dinheiro");
        if (somar > 0) { N.confete(40); if (nuvi) nuvi.dizer("Caiu! Oba!", 2000); }
      };
      $("#rec-ok", m).onclick = () => confirmar(v());
      $("#rec-ja", m).onclick = () => confirmar(0);
    });
  }

  function resolverRenda(o) {
    const r = dados.rendas.find((x) => x.id === o.rendaId);
    if (r) r.resolvidas = (r.resolvidas || []).concat(o.data).slice(-40);
  }

  /* ---------- gasto: teclado de pingos ---------- */
  function folhaGasto() {
    let c = 0, cat = CATS[0];
    N.folha.abrir("Gastei",
      '<p class="visor" id="visor" aria-live="polite">R$ 0,00</p>' +
      '<div class="opcoes">' + CATS.map((x, i) => '<button type="button" class="opcao" data-cat="' + x + '" aria-pressed="' + (i === 0) + '">' + x + "</button>").join("") + "</div>" +
      '<div class="teclado">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, "00", 0, "⌫"].map((t) => '<button type="button" data-t="' + t + '" data-som="nao"' + (t === "⌫" ? ' aria-label="Apagar último número"' : "") + ">" + t + "</button>").join("") + "</div>" +
      '<button type="button" class="botao largo" id="anotar" data-som="nao" disabled>Anotar gasto</button>',
      (m) => {
        const mostrar = () => { $("#visor", m).textContent = R(c); $("#anotar", m).disabled = !c; };
        const teclar = (t) => {
          if (t === "⌫") { c = Math.floor(c / 10); N.som.tocar("apagar"); }
          else { const novo = parseInt(String(c) + t, 10); if (novo < 1e9) c = novo; N.som.tocar("tecla", t === "00" ? 0 : +t); }
          N.som.vibrar(6); mostrar();
        };
        $$("[data-t]", m).forEach((b) => (b.onclick = () => teclar(b.dataset.t)));
        $$("[data-cat]", m).forEach((b) => (b.onclick = () => { cat = b.dataset.cat; $$("[data-cat]", m).forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
        const anotar = () => {
          if (!c) return;
          const antes = M.resumo(dados, hoje).restaHoje;
          const g = { id: N.id(), valor: c, cat, data: hoje };
          dados.gastos.push(g); dados.gastos = dados.gastos.slice(-1500);
          dados.saldo -= c; delete dados.vistos.semGasto; salvar(); evento("gasto_novo");
          N.folha.fechar(); N.som.tocar("gota"); N.som.vibrar(30); pintar(); chover();
          const r = M.resumo(dados, hoje);
          // gasto pequeno: piscadinha; grande: susto; saldo no vermelho: choro
          if (dados.saldo < 0) reagir("choro");
          else if (r.restaHoje < 0 || c >= Math.max(antes, 1) * 0.5) { reagir("susto"); if (nuvi) nuvi.efeito("exclamacao"); }
          else reagir("pisca");
          N.aviso(r.restaHoje >= 0 ? "Anotado. Ainda dá " + R(r.restaHoje) + " hoje." : "Anotado. Hoje passou do limite.", { rotulo: "Desfazer", fazer: () => { dados.gastos = dados.gastos.filter((x) => x.id !== g.id); dados.saldo += g.valor; salvar(); pintar(); } });
        };
        $("#anotar", m).onclick = anotar;
        m.closest(".janela").addEventListener("keydown", (e) => {
          if (/^\d$/.test(e.key)) teclar(e.key);
          else if (e.key === "Backspace") teclar("⌫");
          else if (e.key === "Enter" && e.target.tagName !== "BUTTON") anotar();
        });
      });
  }

  function chover() {
    if (N.quieto || !$("#palco")) return;
    const d = document.createElement("div");
    d.className = "chuvisco";
    d.innerHTML = Array.from({ length: 14 }, (_, i) => '<i style="left:' + (6 + i * 6.6) + "%;animation-delay:" + ((i * 37) % 300) + 'ms"></i>').join("");
    $("#palco").appendChild(d);
    setTimeout(() => d.remove(), 1400);
  }

  function marcaVermelho(id, marcado) {
    return '<label class="marca"><input type="checkbox" id="' + id + '"' + (marcado ? " checked" : "") + '> Estou no vermelho (saldo negativo)</label>';
  }

  function folhaSaldo() {
    const guardado = dados.metas.reduce((s, g) => s + g.guardado, 0);
    const contas = M.pendentes(dados, M.mais(hoje, 7)).slice(0, 8);
    const rendas = M.paraConfirmar(dados, hoje);
    const marca = (tipo, i, texto) => '<label class="marca"><input type="checkbox" data-' + tipo + '="' + i + '"> ' + texto + "</label>";
    const jaConta = contas.length || rendas.length
      ? '<fieldset class="ja"><legend>Esse valor já conta com algo daqui?</legend>' +
        contas.map((o, i) => marca("ja-conta", i, "Já paguei " + esc(o.nome) + " (" + R(o.valor) + ", " + quando(o.data) + ")")).join("") +
        rendas.map((o, i) => marca("ja-renda", i, "Já recebi " + esc(o.nome) + " de " + quando(o.data))).join("") + "</fieldset>"
      : "";
    N.folha.abrir("Corrigir saldo",
      "<p>Quanto você tem agora, somando conta e carteira" + (guardado ? ", <b>sem contar os " + R(guardado) + " dos guarda-chuvas</b>" : "") + "?</p>" +
      '<input class="entrada grande" id="s-v" aria-label="Saldo atual" placeholder="R$ 0,00">' + marcaVermelho("s-neg", dados.saldo < 0) + jaConta +
      '<button type="button" class="botao largo" id="s-ok" data-som="nao">Salvar saldo</button><p class="suave">Use quando não quiser anotar gasto por gasto.</p>', (m) => {
      const v = N.campoDinheiro($("#s-v", m), Math.abs(dados.saldo));
      $("#s-ok", m).onclick = () => {
        const antesSaldo = dados.saldo;
        dados.saldo = $("#s-neg", m).checked ? -v() : v();
        // o que foi marcado já está no valor digitado: só registra, sem somar nem descontar
        $$("[data-ja-conta]", m).filter((x) => x.checked).forEach((x) => {
          const o = contas[+x.dataset.jaConta], c = dados.contas.find((y) => y.id === o.contaId);
          if (c && !c.pagas.includes(o.data)) { c.pagas.push(o.data); evento("conta_paga"); }
        });
        $$("[data-ja-renda]", m).filter((x) => x.checked).forEach((x) => resolverRenda(rendas[+x.dataset.jaRenda]));
        const subiu = dados.saldo >= antesSaldo;
        salvar(); evento("saldo_conferido"); N.folha.fechar(); N.som.tocar("sucesso"); pintar(); reagir(dados.saldo < 0 ? "choro" : subiu ? "ok" : "pensar");
      };
    });
  }

  /* ---------- posso comprar? ---------- */
  function folhaComprar() {
    let parcelas = 1;
    N.folha.abrir("Posso comprar?",
      '<label class="campo"><span>Quanto custa</span><input class="entrada grande" id="p-v" placeholder="R$ 0,00"></label>' +
      (premium() ? '<label class="campo"><span>Em quantas vezes</span><select class="entrada" id="p-n">' + [1, 2, 3, 4, 5, 6, 8, 10, 12, 18, 24].map((n) => '<option value="' + n + '">' + (n === 1 ? "À vista" : n + " vezes") + "</option>").join("") + "</select></label>"
        : temPremium() ? '<button type="button" class="elo" id="p-premium">Simular parcelado é do Premium</button>' : "") +
      '<button type="button" class="botao largo" id="p-ver" data-som="nao">Ver o impacto</button><div id="p-res" aria-live="polite"></div>',
      (m) => {
        const v = N.campoDinheiro($("#p-v", m), 0);
        if ($("#p-premium", m)) $("#p-premium", m).onclick = folhaPremium;
        $("#p-ver", m).onclick = () => {
          if (!v()) { N.som.tocar("erro"); $("#p-v", m).focus(); return; }
          if ($("#p-n", m)) parcelas = +$("#p-n", m).value;
          const s = M.simular(dados, hoje, v(), parcelas);
          const T = { cabe: ["Cabe", "sorrindo", "sucesso", "sol"], aperta: ["Cabe, mas aperta", "pensativo", "nuvem", "nublado"], nao: ["Agora não cabe", "preocupado", "erro", "tempestade"] }[s.veredito];
          $("#p-res", m).innerHTML = '<div class="veredito ceu" data-clima="' + T[3] + '"><div class="nuvi-veredito" id="p-nuvi"></div><h3>' + T[0] + "</h3></div>" +
            '<ul class="lista"><li><div><b>Pra gastar por dia</b><small>hoje era ' + R(s.antes.porDia) + "</small></div><span>" + R(s.depois.porDia) + "</span></li>" +
            '<li><div><b>Ponto mais baixo</b><small>' + quando(s.menorDepois.data) + "</small></div><span" + (s.menorDepois.saldo < 0 ? ' class="negativo"' : "") + ">" + R(s.menorDepois.saldo) + "</span></li>" +
            (parcelas > 1 ? "<li><div><b>Cada parcela</b></div><span>" + R(s.parcela) + "</span></li>" : "") + "</ul>" +
            (s.menorAntes.saldo < 0 ? '<p class="suave"><b>Mesmo sem essa compra o dinheiro já ficaria negativo.</b></p>' : "") +
            '<p class="suave">Conta feita com o que está cadastrado aqui' + (s.antes.media ? " e com o seu ritmo de " + R(s.antes.media) + " por dia no próximo mês" : "") + '. A decisão é sua.</p>';
          const nv = N.nuvem($("#p-nuvi", m), { humor: T[1], cena: false });
          nv.reagir(s.veredito === "cabe" ? "pulo" : s.veredito === "aperta" ? "pensar" : "medo");
          N.som.tocar(T[2]); N.som.vibrar(20); evento("posso_comprar");
          $("#p-res", m).scrollIntoView({ behavior: "smooth", block: "nearest" });
        };
      });
  }

  /* ---------- guarda-chuva (metas) ---------- */
  function abaGuardar(f) {
    let h = '<p class="intro">Um guarda-chuva é um dinheiro separado para um imprevisto ou um plano.</p>';
    h += dados.metas.map((g) => {
      const pct = Math.min(100, Math.floor((g.guardado / g.alvo) * 100));
      return '<section class="bloco meta"><div class="titulo-linha"><h3>' + esc(g.nome) + '</h3><span class="pct">' + pct + "%</span></div>" +
        '<p><b class="quantia">' + R(g.guardado) + '</b> <span class="suave">de ' + R(g.alvo) + "</span></p>" +
        '<div class="progresso" role="progressbar" aria-label="' + esc(g.nome) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i style="width:' + pct + '%"></i></div>' +
        '<div class="dupla"><button type="button" class="botao mini" data-por="' + g.id + '">Guardar</button><button type="button" class="botao mini claro" data-tirar="' + g.id + '"' + (g.guardado ? "" : " disabled") + '>Tirar</button><button type="button" class="redondo" data-fim="' + g.id + '" aria-label="Apagar ' + esc(g.nome) + '">' + icone("lixo") + "</button></div></section>";
    }).join("");
    const podeMais = premium() || dados.metas.length < 1;
    if (podeMais) h += '<button type="button" class="botao largo" id="nova-meta">' + (dados.metas.length ? "Abrir outro guarda-chuva" : "Abrir um guarda-chuva") + "</button>";
    else if (sessao.premium_liberado) h += '<button type="button" class="botao largo escuro" id="meta-premium">Mais guarda-chuvas no Premium</button>';
    f.innerHTML = h;
    if ($("#nova-meta")) $("#nova-meta").onclick = () => N.folha.abrir("Novo guarda-chuva",
      '<label class="campo"><span>Para quê?</span><input class="entrada" id="m-nome" maxlength="30" placeholder="Ex.: emergência"></label><label class="campo"><span>Quanto quer juntar</span><input class="entrada" id="m-alvo" placeholder="R$ 0,00"></label><p class="erro-campo" id="m-erro" role="alert"></p><button type="button" class="botao largo" id="m-ok" data-som="nao">Abrir</button>', (m) => {
        const alvo = N.campoDinheiro($("#m-alvo", m), 0);
        $("#m-ok", m).onclick = () => {
          const nome = $("#m-nome", m).value.trim();
          if (!nome || !alvo()) { $("#m-erro", m).textContent = "Preencha o nome e o valor."; N.som.tocar("erro"); return; }
          dados.metas.push({ id: N.id(), nome, alvo: alvo(), guardado: 0 }); salvar(); evento("meta_nova"); N.folha.fechar(); N.som.tocar("sucesso"); pintar(); reagir("ok");
        };
      });
    if ($("#meta-premium")) $("#meta-premium").onclick = folhaPremium;
    const mover = (id, sinal) => {
      const g = dados.metas.find((x) => x.id === id);
      N.folha.abrir(sinal > 0 ? "Guardar em " + g.nome : "Tirar de " + g.nome, '<input class="entrada grande" id="mv" aria-label="Valor"><p class="erro-campo" id="mv-e" role="alert"></p><button type="button" class="botao largo" id="mv-ok" data-som="nao">' + (sinal > 0 ? "Guardar" : "Tirar") + "</button>", (m) => {
        const v = N.campoDinheiro($("#mv", m), 0);
        $("#mv-ok", m).onclick = () => {
          const q = v();
          if (!q || (sinal > 0 && q > dados.saldo) || (sinal < 0 && q > g.guardado)) { $("#mv-e", m).textContent = sinal > 0 ? "Use um valor que caiba no saldo (" + R(dados.saldo) + ")." : "Use um valor até " + R(g.guardado) + "."; N.som.tocar("erro"); return; }
          const completou = g.guardado < g.alvo && g.guardado + sinal * q >= g.alvo;
          g.guardado += sinal * q; dados.saldo -= sinal * q; salvar(); if (sinal > 0) evento("guardou"); N.folha.fechar(); pintar();
          N.som.tocar(completou ? "festa" : sinal > 0 ? "coracao" : "gota");
          // guardar: apaixonado; completar: festa com confete; tirar: um pouquinho triste
          if (completou) { reagir("festa"); N.confete(90); evento("meta_atingida"); N.aviso("Meta do guarda-chuva atingida."); }
          else reagir(sinal > 0 ? "amor" : "tristeza");
        };
      });
    };
    $$("[data-por]", f).forEach((b) => (b.onclick = () => mover(b.dataset.por, 1)));
    $$("[data-tirar]", f).forEach((b) => (b.onclick = () => mover(b.dataset.tirar, -1)));
    $$("[data-fim]", f).forEach((b) => (b.onclick = () => {
      const g = dados.metas.find((x) => x.id === b.dataset.fim);
      dados.metas = dados.metas.filter((x) => x !== g); dados.saldo += g.guardado; salvar(); pintar(); reagir("tristeza");
      N.aviso("Apagado. O valor voltou ao saldo.", { rotulo: "Desfazer", fazer: () => { dados.metas.push(g); dados.saldo -= g.guardado; salvar(); pintar(); } });
    }));
  }

  /* ---------- aba Meu Nuvi: perfil, medalhas, chefões, comunidade e ajustes ---------- */
  const numeroLocal = () => ({
    sequencia: M.sequencia(dados.diasVistos, hoje), melhor_sequencia: M.sequencia(dados.diasVistos, hoje), dias: dados.diasVistos.length,
    contagens: {}, medalhas: [], vitorias: []
  });
  const cq = () => conquistas() || numeroLocal();

  function abaMais(f) {
    const c = cq(), meds = minhasMedalhas(), perfil = sessao.perfil, vit = new Set(c.vitorias || []);
    const prox = N.proximaMedalha(c);
    const chip = (n, rot) => '<div class="numero-nuvi"><b class="num">' + n + "</b><span>" + rot + "</span></div>";
    const visiveis = N.MEDALHAS.filter((m) => !m.especial || meds.has(m.id) || (c.semana && c.semana.ativa));
    const ganhas = visiveis.filter((m) => meds.has(m.id)), faltam = visiveis.filter((m) => !meds.has(m.id));
    const proxChefe = N.CHEFES.find((x) => !vit.has(x.numero));
    let h = '<section class="perfil-nuvi ceu" data-clima="sol">' + ESTRELAS +
      '<div class="nuvi-perfil" id="nuvi-perfil"></div>' +
      '<div class="perfil-info"><p class="perfil-rotulo">' + (perfil ? "No céu como" : "Meu Nuvi") + '</p><h2 class="perfil-nome">' + (perfil ? esc(perfil.apelido) : "Seu Nuvi") + "</h2>" +
      (c.fundador ? '<p class="selo-fundador">' + N.medalhaHTML("fundador", true, "micro") + "Fundador nº " + c.fundador + "</p>" : "") +
      '<button type="button" class="botao mini claro" id="x-personalizar">Personalizar</button>' +
      (sessao.codigo ? '<button type="button" class="codigo-nuvi" id="x-codigo" aria-label="Copiar o código do seu Nuvi: ' + esc(sessao.codigo) + '">Código <b>' + esc(sessao.codigo) + "</b> <span>copiar</span></button>" : "") +
      "</div>" +
      '<div class="numeros-nuvi">' + chip(c.sequencia || 0, c.sequencia === 1 ? "dia seguido" : "dias seguidos") + chip(c.melhor_sequencia || 0, "melhor sequência") + chip(c.dias || 0, c.dias === 1 ? "dia com o Nuvi" : "dias com o Nuvi") + chip((c.contagens || {}).registro || 0, (c.contagens || {}).registro === 1 ? "anotação" : "anotações") + "</div></section>";
    if (prox) h += '<section class="bloco proxima-bloco"><p class="sobre">Próxima medalha</p><div class="proxima">' + N.medalhaHTML(prox.m.id, false) + "<div><b>" + esc(prox.m.nome) + "</b><small>" + esc(prox.m.como) +
      (prox.p.meta > 1 ? " " + prox.p.atual + " de " + prox.p.meta + "." : "") + '</small><div class="progresso fino" aria-hidden="true"><i style="width:' + Math.round(prox.frac * 100) + '%"></i></div></div></div></section>';
    h += '<div class="entradas">' +
      '<button type="button" class="entrada-jogo chefoes" id="x-chefoes"><span class="ej-ico">' + icone("medalha") + "</span><b>Chefões do céu</b><small>" + vit.size + " de " + N.CHEFES.length + " vencidos" + (proxChefe ? " · próximo: " + esc(proxChefe.apelido) : "") + "</small></button>" +
      '<button type="button" class="entrada-jogo comunidade" id="x-comunidade"><span class="ej-ico">' + icone("ceu") + "</span><b>Ver os Nuvis dos outros</b><small>" + (perfil ? "Você está no céu" : "Dê um nome ao seu Nuvi para entrar") + "</small></button></div>";
    if (c.semana && c.semana.ativa && !perfil && !c.fundador) h += '<section class="bloco aviso-fundador">' + N.medalhaHTML("fundador", true) + "<div><b>Primeira semana do céu</b><small>Dê um nome ao seu Nuvi até " + dataBR(c.semana.fim) + " e ganhe a medalha Fundador, com número.</small></div></section>";
    h += '<section class="bloco"><div class="titulo-linha"><h2>Medalhas</h2><span class="pct">' + ganhas.length + " de " + visiveis.length + '</span></div><div class="grade-medalhas">' +
      ganhas.concat(faltam).map((m) => '<button type="button" class="med-botao" data-medalha="' + m.id + '">' + N.medalhaHTML(m.id, meds.has(m.id)) + "<span>" + esc(m.nome) + "</span></button>").join("") + "</div></section>";
    const item = (id, titulo, desc, estrela) => '<li><button type="button" class="linha" id="' + id + '"><div><b>' + titulo + (estrela ? ' <em class="selo">Premium</em>' : "") + "</b><small>" + desc + "</small></div>" + icone("seta") + "</button></li>";
    if (premium()) h += '<section class="bloco vitrine-premium"><h3>Premium ativo</h3><p>Vale até ' + dataFim() + '. Sem cobrança automática.</p><button type="button" class="botao mini" id="x-premium">Renovar ou usar código</button></section>';
    else if (venceu()) h += '<section class="bloco vitrine-premium"><h3>Premium vencido</h3><p>Venceu em ' + dataFim() + '.</p><button type="button" class="botao mini" id="x-premium">Renovar</button></section>';
    else if (sessao.premium_liberado) h += '<section class="bloco vitrine-premium"><h3>Nuvi Premium</h3><p>R$ ' + esc(sessao.preco) + ' por mês.</p><button type="button" class="botao mini" id="x-premium">Ver o que inclui</button></section>';
    h += '<section class="bloco"><h2>Ferramentas</h2><ul class="lista">' + item("x-comprar", "Posso comprar?", "veja o efeito antes de gastar") +
      (temPremium() ? item("x-dividas", "Plano para quitar dívidas", "em que ordem pagar", true) + item("x-resumo", "Resumo do mês", "para onde o dinheiro foi", true) + item("x-tema", "Temas do céu", "mude as cores do topo", true) : "") +
      "</ul></section>";
    h += '<section class="bloco"><h2>Participar</h2><ul class="lista">' + item("x-opiniao", "O que podemos melhorar?", "sua ideia chega direto em quem faz") +
      (sessao.link_grupo ? item("x-grupo", "Grupo do Nuvi", "dicas e enquetes") : "") + item("x-lembrete", "Lembrete diário", "um aviso na sua agenda às 20h") + "</ul></section>";
    h += '<section class="bloco"><h2>Ajustes</h2><ul class="lista">' + item("x-som", "Sons: " + (N.som.ligado ? "ligados" : "desligados"), "toque para trocar") +
      item("x-vibra", "Vibração: " + (N.som.vibracao ? "ligada" : "desligada"), "nos celulares que permitem") +
      item("x-dados", "Meus dados", "cópia de segurança e exclusão") + "</ul></section>";
    h += '<p class="suave centro-texto"><a href="../privacidade/" target="_blank" rel="noopener">Aviso de privacidade</a></p>';
    f.innerHTML = h;
    const np = vestir(N.nuvem($("#nuvi-perfil"), { humor: "sorrindo", seguir: true, rotulo: "Seu Nuvi" }));
    void np;
    const liga = (id, fn) => { const el = $("#" + id, f); if (el) el.onclick = fn; };
    const premiumOu = (fn) => () => (premium() ? fn() : folhaPremium());
    liga("x-personalizar", folhaPersonalizar);
    liga("x-codigo", async () => N.aviso((await N.copiar(sessao.codigo)) ? "Código copiado." : "O seu código é " + sessao.codigo));
    liga("x-chefoes", folhaChefoes);
    liga("x-comunidade", folhaComunidade);
    $$("[data-medalha]", f).forEach((b) => (b.onclick = () => folhaMedalha(b.dataset.medalha)));
    liga("x-premium", folhaPremium);
    liga("x-comprar", folhaComprar);
    liga("x-dividas", premiumOu(folhaDividas));
    liga("x-resumo", premiumOu(folhaResumo));
    liga("x-tema", premiumOu(folhaTema));
    liga("x-opiniao", folhaOpiniao);
    liga("x-grupo", () => N.folha.abrir("Grupo do Nuvi", '<p>Só o Mateus publica. Você vota nas enquetes e recebe dicas.</p><a class="botao largo" id="g-ir" target="_blank" rel="noopener" href="' + esc(sessao.link_grupo) + '">Entrar no grupo</a>', (m) => ($("#g-ir", m).onclick = () => evento("clicou_grupo"))));
    liga("x-lembrete", folhaLembrete);
    liga("x-som", () => { N.som.alternar(); pintar(); pintarSom(); });
    liga("x-vibra", () => { N.som.alternarVibracao(); pintar(); });
    liga("x-dados", folhaDados);
  }
  const dataBR = (s) => (s ? M.data(String(s).slice(0, 10)).toLocaleDateString("pt-BR", { day: "numeric", month: "long" }) : "");

  function folhaMedalha(id) {
    const m = N.medalha(id), c = cq();
    const ganha = (c.medalhas || []).find((x) => x.id === id);
    const p = N.progressoMedalha(m, c);
    N.folha.abrir(m.nome, '<div class="medalha-detalhe">' + N.medalhaHTML(id, !!ganha, "grande" + (ganha ? " nova" : "")) +
      "<p>" + esc(m.como) + "</p>" +
      (ganha ? '<p class="ok-texto">' + (id === "fundador" && c.fundador ? "Fundador nº " + c.fundador + ". " : "") + "Você ganhou" + (ganha.em ? " em " + dataBR(ganha.em) : "") + ".</p>"
        : (p && p.meta > 1 ? '<div class="progresso" aria-hidden="true"><i style="width:' + Math.round((p.atual / p.meta) * 100) + '%"></i></div><p class="suave">' + p.atual + " de " + p.meta + "</p>" : "") +
          '<p class="suave">' + esc(m.dica) + "</p>") + "</div>");
  }

  /* personalizar: enfeite, brilho, efeito e a medalha que vai no peito */
  function folhaPersonalizar() {
    const c = cq(), meds = minhasMedalhas(), lib = N.premiosLiberados(c), v = visual();
    const pode = (tipo, o) => !o.id || (!o.precisa && !o.chefe && !o.premium) || (o.precisa && meds.has(o.precisa)) || (o.chefe && lib[tipo].has(o.id)) || (o.premium && premium());
    const porque = (o) => o.precisa ? "medalha " + N.medalha(o.precisa).nome : o.chefe ? "vencer " + N.chefe(o.chefe).apelido : "Premium";
    const grupo = (tipo, titulo, lista) => '<fieldset class="escolhas"><legend>' + titulo + '</legend><div class="opcoes">' + lista.map((o) => {
      const ok = pode(tipo, o);
      return '<button type="button" class="opcao' + (ok ? "" : " trancada") + '" data-' + tipo + '="' + o.id + '" aria-pressed="' + (v[tipo] === o.id) + '"' + (ok ? "" : ' aria-disabled="true" title="Desbloqueia com ' + esc(porque(o)) + '"') + ">" + esc(o.nome) + (ok ? "" : '<small>' + esc(porque(o)) + "</small>") + "</button>";
    }).join("") + "</div></fieldset>";
    const medsOp = [{ id: "", nome: "Nenhuma" }].concat(N.MEDALHAS.filter((m) => meds.has(m.id)).map((m) => ({ id: m.id, nome: m.nome })));
    N.folha.abrir("Personalizar o Nuvi", '<div class="previa-tema ceu" data-clima="sol"><div class="nuvi-veredito" id="pz-n"></div></div>' +
      grupo("enfeite", "Enfeite", N.ENFEITES_INFO) + grupo("brilho", "Brilho", N.BRILHOS_INFO) + grupo("efeito", "Efeito", N.EFEITOS_INFO) +
      grupo("medalha", "Medalha no peito", medsOp) +
      '<p class="erro-campo" id="pz-e" role="alert"></p><button type="button" class="botao largo" id="pz-ok" data-som="nao">Salvar</button>' +
      '<p class="suave">Medalhas desbloqueiam enfeites e brilhos. Vencer chefões dá prêmios.</p>', (m) => {
      const novo = Object.assign({}, v);
      const n = N.nuvem($("#pz-n", m), { humor: "sorrindo", cena: false });
      const mostrar = () => { n.enfeite(novo.enfeite, novo.brilho, novo.medalha, novo.efeito); };
      mostrar();
      ["enfeite", "brilho", "efeito", "medalha"].forEach((tipo) => $$("[data-" + tipo + "]", m).forEach((b) => (b.onclick = () => {
        if (b.getAttribute("aria-disabled") === "true") { N.som.tocar("erro"); $("#pz-e", m).textContent = "Esse ainda está trancado: " + b.title.replace("Desbloqueia com ", "desbloqueia com ") + "."; return; }
        $("#pz-e", m).textContent = "";
        novo[tipo] = b.dataset[tipo];
        $$("[data-" + tipo + "]", m).forEach((x) => x.setAttribute("aria-pressed", x === b));
        mostrar(); n.reagir(tipo === "efeito" ? "pisca" : "pulo"); N.som.tocar("nuvem");
        if (tipo === "efeito" && novo.efeito) setTimeout(() => n.efeito({ brilhinhos: "brilhos", coracoes: "coracoes", estrelas: "estrelas" }[novo.efeito] || "brilhos"), 200);
      })));
      $("#pz-ok", m).onclick = async () => {
        dados.visual = novo; salvar();
        if (sessao.perfil && token) {
          try {
            const r = await N.api.perfilSalvar(token, sessao.perfil.apelido, novo);
            if (r.ok) { sessao.perfil = r.perfil; N.guarda.por(K.sessao, sessao); }
          } catch (e) { /* sem internet: fica no aparelho e vai na próxima vez */ }
        }
        N.folha.fechar(); N.som.tocar("sucesso"); if (nuvi) vestir(nuvi).reagir("pulo"); pintar();
      };
    });
  }

  /* ---------- chefões do céu ---------- */
  const lookChefe = (ch) => ({ humor: ch.humor, enfeite: ch.visual.enfeite || "", brilho: ch.visual.brilho });
  function folhaChefoes() {
    const c = cq(), vit = new Set(c.vitorias || []);
    const atual = N.CHEFES.find((x) => !vit.has(x.numero));
    N.folha.abrir("Chefões do céu", '<p class="suave">Os chefões são personagens do jogo. Vença um de cada vez com seus hábitos e ganhe prêmios para o seu Nuvi.</p>' +
      '<ol class="trilha">' + N.CHEFES.map((ch) => {
        const r = N.chefe(ch.numero), venceu = vit.has(ch.numero), eAtual = atual && atual.numero === ch.numero;
        const estado = venceu ? '<em class="estado ok">Vencido</em>' : eAtual ? '<em class="estado agora">Desafio atual</em>' : '<em class="estado">Trancado</em>';
        return '<li class="' + (venceu ? "vencido" : eAtual ? "atual" : "trancado") + '"><button type="button" class="chefe-linha" data-chefe="' + ch.numero + '">' +
          '<span class="chefe-num">' + ch.numero + "</span>" + N.nuviMini(lookChefe(ch)) +
          "<div><b>" + esc(ch.apelido) + "</b><small>" + r.sequencia + (r.sequencia === 1 ? " dia" : " dias seguidos") + " · " + r.medalhas.length + (r.medalhas.length === 1 ? " medalha" : " medalhas") + " · prêmio: " + esc(ch.premioNome) + "</small></div>" + estado + "</button></li>";
      }).join("") + "</ol>", (m) => {
      $$("[data-chefe]", m).forEach((b) => (b.onclick = () => folhaChefe(+b.dataset.chefe)));
    });
  }

  function folhaChefe(n) {
    const c = cq(), ch = N.chefe(n), vit = new Set(c.vitorias || []);
    const venceu = vit.has(n), trancado = n > 1 && !vit.has(n - 1);
    const falta = N.faltaChefe(n, c);
    const tem = minhasMedalhas();
    const linha = (ok, titulo, detalhe) => '<li class="' + (ok ? "tem" : "falta") + '"><span class="marca-ok" aria-hidden="true">' + (ok ? "✓" : "") + "</span><div><b>" + titulo + "</b>" + (detalhe ? "<small>" + detalhe + "</small>" : "") + "</div></li>";
    const seqOk = falta.sequencia === 0;
    N.folha.abrir(ch.apelido, '<div class="duelo"><div class="duelo-lado"><div class="nuvi-duelo" id="ch-chefe"></div><b>' + esc(ch.apelido) + '</b><small>chefão ' + n + " de " + N.CHEFES.length + "</small></div>" +
      '<span class="duelo-x" aria-hidden="true">vs</span><div class="duelo-lado"><div class="nuvi-duelo" id="ch-eu"></div><b>' + (sessao.perfil ? esc(sessao.perfil.apelido) : "Seu Nuvi") + "</b><small>você</small></div></div>" +
      '<p class="fala-chefe">“' + esc(ch.fala) + "” <small>" + esc(ch.jeito) + "</small></p>" +
      '<h3>Para vencer</h3><ul class="requisitos">' +
      linha(seqOk, ch.sequencia + (ch.sequencia === 1 ? " dia de uso" : " dias seguidos"), seqOk ? "Você já fez " + (c.melhor_sequencia || 0) + ((c.melhor_sequencia || 0) === 1 ? " dia." : " dias seguidos.") : "Sua melhor sequência: " + (c.melhor_sequencia || 0) + ". Falta" + (falta.sequencia === 1 ? " 1 dia." : "m " + falta.sequencia + " dias.")) +
      ch.medalhas.map((id) => { const m = N.medalha(id); return linha(tem.has(id), "Medalha " + esc(m.nome), tem.has(id) ? "Você já tem." : esc(m.como) + " " + esc(m.dica)); }).join("") + "</ul>" +
      '<p class="premio-chefe">Prêmio: <b>' + esc(ch.premioNome) + "</b> para o seu Nuvi.</p>" +
      (venceu ? '<p class="ok-texto">Você já venceu este chefão.</p>' : trancado ? '<p class="suave">Vença ' + esc(N.chefe(n - 1).apelido) + " primeiro para liberar este desafio.</p>"
        : '<p class="erro-campo" id="ch-e" role="alert"></p><button type="button" class="botao largo" id="ch-ir" data-som="nao">' + (seqOk && !falta.medalhas.length ? "Vencer o chefão" : "Desafiar mesmo assim") + "</button>") +
      '<button type="button" class="elo" id="ch-voltar">Ver todos os chefões</button>', (m) => {
      const nc = N.nuvem($("#ch-chefe", m), Object.assign({ cena: false, falar: false, toque: true }, lookChefe(ch)));
      const eu = vestir(N.nuvem($("#ch-eu", m), { humor: "atento", cena: false, falar: false }));
      $("#ch-voltar", m).onclick = folhaChefoes;
      const ir = $("#ch-ir", m);
      if (!ir) return;
      ir.onclick = async () => {
        ir.disabled = true;
        try {
          const r = await N.api.chefeVencer(token, n);
          if (r.ok) {
            sessao.conquistas = r.conquistas; N.guarda.por(K.sessao, sessao); pintarChip();
            nc.reagir("tristeza"); eu.reagir("festa"); N.confete(110); N.som.tocar("medalha"); N.som.vibrar([30, 50, 30, 50, 90]);
            ir.outerHTML = '<div class="vitoria"><b>Você venceu ' + esc(ch.apelido) + "!</b><span>Prêmio liberado: " + esc(ch.premioNome) + '.</span><button type="button" class="botao largo" id="ch-usar">Usar no meu Nuvi</button></div>';
            $("#ch-usar", m).onclick = () => {
              const [tipo, id] = ch.premio.split(":");
              dados.visual = Object.assign(visual(), { [tipo]: id }); salvar();
              if (sessao.perfil) N.api.perfilSalvar(token, sessao.perfil.apelido, dados.visual).then((x) => { if (x.ok) { sessao.perfil = x.perfil; N.guarda.por(K.sessao, sessao); } }).catch(() => {});
              N.folha.fechar(); if (nuvi) vestir(nuvi).reagir("festa"); pintar();
            };
            if (aba === "mais") setTimeout(() => { if (!$(".fundo-folha")) pintar(); }, 50);
            return;
          }
          const fl = r.falta || falta;
          $("#ch-e", m).textContent = r.motivo === "falta" ? "Ainda não deu: " + [fl.sequencia ? "falta" + (fl.sequencia === 1 ? " 1 dia seguido" : "m " + fl.sequencia + " dias seguidos") : "", fl.medalhas.length ? "faltam " + fl.medalhas.map((id) => N.medalha(id).nome).join(", ") : ""].filter(Boolean).join(" e ") + "." : r.motivo === "trancado" ? "Vença o chefão anterior primeiro." : "Não consegui agora.";
          nc.reagir("risada"); eu.reagir("pensar"); N.som.tocar("erro");
        } catch (e) { $("#ch-e", m).textContent = "Sem conexão agora. Tente de novo."; eu.reagir("medo"); }
        ir.disabled = false;
      };
    });
  }

  /* ---------- comunidade: ver os Nuvis dos outros (opcional) ---------- */
  function folhaComunidade() {
    if (!sessao.perfil) return folhaNomear();
    N.folha.abrir("Céu da comunidade", '<div id="cm" class="comunidade"><p class="suave">Carregando o céu…</p></div>', (m) => carregarCeu(m, 1));
  }

  function folhaNomear(depois) {
    const c = cq();
    N.folha.abrir("Ver os Nuvis dos outros",
      '<div class="nomear-topo"><div class="nuvi-veredito" id="nm-n"></div></div>' +
      "<p>Para entrar no céu da comunidade, dê um nome ao seu Nuvi. É esse nome que os outros veem.</p>" +
      '<div class="consentimento-ceu"><b>O que os outros veem</b><ul><li>O nome do seu Nuvi</li><li>Como ele está (enfeite, brilho e efeito)</li><li>As medalhas</li><li>A sequência de dias seguidos</li></ul>' +
      "<p>Ninguém vê valores, contas, gastos, datas nem o seu nome. Você pode sair quando quiser, com um toque.</p></div>" +
      (c.semana && c.semana.ativa ? '<p class="aviso-fundador mini">' + N.medalhaHTML("fundador", true, "micro") + "Primeira semana do céu: quem der nome até " + dataBR(c.semana.fim) + " vira Fundador, com número.</p>" : "") +
      '<label class="campo"><span>Nome do seu Nuvi</span><input class="entrada" id="apelido" maxlength="20" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Ex.: Nuvem de Algodão"></label>' +
      '<p class="suave">Não use o seu nome de verdade. Invente um nome só para o seu Nuvi.</p>' +
      '<p class="erro-campo" id="apelido-e" role="alert"></p><button type="button" class="botao largo" id="entrar-ceu" data-som="nao">Dar nome e entrar no céu</button>', (m) => {
      const n = vestir(N.nuvem($("#nm-n", m), { humor: "feliz", cena: false }));
      $("#apelido", m).addEventListener("input", () => { n.humor($("#apelido", m).value.trim().length >= 3 ? "sorrindo" : "feliz"); });
      $("#entrar-ceu", m).onclick = async () => {
        const nome = $("#apelido", m).value.trim().replace(/\s+/g, " ");
        const problema = N.problemaApelido(nome, dados.nome);
        if (problema) { $("#apelido-e", m).textContent = problema; N.som.tocar("erro"); n.reagir("pensar"); return; }
        const b = $("#entrar-ceu", m);
        b.disabled = true;
        try {
          const r = await N.api.perfilSalvar(token, nome, visual());
          if (!r.ok) { $("#apelido-e", m).textContent = N.MOTIVOS_APELIDO[r.motivo] || "Não deu para usar esse nome."; N.som.tocar("erro"); n.reagir("erro"); b.disabled = false; return; }
          sessao.perfil = r.perfil; N.guarda.por(K.sessao, sessao);
          evento("entrou_ceu");
          n.reagir("festa"); N.som.tocar("festa"); N.confete(60);
          await atualizarSessao(false).catch(() => {});
          const novas = (sessao.conquistas && sessao.conquistas.fundador) ? ["fundador"] : [];
          setTimeout(() => { folhaComunidade(); if (novas.length && !$(".celebra")) { filaMedalhas = filaMedalhas.concat(novas); if (!mostrandoMedalha) proximaCelebracao(); } if (depois) depois(); }, 900);
        } catch (e) { $("#apelido-e", m).textContent = "Sem conexão agora. Tente de novo."; n.reagir("medo"); b.disabled = false; }
      };
    });
  }

  async function carregarCeu(m, pagina, anteriores) {
    const area = $("#cm", m);
    let r;
    try { r = await N.api.ceu(token, pagina); } catch (e) { area.innerHTML = '<p class="vazio">Sem conexão agora. O céu aparece quando a internet voltar.</p>'; return; }
    if (!r.ok) {
      if (r.motivo === "sem_perfil") { sessao.perfil = null; N.guarda.por(K.sessao, sessao); return folhaNomear(); }
      area.innerHTML = '<p class="vazio">' + (r.motivo === "espera" ? "Muita gente olhando o céu agora. Tente daqui a pouco." : "Não consegui abrir o céu agora.") + "</p>";
      return;
    }
    const itens = (anteriores || []).concat(r.itens);
    const meu = itens.find((x) => x.eu);
    const sozinho = r.total <= 1;
    const flutuam = itens.slice(0, 9);
    area.innerHTML =
      '<div class="ceu-comunidade ceu" data-clima="sol">' + ESTRELAS + flutuam.map((x, i) =>
        '<button type="button" class="nuvi-flutua" data-i="' + i + '" style="--x:' + [50, 18, 82, 33, 67, 10, 90, 42, 58][i] + "%;--y:" + [34, 20, 22, 62, 60, 52, 50, 82, 84][i] + "%;--d:" + (i * 0.7).toFixed(1) + 's" aria-label="' + esc(x.apelido) + ", " + x.n + (x.n === 1 ? " medalha" : " medalhas") + '">' +
        N.nuviMini({ enfeite: x.visual.enfeite, brilho: x.visual.brilho, medalha: x.visual.medalha, efeito: x.visual.efeito, humor: x.eu ? "sorrindo" : "feliz" }) + "<span>" + esc(x.apelido) + "</span></button>").join("") + "</div>" +
      (sessao.perfil && sessao.perfil.oculto ? '<p class="aviso-moderacao">Seu Nuvi foi escondido pela moderação e não aparece para os outros.</p>' : "") +
      (meu ? '<p class="minha-pos">Você está em <b>' + meu.pos + "º</b> lugar</p>" : "") +
      (sozinho ? '<p class="vazio">Você é um dos primeiros no céu. Quando mais pessoas derem nome ao Nuvi, elas aparecem aqui. Enquanto isso, que tal desafiar os chefões?</p>' : "") +
      '<ol class="ranking">' + itens.map((x, i) => '<li class="' + (x.eu ? "eu" : "") + '"><button type="button" class="rank-linha" data-i="' + i + '"><span class="rank-pos num">' + x.pos + "</span>" +
        N.nuviMini({ enfeite: x.visual.enfeite, brilho: x.visual.brilho, medalha: x.visual.medalha, efeito: x.visual.efeito }) +
        "<div><b>" + esc(x.apelido) + (x.eu ? ' <em class="tag-eu">você</em>' : "") + "</b><small>" + (x.fundador ? "Fundador nº " + x.fundador + " · " : "") + '<span class="chama-mini" aria-hidden="true"></span>' + x.sequencia + (x.sequencia === 1 ? " dia seguido" : " dias seguidos") + "</small></div>" +
        '<span class="rank-meds num">' + x.n + "<small>" + (x.n === 1 ? "medalha" : "medalhas") + "</small></span></button></li>").join("") + "</ol>" +
      (itens.length < r.total ? '<button type="button" class="botao largo claro" id="cm-mais">Ver mais</button>' : "") +
      '<div class="sair-ceu"><p class="suave">Seu Nuvi aparece como <b>' + esc(sessao.perfil ? sessao.perfil.apelido : "") + '</b>. Os outros veem só o nome do Nuvi, a aparência, as medalhas e a sequência.</p><button type="button" class="elo perigo" id="sair-ceu">Sair do céu</button></div>';
    $$("[data-i]", area).forEach((b) => (b.onclick = () => folhaOutroNuvi(itens[+b.dataset.i])));
    if ($("#cm-mais", area)) $("#cm-mais", area).onclick = () => carregarCeu(m, pagina + 1, itens);
    $("#sair-ceu", area).onclick = async () => {
      const antes = sessao.perfil;
      try {
        const r2 = await N.api.perfilSair(token);
        if (!r2.ok) throw new Error("recusado");
        sessao.perfil = null; N.guarda.por(K.sessao, sessao); evento("saiu_ceu");
        N.folha.fechar(); reagir("tristeza"); pintar();
        N.aviso("Você saiu do céu. Seu Nuvi não aparece mais para ninguém.", { rotulo: "Voltar", fazer: async () => {
          const r3 = await N.api.perfilSalvar(token, antes.apelido, visual()).catch(() => ({ ok: false }));
          if (r3.ok) { sessao.perfil = r3.perfil; N.guarda.por(K.sessao, sessao); pintar(); } else N.aviso("Não deu para voltar com o mesmo nome.");
        } });
      } catch (e) { N.aviso("Sem conexão agora. Tente sair de novo com internet."); }
    };
  }

  /* o Nuvi de outra pessoa: só o nome do Nuvi, a aparência, a sequência e as medalhas, comparadas com as suas */
  function folhaOutroNuvi(x) {
    const meus = minhasMedalhas(), dele = new Set(x.medalhas);
    const faltaMim = N.MEDALHAS.filter((m) => dele.has(m.id) && !meus.has(m.id));
    const ambos = N.MEDALHAS.filter((m) => dele.has(m.id) && meus.has(m.id));
    const soEu = N.MEDALHAS.filter((m) => meus.has(m.id) && !dele.has(m.id));
    const lista = (ms, comoFazer) => '<ul class="lista-medalhas">' + ms.map((m) => "<li>" + N.medalhaHTML(m.id, true, "mini") + "<div><b>" + esc(m.nome) + "</b>" +
      (comoFazer ? "<small>" + (m.especial ? esc(m.dica) : esc(m.como) + " " + esc(m.dica)) + "</small>" : "") + "</div></li>").join("") + "</ul>";
    N.folha.abrir(x.apelido, '<div class="outro-topo ceu" data-clima="sol">' + ESTRELAS + '<div class="nuvi-veredito" id="on-n"></div></div>' +
      '<div class="outro-info"><h3>' + esc(x.apelido) + (x.eu ? ' <em class="tag-eu">você</em>' : "") + "</h3><p>" + (x.fundador ? "Fundador nº " + x.fundador + " · " : "") + x.pos + "º lugar · " + x.sequencia + (x.sequencia === 1 ? " dia seguido" : " dias seguidos") + " · " + x.n + (x.n === 1 ? " medalha" : " medalhas") + "</p></div>" +
      (x.eu ? "" :
        "<h3>" + (faltaMim.length ? "Tem e você ainda não (" + faltaMim.length + ")" : "Você já tem todas as medalhas deste Nuvi") + "</h3>" + (faltaMim.length ? lista(faltaMim, true) : "") +
        (ambos.length ? "<h3>Vocês dois têm (" + ambos.length + ")</h3><div class=\"fila-medalhas\">" + ambos.map((m) => N.medalhaHTML(m.id, true, "mini")).join("") + "</div>" : "") +
        (soEu.length ? "<h3>Você tem e este Nuvi ainda não (" + soEu.length + ")</h3><div class=\"fila-medalhas\">" + soEu.map((m) => N.medalhaHTML(m.id, true, "mini")).join("") + "</div>" : "")) +
      (x.eu ? '<div class="fila-medalhas">' + x.medalhas.map((id) => N.medalhaHTML(id, true, "mini")).join("") + "</div>" : "") +
      '<button type="button" class="elo" id="on-voltar">Voltar ao céu</button>', (m) => {
      const n = N.nuvem($("#on-n", m), { humor: "feliz", cena: false, enfeite: x.visual.enfeite, brilho: x.visual.brilho, medalha: x.visual.medalha, efeito: x.visual.efeito });
      setTimeout(() => n.reagir("acenar"), 250);
      $("#on-voltar", m).onclick = folhaComunidade;
    });
  }

  const VANTAGENS = '<ul class="vantagens">' + [
    "<b>6 meses à frente:</b> veja em qual mês o dinheiro vai apertar",
    "<b>Compra parcelada:</b> teste as parcelas antes de passar o cartão",
    "<b>Plano de dívidas:</b> qual pagar primeiro e quando você se livra",
    "<b>Várias metas:</b> quantos guarda-chuvas quiser (no grátis é 1)",
    "<b>Resumo do mês:</b> para onde o dinheiro foi, com planilha para baixar",
    "<b>Visual exclusivo:</b> temas do céu e o brilho Galáxia no seu Nuvi"
  ].map((t) => "<li>" + t + "</li>").join("") + "</ul>";

  // Premium novo (dado no painel depois do pagamento, ou de presente): comemora uma vez
  let esperaPremium = null;
  function celebrarPremium() {
    clearTimeout(esperaPremium);
    if (!token || !dados || !premium() || fimPremium() <= (Date.parse(dados.vistos.premiumAte || "") || 0)) return;
    if ($("#q-premium")) N.folha.fechar(true);   // a oferta aberta já não faz sentido
    if (!$("#palco") || $(".fundo-folha") || mostrandoMedalha) { esperaPremium = setTimeout(celebrarPremium, 900); return; }
    dados.vistos.premiumAte = sessao.premium_ate; salvar(); pintar();
    N.folha.abrir("Chegou Premium ⭐",
      '<div class="premium-topo"><div class="nuvi-veredito" id="pr-nuvi"></div></div>' +
      '<p class="situacao">Seu Nuvi é Premium até <b>' + dataFim() + "</b>. Sem cobrança automática.</p>" + VANTAGENS +
      '<button type="button" class="botao largo fechar-premium">Oba!</button>',
      (m) => {
        const np = vestir(N.nuvem($("#pr-nuvi", m), { humor: "apaixonado", cena: false }));
        setTimeout(() => np.efeito("coracoes"), 250);
        $(".fechar-premium", m).onclick = () => N.folha.fechar();
      });
    N.som.tocar("festa"); N.som.vibrar([30, 60, 30, 60, 60]); N.confete(110); reagir("amor");
  }

  function folhaPremium() {
    evento("abriu_premium");
    const ativo = premium(), vencido = venceu();
    if (!ativo && !vencido && !sessao.premium_liberado) return N.folha.abrir("Premium", "<p>Ainda não está disponível. Quando abrir, avisamos aqui.</p>");
    // renovação e adesão são sempre pelo WhatsApp: ninguém é cobrado automaticamente.
    // O código do Nuvi vai na mensagem para o painel saber em qual Nuvi ativar.
    const quem = sessao.codigo ? "\n\nCódigo do meu Nuvi: " + sessao.codigo + (sessao.perfil ? " (" + sessao.perfil.apelido + ")" : "") : "";
    const zap = N.zap((ativo || vencido ? N.cfg.mensagemRenovar : N.cfg.mensagemPremium) + quem);
    N.folha.abrir("Nuvi Premium",
      '<div class="premium-topo"><div class="nuvi-veredito" id="pr-nuvi"></div></div>' +
      (ativo ? '<p class="situacao">Ativo até <b>' + dataFim() + "</b>. Renovando antes, o mês novo soma ao que ainda resta.</p>" :
        (vencido ? '<p class="situacao">Venceu em <b>' + dataFim() + "</b>.</p>" : "") + VANTAGENS) +
      '<div><p class="preco">R$ ' + esc(sessao.preco) + "<small> por mês</small></p>" +
      '<p class="suave">Sem cobrança automática. Você renova só se quiser.</p></div>' +
      '<a class="botao largo" id="q-premium" target="_blank" rel="noopener" href="' + esc(zap) + '">' + (ativo || vencido ? "Renovar pelo WhatsApp" : "Quero o Premium") + "</a>" +
      (sessao.codigo ? '<p class="suave">O código do seu Nuvi (<b>' + esc(sessao.codigo) + "</b>) já vai na mensagem. Depois do pagamento confirmado, o Premium aparece aqui sozinho.</p>" : "") +
      '<label class="campo"><span>Recebeu um código de Premium?</span><input class="entrada" id="cod" autocapitalize="characters" autocomplete="off" placeholder="NUVI-XXXX-XXXX"></label>' +
      '<p class="erro-campo" id="cod-e" role="alert"></p><button type="button" class="botao largo claro" id="cod-ok" data-som="nao">Ativar com o código</button>',
      (m) => {
        const np = vestir(N.nuvem($("#pr-nuvi", m), { humor: "apaixonado", cena: false }));
        setTimeout(() => np.efeito("coracoes"), 250);
        $("#q-premium", m).onclick = () => evento("quis_premium");
        $("#cod-ok", m).onclick = async () => {
          const c = $("#cod", m).value.trim();
          const b = $("#cod-ok", m);
          if (!c || b.disabled) return;
          b.disabled = true;
          try {
            const r = await N.api.resgatar(token, c);
            if (!r.ok) { $("#cod-e", m).textContent = r.motivo === "espera" ? "Muitas tentativas. Espere 15 minutos." : "Código não reconhecido ou já usado."; N.som.tocar("erro"); return; }
            sessao.premium = true; sessao.premium_ate = r.premium_ate; N.guarda.por(K.sessao, sessao);
            dados.vistos.premiumAte = r.premium_ate; salvar();   // já comemora aqui, não repete
            N.folha.fechar(); N.som.tocar("festa"); N.som.vibrar([30, 60, 30, 60, 60]); pintar(); reagir("amor"); N.confete(70);
            N.aviso("Premium ativo até " + dataFim() + ".");
          } catch (e) { $("#cod-e", m).textContent = "Sem conexão agora. Tente de novo."; }
          finally { b.disabled = false; }
        };
      });
  }

  function folhaDividas() {
    evento("plano_dividas");
    let metodo = "juros", extra = dados.vistos.extra || 0;
    const desenhar = () => {
      const plano = dados.dividas.length ? M.planoDividas(dados.dividas, extra, metodo) : null;
      N.folha.abrir("Plano de dívidas",
        (dados.dividas.length ? '<ul class="lista">' + dados.dividas.map((d) => "<li><div><b>" + esc(d.nome) + "</b><small>" + String(d.juros).replace(".", ",") + "% ao mês · paga " + R(d.pagamento) + "</small></div><span>" + R(d.saldo) + '</span><button type="button" class="redondo" data-div="' + d.id + '" aria-label="Apagar ' + esc(d.nome) + '">' + icone("lixo") + "</button></li>").join("") + "</ul>" : '<p class="vazio">Cadastre a primeira dívida para ver o plano.</p>') +
        (plano ? '<label class="campo"><span>Quanto a mais consegue pagar por mês</span><input class="entrada" id="d-extra" data-sem-enter placeholder="R$ 0,00"></label>' +
          '<div class="opcoes"><button type="button" class="opcao" data-met="juros" aria-pressed="' + (metodo === "juros") + '">Maior juro primeiro</button><button type="button" class="opcao" data-met="menor" aria-pressed="' + (metodo === "menor") + '">Menor dívida primeiro</button></div>' +
          (plano.possivel ? '<div class="bloco"><h3>Tudo quitado em ' + plano.meses + (plano.meses === 1 ? " mês" : " meses") + "</h3><p>Juros no caminho: " + R(plano.juros) + "</p><ol>" + plano.ordem.map((o) => "<li>" + esc(o.nome) + ": mês " + o.quitadaEm + "</li>").join("") + "</ol></div>"
            : '<div class="bloco alerta"><h3>Com esses valores a dívida não acaba</h3><p>Os juros crescem mais rápido que o pagamento. Vale tentar renegociar com quem você deve.</p></div>') : "") +
        '<details><summary class="elo">Adicionar dívida</summary><div class="grade"><label class="campo"><span>Nome</span><input class="entrada" id="d-nome" maxlength="30" placeholder="Ex.: cartão"></label><label class="campo"><span>Quanto deve</span><input class="entrada" id="d-saldo" placeholder="R$ 0,00"></label><div class="dupla"><label class="campo"><span>Juros % ao mês</span><input class="entrada" id="d-juros" inputmode="decimal" placeholder="12"></label><label class="campo"><span>Paga por mês</span><input class="entrada" id="d-pag" placeholder="R$ 0,00"></label></div><p class="erro-campo" id="d-erro" role="alert"></p><button type="button" class="botao" id="d-ok" data-som="nao">Salvar dívida</button></div></details>' +
        '<p class="suave">É uma simulação com os números que você digitar. Não é consultoria financeira.</p>',
        (m) => {
          const saldo = N.campoDinheiro($("#d-saldo", m), 0), pag = N.campoDinheiro($("#d-pag", m), 0);
          if (!dados.dividas.length) $("details", m).open = true;
          if (plano) {
            const ex = N.campoDinheiro($("#d-extra", m), extra);
            $("#d-extra", m).onchange = () => { extra = ex(); dados.vistos.extra = extra; salvar(); desenhar(); };
          }
          $$("[data-met]", m).forEach((b) => (b.onclick = () => { metodo = b.dataset.met; desenhar(); }));
          $$("[data-div]", m).forEach((b) => (b.onclick = () => { dados.dividas = dados.dividas.filter((d) => d.id !== b.dataset.div); salvar(); desenhar(); }));
          $("#d-ok", m).onclick = () => {
            const nome = $("#d-nome", m).value.trim(), juros = parseFloat($("#d-juros", m).value.replace(",", "."));
            if (!nome || !saldo() || !pag() || !(juros >= 0 && juros <= 40)) { $("#d-erro", m).textContent = "Preencha tudo. Juros entre 0 e 40% ao mês."; N.som.tocar("erro"); return; }
            dados.dividas.push({ id: N.id(), nome, saldo: saldo(), juros, pagamento: pag() }); salvar(); N.som.tocar("sucesso"); desenhar();
          };
        });
    };
    desenhar();
  }

  function folhaResumo() {
    evento("resumo_mes");
    const mes = hoje.slice(0, 7);
    const doMes = dados.gastos.filter((g) => g.data.startsWith(mes));
    const porCat = Object.entries(doMes.reduce((m, g) => ((m[g.cat] = (m[g.cat] || 0) + g.valor), m), {})).sort((a, b) => b[1] - a[1]);
    const total = doMes.reduce((s, g) => s + g.valor, 0), maior = porCat.length ? porCat[0][1] : 1;
    const meses = M.porMes(dados, hoje, 6);
    N.folha.abrir("Resumo do mês",
      '<p class="preco">' + R(total) + "<small> em gastos anotados</small></p>" +
      (porCat.length ? '<ul class="barras">' + porCat.map(([c, v]) => "<li><span>" + esc(c) + "</span><i><b style=\"width:" + Math.max(3, (v / maior) * 100) + '%"></b></i><em>' + R(v) + "</em></li>").join("") + "</ul>" : '<p class="vazio">Nenhum gasto anotado neste mês.</p>') +
      '<h3>Próximos 6 meses</h3><ul class="lista">' + meses.map((x) => "<li><div><b>" + MES[+x.mes.slice(5) - 1] + " " + x.mes.slice(0, 4) + "</b><small>entra " + R(x.entra) + " · contas " + R(x.contas) + "</small></div><span" + (x.saldo < 0 ? ' class="negativo"' : "") + ">" + R(x.saldo) + "</span></li>").join("") + "</ul>" +
      '<p class="suave">O saldo previsto não inclui gastos do dia a dia.</p>' +
      '<button type="button" class="botao largo" id="csv">Baixar planilha dos gastos</button>',
      (m) => ($("#csv", m).onclick = () => {
        const linhas = ["data;categoria;valor"].concat(dados.gastos.map((g) => g.data + ";" + g.cat + ";" + (g.valor / 100).toFixed(2).replace(".", ",")));
        entregar("nuvi-gastos.csv", "﻿" + linhas.join("\n"), "text/csv");
      }));
  }

  async function entregar(nome, texto, tipo) {
    if (window.NUVI_SEM_DOWNLOAD) {
      const ok = await N.copiar(texto);
      return N.aviso(ok ? "Copiado. Cole onde quiser guardar." : "Não consegui copiar neste navegador.");
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([texto], { type: tipo }));
    a.download = nome; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    N.aviso("Arquivo gerado: " + nome);
  }

  function folhaTema() {
    N.folha.abrir("Temas do céu", '<div class="previa-tema ceu" id="pt" data-clima="sol" data-tema="' + esc(dados.tema || "") + '"><div class="nuvi-veredito" id="pt-n"></div></div>' +
      '<div class="opcoes">' + TEMAS.map(([v, t]) => '<button type="button" class="opcao" data-opcao-tema="' + v + '" aria-pressed="' + ((dados.tema || "") === v) + '">' + t + "</button>").join("") + "</div>" +
      '<p class="suave">O tema vale para o céu limpo e nublado. Chuva e temporal continuam escuros, para o aviso não passar batido.</p>', (m) => {
      const n = vestir(N.nuvem($("#pt-n", m), { humor: "feliz", cena: false }));
      $$("[data-opcao-tema]", m).forEach((b) => (b.onclick = () => {
        dados.tema = b.dataset.opcaoTema; salvar();
        $$("[data-opcao-tema]", m).forEach((x) => x.setAttribute("aria-pressed", x === b));
        $("#pt", m).dataset.tema = dados.tema; document.body.dataset.tema = dados.tema;
        n.reagir("pulo"); N.som.tocar("nuvem");
      }));
    });
  }

  function folhaOpiniao() {
    let nota = 0;
    N.folha.abrir("O que podemos melhorar?",
      '<div class="opcoes">' + [[3, "Estou gostando"], [2, "Mais ou menos"], [1, "Não gostei"]].map(([v, t]) => '<button type="button" class="opcao" data-nota="' + v + '" aria-pressed="false">' + t + "</button>").join("") + "</div>" +
      '<label class="campo"><span>Escreva sua ideia ou o que atrapalhou</span><textarea class="entrada" id="op" maxlength="600"></textarea></label><p class="suave">Não coloque senhas nem dados pessoais.</p><p class="erro-campo" id="op-e" role="alert"></p><button type="button" class="botao largo" id="op-ok" data-som="nao">Enviar</button>', (m) => {
        $$("[data-nota]", m).forEach((b) => (b.onclick = () => { nota = +b.dataset.nota; $$("[data-nota]", m).forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
        $("#op-ok", m).onclick = async () => {
          const t = $("#op", m).value.trim();
          if (t.length < 2) { $("#op-e", m).textContent = "Escreva pelo menos uma palavra."; N.som.tocar("erro"); return; }
          const b = $("#op-ok", m);
          if (b.disabled) return;
          b.disabled = true;
          try {
            const r = await N.api.opiniao(token, t, nota);
            if (!r.ok) throw new Error("recusado");
            evento("opiniao"); N.folha.fechar(); N.som.tocar("sucesso"); N.aviso("Recebido. Obrigado!");
          } catch (e) { $("#op-e", m).textContent = "Não consegui enviar agora. Tente mais tarde."; N.som.tocar("erro"); b.disabled = false; }
        };
      });
  }

  function folhaLembrete() {
    const d = M.mais(hoje, 1).replace(/-/g, "");
    const url = "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent("Conferir a previsão no Nuvi") +
      "&details=" + encodeURIComponent(location.href.split("#")[0]) + "&dates=" + d + "T200000/" + d + "T200500&ctz=America/Sao_Paulo&recur=" + encodeURIComponent("RRULE:FREQ=DAILY");
    const atalho = noIphoneForaDoIcone()
      ? "No iPhone, um ícone novo na tela inicial começa vazio. Antes de criar, baixe uma cópia em Meu Nuvi, Meus dados, e peça um novo convite no WhatsApp."
      : 'Para abrir o Nuvi como aplicativo, use "Adicionar à tela inicial" no menu do navegador.';
    N.folha.abrir("Lembrete diário", '<p>Cria um aviso todo dia às 20h na Agenda Google. Você pode mudar o horário lá.</p><a class="botao largo" id="lemb" target="_blank" rel="noopener" href="' + esc(url) + '">Colocar na agenda</a><p class="suave">' + atalho + "</p>", (m) => ($("#lemb", m).onclick = () => evento("lembrete")));
  }

  function fazerCopia() {
    dados.vistos.copia = hoje; salvar(); evento("backup");
    entregar("nuvi-copia-" + hoje + ".json", JSON.stringify(dados), "application/json");
  }

  function folhaDados() {
    N.folha.abrir("Meus dados",
      "<p>Seus valores ficam só neste aparelho. Faça uma cópia de vez em quando.</p>" +
      '<button type="button" class="botao largo" id="bk">Fazer cópia de segurança</button>' +
      '<details><summary class="elo">Restaurar uma cópia</summary><div class="grade"><textarea class="entrada" id="rs" aria-label="Cole aqui a cópia" placeholder="Cole aqui o conteúdo da cópia"></textarea><input type="file" id="rs-arq" accept=".json,application/json" aria-label="Ou escolha o arquivo da cópia"><p class="erro-campo" id="rs-e" role="alert"></p><button type="button" class="botao claro" id="rs-ok">Restaurar</button></div></details>' +
      '<details><summary class="elo perigo">Apagar tudo</summary><div class="grade"><p>Apaga contas, gastos e o seu registro de uso. Não dá para desfazer, e você vai precisar de um novo acesso para entrar de novo.</p><p class="erro-campo" id="ap-e" role="alert"></p><button type="button" class="botao escuro" id="apagar-tudo">Apagar tudo agora</button></div></details>',
      (m) => {
        $("#bk", m).onclick = fazerCopia;
        const botao = $("#rs-ok", m);
        let pronta = null;
        const desarmar = () => { pronta = null; botao.textContent = "Restaurar"; $("#rs-e", m).textContent = ""; };
        $("#rs", m).oninput = desarmar;
        $("#rs-arq", m).onchange = async (e) => { if (e.target.files[0]) { $("#rs", m).value = await e.target.files[0].text(); desarmar(); } };
        botao.onclick = () => {
          if (pronta) { dados = pronta; salvar(); N.folha.fechar(); principal(); N.aviso("Cópia restaurada."); return; }
          try {
            pronta = limparCopia(JSON.parse($("#rs", m).value));
            $("#rs-e", m).textContent = "A cópia tem " + pronta.contas.length + " conta(s) e " + pronta.gastos.length + " gasto(s). Ela substitui o que está no app agora.";
            botao.textContent = "Confirmar: substituir";
          } catch (e) { pronta = null; $("#rs-e", m).textContent = "Esse conteúdo não é uma cópia do Nuvi."; N.som.tocar("erro"); }
        };
        const limparAparelho = (aviso) => {
          if (nuvi) nuvi.reagir("tristeza");
          [K.token, K.dados, K.sessao, "nuvi_visitante"].forEach((k) => N.guarda.tirar(k));
          token = null; dados = null; sessao = Object.assign({}, SESSAO_PADRAO); aba = "hoje";
          porta(aviso);
        };
        let soAqui = false;
        $("#apagar-tudo", m).onclick = async () => {
          if (soAqui) return limparAparelho("Apagado neste aparelho.");
          const b = $("#apagar-tudo", m);
          b.disabled = true;
          try {
            await N.api.apagar(token, N.guarda.ler("nuvi_visitante", null));
            limparAparelho("Tudo apagado.");
          } catch (e) {
            // sem servidor, não fingimos que apagou tudo
            soAqui = true; b.disabled = false; b.textContent = "Apagar só neste aparelho";
            $("#ap-e", m).textContent = "Sem conexão: não consegui apagar o registro de uso no servidor. Tente de novo com internet, ou apague só o que está aqui.";
          }
        };
      });
  }

  /* uma cópia colada pela pessoa só entra se tiver o formato certo */
  function limparCopia(c) {
    const num = (v) => Number.isFinite(v) ? Math.max(-1e11, Math.min(1e11, Math.round(v))) : 0;
    const pos = (v) => Math.max(0, num(v));
    const faixa = (v, a, b, padrao) => (Number.isFinite(v) && num(v) >= a && num(v) <= b ? num(v) : padrao);
    const txt = (v, n) => String(v ?? "").slice(0, n || 40);
    const ehData = (v) => typeof v === "string" && /^20\d\d-\d\d-\d\d$/.test(v) && M.iso(M.data(v)) === v;
    const data = (v) => (ehData(v) ? v : M.hoje());
    const datas = (v) => lista(v).filter(ehData);
    const id = (v) => txt(v, 40).replace(/[^A-Za-z0-9-]/g, "") || N.id();
    const lista = (v) => (Array.isArray(v) ? v.slice(0, 2000) : []);
    if (!c || c.v !== 1 || !Array.isArray(c.contas)) throw new Error("formato");
    return {
      v: 1, nome: txt(c.nome, 24), criadoEm: data(c.criadoEm), saldo: num(c.saldo), configurado: true,
      rendas: lista(c.rendas).slice(0, 3).map((r) => ({ id: id(r.id), nome: txt(r.nome), freq: ["mensal", "quinzenal", "semanal", "varia"].includes(r.freq) ? r.freq : "varia", valor: pos(r.valor), dia: faixa(r.dia, 1, 31, 5), dia2: faixa(r.dia2, 1, 31, 20), semana: faixa(r.semana, 0, 6, 5), resolvidas: datas(r.resolvidas) })),
      contas: lista(c.contas).map((x) => {
        const total = faixa(x.total, 1, 420, 0), tipo = ["mensal", "unica"].includes(x.tipo) ? x.tipo : x.tipo === "parcelada" && total ? "parcelada" : "unica";
        return { id: id(x.id), nome: txt(x.nome, 30), valor: pos(x.valor), tipo, inicio: data(x.inicio), dia: faixa(x.dia, 1, 31, M.data(data(x.inicio)).getDate()), total: tipo === "parcelada" ? total : 0, jaPagas: tipo === "parcelada" ? faixa(x.jaPagas, 0, total, 0) : 0, pagas: datas(x.pagas) };
      }),
      gastos: lista(c.gastos).filter((g) => ehData(g.data)).map((g) => ({ id: id(g.id), valor: pos(g.valor), cat: txt(g.cat, 20), data: g.data })),
      metas: lista(c.metas).map((g) => ({ id: id(g.id), nome: txt(g.nome, 30), alvo: pos(g.alvo) || 1, guardado: pos(g.guardado) })),
      dividas: lista(c.dividas).map((d) => ({ id: id(d.id), nome: txt(d.nome, 30), saldo: pos(d.saldo), juros: Math.max(0, Math.min(40, Number(d.juros) || 0)), pagamento: pos(d.pagamento) })),
      diasVistos: datas(c.diasVistos).slice(-90), tema: TEMAS.some((t) => t[0] === c.tema) ? c.tema : "", vistos: {},
      visual: { enfeite: txt((c.visual || {}).enfeite, 12), brilho: txt((c.visual || {}).brilho, 12) || "classico", medalha: txt((c.visual || {}).medalha, 20), efeito: txt((c.visual || {}).efeito, 12) }
    };
  }

  /* ---------- início ---------- */
  async function atualizarSessao(abriu) {
    const r = await N.api.sessao(token, abriu !== false);
    if (!r.ok) return false;
    const novas = r.novas || [];
    sessao = Object.assign({}, SESSAO_PADRAO, r);
    delete sessao.ok; delete sessao.novas;
    N.guarda.por(K.sessao, sessao);
    pintarChip();
    if (novas.length && $("#palco")) setTimeout(() => celebrarMedalhas(novas), 1600);
    setTimeout(celebrarPremium, 1200);
    return true;
  }

  function revalidar() {
    atualizarSessao(true).then((ok) => {
      if (!ok) { N.guarda.tirar(K.token); token = null; porta("Seu acesso expirou. Digite a palavra-chave de novo."); }
      else if ($("#folha") && !$(".fundo-folha")) pintar();
    }).catch(() => { /* sem internet: segue com o que está no aparelho */ });
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") { ultimaVez = Date.now(); return; }
    if (!token || !dados || !dados.configurado || !$("#folha")) return;
    if (M.hoje() !== hoje) { hoje = M.hoje(); verDia(); pintar(); }
    const fora = Date.now() - ultimaVez;
    if (fora > 30 * 60000) revalidar();
    // voltou do WhatsApp: vê se o Premium já chegou (sem contar como um novo acesso)
    else if (fora > 10000) atualizarSessao(false).then((ok) => { if (ok && !$(".fundo-folha")) pintar(); }).catch(() => {});
  });

  // o dia virou com o app aberto na tela
  setInterval(() => {
    if (!token || !dados || !dados.configurado || !$("#folha") || document.visibilityState !== "visible" || M.hoje() === hoje) return;
    hoje = M.hoje(); verDia(); pintar();
  }, 60000);

  // outra aba mudou os dados: usa a versão nova em vez de gravar por cima
  window.addEventListener("storage", (e) => {
    if (e.key === K.token && !e.newValue) return location.reload();
    if (e.key !== K.dados || !e.newValue || !token || !$("#folha")) return;
    dados = N.guarda.ler(K.dados, dados);
    N.folha.fechar(true); pintar();
  });

  let largura = window.innerWidth, espera = null;
  window.addEventListener("resize", () => {
    if (window.innerWidth === largura) return;
    largura = window.innerWidth;
    clearTimeout(espera);
    espera = setTimeout(() => { if ($("#grafico")) grafico($("#grafico")); }, 200);
  });

  if (!token || soPainel()) porta();
  else {
    if (dados && dados.configurado) principal(); else boasVindas();
    revalidar();
  }
})();
