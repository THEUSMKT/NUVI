"""Monta os ícones do app com a nuvem renderizada sobre o céu da marca.
Uso: python3 ferramentas/gerar_icones.py  ->  docs/icons/"""
import os
import numpy as np
from PIL import Image

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ICONES = os.path.join(RAIZ, "docs", "icons")

def ceu(lado):
    t = np.linspace(0, 1, lado)[:, None, None]
    c1, c2, c3 = (np.array(c, float) for c in ((15, 28, 66), (38, 66, 127), (85, 100, 159)))
    base = np.where(t < .56, c1 + (c2 - c1) * (t / .56), c2 + (c3 - c2) * ((t - .56) / .44))
    base = np.repeat(base, lado, axis=1)
    y, x = np.mgrid[0:lado, 0:lado] / (lado - 1)
    luz = np.clip(1 - np.hypot((x - .78) / .9, (y - 1.04) / .55), 0, 1)[..., None] * .55
    base = base * (1 - luz) + np.array((255, 31, 143), float) * luz
    return Image.fromarray(base.round().astype("uint8"), "RGB").convert("RGBA")

def icone(nome, lado, largura):
    fundo = ceu(lado)
    nuvem = Image.open(os.path.join(RAIZ, "docs", "img", "nuvi-sol.webp")).convert("RGBA")
    nuvem = nuvem.crop(nuvem.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox())
    w = round(lado * largura)
    nuvem = nuvem.resize((w, round(w * nuvem.height / nuvem.width)), Image.LANCZOS)
    fundo.alpha_composite(nuvem, ((lado - nuvem.width) // 2, (lado - nuvem.height) // 2))
    fundo.convert("RGB").save(os.path.join(ICONES, nome + ".png"), optimize=True)

os.makedirs(ICONES, exist_ok=True)
for nome, lado, largura in (("icone-192", 192, .84), ("icone-512", 512, .84), ("maskable-512", 512, .66)):
    icone(nome, lado, largura)
# ícone pequeno da aba: o símbolo da marca, legível em 16 px
open(os.path.join(ICONES, "favicon.svg"), "w").write(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#101a38"/>'
    '<path d="M10.500 21.500a4.500 4.500 0 0 1-.4-8.98A6.500 6.500 0 0 1 22.600 11.900a4.800 4.800 0 0 1-.6 9.600z" fill="#fff"/>'
    '<rect x="8" y="24" width="16" height="2.400" rx="1.200" fill="#ff1f8f"/></svg>\n')
print("ícones em", ICONES)
