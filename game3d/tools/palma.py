# Pinta a folha de palmeira (célula "palma" do atlas) e a casca com anéis (casca_anel). Tudo desenhado por conta própria,
# menos o fundo da casca, que vem de casca_clara (CC0). Uso: python tools/palma.py   (pasta game3d)
import numpy as np, math, random
from PIL import Image
T = 'www/assets/tex/'; R = random.Random(7); K = 2; W, H = 1024 * K, 512 * K
cor = np.zeros((H, W, 3), np.float32); alfa = np.zeros((H, W), np.float32); nrm = np.zeros((H, W, 2), np.float32); prof = np.full((H, W), -1.0, np.float32)
def fita(pts, larg, base, ponta, z, dobra=0.55):
    # fita afinada ao longo de uma curva, dobrada em V na nervura
    for (x0, y0), (x1, y1), i in zip(pts[:-1], pts[1:], range(len(pts))):
        n = len(pts) - 1; w0, w1 = larg(i / n), larg((i + 1) / n); m = max(w0, w1) + 2; dx, dy = x1 - x0, y1 - y0; L = math.hypot(dx, dy) + 1e-6
        a, b = max(0, int(min(x0, x1) - m)), min(W, int(max(x0, x1) + m) + 1); c, d = max(0, int(min(y0, y1) - m)), min(H, int(max(y0, y1) + m) + 1)
        if a >= b or c >= d: continue
        Y, X = np.mgrid[c:d, a:b].astype(np.float32); u = np.clip(((X - x0) * dx + (Y - y0) * dy) / (L * L), 0, 1); s = ((X - x0) * -dy + (Y - y0) * dx) / L
        dist = np.hypot(X - x0 - u * dx, Y - y0 - u * dy); w = w0 + (w1 - w0) * u; ok = (dist <= w) & (prof[c:d, a:b] <= z)
        t = (i + u) / n; q = s / np.maximum(w, .5); k = (0.86 + 0.22 * np.where(q > 0, 1, -0.6) * dobra + 0.30 * np.exp(-(q * 5) ** 2) - 0.10 * np.abs(q)); k *= 0.62 + 0.38 * np.minimum(1, t * 4)
        col = (np.array(base) * (1 - t)[..., None] + np.array(ponta) * t[..., None]) * k[..., None]
        cor[c:d, a:b][ok] = col[ok]; alfa[c:d, a:b][ok] = 1; prof[c:d, a:b][ok] = z
        sg = np.where(q > 0, 1, -1) * dobra * 0.7; nrm[c:d, a:b][ok] = np.stack([-dy / L * sg, dx / L * sg], -1)[ok]
cy = 256 * K; N = 62
raque = lambda t: (20 * K + t * 985 * K, cy + 3 * K * math.sin(t * 3))
for lado in (-1, 1):
    for i in range(N):
        t = 0.075 + 0.925 * (i + 0.35 * R.random()) / N
        L = K * 232 * min(1, 0.55 + 4.2 * (t - .075)) * (1 - max(0, t - .45) ** 1.6 * 2.0) * R.uniform(.90, 1.06); ang = math.radians(74 - 46 * t + R.uniform(-5, 5)); x, y = raque(t); pts = [(x, y)]
        for s in range(9):
            a = ang - math.radians(20) * (s / 8) ** 1.5 + R.uniform(-.02, .02); x += math.cos(a) * L / 9; y += lado * math.sin(a) * L / 9; pts.append((x, y))
        w = K * R.uniform(5.4, 6.8) * (1 - .35 * t); g = R.uniform(.80, 1.18); b = np.array((52, 82, 24)) * g; p = np.array((58, 88, 28)) * g
        if R.random() < .16: p = np.array((128, 104, 44)) * g
        fita(pts, lambda q, w=w: max(.8, w * min(1, .35 + 3 * q) * (1 - q ** 3.2)), b, p, R.random())
fita([raque(i / 24) for i in range(25)], lambda q: K * (7.5 - 5.5 * q), (112, 118, 58), (92, 112, 44), 2, .2)
def reduz(a): return a.reshape(H // K, K, W // K, K, -1).mean((1, 3))
A = reduz(alfa); C = reduz(cor * alfa[..., None]) / np.maximum(A, 1e-3); N2 = reduz(nrm * alfa[..., None]) / np.maximum(A, 1e-3); C = np.where(A > 0.02, C, (50, 76, 24))
atl = np.array(Image.open(T + 'folhagem.webp').convert('RGBA')); atl[1024:1536, 0:1024, :3] = np.clip(C, 0, 255); atl[1024:1536, 0:1024, 3] = A[..., 0] * 255
Image.fromarray(atl).save(T + 'folhagem.webp', quality=93, method=6, exact=True)
nr = Image.open(T + 'folhagem_nr.webp').convert('RGB'); q = nr.size[0] / 2048; n = np.array(nr); y0, y1, x1 = int(1024 * q), int(1536 * q), int(1024 * q)
peq = np.array(Image.fromarray(np.uint8(np.clip(128 + 127 * np.dstack([N2, np.zeros_like(A)]), 0, 255))).resize((x1, y1 - y0), Image.LANCZOS)); n[y0:y1, :x1, :2] = peq[..., :2]
Image.fromarray(n).save(T + 'folhagem_nr.webp', quality=88, method=6)
# casca: anéis (cicatrizes de folha) desiguais, com o degrau em relevo
c = np.array(Image.open(T + 'casca_clara.webp').convert('RGB').resize((512, 512)), np.float32); c = c * .45 + np.roll(c, 170, 1) * .30 + np.roll(c[:, ::-1], 90, 0) * .25
Y, X = np.mgrid[0:512, 0:512]; r = np.random.default_rng(3); alt = np.zeros((512, 512)); esc = np.ones((512, 512)); f = 2 * np.pi * X / 512
for i in range(9):
    y = (i + .5 + r.uniform(-.17, .17)) * 512 / 9 + 3.2 * np.sin(f + r.uniform(0, 6)) + 1.6 * np.sin(3 * f + r.uniform(0, 6)); d = (Y - y + 256) % 512 - 256
    alt += 1.0 * np.exp(-(d / 4.5) ** 2) - .8 * np.exp(-((d - 8) / 4) ** 2); esc *= 1 - .24 * np.exp(-((d - 6) / 3.5) ** 2) * (.55 + .45 * np.sin(2 * f + i * 2.1)); esc *= 1 + .14 * np.exp(-(d / 4) ** 2)
fino = c.mean(-1); fino = (fino - fino.mean()) / 60; alt += .30 * fino; gx = np.roll(alt, -1, 1) - np.roll(alt, 1, 1); gy = np.roll(alt, -1, 0) - np.roll(alt, 1, 0)
Image.fromarray(np.uint8(np.clip(c * esc[..., None], 0, 255))).save(T + 'casca_anel.webp', quality=90)
base = np.array(Image.open(T + 'casca_rugosa_nr.webp').convert('RGB').resize((512, 512)))
Image.fromarray(np.uint8(np.clip(np.dstack([128 - 42 * gx, 128 - 42 * gy, np.full((512, 512), base[..., 2].mean()) + 12 * fino]), 0, 255))).save(T + 'casca_anel_nr.webp', quality=92)
