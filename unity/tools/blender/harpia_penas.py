"""Textura das penas da harpia de asas abertas (harpia_asas_d.jpg). Cores tiradas da textura do modelo pousado.
Uso: python harpia_penas.py <saida.jpg>
Quadros de 256 de largura; a base da pena fica embaixo. Fila de cima, 1024 de altura: penas de voo; do meio e de baixo, 512: coberteiras e pele."""
import sys
import numpy as np
from PIL import Image

LADO = 2048; rng = np.random.default_rng(7)
ESC, CIN, CLA = np.array([50, 52, 55.]), np.array([96, 98, 101.]), np.array([203, 200, 194.])


def ruido(h, w, ny, nx):
    a = rng.random((ny, nx)).astype('f4'); return np.asarray(Image.fromarray(a).resize((w, h), Image.BICUBIC))


def pena(h, base, barras=0, cor_barra=ESC, ponta=None, borda=None, forca=1., largura=.42, pintas=False):
    w = 256; t = np.linspace(1, 0, h)[:, None] * np.ones((1, w)); u = np.linspace(-1, 1, w)[None] * np.ones((h, 1))
    c = np.ones((h, w, 3)) * base
    c *= (1 + .10 * (ruido(h, w, 5, 3) - .5))[..., None]
    # barbas: riscos finos que saem da haste para a ponta
    c *= (1 + .05 * np.sin((t * h / 11 - abs(u) * 9) * 2) * (ruido(h, w, 40, 8)))[..., None]
    def pinta(m, cor): nonlocal c; m = np.clip(m, 0, 1)[..., None]; c = c * (1 - m) + np.asarray(cor) * m
    if barras:
        f = (t + .035 * abs(u) + .012 * (ruido(h, w, 14, 6) - .5)) * barras; k = abs(f % 1 - .5) * 2
        m = np.clip((largura - k) / .10 + .5, 0, 1) * np.clip((t - .10) / .06, 0, 1)
        if pintas: m *= np.clip((.8 - abs(u)) / .2, 0, 1)
        pinta(m * forca, cor_barra)
    if ponta is not None: pinta((t - .86 + .04 * abs(u)) / .05, ponta)
    if borda is not None: pinta(np.clip((np.maximum(abs(u), (t - .80) / .2) - .80) / .2, 0, 1) * .75, borda)
    c *= (1 - .22 * np.clip((.22 - t) / .22, 0, 1))[..., None]                       # sombra onde a pena de cima cobre
    haste = np.clip(1 - abs(u) / (.035 * (1.15 - t)), 0, 1); pinta(haste * .55, base * .55 if base.mean() > 130 else base * 1.6)
    return c


A = np.zeros((LADO, LADO, 3))
def poe(col, fila, im): y = (0, 1024, 1536)[fila]; A[y:y + im.shape[0], col * 256:col * 256 + 256] = im
for i in (0, 1):
    poe(0 + i, 0, pena(1024, ESC * 1.05, 6, ESC * .62, ESC * .6, forca=.75))                       # primária, por cima
    poe(2 + i, 0, pena(1024, CLA * .93, 6, ESC * .85, ESC * .75, largura=.40))            # primária, por baixo
    poe(4 + i, 0, pena(1024, ESC * 1.2, 5, ESC * .7, ESC * .7, borda=CIN, forca=.7))               # secundária, por cima
    poe(6 + i, 0, pena(1024, CLA * .95, 5, ESC * .9, ESC * .8, largura=.40))              # secundária, por baixo
for i in range(3): poe(i, 1, pena(512, ESC * (1.0 + .13 * i), borda=CIN * (.88 + .1 * i)))         # coberteiras de cima
for i in range(3): poe(3 + i, 1, pena(512, CLA * (.96 + .03 * i), (0, 2.6, 3.4)[i], ESC * 1.1, forca=.9, largura=.3, pintas=True))  # forro da asa
poe(0, 2, np.ones((512, 256, 3)) * ESC); poe(1, 2, np.ones((512, 256, 3)) * CLA * .85)             # pele da asa: cima e baixo
poe(6, 1, pena(512, ESC * .95, 3.6, CIN * 1.15, largura=.34)); poe(7, 1, pena(512, ESC * .95, 3.6, CLA * .9, largura=.52))  # cauda: cima e baixo
for c in range(2, 8): poe(c, 2, pena(512, ESC))
Image.fromarray(np.clip(A, 0, 255).astype('u1')).save(sys.argv[1], quality=90)
