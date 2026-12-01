import asyncio
from playwright.async_api import async_playwright
BASE = "http://127.0.0.1:8765/"
T = "testes/telas/"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        erros = []
        for nome, vw, vh in [("cel", 390, 844), ("pc", 1280, 800), ("mini", 320, 640)]:
            ctx = await b.new_context(viewport={"width": vw, "height": vh}, locale="pt-BR", device_scale_factor=1 if nome != "cel" else 2)
            pg = await ctx.new_page()
            pg.on("pageerror", lambda e: erros.append("pageerror: " + str(e)))
            pg.on("console", lambda m: m.type == "error" and erros.append("console: " + m.text))
            pg.on("response", lambda r: r.status >= 400 and erros.append(f"{r.status} {r.url}"))
            await pg.goto(BASE); await pg.wait_for_timeout(600)
            await pg.screenshot(path=T + f"lp-{nome}.png")
            await pg.eval_on_selector("#exemplo", "(e)=>{e.value=700; e.dispatchEvent(new Event('input'))}")
            await pg.wait_for_timeout(900)
            await pg.screenshot(path=T + f"lp-{nome}-slide.png")
            await pg.click("#comecar"); 
            if nome == "cel":
                print("sem aceite:", await pg.inner_text("#erro-aceite"))
            await pg.check("#aceite"); await pg.click("#comecar"); await pg.wait_for_timeout(300)
            await pg.screenshot(path=T + f"lp-{nome}-p1.png")
            for i in range(4):
                await pg.wait_for_timeout(420); await pg.locator("#respostas button").nth(0).click()
            await pg.wait_for_timeout(700)
            await pg.screenshot(path=T + f"lp-{nome}-ok.png")
            if nome == "cel":
                print("zap:", await pg.get_attribute("#zap", "href"))
                await pg.reload(); await pg.check("#aceite"); await pg.click("#comecar")
                for i in [3, 0, 0, 0]:
                    await pg.wait_for_timeout(420); await pg.locator("#respostas button").nth(i).click()
                await pg.wait_for_timeout(400)
                await pg.screenshot(path=T + f"lp-{nome}-nao.png")
                recusa = await pg.inner_text("#passo-resultado")
                print("recusa:", recusa.replace("\n", " "))
                assert "perfil ideal" in recusa and await pg.locator("#de-novo").count() == 0
                await pg.reload(); await pg.wait_for_timeout(500)
                assert "perfil ideal" in await pg.inner_text("#passo-resultado") and await pg.locator("#comecar").is_hidden()
                print("recusa lembrada depois de recarregar: ok")
            print(nome, "largura", await pg.evaluate("document.documentElement.scrollWidth"))
            await ctx.close()
        print("ERROS:", sorted(set(erros)) if erros else "nenhum")
        await b.close()
asyncio.run(main())
