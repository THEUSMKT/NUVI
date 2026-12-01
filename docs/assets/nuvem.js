/* Nuvi · o mascote.
   O corpo e as patas são camadas renderizadas a partir do modelo 3D (ferramentas/gerar_nuvi.py);
   o rosto é desenhado ao vivo em vetor, para mudar de expressão aos poucos e ficar nítido em qualquer tela.
   Um único laço de animação atende todos os Nuvis da página e só roda quando algo está se mexendo;
   a respiração parada é feita pelo CSS. Fora da tela, com a aba escondida ou com "reduzir movimento", tudo para. */
(function () {
  const N = window.Nuvi;
  const quieto = () => N.quieto;

  /* ---------- imagens ---------- */
  const aqui = (document.currentScript && document.currentScript.src) || "";
  const imagem = (c) => (window.NUVI_IMAGENS && window.NUVI_IMAGENS[c]) ||
    (aqui ? new URL("../img/nuvi-" + c + ".webp", aqui).href : "img/nuvi-" + c + ".webp");
  N.imagemNuvi = imagem;

  /* ---------- geometria (mesmas medidas do gerar_nuvi.py) ----------
     A caixa vai de x = -1,3 a 1,3 e de y = -0,1 (chão) a 2,2 (alto). No SVG, y cresce para baixo: Y = 2,2 - y. */
  const CX0 = -1.3, CL = 2.6, CY1 = 2.2, CA = 2.3;
  const pct = (u) => ((u - CX0) / CL) * 100, pctY = (v) => ((CY1 - v) / CA) * 100;
  const PATA = { r: 0.5, e: [-0.39, 0.37], d: [0.39, 0.37] };
  const OLHO = { x: 0.375, y: CY1 - 1.16, rx: 0.132, ry: 0.15 };
  const BOCA = { y: CY1 - 1.085 };
  const BOCHECHA = { x: 0.545, y: CY1 - 0.965, rx: 0.1, ry: 0.07 };

  /* ---------- expressões ----------
     Cada olho: a (aberto 0..1), c (curva quando fechado: + feliz ^, - sono ︶), v (apertado > <), s (tamanho),
     t (pálpebra: + bravo, - triste), cor (olho de coração). Boca: w (largura), c (curva), o (aberta), r (redonda), onda. */
  const OLHOS = {
    aberto: { a: 1, c: 0.6, v: 0, s: 1, t: 0, cor: 0 },
    grande: { a: 1, c: 0.6, v: 0, s: 1.16, t: 0, cor: 0 },
    feliz: { a: 0, c: 1, v: 0, s: 1, t: 0, cor: 0 },
    aperto: { a: 0, c: 0.2, v: 1, s: 1, t: 0, cor: 0 },
    coracao: { a: 1, c: 0.6, v: 0, s: 1, t: 0, cor: 1 },
    triste: { a: 0.92, c: -0.6, v: 0, s: 1.02, t: -1, cor: 0 },
    bravo: { a: 0.82, c: 0, v: 0, s: 1, t: 1.15, cor: 0 },
    medo: { a: 1, c: 0, v: 0, s: 1.12, t: -0.55, cor: 0 },
    sono: { a: 0.38, c: -1, v: 0, s: 1, t: 0.15, cor: 0 },
    dormindo: { a: 0, c: -1, v: 0, s: 1, t: 0, cor: 0 }
  };
  const B = (w, c, o, r, onda) => ({ w, c, o: o || 0, r: r || 0, onda: onda || 0 });
  const HUMORES = {
    feliz:      { o: ["aberto", "aberto"], b: B(0.22, 1), bo: 1 },
    tranquilo:  { o: ["aberto", "aberto"], b: B(0.17, 0.75), bo: 0.9 },
    atento:     { o: ["grande", "grande"], b: B(0.12, 0.35), bo: 0.85 },
    sorrindo:   { o: ["feliz", "feliz"], b: B(0.24, 1, 0.5), bo: 1.15 },
    animado:    { o: ["feliz", "feliz"], b: B(0.27, 1, 0.85), bo: 1.25, fx: "estrelas" },
    rindo:      { o: ["aperto", "aperto"], b: B(0.29, 1, 1), bo: 1.3 },
    piscando:   { o: ["aberto", "feliz"], b: B(0.22, 1, 0.12), bo: 1.1 },
    apaixonado: { o: ["coracao", "coracao"], b: B(0.17, 1, 0.3), bo: 1.55, fx: "coracoes" },
    surpreso:   { o: ["grande", "grande"], b: B(0.09, 0, 0.75, 1), bo: 1, fx: "exclamacao" },
    pensativo:  { o: ["aberto", "aberto"], b: B(0.13, -0.15, 0, 0, 0.5), bo: 0.85, olhar: [0.55, -0.7], incl: -0.6, fixo: "interrogacao" },
    preocupado: { o: ["triste", "triste"], b: B(0.16, -0.55, 0, 0, 0.45), bo: 0.8 },
    triste:     { o: ["triste", "triste"], b: B(0.17, -1), bo: 0.75, fixo: "lagrima" },
    chorando:   { o: ["aperto", "aperto"], b: B(0.25, -1, 0.75), bo: 1.1, fixo: "choro" },
    medo:       { o: ["medo", "medo"], b: B(0.2, -0.35, 0.16, 0, 1), bo: 0.7, fixo: "suor" },
    bravo:      { o: ["bravo", "bravo"], b: B(0.15, -0.8), bo: 1.2, fixo: "raiva" },
    sono:       { o: ["sono", "sono"], b: B(0.1, 0.1, 0.32, 1), bo: 0.85, fixo: "zzz" },
    dormindo:   { o: ["dormindo", "dormindo"], b: B(0.1, 0.35), bo: 0.85, fixo: "zzz" },
    // nomes antigos, ainda usados em alguns lugares
    festa:      { alias: "animado" },
    tempestade: { alias: "medo" }
  };
  const resolver = (h) => { let x = HUMORES[h] || HUMORES.feliz; return x.alias ? HUMORES[x.alias] : x; };
  const nomeHumor = (h) => (HUMORES[h] && HUMORES[h].alias) || (HUMORES[h] ? h : "feliz");

  N.humorDoCeu = { sol: "feliz", nublado: "pensativo", chuva: "preocupado", tempestade: "medo" };
  N.HUMORES = Object.keys(HUMORES).filter((k) => !HUMORES[k].alias);

  /* ---------- molas (as expressões mudam aos poucos) ---------- */
  function mola(v) { return { v, alvo: v, vel: 0 }; }
  function passoMola(m, dt, rigidez) {
    const k = rigidez || 260, amort = 2 * Math.sqrt(k) * 0.92;
    const acel = k * (m.alvo - m.v) - amort * m.vel;
    m.vel += acel * dt; m.v += m.vel * dt;
    if (Math.abs(m.alvo - m.v) < 0.0008 && Math.abs(m.vel) < 0.002) { m.v = m.alvo; m.vel = 0; return false; }
    return true;
  }

  /* ---------- desenho do rosto ---------- */
  const f2 = (x) => Math.round(x * 1000) / 1000;
  function curvaOlho(o, lado, piscar) {
    // devolve { cheio: caminho do olho aberto ou "", traco: caminho do olho fechado ou "", opTraco }
    const s = o.s.v, rx = OLHO.rx * s, ry = OLHO.ry * s;
    const a = Math.max(0, Math.min(1, o.a.v * piscar));
    const meio = (x) => -o.c.v * 0.075 * s * (1 - (x / rx) * (x / rx));
    const pal = (x) => {           // linha da pálpebra de cima (inclinação: + bravo, - triste)
      const lx = -(x / rx) * lado; // -1 no canto de fora, +1 no canto de dentro (perto do nariz)
      return -ry + Math.max(0, o.t.v) * ry * (0.25 + 0.75 * (lx + 1) / 2) * 0.95 + Math.max(0, -o.t.v) * ry * (0.25 + 0.75 * (1 - lx) / 2) * 0.75;
    };
    let cheio = "", traco = "", opTraco = 0;
    if (a > 0.02) {
      const n = 14, cima = [], baixo = [];
      for (let i = 0; i <= n; i++) {
        const x = -rx + (2 * rx * i) / n, e = Math.sqrt(Math.max(0, 1 - (x / rx) * (x / rx)));
        let yt = Math.max(-ry * e, pal(x)), yb = ry * e;
        if (yt > yb) yt = yb;
        const m = meio(x);
        cima.push([x, m + (yt - m) * a]); baixo.push([x, m + (yb - m) * a]);
      }
      cheio = "M" + cima.map((p) => f2(p[0]) + " " + f2(p[1])).join("L") + "L" + baixo.reverse().map((p) => f2(p[0]) + " " + f2(p[1])).join("L") + "Z";
    }
    if (a < 0.22) {
      opTraco = Math.min(1, (0.22 - a) / 0.14);
      const v = o.v.v, m0 = meio(0);
      // arco (feliz ou sono) misturado com a ponta de > <
      const p0 = [-rx, 0], p1 = [0, m0], p2 = [rx, 0];
      const k0 = [-rx * lado, -ry * 0.62], k1 = [rx * 0.62 * lado, 0], k2 = [-rx * lado, ry * 0.62];
      const mx = (p, k) => [p[0] + (k[0] - p[0]) * v, p[1] + (k[1] - p[1]) * v];
      const A = mx(p0, k0), Bp = mx(p1, k1), C = mx(p2, k2);
      const q1 = mx([-rx / 2, m0 * 1.5], [(A[0] + Bp[0]) / 2, (A[1] + Bp[1]) / 2]);
      const q2 = mx([rx / 2, m0 * 1.5], [(C[0] + Bp[0]) / 2, (C[1] + Bp[1]) / 2]);
      traco = "M" + f2(A[0]) + " " + f2(A[1]) + "Q" + f2(q1[0]) + " " + f2(q1[1]) + " " + f2(Bp[0]) + " " + f2(Bp[1]) + "Q" + f2(q2[0]) + " " + f2(q2[1]) + " " + f2(C[0]) + " " + f2(C[1]);
    }
    return { cheio, traco, opTraco, a };
  }

  function curvaBoca(b) {
    const w = b.w.v, c = b.c.v, o = Math.max(0, b.o.v), r = b.r.v, onda = b.onda.v;
    const n = 12, cima = [], baixo = [];
    const h0 = 0.16;
    for (let i = 0; i <= n; i++) {
      const u = -1 + (2 * i) / n, x = (u * w) / 2, e = 1 - u * u;
      const ond = onda * 0.016 * Math.sin(u * Math.PI * 2);
      // boca em D (sorriso aberto) e boca em "o" (redonda), misturadas por r
      const dTop = c * 0.03 * e + ond, dBot = dTop + o * h0 * Math.pow(e, 0.65) * (c >= 0 ? 1 : 0.8);
      const fTop = -c * 0.0 + ond, frTop = c < 0 ? (-c) * 0.05 * -e + dTop * 0 : 0;
      const oTop = -o * h0 * 0.5 * Math.sqrt(Math.max(0, e)), oBot = o * h0 * 0.5 * Math.sqrt(Math.max(0, e));
      let yt = (c < 0 ? -(-c) * 0.055 * e + ond : dTop) * (1 - r) + oTop * r;
      let yb = (c < 0 ? yt + o * h0 * 0.9 * Math.pow(e, 0.7) : dBot) * (1 - r) + oBot * r;
      cima.push([x, yt]); baixo.push([x, yb]);
      void fTop; void frTop;
    }
    const linha = cima.map((p, i) => (i ? "L" : "M") + f2(p[0]) + " " + f2(BOCA.y + p[1] + (c >= 0 ? c * 0.045 * (1 - Math.pow(-1 + (2 * i) / n, 2)) * (1 - Math.min(1, o * 6)) : 0))).join("");
    const cheio = "M" + cima.map((p) => f2(p[0]) + " " + f2(BOCA.y + p[1])).join("L") + "L" + baixo.slice().reverse().map((p) => f2(p[0]) + " " + f2(BOCA.y + p[1])).join("L") + "Z";
    return { linha, cheio, o };
  }

  const CORACAO = "M0 0.085C-0.05 0.045-0.13 0.005-0.13-0.055-0.13-0.1-0.095-0.13-0.06-0.13-0.03-0.13-0.008-0.112 0-0.09 0.008-0.112 0.03-0.13 0.06-0.13 0.095-0.13 0.13-0.1 0.13-0.055 0.13 0.005 0.05 0.045 0 0.085Z";

  /* ---------- enfeites (desbloqueados pelas medalhas) ---------- */
  const ENFEITES = {
    laco: '<g transform="translate(.5 .42) rotate(18)"><path d="M0 0C-.09-.08-.2-.07-.2 0S-.09.08 0 0ZM0 0C.09-.08.2-.07.2 0S.09.08 0 0Z" fill="url(#nv-rosa)" stroke="#c2185b" stroke-width=".008"/><circle r=".045" fill="#ff5fa2"/></g>',
    flor: '<g transform="translate(-.52 .4)">' + [0, 72, 144, 216, 288].map((a) => '<ellipse rx=".055" ry=".085" transform="rotate(' + a + ') translate(0 -.07)" fill="#fff" opacity=".96"/>').join("") + '<circle r=".05" fill="#ffd166"/></g>',
    estrela: '<path transform="translate(.47 .38) rotate(12) scale(.11)" d="M0-1L.29-.4.95-.31.48.15.59.81 0 .5-.59.81-.48.15-.95-.31-.29-.4Z" fill="url(#nv-ouro)" stroke="#e09a00" stroke-width=".06"/>',
    coroa: '<g transform="translate(.06 .2) rotate(-8)"><path d="M-.2.06L-.22-.12-.1-.02 0-.16.1-.02.22-.12.2.06Z" fill="url(#nv-ouro)" stroke="#d48a00" stroke-width=".01" stroke-linejoin="round"/><circle cx="0" cy="-.16" r=".025" fill="#ff5fa2"/><circle cx="-.22" cy="-.12" r=".02" fill="#7cc8ff"/><circle cx=".22" cy="-.12" r=".02" fill="#7cc8ff"/></g>',
    aureola: '<ellipse class="nv-aureola" cx="0" cy=".04" rx=".34" ry=".07" fill="none" stroke="#fff6c8" stroke-width=".045" opacity=".95"/>',
    arcoiris: '<g transform="translate(0 .32)" fill="none" stroke-width=".04" stroke-linecap="round" opacity=".92"><path d="M-.62 0A.62 .44 0 0 1 .62 0" stroke="#ff7eb6"/><path d="M-.56 0A.56 .38 0 0 1 .56 0" stroke="#ffd166"/><path d="M-.5 0A.5 .32 0 0 1 .5 0" stroke="#7ee0b0"/><path d="M-.44 0A.44 .26 0 0 1 .44 0" stroke="#7cc8ff"/></g>',
    // prêmios dos chefões
    chapeu: '<g transform="translate(-.3 .28) rotate(-16)"><path d="M-.15.06L0-.3.15.06Z" fill="url(#nv-rosa)"/><path d="M-.1-.06L.08-.02M-.05-.18L.06-.15M-.13.03L.12.06" stroke="#ffd166" stroke-width=".03" stroke-linecap="round"/><circle cy="-.31" r=".045" fill="#ffd166"/><ellipse cy=".06" rx=".17" ry=".03" fill="#ff8cc0"/></g>',
    fones: '<g fill="none" stroke-linecap="round"><path d="M-.93 1.02C-.98.2-.4-.02 0-.02S.98.2.93 1.02" stroke="#2a2550" stroke-width=".07"/><path d="M-.9.9C-.92.24-.38.04 0 .04" stroke="#8f7dff" stroke-width=".022" opacity=".8"/></g>' +
      '<rect x="-1.08" y=".86" width=".2" height=".32" rx=".09" fill="url(#nv-rosa)" stroke="#2a2550" stroke-width=".03"/><rect x=".88" y=".86" width=".2" height=".32" rx=".09" fill="url(#nv-rosa)" stroke="#2a2550" stroke-width=".03"/>',
    cartola: '<g transform="translate(.1 .24) rotate(9)"><ellipse cy=".05" rx=".27" ry=".055" fill="#1d1838"/><path d="M-.17.05V-.3H.17V.05Z" fill="#1d1838"/><rect x="-.17" y="-.04" width=".34" height=".07" fill="#ff3d9a"/><path d="M-.13-.27V-.05" stroke="#4b4380" stroke-width=".03"/></g>'
  };
  // cores do brilho: um filtro de cor sobre o corpo (o rosto não muda)
  const BRILHOS = {
    classico: "", aurora: "hue-rotate(-48deg) saturate(1.15)", sol: "hue-rotate(28deg) saturate(1.2)", lua: "saturate(.35) brightness(1.06)", galaxia: "hue-rotate(205deg) saturate(1.35)",
    menta: "hue-rotate(-95deg) saturate(1.1)", ouro: "sepia(.55) saturate(1.8) hue-rotate(-12deg) brightness(1.05)", neon: "saturate(2.1) contrast(1.08)",
    // a cara de cada chefão
    "chefe-gelo": "hue-rotate(-25deg) saturate(.55) brightness(1.08)", "chefe-nevoa": "saturate(.15) brightness(.98)", "chefe-vento": "hue-rotate(-70deg) saturate(1.3)",
    "chefe-trovao": "saturate(.6) brightness(.62) contrast(1.1)", "chefe-granizo": "hue-rotate(-35deg) saturate(.8) brightness(1.12)", "chefe-cinza": "grayscale(1) brightness(.85)",
    "chefe-mata": "hue-rotate(-125deg) saturate(.9) brightness(.92)", "chefe-ciclone": "hue-rotate(40deg) saturate(1.6) brightness(.85)", "chefe-rubi": "hue-rotate(20deg) saturate(2) brightness(.78)",
    "chefe-ouro": "sepia(.7) saturate(2.2) hue-rotate(-15deg) brightness(1.08)"
  };
  N.ENFEITES = Object.keys(ENFEITES);
  N.BRILHOS = Object.keys(BRILHOS);
  const EFEITO_FX = { brilhinhos: "brilhos", coracoes: "coracoes", estrelas: "estrelas" };

  const DEFS = '<defs>' +
    '<radialGradient id="nv-olho" cx=".42" cy=".36" r=".75"><stop offset="0" stop-color="#2c2550"/><stop offset=".55" stop-color="#0d0b1e"/><stop offset="1" stop-color="#040309"/></radialGradient>' +
    '<radialGradient id="nv-bochecha"><stop offset="0" stop-color="#fff3f4"/><stop offset=".55" stop-color="#ffd0dc"/><stop offset=".8" stop-color="#ff9ec6" stop-opacity=".6"/><stop offset="1" stop-color="#ff7eb6" stop-opacity="0"/></radialGradient>' +
    '<linearGradient id="nv-rosa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8cc0"/><stop offset="1" stop-color="#ff2e8f"/></linearGradient>' +
    '<linearGradient id="nv-ouro" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0a8"/><stop offset="1" stop-color="#ffbf3a"/></linearGradient>' +
    '<linearGradient id="nv-lingua" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8fb4"/><stop offset="1" stop-color="#ff5d93"/></linearGradient>' +
    "</defs>";

  /* ---------- montar um Nuvi ---------- */
  let contador = 0;
  const todos = new Set();

  function rostoSVG(id) {
    const olho = (l) =>
      '<g class="nv-olho" data-l="' + l + '">' +
      '<clipPath id="' + id + "c" + l + '"><path class="nv-oc"/></clipPath>' +
      '<path class="nv-ocheio" fill="url(#nv-olho)"/>' +
      '<g clip-path="url(#' + id + "c" + l + ')" class="nv-obrilho">' +
      '<ellipse class="nv-ref" rx=".11" ry=".05" fill="#8d8cff" opacity=".28"/>' +
      '<ellipse class="nv-b1" rx=".038" ry=".03" fill="#fff"/><circle class="nv-b2" r=".016" fill="#fff" opacity=".85"/></g>' +
      '<path class="nv-otraco" fill="none" stroke="#120c22" stroke-width=".04" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path class="nv-ocor" d="' + CORACAO + '" fill="url(#nv-rosa)" stroke="#e0156f" stroke-width=".008"/>' +
      "</g>";
    return '<svg class="nv-rosto" viewBox="' + CX0 + " 0 " + CL + " " + CA + '" aria-hidden="true">' + DEFS +
      '<g class="nv-face">' +
      '<ellipse class="nv-boch" data-l="-1" rx="' + BOCHECHA.rx + '" ry="' + BOCHECHA.ry + '" fill="url(#nv-bochecha)"/>' +
      '<ellipse class="nv-boch" data-l="1" rx="' + BOCHECHA.rx + '" ry="' + BOCHECHA.ry + '" fill="url(#nv-bochecha)"/>' +
      olho(-1) + olho(1) +
      '<clipPath id="' + id + 'b"><path class="nv-bc"/></clipPath>' +
      '<path class="nv-bcheio" fill="#3a0f2c"/>' +
      '<ellipse class="nv-lingua" clip-path="url(#' + id + 'b)" rx=".07" ry=".05" fill="url(#nv-lingua)"/>' +
      '<path class="nv-blinha" fill="none" stroke="#120c22" stroke-width=".026" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<g class="nv-lagrimas"></g>' +
      "</g></svg>";
  }

  N.nuvem = function (el, opcoes) {
    const o = Object.assign({ humor: "feliz", toque: true, rotulo: "Nuvi, o mascote", seguir: false, cena: true, falar: true }, opcoes);
    const id = "nv" + ++contador;
    el.classList.add("nuvem");
    if (o.cena) el.classList.add("nv-com-cena");
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", o.rotulo);
    el.innerHTML =
      '<span class="nv-aura" aria-hidden="true"></span>' +
      (o.cena ? '<span class="nv-chao" aria-hidden="true"><img src="' + imagem("inteiro") + '" alt="" draggable="false" decoding="async"></span>' : "") +
      '<span class="nv-ar"><span class="nv-corpo">' +
      '<span class="nv-giro" aria-hidden="true"></span>' +
      '<img class="nv-img nv-tronco" src="' + imagem("corpo") + '" alt="" draggable="false" decoding="async">' +
      rostoSVG(id) +
      '<svg class="nv-enfeite" viewBox="' + CX0 + " 0 " + CL + " " + CA + '" aria-hidden="true">' + DEFS + '<g class="nv-enf"></g><g class="nv-medalha"></g></svg>' +
      '<img class="nv-img nv-pata nv-pata-e" src="' + imagem("pata-e") + '" alt="" draggable="false" decoding="async">' +
      '<img class="nv-img nv-pata nv-pata-d" src="' + imagem("pata-d") + '" alt="" draggable="false" decoding="async">' +
      '</span></span><span class="nv-fx" aria-hidden="true"></span><span class="nv-fala" aria-hidden="true"></span>';

    const $ = (s) => el.querySelector(s);
    const corpo = $(".nv-corpo"), face = $(".nv-face"), fx = $(".nv-fx"), fala = $(".nv-fala"), giro = $(".nv-giro");
    const patas = { e: $(".nv-pata-e"), d: $(".nv-pata-d") };
    const olhosEl = [-1, 1].map((l) => {
      const g = el.querySelector('.nv-olho[data-l="' + l + '"]');
      return { g, l, cheio: g.querySelector(".nv-ocheio"), clip: g.querySelector(".nv-oc"), brilho: g.querySelector(".nv-obrilho"), ref: g.querySelector(".nv-ref"), b1: g.querySelector(".nv-b1"), b2: g.querySelector(".nv-b2"), traco: g.querySelector(".nv-otraco"), cor: g.querySelector(".nv-ocor") };
    });
    const boca = { cheio: $(".nv-bcheio"), clip: $(".nv-bc"), linha: $(".nv-blinha"), lingua: $(".nv-lingua") };
    const boch = Array.from(el.querySelectorAll(".nv-boch"));

    // posições fixas das patas e bochechas (em % da caixa)
    ["e", "d"].forEach((k) => {
      const [cx, cy] = PATA[k];
      Object.assign(patas[k].style, { left: pct(cx - PATA.r) + "%", top: pctY(cy + PATA.r) + "%", width: (2 * PATA.r / CL) * 100 + "%", height: (2 * PATA.r / CA) * 100 + "%" });
    });

    /* estado animado */
    const novoOlho = (t) => ({ a: mola(t.a), c: mola(t.c), v: mola(t.v), s: mola(t.s), t: mola(t.t), cor: mola(t.cor) });
    const H0 = resolver(o.humor);
    const est = {
      olhos: [novoOlho(OLHOS[H0.o[0]]), novoOlho(OLHOS[H0.o[1]])],
      boca: { w: mola(H0.b.w), c: mola(H0.b.c), o: mola(H0.b.o), r: mola(H0.b.r), onda: mola(H0.b.onda) },
      bo: mola(H0.bo),
      olharX: mola(0), olharY: mola(0), virar: mola(0), incl: mola(o.inclinar || 0)
    };
    let humorAtual = nomeHumor(o.humor), fixoAtual = null, piscar = 1, acoes = [], visivel = false, ligado = true;
    let ultimoToque = 0, toques = [], dormiu = 0, fimFala = 0, girando = null, sujo = true, efeitoAtual = "";

    const inst = { el, ativo: false, quadro };
    todos.add(inst);

    function alvoOlho(i, nome, extra) {
      const t = OLHOS[nome], m = est.olhos[i];
      Object.keys(t).forEach((k) => (m[k].alvo = t[k]));
      if (extra) Object.keys(extra).forEach((k) => (m[k].alvo = extra[k]));
    }

    function aplicarHumor(h, semTransicao) {
      const H = resolver(h);
      humorAtual = nomeHumor(h);
      el.dataset.humor = humorAtual;
      alvoOlho(0, H.o[0]); alvoOlho(1, H.o[1]);
      Object.keys(H.b).forEach((k) => (est.boca[k].alvo = H.b[k]));
      est.bo.alvo = H.bo;
      const ol = H.olhar || [0, 0];
      est.olharX.alvo = ol[0]; est.olharY.alvo = ol[1];
      est.incl.alvo = H.incl !== undefined ? H.incl : (o.inclinar || 0);
      if (semTransicao || quieto()) {
        est.olhos.forEach((m) => Object.values(m).forEach((x) => { x.v = x.alvo; x.vel = 0; }));
        [est.bo, est.olharX, est.olharY].concat(Object.values(est.boca)).forEach((x) => { x.v = x.alvo; x.vel = 0; });
      }
      if (fixoAtual !== (H.fixo || null)) { tirarFixo(); fixoAtual = H.fixo || null; if (fixoAtual) efeitoFixo(fixoAtual); }
      if (H.fx && !semTransicao) efeito(H.fx);
      sujo = true; acordar();
    }

    /* ---------- desenho de um quadro ---------- */
    const pos = { y: 0, sx: 1, sy: 1, rot: 0, x: 0, pe: [0, 0, 0, 1], pd: [0, 0, 0, 1] };
    function desenhar() {
      const vir = est.virar.v, lx = est.olharX.v, ly = est.olharY.v;
      // o rosto anda um pouco para o lado que ele olha: parece que a cabeça vira
      const fxo = vir * 0.16 + lx * 0.035, fyo = ly * 0.035;
      face.setAttribute("transform", "translate(" + f2(fxo) + " " + f2(fyo) + ") rotate(" + f2(est.incl.v * 11) + " 0 " + f2(CY1 - 1.05) + ")");
      olhosEl.forEach((E, i) => {
        const m = est.olhos[i], c = curvaOlho(m, E.l, piscar);
        const lado = E.l, perto = vir * lado;                      // o olho do lado para onde vira fica maior
        const esc = 1 + perto * 0.1, ox = lado * OLHO.x * (1 - Math.abs(vir) * 0.12) + lx * 0.045, oy = OLHO.y + ly * 0.03;
        E.g.setAttribute("transform", "translate(" + f2(ox) + " " + f2(oy) + ") scale(" + f2(esc * (1 - Math.abs(vir) * 0.08)) + " " + f2(esc) + ")");
        const cor = Math.max(0, Math.min(1, m.cor.v));
        const visOlho = 1 - cor;
        E.cheio.setAttribute("d", c.cheio || "M0 0");
        E.clip.setAttribute("d", c.cheio || "M0 0");
        E.cheio.style.opacity = c.cheio ? visOlho : 0;
        E.brilho.style.opacity = c.cheio ? Math.max(0, (c.a - 0.3) / 0.7) * visOlho : 0;
        const s = m.s.v, rx = OLHO.rx * s, ry = OLHO.ry * s;
        E.b1.setAttribute("cx", f2(rx * 0.32)); E.b1.setAttribute("cy", f2(-ry * 0.42));
        E.b1.setAttribute("rx", f2(0.036 * s)); E.b1.setAttribute("ry", f2(0.03 * s));
        E.b2.setAttribute("cx", f2(-rx * 0.35)); E.b2.setAttribute("cy", f2(ry * 0.38));
        E.ref.setAttribute("cx", f2(-rx * 0.2)); E.ref.setAttribute("cy", f2(ry * 1.0));
        E.traco.setAttribute("d", c.traco || "M0 0");
        E.traco.style.opacity = c.traco ? c.opTraco * visOlho : 0;
        E.cor.setAttribute("transform", "scale(" + f2(0.2 + cor * 0.95) + ")");
        E.cor.style.opacity = cor;
      });
      const b = curvaBoca(est.boca);
      boca.linha.setAttribute("d", b.linha);
      boca.linha.style.opacity = Math.max(0, 1 - b.o * 14);
      boca.cheio.setAttribute("d", b.cheio); boca.clip.setAttribute("d", b.cheio);
      boca.cheio.style.opacity = Math.min(1, b.o * 14);
      boca.lingua.setAttribute("cx", 0); boca.lingua.setAttribute("cy", f2(BOCA.y + 0.13 * b.o * 0.95));
      boca.lingua.setAttribute("rx", f2(est.boca.w.v * 0.32)); boca.lingua.style.opacity = b.o > 0.25 ? 1 : 0;
      boch.forEach((e) => {
        const l = +e.dataset.l, k = est.bo.v;
        e.setAttribute("cx", f2(l * BOCHECHA.x * (1 - Math.abs(vir) * 0.12) + vir * 0.1)); e.setAttribute("cy", f2(BOCHECHA.y));
        e.setAttribute("rx", f2(BOCHECHA.rx * (0.75 + 0.25 * k))); e.setAttribute("ry", f2(BOCHECHA.ry * (0.75 + 0.25 * k)));
        e.style.opacity = Math.min(1, 0.5 + 0.5 * k);
      });
      // corpo e patas
      corpo.style.transform = "translate(" + f2(pos.x) + "%," + f2(-pos.y) + "%) rotate(" + f2(pos.rot + est.incl.v * 2.5) + "deg) scale(" + f2(pos.sx) + "," + f2(pos.sy) + ")";
      ["e", "d"].forEach((k) => {
        const p = k === "e" ? pos.pe : pos.pd;
        patas[k].style.transform = "translate(" + f2(p[0]) + "%," + f2(-p[1]) + "%) rotate(" + f2(p[2]) + "deg) scale(" + f2(p[3]) + ")";
      });
      if (o.cena) { const ch = el.querySelector(".nv-chao"); if (ch) ch.style.transform = "translateY(" + f2(pos.y * 0.35) + "%) scaleX(" + f2(pos.sx) + ")"; ch && (ch.style.opacity = Math.max(0.15, 1 - pos.y / 25)); }
    }

    /* ---------- ações (somadas por cima do repouso) ---------- */
    // cada ação: { ini, dur, f(t 0..1, s) -> { y, sx, sy, rot, x, pe:[dx,dy,rot,esc], pd } }
    const fac = (e) => e * e * (3 - 2 * e);
    function acao(dur, f, nome) {
      if (quieto()) return;
      if (nome) acoes = acoes.filter((a) => a.nome !== nome);
      acoes.push({ ini: performance.now(), dur, f, nome });
      acordar();
    }
    const ACOES = {
      pular: () => acao(760, (t) => {
        // agacha, sobe esticado, cai amassado, assenta
        if (t < 0.16) { const k = fac(t / 0.16); return { sy: 1 - 0.13 * k, sx: 1 + 0.09 * k, pe: [0, -1.5 * k, 0, 1], pd: [0, -1.5 * k, 0, 1] }; }
        if (t < 0.62) { const k = (t - 0.16) / 0.46, h = Math.sin(k * Math.PI); return { y: 15 * h, sy: 1 + 0.1 * (1 - k) - 0.02, sx: 1 - 0.07 * (1 - k), pe: [-1.5 * h, -3 * h, -10 * h, 1], pd: [1.5 * h, -3 * h, 10 * h, 1] }; }
        if (t < 0.78) { const k = Math.sin(((t - 0.62) / 0.16) * Math.PI); return { sy: 1 - 0.12 * k, sx: 1 + 0.1 * k }; }
        const k = (t - 0.78) / 0.22, w = Math.sin(k * Math.PI * 2) * (1 - k); return { sy: 1 + 0.03 * w, sx: 1 - 0.025 * w };
      }, "pulo"),
      balancar: () => acao(900, (t) => ({ rot: Math.sin(t * Math.PI * 4) * 6 * (1 - t), sx: 1 + Math.sin(t * Math.PI * 4) * 0.02 * (1 - t) }), "balanco"),
      tremer: (dur) => acao(dur || 1400, (t) => {
        const a = Math.sin(t * Math.PI) * 1;
        return { x: Math.sin(t * 160) * 0.9 * a, rot: Math.sin(t * 130) * 1.2 * a, sy: 1 - 0.04 * a, pe: [0.6 * a, 1 * a, 0, 1], pd: [-0.6 * a, 1 * a, 0, 1] };
      }, "tremor"),
      dancar: (dur) => acao(dur || 2400, (t, s) => {
        const b = t * (s.dur / 1000) * 2.2 * Math.PI * 2, e = Math.min(1, t * 8, (1 - t) * 6);
        return { rot: Math.sin(b / 2) * 9 * e, x: Math.sin(b / 2) * 2.5 * e, y: Math.abs(Math.sin(b / 2)) * 5 * e, sy: 1 - Math.abs(Math.cos(b / 2)) * 0.05 * e,
          pe: [0, (Math.sin(b / 2) > 0 ? 14 : 3) * e, -25 * Math.sin(b / 2) * e, 1], pd: [0, (Math.sin(b / 2) < 0 ? 14 : 3) * e, -25 * Math.sin(b / 2) * e, 1] };
      }, "danca"),
      acenar: () => acao(1900, (t) => {
        const sobe = fac(Math.min(1, t * 6, (1 - t) * 5)), onda = Math.sin(t * Math.PI * 7) * 18 * sobe;
        return { rot: -3 * sobe, pd: [22 * sobe, 30 * sobe, -28 * sobe + onda, 0.88] };
      }, "aceno"),
      tampar: () => acao(99999, (t, s) => {
        const k = fac(Math.min(1, (performance.now() - s.ini) / 260));
        return { pe: [1.5 * k, 35 * k, 18 * k, 0.86 + 0.14 * (1 - k)], pd: [-1.5 * k, 35 * k, -18 * k, 0.86 + 0.14 * (1 - k)], sy: 1 - 0.02 * k };
      }, "tampar"),
      queixo: (dur) => acao(dur || 2600, (t) => {
        const k = fac(Math.min(1, t * 7, (1 - t) * 7));
        return { pd: [-7 * k, 21 * k, 25 * k, 0.9], rot: 3 * k };
      }, "queixo"),
      abracar: (dur) => acao(dur || 1800, (t) => {
        const k = fac(Math.min(1, t * 6, (1 - t) * 6));
        return { pe: [5 * k, 9 * k, 15 * k, 1], pd: [-5 * k, 9 * k, -15 * k, 1], sy: 1 + 0.02 * k };
      }, "abraco"),
      deitar: () => acao(99999, (t, s) => {
        const k = fac(Math.min(1, (performance.now() - s.ini) / 900));
        const resp = Math.sin((performance.now() - s.ini) / 1000 * 1.4) * 0.018 * k;
        return { sy: 1 - 0.12 * k + resp, sx: 1 + 0.07 * k - resp * 0.6, pe: [-2 * k, -1 * k, -8 * k, 1], pd: [2 * k, -1 * k, 8 * k, 1] };
      }, "deitar"),
      espiar: () => acao(1200, (t) => { const k = Math.sin(t * Math.PI); return { pe: [-3 * k, -12 * k, -12 * k, 1] }; }, "espiar")
    };
    const parar = (nome) => { const a = acoes.find((x) => x.nome === nome); if (a) { acoes = acoes.filter((x) => x !== a); suavizar(a); } };
    // ao parar uma ação longa, ela sai aos poucos
    function suavizar(a) {
      const t0 = performance.now(), ultimo = a.f(1, a);
      acao(300, (t) => {
        const k = 1 - fac(t), r = {};
        const v = a.f(Math.min(1, (t0 - a.ini) / a.dur), a);
        void ultimo;
        ["y", "x", "rot"].forEach((c) => { if (v[c] !== undefined) r[c] = v[c] * k; });
        ["sx", "sy"].forEach((c) => { if (v[c] !== undefined) r[c] = 1 + (v[c] - 1) * k; });
        ["pe", "pd"].forEach((c) => { if (v[c]) r[c] = [v[c][0] * k, v[c][1] * k, v[c][2] * k, 1 + (v[c][3] - 1) * k]; });
        return r;
      });
    }

    function somarAcoes(agora) {
      pos.y = 0; pos.x = 0; pos.rot = 0; pos.sx = 1; pos.sy = 1; pos.pe = [0, 0, 0, 1]; pos.pd = [0, 0, 0, 1];
      acoes = acoes.filter((a) => agora - a.ini < a.dur);
      acoes.forEach((a) => {
        const r = a.f(Math.min(1, (agora - a.ini) / a.dur), a);
        pos.y += r.y || 0; pos.x += r.x || 0; pos.rot += r.rot || 0;
        pos.sx *= r.sx || 1; pos.sy *= r.sy || 1;
        ["pe", "pd"].forEach((k) => { if (r[k]) { pos[k][0] += r[k][0]; pos[k][1] += r[k][1]; pos[k][2] += r[k][2]; pos[k][3] *= r[k][3]; } });
      });
      return acoes.length > 0;
    }

    /* ---------- laço ---------- */
    let ultimoT = 0;
    function quadro(agora) {
      const dt = Math.min(0.05, ultimoT ? (agora - ultimoT) / 1000 : 0.016);
      ultimoT = agora;
      let mexendo = false;
      est.olhos.forEach((m) => Object.values(m).forEach((x) => { mexendo = passoMola(x, dt, 300) || mexendo; }));
      Object.values(est.boca).forEach((x) => { mexendo = passoMola(x, dt, 280) || mexendo; });
      [est.bo, est.olharX, est.olharY, est.virar, est.incl].forEach((x) => { mexendo = passoMola(x, dt, 140) || mexendo; });
      mexendo = somarAcoes(agora) || mexendo;
      mexendo = passoPiscar(agora) || mexendo;
      if (girando) mexendo = passoGiro(agora) || mexendo;
      if (mexendo || sujo) { desenhar(); sujo = false; }
      if (!mexendo) { inst.ativo = false; ultimoT = 0; }
    }
    function acordar() { if (!visivel && !quieto()) { if (sujo) { desenhar(); sujo = false; } return; } inst.ativo = true; ligarLaco(); }

    /* piscar */
    let piscando = null, proxPiscar = 0;
    function agendarPiscar() {
      clearTimeout(proxPiscar);
      if (!visivel || quieto()) return;
      proxPiscar = setTimeout(() => {
        if (humorAtual !== "dormindo") { piscando = performance.now(); acordar(); }
        if (EFEITO_FX[efeitoAtual] && Math.random() < 0.45) efeito(EFEITO_FX[efeitoAtual]);
        agendarPiscar();
      }, 2200 + Math.random() * 3800);
    }
    function passoPiscar(agora) {
      if (!piscando) { if (piscar !== 1) { piscar = 1; return true; } return false; }
      const t = (agora - piscando) / 170;
      if (t >= 1) { piscando = null; piscar = 1; return true; }
      piscar = Math.abs(Math.cos(t * Math.PI)) ** 1.5;
      return true;
    }

    /* giro (vira de costas e volta, quadro a quadro) */
    function girar() {
      if (quieto() || girando) return;
      giro.style.backgroundImage = "url(" + imagem("giro") + ")";
      girando = { ini: performance.now(), dur: 950 };
      acordar();
    }
    function passoGiro(agora) {
      const t = Math.min(1, (agora - girando.ini) / girando.dur), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const k = Math.round(e * 16) % 16;
      el.classList.toggle("nv-girando", t < 1 && k !== 0);
      giro.style.backgroundPosition = ((k % 4) * 100) / 3 + "% " + (Math.floor(k / 4) * 100) / 3 + "%";
      if (t >= 1) { girando = null; el.classList.remove("nv-girando"); return true; }
      return true;
    }

    /* ---------- efeitos ---------- */
    const lugar = (x, y) => "left:" + pct(x) + "%;top:" + pctY(y) + "%";
    const SVG = (vb, d) => '<svg viewBox="' + vb + '">' + d + "</svg>";
    const FX = {
      coracoes: () => [[-0.75, 1.75, 0], [0.8, 1.9, 180], [0.15, 2.05, 360]].map(([x, y, at]) =>
        '<i class="nv-e nv-sobe" style="' + lugar(x, y) + ";animation-delay:" + at + 'ms">' + SVG("-.15 -.15 .3 .26", '<path d="' + CORACAO + '" fill="url(#nv-rosa)"/>') + "</i>").join(""),
      exclamacao: () => '<i class="nv-e nv-pop" style="' + lugar(-0.95, 1.95) + '">' + SVG("0 0 40 40", '<path d="M14 6l3 18M26 4l-1 19" stroke="#ffd166" stroke-width="5" stroke-linecap="round"/><circle cx="18" cy="32" r="3" fill="#ffd166"/><circle cx="25" cy="31" r="3" fill="#ffd166"/>') + "</i>",
      estrelas: () => [[-0.95, 1.7, 0], [0.95, 1.85, 120], [0.55, 2.1, 260]].map(([x, y, at]) =>
        '<i class="nv-e nv-brilha" style="' + lugar(x, y) + ";animation-delay:" + at + 'ms">' + SVG("-1 -1 2 2", '<path d="M0-1C.1-.25.25-.1 1 0 .25.1.1.25 0 1-.1.25-.25.1-1 0-.25-.1-.1-.25 0-1Z" fill="#ffd166"/>') + "</i>").join(""),
      brilhos: () => [[-1.0, 1.4, 0], [1.02, 1.55, 160], [-0.5, 2.1, 320], [0.6, 2.15, 80]].map(([x, y, at]) =>
        '<i class="nv-e nv-brilha nv-p" style="' + lugar(x, y) + ";animation-delay:" + at + 'ms">' + SVG("-1 -1 2 2", '<path d="M0-1C.1-.25.25-.1 1 0 .25.1.1.25 0 1-.1.25-.25.1-1 0-.25-.1-.1-.25 0-1Z" fill="#fff"/>') + "</i>").join(""),
      notas: () => [[0.95, 1.8, 0], [-0.95, 1.9, 400], [0.75, 2.05, 800]].map(([x, y, at]) =>
        '<i class="nv-e nv-sobe nv-p" style="' + lugar(x, y) + ";animation-delay:" + at + 'ms">' + SVG("0 0 20 24", '<path d="M7 18V4l10-2v13" stroke="#cfe2ff" stroke-width="2" fill="none"/><circle cx="5" cy="18" r="3.4" fill="#cfe2ff"/><circle cx="15" cy="16" r="3.4" fill="#cfe2ff"/>') + "</i>").join(""),
      linhas: () => '<i class="nv-e nv-pop nv-linhas" style="' + lugar(-1.22, 1.1) + '">' + SVG("0 0 20 40", '<path d="M14 6c-6 6-6 22 0 28M7 12c-3 4-3 12 0 16" stroke="#cfe2ff" stroke-width="2.2" fill="none" stroke-linecap="round"/>') + "</i>" +
        '<i class="nv-e nv-pop nv-linhas" style="' + lugar(1.12, 1.1) + '">' + SVG("0 0 20 40", '<path d="M6 6c6 6 6 22 0 28M13 12c3 4 3 12 0 16" stroke="#cfe2ff" stroke-width="2.2" fill="none" stroke-linecap="round"/>') + "</i>"
    };
    const FIXOS = {
      interrogacao: () => '<i class="nv-e nv-fixo nv-boia" style="' + lugar(0.88, 2.12) + '">' + SVG("0 0 30 40", '<path d="M8 12a8 8 0 1 1 11 7c-3 1.5-4 3-4 6v2" stroke="#e8ecff" stroke-width="4.5" fill="none" stroke-linecap="round"/><circle cx="15" cy="34" r="3" fill="#e8ecff"/>') + "</i>",
      zzz: () => '<i class="nv-e nv-fixo nv-zzz" style="' + lugar(0.75, 2.05) + '"><b>z</b><b>z</b><b>Z</b></i>',
      suor: () => '<i class="nv-e nv-fixo nv-escorre" style="' + lugar(0.86, 1.78) + '">' + SVG("0 0 20 28", '<path d="M10 2C14 9 17 13 17 18a7 7 0 0 1-14 0c0-5 3-9 7-16z" fill="#9fd4ff" stroke="#5aa8f0" stroke-width="1.3"/><ellipse cx="7.5" cy="17" rx="1.6" ry="3" fill="#fff" opacity=".8"/>') + "</i>",
      raiva: () => '<i class="nv-e nv-fixo nv-pulsa" style="' + lugar(0.8, 1.95) + '">' + SVG("-12 -12 24 24", '<g stroke="#ff4f7b" stroke-width="3.2" fill="none" stroke-linecap="round"><path d="M-9-3q4 0 5-5"/><path d="M3-9q0 4 5 5"/><path d="M9 3q-4 0-5 5"/><path d="M-3 9q0-4-5-5"/></g>') + "</i>",
      lagrima: () => "", choro: () => ""
    };
    function efeito(nome) {
      if (!FX[nome]) return;
      const tmp = document.createElement("span");
      tmp.innerHTML = FX[nome]();
      const els = Array.from(tmp.children);
      els.forEach((x) => fx.appendChild(x));
      setTimeout(() => els.forEach((x) => x.remove()), quieto() ? 1400 : 2600);
    }
    function efeitoFixo(nome) {
      fx.insertAdjacentHTML("beforeend", (FIXOS[nome] || (() => ""))());
      const lag = el.querySelector(".nv-lagrimas");
      if (nome === "lagrima") lag.innerHTML = '<g transform="translate(' + f2(-OLHO.x + 0.05) + " " + f2(OLHO.y + 0.15) + ')"><path class="nv-gota" d="M0-.06C.035 0 .052.035.052.064a.052.052 0 0 1-.104 0C-.052.035-.035 0 0-.06Z" fill="#a8dcff" stroke="#5fb0f5" stroke-width=".008"/></g>';
      if (nome === "choro") lag.innerHTML = [-1, 1].map((l) => '<path class="nv-jato" d="M' + f2(l * (OLHO.x + 0.02)) + " " + f2(OLHO.y + 0.02) + "q" + f2(l * 0.22) + " -.16 " + f2(l * 0.4) + ' .08" fill="none" stroke="#8fd0ff" stroke-width=".05" stroke-linecap="round" stroke-dasharray=".05 .07"/>').join("");
    }
    function tirarFixo() {
      Array.from(fx.querySelectorAll(".nv-fixo")).forEach((x) => x.remove());
      const lag = el.querySelector(".nv-lagrimas");
      if (lag) lag.innerHTML = "";
    }

    /* fala: frases curtas, só às vezes */
    function dizer(texto, ms) {
      if (!o.falar || !texto) return;
      fala.textContent = texto;
      fala.classList.add("nv-falando");
      fimFala = Date.now() + (ms || 2600);
      setTimeout(() => { if (Date.now() >= fimFala - 30) fala.classList.remove("nv-falando"); }, ms || 2600);
    }

    /* ---------- toques ---------- */
    function tocar(e) {
      if (e) e.stopPropagation();
      const agora = Date.now();
      toques = toques.filter((t) => agora - t < 4000).concat(agora);
      dormiu = 0;
      if (humorAtual === "dormindo" || humorAtual === "sono") {
        api.reagir("acordar");
        return;
      }
      if (toques.length >= 7) {
        toques = [];
        api.reagir("irritado");
        return;
      }
      const roleta = ["risada", "pulo", "piscadinha", "risada", "pulo", "giro"];
      api.reagir(roleta[(toques.length - 1 + Math.floor(agora / 977)) % roleta.length]);
      void ultimoToque;
    }

    /* ---------- reações prontas ---------- */
    let voltar = null;
    function temporario(h, ms, depois) {
      clearTimeout(voltar);
      const base = el.dataset.base || "feliz";
      aplicarHumor(h);
      voltar = setTimeout(() => aplicarHumor(depois || el.dataset.base || base), ms);
    }
    const REACOES = {
      risada: () => { temporario("rindo", 1300); ACOES.pular(); efeito("brilhos"); N.som.tocar("risada"); N.som.vibrar(12); },
      pulo: () => { temporario("sorrindo", 1100); ACOES.pular(); N.som.tocar("pulo"); N.som.vibrar(10); },
      piscadinha: () => { temporario("piscando", 1300); ACOES.balancar(); efeito("brilhos"); N.som.tocar("nuvem"); },
      giro: () => { temporario("animado", 1300); girar(); N.som.tocar("pulo"); },
      irritado: () => { temporario("bravo", 2600, "sorrindo"); ACOES.tremer(700); dizer("Ei, faz cócegas!"); N.som.tocar("erro"); setTimeout(() => { if (humorAtual === "sorrindo") setTimeout(() => aplicarHumor(el.dataset.base || "feliz"), 1200); }, 2700); },
      acordar: () => { parar("deitar"); temporario("surpreso", 700); ACOES.pular(); setTimeout(() => dizer("Opa! Tô aqui."), 300); N.som.tocar("nuvem"); },
      festa: () => { temporario("animado", 2600); ACOES.dancar(2400); efeito("notas"); efeito("estrelas"); N.som.tocar("festa"); },
      comemorar: () => { temporario("animado", 2200); ACOES.pular(); setTimeout(girar, 520); efeito("estrelas"); },
      dinheiro: () => { temporario("animado", 2200); ACOES.pular(); efeito("estrelas"); },
      amor: () => { temporario("apaixonado", 2400); ACOES.abracar(1800); },
      susto: () => { temporario("surpreso", 1400); ACOES.pular(); },
      pisca: () => { temporario("piscando", 1200); ACOES.balancar(); },
      tristeza: () => { temporario("triste", 2200); },
      medo: () => { temporario("medo", 2400); ACOES.tremer(1300); efeito("linhas"); },
      choro: () => { temporario("chorando", 2600); ACOES.tremer(900); },
      acenar: () => { temporario("sorrindo", 1900); ACOES.acenar(); },
      pensar: () => { temporario("pensativo", 2600); ACOES.queixo(2600); },
      ok: () => { temporario("sorrindo", 1200); ACOES.pular(); },
      erro: () => { temporario("triste", 1600); ACOES.balancar(); }
    };

    /* ---------- a interface pública ---------- */
    const api = {
      el,
      humor(h) {
        el.dataset.base = nomeHumor(h);
        clearTimeout(voltar);
        if (h === "dormindo") ACOES.deitar(); else parar("deitar");
        aplicarHumor(h);
        return api;
      },
      get humorAtual() { return humorAtual; },
      pular() { ACOES.pular(); return api; },
      reagir(nome) { if (REACOES[nome]) REACOES[nome](); else if (ACOES[nome]) ACOES[nome](); return api; },
      acao(nome, ...a) { if (ACOES[nome]) ACOES[nome](...a); return api; },
      parar(nome) { parar(nome); return api; },
      efeito(nome) { efeito(nome); return api; },
      girar() { girar(); return api; },
      dizer(t, ms) { dizer(t, ms); return api; },
      olhar(x, y) { est.olharX.alvo = Math.max(-1, Math.min(1, x)); est.olharY.alvo = Math.max(-1, Math.min(1, y)); est.virar.alvo = Math.max(-1, Math.min(1, x)) * 0.55; acordar(); return api; },
      enfeite(nome, brilho, medalha, efeito) {
        const g = el.querySelector(".nv-enf");
        g.innerHTML = ENFEITES[nome] || "";
        el.dataset.enfeite = nome || "";
        const f = BRILHOS[brilho] || "";
        el.querySelectorAll(".nv-img, .nv-giro, .nv-chao img").forEach((i) => (i.style.filter = f));
        el.querySelector(".nv-medalha").innerHTML = medalha ? N.medalhaPin(medalha) : "";
        efeitoAtual = efeito || "";
        el.classList.toggle("nv-ef-aurora", efeitoAtual === "aurora");
        return api;
      },
      sono(minutos) { dormiu = minutos; return api; },
      inclinar(v) { est.incl.alvo = v; acordar(); return api; },
      destruir() { todos.delete(inst); clearTimeout(proxPiscar); clearTimeout(voltar); if (obs) obs.disconnect(); }
    };
    inst.api = api;
    inst.olharPonteiro = (px, py) => {
      if (!o.seguir) return;
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      const cx = r.left + r.width / 2, cy = r.top + r.height * 0.42;
      const dx = (px - cx) / Math.max(260, r.width * 1.6), dy = (py - cy) / Math.max(260, r.height * 1.8);
      if (humorAtual === "dormindo") return;
      api.olhar(dx, dy);
    };
    inst.cansar = (seg) => {
      // muito tempo sem ninguém mexer: primeiro sono, depois dorme
      if (!o.dormir) return;
      if (seg > 95 && humorAtual !== "dormindo") { el.dataset.antesDeDormir = el.dataset.base || "feliz"; api.humor("dormindo"); }
      else if (seg > 50 && seg <= 95 && humorAtual !== "sono" && humorAtual !== "dormindo" && !/bravo|medo|chorando/.test(humorAtual)) { aplicarHumor("sono"); }
    };
    inst.despertar = () => {
      if (humorAtual === "dormindo" || humorAtual === "sono") {
        const antes = el.dataset.antesDeDormir || el.dataset.base || "feliz";
        if (humorAtual === "dormindo") { api.humor(antes); REACOES.acordar(); } else aplicarHumor(antes);
      }
    };

    el.dataset.base = humorAtual;
    aplicarHumor(o.humor, true);
    if (o.enfeite || o.brilho || o.medalha || o.efeito) api.enfeite(o.enfeite, o.brilho, o.medalha, o.efeito);
    if (o.toque) {
      el.classList.add("nv-tocavel");
      el.tabIndex = 0;
      el.setAttribute("role", "button");
      el.setAttribute("aria-label", o.rotulo + ". Toque para brincar com ele.");
      el.addEventListener("click", tocar);
      el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tocar(e); } });
    }

    // só anima quando aparece na tela
    let obs = null;
    if ("IntersectionObserver" in window) {
      obs = new IntersectionObserver((es) => es.forEach((x) => {
        visivel = x.isIntersecting && document.visibilityState === "visible";
        el.classList.toggle("nv-pausa", !visivel);
        if (visivel) { acordar(); agendarPiscar(); } else clearTimeout(proxPiscar);
      }), { rootMargin: "40px" });
      obs.observe(el);
    } else { visivel = true; agendarPiscar(); }
    inst.visibilidade = (v) => {
      if (!document.contains(el)) { api.destruir(); return; }
      if (!v) { visivel = false; el.classList.add("nv-pausa"); clearTimeout(proxPiscar); return; }
      const r = el.getBoundingClientRect();
      visivel = r.bottom > 0 && r.top < innerHeight && r.width > 0;
      el.classList.toggle("nv-pausa", !visivel);
      if (visivel) { acordar(); agendarPiscar(); }
    };
    desenhar();
    void ligado;
    return api;
  };

  /* ---------- laço único ---------- */
  let laco = 0;
  function ligarLaco() {
    if (laco) return;
    laco = requestAnimationFrame(rodar);
  }
  function rodar(t) {
    laco = 0;
    let algum = false;
    todos.forEach((i) => { if (i.ativo) { i.quadro(t); algum = algum || i.ativo; } });
    if (algum && document.visibilityState === "visible") laco = requestAnimationFrame(rodar);
  }
  document.addEventListener("visibilitychange", () => {
    const v = document.visibilityState === "visible";
    todos.forEach((i) => i.visibilidade && i.visibilidade(v));
    if (v) ligarLaco();
  });

  /* olhar acompanha o dedo ou o mouse (um só ouvinte para a página) */
  let ultimoMovimento = Date.now(), pendente = null;
  const mexeu = () => {
    const parado = (Date.now() - ultimoMovimento) / 1000;
    ultimoMovimento = Date.now();
    if (parado > 40) todos.forEach((i) => i.despertar && i.despertar());
  };
  window.addEventListener("pointermove", (e) => {
    mexeu();
    if (pendente) { pendente = [e.clientX, e.clientY]; return; }
    pendente = [e.clientX, e.clientY];
    requestAnimationFrame(() => { const p = pendente; pendente = null; todos.forEach((i) => i.olharPonteiro && i.olharPonteiro(p[0], p[1])); });
  }, { passive: true });
  ["pointerdown", "keydown", "scroll", "touchstart"].forEach((t) => window.addEventListener(t, mexeu, { passive: true, capture: true }));
  setInterval(() => {
    if (document.visibilityState !== "visible") return;
    const s = (Date.now() - ultimoMovimento) / 1000;
    todos.forEach((i) => i.cansar && i.cansar(s));
    // olhar em volta de vez em quando, quando ninguém está mexendo
    if (s > 4 && Math.random() < 0.35) todos.forEach((i) => { if (i.api && /feliz|tranquilo|atento/.test(i.api.humorAtual)) i.api.olhar((Math.random() - 0.5) * 1.2, (Math.random() - 0.6) * 0.8); });
    if (s > 4 && Math.random() < 0.3) setTimeout(() => todos.forEach((i) => { if (i.api && /feliz|tranquilo|atento/.test(i.api.humorAtual)) i.api.olhar(0, 0); }), 1400);
  }, 5000);

  /* ---------- Nuvi pequeno e parado (lista da comunidade, perfil) ---------- */
  N.nuviMini = function (o) {
    o = o || {};
    const f = BRILHOS[o.brilho] || "";
    const h = resolver(o.humor || "feliz");
    // rosto parado desenhado com as mesmas curvas
    const est = { olhos: [0, 1].map((i) => { const t = OLHOS[h.o[i]]; const m = {}; Object.keys(t).forEach((k) => (m[k] = { v: t[k] })); return m; }), boca: {} };
    Object.keys(h.b).forEach((k) => (est.boca[k] = { v: h.b[k] }));
    const olhos = est.olhos.map((m, i) => {
      const l = i ? 1 : -1, c = curvaOlho(m, l, 1);
      return '<g transform="translate(' + f2(l * OLHO.x) + " " + f2(OLHO.y) + ')">' +
        (m.cor.v ? '<path d="' + CORACAO + '" fill="#ff4f9a"/>' :
          (c.cheio ? '<path d="' + c.cheio + '" fill="#0d0b1e"/><ellipse cx="' + f2(OLHO.rx * 0.32) + '" cy="' + f2(-OLHO.ry * 0.42) + '" rx=".04" ry=".034" fill="#fff"/>' : "") +
          (c.traco ? '<path d="' + c.traco + '" fill="none" stroke="#120c22" stroke-width=".036" stroke-linecap="round"/>' : "")) + "</g>";
    }).join("");
    const b = curvaBoca(est.boca);
    const rosto = '<svg class="nm-rosto" viewBox="' + CX0 + " 0 " + CL + " " + CA + '" aria-hidden="true">' +
      [-1, 1].map((l) => '<ellipse cx="' + f2(l * BOCHECHA.x) + '" cy="' + BOCHECHA.y + '" rx=".1" ry=".066" fill="#ffb3cd" opacity=".85"/>').join("") + olhos +
      (b.o > 0.05 ? '<path d="' + b.cheio + '" fill="#3a0f2c"/>' : '<path d="' + b.linha + '" fill="none" stroke="#120c22" stroke-width=".03" stroke-linecap="round"/>') +
      '</svg><svg class="nm-rosto" viewBox="' + CX0 + " 0 " + CL + " " + CA + '" aria-hidden="true">' + DEFS + (ENFEITES[o.enfeite] || "") + (o.medalha ? N.medalhaPin(o.medalha) : "") + "</svg>";
    return '<span class="nuvi-mini-av' + (o.efeito === "aurora" ? " nv-ef-aurora" : "") + '"' + (o.rotulo ? ' role="img" aria-label="' + N.esc(o.rotulo) + '"' : ' aria-hidden="true"') + '><img src="' + imagem("inteiro") + '" alt="" draggable="false" decoding="async" loading="lazy"' + (f ? ' style="filter:' + f + '"' : "") + ">" + rosto + "</span>";
  };

  /* medalha presa no peito do Nuvi */
  N.medalhaPin = function (id) {
    const m = (N.MEDALHAS || []).find((x) => x.id === id);
    const cor = m ? m.cor : "#ffd166";
    if (!m) return "";
    return '<g transform="translate(0 1.56)"><path d="M-.06-.16L-.02 0H.02L.06-.16Z" fill="#ff4f9a"/><circle r=".085" fill="' + cor + '" stroke="#fff" stroke-width=".014"/><path transform="scale(.05)" d="M0-1L.29-.4.95-.31.48.15.59.81 0 .5-.59.81-.48.15-.95-.31-.29-.4Z" fill="#fff" opacity=".92"/></g>';
  };

  /* confete pela tela (comemorações) */
  N.confete = function (quantos) {
    if (N.quieto) return;
    const c = document.createElement("div");
    c.className = "confete";
    c.setAttribute("aria-hidden", "true");
    const cores = ["#ff2e8f", "#7cc8ff", "#ffd166", "#a78bff", "#7ee0b0", "#ffffff"];
    c.innerHTML = Array.from({ length: quantos || 70 }, (_, i) => {
      const x = Math.random() * 100, d = 1400 + Math.random() * 1600, at = Math.random() * 400, r = Math.random() * 720 - 360, w = 5 + Math.random() * 6;
      return '<i style="left:' + x.toFixed(1) + "%;background:" + cores[i % cores.length] + ";width:" + w.toFixed(1) + "px;height:" + (w * (0.4 + Math.random() * 0.5)).toFixed(1) + "px;animation-duration:" + d.toFixed(0) + "ms;animation-delay:" + at.toFixed(0) + "ms;--giro:" + r.toFixed(0) + "deg;--deriva:" + (Math.random() * 120 - 60).toFixed(0) + 'px"></i>';
    }).join("");
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 3600);
  };

  // símbolo da marca: a silhueta do Nuvi com dois olhinhos
  N.MARCA = '<svg class="marca-simbolo" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="mg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7cc8ff"/><stop offset=".5" stop-color="#a78bff"/><stop offset="1" stop-color="#ff5fa8"/></linearGradient></defs>' +
    '<rect width="32" height="32" rx="10" fill="url(#mg)"/>' +
    '<path d="M9.2 23.6c-2.7 0-4.5-2-4.5-4.4 0-2.1 1.4-3.8 3.4-4.3C8.6 11.300 11.600 8.500 16 8.500s7.400 2.800 7.900 6.400c2 .5 3.400 2.200 3.400 4.300 0 2.400-1.800 4.400-4.500 4.400z" fill="#fff"/>' +
    '<circle cx="12.6" cy="17.300" r="1.700" fill="#15122b"/><circle cx="19.4" cy="17.300" r="1.700" fill="#15122b"/><path d="M14.600 20.100q1.400 1.200 2.800 0" stroke="#15122b" stroke-width="1.100" fill="none" stroke-linecap="round"/></svg>';
})();
