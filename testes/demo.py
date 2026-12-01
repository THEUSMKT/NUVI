"""Serve o site em modo demonstração na porta 8765, mesmo com o config.js apontando para o Supabase.
Os testes de tela usam este servidor, para nunca tocarem no banco de verdade."""
import http.server, os
RAIZ = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "docs")
PORTA = 8765

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=RAIZ, **k)
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path.split("?")[0] != "/config.js":
            return super().do_GET()
        corpo = (open(os.path.join(RAIZ, "config.js"), encoding="utf-8").read()
                 + '\nwindow.NUVI_CONFIG.supabaseUrl="";window.NUVI_CONFIG.supabaseChave="";window.NUVI_CONFIG.metaPixel="";\n').encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/javascript; charset=utf-8")
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)

print("Modo demonstração em http://localhost:%d" % PORTA)
http.server.ThreadingHTTPServer(("127.0.0.1", PORTA), H).serve_forever()
