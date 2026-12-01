/* Sons sintetizados na hora (nenhum arquivo). Curtos, baixos, em escala pentatônica,
   com pequena variação de altura para não ficarem repetitivos. */
(function () {
  const N = window.Nuvi;
  let ctx = null, mestre = null;
  let ligado = N.guarda.ler("nuvi_som", true);
  let vibra = N.guarda.ler("nuvi_vibra", true);

  function iniciar() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    mestre = ctx.createGain();
    mestre.gain.value = 0.6;
    const filtro = ctx.createBiquadFilter();
    filtro.type = "lowpass"; filtro.frequency.value = 4800;
    mestre.connect(filtro); filtro.connect(ctx.destination);
    return ctx;
  }

  function nota(freq, o) {
    const { quando = 0, dur = 0.18, tipo = "sine", vol = 0.14, ate = null, ataque = 0.006 } = o || {};
    const t = ctx.currentTime + quando;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = tipo;
    osc.frequency.setValueAtTime(freq, t);
    if (ate) osc.frequency.exponentialRampToValueAtTime(ate, t + dur * 0.8);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + ataque);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(mestre);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  const P = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66]; // dó pentatônica
  const leve = () => 1 + (Math.random() - 0.5) * 0.03;

  const sons = {
    toque: () => nota(P[2] * leve(), { dur: 0.09, vol: 0.08, ate: P[4] }),
    aba: (i = 0) => {
      nota(P[i % 5] * leve(), { dur: 0.16, tipo: "triangle", vol: 0.08 });
      nota(P[(i % 5) + 2] * leve(), { quando: 0.06, dur: 0.22, vol: 0.07 });
    },
    tecla: (d = 0) => { const f = (340 + d * 36) * leve(); nota(f, { dur: 0.1, vol: 0.1, ate: f * 1.8 }); }, // pingo
    apagar: () => nota(430, { dur: 0.09, vol: 0.07, ate: 240 }),
    gota: () => [0, 0.08, 0.17].forEach((q, i) => nota((920 - i * 150) * leve(), { quando: q, dur: 0.14, vol: 0.09, ate: (920 - i * 150) * 0.55 })),
    sucesso: () => [0, 2, 3, 5].forEach((n, i) => nota(P[n], { quando: i * 0.07, dur: 0.45, vol: 0.1 })),
    festa: () => [0, 2, 3, 5, 3, 6].forEach((n, i) => { nota(P[n], { quando: i * 0.09, dur: 0.4, vol: 0.09 }); nota(P[n] * 2, { quando: i * 0.09, dur: 0.18, vol: 0.025 }); }),
    erro: () => { nota(220, { dur: 0.14, tipo: "triangle", vol: 0.12 }); nota(185, { quando: 0.11, dur: 0.22, tipo: "triangle", vol: 0.12 }); },
    abrir: () => nota(300, { dur: 0.24, vol: 0.06, ate: 640, ataque: 0.05 }),
    fechar: () => nota(560, { dur: 0.18, vol: 0.05, ate: 280 }),
    nuvem: () => { nota(P[3] * leve(), { dur: 0.13, vol: 0.1, ate: P[5] }); nota(P[1], { quando: 0.09, dur: 0.2, vol: 0.07, ate: P[3] }); },
    arrasto: (i = 0) => nota(300 + i * 7, { dur: 0.05, vol: 0.05 }),
    // reações do Nuvi: curtinhas e macias
    risada: () => [0, 1, 2, 3].forEach((i) => nota((P[2 + (i % 2)] * (1 + i * 0.06)) * leve(), { quando: i * 0.075, dur: 0.09, vol: 0.06, ate: P[4] * (1 + i * 0.05) })),
    pulo: () => nota(260 * leve(), { dur: 0.22, vol: 0.07, ate: 620, ataque: 0.01 }),
    susto: () => { nota(P[5], { dur: 0.08, vol: 0.06, tipo: "triangle" }); nota(P[1], { quando: 0.07, dur: 0.22, vol: 0.06, ate: P[0] * 0.8, tipo: "triangle" }); },
    coracao: () => [0, 2, 4].forEach((n, i) => nota(P[n] * 2, { quando: i * 0.06, dur: 0.3, vol: 0.035 })),
    medalha: () => { [0, 2, 4, 5, 6].forEach((n, i) => { nota(P[n], { quando: i * 0.08, dur: 0.5, vol: 0.085 }); nota(P[n] * 2, { quando: i * 0.08 + 0.02, dur: 0.25, vol: 0.03, tipo: "triangle" }); }); nota(P[6] * 2, { quando: 0.48, dur: 0.9, vol: 0.04 }); }
  };

  let tocados = 0;
  N.som = {
    tocar(nome, arg) {
      if (!ligado) return;
      tocados++;
      try { if (iniciar() && sons[nome]) sons[nome](arg); } catch (e) { /* sem áudio, sem problema */ }
    },
    vibrar(ms = 8) {
      if (vibra && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { /* ok */ }
    },
    get ligado() { return ligado; },
    get vibracao() { return vibra; },
    alternar() { ligado = !ligado; N.guarda.por("nuvi_som", ligado); if (ligado) this.tocar("sucesso"); return ligado; },
    alternarVibracao() { vibra = !vibra; N.guarda.por("nuvi_vibra", vibra); this.vibrar(30); return vibra; },
    nomes: Object.keys(sons)
  };

  /* Todo botão e link toca um som; data-som escolhe qual (data-som="nao" silencia). */
  document.addEventListener("click", (e) => {
    const el = e.target.closest("button, a[href], summary, [data-som]");
    if (!el || el.disabled) return;
    const nome = el.dataset.som || "toque";
    if (nome === "nao") return;
    N.som.vibrar(7);
    if (el.dataset.som) return N.som.tocar(nome, el.dataset.somArg ? +el.dataset.somArg : undefined);
    try { iniciar(); } catch (err) { /* o áudio precisa nascer dentro do toque */ }
    const antes = tocados;
    setTimeout(() => { if (tocados === antes) N.som.tocar("toque"); }, 0);
  }, true);
})();
