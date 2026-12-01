"""Monta docs/assets/fonte.css com a Inter (licença SIL OFL) reduzida ao que o site usa.

Uso: python3 ferramentas/gerar_fonte.py   (precisa de fontTools e da Inter instalada no sistema)
"""
import base64, io, os

from fontTools import subset
from fontTools.ttLib import TTFont

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PASTA = "/usr/share/fonts/opentype/inter/"
PESOS = [("Nuvi Sans", 400, "Inter-Regular"), ("Nuvi Sans", 500, "Inter-Medium"), ("Nuvi Sans", 600, "Inter-SemiBold"),
         ("Nuvi Display", 600, "InterDisplay-SemiBold"), ("Nuvi Display", 700, "InterDisplay-Bold")]
LETRAS = "U+0020-007E,U+00A0-00FF,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2022,U+2026,U+2039,U+203A,U+20AC,U+2190-2193,U+2212,U+2713,U+2191"

css = ["/* Inter (SIL Open Font License 1.1, https://rsms.me/inter) reduzida. Gerado por ferramentas/gerar_fonte.py. */"]
for familia, peso, arquivo in PESOS:
    fonte = TTFont(PASTA + arquivo + ".otf")
    opcoes = subset.Options(flavor="woff", layout_features=["kern", "liga", "calt", "tnum", "lnum", "case", "ccmp", "locl", "mark", "mkmk"],
                            name_IDs=["*"], hinting=False, desubroutinize=True)
    reducao = subset.Subsetter(opcoes)
    reducao.populate(unicodes=subset.parse_unicodes(LETRAS))
    reducao.subset(fonte)
    fonte.flavor = "woff"
    saida = io.BytesIO()
    fonte.save(saida)
    dados = base64.b64encode(saida.getvalue()).decode()
    css.append("@font-face{font-family:'%s';src:url(data:font/woff;base64,%s) format('woff');font-weight:%d;font-style:normal;font-display:swap}" % (familia, dados, peso))
    print(arquivo, len(saida.getvalue()) // 1024, "KB")

with open(os.path.join(RAIZ, "docs", "assets", "fonte.css"), "w") as f:
    f.write("\n".join(css) + "\n")
