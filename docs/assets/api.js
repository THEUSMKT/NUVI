/* Conversa com o servidor. Sem Supabase configurado, tudo fica no próprio aparelho (demonstração). */
(function () {
  const N = window.Nuvi;
  const modo = N.cfg.supabaseUrl && N.cfg.supabaseChave ? "supabase" : "demo";

  async function rpc(funcao, args) {
    const chave = N.cfg.supabaseChave;
    const cabecalhos = { "Content-Type": "application/json", apikey: chave };
    if (chave.startsWith("eyJ")) cabecalhos.Authorization = "Bearer " + chave;
    const r = await fetch(N.cfg.supabaseUrl.replace(/\/$/, "") + "/rest/v1/rpc/" + funcao, {
      method: "POST", headers: cabecalhos, body: JSON.stringify(args), keepalive: true
    });
    if (!r.ok) throw new Error("servidor " + r.status);
    return r.json();
  }

  const remoto = {
    funil: (v, passo) => rpc("nuvi_funil", { p_visitante: v, p_passo: passo }),
    pedido: (v, respostas, aprovado) => rpc("nuvi_pedido", { p_visitante: v, p_respostas: respostas, p_aprovado: aprovado }),
    entrar: (palavra) => rpc("nuvi_entrar", { p_palavra: palavra }),
    sessao: (t, abriu = true) => rpc("nuvi_sessao", { p_token: t, p_abriu: abriu }),
    evento: (t, nome) => rpc("nuvi_evento", { p_token: t, p_nome: nome }),
    erro: (t, mensagem, pagina, aparelho) => rpc("nuvi_erro", { p_token: t || "", p_mensagem: mensagem, p_pagina: pagina, p_aparelho: aparelho }),
    opiniao: (t, texto, nota) => rpc("nuvi_opiniao", { p_token: t, p_texto: texto, p_nota: nota }),
    resgatar: (t, codigo) => rpc("nuvi_resgatar", { p_token: t, p_codigo: codigo }),
    apagar: (t, v) => rpc("nuvi_apagar", { p_token: t, p_visitante: v || null }),
    adminEntrar: (palavra) => rpc("nuvi_admin_entrar", { p_palavra: palavra }),
    adminSair: (t) => rpc("nuvi_admin_sair", { p_token: t }),
    adminResumo: (t, dias) => rpc("nuvi_admin_resumo", { p_token: t, p_dias: dias }),
    adminAjustar: (t, ajustes) => rpc("nuvi_admin_ajustar", { p_token: t, p_ajustes: ajustes }),
    adminCodigos: (t, tipo, quantos, nota) => rpc("nuvi_admin_codigos", { p_token: t, p_tipo: tipo, p_quantos: quantos, p_nota: nota }),
    perfilSalvar: (t, apelido, visual) => rpc("nuvi_perfil_salvar", { p_token: t, p_apelido: apelido, p_visual: visual || {} }),
    perfilSair: (t) => rpc("nuvi_perfil_sair", { p_token: t }),
    ceu: (t, pagina) => rpc("nuvi_ceu", { p_token: t, p_pagina: pagina || 1 }),
    chefeVencer: (t, numero) => rpc("nuvi_chefe_vencer", { p_token: t, p_chefe: numero }),
    adminNuvis: (t, pagina, busca) => rpc("nuvi_admin_nuvis", { p_token: t, p_pagina: pagina || 1, p_busca: busca || "" }),
    adminPresentear: (t, codigo) => rpc("nuvi_admin_presentear", { p_token: t, p_codigo: codigo }),
    adminModerar: (t, perfil, acao) => rpc("nuvi_admin_moderar", { p_token: t, p_perfil: perfil, p_acao: acao })
  };

  /* ---------- demonstração ---------- */
  const CHAVE = "nuvi_demo_banco";
  const vazio = () => ({
    pessoas: [], eventos: [], funil: [], pedidos: [], erros: [], opinioes: [], codigos: [], admin: "", exemplo: false,
    habitos: {}, medalhas: [], perfis: [], barrados: [], fundadores: [], vitorias: [],
    ajustes: { palavra: null, premium_liberado: false, preco: "14,90", recado: "", link_grupo: "", semana_inicio: null }
  });
  const ler = () => Object.assign(vazio(), N.guarda.ler(CHAVE, null) || {});
  const gravar = (b) => N.guarda.por(CHAVE, b);
  const diaDe = (t) => N.motor ? N.motor.iso(new Date(t)) : new Date(t).toISOString().slice(0, 10);
  const mexer = (fn) => { const b = ler(); const r = fn(b); gravar(b); return Promise.resolve(r); };
  const pessoaDe = (b, t) => b.pessoas.find((p) => p.token === t);
  const gerar = () => {
    const l = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    const b = crypto.getRandomValues(new Uint8Array(8));
    const s = Array.from(b, (x) => l[x % l.length]).join("");
    return "NUVI-" + s.slice(0, 4) + "-" + s.slice(4);
  };
  // código curto de cada Nuvi (ex.: NV-7K3P2Q), como no banco
  const codigoNuvi = (b) => {
    let c;
    do { c = "NV-" + gerar().replace(/^NUVI-|-/g, "").slice(0, 6); } while (b.pessoas.some((p) => p.codigo === c));
    return c;
  };
  const exigeAdmin = (b, t) => t && b.admin === t;
  const SEM = { ok: false, motivo: "sessao" };
  // Premium por mês: mesmo dia do mês seguinte (ou o último dia, quando o mês é mais curto), como no banco
  const maisUmMes = (ms) => {
    const d = new Date(ms), dia = d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + 1);
    d.setDate(Math.min(dia, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return d;
  };
  const fim = (p) => Date.parse(p.premium_ate || "") || 0;
  const ativo = (p) => fim(p) > Date.now();


  /* ---------- medalhas e comunidade (as mesmas regras do banco) ---------- */
  const hojeD = () => (N.motor ? N.motor.hoje() : new Date().toISOString().slice(0, 10));
  const numD = (o, k) => (o && o[k]) || 0;
  function habD(b, id) {
    return (b.habitos[id] = b.habitos[id] || { dias: 0, ultimo_dia: null, sequencia: 0, melhor_sequencia: 0, contagens: {}, hoje: {} });
  }
  function contarD(b, id, nome, teto) {
    const h = habD(b, id), d = hojeD();
    if (h.hoje.dia !== d) h.hoje = { dia: d };
    if (numD(h.hoje, nome) >= teto) return false;
    h.hoje[nome] = numD(h.hoje, nome) + 1;
    h.contagens[nome] = numD(h.contagens, nome) + 1;
    return true;
  }
  function visitarD(b, id) {
    const h = habD(b, id), d = hojeD();
    if (h.ultimo_dia === d) return;
    h.sequencia = h.ultimo_dia === N.motor.mais(d, -1) ? h.sequencia + 1 : 1;
    h.melhor_sequencia = Math.max(h.melhor_sequencia, h.sequencia);
    h.dias++; h.ultimo_dia = d;
  }
  const REGRAS = [
    ["primeiro_ceu", (h, c) => numD(c, "configurou") >= 1], ["seq_3", (h) => h.melhor_sequencia >= 3], ["seq_7", (h) => h.melhor_sequencia >= 7],
    ["seq_30", (h) => h.melhor_sequencia >= 30], ["dias_10", (h) => h.dias >= 10], ["dias_50", (h) => h.dias >= 50],
    ["registro_1", (h, c) => numD(c, "registro") >= 1], ["registro_30", (h, c) => numD(c, "registro") >= 30], ["registro_100", (h, c) => numD(c, "registro") >= 100],
    ["sem_gasto_3", (h, c) => numD(c, "sem_gasto_dia") >= 3], ["conta_1", (h, c) => numD(c, "conta_em_dia") >= 1], ["conta_10", (h, c) => numD(c, "conta_em_dia") >= 10],
    ["guarda_chuva", (h, c) => numD(c, "meta_nova") >= 1], ["pingo_5", (h, c) => numD(c, "guardou_dia") >= 5], ["meta_cheia", (h, c) => numD(c, "meta_atingida") >= 1],
    ["pensou_3", (h, c) => numD(c, "posso_comprar_dia") >= 3], ["copia", (h, c) => numD(c, "backup") >= 1]
  ];
  function premiarD(b, id) {
    const h = b.habitos[id];
    if (!h) return [];
    const novas = [];
    REGRAS.forEach(([m, regra]) => {
      if (regra(h, h.contagens) && !b.medalhas.some((x) => x.p === id && x.m === m)) { b.medalhas.push({ p: id, m, em: hojeD() }); novas.push(m); }
    });
    return novas;
  }
  const TETOS = { gasto_novo: [["registro", 5]], saldo_conferido: [["registro", 5]], sem_gasto: [["registro", 5], ["sem_gasto_dia", 1]],
    conta_em_dia: [["conta_em_dia", 10]], meta_nova: [["meta_nova", 3]], guardou: [["guardou_dia", 1]], meta_atingida: [["meta_atingida", 3]],
    posso_comprar: [["posso_comprar_dia", 1]], backup: [["backup", 1]], configurou: [["configurou", 1]] };
  function registrarD(b, id, nome) {
    if (!TETOS[nome]) return [];
    TETOS[nome].forEach(([k, t]) => contarD(b, id, k, t));
    return premiarD(b, id);
  }
  function conquistasD(b, id) {
    const h = b.habitos[id] || { dias: 0, sequencia: 0, melhor_sequencia: 0, contagens: {}, ultimo_dia: null };
    const d = hojeD();
    return {
      dias: h.dias, sequencia: h.ultimo_dia && h.ultimo_dia >= N.motor.mais(d, -1) ? h.sequencia : 0, melhor_sequencia: h.melhor_sequencia,
      contagens: Object.assign({}, h.contagens), medalhas: b.medalhas.filter((x) => x.p === id).map((x) => ({ id: x.m, em: x.em })),
      fundador: ((b.fundadores || []).find((x) => x.p === id) || {}).n || null,
      vitorias: b.vitorias.filter((v) => v.p === id).map((v) => v.c).sort((x, y) => x - y),
      semana: { ativa: semanaAtivaD(b), fim: b.ajustes.semana_inicio ? N.motor.mais(b.ajustes.semana_inicio, 6) : null }
    };
  }
  const chaveD = (s) => String(s || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
  function motivoApelido(a) {
    a = String(a || "").trim().replace(/\s+/g, " ");
    if (a.length < 3 || a.length > 20) return "tamanho";
    if (!/^[A-Za-zÀ-ÖØ-öø-ÿ0-9 ._-]+$/.test(a)) return "caracteres";
    if (a.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, "").length < 2) return "letras";
    const k = chaveD(a), junto = k.replace(/[ ._-]/g, "");
    if (/[0-9]{4}/.test(junto)) return "numero";
    if (/(www|http|\.(com|br|net|org|io|app|me|link|ly|gg|tv|xyz)([^a-z]|$))/.test(k) || /(www|http|dotcom|wame|tme)/.test(junto)) return "link";
    const leet = junto.replace(/[0134578]/g, (c) => ({ 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", 8: "b" }[c]));
    if (/(porra|caralh|buceta|boceta|xoxota|xereca|piroca|merda|bosta|foder|fodase|fodid|arrombad|vagabund|cuzao|otario|babaca|retardad|viado|bicha|sapatao|traveco|macaco|crioulo|nazi|hitler|estupr|pedofil|cacete|punheta|siririca|putinha|putaria|prostitut|desgracad|filhodaput|fdp|vtnc|pqp|vsf|krl|kct)/.test(leet) ||
        /(^| )(puta|puto|cu|pau|rola|crl|tnc|pinto|bct)( |$)/.test(k)) return "proibido";
    if (/(admin|moderador|suporte|oficial|mateus|equipenuvi)/.test(junto) || junto === "nuvi") return "reservado";
    return null;
  }
  function visualD(b, id, v) {
    v = v || {};
    const meds = b.medalhas.filter((x) => x.p === id).map((x) => x.m);
    const p = b.pessoas.find((x) => x.id === id);
    const tem = (m) => meds.includes(m);
    let e = v.enfeite || "", br = v.brilho || "classico", m = v.medalha || "", ef = v.efeito || "";
    const premios = premiosD(b, id);
    const enf = { "": true, laco: true, flor: tem("registro_1"), estrela: tem("seq_7"), coroa: tem("seq_30"), aureola: tem("dias_50"), arcoiris: tem("meta_cheia") };
    const bri = { classico: true, aurora: tem("seq_3"), lua: tem("dias_10"), sol: tem("registro_30"), galaxia: !!(p && ativo(p)) };
    if (!enf[e] && !premios.includes("enfeite:" + e)) e = "";
    if (!bri[br] && !premios.includes("brilho:" + br)) br = "classico";
    if (m && !tem(m)) m = "";
    if (ef && !premios.includes("efeito:" + ef)) ef = "";
    return { enfeite: e, brilho: br, medalha: m, efeito: ef };
  }
  const perfilD = (b, id) => { const x = b.perfis.find((p) => p.p === id); return x ? { apelido: x.apelido, visual: visualD(b, id, x.visual), oculto: x.oculto } : null; };
  /* chefões: os mesmos de nuvi.chefes() no banco. Para vencer: sequência já feita e todas as medalhas pedidas. */
  const CHEFES = [[1, "Pinguinho", 1, ["primeiro_ceu"], "enfeite:chapeu"], [2, "Neblinosa", 2, ["primeiro_ceu", "registro_1"], "efeito:brilhinhos"],
    [3, "Ventania", 3, ["seq_3", "conta_1"], "brilho:menta"], [4, "Trovoada Jr.", 4, ["registro_1", "guarda_chuva", "sem_gasto_3"], "enfeite:fones"],
    [5, "Granizo", 7, ["seq_7", "pingo_5", "pensou_3"], "efeito:coracoes"], [6, "Arco Sombrio", 10, ["dias_10", "conta_1", "copia", "meta_cheia"], "brilho:ouro"],
    [7, "Monção", 14, ["registro_30", "conta_10"], "enfeite:cartola"], [8, "Ciclone", 21, ["seq_7", "registro_30", "pingo_5", "sem_gasto_3", "pensou_3"], "efeito:estrelas"],
    [9, "Tempestade Rainha", 30, ["seq_30", "registro_100", "meta_cheia"], "brilho:neon"], [10, "O Grande Nimbo", 45, ["seq_30", "dias_50", "registro_100", "conta_10", "meta_cheia", "copia"], "efeito:aurora"]];
  N.CHEFES_REGRAS = CHEFES.map(([numero, apelido, sequencia, medalhas, premio]) => ({ numero, apelido, sequencia, medalhas, premio }));
  const semanaAtivaD = (b) => !!b.ajustes.semana_inicio && hojeD() >= b.ajustes.semana_inicio && hojeD() < N.motor.mais(b.ajustes.semana_inicio, 7);
  const premiosD = (b, id) => CHEFES.filter((c) => b.vitorias.some((v) => v.p === id && v.c === c[0])).map((c) => c[4]);
  function faltaChefeD(b, id, numero) {
    const c = CHEFES.find((x) => x[0] === numero), h = b.habitos[id] || { melhor_sequencia: 0 };
    const tem = new Set(b.medalhas.filter((x) => x.p === id).map((x) => x.m));
    return { sequencia: Math.max(0, c[2] - (h.melhor_sequencia || 0)), medalhas: c[3].filter((m) => !tem.has(m)).sort() };
  }

  function resumoDemo(b, dias) {
    const hoje = diaDe(Date.now());
    const serie = Array.from({ length: dias }, (_, i) => N.motor.mais(hoje, i - dias + 1));
    const ev = b.eventos.map((e) => ({ ...e, dia: diaDe(e.t) }));
    const nasc = b.pessoas.map((p) => ({ id: p.id, dia: diaDe(p.criada) }));
    const conta = (n) => n !== "abriu" && n !== "entrou" && !n.startsWith("viu_");   // trocar de aba não é interação
    const unicos = (lista) => new Set(lista.map((x) => x.p)).size;
    const porDia = serie.map((dia) => {
      const doDia = ev.filter((e) => e.dia === dia);
      return {
        dia, pessoas: unicos(doDia),
        acessos: doDia.filter((e) => e.n === "abriu").length,
        acoes: doDia.filter((e) => conta(e.n)).length,
        novas: nasc.filter((n) => n.dia === dia).length
      };
    });
    const retorno = (d) => {
      const base = nasc.filter((n) => n.dia >= N.motor.mais(serie[0], -7) && N.motor.mais(n.dia, d) < hoje);
      return { base: base.length, voltou: base.filter((n) => ev.some((e) => e.p === n.id && e.dia === N.motor.mais(n.dia, d))).length };
    };
    const ini = serie[0];
    const noPeriodo = ev.filter((e) => e.dia >= ini && e.n !== "abriu" && e.n !== "entrou");
    const recursos = Object.entries(noPeriodo.reduce((m, e) => ((m[e.n] = m[e.n] || []).push(e), m), {}))
      .map(([nome, l]) => ({ nome, usos: l.length, pessoas: unicos(l) })).sort((a, b2) => b2.usos - a.usos);
    const funil = {};
    ["visitou", "comecou", "terminou", "aprovado", "whatsapp"].forEach((p) => {
      funil[p] = b.funil.filter((f) => f.passo === p && diaDe(f.t) >= ini).length;
    });
    funil.entrou = nasc.filter((n) => n.dia >= ini).length;
    funil.configurou = new Set(ev.filter((e) => e.n === "configurou" && nasc.some((n) => n.id === e.p && n.dia >= ini)).map((e) => e.p)).size;
    const respostas = {};
    b.pedidos.filter((p) => diaDe(p.t) >= ini).forEach((p) => {
      Object.entries(p.respostas).forEach(([k, v]) => {
        respostas[k] = respostas[k] || {};
        respostas[k][v] = (respostas[k][v] || 0) + 1;
      });
    });
    const erros = Object.values(b.erros.filter((x) => diaDe(x.t) >= ini).reduce((m, x) => {
      const k = x.mensagem + "|" + x.pagina;
      m[k] = m[k] || { mensagem: x.mensagem, pagina: x.pagina, vezes: 0, quem: new Set(), ultima: x.t };
      m[k].vezes++; m[k].quem.add(x.p); m[k].ultima = Math.max(m[k].ultima, x.t);
      return m;
    }, {})).map((x) => ({ mensagem: x.mensagem, pagina: x.pagina, vezes: x.vezes, pessoas: x.quem.size, ultima: x.ultima }));
    const cont = (tipo, usado) => b.codigos.filter((c) => c.tipo === tipo && !!c.usado === usado).length;
    const a = b.ajustes;
    return {
      ok: true,
      total_pessoas: b.pessoas.length,
      premium_total: b.pessoas.filter(ativo).length,
      premium_vencendo: b.pessoas.filter((p) => ativo(p) && fim(p) <= Date.now() + 7 * 86400000).length,
      premium_vencidos: b.pessoas.filter((p) => fim(p) && !ativo(p)).length,
      ativas_7d: unicos(ev.filter((e) => e.dia > N.motor.mais(hoje, -7))),
      hoje: porDia[porDia.length - 1],
      retorno: { d1: retorno(1), d7: retorno(7) },
      por_dia: porDia, recursos, funil, respostas, erros,
      opinioes: [...b.opinioes].reverse().slice(0, 40).map((o) => ({ texto: o.texto, nota: o.nota, quando: o.t })),
      ajustes: { semana_inicio: a.semana_inicio || null, semana_fim: a.semana_inicio ? N.motor.mais(a.semana_inicio, 6) : null, premium_liberado: a.premium_liberado, preco: a.preco, recado: a.recado, link_grupo: a.link_grupo },
      comunidade: {
        perfis: b.perfis.length, visiveis: b.perfis.filter((x) => !x.oculto).length, ocultos: b.perfis.filter((x) => x.oculto).length, barrados: b.barrados.length,
        com_medalha: new Set(b.medalhas.map((x) => x.p)).size,
        fundadores: b.fundadores.length,
        chefes: b.vitorias.reduce((m, v) => ((m[v.c] = (m[v.c] || 0) + 1), m), {}),
        medalhas: b.medalhas.reduce((m, x) => ((m[x.m] = (m[x.m] || 0) + 1), m), {})
      },
      codigos: { convites_livres: cont("convite", false), convites_usados: cont("convite", true), premium_livres: cont("premium", false), premium_usados: cont("premium", true) },
      exemplo: b.exemplo
    };
  }

  const demo = {
    funil: (v, passo) => mexer((b) => {
      if (!b.funil.some((f) => f.v === v && f.passo === passo)) b.funil.push({ v, passo, t: Date.now() });
      return { ok: true };
    }),
    pedido: (v, respostas, aprovado) => mexer((b) => {
      b.pedidos = b.pedidos.filter((p) => p.v !== v).concat({ v, respostas, aprovado, t: Date.now() });
      return { ok: true };
    }),
    entrar: (palavra) => mexer((b) => {
      const p = String(palavra || "").trim();
      const convite = b.codigos.find((c) => c.tipo === "convite" && !c.usado && c.c === p.toUpperCase());
      if (!convite && p.toLowerCase() !== String(b.ajustes.palavra || N.cfg.demoAcesso).toLowerCase()) return { ok: false, motivo: "errada" };
      const nova = { id: N.id(), token: N.id(), criada: Date.now(), premium_ate: null, codigo: codigoNuvi(b), meses_painel: 0 };
      b.pessoas.push(nova);
      if (convite) convite.usado = true;   // não guarda quem usou
      b.eventos.push({ p: nova.id, n: "entrou", t: Date.now() });
      return { ok: true, token: nova.token };
    }),
    sessao: (t, abriu = true) => mexer((b) => {
      const p = pessoaDe(b, t);
      if (!p) return { ok: false };
      p.codigo = p.codigo || codigoNuvi(b);
      p.vista = Date.now();
      if (abriu) b.eventos.push({ p: p.id, n: "abriu", t: Date.now() });
      let novas = [];
      if (abriu) { visitarD(b, p.id); novas = premiarD(b, p.id); }
      const a = b.ajustes;
      return { ok: true, codigo: p.codigo, conquistas: conquistasD(b, p.id), novas, perfil: perfilD(b, p.id), premium: ativo(p), premium_ate: p.premium_ate || null, premium_liberado: a.premium_liberado, preco: a.preco, recado: a.recado, link_grupo: a.link_grupo };
    }),
    evento: (t, nome) => mexer((b) => {
      const p = pessoaDe(b, t);
      if (!p) return { ok: false };
      if (!/^[a-z][a-z_]{1,39}$/.test(nome || "") || ["entrou", "abriu", "virou_premium"].includes(nome)) return { ok: false };
      b.eventos.push({ p: p.id, n: nome, t: Date.now() });
      if (b.eventos.length > 3000) b.eventos.splice(0, b.eventos.length - 3000);
      return { ok: true, novas: registrarD(b, p.id, nome) };
    }),
    erro: (t, mensagem, pagina) => mexer((b) => {
      const p = pessoaDe(b, t);
      b.erros.push({ p: p ? p.id : "?", mensagem: String(mensagem).slice(0, 300), pagina, t: Date.now() });
      b.erros = b.erros.slice(-200);
      return { ok: true };
    }),
    opiniao: (t, texto, nota) => mexer((b) => {
      const p = pessoaDe(b, t);
      if (!p) return { ok: false };
      b.opinioes.push({ p: p.id, texto: String(texto).slice(0, 600), nota, t: Date.now() });
      return { ok: true };
    }),
    resgatar: (t, codigo) => mexer((b) => {
      const p = pessoaDe(b, t);
      const c = b.codigos.find((x) => x.tipo === "premium" && !x.usado && x.c === String(codigo).trim().toUpperCase());
      if (!p || !c) return { ok: false, motivo: "errada" };
      c.usado = true;
      p.premium_ate = maisUmMes(Math.max(fim(p), Date.now())).toISOString();
      b.eventos.push({ p: p.id, n: "virou_premium", t: Date.now() });
      return { ok: true, premium_ate: p.premium_ate };
    }),
    apagar: (t, v) => mexer((b) => {
      const p = pessoaDe(b, t);
      if (p && v) ["funil", "pedidos"].forEach((k) => (b[k] = b[k].filter((x) => x.v !== v)));
      if (p) {
        const perfil = b.perfis.find((x) => x.p === p.id);
        if (perfil && perfil.oculto && !b.barrados.includes(perfil.chave)) b.barrados.push(perfil.chave);
        b.pessoas = b.pessoas.filter((x) => x !== p);
        ["eventos", "erros", "opinioes", "medalhas", "perfis", "vitorias"].forEach((k) => (b[k] = b[k].filter((x) => x.p !== p.id)));
        delete b.habitos[p.id];
        b.fundadores.forEach((x) => { if (x.p === p.id) x.p = null; });
      }
      return { ok: !!p };
    }),
    adminEntrar: (palavra) => mexer((b) => {
      if (String(palavra || "").trim().toLowerCase() !== String(N.cfg.demoAdmin).toLowerCase()) return { ok: false, motivo: "errada" };
      b.admin = N.id();
      return { ok: true, token: b.admin };
    }),
    adminSair: () => mexer((b) => { b.admin = ""; return { ok: true }; }),
    adminResumo: (t, dias) => mexer((b) => (exigeAdmin(b, t) ? resumoDemo(b, dias || 14) : SEM)),
    adminAjustar: (t, ajustes) => mexer((b) => {
      if (!exigeAdmin(b, t)) return SEM;
      // confere tudo antes de gravar qualquer coisa
      const nova = "palavra_acesso" in ajustes ? String(ajustes.palavra_acesso).trim().toLowerCase() : null;
      if (nova !== null && (nova.length < 4 || nova.length > 60)) return { ok: false, motivo: "palavra_curta" };
      if (ajustes.link_grupo && !/^https:\/\//i.test(ajustes.link_grupo)) return { ok: false, motivo: "link" };
      if ("preco" in ajustes && !/^[0-9]{1,4}(,[0-9]{2})?$/.test(ajustes.preco)) return { ok: false, motivo: "preco" };
      if (nova !== null) b.ajustes.palavra = nova;
      if (["premium_liberado", "comecar_semana"].some((k) => k in ajustes && typeof ajustes[k] !== "boolean")) return { ok: false, motivo: "formato" };
      ["premium_liberado", "preco", "recado", "link_grupo"].forEach((k) => { if (k in ajustes) b.ajustes[k] = ajustes[k]; });
      if (ajustes.comecar_semana === true && !b.ajustes.semana_inicio) b.ajustes.semana_inicio = hojeD();
      return { ok: true };
    }),
    adminCodigos: (t, tipo, quantos, nota) => mexer((b) => {
      if (!exigeAdmin(b, t)) return SEM;
      const codigos = Array.from({ length: Math.max(1, Math.min(50, quantos || 1)) }, gerar);
      codigos.forEach((c) => b.codigos.push({ c, tipo, nota, usado: null }));
      return { ok: true, codigos };
    }),
    perfilSalvar: (t, apelido, visual) => mexer((b) => {
      const p = pessoaDe(b, t);
      if (!p) return { ok: false, motivo: "sessao" };
      const atual = b.perfis.find((x) => x.p === p.id);
      if (atual && atual.alterado_dia === hojeD() && atual.alteracoes >= 10) return { ok: false, motivo: "espera" };
      const nome = String(apelido || "").trim().replace(/\s+/g, " ");
      const motivo = motivoApelido(nome);
      if (motivo) return { ok: false, motivo };
      const k = chaveD(nome);
      if ((!atual || atual.chave !== k) && b.barrados.includes(k)) return { ok: false, motivo: "proibido" };
      if (b.perfis.some((x) => x.chave === k && x.p !== p.id) || CHEFES.some((c) => chaveD(c[1]) === k)) return { ok: false, motivo: "em_uso" };
      if (atual && atual.oculto && atual.chave !== k && !b.barrados.includes(atual.chave)) b.barrados.push(atual.chave);
      if (!atual && semanaAtivaD(b) && !b.fundadores.some((x) => x.p === p.id)) {
        b.fundadores.push({ n: b.fundadores.length + 1, p: p.id });
        b.medalhas.push({ p: p.id, m: "fundador", em: hojeD() });
      }
      const novo = atual || { p: p.id, id_publico: N.id(), oculto: !!p.moderada, alteracoes: 0 };
      Object.assign(novo, { apelido: nome, chave: k, visual: visualD(b, p.id, visual), alteracoes: novo.alterado_dia === hojeD() ? novo.alteracoes + 1 : 1, alterado_dia: hojeD() });
      if (!atual) b.perfis.push(novo);
      return { ok: true, perfil: perfilD(b, p.id) };
    }),
    perfilSair: (t) => mexer((b) => {
      const p = pessoaDe(b, t);
      if (!p) return { ok: false, motivo: "sessao" };
      const x = b.perfis.find((y) => y.p === p.id);
      if (x && x.oculto && !b.barrados.includes(x.chave)) b.barrados.push(x.chave);
      b.perfis = b.perfis.filter((y) => y.p !== p.id);
      return { ok: true };
    }),
    ceu: (t, pagina) => mexer((b) => {
      const p = pessoaDe(b, t);
      if (!p) return { ok: false, motivo: "sessao" };
      if (!b.perfis.some((x) => x.p === p.id)) return { ok: false, motivo: "sem_perfil" };
      const todos = b.perfis.filter((x) => !x.oculto).map((x) => {
        const medalhas = b.medalhas.filter((m) => m.p === x.p).map((m) => m.m).sort();
        const f = b.fundadores.find((y) => y.p === x.p);
        return { apelido: x.apelido, visual: visualD(b, x.p, x.visual), medalhas, sequencia: conquistasD(b, x.p).sequencia, fundador: f ? f.n : null, n: medalhas.length, eu: x.p === p.id, desempate: x.id_publico };
      }).sort((a, c) => c.n - a.n || c.sequencia - a.sequencia || (a.desempate < c.desempate ? -1 : 1)).map((x, i) => Object.assign(x, { pos: i + 1 }));
      todos.forEach((x) => delete x.desempate);
      const pag = Math.max(1, pagina || 1), por = 24;
      const eu = todos.find((x) => x.eu);
      return { ok: true, total: todos.length, pagina: pag, por_pagina: por, minha_posicao: eu ? eu.pos : null, itens: todos.slice((pag - 1) * por, pag * por) };
    }),
    chefeVencer: (t, numero) => mexer((b) => {
      const p = pessoaDe(b, t);
      if (!p) return { ok: false, motivo: "sessao" };
      const c = CHEFES.find((x) => x[0] === numero);
      if (!c) return { ok: false, motivo: "chefe" };
      if (numero > 1 && !b.vitorias.some((v) => v.p === p.id && v.c === numero - 1)) return { ok: false, motivo: "trancado" };
      const falta = faltaChefeD(b, p.id, numero);
      if (falta.sequencia > 0 || falta.medalhas.length) return { ok: false, motivo: "falta", falta };
      if (!b.vitorias.some((v) => v.p === p.id && v.c === numero)) b.vitorias.push({ p: p.id, c: numero, em: hojeD() });
      return { ok: true, premio: c[4], conquistas: conquistasD(b, p.id) };
    }),
    adminNuvis: (t, pagina, busca) => mexer((b) => {
      if (!exigeAdmin(b, t)) return SEM;
      const nome = chaveD(busca || ""), cod = String(busca || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      b.pessoas.forEach((p) => (p.codigo = p.codigo || codigoNuvi(b)));
      const achados = b.pessoas.map((p) => ({ p, perfil: b.perfis.find((x) => x.p === p.id) }))
        .filter(({ p, perfil }) => !nome || (perfil && perfil.chave.includes(nome)) || (cod.length >= 4 && p.codigo.replace("-", "").includes(cod)))
        .sort((a, c) => c.p.criada - a.p.criada || (a.p.codigo < c.p.codigo ? -1 : 1));
      const pag = Math.max(1, pagina || 1), por = 30;
      return { ok: true, pagina: pag, por_pagina: por, total: achados.length, itens: achados.slice((pag - 1) * por, pag * por).map(({ p, perfil }) => ({
        codigo: p.codigo, id: perfil ? perfil.id_publico : null, apelido: perfil ? perfil.apelido : null, oculto: !!(perfil && perfil.oculto),
        visual: perfil ? visualD(b, p.id, perfil.visual) : {}, medalhas: b.medalhas.filter((m) => m.p === p.id).length,
        fundador: ((b.fundadores || []).find((f) => f.p === p.id) || {}).n || null,
        entrou: new Date(p.criada).toISOString(), visto: new Date(p.vista || p.criada).toISOString(),
        premium_ate: p.premium_ate || null, premium: ativo(p), meses_painel: p.meses_painel || 0 })) };
    }),
    adminPresentear: (t, codigo) => mexer((b) => {
      if (!exigeAdmin(b, t)) return SEM;
      const p = b.pessoas.find((x) => x.codigo === String(codigo || "").trim().toUpperCase());
      if (!p) return { ok: false, motivo: "nuvi" };
      p.premium_ate = maisUmMes(Math.max(fim(p), Date.now())).toISOString();
      p.meses_painel = (p.meses_painel || 0) + 1;
      return { ok: true, premium_ate: p.premium_ate };
    }),
    adminModerar: (t, perfil, acao) => mexer((b) => {
      if (!exigeAdmin(b, t)) return SEM;
      const x = b.perfis.find((y) => y.id_publico === perfil);
      if (!x) return { ok: false, motivo: "perfil" };
      const pessoa = b.pessoas.find((y) => y.id === x.p);
      if (acao === "ocultar") { x.oculto = true; if (pessoa) pessoa.moderada = true; if (!b.barrados.includes(x.chave)) b.barrados.push(x.chave); }
      else if (acao === "reexibir") { x.oculto = false; if (pessoa) pessoa.moderada = false; b.barrados = b.barrados.filter((c) => c !== x.chave); }
      else if (acao === "remover") { if (!b.barrados.includes(x.chave)) b.barrados.push(x.chave); b.perfis = b.perfis.filter((y) => y !== x); }
      else return { ok: false, motivo: "acao" };
      return { ok: true };
    }),
    /* só na demonstração: números inventados para ver o painel cheio, sempre sinalizados */
    exemplo: () => mexer((b) => {
      const agora = Date.now(), DIA = 86400000;
      let semente = 7;
      const r = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
      b.exemplo = true;
      for (let i = 0; i < 64; i++) {
        const idade = Math.floor(r() * r() * 14);
        const id = "ex" + i;
        b.pessoas.push({ id, token: "ex" + i, codigo: codigoNuvi(b), criada: agora - idade * DIA, premium_ate: r() < 0.08 ? new Date(agora + (2 + (i % 27)) * DIA).toISOString() : null });
        b.eventos.push({ p: id, n: "entrou", t: agora - idade * DIA });
        if (r() < 0.78) b.eventos.push({ p: id, n: "configurou", t: agora - idade * DIA });
        for (let d = idade; d >= 0; d--) {
          if (d !== idade && r() > 0.52) continue;
          const t = agora - d * DIA - Math.floor(r() * 3600000);
          b.eventos.push({ p: id, n: "abriu", t });
          ["gasto_novo", "conta_paga", "posso_comprar", "arrastou_previsao", "sem_gasto", "guardou"].forEach((n, k) => {
            if (r() < [0.6, 0.22, 0.14, 0.3, 0.12, 0.08][k]) b.eventos.push({ p: id, n, t });
          });
        }
      }
      const passos = [["visitou", 410], ["comecou", 214], ["terminou", 176], ["aprovado", 118], ["whatsapp", 83]];
      passos.forEach(([passo, n]) => { for (let i = 0; i < n; i++) b.funil.push({ v: "ex" + i, passo, t: agora - Math.floor(r() * 13) * DIA }); });
      const escolhas = { entrada: ["mes", "mes", "mes", "semana", "varia", "nada"], foco: ["contas", "contas", "gastar", "cartao", "juntar"], rotina: ["todo_dia", "todo_dia", "as_vezes", "dificil"], preco: ["sim", "talvez", "talvez", "nao"] };
      for (let i = 0; i < 150; i++) {
        const respostas = {};
        Object.entries(escolhas).forEach(([k, l]) => (respostas[k] = l[Math.floor(r() * l.length)]));
        b.pedidos.push({ v: "exq" + i, respostas, aprovado: true, t: agora - Math.floor(r() * 13) * DIA });
      }
      // medalhas, chefões e alguns Nuvis no céu, também de exemplo
      const ids = ["primeiro_ceu", "registro_1", "seq_3", "conta_1", "guarda_chuva", "dias_10", "seq_7", "pensou_3", "copia", "pingo_5", "registro_30"];
      for (let i = 0; i < 64; i++) {
        const quantas = Math.floor(r() * r() * ids.length) + (r() < 0.78 ? 1 : 0);
        ids.slice(0, quantas).forEach((m) => b.medalhas.push({ p: "ex" + i, m, em: hojeD() }));
        const chefes = Math.floor(r() * r() * 5);
        for (let c = 1; c <= chefes; c++) b.vitorias.push({ p: "ex" + i, c, em: hojeD() });
        if (i < 9) b.perfis.push({ p: "ex" + i, id_publico: "ex-perfil-" + i, apelido: "Exemplo " + (i + 1), chave: "exemplo " + (i + 1), visual: {}, oculto: i === 8, alteracoes: 1, alterado_dia: hojeD() });
      }
      b.opinioes.push({ p: "ex1", texto: "Exemplo: queria um aviso um dia antes da conta vencer.", nota: 3, t: agora - DIA });
      b.opinioes.push({ p: "ex2", texto: "Exemplo: não achei onde mudar o valor do salário.", nota: 2, t: agora - 2 * DIA });
      b.erros.push({ p: "ex3", mensagem: "Exemplo: falha ao salvar (armazenamento cheio)", pagina: "app", t: agora - DIA });
      return { ok: true };
    }),
    limpar: () => { N.guarda.tirar(CHAVE); return Promise.resolve({ ok: true }); }
  };

  N.api = modo === "supabase" ? remoto : demo;
  N.api.modo = modo;

  /* Registra erros da página para aparecerem no painel. */
  N.vigiarErros = function (pagina, token) {
    let enviados = 0;
    const mandar = (m) => {
      if (enviados++ >= 5 || !m) return;
      const ua = navigator.userAgent.replace(/^Mozilla\/5\.0 /, "").slice(0, 120);
      N.api.erro(token ? token() : "", String(m).slice(0, 300), pagina, ua).catch(() => {});
    };
    window.addEventListener("error", (e) => mandar(e.message + (e.lineno ? " (linha " + e.lineno + ")" : "")));
    window.addEventListener("unhandledrejection", (e) => mandar("Promessa: " + ((e.reason && e.reason.message) || e.reason)));
  };
})();
