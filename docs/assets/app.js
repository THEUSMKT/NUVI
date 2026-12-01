/* Nuvi · o sisteminha. Os valores ficam só neste aparelho; ao servidor vão apenas nomes de ações. */
(function () {
  const N = window.Nuvi, M = N.motor, $ = N.$, $$ = N.$$, esc = N.esc, R = N.reais;
  const raiz = $("#raiz");
  const K = { token: "nuvi_token", dados: "nuvi_dados", sessao: "nuvi_sessao" };
  const SESSAO_PADRAO = { premium: false, premium_ate: null, premium_liberado: false, preco: "14,99", recado: "", link_grupo: "" };

  let token = N.guarda.ler(K.token, null);
  let dados = N.guarda.ler(K.dados, null);
  let sessao = Object.assign({}, SESSAO_PADRAO, N.guarda.ler(K.sessao, {}));
  let aba = "hoje", hoje = M.hoje(), nuvi = null, horizonte = 30, ultimaVez = Date.now(), valorAnterior = null;

  // Premium é por mês: vale até a data que o servidor informou, mesmo sem internet
  const fimPremium = () => Date.parse(sessao.premium_ate || "") || 0;
  const premium = () => !!sessao.premium && fimPremium() > Date.now();
  const venceu = () => !premium() && fimPremium() > 0 && fimPremium() <= Date.now();
  const diasDePremium = () => Math.ceil((fimPremium() - Date.now()) / 86400000);
  const dataFim = () => new Date(fimPremium()).toLocaleDateString("pt-BR");
  const temPremium = () => premium() || venceu() || !!sessao.premium_liberado;   // mostra a vitrine
  const evento = (nome) => { if (token) N.api.evento(token, nome).catch(() => {}); };
  const salvar = () => { if (!N.guarda.por(K.dados, dados)) N.aviso("Este navegador não está guardando os dados."); };
  const novosDados = () => ({ v: 1, nome: "", criadoEm: M.hoje(), saldo: 0, rendas: [], contas: [], gastos: [], metas: [], dividas: [], diasVistos: [], tema: "", vistos: {}, configurado: false });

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
    mais: '<path d="M4 7h16M4 12h16M4 17h10"/>',
    gota: '<path d="M12 3c4 5 6.5 8.5 6.5 11.5a6.5 6.5 0 0 1-13 0C5.500 11.5 8 8 12 3z"/>',
    ok: '<path d="M5 12.5l4.5 4.5L19 7.500"/>',
    lixo: '<path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/>',
    seta: '<path d="M9 5l7 7-7 7"/>',
    soma: '<path d="M12 5v14M5 12h14"/>',
    som: '<path d="M4 9.5h3.500L12 5.500v13l-4.500-4H4zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
    mudo: '<path d="M4 9.5h3.500L12 5.500v13l-4.500-4H4zM16 9.500l5 5M21 9.500l-5 5"/>'
  };
  const logo = () => '<span class="logo">' + N.MARCA + "Nuvi</span>";
  const TEMAS = [["", "Padrão"], ["crepusculo", "Crepúsculo"], ["oceano", "Oceano"], ["grafite", "Grafite"]];
  const icone = (n) => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + I[n] + "</svg>";

  /* ---------- porta (palavra-chave) ---------- */
  function noIphoneForaDoIcone() {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const noIcone = navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches;
    return ios && !noIcone && location.protocol === "https:";
  }

  function porta(mensagem) {
    N.folha.fechar(true);
    const convite = (location.hash.match(/convite=([A-Za-z0-9-]+)/) || [])[1] || "";
    document.body.dataset.clima = "nublado";
    document.body.dataset.tema = "";
    raiz.innerHTML =
      '<main class="ceu cheia"><div class="porta-marca">' + logo() + '<div class="nuvi-porta" id="nuvi-porta"></div></div>' +
      '<div class="cartao-porta"><h1>Entrar no Nuvi</h1>' +
      '<p class="suave" id="porta-texto">' + (convite ? (noIphoneForaDoIcone() ? "Seu convite chegou. Leia o aviso abaixo antes de entrar." : "Seu convite já está preenchido. É só entrar.") : "Digite a palavra-chave que você recebeu.") + "</p>" +
      '<form id="form-porta" novalidate><label class="campo" for="palavra"><span>Palavra-chave</span>' +
      '<input class="entrada" id="palavra" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="60" value="' + esc(convite) + '"></label>' +
      '<p class="erro-campo" id="erro-porta" role="alert">' + esc(mensagem || "") + "</p>" +
      '<button class="botao largo" type="submit" data-som="nao">Entrar</button></form>' +
      (N.api.modo === "demo" ? '<p class="dica">Demonstração: a palavra é <b>' + esc(N.cfg.demoAcesso) + "</b></p>" : "") +
      // No iPhone o ícone da tela inicial guarda dados separados do Safari: avisar antes de entrar.
      (noIphoneForaDoIcone() ? '<p class="dica">No iPhone? Antes de entrar, abra no Safari, toque em <b>Compartilhar</b> e em <b>Adicionar à Tela de Início</b>. Depois abra pelo ícone e digite ' +
        (convite ? "o código <b>" + esc(convite) + "</b>" : "a sua palavra") + ". Assim seus dados não se perdem.</p>" : "") +
      "</div></main>";
    const n = N.nuvem($("#nuvi-porta"), { humor: "dormindo" });
    $("#palavra").addEventListener("input", () => { n.humor("tranquilo"); N.som.tocar("tecla", $("#palavra").value.length % 8); });
    $("#form-porta").onsubmit = async (e) => {
      e.preventDefault();
      const palavra = $("#palavra").value.trim();
      if (!palavra) { $("#erro-porta").textContent = "Digite a palavra-chave que você recebeu."; N.som.tocar("erro"); return; }
      const b = $("#form-porta button");
      b.disabled = true;
      N.som.tocar("toque");
      try {
        const r = await N.api.entrar(palavra);
        if (!r.ok) {
          $("#erro-porta").textContent = r.motivo === "espera"
            ? "Muitas tentativas. Espere 15 minutos e tente de novo."
            : "Palavra-chave não reconhecida. Confira no WhatsApp e tente de novo.";
          n.humor("preocupado").pular(); N.som.tocar("erro"); b.disabled = false;
          return;
        }
        token = r.token;
        N.guarda.por(K.token, token);
        try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* ok */ }
        n.humor("festa").pular(); N.som.tocar("sucesso"); N.som.vibrar([20, 40, 20]);
        await atualizarSessao(true).catch(() => {});
        setTimeout(() => (dados && dados.configurado ? principal() : boasVindas()), 750);
      } catch (erro) {
        $("#erro-porta").textContent = "Sem conexão agora. Verifique a internet e tente de novo.";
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
      '<main class="boas"><header class="ceu"><div class="topo">' + logo() + '<div class="nuvi-boas" id="nuvi-boas"></div></div>' +
      '<div class="andamento" id="andamento"><i></i><i></i><i></i><i></i></div><h1 id="titulo" tabindex="-1"></h1><p id="sub"></p></header>' +
      '<form class="corpo-boas" id="form-boas" novalidate><div id="campos"></div><p class="erro-campo" id="erro" role="alert"></p>' +
      '<button class="botao largo" id="seguir" type="submit" data-som="aba">Continuar</button>' +
      '<button class="elo" type="button" id="volta" data-som="apagar">Voltar</button></form></main>';
    const n = N.nuvem($("#nuvi-boas"), { humor: "feliz" });

    function pintar() {
      $$("#andamento i").forEach((el, i) => (el.className = i <= passo ? "feito" : ""));
      $("#erro").textContent = "";
      $("#volta").hidden = passo === 0;
      const c = $("#campos");
      $("#seguir").textContent = passo === 3 ? "Ver minha previsão" : "Continuar";
      if (passo === 0) {
        $("#titulo").textContent = "Vamos montar sua previsão";
        $("#sub").textContent = "São 4 passos, cerca de 1 minuto.";
        c.innerHTML = '<label class="campo"><span>Seu nome ou apelido</span><input class="entrada" id="nome" maxlength="24" autocomplete="given-name" value="' + esc(dados.nome) + '"></label>';
      } else if (passo === 1) {
        $("#titulo").textContent = "Quanto você tem hoje?";
        $("#sub").textContent = "Some conta e carteira. Pode ser aproximado.";
        c.innerHTML = '<label class="campo"><span class="so-leitor">Dinheiro agora</span><input class="entrada grande" id="saldo" placeholder="R$ 0,00"></label>' + marcaVermelho("negativo", dados.saldo < 0);
        const v = N.campoDinheiro($("#saldo"), Math.abs(dados.saldo));
        lerCampo = () => ($("#negativo").checked ? -v() : v());
      } else if (passo === 2) {
        $("#titulo").textContent = "Quando o dinheiro entra?";
        $("#sub").textContent = "Salário, benefício ou pró-labore: o principal.";
        const r = dados.rendas[0] || {};
        freq = r.freq || freq;
        c.innerHTML = camposRenda(r, freq);
        lerCampo = ligarRenda(c, (f) => (freq = f));
      } else {
        $("#titulo").textContent = "Quais contas vêm por aí?";
        $("#sub").textContent = "Toque para adicionar. Dá para incluir mais depois.";
        const pintarContas = () => {
          c.innerHTML = '<div class="opcoes">' + ["Aluguel", "Luz", "Água", "Internet", "Celular", "Cartão", "Parcela", "Outra"]
            .map((x) => '<button type="button" class="opcao" data-nova="' + x + '">+ ' + x + "</button>").join("") + "</div>" +
            '<ul class="lista">' + dados.contas.map((x) => '<li><div><b>' + esc(x.nome) + "</b><small>vence " + quando(x.inicio) + "</small></div><span>" + R(x.valor) + '</span><button type="button" class="redondo" data-tirar="' + x.id + '" aria-label="Remover ' + esc(x.nome) + '">' + icone("lixo") + "</button></li>").join("") + "</ul>";
          $$("[data-nova]", c).forEach((b) => (b.onclick = () => formConta(null, b.dataset.nova, pintarContas)));
          $$("[data-tirar]", c).forEach((b) => (b.onclick = () => { dados.contas = dados.contas.filter((x) => x.id !== b.dataset.tirar); salvar(); pintarContas(); }));
        };
        pintarContas();
      }
      $("#titulo").focus({ preventScroll: true });
    }

    $("#volta").onclick = () => { passo--; pintar(); };
    $("#form-boas").onsubmit = (e) => {
      e.preventDefault();
      const erro = (t) => { $("#erro").textContent = t; N.som.tocar("erro"); n.humor("atento").pular(); };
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
        nuvi.pular();
        N.aviso("Sua primeira previsão está pronta, " + dados.nome + ".");
        return;
      }
      salvar();
      passo++;
      n.humor("feliz").pular();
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
    valorAnterior = null;
    raiz.innerHTML =
      '<div class="app">' +
      '<header class="ceu palco" id="palco">' +
      '<div class="topo">' + logo() + '<button type="button" class="icone-botao" id="som" data-som="nao"></button></div>' +
      '<div class="resumo-topo"><div class="saudacao"><p id="ola"></p><p class="clima-nome" id="clima"></p></div><div class="nuvi-palco" id="nuvi"></div></div>' +
      '<div class="leitura" aria-live="polite"><p class="legenda" id="legenda"></p><p class="valor" id="valor"></p><p class="explica" id="explica"></p></div>' +
      '<button type="button" class="saldo" id="saldo"></button>' +
      "</header>" +
      '<main class="folha" id="folha"></main>' +
      '<nav class="barra" aria-label="Partes do Nuvi">' +
      [["hoje", "Hoje"], ["contas", "Contas"], ["gastei", "Gastei"], ["guardar", "Guardar"], ["mais", "Mais"]].map(([id, nome], i) =>
        id === "gastei"
          ? '<button type="button" class="gastei" id="gastei" data-som="abrir"><span>' + icone("soma") + "</span>Gastei</button>"
          : '<button type="button" data-aba="' + id + '" data-som="aba" data-som-arg="' + i + '">' + icone(id) + nome + "</button>").join("") +
      "</nav></div>";
    nuvi = N.nuvem($("#nuvi"), { humor: "feliz" });
    $$("[data-aba]").forEach((b) => (b.onclick = () => irPara(b.dataset.aba)));
    $("#gastei").onclick = folhaGasto;
    $("#saldo").onclick = folhaSaldo;
    $("#som").onclick = () => { N.som.alternar(); pintarSom(); };
    pintarSom();
    verDia();
    irPara(aba);
    // pede ao navegador para não apagar os dados quando faltar espaço
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }

  function verDia() {
    if (!dados.diasVistos.includes(hoje)) {
      dados.diasVistos = dados.diasVistos.concat(hoje).slice(-90);
      salvar();
      const n = M.sequencia(dados.diasVistos, hoje);
      if ([3, 7, 14, 30, 60].includes(n)) setTimeout(() => { N.som.tocar("festa"); if (nuvi) nuvi.humor("festa").pular(); N.aviso(n + " dias de acompanhamento seguidos."); setTimeout(pintarCeu, 2600); }, 900);
    }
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
    nuvi.humor(N.humorDoCeu[r.clima]);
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
    h += '<section class="bloco"><h2>' + seq + (seq === 1 ? " dia" : " dias") + ' de acompanhamento</h2><div class="semana">' +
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
    $$("[data-h]", f).forEach((b) => (b.onclick = () => { horizonte = +b.dataset.h; pintar(); }));
    $("#em-lista").onclick = folhaLista;
    $("#comprar").onclick = folhaComprar;
    $("#sem-gasto").onclick = () => {
      dados.vistos.semGasto = hoje; salvar(); evento("sem_gasto");
      N.som.tocar("festa"); pintar(); nuvi.humor("festa").pular(); setTimeout(pintarCeu, 2200);
    };
    ligarContas(f);
    $$("[data-apagar]", f).forEach((b) => (b.onclick = () => {
      const g = dados.gastos.find((x) => x.id === b.dataset.apagar);
      dados.gastos = dados.gastos.filter((x) => x !== g); dados.saldo += g.valor; salvar(); pintar();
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
      N.som.tocar("sucesso"); N.som.vibrar([12, 30, 24]); nuvi.pular();
      c.pagas.push(data); dados.saldo -= c.valor; salvar(); evento("conta_paga");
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
        if (conta) $("#c-apagar", m).onclick = () => { dados.contas = dados.contas.filter((c) => c !== conta); salvar(); N.folha.fechar(); depois(); N.aviso("Conta apagada", { rotulo: "Desfazer", fazer: () => { dados.contas.push(conta); salvar(); pintar(); } }); };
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
        N.folha.fechar(); N.som.tocar("festa"); pintar(); nuvi.humor("festa").pular(); setTimeout(pintarCeu, 2200);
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
          const g = { id: N.id(), valor: c, cat, data: hoje };
          dados.gastos.push(g); dados.gastos = dados.gastos.slice(-1500);
          dados.saldo -= c; delete dados.vistos.semGasto; salvar(); evento("gasto_novo");
          N.folha.fechar(); N.som.tocar("gota"); N.som.vibrar(30); pintar(); nuvi.pular(); chover();
          const r = M.resumo(dados, hoje);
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
        dados.saldo = $("#s-neg", m).checked ? -v() : v();
        // o que foi marcado já está no valor digitado: só registra, sem somar nem descontar
        $$("[data-ja-conta]", m).filter((x) => x.checked).forEach((x) => {
          const o = contas[+x.dataset.jaConta], c = dados.contas.find((y) => y.id === o.contaId);
          if (c && !c.pagas.includes(o.data)) { c.pagas.push(o.data); evento("conta_paga"); }
        });
        $$("[data-ja-renda]", m).filter((x) => x.checked).forEach((x) => resolverRenda(rendas[+x.dataset.jaRenda]));
        salvar(); evento("saldo_conferido"); N.folha.fechar(); N.som.tocar("sucesso"); pintar(); nuvi.pular();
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
          const T = { cabe: ["Cabe", "feliz", "sucesso", "sol"], aperta: ["Cabe, mas aperta", "atento", "nuvem", "nublado"], nao: ["Agora não cabe", "tempestade", "erro", "tempestade"] }[s.veredito];
          $("#p-res", m).innerHTML = '<div class="veredito ceu" data-clima="' + T[3] + '"><div class="nuvi-veredito" id="p-nuvi"></div><h3>' + T[0] + "</h3></div>" +
            '<ul class="lista"><li><div><b>Pra gastar por dia</b><small>hoje era ' + R(s.antes.porDia) + "</small></div><span>" + R(s.depois.porDia) + "</span></li>" +
            '<li><div><b>Ponto mais baixo</b><small>' + quando(s.menorDepois.data) + "</small></div><span" + (s.menorDepois.saldo < 0 ? ' class="negativo"' : "") + ">" + R(s.menorDepois.saldo) + "</span></li>" +
            (parcelas > 1 ? "<li><div><b>Cada parcela</b></div><span>" + R(s.parcela) + "</span></li>" : "") + "</ul>" +
            (s.menorAntes.saldo < 0 ? '<p class="suave"><b>Mesmo sem essa compra o dinheiro já ficaria negativo.</b></p>' : "") +
            '<p class="suave">Conta feita com o que está cadastrado aqui' + (s.antes.media ? " e com o seu ritmo de " + R(s.antes.media) + " por dia no próximo mês" : "") + '. A decisão é sua.</p>';
          N.nuvem($("#p-nuvi", m), { humor: T[1] }).pular();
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
          dados.metas.push({ id: N.id(), nome, alvo: alvo(), guardado: 0 }); salvar(); evento("meta_nova"); N.folha.fechar(); N.som.tocar("sucesso"); pintar();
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
          g.guardado += sinal * q; dados.saldo -= sinal * q; salvar(); evento("guardou"); N.folha.fechar(); pintar();
          N.som.tocar(completou ? "festa" : sinal > 0 ? "sucesso" : "gota");
          nuvi.pular();
          if (completou) { nuvi.humor("festa"); N.aviso("Meta do guarda-chuva atingida."); setTimeout(pintarCeu, 2600); }
        };
      });
    };
    $$("[data-por]", f).forEach((b) => (b.onclick = () => mover(b.dataset.por, 1)));
    $$("[data-tirar]", f).forEach((b) => (b.onclick = () => mover(b.dataset.tirar, -1)));
    $$("[data-fim]", f).forEach((b) => (b.onclick = () => {
      const g = dados.metas.find((x) => x.id === b.dataset.fim);
      dados.metas = dados.metas.filter((x) => x !== g); dados.saldo += g.guardado; salvar(); pintar();
      N.aviso("Apagado. O valor voltou ao saldo.", { rotulo: "Desfazer", fazer: () => { dados.metas.push(g); dados.saldo -= g.guardado; salvar(); pintar(); } });
    }));
  }

  /* ---------- aba Mais ---------- */
  function abaMais(f) {
    const item = (id, titulo, desc, estrela) => '<li><button type="button" class="linha" id="' + id + '"><div><b>' + titulo + (estrela ? ' <em class="selo">Premium</em>' : "") + "</b><small>" + desc + "</small></div>" + icone("seta") + "</button></li>";
    let h = "";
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
    const liga = (id, fn) => { const el = $("#" + id, f); if (el) el.onclick = fn; };
    const premiumOu = (fn) => () => (premium() ? fn() : folhaPremium());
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

  function folhaPremium() {
    evento("abriu_premium");
    const ativo = premium(), vencido = venceu();
    if (!ativo && !vencido && !sessao.premium_liberado) return N.folha.abrir("Premium", "<p>Ainda não está disponível. Quando abrir, avisamos aqui.</p>");
    // renovação e adesão são sempre pelo WhatsApp: ninguém é cobrado automaticamente
    const zap = N.zap(ativo || vencido ? N.cfg.mensagemRenovar : N.cfg.mensagemPremium);
    N.folha.abrir("Nuvi Premium",
      (ativo ? '<p class="situacao">Ativo até <b>' + dataFim() + "</b>. Um novo código soma mais um mês.</p>" :
        (vencido ? '<p class="situacao">Venceu em <b>' + dataFim() + "</b>.</p>" : "") +
        '<ul class="vantagens"><li>Previsão de 6 meses, com mês a mês</li><li>Simular compra parcelada</li><li>Plano para quitar dívidas</li><li>Quantos guarda-chuvas quiser</li><li>Resumo do mês e planilha para baixar</li><li>Temas do céu</li></ul>') +
      '<div><p class="preco">R$ ' + esc(sessao.preco) + "<small> por mês</small></p>" +
      '<p class="suave">Sem cobrança automática. Você renova só se quiser.</p></div>' +
      '<a class="botao largo" id="q-premium" target="_blank" rel="noopener" href="' + esc(zap) + '">' + (ativo || vencido ? "Renovar pelo WhatsApp" : "Quero o Premium") + "</a>" +
      '<label class="campo"><span>Já tem um código?</span><input class="entrada" id="cod" autocapitalize="characters" autocomplete="off" placeholder="NUVI-XXXX-XXXX"></label>' +
      '<p class="erro-campo" id="cod-e" role="alert"></p><button type="button" class="botao largo claro" id="cod-ok" data-som="nao">Ativar com o código</button>',
      (m) => {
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
            N.folha.fechar(); N.som.tocar("festa"); N.som.vibrar([30, 60, 30, 60, 60]); pintar(); nuvi.humor("festa").pular();
            N.aviso("Premium ativo até " + dataFim() + "."); setTimeout(pintarCeu, 2800);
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
      const n = N.nuvem($("#pt-n", m), { humor: "feliz" });
      $$("[data-opcao-tema]", m).forEach((b) => (b.onclick = () => {
        dados.tema = b.dataset.opcaoTema; salvar();
        $$("[data-opcao-tema]", m).forEach((x) => x.setAttribute("aria-pressed", x === b));
        $("#pt", m).dataset.tema = dados.tema; document.body.dataset.tema = dados.tema;
        n.pular(); N.som.tocar("nuvem");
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
      ? "No iPhone, um ícone novo na tela inicial começa vazio. Antes de criar, baixe uma cópia em Mais, Meus dados, e peça um novo convite no WhatsApp."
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
      diasVistos: datas(c.diasVistos).slice(-90), tema: TEMAS.some((t) => t[0] === c.tema) ? c.tema : "", vistos: {}
    };
  }

  /* ---------- início ---------- */
  async function atualizarSessao(abriu) {
    const r = await N.api.sessao(token, abriu !== false);
    if (!r.ok) return false;
    sessao = Object.assign({}, SESSAO_PADRAO, r);
    delete sessao.ok;
    N.guarda.por(K.sessao, sessao);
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
    if (Date.now() - ultimaVez > 30 * 60000) revalidar();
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

  if (!token) porta();
  else {
    if (dados && dados.configurado) principal(); else boasVindas();
    revalidar();
  }
})();
