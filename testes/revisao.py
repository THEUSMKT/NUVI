"""Confere no navegador as correções vindas da revisão. Usa o site de demonstração em :8765."""
import asyncio, json, datetime as dt
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8765/app/"
T = "testes/telas/"
falhas, erros = [], []


def ok(c, n):
    print(("  ok    " if c else "  FALHA ") + n)
    if not c:
        falhas.append(n)


HOJE = dt.datetime.now(dt.timezone(dt.timedelta(hours=-3))).date()
d = lambda n: (HOJE + dt.timedelta(days=n)).isoformat()


def estado(**extra):
    e = {"v": 1, "nome": "Carla", "criadoEm": d(-10), "saldo": 100000, "gastos": [], "metas": [], "dividas": [],
         "rendas": [{"id": "r", "nome": "Salário", "freq": "mensal", "valor": 250000, "dia": (HOJE + dt.timedelta(days=12)).day, "dia2": 20, "semana": 5, "resolvidas": []}],
         "contas": [{"id": "luz", "nome": "Luz", "valor": 15000, "tipo": "unica", "inicio": d(-2), "dia": 1, "total": 0, "jaPagas": 0, "pagas": []},
                    {"id": "net", "nome": "Internet", "valor": 10000, "tipo": "unica", "inicio": d(3), "dia": 1, "total": 0, "jaPagas": 0, "pagas": []}],
         "diasVistos": [], "tema": "", "vistos": {}, "configurado": True}
    e.update(extra)
    return e


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, locale="pt-BR", timezone_id="America/Sao_Paulo", has_touch=True)
        pg = await ctx.new_page()
        pg.on("pageerror", lambda e: erros.append(str(e)))
        await pg.goto(BASE)
        await pg.fill("#palavra", "nuvem")
        await pg.click("#form-porta button")
        await pg.wait_for_timeout(1400)

        async def com(e):
            await pg.evaluate("e => localStorage.setItem('nuvi_dados', JSON.stringify(e))", e)
            await pg.goto(BASE)
            await pg.wait_for_timeout(500)

        ler = lambda: pg.evaluate("JSON.parse(localStorage.getItem('nuvi_dados'))")

        # corrigir saldo marcando conta já paga: não desconta de novo
        await com(estado())
        await pg.click("#saldo")
        await pg.fill("#s-v", "")
        await pg.type("#s-v", "70000")
        await pg.check('[data-ja-conta="0"]')
        await pg.screenshot(path=T + "rev-saldo.png")
        await pg.click("#s-ok")
        await pg.wait_for_timeout(200)
        e = await ler()
        ok(e["saldo"] == 70000 and e["contas"][0]["pagas"] == [d(-2)], "corrigir saldo marca a conta sem descontar duas vezes")

        # marcar como paga e depois dizer que já estava no saldo
        await com(estado())
        await pg.locator('[data-pagar^="luz|"]').click()
        await pg.wait_for_timeout(800)
        await pg.screenshot(path=T + "rev-aviso.png")
        await pg.click(".aviso button:has-text('Já estava no saldo')")
        await pg.wait_for_timeout(200)
        e = await ler()
        ok(e["saldo"] == 100000 and len(e["contas"][0]["pagas"]) == 1, "'Já estava no saldo' mantém paga sem descontar")

        # saldo negativo
        await com(estado(saldo=-5000))
        await pg.click("#saldo")
        ok(await pg.is_checked("#s-neg") and "50,00" in await pg.input_value("#s-v"), "saldo negativo aparece como negativo")
        await pg.press("#s-v", "Enter")
        await pg.wait_for_timeout(300)
        ok((await ler())["saldo"] == -5000 and await pg.locator(".fundo-folha").count() == 0, "Enter salva e o negativo continua negativo")

        # salário de hoje: ainda não caiu -> agora caiu -> já estava no saldo
        sal = estado(contas=[])
        sal["rendas"][0]["dia"] = HOJE.day
        await com(sal)
        antes = await pg.inner_text("#valor")
        await pg.click("#nao-caiu")
        await pg.wait_for_timeout(800)
        depois = await pg.inner_text("#valor")
        ok(antes != depois and "Sem contar" in await pg.inner_text("#explica"), "'Ainda não' tira o salário da conta de hoje (%s -> %s)" % (antes, depois))
        await pg.click("#agora-caiu")
        await pg.click("#rec-ja")
        await pg.wait_for_timeout(300)
        e = await ler()
        ok(e["saldo"] == 100000 and e["rendas"][0]["resolvidas"] == [HOJE.isoformat()], "'Meu saldo já tem' confirma sem somar")

        # botão voltar fecha a janela
        await com(estado())
        await pg.click("#comprar")
        await pg.go_back()
        await pg.wait_for_timeout(300)
        ok(await pg.locator(".fundo-folha").count() == 0 and "/app/" in pg.url and await pg.locator("#palco").count() == 1, "voltar fecha a janela e fica no app")
        await pg.click("#comprar")
        await pg.click(".janela .fechar")
        await pg.wait_for_timeout(300)
        ok(not await pg.evaluate("!!(history.state && history.state.nuviFolha)"), "fechar no X não deixa 'voltar' sobrando")
        await pg.click("#gastei")
        await pg.click(".janela .fechar")
        await pg.click("#gastei")
        await pg.wait_for_timeout(300)
        ok(await pg.locator(".fundo-folha").count() == 1, "fechar e abrir rápido não derruba a janela nova")
        await pg.click(".janela .fechar")
        await pg.wait_for_timeout(200)

        # editar parcelada depois de pagar no app
        parc = {"id": "tv", "nome": "TV", "valor": 10000, "tipo": "parcelada", "inicio": d(2), "dia": (HOJE + dt.timedelta(days=2)).day, "total": 10, "jaPagas": 3, "pagas": []}
        await com(estado(contas=[parc]))
        await pg.locator('[data-pagar^="tv|"]').first.click()
        await pg.wait_for_timeout(700)
        await pg.click('[data-aba="contas"]')
        await pg.click('[data-editar="tv"]')
        ok(await pg.input_value("#c-ja") == "4", "formulário mostra as parcelas pagas no app")
        proximo = await pg.input_value("#c-data")
        ok(proximo > d(2), "vencimento mostrado é o próximo em aberto")
        await pg.click("#form-conta button[type=submit]")
        await pg.wait_for_timeout(300)
        c = (await ler())["contas"][0]
        ok(c["jaPagas"] == 4 and c["pagas"] == [] and c["inicio"] == proximo, "salvar não conta a parcela duas vezes")

        # cópia estragada não trava e pede confirmação
        ruim = estado()
        ruim["rendas"][0].update(freq="semanal", semana=-3)
        ruim["contas"] = [{"id": "x", "nome": "y", "valor": -5, "tipo": "parcelada", "inicio": "2026-99-99", "dia": 400, "total": 0, "jaPagas": 9, "pagas": ["zzz"]}]
        await com(estado())
        await pg.click('[data-aba="mais"]')
        await pg.click("#x-dados")
        await pg.click("summary:has-text('Restaurar')")
        await pg.fill("#rs", json.dumps(ruim))
        await pg.click("#rs-ok")
        ok("substitui" in await pg.inner_text("#rs-e") and (await ler())["contas"][0]["id"] == "luz", "restaurar pede confirmação antes de trocar")
        await pg.click("#rs-ok")
        await pg.wait_for_timeout(500)
        e = await ler()
        ok(e["rendas"][0]["semana"] == 5 and e["contas"][0]["tipo"] == "unica" and e["contas"][0]["valor"] == 0, "dados estragados são consertados")
        ok(await pg.evaluate("1 + 1") == 2 and await pg.locator("#valor").count() == 1, "app continua respondendo")

        # apagar sem internet não finge
        await com(estado())
        await pg.evaluate("() => { window.Nuvi.api.apagar = () => Promise.reject(new Error('offline')); }")
        await pg.click('[data-aba="mais"]')
        await pg.click("#x-dados")
        await pg.click("summary:has-text('Apagar tudo')")
        await pg.click("#apagar-tudo")
        await pg.wait_for_timeout(300)
        ok("Sem conexão" in await pg.inner_text("#ap-e") and (await ler()) is not None, "sem internet, avisa e não apaga calado")

        # lembrete de cópia
        await com(estado(diasVistos=[d(-i) for i in range(6, 0, -1)]))
        ok(await pg.locator("#copia-ja").count() == 1, "depois de alguns dias, pede uma cópia")
        await pg.click("#copia-depois")
        ok(await pg.locator("#copia-ja").count() == 0, "e 'Depois' esconde")

        # telas pequenas: botão de anotar visível sem rolar
        for w, h in [(360, 640), (375, 548), (320, 568), (390, 844)]:
            await pg.set_viewport_size({"width": w, "height": h})
            await com(estado())
            await pg.click("#gastei")
            await pg.wait_for_timeout(450)
            await pg.click('[data-t="5"]')
            caixa = await pg.locator("#anotar").bounding_box()
            visivel = caixa and caixa["y"] >= 0 and caixa["y"] + caixa["height"] <= h
            em_cima = await pg.evaluate("() => { const b = document.querySelector('#anotar').getBoundingClientRect(); const el = document.elementFromPoint(b.x + b.width/2, b.y + b.height/2); return !!el.closest('#anotar'); }")
            ok(visivel and em_cima, "'Anotar gasto' à vista em %dx%d" % (w, h))
            await pg.screenshot(path=T + "rev-gastei-%dx%d.png" % (w, h))

        await b.close()
    print("ERROS DE PÁGINA:", erros or "nenhum")
    print("\n%d falha(s)" % len(falhas))
    raise SystemExit(1 if falhas or erros else 0)


asyncio.run(main())
