"""Junta o site inteiro (em modo demonstração) num único HTML para ver antes de publicar.
Uso: python3 ferramentas/gerar_previa.py  ->  previa/nuvi-previa.html"""
import base64, json, os, re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(RAIZ, "docs")

def ler(*p):
    return open(os.path.join(SITE, *p), encoding="utf-8").read()

def dados(nome):
    with open(os.path.join(SITE, "img", nome), "rb") as f:
        return "data:image/webp;base64," + base64.b64encode(f.read()).decode()

# as camadas do Nuvi (ferramentas/gerar_nuvi.py)
IMAGENS = {c: dados(f"nuvi-{c}.webp") for c in ("corpo", "pata-e", "pata-d", "inteiro", "giro")}

arquivos = {n: ler("assets", n) for n in os.listdir(os.path.join(SITE, "assets")) if n.endswith((".js", ".css"))}
arquivos["config.js"] = ler("config.js") + (
    '\nwindow.NUVI_CONFIG.supabaseUrl="";window.NUVI_CONFIG.supabaseChave="";window.NUVI_CONFIG.metaPixel="";'
    '\nwindow.NUVI_SEM_DOWNLOAD=true;window.NUVI_LINK_APP="https://SEU-SITE/app/";'
    '\nwindow.NUVI_IMAGENS=' + json.dumps(IMAGENS) + ';')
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

paginas = {"anuncio": preparar("index.html"), "app": preparar("app/index.html"),
           "painel": preparar("admin/index.html"), "privacidade": preparar("privacidade/index.html")}
pacote = json.dumps({"arquivos": arquivos, "paginas": paginas}, ensure_ascii=False).replace("</", "<\\/").replace("<!--", "<\\!--")

casca = r"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Nuvi · prévia</title>
<style>
%%fonte%%
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%}
body{background:#0a0e2b;color:#fff;font-family:'Nuvi Sans',system-ui,sans-serif;display:flex;flex-direction:column;overflow:hidden}
header{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;padding:10px 14px}
header strong{font-size:1.05rem;font-weight:600;margin-right:auto}
button{font:600 .84rem 'Nuvi Sans',system-ui,sans-serif;border:0;border-radius:11px;padding:9px 13px;cursor:pointer;color:#fff;background:#ffffff17}
button:focus-visible{outline:3px solid #ffd166;outline-offset:2px}
button[aria-selected="true"],button[aria-pressed="true"]{background:#ff2e93}
nav,.extras{display:flex;gap:6px;flex-wrap:wrap}
.aviso{background:#3b2a12;color:#ffd99a;font-size:.78rem;font-weight:500;padding:6px 14px;text-align:center}
main{flex:1;min-height:0;display:flex;justify-content:center}
main iframe{width:100%;height:100%;border:0;background:#0a0e2b}
main iframe[hidden]{display:none}
@media (min-width:700px){
  main{padding:14px}
  main iframe{border-radius:18px}
  main.celular iframe{width:402px;border-radius:38px;border:8px solid #1c2360;box-shadow:0 30px 80px -20px #000,0 0 0 1px #3a4290}
}
@media (max-width:699px){#formato{display:none}}
</style>
</head>
<body>
<header>
  <strong>Nuvi · prévia</strong>
  <nav role="tablist" aria-label="Partes do projeto">
    <button type="button" role="tab" data-aba="anuncio" aria-selected="true">Página do anúncio</button>
    <button type="button" role="tab" data-aba="app" aria-selected="false">Sisteminha</button>
    <button type="button" role="tab" data-aba="painel" aria-selected="false">Painel</button>
  </nav>
  <div class="extras">
    <button type="button" id="formato" aria-pressed="true">Ver como celular</button>
    <button type="button" id="recarregar">Recarregar</button>
  </div>
</header>
<p class="aviso">Demonstração: tudo fica só neste navegador. Palavra do sisteminha: <b>nuvem</b>. Palavra do painel: <b>tempestade-demo</b>.</p>
<main id="area" class="celular"></main>
<script type="application/json" id="pacote">%%pacote%%</script>
<script>
(function () {
  var P = JSON.parse(document.getElementById("pacote").textContent);
  var area = document.getElementById("area"), quadros = {}, atual = "anuncio", voltarPara = "anuncio", celular = true;
  function montar(nome) {
    return P.paginas[nome].replace(/%%([\w.-]+)%%/g, function (m, arq) {
      return P.arquivos[arq].replace(/<\/script/gi, "<\\/script");
    });
  }
  function mostrar(nome) {
    atual = nome;
    if (!quadros[nome]) {
      var f = document.createElement("iframe");
      f.title = { anuncio: "Página do anúncio", app: "Sisteminha", painel: "Painel", privacidade: "Aviso de privacidade" }[nome];
      f.allow = "clipboard-write";
      f.srcdoc = montar(nome);
      area.appendChild(f);
      quadros[nome] = f;
    }
    Object.keys(quadros).forEach(function (k) { quadros[k].hidden = k !== nome; });
    document.querySelectorAll("[data-aba]").forEach(function (b) { b.setAttribute("aria-selected", b.dataset.aba === nome); });
    area.className = celular && nome !== "painel" ? "celular" : "";
  }
  document.querySelectorAll("[data-aba]").forEach(function (b) { b.onclick = function () { mostrar(b.dataset.aba); }; });
  document.getElementById("recarregar").onclick = function () { if (quadros[atual]) quadros[atual].srcdoc = montar(atual); };
  document.getElementById("formato").onclick = function () {
    celular = !celular; this.setAttribute("aria-pressed", celular); mostrar(atual);
  };
  window.addEventListener("message", function (e) {
    if (e.data && e.data.nuvi === "privacidade") { voltarPara = atual; mostrar("privacidade"); }
  });
  mostrar("anuncio");
})();
</script>
</body>
</html>
"""
saida = casca.replace("%%fonte%%", arquivos["fonte.css"]).replace("%%pacote%%", pacote)
os.makedirs(os.path.join(RAIZ, "previa"), exist_ok=True)
destino = os.path.join(RAIZ, "previa", "nuvi-previa.html")
open(destino, "w", encoding="utf-8").write(saida)
print(destino, len(saida.encode()) // 1024, "KB")
