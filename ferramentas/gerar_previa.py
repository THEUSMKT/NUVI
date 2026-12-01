"""Gera as duas prévias (modo demonstração), separadas como no site de verdade:
  previa/nuvi-anuncio.html    a página do anúncio
  previa/nuvi-sistema.html    o sisteminha (a mesma porta leva ao app ou ao painel)
Uso: python3 ferramentas/gerar_previa.py
As palavras da demonstração do sistema podem vir de NUVI_PREVIA_ACESSO e NUVI_PREVIA_PAINEL."""
import base64, json, os, re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(RAIZ, "docs")

def ler(*p):
    return open(os.path.join(SITE, *p), encoding="utf-8").read()

def dados(nome):
    with open(os.path.join(SITE, "img", nome), "rb") as f:
        return "data:image/webp;base64," + base64.b64encode(f.read()).decode()

# as camadas do Nuvi (ferramentas/recortar_nuvi.py)
IMAGENS = {c: dados(f"nuvi-{c}.webp") for c in ("corpo", "pata-e", "pata-d", "inteiro")}

arquivos = {n: ler("assets", n) for n in os.listdir(os.path.join(SITE, "assets")) if n.endswith((".js", ".css"))}
CONFIG = ler("config.js") + (
    '\nwindow.NUVI_CONFIG.supabaseUrl="";window.NUVI_CONFIG.supabaseChave="";window.NUVI_CONFIG.metaPixel="";'
    '\nwindow.NUVI_PREVIA=true;window.NUVI_SEM_DOWNLOAD=true;window.NUVI_LINK_APP="https://SEU-SITE/app/";'
    '\nwindow.NUVI_IR=function(d){parent.postMessage({nuvi:"ir",para:d},"*")};'
    '\nwindow.NUVI_IMAGENS=' + json.dumps(IMAGENS) + ';'
    # quem já tinha aberto uma prévia antiga guardou o preço antigo no navegador
    '\ntry{var b=JSON.parse(localStorage.getItem("nuvi_demo_banco"));if(b&&b.ajustes&&b.ajustes.preco==="14,99")'
    '{b.ajustes.preco="14,90";localStorage.setItem("nuvi_demo_banco",JSON.stringify(b))}}catch(e){}')
# as palavras só entram na prévia do sistema, e nunca ficam gravadas no repositório
PALAVRAS = "".join('\nwindow.NUVI_CONFIG.%s=%s;' % (chave, json.dumps(os.environ[var]))
                   for chave, var in (("demoAcesso", "NUVI_PREVIA_ACESSO"), ("demoAdmin", "NUVI_PREVIA_PAINEL")) if os.environ.get(var))
# na prévia as páginas moram dentro de quadros: âncoras e links internos precisam de uma ajuda
arquivos["ponte.js"] = """
document.addEventListener("click", function (e) {
  var a = e.target.closest && e.target.closest("a[href]");
  if (!a) return;
  var h = a.getAttribute("href");
  if (h.indexOf("privacidade") >= 0) { e.preventDefault(); parent.postMessage({ nuvi: "privacidade" }, "*"); }
  else if (h.charAt(0) === "#") { e.preventDefault(); var x = document.querySelector(h); if (x) x.scrollIntoView({ behavior: "smooth" }); }
});
"""

def preparar(caminho):
    h = ler(*caminho.split("/"))
    h = re.sub(r'<link rel="(?:manifest|icon|apple-touch-icon|preload)"[^>]*>\n?', "", h)
    h = re.sub(r'src="(?:\.\./)?img/nuvi-([\w-]+)\.webp"', lambda m: 'src="' + IMAGENS[m[1]] + '"', h)
    h = re.sub(r'<script>if \("serviceWorker".*?</script>\n?', "", h)
    h = re.sub(r'<link rel="stylesheet" href="(?:\.\./)?assets/([\w.-]+)">', r"<style>%%\1%%</style>", h)
    h = re.sub(r'<script src="(?:\.\./)?(?:assets/)?([\w.-]+)"></script>', r"<script>%%\1%%</script>", h)
    h = h.replace("</body>", "<script>%%ponte.js%%</script>\n</body>")
    for nome in re.findall(r"%%([\w.-]+)%%", h):
        assert nome in arquivos, (caminho, nome)
    assert not re.search(r'(?:src|href)="(?:\.\./)?assets/', h), caminho
    return h

casca = r"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>%%titulo%%</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%;background:#0a0e2b;overflow:hidden}
main{position:fixed;inset:0;display:flex;justify-content:center}
main iframe{width:100%;height:100%;border:0;background:#0a0e2b}
button{position:fixed;z-index:2;font:600 .8rem system-ui,sans-serif;border:0;border-radius:99px;padding:9px 14px;cursor:pointer;color:#fff;background:#2a3170;box-shadow:0 8px 24px -8px #000}
button:focus-visible{outline:3px solid #ffd166;outline-offset:2px}
button[hidden]{display:none}
#voltar{left:12px;bottom:12px}
#formato{right:14px;bottom:14px}
#atalho{top:8px;left:50%;transform:translateX(-50%);padding:6px 12px;font-size:.72rem;white-space:nowrap}
@media (min-width:700px){
  main.celular{padding:14px;background:radial-gradient(60% 60% at 50% 40%,#1b2260,#0a0e2b)}
  main.celular iframe{width:402px;border-radius:38px;border:8px solid #1c2360;box-shadow:0 30px 80px -20px #000,0 0 0 1px #3a4290}
}
@media (max-width:699px){#formato{display:none}}
</style>
</head>
<body>
<main id="area" class="celular"></main>
<button type="button" id="voltar" hidden>Voltar</button>
<button type="button" id="formato">Ver em tela cheia</button>
<button type="button" id="atalho" hidden>Só na prévia: painel</button>
<script type="application/json" id="pacote">%%pacote%%</script>
<script>
(function () {
  var P = JSON.parse(document.getElementById("pacote").textContent);
  var area = document.getElementById("area"), voltar = document.getElementById("voltar"), atalho = document.getElementById("atalho");
  var quadro = null, atual = P.inicio, antes = null, celular = true;
  function montar(nome, extra) {
    var h = P.paginas[nome].replace(/%%([\w.-]+)%%/g, function (m, arq) {
      return P.arquivos[arq].replace(/<\/script/gi, "<\\/script");
    });
    return extra ? h.replace("<head>", "<head><script>" + extra + "<\/script>") : h;
  }
  function classe() { area.className = celular && atual !== "painel" ? "celular" : ""; }
  function mostrar(nome, extra) {
    atual = nome;
    var f = document.createElement("iframe");
    f.title = { anuncio: "Página do anúncio", app: "Sisteminha", painel: "Painel", privacidade: "Aviso de privacidade" }[nome];
    f.allow = "clipboard-write";
    f.srcdoc = montar(nome, extra);
    if (quadro) quadro.remove();
    quadro = f; area.appendChild(f);
    voltar.hidden = nome !== "privacidade";
    // no site de verdade o painel tem endereço próprio (/admin/); a prévia não tem endereços, então usa este atalho
    atalho.hidden = !(P.paginas.painel && nome === "app" && !extra);
    classe();
  }
  voltar.onclick = function () {   // volta para a página de antes, do jeito que ela estava
    if (!antes) return;
    quadro.remove(); quadro = antes.quadro; atual = antes.nome; antes = null;
    quadro.hidden = false; voltar.hidden = true; atalho.hidden = !(P.paginas.painel && atual === "app"); classe();
  };
  atalho.onclick = function () { mostrar("app", "window.NUVI_SO_PAINEL=true"); };
  document.getElementById("formato").onclick = function () {
    celular = !celular; this.textContent = celular ? "Ver em tela cheia" : "Ver como celular"; classe();
  };
  window.addEventListener("message", function (e) {
    var d = e.data || {};
    if (d.nuvi === "privacidade") {
      antes = { quadro: quadro, nome: atual };
      quadro.hidden = true; quadro = null;
      mostrar("privacidade");
    } else if (d.nuvi === "ir") {
      if (d.para === "painel") mostrar("painel");
      else mostrar("app", d.para === "porta" ? "window.NUVI_SO_PAINEL=true" : "");
    }
  });
  mostrar(P.inicio);
})();
</script>
</body>
</html>
"""

def gerar(nome_arquivo, titulo, paginas, config):
    arquivos["config.js"] = config
    prontas = {n: preparar(c) for n, c in paginas.items()}
    usados = {a for h in prontas.values() for a in re.findall(r"%%([\w.-]+)%%", h)}
    pacote = json.dumps({"inicio": next(iter(prontas)), "arquivos": {a: arquivos[a] for a in usados}, "paginas": prontas},
                        ensure_ascii=False).replace("</", "<\\/").replace("<!--", "<\\!--")
    saida = casca.replace("%%titulo%%", titulo).replace("%%pacote%%", pacote)
    os.makedirs(os.path.join(RAIZ, "previa"), exist_ok=True)
    destino = os.path.join(RAIZ, "previa", nome_arquivo)
    open(destino, "w", encoding="utf-8").write(saida)
    print(destino, len(saida.encode()) // 1024, "KB")

gerar("nuvi-anuncio.html", "Nuvi · anúncio", {"anuncio": "index.html", "privacidade": "privacidade/index.html"}, CONFIG)
gerar("nuvi-sistema.html", "Nuvi · sisteminha", {"app": "app/index.html", "painel": "admin/index.html", "privacidade": "privacidade/index.html"}, CONFIG + PALAVRAS)
