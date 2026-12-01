"""Testa as funções e permissões como o papel anon. Rode depois de testes/banco.sh."""
import json, subprocess, uuid, os, re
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
             "select nuvi.guardar('hash_admin','\"x\"')", "select nuvi.novo_codigo()"]:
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
ok(chama("public.nuvi_sessao('%s', false)" % a["token"])["preco"] == "14,90", "preço não mudou pela metade")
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

# ---------- medalhas, perfil do Nuvi e comunidade ----------
print("\nmedalhas e comunidade")
for alvo in ["select * from nuvi.perfis", "select * from nuvi.medalhas", "select * from nuvi.habitos", "select * from nuvi.apelidos_barrados",
             "select nuvi.premiar(gen_random_uuid())", "select nuvi.contar(gen_random_uuid(),'registro',99)", "insert into nuvi.medalhas values (gen_random_uuid(),'seq_30')"]:
    c, out, err = sql(alvo + ";")
    ok(c != 0 and "permission denied" in err, "anon barrado: " + alvo[:52])

p1 = chama("public.nuvi_entrar('chuva2026')", ip="70.0.0.1")["token"]
p2 = chama("public.nuvi_entrar('chuva2026')", ip="70.0.0.2")["token"]
p3 = chama("public.nuvi_entrar('chuva2026')", ip="70.0.0.3")["token"]
s1 = chama("public.nuvi_sessao('%s')" % p1)
ok(s1["conquistas"]["dias"] == 1 and s1["conquistas"]["sequencia"] == 1 and s1["perfil"] is None, "abrir o app conta o primeiro dia")
r = chama("public.nuvi_evento('%s','configurou')" % p1)
ok(r["ok"] and r["novas"] == ["primeiro_ceu"], "montar a previsão dá a medalha Primeiro céu")
ok(chama("public.nuvi_evento('%s','configurou')" % p1)["novas"] == [], "a mesma medalha não vem duas vezes")
novas = [chama("public.nuvi_evento('%s','gasto_novo')" % p1)["novas"] for _ in range(50)]
ok(novas[0] == ["registro_1"] and all(n == [] for n in novas[1:]), "primeiro registro dá medalha")
s1 = chama("public.nuvi_sessao('%s', false)" % p1)
ok(s1["conquistas"]["contagens"]["registro"] == 5, "no máximo 5 registros contam por dia (50 anotados, contou %s)" % s1["conquistas"]["contagens"]["registro"])
ok("50" not in json.dumps(s1["conquistas"]) and "valor" not in json.dumps(s1), "conquistas não guardam valores")

def dia_anterior(token, dias=1):
    sql("update nuvi.habitos set ultimo_dia = ultimo_dia - %d, hoje = '{}' where pessoa = nuvi.pessoa_do_token('%s');" % (dias, token), papel=None)
for _ in range(2):
    dia_anterior(p1)
    s1 = chama("public.nuvi_sessao('%s')" % p1)
ok(s1["conquistas"]["sequencia"] == 3 and "seq_3" in s1["novas"], "três dias seguidos dão a medalha (sequência %s)" % s1["conquistas"]["sequencia"])
dia_anterior(p1, 5)
s1 = chama("public.nuvi_sessao('%s')" % p1)
ok(s1["conquistas"]["sequencia"] == 1 and s1["conquistas"]["melhor_sequencia"] == 3 and any(m["id"] == "seq_3" for m in s1["conquistas"]["medalhas"]),
   "pular dias recomeça a sequência sem tirar medalha nem a melhor marca")
for ev in ["conta_em_dia", "meta_nova", "guardou", "meta_atingida", "posso_comprar", "backup", "sem_gasto"]:
    chama("public.nuvi_evento('%s','%s')" % (p1, ev))
meds = {m["id"] for m in chama("public.nuvi_sessao('%s', false)" % p1)["conquistas"]["medalhas"]}
ok({"conta_1", "guarda_chuva", "meta_cheia", "copia"} <= meds and "pingo_5" not in meds, "hábitos dão medalhas; as de vários dias esperam (%d medalhas)" % len(meds))

# opt-in: sem nome, ninguém vê e a pessoa também não vê os outros
ok(chama("public.nuvi_ceu('%s')" % p2)["motivo"] == "sem_perfil", "sem dar nome ao Nuvi, não entra no céu da comunidade")
ok(chama("public.nuvi_ceu('token-falso')")["motivo"] == "sessao", "token falso não vê a comunidade")
ruins = {"ab": "tamanho", "Nuvi do @joao": "caracteres", "Zap 51 9819 4797": "numero", "nuvem.com.br": "link", "www nuvem": "link",
         "Porra Nuvem": "proibido", "P0rr4": "proibido", "Nuvi Oficial": "reservado", "Admin": "reservado", "123": "letras", "<b>oi</b>": "caracteres"}
for nome, motivo in ruins.items():
    r = chama("public.nuvi_perfil_salvar('%s', $$%s$$, '{}')" % (p1, nome))
    ok(r["ok"] is False and r["motivo"] == motivo, "apelido recusado (%s): %r -> %s" % (motivo, nome, r.get("motivo")))
r = chama("""public.nuvi_perfil_salvar('%s', '  Nuvem   Rosa ', '{"enfeite":"coroa","brilho":"galaxia","medalha":"seq_3","x":"<script>"}')""" % p1)
ok(r["ok"] and r["perfil"]["apelido"] == "Nuvem Rosa", "apelido salvo sem espaços sobrando")
ok(r["perfil"]["visual"] == {"enfeite": "", "brilho": "classico", "medalha": "seq_3", "efeito": ""}, "só vale a aparência desbloqueada: %s" % r["perfil"]["visual"])
ok(chama("public.nuvi_perfil_salvar('%s', 'nuvem rósa', '{}')" % p2)["motivo"] == "em_uso", "apelido é único (sem ligar para maiúsculas, acentos e espaços)")
ok(chama("public.nuvi_perfil_salvar('%s', 'Garoa', '{}')" % p2)["ok"], "outra pessoa escolhe outro nome")
ceu = chama("public.nuvi_ceu('%s')" % p2)
ok(ceu["ok"] and ceu["total"] == 2 and ceu["minha_posicao"] == 2, "ranking por medalhas, só com pessoas, e a posição da pessoa")
item = ceu["itens"][0]
ok(set(item) == {"apelido", "visual", "medalhas", "sequencia", "n", "pos", "eu", "fundador"} and item["apelido"] == "Nuvem Rosa" and item["eu"] is False,
   "o público vê só apelido, aparência, medalhas, sequência e posição: %s" % sorted(item))
ok(item["sequencia"] == 1 and item["fundador"] is None, "a sequência de dias seguidos aparece")
texto = json.dumps(ceu["itens"])
ok(not any(x in texto for x in ["dias", "contagens", "registro\"", "ganha_em", "id_publico", "pessoa", "token", "2026-", "nome"]), "nada de datas, contagens, ids, tokens ou nomes de pessoas na comunidade")
ok(chama("public.nuvi_ceu('%s')" % p3)["motivo"] == "sem_perfil", "quem não entrou continua fora (e invisível)")

# moderação: só o painel
lista = chama("public.nuvi_admin_nuvis('%s', 1, 'nuvem rosa')" % T)
ok(lista["ok"] and lista["total"] == 1 and "token" not in json.dumps(lista), "painel acha o Nuvi pelo nome, sem nada do acesso da pessoa")
rosa = lista["itens"][0]["id"]
ok(chama("public.nuvi_admin_moderar('%s','%s','ocultar')" % (p1, rosa))["motivo"] == "sessao", "pessoa comum não modera")
ok(chama("public.nuvi_admin_nuvis('%s')" % p2)["motivo"] == "sessao", "pessoa comum não vê a lista de Nuvis")
ok(chama("public.nuvi_admin_moderar('%s','%s','ocultar')" % (T, rosa))["ok"], "painel esconde um perfil")
ceu = chama("public.nuvi_ceu('%s')" % p2)
ok(ceu["total"] == 1 and "Nuvem Rosa" not in json.dumps(ceu), "perfil escondido some para os outros")
ok(chama("public.nuvi_perfil_salvar('%s', 'Rosa Nova', '{}')" % p1)["ok"] and chama("public.nuvi_ceu('%s')" % p2)["total"] == 1, "trocar de nome não desfaz o esconder")
ok(chama("public.nuvi_perfil_sair('%s')" % p1)["ok"] and chama("public.nuvi_sessao('%s', false)" % p1)["perfil"] is None, "sair da comunidade apaga o perfil")
ok(chama("public.nuvi_perfil_salvar('%s', 'Nuvem Rosa', '{}')" % p1)["motivo"] == "proibido", "quem foi escondido não volta com o mesmo nome")
ok(chama("public.nuvi_perfil_salvar('%s', 'Nuvem Rosa', '{}')" % p3)["motivo"] == "proibido", "nome escondido fica barrado para todos")
ok(chama("public.nuvi_perfil_salvar('%s', 'Algodão', '{}')" % p1)["ok"] and chama("public.nuvi_ceu('%s')" % p2)["total"] == 1, "voltando com outro nome, continua escondido")
algodao = chama("public.nuvi_admin_nuvis('%s', 1, 'algodao')" % T)["itens"][0]
ok(algodao["oculto"] is True, "busca do painel ignora acento e mostra que está escondido")
ok(chama("public.nuvi_admin_moderar('%s','%s','reexibir')" % (T, algodao["id"]))["ok"] and chama("public.nuvi_ceu('%s')" % p2)["total"] == 2, "painel mostra de novo")
ok(chama("public.nuvi_admin_moderar('%s','%s','remover')" % (T, algodao["id"]))["ok"] and chama("public.nuvi_sessao('%s', false)" % p1)["perfil"] is None, "painel remove um perfil")
ok(chama("public.nuvi_perfil_salvar('%s', 'algodao', '{}')" % p3)["motivo"] == "proibido", "nome removido fica barrado")
ok(chama("public.nuvi_admin_moderar('%s','%s','apagar-tudo')" % (T, algodao["id"]))["ok"] is False, "ação desconhecida recusada")

# sair libera o nome
ok(chama("public.nuvi_perfil_sair('%s')" % p2)["ok"] and chama("public.nuvi_perfil_salvar('%s', 'GAROA', '{}')" % p3)["ok"], "quem sai libera o nome para outra pessoa")

# o painel resume a comunidade
r = chama("public.nuvi_admin_resumo('%s', 14)" % T)
ok(r["comunidade"]["visiveis"] == 1 and r["comunidade"]["medalhas"]["primeiro_ceu"] >= 1 and r["comunidade"]["barrados"] >= 2, "painel conta perfis, barrados e medalhas")

# medalhas e contadores não dependem dos eventos antigos
sql("update nuvi.eventos set criado_em = now() - interval '200 days' where pessoa = nuvi.pessoa_do_token('%s');" % p1, papel=None)
chama("public.nuvi_admin_resumo('%s', 14)" % T)
c, out, err = sql("select count(*) from nuvi.eventos where pessoa = nuvi.pessoa_do_token('%s');" % p1, papel=None)
s1 = chama("public.nuvi_sessao('%s', false)" % p1)
ok(out == "0" and len(s1["conquistas"]["medalhas"]) >= 7 and s1["conquistas"]["contagens"]["registro"] >= 5, "medalhas e contagens sobrevivem à limpeza dos eventos")

# apagar tudo leva perfil, medalhas e hábitos
ok(chama("public.nuvi_perfil_salvar('%s', 'Chuvisco', '{}')" % p1)["ok"], "volta para a comunidade")
chama("public.nuvi_apagar('%s')" % p1)
c, out, err = sql("select (select count(*) from nuvi.perfis where apelido = 'Chuvisco') + (select count(*) from nuvi.medalhas m left join nuvi.pessoas p on p.id = m.pessoa where p.id is null) + (select count(*) from nuvi.habitos h left join nuvi.pessoas p on p.id = h.pessoa where p.id is null);", papel=None)
ok(out == "0", "apagar tudo remove perfil, medalhas e hábitos")
ok(chama("public.nuvi_perfil_salvar('%s', 'Chuvisco', '{}')" % p3)["ok"], "e o nome volta a ficar livre")

validas_medalhas = {"primeiro_ceu", "registro_1", "seq_3", "seq_7", "seq_30", "dias_10", "dias_50", "registro_30", "registro_100", "sem_gasto_3", "conta_1", "conta_10", "guarda_chuva", "pingo_5", "meta_cheia", "pensou_3", "copia"}
# ---------- chefões ----------
print("\nchefões")
for alvo in ["select * from nuvi.vitorias", "insert into nuvi.vitorias values (gen_random_uuid(), 10, current_date)", "select nuvi.falta_chefe(gen_random_uuid(), 1)"]:
    c, out, err = sql(alvo + ";")
    ok(c != 0 and "permission denied" in err, "anon barrado: " + alvo[:52])
q = chama("public.nuvi_entrar('chuva2026')", ip="74.0.0.1")["token"]
chama("public.nuvi_sessao('%s')" % q)
antes = chama("public.nuvi_admin_resumo('%s', 14)" % T)
r = chama("public.nuvi_chefe_vencer('%s', 1)" % q)
ok(r["ok"] is False and r["falta"] == {"sequencia": 0, "medalhas": ["primeiro_ceu"]}, "chefão 1 diz exatamente o que falta: %s" % r.get("falta"))
ok(chama("public.nuvi_chefe_vencer('%s', 2)" % q)["motivo"] == "trancado", "o chefão seguinte só abre depois de vencer o anterior")
ok(chama("public.nuvi_chefe_vencer('%s', 11)" % q)["motivo"] == "chefe" and chama("public.nuvi_chefe_vencer('token-falso', 1)")["motivo"] == "sessao", "chefão inexistente ou token falso recusados")
chama("public.nuvi_evento('%s','configurou')" % q)
r = chama("public.nuvi_chefe_vencer('%s', 1)" % q)
ok(r["ok"] and r["premio"] == "enfeite:chapeu" and r["conquistas"]["vitorias"] == [1], "no primeiro dia já dá para vencer o chefão 1 e ganhar o prêmio")
ok(chama("public.nuvi_chefe_vencer('%s', 1)" % q)["ok"] and chama("public.nuvi_sessao('%s', false)" % q)["conquistas"]["vitorias"] == [1], "vencer de novo não duplica")
chama("public.nuvi_evento('%s','gasto_novo')" % q)
r = chama("public.nuvi_chefe_vencer('%s', 2)" % q)
ok(r["ok"] is False and r["falta"]["sequencia"] == 1 and r["falta"]["medalhas"] == [], "chefão 2 pede 2 dias seguidos: falta 1 dia")
dia_anterior(q); chama("public.nuvi_sessao('%s')" % q)
ok(chama("public.nuvi_chefe_vencer('%s', 2)" % q)["ok"], "no segundo dia seguido, vence o chefão 2")
v = chama("""public.nuvi_perfil_salvar('%s', 'Vencedora', '{"enfeite":"chapeu","efeito":"brilhinhos","brilho":"ouro"}')""" % q)["perfil"]["visual"]
ok(v["enfeite"] == "chapeu" and v["efeito"] == "brilhinhos" and v["brilho"] == "classico", "prêmios vencidos podem ser usados; os outros não: %s" % v)
v2 = chama("""public.nuvi_perfil_salvar('%s', 'Garoa', '{"enfeite":"chapeu","efeito":"aurora"}')""" % p3)
ok(v2["ok"] and v2["perfil"]["visual"]["enfeite"] == "" and v2["perfil"]["visual"]["efeito"] == "", "quem não venceu não usa o prêmio")
c, out, err = sql("select string_agg(m, ',') from nuvi.chefes() c, unnest(c.medalhas) m;", papel=None)
proibidas = {"fundador"}
ok(set(out.split(",")) <= validas_medalhas and not (set(out.split(",")) & proibidas), "chefões só pedem medalhas de hábito (nada de Premium, dívida ou Fundador)")
c, out, err = sql("select string_agg(sequencia::text, ',' order by numero) from nuvi.chefes();", papel=None)
seqs = [int(x) for x in out.split(",")]
ok(seqs[0] <= 1 and seqs == sorted(seqs) and seqs[-1] >= 30, "dificuldade cresce, do primeiro dia ao longo prazo: %s" % seqs)
ok(chama("public.nuvi_perfil_salvar('%s', 'o grande nimbo', '{}')" % p3)["motivo"] == "em_uso", "ninguém pega o nome de um chefão")
ceu = chama("public.nuvi_ceu('%s')" % q)
ok(all(x["apelido"] not in ("Pinguinho", "Neblinosa", "O Grande Nimbo") for x in ceu["itens"]), "chefões não aparecem no céu da comunidade")
depois = chama("public.nuvi_admin_resumo('%s', 14)" % T)
ok(depois["total_pessoas"] == antes["total_pessoas"] + 0 and depois["comunidade"]["chefes"].get("2") == 1 and depois["comunidade"]["chefes"].get("1") == 1, "painel vê até onde as pessoas chegam, sem contar chefões como pessoas")
sql("update nuvi.eventos set criado_em = now() - interval '200 days' where pessoa = nuvi.pessoa_do_token('%s');" % q, papel=None)
chama("public.nuvi_admin_resumo('%s', 14)" % T)
ok(chama("public.nuvi_sessao('%s', false)" % q)["conquistas"]["vitorias"] == [1, 2], "vitórias sobrevivem à limpeza dos eventos")
chama("public.nuvi_apagar('%s')" % q)
c, out, err = sql("select count(*) from nuvi.vitorias v left join nuvi.pessoas p on p.id = v.pessoa where p.id is null;", papel=None)
ok(out == "0", "apagar tudo apaga as vitórias")

# ---------- Fundador: só na primeira semana, que o painel começa ----------
print("\nfundadores")
p4 = chama("public.nuvi_entrar('chuva2026')", ip="71.0.0.4")["token"]
chama("public.nuvi_perfil_salvar('%s', 'Antes Da Semana', '{}')" % p4)
c, out, err = sql("select (select valor from nuvi.config where chave = 'fundadores')::text, (select count(*) from nuvi.fundadores);", papel=None)
ok("fundador" not in {m["id"] for m in chama("public.nuvi_sessao('%s', false)" % p4)["conquistas"]["medalhas"]} and out == "0|0",
   "antes do botão ninguém vira Fundador e nenhum número é gasto (%s)" % out)
ok(chama("public.nuvi_sessao('%s', false)" % p4)["conquistas"]["semana"]["ativa"] is False, "semana ainda não começou")
r = chama("public.nuvi_admin_ajustar('%s','{\"comecar_semana\":true}')" % T)
aj = chama("public.nuvi_admin_resumo('%s', 14)" % T)["ajustes"]
ok(r["ok"] and aj["semana_inicio"] and aj["semana_fim"], "painel começa a primeira semana e mostra até quando vai (%s a %s)" % (aj["semana_inicio"], aj["semana_fim"]))
novos = [chama("public.nuvi_entrar('chuva2026')", ip="72.0.0.%d" % i)["token"] for i in range(6)]
procs = [subprocess.Popen(["psql", "-d", "nuvi", "-qtAX", "-c", "set role anon; select public.nuvi_perfil_salvar('%s', 'Fundadora %s', '{}');" % (t, chr(97 + i))], env=ENV, stdout=subprocess.PIPE, text=True) for i, t in enumerate(novos)]
[x.wait() for x in procs]
num = {t: chama("public.nuvi_sessao('%s', false)" % t)["conquistas"]["fundador"] for t in novos}
ok(sorted(num.values()) == [1, 2, 3, 4, 5, 6], "6 nomes ao mesmo tempo: Fundador nº 1 a 6, sem repetir nem pular %s" % sorted(num.values()))
ok(all("fundador" in {m["id"] for m in chama("public.nuvi_sessao('%s', false)" % t)["conquistas"]["medalhas"]} for t in novos), "cada um ganha a medalha Fundador")
ok(chama("public.nuvi_admin_ajustar('%s','{\"comecar_semana\":true}')" % T)["ok"] and chama("public.nuvi_admin_resumo('%s', 14)" % T)["ajustes"]["semana_inicio"] == aj["semana_inicio"], "a semana não recomeça")
t0 = novos[0]
chama("public.nuvi_perfil_salvar('%s', 'Fundadora Renomeada', '{}')" % t0)
chama("public.nuvi_perfil_sair('%s')" % t0); chama("public.nuvi_perfil_salvar('%s', 'Fundadora Volta', '{}')" % t0)
ok(chama("public.nuvi_sessao('%s', false)" % t0)["conquistas"]["fundador"] == num[t0] and chama("public.nuvi_admin_resumo('%s', 14)" % T)["comunidade"]["fundadores"] == 6, "trocar de nome ou sair e voltar não gasta outro número")
ok(chama("public.nuvi_perfil_salvar('%s', 'Antes Da Semana 2', '{}')" % p4)["ok"] and chama("public.nuvi_sessao('%s', false)" % p4)["conquistas"]["fundador"] is None, "quem já tinha nome antes não ganha só por trocar de nome")
t1 = novos[1]
eu = [x for x in chama("public.nuvi_ceu('%s')" % t1)["itens"] if x["eu"]][0]
ok(eu["fundador"] == num[t1] and "fundador" in eu["medalhas"], "o céu mostra o número de Fundador")
chama("public.nuvi_apagar('%s')" % novos[5])
p5 = chama("public.nuvi_entrar('chuva2026')", ip="73.0.0.1")["token"]
chama("public.nuvi_perfil_salvar('%s', 'Depois Que Apagou', '{}')" % p5)
ok(chama("public.nuvi_sessao('%s', false)" % p5)["conquistas"]["fundador"] == 7, "número de quem apagou tudo não é reaproveitado")
sql("select nuvi.guardar('semana_inicio', to_jsonb((nuvi.hoje() - 7)::text));", papel=None)
p6 = chama("public.nuvi_entrar('chuva2026')", ip="73.0.0.2")["token"]
chama("public.nuvi_perfil_salvar('%s', 'Chegou Depois', '{}')" % p6)
s6 = chama("public.nuvi_sessao('%s', false)" % p6)["conquistas"]
ok(s6["fundador"] is None and s6["semana"]["ativa"] is False, "depois da semana, ninguém mais vira Fundador")
ok(chama("public.nuvi_sessao('%s', false)" % t1)["conquistas"]["fundador"] == num[t1], "e quem é Fundador continua sendo")

# lista de todos os Nuvis e Premium dado pelo painel
cod = chama("public.nuvi_sessao('%s', false)" % t1)["codigo"]
ok(bool(re.fullmatch(r"NV-[A-HJKMNP-Z2-9]{6}", cod)), "cada Nuvi tem um código curto (%s)" % cod)
total = int(sql("select count(*) from nuvi.pessoas;", papel=None)[1])
ok(int(sql("select count(distinct codigo) from nuvi.pessoas;", papel=None)[1]) == total, "nenhum código repetido entre %d Nuvis" % total)
l1 = chama("public.nuvi_admin_nuvis('%s')" % T); l2 = chama("public.nuvi_admin_nuvis('%s', 2)" % T)
ok(total > 30 and l1["ok"] and l1["total"] == total and len(l1["itens"]) == 30, "painel conta todos os %d Nuvis e mostra 30 por vez" % total)
ok(l2["itens"] and not {x["codigo"] for x in l1["itens"]} & {x["codigo"] for x in l2["itens"]}, "a segunda página traz outros Nuvis")
ok(set(l1["itens"][0]) == {"codigo", "id", "apelido", "oculto", "visual", "medalhas", "fundador", "entrou", "visto", "premium_ate", "premium", "meses_painel"},
   "cada linha traz só o que o painel precisa: %s" % sorted(l1["itens"][0]))
ok(any(x["apelido"] is None for x in l1["itens"] + l2["itens"]), "quem não entrou no céu também aparece, sem nome")
r = chama("public.nuvi_admin_nuvis('%s', 1, 'Fundadora B')" % T)
ok(r["total"] == 1 and r["itens"][0]["codigo"] == cod, "busca pelo nome do Nuvi")
for busca in [cod, cod.lower(), cod.replace("-", ""), " " + cod[3:] + " "]:
    r = chama("public.nuvi_admin_nuvis('%s', 1, '%s')" % (T, busca))
    ok(r["total"] == 1 and r["itens"][0]["codigo"] == cod, "busca pelo código: %r" % busca)
ok(chama("public.nuvi_admin_nuvis('%s', 1, 'NV')" % T)["total"] == 0, "duas letras não trazem códigos por acaso")
ok(chama("public.nuvi_admin_presentear('%s','%s')" % (t1, cod))["motivo"] == "sessao", "pessoa comum não se dá Premium")
ok(chama("public.nuvi_admin_presentear('x','%s')" % cod)["motivo"] == "sessao", "sem sessão não há presente")
ok(chama("public.nuvi_admin_presentear('%s','NV-000000')" % T)["motivo"] == "nuvi", "código que não existe não dá Premium a ninguém")
antes = chama("public.nuvi_admin_resumo('%s', 14)" % T)
r = chama("public.nuvi_admin_presentear('%s','%s')" % (T, cod.lower()))
s = chama("public.nuvi_sessao('%s', false)" % t1)
ok(r["ok"] and s["premium"] is True and s["premium_ate"] == r["premium_ate"], "painel dá 1 mês de Premium e o app da pessoa já recebe")
dias_de_premium = lambda: int(sql("select round(extract(epoch from premium_ate - now()) / 86400) from nuvi.pessoas where codigo = '%s';" % cod, papel=None)[1])
ok(28 <= dias_de_premium() <= 31, "vale um mês")
ok(chama("public.nuvi_admin_presentear('%s','%s')" % (T, cod))["ok"] and 59 <= dias_de_premium() <= 62, "dar de novo soma mais um mês")
depois = chama("public.nuvi_admin_resumo('%s', 14)" % T)
ok(depois["premium_total"] == antes["premium_total"] + 1 and depois["hoje"] == antes["hoje"], "o presente conta como Premium, mas não como uso do app")
x = chama("public.nuvi_admin_nuvis('%s', 1, '%s')" % (T, cod))["itens"][0]
ok(x["premium"] is True and x["meses_painel"] == 2, "a lista mostra o Premium e quantos meses você deu")
outro_cod = chama("public.nuvi_sessao('%s', false)" % novos[2])["codigo"]
ok(chama("public.nuvi_sessao('%s', false)" % novos[2])["premium"] is False and outro_cod != cod, "os outros Nuvis não mudam")

print("\n%d falha(s)" % len(falhas))
raise SystemExit(1 if falhas else 0)
