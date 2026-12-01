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
    adminCodigos: (t, tipo, quantos, nota) => rpc("nuvi_admin_codigos", { p_token: t, p_tipo: tipo, p_quantos: quantos, p_nota: nota })
  };

  /* ---------- demonstração ---------- */
  const CHAVE = "nuvi_demo_banco";
  const vazio = () => ({
    pessoas: [], eventos: [], funil: [], pedidos: [], erros: [], opinioes: [], codigos: [], admin: "", exemplo: false,
    ajustes: { palavra: N.cfg.demoAcesso, premium_liberado: false, preco: "14,99", recado: "", link_grupo: "" }
  });
  const ler = () => N.guarda.ler(CHAVE, null) || vazio();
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
      ajustes: { premium_liberado: a.premium_liberado, preco: a.preco, recado: a.recado, link_grupo: a.link_grupo },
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
      if (!convite && p.toLowerCase() !== b.ajustes.palavra) return { ok: false, motivo: "errada" };
      const nova = { id: N.id(), token: N.id(), criada: Date.now(), premium_ate: null };
      b.pessoas.push(nova);
      if (convite) convite.usado = true;   // não guarda quem usou
      b.eventos.push({ p: nova.id, n: "entrou", t: Date.now() });
      return { ok: true, token: nova.token };
    }),
    sessao: (t, abriu = true) => mexer((b) => {
      const p = pessoaDe(b, t);
      if (!p) return { ok: false };
      if (abriu) b.eventos.push({ p: p.id, n: "abriu", t: Date.now() });
      const a = b.ajustes;
      return { ok: true, premium: ativo(p), premium_ate: p.premium_ate || null, premium_liberado: a.premium_liberado, preco: a.preco, recado: a.recado, link_grupo: a.link_grupo };
    }),
    evento: (t, nome) => mexer((b) => {
      const p = pessoaDe(b, t);
      if (!p) return { ok: false };
      b.eventos.push({ p: p.id, n: nome, t: Date.now() });
      if (b.eventos.length > 3000) b.eventos.splice(0, b.eventos.length - 3000);
      return { ok: true };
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
        b.pessoas = b.pessoas.filter((x) => x !== p);
        ["eventos", "erros", "opinioes"].forEach((k) => (b[k] = b[k].filter((x) => x.p !== p.id)));
      }
      return { ok: !!p };
    }),
    adminEntrar: (palavra) => mexer((b) => {
      if (palavra !== N.cfg.demoAdmin) return { ok: false, motivo: "errada" };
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
      ["premium_liberado", "preco", "recado", "link_grupo"].forEach((k) => { if (k in ajustes) b.ajustes[k] = ajustes[k]; });
      return { ok: true };
    }),
    adminCodigos: (t, tipo, quantos, nota) => mexer((b) => {
      if (!exigeAdmin(b, t)) return SEM;
      const codigos = Array.from({ length: Math.max(1, Math.min(50, quantos || 1)) }, gerar);
      codigos.forEach((c) => b.codigos.push({ c, tipo, nota, usado: null }));
      return { ok: true, codigos };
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
        b.pessoas.push({ id, token: "ex" + i, criada: agora - idade * DIA, premium_ate: r() < 0.08 ? new Date(agora + (2 + (i % 27)) * DIA).toISOString() : null });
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
