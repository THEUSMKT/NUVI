/* Motor da previsão. Funções puras, sem tela. Dinheiro sempre em centavos (inteiros).
   Datas sempre como texto "AAAA-MM-DD". */
(function (raiz) {
  const M = {};
  const dois = (n) => String(n).padStart(2, "0");

  M.iso = (d) => d.getFullYear() + "-" + dois(d.getMonth() + 1) + "-" + dois(d.getDate());
  M.data = (s) => { const [a, m, d] = s.split("-").map(Number); return new Date(a, m - 1, d, 12); };
  M.hoje = () => M.iso(new Date());
  M.mais = (s, n) => { const d = M.data(s); d.setDate(d.getDate() + n); return M.iso(d); };
  M.entre = (a, b) => Math.round((M.data(b) - M.data(a)) / 86400000);

  // dia do mês respeitando meses curtos (dia 31 em fevereiro vira 28/29)
  M.noMes = (ano, mes0, dia) => {
    const ultimo = new Date(ano, mes0 + 1, 0).getDate();
    return M.iso(new Date(ano, mes0, Math.min(dia, ultimo), 12));
  };
  // próxima data com esse dia do mês, a partir de "desde" (inclusive)
  M.proximoDia = (desde, dia) => {
    const d = M.data(desde);
    const este = M.noMes(d.getFullYear(), d.getMonth(), dia);
    return este >= desde ? este : M.noMes(d.getFullYear(), d.getMonth() + 1, dia);
  };

  function mensais(dia, inicio, de, ate, maximo) {
    const saida = [];
    const base = M.data(inicio);
    for (let k = 0; k < (maximo == null ? 600 : maximo); k++) {
      const quando = M.noMes(base.getFullYear(), base.getMonth() + k, dia);
      if (quando > ate) break;
      if (quando >= de) saida.push({ data: quando, k });
    }
    return saida;
  }

  /* conta: {id, nome, valor, tipo: 'unica'|'mensal'|'parcelada', inicio, dia, total, jaPagas, pagas: []} */
  M.ocorrenciasConta = (c, de, ate) => {
    const item = (data, extra) => Object.assign({ contaId: c.id, nome: c.nome, valor: c.valor, data }, extra);
    if (c.tipo === "unica") return c.inicio >= de && c.inicio <= ate ? [item(c.inicio)] : [];
    if (c.tipo === "parcelada") {
      const ja = c.jaPagas || 0;
      return mensais(c.dia, c.inicio, de, ate, Math.max(0, c.total - ja))
        .map((o) => item(o.data, { parcela: ja + o.k + 1, total: c.total }));
    }
    return mensais(c.dia, c.inicio, de, ate).map((o) => item(o.data));
  };

  /* renda: {id, nome, valor, freq: 'mensal'|'quinzenal'|'semanal'|'varia', dia, dia2, semana} */
  M.ocorrenciasRenda = (r, de, ate) => {
    if (!r || r.freq === "varia" || !r.valor || de > ate) return [];
    const datas = [];
    if (r.freq === "semanal") {
      let d = de;
      const alvo = ((Math.trunc(r.semana) % 7) + 7) % 7 || 0;   // dado estragado nunca prende o laço
      for (let i = 0; i < 7 && M.data(d).getDay() !== alvo; i++) d = M.mais(d, 1);
      for (; d <= ate; d = M.mais(d, 7)) datas.push(d);
    } else {
      const dias = r.freq === "quinzenal" ? [r.dia, r.dia2] : [r.dia];
      const ini = M.data(de);
      for (let k = 0; k < 600; k++) {
        const ano = ini.getFullYear(), mes = ini.getMonth() + k;
        if (M.noMes(ano, mes, 1) > ate) break;
        dias.forEach((dia) => {
          const q = M.noMes(ano, mes, dia);
          if (q >= de && q <= ate && !datas.includes(q)) datas.push(q);
        });
      }
    }
    return datas.sort().map((data) => ({ data, valor: r.valor, nome: r.nome, rendaId: r.id }));
  };

  /* contas ainda não pagas com vencimento até "ate" (inclui atrasadas) */
  M.pendentes = (e, ate) => {
    const saida = [];
    (e.contas || []).forEach((c) => {
      M.ocorrenciasConta(c, c.inicio, ate).forEach((o) => {
        if (!(c.pagas || []).includes(o.data)) saida.push(o);
      });
    });
    return saida.sort((a, b) => a.data.localeCompare(b.data) || a.nome.localeCompare(b.nome));
  };

  M.entradas = (e, de, ate) =>
    (e.rendas || []).flatMap((r) =>
      M.ocorrenciasRenda(r, de, ate).filter((o) => !(r.resolvidas || []).includes(o.data))
    ).sort((a, b) => a.data.localeCompare(b.data));

  /* o primeiro vencimento ainda não pago de uma conta (ou null) */
  M.proximoVencimento = (c) => {
    const o = M.ocorrenciasConta(c, c.inicio, M.mais(c.inicio, 366 * 36)).find((x) => !(c.pagas || []).includes(x.data));
    return o ? o.data : null;
  };

  /* a pessoa disse hoje que esse dinheiro de hoje ainda não caiu */
  M.adiada = (e, o, hoje) => o.data === hoje && !!e.vistos && e.vistos["adiado_" + o.rendaId + o.data] === hoje;

  /* dias de pagamento que já chegaram e a pessoa ainda não disse se caiu */
  M.paraConfirmar = (e, hoje) => {
    const desde = M.mais(e.criadoEm, 1);
    const limite = M.mais(hoje, -20);
    return M.entradas(e, desde > limite ? desde : limite, hoje);
  };

  M.gastoEm = (e, dia) => (e.gastos || []).filter((g) => g.data === dia).reduce((s, g) => s + g.valor, 0);

  /* média de gasto por dia nos últimos 14 dias (sem contar hoje); null enquanto há pouco histórico */
  M.mediaDiaria = (e, hoje) => {
    let ini = M.mais(hoje, -14);
    if (e.criadoEm > ini) ini = e.criadoEm;
    const dias = M.entre(ini, hoje);
    if (dias < 3) return null;
    const lista = (e.gastos || []).filter((g) => g.data >= ini && g.data < hoje);
    if (lista.length < 2) return null;
    return Math.round(lista.reduce((s, g) => s + g.valor, 0) / dias);
  };

  M.resumo = (e, hoje) => {
    const futuras = M.entradas(e, M.mais(hoje, 1), M.mais(hoje, 62));
    const proxima = futuras[0] || null;
    const fim = proxima ? M.mais(proxima.data, -1) : M.mais(hoje, 14);
    const dias = M.entre(hoje, fim) + 1;
    // salário com data de hoje ainda não confirmado entra como "esperado",
    // a não ser que a pessoa já tenha avisado que ainda não caiu
    const deHoje = hoje > e.criadoEm ? M.entradas(e, hoje, hoje) : [];
    const soma = (l) => l.reduce((s, o) => s + o.valor, 0);
    const esperadoHoje = soma(deHoje.filter((o) => !M.adiada(e, o, hoje)));
    const aguardando = soma(deHoje.filter((o) => M.adiada(e, o, hoje)));
    const aVencer = M.pendentes(e, fim);
    const totalAVencer = aVencer.reduce((s, o) => s + o.valor, 0);
    const gastoHoje = M.gastoEm(e, hoje);
    const sobraCiclo = e.saldo + esperadoHoje - totalAVencer;  // o que sobra até o próximo dinheiro

    // olha mais um ciclo: o próximo dinheiro cobre o que vence depois dele? se não, segura uma parte agora
    let reservado = 0, apertoFuturo = null;
    if (proxima && sobraCiclo >= 0) {
      const depois = M.projecao(e, hoje, dias + 31).slice(dias);
      const menor = depois.reduce((m, p) => Math.min(m, p.saldo), Infinity);
      if (menor < sobraCiclo) {
        reservado = sobraCiclo - Math.max(0, menor);
        if (menor < 0) apertoFuturo = { falta: -menor, data: depois.find((p) => p.saldo < 0).data };
      }
    }
    const sobra = sobraCiclo - reservado;
    const porDia = apertoFuturo ? 0 : Math.max(0, Math.floor((sobra + gastoHoje) / dias));
    const restaHoje = porDia - gastoHoje;
    const media = M.mediaDiaria(e, hoje);

    let clima = "sol", falta = 0, diaDaFalta = null;
    if (sobra < 0) {
      clima = "tempestade";
      falta = -sobra;
      let acum = e.saldo + esperadoHoje;
      for (const o of aVencer) {
        acum -= o.valor;
        if (acum < 0) { diaDaFalta = o.data < hoje ? hoje : o.data; break; }
      }
      if (!diaDaFalta) diaDaFalta = hoje;
    } else {
      if (apertoFuturo) { clima = "chuva"; falta = apertoFuturo.falta; diaDaFalta = apertoFuturo.data; }
      else if (media) {
        const ponto = M.projecao(e, hoje, dias, { ritmo: media }).find((p) => p.saldo < 0);
        if (ponto) { clima = "chuva"; diaDaFalta = ponto.data; }
      }
      const apertado = Math.max(1500, media ? Math.round(media * 0.8) : 0);
      if (clima === "sol" && (restaHoje < 0 || porDia < apertado)) clima = "nublado";
    }
    return { hoje, proxima, fim, dias, esperadoHoje, aguardando, aVencer, totalAVencer, sobra, reservado, apertoFuturo, porDia, gastoHoje, restaHoje, media, clima, falta, diaDaFalta };
  };

  /* saldo previsto dia a dia. opcoes: {ritmo: centavos/dia, ritmoDias, extras: [{data, valor}]} */
  M.projecao = (e, hoje, dias, opcoes) => {
    const { ritmo = 0, ritmoDias = Infinity, extras = [] } = opcoes || {};
    const fim = M.mais(hoje, dias - 1);
    const contas = M.pendentes(e, fim).concat(extras);
    const entradas = M.entradas(e, hoje > e.criadoEm ? hoje : M.mais(hoje, 1), fim).filter((o) => !M.adiada(e, o, hoje));
    let saldo = e.saldo;
    const saida = [];
    for (let i = 0; i < dias; i++) {
      const data = M.mais(hoje, i);
      const ent = entradas.filter((o) => o.data === data).reduce((s, o) => s + o.valor, 0);
      const lista = contas.filter((o) => (i === 0 ? o.data <= data : o.data === data));
      const sai = lista.reduce((s, o) => s + o.valor, 0);
      saldo += ent - sai - (i === 0 || i >= ritmoDias ? 0 : ritmo);
      saida.push({ data, saldo, entrada: ent, saida: sai, contas: lista.map((o) => o.nome).filter(Boolean) });
    }
    return saida;
  };

  M.climaDoPonto = (saldo, porDia) =>
    saldo < 0 ? "tempestade" : saldo < Math.max(5000, porDia * 3) ? "nublado" : "sol";

  /* "Posso comprar?" Compara a previsão com e sem a compra. */
  M.simular = (e, hoje, valor, parcelas) => {
    const antes = M.resumo(e, hoje);
    const copia = JSON.parse(JSON.stringify(e));
    const horizonte = parcelas > 1 ? Math.min(31 * parcelas, 31 * 24) : Math.max(antes.dias, 31);
    if (parcelas > 1) {
      const base = Math.floor(valor / parcelas);
      const inicio = M.mais(hoje, 30);
      copia.contas.push({ id: "sim", nome: "Compra simulada", valor: base, tipo: "parcelada", inicio, dia: M.data(inicio).getDate(), total: parcelas, jaPagas: 0, pagas: [] });
    } else {
      copia.saldo -= valor;
    }
    const depois = M.resumo(copia, hoje);
    // conta também o ritmo de gasto do dia a dia no próximo mês; mais longe que isso, só o que está cadastrado
    const ritmo = antes.media || 0;
    const menor = (est) => M.projecao(est, hoje, horizonte, { ritmo, ritmoDias: 31 }).reduce((m, p) => (p.saldo < m.saldo ? p : m));
    const menorAntes = menor(e), menorDepois = menor(copia);
    let veredito = "cabe";
    if (menorDepois.saldo < 0 || depois.sobra < 0) veredito = "nao";
    else if (depois.porDia < antes.porDia * 0.6 || menorDepois.saldo < Math.max(5000, valor * 0.2)) veredito = "aperta";
    return { antes, depois, menorAntes, menorDepois, veredito, horizonte, parcela: parcelas > 1 ? Math.floor(valor / parcelas) : valor };
  };

  /* Ordem para quitar dívidas. dividas: [{nome, saldo, juros (% ao mês), pagamento}] */
  M.planoDividas = (dividas, extra, metodo) => {
    const lista = dividas.map((d) => ({ ...d, resta: d.saldo, quitadaEm: null }));
    const ordem = [...lista].sort((a, b) => (metodo === "menor" ? a.saldo - b.saldo : b.juros - a.juros || a.saldo - b.saldo));
    const orcamento = lista.reduce((s, d) => s + d.pagamento, 0) + (extra || 0);
    let meses = 0, juros = 0;
    while (lista.some((d) => d.resta > 0) && meses < 360) {
      meses++;
      let disponivel = orcamento;
      lista.forEach((d) => { if (d.resta > 0) { const j = Math.round(d.resta * d.juros / 100); d.resta += j; juros += j; } });
      lista.forEach((d) => { if (d.resta > 0) { const p = Math.min(d.resta, d.pagamento, disponivel); d.resta -= p; disponivel -= p; } });
      ordem.forEach((d) => { if (d.resta > 0 && disponivel > 0) { const p = Math.min(d.resta, disponivel); d.resta -= p; disponivel -= p; } });
      lista.forEach((d) => { if (d.resta <= 0 && !d.quitadaEm) d.quitadaEm = meses; });
      if (lista.reduce((s, d) => s + d.resta, 0) > 1e12) break;
    }
    const possivel = lista.every((d) => d.resta <= 0);
    return { possivel, meses, juros, ordem: ordem.map((d) => ({ nome: d.nome, quitadaEm: d.quitadaEm })) };
  };

  /* dias seguidos olhando o céu; um único dia esquecido não zera */
  M.sequencia = (dias, hoje) => {
    const set = new Set(dias || []);
    let n = 0, falhas = 0;
    for (let i = 0; i < 400; i++) {
      if (set.has(M.mais(hoje, -i))) { n++; falhas = 0; }
      else if (++falhas > 1) break;
    }
    return n;
  };

  M.porMes = (e, hoje, meses) => {
    const d = M.data(hoje);
    const saida = [];
    let saldo = e.saldo;
    for (let k = 0; k < meses; k++) {
      const ini = k === 0 ? hoje : M.noMes(d.getFullYear(), d.getMonth() + k, 1);
      const fim = M.noMes(d.getFullYear(), d.getMonth() + k, 31);
      const entra = M.entradas(e, k === 0 && hoje <= e.criadoEm ? M.mais(hoje, 1) : ini, fim).reduce((s, o) => s + o.valor, 0);
      const contas = (k === 0 ? M.pendentes(e, fim) : M.pendentes(e, fim).filter((o) => o.data >= ini)).reduce((s, o) => s + o.valor, 0);
      saldo += entra - contas;
      saida.push({ mes: ini.slice(0, 7), entra, contas, sobra: entra - contas, saldo });
    }
    return saida;
  };

  if (typeof module !== "undefined" && module.exports) module.exports = M;
  else (raiz.Nuvi = raiz.Nuvi || {}).motor = M;
})(typeof window !== "undefined" ? window : globalThis);
