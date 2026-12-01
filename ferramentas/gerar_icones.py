"""Monta os ícones do app com o próprio Nuvi (o mesmo do site) sobre o céu noturno da marca.
Uso: python3 ferramentas/gerar_icones.py  ->  docs/icons/  (precisa das imagens de ferramentas/recortar_nuvi.py)"""
import os
from playwright.sync_api import sync_playwright

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(RAIZ, "docs")
ICONES = os.path.join(DOCS, "icons")

PAGINA = """<!DOCTYPE html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="file://%(docs)s/assets/base.css">
<style>html,body{margin:0;background:transparent}
#i{position:relative;width:512px;height:512px;overflow:hidden;border-radius:%(raio)s;
 background:radial-gradient(70%% 55%% at 82%% 100%%,rgb(255 61 154 / .55),transparent 70%%),radial-gradient(65%% 55%% at 8%% 92%%,rgb(102 198 255 / .42),transparent 68%%),linear-gradient(180deg,#0b1035,#1b2068 58%%,#3a2c86)}
#n{position:absolute;left:50%%;top:%(topo)s;width:%(larg)spx;transform:translate(-50%%,-50%%)}
.nv-ar{animation:none!important}</style></head><body><div id="i"><div class="estrelas"></div><div id="n"></div></div>
<script src="file://%(docs)s/config.js"></script><script src="file://%(docs)s/assets/util.js"></script><script src="file://%(docs)s/assets/som.js"></script>
<script src="file://%(docs)s/assets/nuvem.js"></script>
<script>window.Nuvi.quieto=true;window.Nuvi.nuvem(document.getElementById('n'),{humor:'feliz',toque:false,cena:false});</script></body></html>"""

def gerar():
    os.makedirs(ICONES, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--allow-file-access-from-files"])
        for nome, lado, larg, topo, raio in (("icone-512", 512, 470, "53%", "0"), ("icone-192", 192, 470, "53%", "0"), ("maskable-512", 512, 360, "52%", "0")):
            pg = b.new_page(viewport={"width": 512, "height": 512}, device_scale_factor=lado / 512)
            caminho = os.path.join("/tmp", "nuvi-icone.html")
            open(caminho, "w").write(PAGINA % {"docs": DOCS, "larg": larg, "topo": topo, "raio": raio})
            pg.goto("file://" + caminho)
            pg.wait_for_timeout(700)
            pg.locator("#i").screenshot(path=os.path.join(ICONES, nome + ".png"), omit_background=True)
            pg.close()
        b.close()
    print("ícones em", ICONES)

if __name__ == "__main__":
    gerar()
