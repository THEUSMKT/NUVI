"""Testa as funções e permissões como o papel anon. Rode depois de testes/banco.sh."""
import json, subprocess, uuid, os
ENV = dict(os.environ, PGHOST="/tmp/pgnuvi", PGPORT="55432", PGUSER="postgres")
falhas = []

def sql(consulta, papel="anon", ip="10.0.0.1"):
    pre = "set role %s; set request.headers = '{\"x-forwarded-for\":\"%s\"}';" % (papel, ip) if papel else ""
    r = subprocess.run(["psql", "-d", "nuvi", "-qtAX", "-v", "ON_ERROR_STOP=1"], input=pre + consulta,
                       capture_output=True, text=True, env=ENV)
    return r.returncode, r.stdout.strip(), r.stderr.strip()

def chama(expr, **kw):
    c, out, err = sql("select %s;" % expr, **kw)
    if c: raise RuntimeError(err)
    return json.loads(out.splitlines()[-1])

def ok(cond, nome):
    print(("  ok   " if cond else "  FALHA ") + nome)
    if not cond: falhas.append(nome)

# anon não pode ler tabelas nem funções privadas
for alvo in ["select * from nuvi.config", "select * from nuvi.pessoas", "select * from nuvi.opinioes",
             "select nuvi.definir_palavras('abcd','abcdefghijklmnop')", "select nuvi.eh_admin('x')",
             "select nuvi.guardar('hash_admin','\"x\"')"]:
    c, out, err = sql(alvo + ";")
    ok(c != 0 and "permission denied" in err, "anon barrado: " + alvo[:45])

ok(chama("public.nuvi_entrar('errada')") == {"ok": False, "motivo": "errada"}, "palavra errada recusada")
a = chama("public.nuvi_entrar('  NUVEM ')"); ok(a["ok"] and len(a["token"]) == 64, "palavra certa entra (sem ligar p/ maiúsculas)")
b = chama("public.nuvi_entrar('nuvem')"); ok(b["token"] != a["token"], "cada pessoa recebe um token próprio")
s = chama("public.nuvi_sessao('%s')" % a["token"]); ok(s["ok"] and s["premium"] is False and s["premium_liberado"] is False, "sessão válida, sem premium")
ok(chama("public.nuvi_sessao('token-falso')")["ok"] is False, "token falso recusado")
ok(chama("public.nuvi_evento('%s','gasto_novo')" % a["token"])["ok"], "evento aceito")
ok(chama("public.nuvi_evento('%s','Valor R$ 10')" % a["token"])["ok"] is False, "evento com texto livre recusado (não vaza valores)")
ok(chama("public.nuvi_erro('%s','TypeError: x','app','Android')" % a["token"])["ok"], "erro registrado")
ok(chama("public.nuvi_opiniao('%s','queria lembrete',3)" % a["token"])["ok"], "opinião registrada")
v = str(uuid.uuid4())
for p in ["visitou", "comecou", "terminou", "aprovado", "whatsapp"]:
    chama("public.nuvi_funil('%s','%s')" % (v, p))
chama("public.nuvi_funil('%s','visitou')" % v)
ok(chama("public.nuvi_pedido('%s','{\"entrada\":\"salario\",\"preco\":\"sim\"}'::jsonb, true)" % v)["ok"], "questionário salvo")

# força bruta no admin: 5 erros e bloqueia, até com a palavra certa
res = [chama("public.nuvi_admin_entrar('chute-%d')" % i, ip="6.6.6.6")["motivo"] for i in range(5)]
ok(res == ["errada"] * 5, "5 chutes contados")
ok(chama("public.nuvi_admin_entrar('painel-de-teste-2026')", ip="6.6.6.6")["motivo"] == "espera", "6ª tentativa do mesmo IP bloqueada")
ad = chama("public.nuvi_admin_entrar('painel-de-teste-2026')", ip="10.0.0.9"); ok(ad["ok"], "admin entra de outro IP")
T = ad["token"]
for f in ["public.nuvi_admin_resumo('x')", "public.nuvi_admin_ajustar('x','{\"premium_liberado\":true}')",
          "public.nuvi_admin_codigos('x','premium',1,'')", "public.nuvi_admin_resumo('%s')" % a["token"]]:
    ok(chama(f) == {"ok": False, "motivo": "sessao"}, "sem sessão de admin: " + f[:44])

r = chama("public.nuvi_admin_resumo('%s', 14)" % T)
ok(r["ok"] and r["total_pessoas"] == 2 and r["hoje"]["pessoas"] == 2 and r["hoje"]["novas"] == 2, "resumo conta pessoas")
ok(len(r["por_dia"]) == 14, "14 dias na série")
ok(r["funil"]["visitou"] == 1 and r["funil"]["whatsapp"] == 1 and r["funil"]["entrou"] == 2, "funil")
ok(r["respostas"]["preco"]["sim"] == 1, "respostas agregadas")
ok(r["erros"][0]["mensagem"] == "TypeError: x" and r["opinioes"][0]["texto"] == "queria lembrete", "erros e opiniões")
ok(r["recursos"][0]["nome"] == "gasto_novo", "recursos usados")

ok(chama("public.nuvi_admin_ajustar('%s','{\"link_grupo\":\"javascript:alert(1)\"}')" % T)["motivo"] == "link", "link que não é https recusado")
ok(chama("public.nuvi_admin_ajustar('%s','{\"palavra_acesso\":\"chuva2026\",\"premium_liberado\":true,\"recado\":\"Oi!\",\"hash_admin\":\"x\"}')" % T)["ok"], "ajustes salvos")
ok(chama("public.nuvi_entrar('nuvem')")["ok"] is False and chama("public.nuvi_entrar('chuva2026')")["ok"], "palavra de acesso trocada pelo painel")
s = chama("public.nuvi_sessao('%s', false)" % a["token"]); ok(s["premium_liberado"] is True and s["recado"] == "Oi!", "premium liberado e recado chegam; quem já estava segue logado")
ok(chama("public.nuvi_admin_entrar('painel-de-teste-2026')", ip="10.0.0.9")["ok"], "campo hash_admin não pode ser sobrescrito")

cods = chama("public.nuvi_admin_codigos('%s','premium',2,'teste')" % T)["codigos"]
conv = chama("public.nuvi_admin_codigos('%s','convite',1,'maria')" % T)["codigos"][0]
ok(chama("public.nuvi_resgatar('%s','%s')" % (a["token"], conv))["ok"] is False, "convite não vale como premium")
ok(chama("public.nuvi_resgatar('%s','%s')" % (a["token"], cods[0].lower()))["ok"], "código premium vale (minúsculo também)")
ok(chama("public.nuvi_resgatar('%s','%s')" % (b["token"], cods[0]))["ok"] is False, "código premium só vale uma vez")
ok(chama("public.nuvi_sessao('%s', false)" % a["token"])["premium"] is True, "premium ativo na sessão")

# Premium é por mês: cada código soma um mês; vencido, deixa de valer
def meses_a_frente():
    return sql("select round(extract(epoch from premium_ate - now()) / 86400) from nuvi.pessoas where token_hash = nuvi.sha('%s');" % a["token"], papel=None)[1]
def mudar_fim(expr):
    sql("update nuvi.pessoas set premium_ate = %s where token_hash = nuvi.sha('%s');" % (expr, a["token"]), papel=None)
ok(28 <= int(meses_a_frente()) <= 31, "um código vale um mês (%s dias)" % meses_a_frente())
r2 = chama("public.nuvi_resgatar('%s','%s')" % (a["token"], cods[1])); ok(r2["ok"] and r2["premium_ate"], "segundo código aceito e informa a nova data")
ok(59 <= int(meses_a_frente()) <= 62, "renovar antes de vencer soma ao que resta (%s dias)" % meses_a_frente())
mudar_fim("now() - interval '2 days'")
s = chama("public.nuvi_sessao('%s', false)" % a["token"]); ok(s["premium"] is False and s["premium_ate"], "vencido deixa de ser Premium, e a data continua visível")
r = chama("public.nuvi_admin_resumo('%s', 14)" % T); ok(r["premium_total"] == 0 and r["premium_vencidos"] == 1, "painel conta o vencido")
cod3 = chama("public.nuvi_admin_codigos('%s','premium',1,'')" % T)["codigos"][0]
chama("public.nuvi_resgatar('%s','%s')" % (a["token"], cod3))
ok(28 <= int(meses_a_frente()) <= 31, "renovar depois de vencido conta um mês a partir de hoje")
mudar_fim("now() + interval '3 days'")
r = chama("public.nuvi_admin_resumo('%s', 14)" % T); ok(r["premium_total"] == 1 and r["premium_vencendo"] == 1, "painel conta quem vence nesta semana")
ok("checkout" not in r["ajustes"] and "checkout" not in chama("public.nuvi_sessao('%s', false)" % a["token"]), "não existe mais link de pagamento")
c1 = chama("public.nuvi_entrar('%s')" % conv); ok(c1["ok"], "convite individual entra")
ok(chama("public.nuvi_entrar('%s')" % conv)["ok"] is False, "convite só vale uma vez")
ok(chama("public.nuvi_apagar('%s')" % b["token"])["ok"] and chama("public.nuvi_sessao('%s')" % b["token"])["ok"] is False, "pessoa apaga o próprio registro")


# ninguém de fora consegue travar a entrada dos outros
for i in range(40):                                   # 40 IPs diferentes, 10 erros cada = 400 erros
    sql("".join("select public.nuvi_entrar('chute-%d-%d');" % (i, j) for j in range(10)), ip="20.0.0.%d" % i)
ok(chama("public.nuvi_entrar('chuva2026')", ip="30.0.0.1")["ok"], "400 erros de outros IPs não travam quem sabe a palavra")
ok(chama("public.nuvi_entrar('chuva2026')", ip="20.0.0.1")["motivo"] == "espera", "o IP que errou 10 vezes espera")
conv2 = chama("public.nuvi_admin_codigos('%s','convite',2,'')" % T)["codigos"]
ok(chama("public.nuvi_entrar('%s')" % conv2[0], ip="20.0.0.1")["ok"], "convite válido entra até de um IP bloqueado")
for i in range(8):
    sql("".join("select public.nuvi_admin_entrar('x%d');" % j for j in range(5)), ip="40.0.0.%d" % i)
ok(chama("public.nuvi_admin_entrar('painel-de-teste-2026')", ip="10.0.0.9")["ok"], "erros de estranhos não trancam o dono fora do painel")

# nomes que só o banco escreve
for nome in ["virou_premium", "abriu", "entrou", "constructor", "__proto__"]:
    ok(chama("public.nuvi_evento('%s','%s')" % (a["token"], nome))["ok"] is False, "evento reservado recusado: " + nome)
ok(chama("public.nuvi_evento('%s','configurou')" % a["token"])["ok"], "configurou continua valendo")

# trocar de aba não conta como interação
antes = chama("public.nuvi_admin_resumo('%s', 14)" % T)["hoje"]["acoes"]
chama("public.nuvi_evento('%s','viu_contas')" % a["token"])
depois = chama("public.nuvi_admin_resumo('%s', 14)" % T)
ok(depois["hoje"]["acoes"] == antes, "viu_* fora da contagem de ações")
ok(any(x["nome"] == "viu_contas" for x in depois["recursos"]), "viu_* ainda aparece em recursos")

# ajustes: ou salva tudo, ou nada
r = chama("public.nuvi_admin_ajustar('%s','{\"preco\":\"9,99\",\"palavra_acesso\":\"outra-coisa\",\"link_grupo\":\"http://x\"}')" % T)
ok(r["motivo"] == "link", "ajuste com link ruim recusado")
ok(chama("public.nuvi_sessao('%s', false)" % a["token"])["preco"] == "14,99", "preço não mudou pela metade")
ok(chama("public.nuvi_entrar('chuva2026')", ip="30.0.0.2")["ok"], "palavra não mudou pela metade")
ok(chama("public.nuvi_admin_ajustar('%s','{\"preco\":\"R$ 9\"}')" % T)["motivo"] == "preco", "preço em formato errado recusado")

# limites contra enxurrada
res = [chama("public.nuvi_erro('', 'e%d','app','x')" % i, ip="50.0.0.1")["ok"] for i in range(35)]
ok(res.count(True) == 30, "no máximo 30 erros por hora do mesmo IP")
linhas = lambda: int(sql("select count(*) from nuvi.funil;", papel=None)[1])
antes = linhas()
sql("".join("select public.nuvi_funil(gen_random_uuid(),'visitou');" for _ in range(320)), ip="50.0.0.2")
ok(linhas() - antes == 300, "funil limitado a 300 por hora do mesmo IP")
ent = [chama("public.nuvi_entrar('chuva2026')", ip="60.0.0.1")["ok"] for _ in range(62)]
ok(ent.count(True) == 60, "no máximo 60 entradas por palavra por hora do mesmo IP")

# apagar leva junto as respostas do questionário deste navegador
d_ = chama("public.nuvi_entrar('chuva2026')", ip="61.0.0.1")
chama("public.nuvi_apagar('%s','%s')" % (d_["token"], v))
c, out, err = sql("select (select count(*) from nuvi.funil where visitante='%s') + (select count(*) from nuvi.pedidos where visitante='%s');" % (v, v), papel=None)
ok(out == "0", "apagar remove funil e questionário do visitante")
c, out, err = sql("select count(*) from information_schema.columns where table_schema='nuvi' and table_name='codigos' and column_name='usado_por';", papel=None)
ok(out == "0", "código não fica ligado à pessoa")

# registros antigos são limpos
sql("insert into nuvi.eventos (pessoa, nome, criado_em) select id, 'gasto_novo', now() - interval '200 days' from nuvi.pessoas limit 3;", papel=None)
chama("public.nuvi_admin_resumo('%s', 30)" % T)
c, out, err = sql("select count(*) from nuvi.eventos where criado_em < now() - interval '120 days';", papel=None)
ok(out == "0", "eventos com mais de 120 dias apagados")

print("\n%d falha(s)" % len(falhas))
raise SystemExit(1 if falhas else 0)
