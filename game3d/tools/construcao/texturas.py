"""As sete camadas das construções (cor e relevo + aspereza) em webp. Madeira, palha e pedra: fotos CC0 do Poly Haven;
corda, topo de tora e tecido: desenhados aqui.
Uso: blender -b --factory-startup -P tools/construcao/texturas.py -- <pasta das fotos> www/assets/tex"""
import bpy, os, sys
import numpy as np
FOTOS, SAI = sys.argv[sys.argv.index('--') + 1:]; os.makedirs(SAI, exist_ok=True)
N = 1024; Y, X = np.mgrid[0:N, 0:N] / N; T = 2 * np.pi; rs = np.random.default_rng(5)

def le(n):
    im = bpy.data.images.load(os.path.abspath(f'{FOTOS}/{n}.jpg')); im.colorspace_settings.name = 'Non-Color'
    if im.size[0] != N: im.scale(N, N)
    a = np.empty(N * N * 4, 'f4'); im.pixels.foreach_get(a); return a.reshape(N, N, 4)[..., :3].astype('f8')
def grava(a, n, q):
    im = bpy.data.images.new(n, N, N, alpha=False); im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.dstack([np.clip(a, 0, 1), np.ones((N, N))]).astype('f4').ravel()); im.update()
    im.file_format = 'WEBP'; p = os.path.abspath(f'{SAI}/obra_{n}.webp'); im.save(filepath=p, quality=q); print(n, os.path.getsize(p) // 1024, 'KB')
def ruido(fx, fy, oit=4): # ruído que emenda nas bordas
    F = np.fft.fft2(rs.standard_normal((N, N))); u, v = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N); s = 0
    for o in range(oit): s = s + 0.55 ** o * (lambda z: z / z.std())(np.fft.ifft2(F * np.exp(-((u / (fx * 2 ** o)) ** 2 + (v / (fy * 2 ** o)) ** 2))).real)
    return s / np.abs(s).max()
def relevo(h, f): # altura -> normal com Y para cima (a linha 0 é a de baixo da imagem)
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * f; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * f; l = np.sqrt(dx * dx + dy * dy + 1)
    return -dx / l * .5 + .5, -dy / l * .5 + .5
cinza = lambda c: c @ [.3, .59, .11]
def foto(n, tinta=(1, 1, 1), sat=1, r0=.84):
    c = le(n + '_d'); g = cinza(c)[..., None]; c = (g + (c - g) * sat) * tinta; m = le(n + '_n'); l = cinza(c)
    grava(c, n, 82); grava(np.dstack([m[..., 0], m[..., 1], np.clip(r0 - (l - l.mean()) * .5, .55, 1)]), n + '_nr', 80)
def feita(n, cor, h, f, r):
    nx, ny = relevo(h, f); grava(cor, n, 84); grava(np.dstack([nx, ny, r]), n + '_nr', 80)

foto('tabua', (1.08, 1.02, .95), .8); foto('tronco', (1.0, .95, .87), 1.1, .88); foto('pedra', (1, 1, .97), .9, .8)
foto('palha', (1.28, 1.08, .74), 1.0, .9) # a foto é de palha velha e cinza: aqui ela ainda guarda o amarelo
# corda: três cordões torcidos ao longo de v, com fibras soltas
fase = X * 3 + Y * 5; cord = np.abs(np.sin(np.pi * fase)) ** .6; fib = ruido(60, 9); fio = .5 + .5 * np.sin(T * (X * 26 - Y * 9) + 5 * fib)
h = cord * .8 + fio * .13 + fib * .1; k = (.38 + .62 * cord) * (.86 + .2 * fio + .22 * fib)
feita('corda', np.dstack([.66 * k, .53 * k, .35 * k]), h, 16, np.full((N, N), .93))
# topo: anéis fora de centro, rachaduras do cerne para a casca, borda escura
dx, dy = X - .5, Y - .5; a = np.arctan2(dy, dx); d = np.hypot(dx, dy) * 2 * (1 + .05 * np.sin(2 * a + 1) + .03 * np.sin(3 * a)); g = ruido(5, 5)
an = d * 15 + g * .8; anel = (an % 1) ** 2.2; ra = sum(np.clip(1 - np.abs(np.angle(np.exp(1j * (a - o + .15 * g)))) * d * 34 / w, 0, 1) * (d > i) * np.clip((e - d) * 6, 0, 1) for o, w, i, e in [(.4, 1, .05, .95), (2.3, .7, .12, .8), (3.9, 1.1, .02, 1.), (5.2, .6, .3, .9), (1.4, .5, .4, .97)])
ra = np.clip(ra, 0, 1); gr = ruido(150, 150, 2); k = (1 - .3 * anel) * (1 - .8 * ra) * (1 + .16 * gr) * np.where(d > .93, .45, 1) * (1 - .22 * np.clip(.4 - d, 0, 1) * 2)
feita('topo', np.dstack([.60 * k, .455 * k, .30 * k]), -.35 * anel - 2.2 * ra + .2 * gr, 5, .86 + .1 * ra)
# tecido da rede: trama de algodão cru com listras tingidas de urucum e jenipapo
tr = np.sin(T * X * 96) * np.sin(T * Y * 96); tra = np.maximum(np.sin(T * X * 96) * (np.sin(T * Y * 48) > 0), np.sin(T * Y * 96) * (np.sin(T * X * 48) > 0)); g = ruido(12, 12)
lis = lambda c, w: np.clip((w - np.abs(((Y - c + .5) % 1) - .5)) * 240, 0, 1)[..., None]
c = np.ones((N, N, 3)) * [.72, .645, .50]
for o in (.18, .82): c = c * (1 - lis(o, .055)) + np.array([.50, .16, .085]) * lis(o, .055); c = c * (1 - lis(o + .085, .012)) + np.array([.12, .13, .17]) * lis(o + .085, .012); c = c * (1 - lis(o - .085, .012)) + np.array([.12, .13, .17]) * lis(o - .085, .012)
feita('tecido', c * (.78 + .2 * tra + .1 * g)[..., None], tra * .5 + g * .3, 5, np.full((N, N), .95))
