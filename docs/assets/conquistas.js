/* Nuvi · medalhas. As regras de verdade ficam no servidor (banco/schema.sql, nuvi.premiar);
   aqui estão os nomes, as dicas e o que cada medalha desbloqueia para o Nuvi. Só hábitos: nada de valores. */
(function () {
  const N = window.Nuvi;
  const I = {
    sol: '<circle cx="12" cy="12" r="4.2"/><path d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M5.6 18.4l1.7-1.7M16.7 7.3l1.7-1.7"/>',
    chama: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.1 0-3.4 2.5-5.3 3.6-8.4.4 2 1.6 3.1 2.6 3.6.2-2.8 1.5-5.2 3.6-7.1-.3 3.3 3.2 5.6 3.2 10.4C18.5 18.1 15.9 21 12 21z"/>',
    calendario: '<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M8 3.5v4M16 3.5v4M4 10h16M9 14.5l2 2 4-4"/>',
    lua: '<path d="M19.5 14.5A7.5 7.5 0 1 1 9.5 4.5a6 6 0 0 0 10 10z"/>',
    lapis: '<path d="M5 19l1-4L15.5 5.5a2.1 2.1 0 0 1 3 3L9 18z"/><path d="M13.5 7.5l3 3"/>',
    folha: '<path d="M7 3.5h7.5L19 8v12.5H7z"/><path d="M14.5 3.5V8H19M10 12.5h6M10 16h6"/>',
    coroa: '<path d="M4 17.5l-1-10 5 4 4-6 4 6 5-4-1 10z"/><path d="M5 20.5h14"/>',
    folga: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.5l2.4 2.4L15.8 10"/>',
    check: '<path d="M4.5 12.5l4.5 4.5L19.5 6.5"/>',
    relogio: '<circle cx="12" cy="12.5" r="8"/><path d="M12 8.5v4l3 2M9 3.5h6"/>',
    guarda: '<path d="M3 12a9 9 0 0 1 18 0z"/><path d="M12 12v6.5a2.3 2.3 0 0 1-4.6 0M12 3V2"/>',
    gota: '<path d="M12 3.5c3.8 4.7 6 8 6 10.8a6 6 0 0 1-12 0c0-2.8 2.2-6.1 6-10.8z"/>',
    estrela: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
    pensa: '<path d="M6 15.5a5.5 5.5 0 1 1 11.5-2.3"/><circle cx="12" cy="12" r="0" /><path d="M10.5 9.5a2 2 0 1 1 2.4 2c-.6.2-.9.6-.9 1.2v.5"/><circle cx="12" cy="16" r=".4"/><circle cx="17.5" cy="18" r="1.3"/><circle cx="20" cy="21" r=".8"/>',
    escudo: '<path d="M12 3.5l7 2.6v5.6c0 4.3-2.9 7.4-7 8.8-4.1-1.4-7-4.5-7-8.8V6.1z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
    bandeira: '<path d="M6 21V4M6 4.5h11l-2.5 4 2.5 4H6"/>'
  };
  // grupo: só para arrumar a vitrine. cor: a cor da medalha
  N.MEDALHAS = [
    { id: "primeiro_ceu", nome: "Primeiro céu", como: "Montar a primeira previsão.", dica: "Termine o cadastro inicial do Nuvi.", cor: "#7cc8ff", icone: "sol", grupo: "Começo" },
    { id: "registro_1", nome: "Primeira anotação", como: "Anotar um gasto, marcar “Hoje não gastei” ou corrigir o saldo.", dica: "Toque no botão rosa “Gastei” ou em “Hoje não gastei”.", cor: "#a78bff", icone: "lapis", grupo: "Começo", contador: "registro", meta: 1 },
    { id: "seq_3", nome: "Três dias seguidos", como: "Abrir o Nuvi 3 dias seguidos.", dica: "Dê uma olhadinha no céu uma vez por dia.", cor: "#ffb86b", icone: "chama", grupo: "Constância", seq: 3 },
    { id: "seq_7", nome: "Semana de céu", como: "Abrir o Nuvi 7 dias seguidos.", dica: "Uma olhadinha por dia, por uma semana.", cor: "#ff8f6b", icone: "chama", grupo: "Constância", seq: 7 },
    { id: "seq_30", nome: "Mês inteiro", como: "Abrir o Nuvi 30 dias seguidos.", dica: "Um mês de olhadinhas diárias. Dá para ligar o Lembrete diário em Meu Nuvi.", cor: "#ff5f8f", icone: "coroa", grupo: "Constância", seq: 30 },
    { id: "dias_10", nome: "10 dias com o Nuvi", como: "Abrir o Nuvi em 10 dias diferentes.", dica: "Não precisa ser seguido: cada dia conta.", cor: "#8fa4ff", icone: "calendario", grupo: "Constância", dias: 10 },
    { id: "dias_50", nome: "50 dias com o Nuvi", como: "Abrir o Nuvi em 50 dias diferentes.", dica: "Cada dia que você abre conta, mesmo com pausas.", cor: "#6c7bff", icone: "lua", grupo: "Constância", dias: 50 },
    { id: "registro_30", nome: "Diário em dia", como: "Fazer 30 anotações.", dica: "Anotações contam até 5 por dia: gastos, dias sem gasto e saldo corrigido.", cor: "#b98bff", icone: "folha", grupo: "Registros", contador: "registro", meta: 30 },
    { id: "registro_100", nome: "Mestre das anotações", como: "Fazer 100 anotações.", dica: "Anotações contam até 5 por dia.", cor: "#d46bff", icone: "estrela", grupo: "Registros", contador: "registro", meta: 100 },
    { id: "sem_gasto_3", nome: "Três dias sem gasto", como: "Marcar “Hoje não gastei” em 3 dias.", dica: "No fim de um dia sem gastos, toque em “Hoje não gastei”.", cor: "#7ee0b0", icone: "folga", grupo: "Registros", contador: "sem_gasto_dia", meta: 3 },
    { id: "conta_1", nome: "Conta em dia", como: "Marcar uma conta como paga até o vencimento.", dica: "Cadastre suas contas e marque o ✓ quando pagar.", cor: "#5fd4a0", icone: "check", grupo: "Contas", contador: "conta_em_dia", meta: 1 },
    { id: "conta_10", nome: "Pontual", como: "Pagar 10 contas em dia.", dica: "Marque cada conta paga até o dia do vencimento.", cor: "#2fbf8f", icone: "relogio", grupo: "Contas", contador: "conta_em_dia", meta: 10 },
    { id: "guarda_chuva", nome: "Guarda-chuva aberto", como: "Abrir o primeiro guarda-chuva.", dica: "Na aba Guardar, abra um guarda-chuva para um plano ou imprevisto.", cor: "#7cc8ff", icone: "guarda", grupo: "Guardar", contador: "meta_nova", meta: 1 },
    { id: "pingo_5", nome: "Pingo a pingo", como: "Guardar dinheiro em 5 dias diferentes.", dica: "Qualquer valor conta. Guarde um pouquinho em dias diferentes.", cor: "#5fb0ff", icone: "gota", grupo: "Guardar", contador: "guardou_dia", meta: 5 },
    { id: "meta_cheia", nome: "Guarda-chuva cheio", como: "Completar um guarda-chuva.", dica: "Guarde até chegar ao valor que você escolheu.", cor: "#ffd166", icone: "estrela", grupo: "Guardar", contador: "meta_atingida", meta: 1 },
    { id: "pensou_3", nome: "Pensou antes", como: "Usar “Posso comprar?” em 3 dias.", dica: "Antes de uma compra, veja o efeito em “Posso comprar?”.", cor: "#ff9ed2", icone: "pensa", grupo: "Cuidado", contador: "posso_comprar_dia", meta: 3 },
    { id: "copia", nome: "Cópia guardada", como: "Fazer uma cópia de segurança.", dica: "Em Meu Nuvi, abra Meus dados e faça uma cópia.", cor: "#9fb3d9", icone: "escudo", grupo: "Cuidado", contador: "backup", meta: 1 },
    // só na primeira semana do céu: quem dá nome ao Nuvi nesses 7 dias ganha um número, para sempre
    { id: "fundador", nome: "Fundador", como: "Dar nome ao Nuvi na primeira semana do céu.", dica: "Só existiu na primeira semana. Quem tem, guarda para sempre.", cor: "#ffcf5a", icone: "bandeira", grupo: "Especial", especial: true }
  ];
  const porId = {};
  N.MEDALHAS.forEach((m) => (porId[m.id] = m));
  N.medalha = (id) => porId[id];

  /* o que cada medalha desbloqueia (as mesmas regras de nuvi.visual_limpo no servidor) */
  N.ENFEITES_INFO = [
    { id: "", nome: "Sem enfeite" },
    { id: "laco", nome: "Laço" },
    { id: "flor", nome: "Flor", precisa: "registro_1" },
    { id: "chapeu", nome: "Chapéu de festa", chefe: 1 },
    { id: "estrela", nome: "Estrela", precisa: "seq_7" },
    { id: "fones", nome: "Fones", chefe: 4 },
    { id: "arcoiris", nome: "Arco-íris", precisa: "meta_cheia" },
    { id: "cartola", nome: "Cartola", chefe: 7 },
    { id: "coroa", nome: "Coroa", precisa: "seq_30" },
    { id: "aureola", nome: "Auréola", precisa: "dias_50" }
  ];
  N.BRILHOS_INFO = [
    { id: "classico", nome: "Clássico" },
    { id: "aurora", nome: "Aurora", precisa: "seq_3" },
    { id: "menta", nome: "Menta", chefe: 3 },
    { id: "lua", nome: "Lua cheia", precisa: "dias_10" },
    { id: "ouro", nome: "Dourado", chefe: 6 },
    { id: "sol", nome: "Pôr do sol", precisa: "registro_30" },
    { id: "neon", nome: "Neon", chefe: 9 },
    { id: "galaxia", nome: "Galáxia", premium: true }
  ];
  N.EFEITOS_INFO = [
    { id: "", nome: "Sem efeito" },
    { id: "brilhinhos", nome: "Brilhinhos", chefe: 2 },
    { id: "coracoes", nome: "Corações", chefe: 5 },
    { id: "estrelas", nome: "Estrelas", chefe: 8 },
    { id: "aurora", nome: "Aurora", chefe: 10 }
  ];

  /* Chefões do céu: personagens do jogo (não são pessoas). As regras de vitória moram no servidor
     (nuvi.chefes); aqui ficam o jeito, a fala e a aparência de cada um. */
  N.CHEFES = [
    { numero: 1, apelido: "Pinguinho", jeito: "Uma garoinha dorminhoca.", fala: "Zzz… me acorda se conseguir!", humor: "sono", visual: { brilho: "chefe-gelo" }, premioNome: "Chapéu de festa" },
    { numero: 2, apelido: "Neblinosa", jeito: "Some na névoa. Só aparece para quem anota.", fala: "Você me vê? Eu te vejo…", humor: "pensativo", visual: { brilho: "chefe-nevoa" }, premioNome: "Efeito Brilhinhos" },
    { numero: 3, apelido: "Ventania", jeito: "Agitado, não para quieto um segundo.", fala: "Três dias seguidos? Duvido!", humor: "rindo", visual: { brilho: "chefe-vento" }, premioNome: "Brilho Menta" },
    { numero: 4, apelido: "Trovoada Jr.", jeito: "Pequeno, barulhento e bravinho.", fala: "BRUUM! Abre um guarda-chuva, se tiver coragem!", humor: "bravo", visual: { brilho: "chefe-trovao" }, premioNome: "Fones" },
    { numero: 5, apelido: "Granizo", jeito: "Gelado, certeiro e muito paciente.", fala: "Uma semana inteira? Brrr…", humor: "atento", visual: { brilho: "chefe-granizo", enfeite: "estrela" }, premioNome: "Efeito Corações" },
    { numero: 6, apelido: "Arco Sombrio", jeito: "Um arco-íris que perdeu as cores.", fala: "Encha um guarda-chuva e me devolva as cores.", humor: "triste", visual: { brilho: "chefe-cinza", enfeite: "arcoiris" }, premioNome: "Brilho Dourado" },
    { numero: 7, apelido: "Monção", jeito: "Chuva de meses. Calma e constância.", fala: "Trinta anotações. Sem pressa.", humor: "tranquilo", visual: { brilho: "chefe-mata" }, premioNome: "Cartola" },
    { numero: 8, apelido: "Ciclone", jeito: "Gira, gira e testa tudo.", fala: "Vamos ver se você aguenta o giro!", humor: "animado", visual: { brilho: "chefe-ciclone", enfeite: "fones" }, premioNome: "Efeito Estrelas" },
    { numero: 9, apelido: "Tempestade Rainha", jeito: "A majestade dos temporais.", fala: "Um mês seguido. Só então eu me curvo.", humor: "bravo", visual: { brilho: "chefe-rubi", enfeite: "coroa" }, premioNome: "Brilho Neon" },
    { numero: 10, apelido: "O Grande Nimbo", jeito: "O chefão final. Calmo e enorme.", fala: "Poucos chegam até aqui.", humor: "tranquilo", visual: { brilho: "chefe-ouro", enfeite: "aureola" }, premioNome: "Efeito Aurora" }
  ];
  // os requisitos vêm do mesmo lugar que a demonstração usa (docs/assets/api.js, igual ao banco)
  N.chefe = (n) => {
    const c = N.CHEFES.find((x) => x.numero === n);
    const r = (N.CHEFES_REGRAS || []).find((x) => x.numero === n);
    return c && Object.assign({}, c, r || {});
  };
  /* o que falta para vencer (calculado aqui só para mostrar; quem decide é o servidor) */
  N.faltaChefe = function (n, c) {
    const ch = N.chefe(n);
    if (!ch || !c) return null;
    const tem = new Set((c.medalhas || []).map((x) => x.id || x));
    return { sequencia: Math.max(0, ch.sequencia - (c.melhor_sequencia || 0)), medalhas: ch.medalhas.filter((m) => !tem.has(m)) };
  };
  N.premiosLiberados = function (c) {
    const v = new Set((c && c.vitorias) || []);
    const lib = { enfeite: new Set(), brilho: new Set(), efeito: new Set() };
    (N.CHEFES_REGRAS || []).forEach((r) => { if (v.has(r.numero)) { const [tipo, id] = r.premio.split(":"); lib[tipo].add(id); } });
    return lib;
  };

  const svg = (icone) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + (I[icone] || I.estrela) + "</svg>";
  /* a medalha desenhada (ganha ou trancada) */
  N.medalhaHTML = function (id, ganha, extra) {
    const m = porId[id];
    if (!m) return "";
    return '<span class="medalha' + (ganha ? " ganha" : " trancada") + (extra ? " " + extra : "") + '" style="--cor:' + m.cor + '">' + svg(m.icone) +
      (ganha ? "" : '<i class="cadeado" aria-hidden="true"></i>') + "</span>";
  };

  /* progresso até cada medalha, a partir das conquistas que o servidor devolve */
  N.progressoMedalha = function (m, c) {
    if (!c) return null;
    const cont = c.contagens || {};
    if (m.seq) return { atual: Math.min(m.seq, c.sequencia || 0), meta: m.seq, unidade: "dias seguidos" };
    if (m.dias) return { atual: Math.min(m.dias, c.dias || 0), meta: m.dias, unidade: "dias" };
    if (m.contador) return { atual: Math.min(m.meta, cont[m.contador] || 0), meta: m.meta, unidade: "" };
    if (m.especial) return { atual: 0, meta: 1, unidade: "" };
    return { atual: cont.configurou ? 1 : 0, meta: 1, unidade: "" };
  };

  /* a próxima medalha mais perto de sair (para mostrar o caminho) */
  N.proximaMedalha = function (c) {
    if (!c) return null;
    const tem = new Set((c.medalhas || []).map((x) => x.id || x));
    let melhor = null;
    N.MEDALHAS.forEach((m) => {
      if (tem.has(m.id) || m.especial) return;
      const p = N.progressoMedalha(m, c);
      const falta = p.meta - p.atual, frac = p.atual / p.meta;
      if (!melhor || frac > melhor.frac || (frac === melhor.frac && falta < melhor.falta)) melhor = { m, p, frac, falta };
    });
    return melhor;
  };

  /* apelido: as mesmas regras do servidor, para avisar antes de mandar, mais uma regra só do aparelho:
     o nome que a pessoa digitou no começo (que nunca sai do aparelho) não pode aparecer no apelido. */
  const chave = (s) => String(s || "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");
  N.chaveApelido = chave;
  N.problemaApelido = function (apelido, nomePessoa) {
    const a = String(apelido || "").trim().replace(/\s+/g, " ");
    if (a.length < 3 || a.length > 20) return "Use de 3 a 20 letras.";
    if (!/^[A-Za-zÀ-ÖØ-öø-ÿ0-9 ._-]+$/.test(a)) return "Use só letras, números, espaço, ponto, hífen ou sublinhado.";
    if (a.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, "").length < 2) return "Coloque pelo menos duas letras.";
    const k = chave(a), junto = k.replace(/[ ._-]/g, "");
    if (/[0-9]{4}/.test(junto)) return "Sem números longos: parece telefone ou documento.";
    if (/(www|http|\.(com|br|net|org|io|app|me|link|ly|gg|tv|xyz)([^a-z]|$))/.test(k) || /(www|http|dotcom|wame|tme)/.test(junto)) return "Sem links no nome.";
    const n = chave(nomePessoa).replace(/[ ._-]/g, "");
    if (n.length >= 3 && junto.includes(n)) return "Não use o seu nome de verdade. Escolha um nome só para o seu Nuvi.";
    return null;
  };
  N.MOTIVOS_APELIDO = {
    tamanho: "Use de 3 a 20 letras.", caracteres: "Use só letras, números, espaço, ponto, hífen ou sublinhado.", letras: "Coloque pelo menos duas letras.",
    numero: "Sem números longos: parece telefone ou documento.", link: "Sem links no nome.", proibido: "Esse nome não pode ser usado. Escolha outro.",
    reservado: "Esse nome é reservado. Escolha outro.", em_uso: "Esse nome já é de outro Nuvi. Tente uma variação.",
    espera: "Muitas trocas hoje. Tente amanhã.", sessao: "Seu acesso expirou. Entre de novo."
  };
})();
