"""Monta as camadas do mascote a partir do desenho original do Nuvi.

Uso:  python3 ferramentas/recortar_nuvi.py CAMINHO-DO-DESENHO.jpg
      -> docs/img/nuvi-corpo.webp   (sem rosto; atrás das patas é preenchido)
         docs/img/nuvi-pata-e.webp, nuvi-pata-d.webp
         docs/img/nuvi-inteiro.webp (sem rosto, com as patas)

O desenho original (569 x 765) não fica no repositório. O rosto é apagado daqui porque o
docs/assets/nuvem.js desenha um rosto vivo, em vetor, na mesma posição e inclinação.
Depois rode ferramentas/gerar_icones.py para atualizar os ícones.
"""
import os, sys

import cv2
import numpy as np
from PIL import Image
from skimage.restoration import inpaint_biharmonic

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(RAIZ, "docs", "img")

# medidas no desenho original (pixels). As mesmas contas estão no nuvem.js.
ESCALA = 217.0                  # pixels do desenho por unidade
CENTRO_X, CHAO_Y = 272.0, 600.0
PATAS = {"e": ((233, 527), (80, 77)), "d": ((406, 513), (77, 85))}
ROSTO = [((222, 345), (37, 39), 0), ((381, 310), (35, 37), 0), ((311, 346), (35, 19), -12),
         ((196, 395), (34, 27), -10), ((425, 345), (31, 25), -14)]
# caixa das camadas: x de -1,3 a 1,3 e y de -0,1 a 2,2
LARG, ALT = 960, 849
PX = LARG / 2.6


def elipse(forma, centro, raios, angulo=0):
    m = np.zeros(forma, np.uint8)
    cv2.ellipse(m, centro, raios, angulo, 0, 360, 255, -1)
    return m


def contorno(src):
    """Separa o personagem do fundo."""
    alt, larg = src.shape[:2]
    provavel = np.zeros((alt, larg), np.uint8)
    for c, r in [((268, 240), (128, 112)), ((152, 335), (118, 128)), ((395, 300), (118, 122)), ((275, 372), (225, 112)),
                 ((160, 520), (80, 88)), ((435, 512), (68, 95)), ((233, 527), (86, 82)), ((406, 513), (82, 90)), ((290, 500), (150, 100))]:
        provavel |= elipse((alt, larg), c, r)
    redondo = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))
    m = np.full((alt, larg), cv2.GC_BGD, np.uint8)
    m[cv2.dilate(provavel, redondo(31)) > 0] = cv2.GC_PR_BGD
    m[provavel > 0] = cv2.GC_PR_FGD
    m[cv2.erode(provavel, redondo(37)) > 0] = cv2.GC_FGD
    m[608:, :] = cv2.GC_BGD
    cv2.setRNGSeed(1)
    cv2.grabCut(src[..., ::-1].copy(), m, None, np.zeros((1, 65)), np.zeros((1, 65)), 8, cv2.GC_INIT_WITH_MASK)
    b = np.where((m == cv2.GC_FGD) | (m == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    b = cv2.morphologyEx(b, cv2.MORPH_OPEN, redondo(7))
    # tira as franjas escuras do fundo que sobram na borda
    claro = src.max(axis=2).astype(int)
    limite = np.where(np.arange(alt)[:, None] < 560, 172, 150)
    for _ in range(3):
        dentro = cv2.distanceTransform(b, cv2.DIST_L2, 5)
        b[(b > 0) & (dentro < 30) & (claro < limite)] = 0
        b = cv2.morphologyEx(b, cv2.MORPH_OPEN, redondo(5))
    n, rotulos, dados, _ = cv2.connectedComponentsWithStats(b)
    b = np.where(rotulos == 1 + np.argmax(dados[1:, 4]), 255, 0).astype(np.uint8)
    cont, _ = cv2.findContours(b, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cheio = np.zeros_like(b)
    cv2.drawContours(cheio, cont, -1, 255, -1)
    # alisa o serrilhado do recorte e deixa a borda macia
    liso = cv2.GaussianBlur(cheio.astype("float32") / 255, (0, 0), 2.2)
    return np.clip((liso - 0.5) * 2.6 + 0.5, 0, 1)


def preencher(cor, conhecido, buraco):
    """Preenche o buraco com um degradê macio puxado do que está em volta (dentro do personagem)."""
    saida = cor.copy()
    falta = buraco.copy()
    w = conhecido.astype("float32")
    for sigma in (5, 10, 20, 40, 80):
        den = cv2.GaussianBlur(w, (0, 0), sigma)
        num = cv2.GaussianBlur(cor * w[..., None], (0, 0), sigma)
        pode = falta & (den > 0.08)
        saida[pode] = num[pode] / den[pode][:, None]
        falta &= ~pode
    borrado = cv2.GaussianBlur(saida, (0, 0), 6)
    saida[buraco] = borrado[buraco]
    return saida


def camada(cor, alfa):
    """Leva o desenho para a caixa das camadas, respeitando a transparência."""
    pre = np.dstack([cor * alfa[..., None], alfa]).astype("float32")
    m = np.float32([[ESCALA / PX, 0, CENTRO_X - 1.3 * ESCALA], [0, ESCALA / PX, CHAO_Y - 2.2 * ESCALA]])
    g = cv2.warpAffine(pre, m, (LARG, ALT), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderValue=0)
    a = np.clip(g[..., 3], 0, 1)
    rgb = np.where(a[..., None] > 1e-3, g[..., :3] / np.maximum(a[..., None], 1e-3), 0)
    rgb = np.clip(rgb + 0.35 * (rgb - cv2.GaussianBlur(rgb, (0, 0), 1.6)) * (a[..., None] > 0.98), 0, 1)
    return Image.fromarray((np.dstack([rgb, a]) * 255).round().astype("uint8"), "RGBA")


def salvar(imagem, nome):
    caminho = os.path.join(IMG, nome)
    imagem.save(caminho, "WEBP", quality=90, alpha_quality=95, method=6)
    print(nome, imagem.size, os.path.getsize(caminho) // 1024, "KB")


def gerar(caminho):
    src = np.array(Image.open(caminho).convert("RGB"))
    assert src.shape[:2] == (765, 569), "as medidas deste script valem para o desenho de 569 x 765"
    forma = src.shape[:2]
    alfa = contorno(src)
    cor = src.astype("float64") / 255

    rosto = np.zeros(forma, np.uint8)
    for c, r, a in ROSTO:
        rosto |= elipse(forma, c, r, a)
    sem_rosto = inpaint_biharmonic(cor, rosto > 0, channel_axis=-1)
    grao = cv2.GaussianBlur(np.random.default_rng(7).normal(0, 0.012, forma).astype("float32"), (0, 0), 0.7)
    sem_rosto = np.clip(sem_rosto + (grao * (rosto > 0))[..., None], 0, 1).astype("float32")

    patas = {k: elipse(forma, c, (r[0] + 1, r[1] + 1)) for k, (c, r) in PATAS.items()}
    uniao = cv2.dilate(patas["e"] | patas["d"], cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))) > 0
    corpo = preencher(sem_rosto, (alfa > 0.98) & ~uniao, uniao)

    salvar(camada(corpo, alfa), "nuvi-corpo.webp")
    salvar(camada(sem_rosto, alfa).resize((480, round(480 * ALT / LARG)), Image.LANCZOS), "nuvi-inteiro.webp")
    lado = round(PX)
    for k, ((cx, cy), _) in PATAS.items():
        a = np.minimum(cv2.GaussianBlur(patas[k].astype("float32") / 255, (0, 0), 1.1), alfa)
        inteira = camada(cor.astype("float32"), a)
        x = (cx - CENTRO_X) / ESCALA
        y = (CHAO_Y - cy) / ESCALA
        px, py = (x + 1.3) * PX, (2.2 - y) * PX
        caixa = (round(px - lado / 2), round(py - lado / 2))
        salvar(inteira.crop((*caixa, caixa[0] + lado, caixa[1] + lado)), f"nuvi-pata-{k}.webp")
        print(f"  pata {k}: [{x:.3f}, {y:.3f}]")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    gerar(sys.argv[1])
