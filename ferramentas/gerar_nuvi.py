"""Renderiza o Nuvi (o mascote) em camadas, a partir do modelo 3D de ferramentas/nuvi_shader.html.

Uso:
  python3 ferramentas/gerar_nuvi.py                 -> docs/img/nuvi-*.webp (camadas do mascote, giro e reflexo)
  python3 ferramentas/gerar_nuvi.py --teste SAIDA   -> uma imagem inteira do personagem, para comparar

As camadas (tronco, cabeça, patas) são montadas e animadas pelo docs/assets/nuvem.js; o rosto é
desenhado ao vivo em vetor, por isso não aparece aqui.
"""
import base64, io, json, math, os, sys

from PIL import Image
from playwright.sync_api import sync_playwright

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(RAIZ, "docs", "img")

# ---------- o modelo (unidades: a cabeça tem ~2,1 de largura; o chão é y = 0; z aponta para quem olha) ----------
def bola(c, r, e=(1, 1, 1), g=0):
    return {"c": list(c), "r": r, "e": list(e), "g": g}

BOLAS = [
    # cabeça (grupo 0): domo, dois gomos grandes dos lados, uma "testa" na frente e gomos de trás
    bola((0.00, 1.35, -0.06), 0.66),
    bola((-0.48, 1.04, -0.04), 0.625),
    bola((0.48, 1.04, -0.04), 0.625),
    bola((0.00, 1.02, 0.10), 0.62, (1.10, 0.86, 0.88)),
    bola((0.00, 1.12, -0.42), 0.55),
    bola((-0.42, 0.95, -0.40), 0.46),
    bola((0.42, 0.95, -0.40), 0.46),
    # tronco (grupo 1)
    bola((0.00, 0.42, -0.06), 0.62, (1.12, 0.66, 0.88), 1),
    bola((-0.60, 0.30, -0.04), 0.28, (1, 1, 1), 1),
    bola((0.60, 0.30, -0.04), 0.28, (1, 1, 1), 1),
    bola((-0.28, 0.30, -0.40), 0.30, (1, 1, 1), 1),
    bola((0.28, 0.30, -0.40), 0.30, (1, 1, 1), 1),
]
PATAS = [[-0.39, 0.37, 0.50, 0.37], [0.39, 0.37, 0.50, 0.37]]

# Modelo de cor: as 12 primeiras linhas dão a cor "grande" (azul à esquerda, rosa à direita, lilás embaixo)
# e foram ajustadas por mínimos quadrados à imagem principal do Mateus; as 6 seguintes dão o detalhe
# (alto dos gomos, dobras, contorno azul e rosa, luz que atravessa as bordas), acertadas a olho comparando lado a lado.
COR = [[0.1693, 0.0693, 0.4941], [-0.1629, -0.1966, 0.1835], [1.2624, 0.3807, 0.4693], [0.4363, 0.4279, 0.335], [-0.7675, -0.4431, -0.3938], [-0.573, -0.1207, -0.3392], [0.3856, 0.6682, 0.472], [-0.7278, -0.0223, -0.1749], [-0.2213, -0.437, -0.5656], [0.1593, 0.0373, -0.1377], [0.3806, 0.0277, -0.0679], [0.2982, 0.7836, 0.9177], [0.45, 0.45, 0.28], [-0.6, -0.75, -0.3], [0.55, 0.65, 0.5], [0.65, 0.5, 0.5], [0.05, 0.18, 0.35], [0.35, 0.1, 0.22], [0.0, 0.0, 0.0], [0.0, 0.0, 0.0]]

PADRAO = dict(
    yaw=0.0, pitch=0.10, dist=9.0, alvoY=0.95,
    rolagemCabeca=0.0, guinadaCabeca=0.0, pescoco=0.62, aoPatas=1.0,
    suave=0.05, fuzzAmp=0.07, fuzzFreq=34.0, escPata=[1.0, 0.98, 0.96],
    macro=0.6, kMacro=0.45, exposicao=1.08, W=COR,
)

def parametros(**extra):
    p = dict(PADRAO)
    p.update(bolas=BOLAS, patas=PATAS)
    p.update(extra)
    return p

class Render:
    def __enter__(self):
        self.pw = sync_playwright().start()
        self.b = self.pw.chromium.launch(executable_path="/usr/bin/google-chrome",
                                         args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        self.pg = self.b.new_page()
        self.pg.goto("file://" + os.path.join(RAIZ, "ferramentas", "nuvi_shader.html"))
        return self

    def __exit__(self, *a):
        self.b.close(); self.pw.stop()

    def imagem(self, larg, alt, janela, camada=0, ss=2, **extra):
        """janela = (x0, y0, x1, y1) no plano do personagem. Devolve RGBA (PIL), já reduzida do supersampling."""
        P = parametros(largura=larg * ss, altura=alt * ss, janela=list(janela), camada=camada, **extra)
        url = self.pg.evaluate("P => renderizar(P)", P)
        im = Image.open(io.BytesIO(base64.b64decode(url.split(",", 1)[1]))).convert("RGBA")
        # o canvas guarda pré-multiplicado; o PNG já vem "desmultiplicado" pelo navegador
        if ss > 1:
            im = reduzir(im, larg, alt)
        return im

def reduzir(im, larg, alt):
    """Reduz respeitando a transparência (sem halo escuro nas bordas)."""
    import numpy as np
    a = np.asarray(im).astype("float32") / 255.0
    pre = a.copy(); pre[..., :3] *= pre[..., 3:4]
    img = Image.fromarray((pre * 255).round().astype("uint8"), "RGBA").resize((larg, alt), Image.LANCZOS)
    b = np.asarray(img).astype("float32") / 255.0
    al = b[..., 3:4]
    rgb = np.where(al > 1e-4, b[..., :3] / np.maximum(al, 1e-4), 0)
    out = np.concatenate([np.clip(rgb, 0, 1), al], -1)
    return Image.fromarray((out * 255).round().astype("uint8"), "RGBA")

# janela padrão: o personagem inteiro com uma folga (largura 2,6 x altura 2,3)
JANELA = (-1.30, -0.10, 1.30, 2.20)

def teste(saida, larg=520, **extra):
    alt = round(larg * (JANELA[3] - JANELA[1]) / (JANELA[2] - JANELA[0]))
    with Render() as r:
        im = r.imagem(larg, alt, JANELA, 0, **extra)
    im.save(saida)
    print(saida, im.size)

# ---------- camadas usadas pelo site (docs/assets/nuvem.js usa as mesmas medidas) ----------
PX = 960 / (JANELA[2] - JANELA[0])        # pixels por unidade no corpo
R_PATA = 0.50                             # meia largura da janela de cada pata

def salvar(im, nome, q=84):
    caminho = os.path.join(IMG, nome)
    im.save(caminho, "WEBP", quality=q, alpha_quality=90, method=6)
    print(nome, im.size, os.path.getsize(caminho) // 1024, "KB")

def gerar():
    os.makedirs(IMG, exist_ok=True)
    larg = 960; alt = round(larg * (JANELA[3] - JANELA[1]) / (JANELA[2] - JANELA[0]))
    with Render() as r:
        salvar(r.imagem(larg, alt, JANELA, 5), "nuvi-corpo.webp")
        lp = round(2 * R_PATA * PX)
        for i, nome in ((0, "nuvi-pata-e.webp"), (1, "nuvi-pata-d.webp")):
            cx, cy = PATAS[i][0], PATAS[i][1]
            # as patas ficam na frente e pegam mais luz que o corpo
            salvar(r.imagem(lp, lp, (cx - R_PATA, cy - R_PATA, cx + R_PATA, cy + R_PATA), 3 + i, exposicao=1.2), nome)
        # o personagem inteiro, de frente (avatares, reflexo e ícones)
        salvar(r.imagem(480, round(480 * alt / larg), JANELA, 0), "nuvi-inteiro.webp")
        # giro completo: 16 quadros numa grade 4 x 4
        n, lq = 16, 320
        aq = round(lq * alt / larg)
        folha = Image.new("RGBA", (lq * 4, aq * 4))
        for k in range(n):
            q = r.imagem(lq, aq, JANELA, 0, yaw=2 * math.pi * k / n)
            folha.alpha_composite(q, ((k % 4) * lq, (k // 4) * aq))
        salvar(folha, "nuvi-giro.webp", 80)
    print("medidas para o nuvem.js:", json.dumps({"janela": JANELA, "patas": [[p[0], p[1]] for p in PATAS], "rPata": R_PATA}))

if __name__ == "__main__":
    if "--teste" not in sys.argv:
        gerar()
    if "--teste" in sys.argv:
        extra = json.loads(sys.argv[sys.argv.index("--teste") + 2]) if len(sys.argv) > sys.argv.index("--teste") + 2 else {}
        teste(sys.argv[sys.argv.index("--teste") + 1], **extra)
