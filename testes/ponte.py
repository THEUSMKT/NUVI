"""Imita o Supabase só para teste local: serve o site com um config.js apontando para cá
e leva POST /rest/v1/rpc/<funcao> até o Postgres de testes/banco.sh, como o papel anon."""
import http.server, json, os, re, subprocess, secrets, sys
RAIZ = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "docs")
ENV = dict(os.environ, PGHOST="/tmp/pgnuvi", PGPORT="55432", PGUSER="postgres")
PORTA = 8766

def psql(sql):
    r = subprocess.run(["psql", "-d", "nuvi", "-qtAX", "-v", "ON_ERROR_STOP=1"], input=sql, capture_output=True, text=True, env=ENV)
    if r.returncode: raise RuntimeError(r.stderr)
    return r.stdout.strip()

TIPOS = {}
for linha in psql("""select p.proname, a.nome, format_type(a.tipo, null) from pg_proc p join pg_namespace n on n.oid=p.pronamespace,
  lateral unnest(p.proargnames, p.proargtypes::oid[]) a(nome, tipo) where n.nspname='public' and p.proname like 'nuvi\\_%';""").splitlines():
    f, a, t = linha.split("|")
    TIPOS.setdefault(f, {})[a] = t

def literal(v, tipo):
    if v is None: return "null::" + tipo
    if tipo == "jsonb": v = json.dumps(v)
    elif isinstance(v, bool): v = "true" if v else "false"
    marca = "$q" + secrets.token_hex(6) + "$"
    return marca + str(v) + marca + "::" + tipo

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=RAIZ, **k)
    def log_message(self, *a): pass
    def responder(self, codigo, tipo, corpo):
        self.send_response(codigo); self.send_header("Content-Type", tipo); self.send_header("Content-Length", str(len(corpo))); self.end_headers(); self.wfile.write(corpo)
    def do_GET(self):
        if self.path.split("?")[0] == "/config.js":
            base = open(os.path.join(RAIZ, "config.js"), encoding="utf-8").read()
            extra = '\nwindow.NUVI_CONFIG.supabaseUrl="http://127.0.0.1:%d";window.NUVI_CONFIG.supabaseChave="sb_publishable_teste";\n' % PORTA
            return self.responder(200, "text/javascript; charset=utf-8", (base + extra).encode())
        return super().do_GET()
    def do_POST(self):
        m = re.fullmatch(r"/rest/v1/rpc/(nuvi_[a-z_]+)", self.path)
        if not m or m[1] not in TIPOS or not self.headers.get("apikey"):
            return self.responder(404, "application/json", b'{"message":"nao encontrado"}')
        args = json.loads(self.rfile.read(int(self.headers["Content-Length"])) or b"{}")
        f = m[1]
        if any(k not in TIPOS[f] for k in args):
            sys.stderr.write("ARGUMENTO DESCONHECIDO %s %s\n" % (f, list(args)))
            return self.responder(404, "application/json", b'{"message":"assinatura"}')
        chamada = ", ".join("%s => %s" % (k, literal(v, TIPOS[f][k])) for k, v in args.items())
        try:
            saida = psql("set role anon; set request.headers = '{\"x-forwarded-for\":\"127.0.0.1\"}'; select public.%s(%s);" % (f, chamada))
            self.responder(200, "application/json", saida.splitlines()[-1].encode())
        except Exception as e:
            sys.stderr.write("ERRO SQL %s: %s\n" % (f, e))
            self.responder(400, "application/json", b'{"message":"erro"}')

http.server.ThreadingHTTPServer(("127.0.0.1", PORTA), H).serve_forever()
