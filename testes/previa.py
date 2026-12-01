# Testa as duas prévias já geradas, servidas em http://127.0.0.1:8767/ (pasta previa/).
# Rode antes: NUVI_PREVIA_ACESSO=... NUVI_PREVIA_PAINEL=... python3 ferramentas/gerar_previa.py
import asyncio, os
from playwright.async_api import async_playwright
BASE = "http://127.0.0.1:8767/"
ACESSO = os.environ.get("NUVI_PREVIA_ACESSO", "nuvem")
PAINEL = os.environ.get("NUVI_PREVIA_PAINEL", "tempestade-demo")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        erros, externos = [], []
        async def pagina():
            ctx = await b.new_context(viewport={"width": 1280, "height": 860}, locale="pt-BR")
            pg = await ctx.new_page()
            pg.on("pageerror", lambda e: erros.append(str(e)))
            pg.on("console", lambda m: m.type == "error" and "favicon" not in str(m.location.get("url")) and erros.append(m.text))
            pg.on("request", lambda r: not r.url.startswith(("data:", "about:", "blob:", BASE)) and externos.append(r.url))
            return pg

        pg = await pagina()
        await pg.goto(BASE + "nuvi-anuncio.html"); await pg.wait_for_timeout(1200)
        lp = pg.frame_locator('iframe[title="Página do anúncio"]')
        await pg.screenshot(path="testes/telas/previa-anuncio.png")
        await lp.locator("#link-privacidade").click(); await pg.wait_for_timeout(500)
        await pg.click("#voltar"); await pg.wait_for_timeout(300)
        await lp.locator("#aceite").check(); await lp.locator("#comecar").click()
        for i in range(4):
            await pg.wait_for_timeout(450)
            if i == 3:
                await lp.locator("#respostas button").nth(0).wait_for()
                print("preço no anúncio é 14,90:", "R$ 14,90" in await lp.locator("body").inner_text())
            await lp.locator("#respostas button").nth(0).click()
        await pg.wait_for_timeout(600)
        print("anúncio aprovado:", await lp.locator("#zap").count() == 1)

        pg = await pagina()
        await pg.goto(BASE + "nuvi-sistema.html"); await pg.wait_for_timeout(1200)
        app = pg.frame_locator('iframe[title="Sisteminha"]')
        await pg.screenshot(path="testes/telas/previa-porta.png")
        await app.locator("#palavra").fill(ACESSO); await app.locator("#form-porta button").click()
        await app.locator("#nome").fill("Teste"); await app.locator("#seguir").click()
        await app.locator("#saldo").type("90000"); await app.locator("#seguir").click()
        await app.locator("#r-valor").type("200000"); await app.locator("#seguir").click(); await app.locator("#seguir").click()
        await app.locator("#gastei").wait_for()
        await pg.wait_for_timeout(900)
        await pg.screenshot(path="testes/telas/previa-app.png")
        print("palavra de jogadora entra no sisteminha: True")

        # no mesmo navegador: painel pelo atalho da prévia, dar Premium e voltar ao jogo
        await pg.locator("#atalho").click()
        porta = pg.frame_locator('iframe[title="Sisteminha"]')
        await porta.locator("#palavra").fill(PAINEL); await porta.locator("#form-porta button").click()
        adm = pg.frame_locator('iframe[title="Painel"]')
        await adm.locator('[data-vista="nuvis"]').click()
        botao = adm.locator("[data-presentear]").first
        await botao.click(); await botao.click(); await pg.wait_for_timeout(900)
        await pg.screenshot(path="testes/telas/previa-nuvis.png")
        print("painel lista o Nuvi e dá 1 mês:", "Premium até" in await adm.locator(".lista-nuvis").inner_text())
        await adm.locator("#sair").click()
        app = pg.frame_locator('iframe[title="Sisteminha"]')
        await app.locator(".fechar-premium").wait_for(timeout=20000)
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path="testes/telas/previa-premium.png")
        print("o jogo comemora o Premium: True")

        pg2 = await pagina()
        await pg2.goto(BASE + "nuvi-sistema.html"); await pg2.wait_for_timeout(900)
        porta = pg2.frame_locator('iframe[title="Sisteminha"]')
        await porta.locator("#palavra").fill(PAINEL); await porta.locator("#form-porta button").click()
        adm = pg2.frame_locator('iframe[title="Painel"]')
        await adm.locator("#f-cod").wait_for(timeout=6000)
        await pg2.wait_for_timeout(600)
        await pg2.screenshot(path="testes/telas/previa-painel.png")
        print("palavra do painel, na mesma porta, abre o painel: True")
        await adm.locator("#sair").click()
        await pg2.frame_locator('iframe[title="Sisteminha"]').locator("#palavra").wait_for(timeout=6000)
        print("sair do painel volta para a porta: True")
        print("ERROS:", erros or "nenhum")
        print("PEDIDOS EXTERNOS:", externos or "nenhum")
        await b.close()
asyncio.run(main())
