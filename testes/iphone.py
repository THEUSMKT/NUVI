# Confere o aviso de iPhone na porta (servindo a pasta site como se fosse https).
import mimetypes, pathlib, sys
from playwright.sync_api import sync_playwright

SITE = pathlib.Path(__file__).resolve().parent.parent / "docs"
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"

def servir(route):
    caminho = route.request.url.split("nuvi.test/", 1)[1].split("?")[0].split("#")[0]
    arq = SITE / caminho
    if arq.is_dir():
        arq = arq / "index.html"
    if not arq.is_file():
        return route.fulfill(status=404, body="")
    route.fulfill(body=arq.read_bytes(), content_type=mimetypes.guess_type(str(arq))[0] or "application/octet-stream")

falhas = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for nome, ua, esperado in [("iphone", UA, True), ("android", None, False)]:
        ctx = b.new_context(viewport={"width": 390, "height": 844}, **({"user_agent": ua} if ua else {}), service_workers="block")
        pg = ctx.new_page()
        erros = []
        pg.on("pageerror", lambda e: erros.append(str(e)))
        pg.route("https://nuvi.test/**", servir)
        pg.goto("https://nuvi.test/app/#convite=NUVI-ABCD-EF12")
        pg.wait_for_selector("#form-porta")
        pg.wait_for_timeout(600)
        tem = pg.locator("text=Adicionar à Tela de Início").count() > 0
        if tem != esperado:
            falhas.append(f"{nome}: aviso={tem}, esperado={esperado}")
        pg.screenshot(path=str(SITE.parent / "testes" / "telas" / f"porta-{nome}.png"))
        falhas += [f"{nome}: {e}" for e in erros]
        ctx.close()
    b.close()
print("falhas:", falhas)
sys.exit(1 if falhas else 0)
