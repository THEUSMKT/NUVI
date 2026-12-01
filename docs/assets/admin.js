/* Nuvi · painel do administrador. Só mostra contagens; os valores das pessoas nunca saem do aparelho delas. */
(function () {
  const N = window.Nuvi, M = N.motor, $ = N.$, $$ = N.$$, esc = N.esc;
  const raiz = $("#raiz");
  const CHAVE = "nuvi_admin";
  let token = null;
  try { token = sessionStorage.getItem(CHAVE); } catch (e) { /* sem armazenamento: pede de novo */ }
  let dias = 14, serie = "pessoas", tabela = false, d = null, gerados = [], tipoGerado = "convite", nuviTopo = null, buscaPerfil = "", perfis = null;

  const guardarToken = (t) => {
    token = t;
    try { t ? sessionStorage.setItem(CHAVE, t) : sessionStorage.removeItem(CHAVE); } catch (e) { /* ok */ }
  };

  const num = (v) => new Intl.NumberFormat("pt-BR").format(v || 0);
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
  const pctTxt = (a, b) => (b ? pct(a, b) + "%" : "sem dados");
  const diaCurto = (s) => s.slice(8, 10) + "/" + s.slice(5, 7);
  const quandoFoi = (v) => new Date(v).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  const RECURSOS = {
    configurou: "Montou a primeira previsão", gasto_novo: "Anotou um gasto", sem_gasto: "Marcou dia sem gasto", conta_paga: "Marcou conta como paga",
    conta_nova: "Cadastrou conta", saldo_conferido: "Corrigiu o saldo", renda_confirmada: "Confirmou entrada de dinheiro", posso_comprar: "Usou Posso comprar?",
    arrastou_previsao: "Arrastou a previsão", guardou: "Guardou ou tirou do guarda-chuva", meta_nova: "Abriu guarda-chuva", abriu_premium: "Abriu a tela do Premium",
    quis_premium: "Tocou em Quero o Premium", virou_premium: "Virou Premium", clicou_grupo: "Tocou para entrar no grupo", opiniao: "Mandou opinião",
    lembrete: "Criou lembrete diário", backup: "Fez cópia de segurança", plano_dividas: "Abriu plano de dívidas", resumo_mes: "Abriu resumo do mês",
    viu_hoje: "Voltou à aba Hoje", viu_contas: "Abriu a aba Contas", viu_guardar: "Abriu a aba Guardar", viu_mais: "Abriu Meu Nuvi",
    conta_em_dia: "Pagou conta em dia", meta_atingida: "Encheu um guarda-chuva", entrou_ceu: "Entrou no céu da comunidade", saiu_ceu: "Saiu do céu da comunidade"
  };
  const PERGUNTAS = {
    entrada: ["Como o dinheiro chega", { mes: "Uma vez por mês", semana: "Por semana ou quinzena", varia: "Varia", nada: "Sem renda agora" }],
    foco: ["O que mais quer organizar", { contas: "Contas", gastar: "Quanto pode gastar", cartao: "Cartão e parcelas", juntar: "Juntar dinheiro" }],
    rotina: ["Consegue olhar todo dia", { todo_dia: "Sim, todo dia", as_vezes: "Às vezes", dificil: "Difícil" }],
    preco: ["Versão completa paga faria sentido", { sim: "Sim", talvez: "Talvez", nao: "Não" }]
  };

  /* ---------- entrada ---------- */
  function porta(mensagem) {
    d = null;
    raiz.innerHTML =
      '<main class="entrada-admin"><section class="lado ceu" data-clima="sol"><div class="estrelas" aria-hidden="true"></div><span class="logo">' + N.MARCA + 'Nuvi</span><div id="n"></div>' +
      '<p class="lado-texto">Acessos, uso, erros e o que melhorar, em um só lugar.</p></section>' +
      '<section class="formulario"><form id="f" novalidate><h1>Entrar no painel</h1><p class="suave">Área restrita ao administrador.</p>' +
      '<label class="campo" for="p"><span>Palavra-chave do administrador</span><input class="entrada" type="password" id="p" autocomplete="current-password"></label>' +
      '<p class="erro-campo" id="e" role="alert">' + esc(mensagem || "") + '</p><button class="botao largo escuro" type="submit">Entrar</button>' +
      (N.api.modo === "demo" ? '<p class="dica">Demonstração: a palavra do painel é <b>' + esc(N.cfg.demoAdmin) + "</b></p>" : "") +
      "</form></section></main>";
    const n = N.nuvem($("#n"), { humor: "feliz", seguir: true, rotulo: "Nuvi no painel" });
    setTimeout(() => { n.reagir("acenar"); n.dizer("Oi, Mateus!"); }, 500);
    // enquanto digita a senha, o Nuvi tapa os olhos
    $("#p").addEventListener("input", () => { if ($("#p").value) n.acao("tampar"); else n.parar("tampar"); });
    $("#f").onsubmit = async (ev) => {
      ev.preventDefault();
      n.parar("tampar");
      try {
        const r = await N.api.adminEntrar($("#p").value);
        if (!r.ok) { $("#e").textContent = r.motivo === "espera" ? "Muitas tentativas. Espere 15 minutos." : "Palavra incorreta."; N.som.tocar("erro"); n.reagir("erro"); return; }
        guardarToken(r.token); N.som.tocar("sucesso"); n.reagir("comemorar"); setTimeout(carregar, 450);
      } catch (e) { $("#e").textContent = "Não consegui falar com o servidor. Confira a configuração e a internet."; N.som.tocar("erro"); n.reagir("medo"); }
    };
  }

  async function carregar() {
    try {
      const r = await N.api.adminResumo(token, dias);
      if (!r.ok) { guardarToken(null); return porta("Sua sessão acabou. Entre de novo."); }
      d = r;
      try { perfis = await N.api.adminPerfis(token, 1, buscaPerfil); } catch (e) { perfis = null; }
      desenhar();
    } catch (e) {
      if (!d) porta("Não consegui falar com o servidor. Tente de novo.");
      else N.aviso("Sem conexão. Mostrando o que já estava na tela.");
    }
  }

  /* ---------- leitura dos números ---------- */
  function interacao() {
    const ult = d.por_dia.slice(-7);
    const pessoasDia = ult.reduce((s, x) => s + x.pessoas, 0), acoes = ult.reduce((s, x) => s + x.acoes, 0);
    if (!pessoasDia) return { nivel: "Sem dados", media: null };
    const media = Math.round((acoes / pessoasDia) * 10) / 10;
    return { nivel: media >= 4 ? "Alta" : media >= 2 ? "Média" : "Baixa", media };
  }

  function ondeMelhorar() {
    const L = [], f = d.funil, aj = d.ajustes;
    const add = (peso, titulo, fazer) => L.push({ peso, titulo, fazer });
    if (!d.total_pessoas) add(9, "Ninguém entrou ainda", "Gere convites aqui embaixo e mande para quem chamar no WhatsApp.");
    if (d.erros.length) add(10, d.erros.length + (d.erros.length === 1 ? " tipo de erro apareceu" : " tipos de erro apareceram"), "Veja a lista de erros e me mande o texto para corrigir.");
    const passos = [
      ["visitou", "comecou", 40, "Poucos visitantes começam o questionário", "Teste outro título no anúncio e na página, e confira se a página abre rápido no celular."],
      ["comecou", "terminou", 70, "Muita gente começa e não termina o questionário", "Veja se alguma pergunta incomoda. Teste tirar a pergunta sobre pagamento."],
      ["aprovado", "whatsapp", 60, "Aprovados não estão chamando no WhatsApp", "Deixe claro que o link chega por lá e em quanto tempo você responde."],
      ["whatsapp", "entrou", 60, "Quem chama no WhatsApp não está entrando", "Responda rápido, mande o link de convite pronto e pergunte no dia seguinte se conseguiu abrir."],
      ["entrou", "configurou", 70, "Quem entra não termina o primeiro cadastro", "Mande um vídeo de 20 segundos mostrando os 4 passos."]
    ];
    passos.forEach(([a, b, meta, titulo, fazer]) => {
      if (f[a] >= 20 && pct(f[b], f[a]) < meta) add(7 + (meta - pct(f[b], f[a])) / 100, titulo + " (" + pct(f[b], f[a]) + "%)", fazer);
    });
    const d1 = d.retorno && d.retorno.d1;
    if (d1 && d1.base >= 10 && pct(d1.voltou, d1.base) < 35) add(8.5, "Poucos voltam no dia seguinte (" + pct(d1.voltou, d1.base) + "%)", "Mande no grupo, por volta das 20h, o convite para olhar o céu e peça para ativarem o Lembrete diário.");
    const d7 = d.retorno && d.retorno.d7;
    if (d7 && d7.base >= 10 && pct(d7.voltou, d7.base) < 20) add(8, "Poucos continuam depois de uma semana (" + pct(d7.voltou, d7.base) + "%)", "Pergunte numa enquete o que faltou e crie um desafio semanal no grupo.");
    const i = interacao();
    if (i.media !== null && i.media < 2 && d.total_pessoas >= 10) add(6, "As pessoas abrem, mas mexem pouco", "Lance um desafio simples no grupo, como marcar Hoje não gastei ou testar Posso comprar?");
    const ativos = d.ativas_7d;
    const quem = (nome) => (d.recursos.find((r) => r.nome === nome) || {}).pessoas || 0;
    if (ativos >= 10) {
      [["posso_comprar", 25, "Posso comprar?", "Poste no grupo um exemplo: antes de comprar, consulte o Nuvi."],
        ["lembrete", 15, "Lembrete diário", "Mostre no grupo o caminho: Meu Nuvi, depois Lembrete diário."],
        ["gasto_novo", 50, "anotar gasto", "Reforce que leva 5 segundos no botão rosa. Quem não quiser anotar pode só corrigir o saldo."]
      ].forEach(([n, meta, rotulo, fazer]) => {
        const p = Math.min(100, pct(quem(n), ativos));
        if (p < meta) add(5, "Só " + p + "% dos ativos usaram " + rotulo, fazer);
      });
    }
    const ruins = d.opinioes.filter((o) => o.nota === 1).length;
    if (ruins) add(6.5, ruins + (ruins === 1 ? " opinião negativa" : " opiniões negativas"), "Leia as opiniões e responda no grupo o que vai mudar.");
    if (aj.premium_liberado === true && d.total_pessoas >= 20 && quem("abriu_premium") < d.total_pessoas * 0.3) add(4, "Poucos viram o Premium", "Use o Recado no app e uma mensagem no grupo mostrando a previsão de 6 meses.");
    if (aj.premium_liberado === true && quem("abriu_premium") >= 10 && quem("quis_premium") < quem("abriu_premium") * 0.1) add(4.5, "Muitos olham o Premium e poucos tocam em comprar", "Faça uma enquete sobre o que faria valer a pena antes de mexer no preço.");
    if (d.premium_vencendo) add(7.5, d.premium_vencendo + (d.premium_vencendo === 1 ? " assinatura Premium vence" : " assinaturas Premium vencem") + " nos próximos 7 dias", "Veja no WhatsApp quem pagou há cerca de um mês e mande a mensagem de renovação antes do dia.");
    if (d.premium_vencidos >= 3 && d.premium_vencidos > (d.premium_total || 0) * 0.4) add(5.5, d.premium_vencidos + " pessoas deixaram o Premium vencer", "Pergunte a algumas delas o que faltou antes de mudar o preço.");
    return L.sort((a, b) => b.peso - a.peso).slice(0, 5);
  }

  /* ---------- gráficos ---------- */
  const SERIES = { pessoas: "Pessoas por dia", acessos: "Acessos por dia", acoes: "Ações por dia", novas: "Pessoas novas por dia" };

  function teto(max) {
    if (max <= 4) return 4;
    const p = Math.pow(10, Math.floor(Math.log10(max)));
    return [1, 2, 4, 5, 8, 10].map((x) => x * p).find((x) => x >= max);
  }

  function colunas() {
    const el = $("#colunas");
    if (!el) return;
    const dd = d.por_dia;
    if (tabela) {
      el.innerHTML = '<div class="rolavel"><table><thead><tr><th>Dia</th><th>Pessoas</th><th>Acessos</th><th>Ações</th><th>Novas</th></tr></thead><tbody>' +
        [...dd].reverse().map((x) => "<tr><td>" + diaCurto(x.dia) + "</td><td>" + num(x.pessoas) + "</td><td>" + num(x.acessos) + "</td><td>" + num(x.acoes) + "</td><td>" + num(x.novas) + "</td></tr>").join("") + "</tbody></table></div>";
      return;
    }
    const L = Math.max(280, el.clientWidth), A = 220, esq = 40, base = A - 24, topo = 12;
    const max = teto(Math.max(...dd.map((x) => x[serie]), 1));
    const passo = (L - esq) / dd.length, larg = Math.max(2, Math.min(24, passo - 2));
    const Y = (v) => base - (v / max) * (base - topo);
    const grade = [0, max / 2, max].map((v) => '<line class="grade-l" x1="' + esq + '" x2="' + L + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/><text x="' + (esq - 8) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + num(v) + "</text>").join("");
    const cada = Math.ceil(dd.length / Math.max(2, Math.floor((L - esq) / 52)));
    const barras = dd.map((x, i) => {
      const cx = esq + passo * i + passo / 2, h = base - Y(x[serie]), r = Math.min(4, larg / 2, h);
      const barra = h > 0 ? '<path class="barra-d" d="M' + (cx - larg / 2) + " " + base + "v" + (-(h - r)) + "q0 " + -r + " " + r + " " + -r + "h" + (larg - 2 * r) + "q" + r + " 0 " + r + " " + r + "v" + (h - r) + 'z"/>' : "";
      const rot = (dd.length - 1 - i) % cada === 0 ? '<text x="' + (i === dd.length - 1 ? L : cx) + '" y="' + (A - 6) + '" text-anchor="' + (i === dd.length - 1 ? "end" : "middle") + '">' + diaCurto(x.dia) + "</text>" : "";
      return barra + rot + '<rect class="alvo" data-i="' + i + '" x="' + (esq + passo * i) + '" y="0" width="' + passo + '" height="' + base + '" tabindex="0" aria-label="' + diaCurto(x.dia) + ": " + x[serie] + '"/>';
    }).join("");
    el.innerHTML = '<svg width="' + L + '" height="' + A + '" role="group" aria-label="' + SERIES[serie] + '">' + grade + barras + "</svg><div class=\"dica-g\" hidden></div>";
    const dica = $(".dica-g", el);
    $$(".alvo", el).forEach((r) => {
      const mostrar = () => {
        const x = dd[+r.dataset.i];
        dica.hidden = false;
        dica.innerHTML = "<b>" + num(x[serie]) + "</b> " + diaCurto(x.dia);
        dica.style.left = Math.max(40, Math.min(L - 40, +r.getAttribute("x") + passo / 2)) + "px";
        dica.style.top = Math.max(0, Y(x[serie]) - 38) + "px";
      };
      r.addEventListener("pointerenter", mostrar); r.addEventListener("focus", mostrar); r.addEventListener("click", mostrar);
      r.addEventListener("pointerleave", () => (dica.hidden = true)); r.addEventListener("blur", () => (dica.hidden = true));
    });
  }

  /* barras deitadas: [rotulo, valor, complemento] */
  function deitadas(itens, maximo) {
    const max = maximo || Math.max(1, ...itens.map((x) => x[1]));
    return '<ul class="deitadas">' + itens.map(([rot, v, extra]) =>
      "<li><div><span>" + esc(rot) + "</span><span><b>" + num(v) + "</b>" + (extra ? " <small>" + esc(extra) + "</small>" : "") + '</span></div><i><b style="width:' + (v ? Math.max(1.5, (v / max) * 100) : 0) + '%"></b></i></li>').join("") + "</ul>";
  }

  /* ---------- tela ---------- */
  function desenhar() {
    const rolagem = window.scrollY;
    const h = d.hoje || { pessoas: 0, acessos: 0, novas: 0, acoes: 0 };
    const r1 = (d.retorno && d.retorno.d1) || { base: 0, voltou: 0 };
    const r7 = (d.retorno && d.retorno.d7) || { base: 0, voltou: 0 };
    const i = interacao();
    const f = d.funil, aj = d.ajustes, c = d.codigos;
    const dica = ondeMelhorar();
    const cartao = (rotulo, valor, nota) => '<div class="numero"><span>' + rotulo + "</span><b>" + valor + "</b><small>" + nota + "</small></div>";
    const etapas = [["visitou", "Abriu a página"], ["comecou", "Começou o questionário"], ["terminou", "Terminou"], ["aprovado", "Foi aprovado"], ["whatsapp", "Chamou no WhatsApp"], ["entrou", "Entrou no app"], ["configurou", "Montou a previsão"]];

    let h2 = '<header class="topo-admin"><div class="quem"><span class="nuvi-topo-admin" id="nuvi-adm"></span><span class="logo">Nuvi</span><h1>Painel</h1></div>' +
      '<div class="comandos"><div class="troca" role="group" aria-label="Período">' + [7, 14, 30].map((n) => '<button type="button" data-dias="' + n + '" aria-pressed="' + (n === dias) + '">' + n + " dias</button>").join("") +
      '</div><button type="button" class="botao mini claro" id="atualizar">Atualizar</button><button type="button" class="botao mini claro" id="sair">Sair</button></div></header>';

    if (N.api.modo === "demo") {
      h2 += '<div class="faixa-demo">' + (d.exemplo ? "NÚMEROS DE EXEMPLO, INVENTADOS. Nada aqui aconteceu de verdade." : "Modo demonstração: só conta o que foi feito neste navegador.") +
        ' <button type="button" class="elo" id="exemplo">' + (d.exemplo ? "Apagar exemplo" : "Ver com dados de exemplo") + "</button></div>";
    }

    h2 += '<main class="painel">';
    h2 += '<section class="larga indicadores" aria-label="Como está agora"><div class="numeros">' +
      cartao("Pessoas hoje", num(h.pessoas), num(h.novas) + " nova(s)") +
      cartao("Acessos hoje", num(h.acessos), "vezes que abriram") +
      cartao("Interação", i.nivel, i.media === null ? "em 7 dias" : i.media.toFixed(1).replace(".", ",") + " ações por pessoa/dia") +
      cartao("Voltam no dia seguinte", pctTxt(r1.voltou, r1.base), r1.base ? r1.voltou + " de " + r1.base : "aguardando") +
      cartao("Voltam após 7 dias", pctTxt(r7.voltou, r7.base), r7.base ? r7.voltou + " de " + r7.base : "aguardando") +
      cartao("Pessoas no total", num(d.total_pessoas), num(d.ativas_7d) + " ativas em 7 dias") +
      cartao("Premium ativos", num(d.premium_total), num(d.premium_vencendo) + " vencem em 7 dias · " + num(d.premium_vencidos) + " vencidos") +
      "</div></section>";

    h2 += '<section class="caixa larga melhorar"><h2>Onde melhorar agora</h2>' +
      (dica.length ? "<ol>" + dica.map((x) => "<li><b>" + esc(x.titulo) + "</b><span>" + esc(x.fazer) + "</span></li>").join("") + "</ol>" : "<p>Nada chamando atenção nos números deste período.</p>") +
      (d.total_pessoas < 30 ? '<p class="suave">Com menos de 30 pessoas, trate os percentuais como pista, não como conclusão.</p>' : "") + "</section>";

    h2 += '<section class="caixa larga"><div class="titulo-linha"><h2>' + SERIES[serie] + '</h2><div class="comandos"><div class="troca" role="group" aria-label="O que mostrar">' +
      [["pessoas", "Pessoas"], ["acessos", "Acessos"], ["acoes", "Ações"], ["novas", "Novas"]].map(([v, t]) => '<button type="button" data-serie="' + v + '" aria-pressed="' + (v === serie) + '">' + t + "</button>").join("") +
      '</div><button type="button" class="elo" id="tabela">' + (tabela ? "Ver gráfico" : "Ver tabela") + '</button></div></div><div class="colunas" id="colunas"></div></section>';

    h2 += '<section class="caixa"><h2>Do anúncio até o uso</h2>' + deitadas(etapas.map(([k, rot], n) => {
      const antes = n ? f[etapas[n - 1][0]] : null;
      return [rot, f[k] || 0, n && antes ? Math.min(100, pct(f[k], antes)) + "% da etapa anterior" : ""];
    })) + '<p class="suave">Últimos ' + dias + " dias. Quem entra por convite direto não passa pelas primeiras etapas.</p></section>";

    h2 += '<section class="caixa"><h2>O que usam no app</h2>' + (d.recursos.length
      ? deitadas(d.recursos.slice(0, 14).map((x) => [Object.hasOwn(RECURSOS, x.nome) ? RECURSOS[x.nome] : x.nome, x.usos, x.pessoas + (x.pessoas === 1 ? " pessoa" : " pessoas")]))
      : '<p class="vazio">Sem ações no período.</p>') + "</section>";

    h2 += '<section class="caixa larga"><h2>Respostas do questionário</h2><div class="perguntas">' + Object.entries(PERGUNTAS).map(([id, [titulo, ops]]) => {
      const resp = d.respostas[id] || {}, total = Object.values(resp).reduce((s, v) => s + v, 0);
      return "<div><h3>" + titulo + "</h3>" + (total ? deitadas(Object.entries(ops).map(([v, rot]) => [rot, resp[v] || 0, pct(resp[v] || 0, total) + "%"]), total) : '<p class="vazio">Sem respostas.</p>') + "</div>";
    }).join("") + "</div></section>";

    h2 += '<section class="caixa"><h2>Erros</h2>' + (d.erros.length
      ? '<ul class="registros">' + d.erros.map((e) => "<li><code>" + esc(e.mensagem) + "</code><small>" + esc(e.pagina) + " · " + e.vezes + " vez(es) · " + e.pessoas + " pessoa(s) · " + quandoFoi(e.ultima) + "</small></li>").join("") + '</ul><button type="button" class="botao mini claro" id="copiar-erros">Copiar erros</button>'
      : '<p class="vazio">Nenhum erro registrado no período.</p>') + "</section>";

    h2 += '<section class="caixa"><h2>Opiniões</h2>' + (d.opinioes.length
      ? '<ul class="registros">' + d.opinioes.map((o) => '<li><span class="nota n' + (o.nota || 0) + '">' + (["Sem nota", "Não gostou", "Mais ou menos", "Gostando"][o.nota || 0]) + "</span><p>" + esc(o.texto) + "</p><small>" + quandoFoi(o.quando) + "</small></li>").join("") + "</ul>"
      : '<p class="vazio">Ainda ninguém escreveu.</p>') + "</section>";

    const cm = d.comunidade || { perfis: 0, visiveis: 0, ocultos: 0, barrados: 0, com_medalha: 0, fundadores: 0, medalhas: {}, chefes: {} };
    h2 += '<section class="caixa larga comunidade-adm"><div class="titulo-linha"><h2>Medalhas, chefões e comunidade</h2><span class="suave">Só pessoas: os chefões são personagens do jogo e não entram nestas contas.</span></div>' +
      '<div class="numeros mini">' + cartao("No céu da comunidade", num(cm.visiveis), num(cm.ocultos) + " escondido(s) · " + num(cm.barrados) + " nome(s) barrado(s)") +
      cartao("Com pelo menos 1 medalha", num(cm.com_medalha), pctTxt(cm.com_medalha, d.total_pessoas) + " das pessoas") +
      cartao("Fundadores", num(cm.fundadores), d.ajustes.semana_inicio ? "semana de " + dataCurta(d.ajustes.semana_inicio) + " a " + dataCurta(d.ajustes.semana_fim) : "semana ainda não começou") +
      cartao("Venceram o 1º chefão", num((cm.chefes || {})[1] || 0), pctTxt((cm.chefes || {})[1] || 0, d.total_pessoas) + " das pessoas") + "</div>" +
      '<div class="duas-colunas"><div><h3>Medalhas (quantas pessoas têm)</h3>' + deitadas((N.MEDALHAS || []).map((m) => [m.nome, (cm.medalhas || {})[m.id] || 0, pctTxt((cm.medalhas || {})[m.id] || 0, d.total_pessoas)]), Math.max(1, d.total_pessoas)) + "</div>" +
      "<div><h3>Até onde chegam nos chefões</h3>" + deitadas((N.CHEFES || []).map((c) => [c.numero + ". " + c.apelido, (cm.chefes || {})[c.numero] || 0, ""]), Math.max(1, d.total_pessoas)) + "</div></div></section>";

    const semana = d.ajustes.semana_inicio;
    h2 += '<section class="caixa semana-adm"><h2>Primeira semana do céu</h2>' + (semana
      ? '<p>Começou em <b>' + dataCurta(semana) + "</b> e vai até <b>" + dataCurta(d.ajustes.semana_fim) + "</b>. Quem der nome ao Nuvi nesses dias vira Fundador, com número. Depois disso, ninguém mais ganha.</p>"
      : "<p>Quando você lançar, aperte o botão. Durante 7 dias, quem der nome ao Nuvi ganha a medalha Fundador, com número em ordem. Antes do botão, ninguém ganha e nenhum número é gasto (pode testar à vontade).</p>" +
        '<button type="button" class="botao" id="comecar-semana">Começar a primeira semana</button><p class="suave" id="semana-aviso">Vai de hoje até ' + dataCurta(M.mais(M.hoje(), 6)) + ".</p>") + "</section>";

    h2 += '<section class="caixa moderacao"><div class="titulo-linha"><h2>Moderação dos Nuvis</h2><span class="suave">' + (perfis && perfis.ok ? num(perfis.total) + " perfil(is)" : "") + '</span></div>' +
      '<form id="f-busca" class="busca"><input class="entrada" id="busca" placeholder="Buscar nome do Nuvi" value="' + esc(buscaPerfil) + '" aria-label="Buscar nome do Nuvi"><button class="botao mini claro" type="submit">Buscar</button></form>' +
      (perfis && perfis.ok && perfis.itens.length ? '<ul class="perfis-adm">' + perfis.itens.map((p) =>
        '<li class="' + (p.oculto ? "oculto" : "") + '">' + (N.nuviMini ? N.nuviMini({ enfeite: p.visual.enfeite, brilho: p.visual.brilho, medalha: p.visual.medalha }) : "") +
        "<div><b>" + esc(p.apelido) + "</b><small>" + num(p.medalhas) + " medalha(s)" + (p.oculto ? " · escondido" : "") + "</small></div>" +
        (p.oculto ? '<button type="button" class="botao mini claro" data-moderar="reexibir" data-perfil="' + esc(p.id) + '">Mostrar</button>'
          : '<button type="button" class="botao mini claro" data-moderar="ocultar" data-perfil="' + esc(p.id) + '">Esconder</button>') +
        '<button type="button" class="botao mini claro perigo" data-moderar="remover" data-perfil="' + esc(p.id) + '">Remover</button></li>').join("") + "</ul>"
        : '<p class="vazio">' + (buscaPerfil ? "Nenhum Nuvi com esse nome." : "Ninguém entrou no céu da comunidade ainda.") + "</p>") +
      '<p class="suave">Esconder tira o Nuvi do céu e barra o nome (mesmo se a pessoa sair e voltar). Remover apaga o perfil e barra o nome; a pessoa pode escolher outro.</p></section>';

    h2 += '<section class="caixa"><h2>Gerar códigos</h2><p class="suave">Cada código vale uma única vez. Convite abre o app. Premium soma 1 mês, depois que você confirmar o pagamento.</p>' +
      '<form id="f-cod" class="grade"><div class="duas"><label class="campo"><span>Tipo</span><select class="entrada" id="c-tipo"><option value="convite">Convite de acesso</option><option value="premium">Premium: 1 mês</option></select></label>' +
      '<label class="campo"><span>Quantos</span><input class="entrada" id="c-qtd" type="number" min="1" max="50" value="1"></label></div>' +
      '<label class="campo"><span>Anotação para você (opcional)</span><input class="entrada" id="c-nota" maxlength="80" placeholder="Ex.: nome de quem pediu"></label>' +
      '<button class="botao largo" type="submit">Gerar</button></form>' +
      (gerados.length ? '<ul class="codigos">' + gerados.map((cod) => "<li><code>" + esc(cod) + '</code><button type="button" class="botao mini" data-msg="' + esc(cod) + '">Copiar mensagem</button><button type="button" class="botao mini claro" data-cod="' + esc(cod) + '">Só o código</button></li>').join("") + '</ul><p class="suave">Copie agora: por segurança, os códigos não aparecem de novo.</p>' : "") +
      '<p class="suave">Convites: ' + c.convites_livres + " sem usar, " + c.convites_usados + " usados. Premium: " + c.premium_livres + " sem usar, " + c.premium_usados + " usados.</p></section>";

    const liberado = aj.premium_liberado === true;
    h2 += '<section class="caixa"><h2>Controles do app</h2><div class="chave-premium ' + (liberado ? "ligado" : "") + '"><div><b>Premium ' + (liberado ? "liberado" : "escondido") + "</b><small>" +
      (liberado ? "Todo mundo já vê a oferta dentro do app." : "Ninguém vê a oferta ainda. Libere depois de uma semana de uso.") + '</small></div><button type="button" class="botao mini ' + (liberado ? "claro" : "") + '" id="liga-premium">' + (liberado ? "Esconder" : "Liberar") + "</button></div>" +
      '<form id="f-aj" class="grade"><label class="campo"><span>Preço do Premium por mês (R$)</span><input class="entrada" id="a-preco" maxlength="7" inputmode="decimal" value="' + esc(aj.preco || "14,99") + '"></label>' +
      (N.cfg.preco && aj.preco && aj.preco !== N.cfg.preco ? '<p class="erro-campo">A página de captação ainda anuncia R$ ' + esc(N.cfg.preco) + ". Mude também no arquivo config.js: o preço anunciado precisa ser o cobrado.</p>" : "") +
      '<label class="campo"><span>Link do grupo do WhatsApp</span><input class="entrada" id="a-grupo" type="url" placeholder="https://chat.whatsapp.com/…" value="' + esc(aj.link_grupo || "") + '"></label>' +
      '<label class="campo"><span>Recado que aparece no app</span><textarea class="entrada" id="a-recado" maxlength="280" placeholder="Novidade, dica ou aviso. Vazio esconde.">' + esc(aj.recado || "") + "</textarea></label>" +
      '<label class="campo"><span>Trocar a palavra-chave de acesso</span><input class="entrada" id="a-palavra" maxlength="60" autocomplete="off" placeholder="deixe vazio para manter a atual"></label>' +
      '<p class="erro-campo" id="a-erro" role="alert"></p><button class="botao largo escuro" type="submit">Salvar ajustes</button></form></section>';

    h2 += "</main>";
    raiz.innerHTML = h2;
    nuviTopo = N.nuvem($("#nuvi-adm"), { humor: d.erros.length ? "preocupado" : "feliz", cena: false, falar: false, rotulo: "Nuvi" });
    colunas();
    ligar();
    window.scrollTo(0, rolagem);
  }

  const dataCurta = (s) => (s ? String(s).slice(8, 10) + "/" + String(s).slice(5, 7) : "");
  function ligar() {
    if ($("#comecar-semana")) $("#comecar-semana").onclick = (ev) => {
      const b = ev.currentTarget;
      if (b.dataset.certeza !== "1") { b.dataset.certeza = "1"; b.textContent = "Confirmar: começar hoje"; setTimeout(() => { if (b.isConnected) { b.dataset.certeza = ""; b.textContent = "Começar a primeira semana"; } }, 4000); return; }
      salvar({ comecar_semana: true }, "Primeira semana começou. Boa estreia!");
    };
    $("#f-busca").onsubmit = async (ev) => { ev.preventDefault(); buscaPerfil = $("#busca").value.trim(); try { perfis = await N.api.adminPerfis(token, 1, buscaPerfil); } catch (e) { /* ok */ } desenhar(); };
    $$("[data-moderar]").forEach((b) => (b.onclick = async () => {
      const acao = b.dataset.moderar;
      if (acao !== "reexibir" && b.dataset.certeza !== "1") { b.dataset.certeza = "1"; b.textContent = acao === "remover" ? "Confirmar remover" : "Confirmar esconder"; return; }
      try {
        const r = await N.api.adminModerar(token, b.dataset.perfil, acao);
        if (!r.ok) { if (r.motivo === "sessao") return porta("Sua sessão acabou. Entre de novo."); N.aviso("Não consegui agora."); return; }
        N.som.tocar(acao === "reexibir" ? "sucesso" : "fechar"); await carregar();
        N.aviso(acao === "ocultar" ? "Nuvi escondido." : acao === "remover" ? "Perfil removido e nome barrado." : "Nuvi visível de novo.");
      } catch (e) { N.aviso("Sem conexão agora."); }
    }));
    $$("[data-dias]").forEach((b) => (b.onclick = () => { dias = +b.dataset.dias; carregar(); }));
    $$("[data-serie]").forEach((b) => (b.onclick = () => { serie = b.dataset.serie; desenhar(); }));
    $("#tabela").onclick = () => { tabela = !tabela; desenhar(); };
    $("#atualizar").onclick = async () => { await carregar(); if (nuviTopo) nuviTopo.reagir("pulo"); N.aviso("Atualizado."); };
    $("#sair").onclick = async () => { try { await N.api.adminSair(token); } catch (e) { /* ok */ } guardarToken(null); gerados = []; porta(); };
    if ($("#exemplo")) $("#exemplo").onclick = async () => {
      if (d.exemplo) { await N.api.limpar(); guardarToken(null); porta("Demonstração apagada. Entre de novo."); }
      else { await N.api.exemplo(); carregar(); }
    };
    if ($("#copiar-erros")) $("#copiar-erros").onclick = async () => {
      const ok = await N.copiar(d.erros.map((e) => e.pagina + ": " + e.mensagem + " (" + e.vezes + "x)").join("\n"));
      N.aviso(ok ? "Erros copiados." : "Não consegui copiar.");
    };

    $("#c-tipo").value = tipoGerado;
    $("#f-cod").onsubmit = async (ev) => {
      ev.preventDefault();
      tipoGerado = $("#c-tipo").value;
      try {
        const botao = $("#f-cod button[type=submit]");
        if (botao.disabled) return;          // dois toques gerariam um lote que se perde da tela
        botao.disabled = true;
        const r = await N.api.adminCodigos(token, tipoGerado, parseInt($("#c-qtd").value, 10) || 1, $("#c-nota").value.trim());
        if (!r.ok) return porta("Sua sessão acabou. Entre de novo.");
        gerados = r.codigos; N.som.tocar("festa"); await carregar(); if (nuviTopo) nuviTopo.reagir("festa");
      } catch (e) { N.aviso("Não consegui gerar agora."); N.som.tocar("erro"); $("#f-cod button[type=submit]").disabled = false; }
    };
    const link = window.NUVI_LINK_APP || new URL("../app/", location.href).href.split("#")[0];
    const mensagem = (cod) => tipoGerado === "convite"
      ? "Seu acesso ao Nuvi está liberado ☁️\n\nAbra este link e toque em \"Entrar\":\n" + link + "#convite=" + cod + "\n\nO convite é só seu e vale uma vez.\n\nÉ iPhone? Antes de entrar, abra no Safari, toque em Compartilhar > Adicionar à Tela de Início, abra pelo ícone e digite: " + cod
      : "Pagamento confirmado, obrigado! ⭐\n\nNo Nuvi, toque em Meu Nuvi, abra o Nuvi Premium e cole este código:\n" + cod + "\n\nEle soma 1 mês de Premium e vale uma única vez. Não há cobrança automática.";
    $$("[data-msg]").forEach((b) => (b.onclick = async () => N.aviso((await N.copiar(mensagem(b.dataset.msg))) ? "Mensagem copiada. Cole no WhatsApp." : "Não consegui copiar.")));
    $$("[data-cod]").forEach((b) => (b.onclick = async () => N.aviso((await N.copiar(b.dataset.cod)) ? "Código copiado." : "Não consegui copiar.")));

    const salvar = async (ajustes, aviso) => {
      try {
        const r = await N.api.adminAjustar(token, ajustes);
        if (!r.ok) {
          if (r.motivo === "sessao") return porta("Sua sessão acabou. Entre de novo.");
          $("#a-erro").textContent = ({
            palavra_curta: "A palavra de acesso precisa de 4 a 60 letras.",
            link: "Os links precisam começar com https://",
            preco: "Escreva o preço só com números, como 14,99."
          })[r.motivo] || "Não consegui salvar: confira os campos.";
          N.som.tocar("erro"); return;
        }
        N.som.tocar("sucesso"); await carregar(); N.aviso(aviso);
      } catch (e) { $("#a-erro").textContent = "Não consegui salvar agora."; N.som.tocar("erro"); }
    };
    $("#liga-premium").onclick = (ev) => {
      const b = ev.currentTarget, liberar = d.ajustes.premium_liberado !== true;
      if (b.dataset.certeza !== "1") { b.dataset.certeza = "1"; b.textContent = liberar ? "Confirmar: liberar" : "Confirmar: esconder"; setTimeout(() => { if (b.isConnected) { b.dataset.certeza = ""; b.textContent = liberar ? "Liberar" : "Esconder"; } }, 4000); return; }
      salvar({ premium_liberado: liberar }, liberar ? "Premium liberado para todos." : "Premium escondido.");
    };
    $("#f-aj").onsubmit = (ev) => {
      ev.preventDefault();
      const aj = { preco: $("#a-preco").value.trim(), link_grupo: $("#a-grupo").value.trim(), recado: $("#a-recado").value.trim() };
      const p = $("#a-palavra").value.trim();
      if (p) aj.palavra_acesso = p;
      salvar(aj, p ? "Salvo. A palavra de acesso agora é " + p.toLowerCase() + "." : "Ajustes salvos.");
    };
  }

  let largura = window.innerWidth, espera = null;
  window.addEventListener("resize", () => {
    if (window.innerWidth === largura) return;
    largura = window.innerWidth; clearTimeout(espera);
    espera = setTimeout(colunas, 200);
  });

  if (token) carregar(); else porta();
})();
