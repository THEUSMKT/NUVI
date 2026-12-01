(function () {
  const N = window.Nuvi, $ = N.$;
  const PERGUNTAS = [
    { id: "entrada", texto: "Como o dinheiro costuma chegar pra você?", opcoes: [["mes", "Todo mês, em data certa"], ["semana", "Por semana ou quinzena"], ["varia", "Varia: autônomo, bico, comissão"], ["nada", "Não estou recebendo agora"]] },
    { id: "foco", texto: "O que você mais quer organizar?", opcoes: [["contas", "Não esquecer nenhuma conta"], ["gastar", "Saber quanto posso gastar"], ["cartao", "Cartão e parcelas"], ["juntar", "Juntar um dinheiro"]] },
    { id: "rotina", texto: "Dá pra olhar o sisteminha 1 minutinho por dia?", opcoes: [["todo_dia", "Sim, todo dia"], ["as_vezes", "Algumas vezes na semana"], ["dificil", "Acho difícil"]] },
    { id: "preco", texto: "Se ele ajudar de verdade, uma versão completa por R$ " + (N.cfg.preco || "14,99") + " por mês faria sentido?", opcoes: [["sim", "Sim, faria"], ["talvez", "Talvez, quero testar antes"], ["nao", "Não, só se for sempre grátis"]] }
  ];
  const aprovado = (r) => r.entrada !== "nada" && r.rotina !== "dificil" && r.preco !== "nao";

  let visitante = N.guarda.ler("nuvi_visitante", null);
  if (!visitante) { visitante = N.id(); N.guarda.por("nuvi_visitante", visitante); }
  const marcar = (passo) => N.api.funil(visitante, passo).catch(() => {});

  if (N.api.modo === "demo") $("#faixa-demo").hidden = false;
  N.vigiarErros("captacao");
  marcar("visitou");

  $("#preco").textContent = N.cfg.preco || "14,99";

  /* som */
  const botaoSom = $("#botao-som");
  const pintarSom = () => { botaoSom.textContent = N.som.ligado ? "Som ligado" : "Som desligado"; botaoSom.setAttribute("aria-pressed", N.som.ligado); };
  botaoSom.onclick = () => { N.som.alternar(); pintarSom(); };
  pintarSom();

  /* chuva fininha do céu (aparece com chuva e temporal) */
  N.$$(".chuva-ceu").forEach((c) => {
    c.innerHTML = Array.from({ length: 34 }, (_, i) => '<i style="left:' + ((i * 37) % 104) + "%;height:" + (14 + (i * 7) % 16) + "px;animation-delay:-" + ((i * 0.137) % 0.9).toFixed(2) + 's"></i>').join("");
  });

  /* exemplo interativo do topo: o Nuvi grande acompanha o dedo e reage ao céu */
  const nuviTopo = N.nuvem($("#nuvi-heroi"), { humor: "feliz", seguir: true, dormir: true, inclinar: -0.45, rotulo: "Nuvi, o mascote do Nuvi" });
  setTimeout(() => { nuviTopo.reagir("acenar"); nuviTopo.dizer("Oi! Eu sou o Nuvi."); }, 700);
  const topo = $("#topo"), controle = $("#exemplo");
  let climaAtual = "sol";
  const FALAS_CEU = { sol: "Céu aberto!", nublado: "Hmm, nublou…", chuva: "Vai apertar…", tempestade: "Temporal à vista!" };
  controle.addEventListener("input", () => {
    const compra = +controle.value * 100;           // centavos
    const livre = 62000 - compra;                   // exemplo: R$ 620 livres, 10 dias
    const porDia = Math.floor(livre / 10);
    const clima = livre < 0 ? "tempestade" : porDia < 1500 ? "chuva" : porDia < 4000 ? "nublado" : "sol";
    $("#exemplo-compra").textContent = "R$\u00a0" + controle.value;
    $("#exemplo-valor").textContent = livre < 0 ? N.reais(-livre) : N.reais(porDia);
    $("#exemplo-legenda").textContent = livre < 0 ? "vão faltar antes do salário" : "livres por dia até o salário";
    $("#exemplo-clima").textContent = { sol: "Céu aberto", nublado: "Céu nublado", chuva: "Vai chover", tempestade: "Temporal" }[clima];
    N.som.tocar("arrasto", +controle.value / 20);
    if (clima !== climaAtual) {
      const melhorou = ["tempestade", "chuva", "nublado", "sol"].indexOf(clima) > ["tempestade", "chuva", "nublado", "sol"].indexOf(climaAtual);
      climaAtual = clima;
      topo.dataset.clima = clima;
      nuviTopo.humor(N.humorDoCeu[clima]);
      if (clima === "tempestade") nuviTopo.acao("tremer", 1100);
      else if (melhorou) nuviTopo.pular(); else nuviTopo.acao("balancar");
      if (clima === "sol" && melhorou) nuviTopo.efeito("brilhos");
      nuviTopo.dizer(FALAS_CEU[clima], 1500);
      N.som.tocar(clima === "tempestade" ? "susto" : melhorou ? "nuvem" : "gota");
      N.som.vibrar(18);
    }
  });

  /* o Nuvi em cada céu, o do temporal e o da coroa */
  N.$$(".nuvi-clima").forEach((el) => N.nuvem(el, { humor: el.dataset.humor, cena: false, rotulo: "Nuvi: " + el.parentNode.querySelector("b").textContent }));
  N.nuvem($("#nuvi-temporal"), { humor: "medo", toque: false, cena: false });
  N.nuvem($("#nuvi-coroa"), { humor: "sorrindo", enfeite: "coroa", medalha: "seq_30", seguir: true, rotulo: "Nuvi de coroa, com medalhas" });
  const vitrineMedalhas = $("#medalhas-lp");
  if (vitrineMedalhas && N.medalhaHTML) {
    vitrineMedalhas.innerHTML = [["seq_7", 12, 18, 0], ["conta_1", 78, 14, -1.2], ["guarda_chuva", 8, 64, -2.4], ["meta_cheia", 82, 60, -3.1], ["registro_30", 50, 6, -4.2]]
      .map(([id, x, y, d]) => N.medalhaHTML(id, true).replace('style="', 'style="left:' + x + "%;top:" + y + "%;animation-delay:" + d + "s;")).join("");
  }

  /* questionário: um Nuvi no começo, um pequeno que reage a cada resposta e um no resultado */
  const nuviQuiz = N.nuvem($("#nuvi-quiz"), { humor: "tranquilo", seguir: true });
  const nuviPergunta = N.nuvem($("#nuvi-pergunta"), { humor: "atento", cena: false, falar: false });
  const REAGE = {
    entrada: { mes: "pulo", semana: "pisca", varia: "pensar", nada: "pensar" },
    foco: { contas: "pisca", gastar: "pulo", cartao: "pensar", juntar: "amor" },
    rotina: { todo_dia: "risada", as_vezes: "pisca", dificil: "pensar" },
    preco: { sim: "amor", talvez: "pisca", nao: "pensar" }
  };
  let indice = 0, respostas = {};
  const mostrar = (id) => ["#passo-inicio", "#passo-pergunta", "#passo-resultado"].forEach((p) => ($(p).hidden = p !== id));

  function pergunta() {
    const q = PERGUNTAS[indice];
    mostrar("#passo-pergunta");
    $("#contagem").textContent = "Pergunta " + (indice + 1) + " de " + PERGUNTAS.length;
    $("#pergunta").textContent = q.texto;
    N.$$("#andamento i").forEach((el, i) => { el.className = i < indice ? "feito" : i === indice ? "agora" : ""; });
    const area = $("#respostas");
    const nasceu = Date.now();
    area.innerHTML = "";
    q.opcoes.forEach(([valor, rotulo], i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "botao claro";
      b.textContent = rotulo;
      b.dataset.som = "aba";
      b.dataset.somArg = indice + i;
      b.onclick = () => {
        if (Date.now() - nasceu < 350 && indice > 0) return;   // toque duplo não responde duas perguntas
        respostas[q.id] = valor;
        nuviPergunta.reagir((REAGE[q.id] || {})[valor] || "pulo");
        indice++;
        if (indice < PERGUNTAS.length) pergunta(); else resultado();
      };
      area.appendChild(b);
    });
    $("#pergunta").focus({ preventScroll: true });
  }

  function resultado() {
    const ok = aprovado(respostas);
    mostrar("#passo-resultado");
    marcar("terminou");
    N.api.pedido(visitante, respostas, ok).catch(() => {});
    guardarRecusa(ok);
    desenharResultado(ok);
    const nuvi = N.nuvem($("#nuvi-fim"), { humor: ok ? "animado" : "tranquilo" });
    if (ok) {
      marcar("aprovado");
      N.som.tocar("festa"); N.som.vibrar([20, 60, 20]);
      nuvi.reagir("festa"); N.confete(80);
      setTimeout(() => nuvi.dizer("Bem-vindo ao céu!"), 400);
      $("#zap").addEventListener("click", () => { marcar("whatsapp"); if (window.fbq) window.fbq("track", "Lead"); });
    } else {
      // resposta educada: sorriso calmo e um tchauzinho, nunca choro
      N.som.tocar("fechar");
      setTimeout(() => nuvi.reagir("acenar"), 350);
    }
  }

  function desenharResultado(ok) {
    $("#passo-resultado").innerHTML = '<div class="nuvi-mini" id="nuvi-fim"></div>' + (ok
      ? '<h3>Acesso aprovado!</h3><p>Agora falta um passo: toque no botão e envie a mensagem que já vai pronta. Você recebe o link e a palavra de acesso na resposta.</p>' +
        '<a class="botao largo" id="zap" target="_blank" rel="noopener" href="' + N.esc(N.zap(N.cfg.mensagemAprovado)) + '">Receber meu link no WhatsApp</a>' +
        '<p class="pequeno">Se o botão não abrir, chame no WhatsApp ' + N.esc(formatarNumero(N.cfg.whatsapp)) + " e escreva: fui aprovado.</p>"
      : '<h3>Obrigado por responder!</h3><p>Pelas suas respostas, o seu momento ainda não bate com o perfil ideal para usar o Nuvi, por isso o acesso não foi liberado.</p>' +
        '<p>Agradecemos o interesse e desejamos tudo de bom.</p>');
  }

  /* quem não foi aprovado vê a mesma resposta se voltar nos próximos 30 dias */
  const RECUSA = "nuvi_resultado";
  const guardarRecusa = (ok) => (ok ? N.guarda.tirar(RECUSA) : N.guarda.por(RECUSA, { quando: Date.now() }));
  function lembrarRecusa() {
    const r = N.guarda.ler(RECUSA, null);
    if (!r || !(Date.now() - r.quando < 30 * 86400000)) return;
    mostrar("#passo-resultado");
    desenharResultado(false);
    N.nuvem($("#nuvi-fim"), { humor: "tranquilo" });
  }

  function formatarNumero(n) {
    const d = n.replace(/^55/, "");
    return "(" + d.slice(0, 2) + ") " + d.slice(2, -4) + "-" + d.slice(-4);
  }

  lembrarRecusa();

  $("#comecar").onclick = () => {
    if (!$("#aceite").checked) {
      $("#erro-aceite").textContent = "Marque a caixa acima para continuar.";
      N.som.tocar("erro");
      nuviQuiz.reagir("pensar");
      return;
    }
    nuviPergunta.humor("atento");
    $("#erro-aceite").textContent = "";
    marcar("comecou");
    indice = 0; respostas = {};
    pergunta();
  };
  $("#aceite").onchange = () => {
    $("#erro-aceite").textContent = "";
    nuviQuiz.humor($("#aceite").checked ? "feliz" : "tranquilo");
    if ($("#aceite").checked) nuviQuiz.reagir("pulo");
  };
  $("#voltar").onclick = () => { if (indice === 0) mostrar("#passo-inicio"); else { indice--; pergunta(); } };

  /* Pixel da Meta: só com permissão */
  function carregarPixel() {
    if (window.fbq) return;
    const f = (window.fbq = function () { f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments); });
    f.push = f; f.loaded = true; f.version = "2.0"; f.queue = [];
    const s = document.createElement("script");
    s.async = true; s.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(s);
    // sem isso o Pixel envia sozinho o texto dos botões, inclusive as respostas do questionário
    window.fbq("set", "autoConfig", false, N.cfg.metaPixel);
    window.fbq("init", N.cfg.metaPixel);
    window.fbq("track", "PageView");
  }
  if (N.cfg.metaPixel) {
    const escolha = N.guarda.ler("nuvi_pixel", null);
    if (escolha === true) carregarPixel();
    else if (escolha === null) {
      const c = $("#consentimento");
      c.hidden = false;
      $("#pixel-sim").onclick = () => { N.guarda.por("nuvi_pixel", true); c.hidden = true; carregarPixel(); };
      $("#pixel-nao").onclick = () => { N.guarda.por("nuvi_pixel", false); c.hidden = true; };
    }
  }
})();
