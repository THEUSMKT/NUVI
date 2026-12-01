import sys, asyncio
from playwright.async_api import async_playwright
BASE = "http://127.0.0.1:8765/"
T = "testes/telas/"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="pt-BR", timezone_id="America/Sao_Paulo", has_touch=True)
        pg = await ctx.new_page()
        erros = []
        pg.on("pageerror", lambda e: erros.append("pageerror: " + str(e)))
        pg.on("console", lambda m: m.type == "error" and erros.append("console: " + m.text))
        await pg.goto(BASE); await pg.wait_for_timeout(700)
        await pg.screenshot(path=T + "landing.png", full_page=True)
        await pg.goto(BASE + "app/"); await pg.wait_for_timeout(500)
        await pg.screenshot(path=T + "porta.png")
        await pg.fill("#palavra", "errada"); await pg.click("#form-porta button"); await pg.wait_for_timeout(400)
        print("porta errada:", await pg.inner_text("#erro-porta"))
        await pg.fill("#palavra", "nuvem"); await pg.click("#form-porta button"); await pg.wait_for_timeout(1400)
        await pg.screenshot(path=T + "boas1.png")
        await pg.fill("#nome", "Carla"); await pg.click("#seguir"); await pg.wait_for_timeout(200)
        await pg.type("#saldo", "184000"); await pg.click("#seguir"); await pg.wait_for_timeout(200)
        await pg.type("#r-valor", "260000"); await pg.fill("#r-dia", "5")
        await pg.screenshot(path=T + "boas3.png")
        await pg.click("#seguir"); await pg.wait_for_timeout(200)
        for nome, valor in [("Aluguel", "85000"), ("Luz", "16500")]:
            await pg.click(f'[data-nova="{nome}"]'); await pg.type("#c-valor", valor); await pg.click("#form-conta button[type=submit]"); await pg.wait_for_timeout(250)
        await pg.screenshot(path=T + "boas4.png")
        await pg.click("#seguir"); await pg.wait_for_timeout(1200)
        await pg.screenshot(path=T + "hoje.png")
        await pg.screenshot(path=T + "hoje-cheia.png", full_page=True)
        # arrasta o gráfico
        box = await pg.locator("#grafico").bounding_box()
        await pg.mouse.move(box["x"] + 30, box["y"] + 60); await pg.mouse.down(); await pg.mouse.move(box["x"] + box["width"] * .6, box["y"] + 60, steps=8); await pg.mouse.up()
        await pg.screenshot(path=T + "arrasto.png")
        await pg.wait_for_timeout(2600)
        await pg.click("#gastei"); await pg.wait_for_timeout(300)
        for t in ["4", "5", "9", "0"]:
            await pg.click(f'[data-t="{t}"]')
        await pg.screenshot(path=T + "gastei.png")
        await pg.click("#anotar"); await pg.wait_for_timeout(900)
        await pg.screenshot(path=T + "depois-gasto.png")
        await pg.click("#comprar"); await pg.wait_for_timeout(200); await pg.type("#p-v", "250000"); await pg.click("#p-ver"); await pg.wait_for_timeout(500)
        await pg.screenshot(path=T + "comprar.png")
        await pg.click(".janela .fechar")
        for aba in ["contas", "guardar", "mais"]:
            await pg.click(f'[data-aba="{aba}"]'); await pg.wait_for_timeout(500)
            await pg.screenshot(path=T + aba + ".png", full_page=True)
        await pg.click('[data-aba="guardar"]'); await pg.click("#nova-meta"); await pg.fill("#m-nome", "Emergência"); await pg.type("#m-alvo", "100000"); await pg.click("#m-ok"); await pg.wait_for_timeout(300)
        await pg.click("[data-por]"); await pg.type("#mv", "35000"); await pg.click("#mv-ok"); await pg.wait_for_timeout(700)
        await pg.screenshot(path=T + "guardar2.png")
        await pg.click('[data-aba="hoje"]'); await pg.wait_for_timeout(300)
        await pg.click("[data-pagar]"); await pg.wait_for_timeout(900)
        await pg.screenshot(path=T + "paga.png")
        await pg.reload(); await pg.wait_for_timeout(900)
        await pg.screenshot(path=T + "recarregou.png")
        sw = await pg.evaluate("document.documentElement.scrollWidth")
        print("largura rolável:", sw)
        # desktop
        await pg.set_viewport_size({"width": 1280, "height": 850}); await pg.wait_for_timeout(600)
        await pg.screenshot(path=T + "desktop-hoje.png")
        print("ERROS:", erros if erros else "nenhum")
        await b.close()
asyncio.run(main())
