"""Renderiza a Nuvi realista (volumétrica) para cada clima, com WebGL no Chrome sem janela.

Uso: python3 ferramentas/gerar_nuvens.py            -> docs/img/nuvi-{sol,nublado,chuva,tempestade}.webp
     python3 ferramentas/gerar_nuvens.py --teste    -> uma versão pequena em /tmp para ajustar a forma
"""
import base64, io, os, sys, time

from PIL import Image
from playwright.sync_api import sync_playwright

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TESTE = "--teste" in sys.argv

# cores em luz linear; "luz" é o sol (de cima e da esquerda), "borda" é o contraluz rosa da marca
CLIMAS = {
    "sol":        dict(luz=(1.28, 1.20, 1.10), ceu=(0.30, 0.38, 0.66), chao=(0.10, 0.12, 0.27), borda=(1.00, 0.06, 0.40), forca=0.90, absorve=1.00),
    "nublado":    dict(luz=(0.58, 0.61, 0.74), ceu=(0.22, 0.28, 0.48), chao=(0.07, 0.085, 0.18), borda=(1.00, 0.08, 0.42), forca=0.50, absorve=1.15),
    "chuva":      dict(luz=(0.30, 0.36, 0.56), ceu=(0.11, 0.15, 0.30), chao=(0.030, 0.042, 0.10), borda=(1.00, 0.08, 0.46), forca=0.55, absorve=1.30),
    "tempestade": dict(luz=(0.17, 0.19, 0.34), ceu=(0.062, 0.076, 0.17), chao=(0.012, 0.015, 0.045), borda=(1.00, 0.05, 0.43), forca=1.10, absorve=1.45),
}

SHADER = r"""#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler3D ruido;
uniform vec2 tela;
uniform vec3 corLuz, corCeu, corChao, corBorda;
uniform float forcaBorda, absorve;
out vec4 cor;

float n3(vec3 p) { return texture(ruido, p).r; }

vec3 sorteio(vec3 c) {
  c = fract(c * vec3(0.1031, 0.1030, 0.0973));
  c += dot(c, c.yxz + 33.33);
  return fract((c.xxy + c.yxx) * c.zyx);
}
// 1 no centro de cada gomo, 0 longe dele
float celular(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  float m = 1.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 v = vec3(x, y, z);
    vec3 d = v + sorteio(i + v) - f;
    m = min(m, dot(d, d));
  }
  return 1.0 - sqrt(m);
}

float uniao(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
float bola(vec3 p, vec3 c, vec3 r) {
  vec3 q = (p - c) / r;
  return (length(q) - 1.0) * min(r.x, min(r.y, r.z));
}

// silhueta da Nuvi: base reta, um domo grande, um médio à esquerda e outro à direita
float forma(vec3 p) {
  float d = bola(p, vec3(0.00, -0.24, 0.00), vec3(1.08, 0.31, 0.56));
  d = uniao(d, bola(p, vec3(0.12, 0.20, 0.00), vec3(0.58, 0.57, 0.52)), 0.09);
  d = uniao(d, bola(p, vec3(-0.54, -0.01, 0.08), vec3(0.43, 0.41, 0.43)), 0.08);
  d = uniao(d, bola(p, vec3(0.69, -0.07, 0.06), vec3(0.40, 0.36, 0.40)), 0.08);
  d = uniao(d, bola(p, vec3(-1.00, -0.24, 0.00), vec3(0.31, 0.23, 0.32)), 0.08);
  d = uniao(d, bola(p, vec3(1.05, -0.26, 0.00), vec3(0.28, 0.21, 0.30)), 0.08);
  d = max(d, -(p.y + 0.46));                // base achatada, como cúmulo de verdade
  return d;
}

// forma já com os gomos, usada na densidade e na direção da superfície
float relevo(vec3 p, int oitavas) {
  float base = smoothstep(-0.48, -0.12, p.y);                 // a base é mais lisa
  float d = forma(p);
  d -= (celular(p * 3.3 + vec3(0.3, 1.7, 0.2)) - 0.38) * 0.20 * base;          // gomos grandes
  if (oitavas > 1) d -= (celular(p * 7.4 + vec3(4.1, 0.4, 2.3)) - 0.40) * 0.085 * base;   // gomos pequenos
  if (oitavas > 2) {
    float fio = n3(p * 0.55) * 0.55 + n3(p * 1.3 + 0.37) * 0.30 + n3(p * 3.1 + 0.71) * 0.15;
    d += (fio - 0.5) * 0.12;                                   // fiapos na borda
  }
  return d;
}

float densidade(vec3 p, int oitavas) {
  if (forma(p) > 0.20) return 0.0;
  return smoothstep(0.026, -0.060, relevo(p, oitavas));
}

vec3 normal(vec3 p) {
  const vec2 k = vec2(1.0, -1.0);
  const float e = 0.055;
  return normalize(k.xyy * relevo(p + k.xyy * e, 2) + k.yyx * relevo(p + k.yyx * e, 2) +
                   k.yxy * relevo(p + k.yxy * e, 2) + k.xxx * relevo(p + k.xxx * e, 2));
}

float sombra(vec3 p, vec3 dir) {
  float s = 0.0, t = 0.04;
  for (int i = 0; i < 7; i++) {
    s += densidade(p + dir * t, 2) * (t * 0.62 + 0.03);
    t *= 1.45;
  }
  return exp(-s * 5.2 * absorve);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * tela) / tela.y;          // -0.75..0.75 x -0.5..0.5
  vec3 ro = vec3(0.0, 0.10, 6.0);
  vec3 rd = normalize(vec3(uv.x * 2.26, uv.y * 2.26 + 0.02, -6.0));
  vec3 L = normalize(vec3(-0.55, 0.78, 0.42));
  vec3 B = normalize(vec3(0.80, -0.30, -0.52));              // contraluz rosa, por trás e por baixo

  float t = (6.0 - 1.0) / -rd.z;
  float passo = 0.017;
  float transm = 1.0;
  vec3 soma = vec3(0.0);
  // ruído na largada tira as faixas
  t += passo * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  for (int i = 0; i < 128; i++) {
    vec3 p = ro + rd * t;
    float dens = densidade(p, 3);
    if (dens > 0.004) {
      float luz = sombra(p, L);
      float rim = sombra(p, B);
      float alto = clamp((p.y + 0.46) / 1.25, 0.0, 1.0);
      vec3 ambiente = mix(corChao, corCeu, alto);
      vec3 n = normal(p);
      float face = pow(clamp(dot(n, L) * 0.58 + 0.42, 0.0, 1.0), 1.6) * mix(0.55, 1.12, smoothstep(0.0, 0.85, alto));
      float beira = pow(clamp(dot(n, B) * 0.8 + 0.2, 0.0, 1.0), 1.6) + pow(1.0 - abs(n.z), 3.0) * max(dot(n.xy, B.xy), 0.0);
      vec3 c = ambiente * (0.72 + 0.28 * clamp(n.y * 0.5 + 0.5, 0.0, 1.0))
             + corLuz * face * mix(0.30, 1.0, luz)
             + corBorda * beira * forcaBorda * mix(0.35, 1.0, rim) * (1.0 - alto * 0.65);
      float a = 1.0 - exp(-dens * passo * 34.0);
      soma += transm * a * c;
      transm *= 1.0 - a;
      if (transm < 0.012) { transm = 0.0; break; }
    }
    t += passo;
    if (ro.z + rd.z * t < -1.0) break;
  }
  float alfa = 1.0 - transm;
  vec3 c = alfa > 0.0 ? soma / alfa : vec3(0.0);
  c = c * (1.0 + c / 2.4) / (1.0 + c);                        // segura os brancos sem achatar
  c = pow(clamp(c * 1.12, 0.0, 1.0), vec3(1.0 / 2.2));
  cor = vec4(c, alfa);
}
"""

PAGINA = r"""
<canvas id="c"></canvas>
<script>
window.render = function (shader, w, h, u) {
  const cv = document.getElementById("c"); cv.width = w; cv.height = h;
  const g = cv.getContext("webgl2", { premultipliedAlpha: false, preserveDrawingBuffer: true, alpha: true });
  const compila = (tipo, fonte) => { const s = g.createShader(tipo); g.shaderSource(s, fonte); g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s)); return s; };
  const pr = g.createProgram();
  g.attachShader(pr, compila(g.VERTEX_SHADER, "#version 300 es\nvoid main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.0-1.0, 0.0, 1.0); }"));
  g.attachShader(pr, compila(g.FRAGMENT_SHADER, shader));
  g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(pr));
  g.useProgram(pr);
  // textura 3D de ruído com semente fixa: a nuvem sai sempre igual
  const N = 64, dados = new Uint8Array(N * N * N);
  let s = 20261201;
  const al = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const G = 16, grade = Float32Array.from({ length: G * G * G }, al);
  const gv = (x, y, z) => grade[((z % G) * G + (y % G)) * G + (x % G)];
  const suave = (t) => t * t * (3 - 2 * t), lerp = (a, b, t) => a + (b - a) * t;
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const fx = x * G / N, fy = y * G / N, fz = z * G / N, ix = fx | 0, iy = fy | 0, iz = fz | 0;
    const tx = suave(fx - ix), ty = suave(fy - iy), tz = suave(fz - iz);
    const v = lerp(
      lerp(lerp(gv(ix, iy, iz), gv(ix + 1, iy, iz), tx), lerp(gv(ix, iy + 1, iz), gv(ix + 1, iy + 1, iz), tx), ty),
      lerp(lerp(gv(ix, iy, iz + 1), gv(ix + 1, iy, iz + 1), tx), lerp(gv(ix, iy + 1, iz + 1), gv(ix + 1, iy + 1, iz + 1), tx), ty), tz);
    dados[(z * N + y) * N + x] = Math.round(v * 255);
  }
  const tx = g.createTexture(); g.bindTexture(g.TEXTURE_3D, tx);
  g.texImage3D(g.TEXTURE_3D, 0, g.R8, N, N, N, 0, g.RED, g.UNSIGNED_BYTE, dados);
  for (const [p, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.REPEAT], [g.TEXTURE_WRAP_T, g.REPEAT], [g.TEXTURE_WRAP_R, g.REPEAT]]) g.texParameteri(g.TEXTURE_3D, p, v);
  const loc = (n) => g.getUniformLocation(pr, n);
  g.uniform2f(loc("tela"), w, h);
  g.uniform3fv(loc("corLuz"), u.luz); g.uniform3fv(loc("corCeu"), u.ceu); g.uniform3fv(loc("corChao"), u.chao);
  g.uniform3fv(loc("corBorda"), u.borda); g.uniform1f(loc("forcaBorda"), u.forca); g.uniform1f(loc("absorve"), u.absorve);
  g.viewport(0, 0, w, h); g.enable(g.SCISSOR_TEST);
  // em faixas, para o navegador não achar que travou
  for (let y = 0; y < h; y += 40) { g.scissor(0, y, w, 40); g.drawArrays(g.TRIANGLES, 0, 3); g.finish(); }
  return cv.toDataURL("image/png");
};
</script>
"""


def retocar(img, centro=(131, 337), raio=16):
    """Suaviza um pontinho rosa que a luz de trás deixa vazar no lado esquerdo."""
    import numpy as np
    from PIL import Image
    a = np.asarray(img.convert("RGBA")).astype(float)
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    d = np.hypot(xx - centro[0], yy - centro[1])
    anel = (d > raio) & (d < raio + 7) & (a[..., 3] > 120)
    cor = np.median(a[anel][:, :3], axis=0)
    peso = np.clip((raio - d) / (raio * .6), 0, 1)[..., None]
    a[..., :3] = a[..., :3] * (1 - peso) + cor * peso
    return Image.fromarray(a.round().astype("uint8"), "RGBA")

def main():
    destino = "/tmp/render" if TESTE else os.path.join(RAIZ, "docs", "img")
    os.makedirs(destino, exist_ok=True)
    largura, altura = (480, 320) if TESTE else (1440, 960)
    nomes = [a for a in sys.argv[1:] if a in CLIMAS] or (["sol"] if TESTE else list(CLIMAS))
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome",
                              args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                                    "--ignore-gpu-blocklist", "--disable-gpu-watchdog"])
        for nome in nomes:
            inicio = time.time()
            pg = b.new_page()
            pg.set_default_timeout(0)
            pg.set_content(PAGINA)
            url = pg.evaluate("([s, w, h, u]) => window.render(s, w, h, u)", [SHADER, largura, altura, CLIMAS[nome]])
            pg.close()
            img = Image.open(io.BytesIO(base64.b64decode(url.split(",", 1)[1]))).convert("RGBA")
            if TESTE:
                img.save(os.path.join(destino, f"nuvi-{nome}.png"))
            else:
                # reduzir de 1440 para 960 px alisa o grão; o corte é igual em todos os climas
                img = img.resize((960, 640), Image.LANCZOS)
                img.paste((0, 0, 0, 0), (897, 0, 960, 640))        # apaga um floquinho solto à direita
                img = retocar(img.crop((76, 72, 916, 536)))
                img.save(os.path.join(destino, f"nuvi-{nome}.webp"), "WEBP", quality=82, method=6, alpha_quality=90)
            print(f"{nome}: {time.time() - inicio:.0f} s, caixa {img.getbbox()}")
        b.close()


if __name__ == "__main__":
    main()
