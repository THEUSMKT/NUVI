"""Fluxo completo com o banco de verdade (local): anúncio -> painel -> convite -> app -> premium -> exclusão.
Antes: ./testes/banco.sh && python3 testes/ponte.py"""
import asyncio, os, subprocess, sys
from playwright.async_api import async_playwright
BASE = "http://127.0.0.1:8766/"
T = "testes/telas/"
falhas, erros = [], []
def psql(sql):
    env = dict(os.environ, PGHOST="/tmp/pgnuvi", PGPORT="55432", PGUSER="postgres")
    subprocess.run(["psql", "-d", "nuvi", "-qtAX", "-v", "ON_ERROR_STOP=1", "-c", sql], check=True, env=env, capture_output=True)
def ok(c, n):
    print(("  ok    " if c else "  FALHA ") + n)
    if not c: falhas.append(n)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        async def pagina(nome, w=390, h=844):
            ctx = await b.new_context(viewport={"width": w, "height": h}, locale="pt-BR", timezone_id="America/Sao_Paulo")
            await ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin="http://127.0.0.1:8766")
            pg = await ctx.new_page()
            pg.on("pageerror", lambda e: erros.append(nome + ": " + str(e)))
            pg.on("response", lambda r: r.status >= 400 and erros.append(f"{nome}: {r.status} {r.url}"))
            return pg

        lp = await pagina("anuncio")
        await lp.goto(BASE); await lp.check("#aceite"); await lp.click("#comecar")
        for i in range(4):
            await lp.wait_for_timeout(420); await lp.locator("#respostas button").nth(0).click()
        await lp.wait_for_timeout(500)
        await lp.evaluate("document.querySelector('#zap').addEventListener('click', e => e.preventDefault())")
        await lp.click("#zap"); await lp.wait_for_timeout(500)
        ok(await lp.locator("#faixa-demo").is_hidden(), "com banco ligado, não mostra faixa de demonstração")

        adm = await pagina("painel", 1280, 900)
        await adm.goto(BASE + "admin/"); await adm.fill("#p", "errada-mesmo"); await adm.click("#f button"); await adm.wait_for_timeout(500)
        ok("incorreta" in await adm.inner_text("#e"), "painel recusa palavra errada")
        await adm.fill("#p", "painel-de-teste-2026"); await adm.click("#f button"); await adm.wait_for_selector("#f-cod")
        await adm.click("#f-cod button"); await adm.wait_for_selector("[data-msg]"); await adm.click("[data-msg]"); await adm.wait_for_timeout(300)
        msg = await adm.evaluate("navigator.clipboard.readText()")
        convite = msg.split("#convite=")[1].split()[0]
        ok(convite.startswith("NUVI-"), "convite gerado: " + convite)

        app = await pagina("app")
        await app.goto(BASE + "app/#convite=" + convite); await app.click("#form-porta button"); await app.wait_for_selector("#nome", timeout=5000)
        await app.fill("#nome", "Bia"); await app.click("#seguir"); await app.type("#saldo", "120000"); await app.click("#seguir")
        await app.type("#r-valor", "250000"); await app.click("#seguir"); await app.click("#seguir"); await app.wait_for_selector("#gastei")
        await app.click("#gastei"); await app.click('[data-t="7"]'); await app.click('[data-t="00"]'); await app.click("#anotar"); await app.wait_for_timeout(300)
        await app.click("#comprar"); await app.type("#p-v", "5000"); await app.click("#p-ver"); await app.click(".janela .fechar")
        await app.click('[data-aba="mais"]'); await app.click("#x-opiniao"); await app.click('[data-nota="2"]'); await app.fill("#op", "Quero aviso antes de vencer"); await app.click("#op-ok"); await app.wait_for_timeout(600)
        await app.evaluate("setTimeout(() => { throw new Error('falha de teste proposital') })"); await app.wait_for_timeout(600)

        outro = await pagina("intruso")
        await outro.goto(BASE + "app/#convite=" + convite); await outro.click("#form-porta button"); await outro.wait_for_timeout(700)
        ok(await outro.locator("#erro-porta").inner_text() != "", "convite usado não abre de novo")
        await outro.fill("#palavra", "nuvem"); await outro.click("#form-porta button"); await outro.wait_for_selector("#nome", timeout=5000)
        ok(await outro.input_value("#nome") == "", "outra pessoa começa vazia, sem ver nada da primeira")

        await adm.click("#atualizar"); await adm.wait_for_timeout(900)
        texto = await adm.inner_text("main")
        ok("Quero aviso antes de vencer" in texto, "painel mostra a opinião")
        ok("falha de teste proposital" in texto, "painel mostra o erro")
        ok("Anotou um gasto" in texto and "Usou Posso comprar?" in texto, "painel mostra o uso")
        ok("Chamou no WhatsApp" in texto, "painel mostra o funil")
        r = await adm.evaluate("window.Nuvi.api.adminResumo(sessionStorage.getItem('nuvi_admin'), 14)")
        print("  funil:", r["funil"], "| hoje:", r["hoje"], "| ajustes:", r["ajustes"])
        ok(r["funil"]["whatsapp"] == 1 and r["total_pessoas"] == 2, "contagens batem")
        ok("1.200" not in str(r) and "250000" not in str(r), "nenhum valor da pessoa chegou ao servidor")

        await adm.click("#liga-premium"); await adm.click("#liga-premium"); await adm.wait_for_timeout(800)
        await adm.fill("#a-recado", "Oi, turma!"); await adm.fill("#a-grupo", "https://chat.whatsapp.com/EXEMPLO"); await adm.click("#f-aj button[type=submit]"); await adm.wait_for_timeout(800)
        await adm.select_option("#c-tipo", "premium"); await adm.click("#f-cod button"); await adm.wait_for_timeout(800)
        codigo = await adm.locator("[data-cod]").first.get_attribute("data-cod")
        await adm.screenshot(path=T + "banco-painel.png", full_page=True)

        await app.reload(); await app.wait_for_timeout(1200)
        ok("Oi, turma!" in await app.inner_text("#folha"), "app recebe o recado")
        ok("Premium disponível" in await app.inner_text("#folha"), "app avisa que o Premium abriu")
        await app.click('[data-aba="mais"]'); await app.click("#x-premium"); await app.fill("#cod", "NUVI-AAAA-BBBB"); await app.click("#cod-ok"); await app.wait_for_timeout(700)
        ok("não reconhecido" in await app.inner_text("#cod-e"), "código falso recusado")
        zap = await app.get_attribute("#q-premium", "href")
        ok("5551981947979" in zap and "premium" in zap.lower(), "Quero o Premium leva ao WhatsApp com a mensagem pronta")
        ok("por mês" in await app.inner_text(".janela"), "a oferta diz que o preço é por mês")
        await app.fill("#cod", codigo); await app.click("#cod-ok"); await app.wait_for_timeout(900)
        ok("Premium ativo" in await app.inner_text("#folha") and "Vale até" in await app.inner_text("#folha"), "código Premium libera e mostra até quando vale")
        await app.reload(); await app.wait_for_timeout(900); await app.click('[data-aba="mais"]')
        ok("Premium ativo" in await app.inner_text("#folha"), "Premium continua depois de recarregar")

        # o mês acaba: o app volta ao normal e convida a renovar, sem apagar nada
        de_quem = "(select pessoa from nuvi.eventos where nome = 'virou_premium' limit 1)"
        psql("update nuvi.pessoas set premium_ate = now() - interval '1 day' where id = " + de_quem)
        await app.reload(); await app.wait_for_timeout(1200)
        ok("Premium venceu" in await app.inner_text("#folha"), "depois do vencimento, avisa na tela Hoje")
        await app.click("#renovar")
        ok("renovar" in (await app.get_attribute("#q-premium", "href")).lower(), "renovar leva ao WhatsApp com a mensagem de renovação")
        await app.click(".janela .fechar")
        await adm.select_option("#c-tipo", "premium"); await adm.click("#f-cod button"); await adm.wait_for_timeout(800)
        outro_codigo = await adm.locator("[data-cod]").first.get_attribute("data-cod")
        await app.click("#renovar"); await app.fill("#cod", outro_codigo); await app.click("#cod-ok"); await app.wait_for_timeout(900)
        await app.click('[data-aba="mais"]')
        ok("Premium ativo" in await app.inner_text("#folha"), "novo código reativa o Premium")

        await adm.fill("#a-palavra", "TempoBom"); await adm.click("#f-aj button[type=submit]"); await adm.wait_for_timeout(900)
        novo = await pagina("novo")
        await novo.goto(BASE + "app/"); await novo.fill("#palavra", "tempobom"); await novo.click("#form-porta button")
        await novo.wait_for_selector("#nome", timeout=5000); ok(True, "palavra trocada no painel vale na hora")

        await app.click("#x-dados"); await app.click("summary:has-text('Apagar tudo')"); await app.click("#apagar-tudo"); await app.wait_for_timeout(900)
        ok(await app.locator("#palavra").count() == 1, "apagar tudo volta para a porta")
        await adm.click("#atualizar"); await adm.wait_for_timeout(900)
        r2 = await adm.evaluate("window.Nuvi.api.adminResumo(sessionStorage.getItem('nuvi_admin'), 14)")
        ok(r2["total_pessoas"] == 2 and "Quero aviso" not in str(r2["opinioes"]), "registro da pessoa foi apagado do servidor")

        await adm.click("#sair"); await adm.wait_for_timeout(700)
        ok(await adm.locator("#p").count() == 1, "sair do painel")
        await b.close()
    esperados = [e for e in erros if "falha de teste proposital" not in e]
    print("ERROS DE PÁGINA:", esperados or "nenhum")
    print(f"\n{len(falhas)} falha(s)")

asyncio.run(main())
