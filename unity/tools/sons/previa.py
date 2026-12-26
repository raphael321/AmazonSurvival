#!/usr/bin/env python3
"""Monta previas/sons.mp4: uma volta pelo jogo só com o som, na mesma mixagem do Som.cs (distância, alcance, volumes).
Uso: python3 previa.py   (precisa de numpy, Pillow e ffmpeg)"""
import glob, os, re, subprocess, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFont
AQUI = os.path.dirname(os.path.abspath(__file__)); SONS = os.path.join(AQUI, '../../Assets/AmazonSurvival/Sons'); SAI = os.path.join(AQUI, '../../previas/sons.mp4')
SR = 44100; G = .8; rng = np.random.default_rng(11)
def le(f):
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).reshape(-1, 2)
    return x
B = {}
for f in sorted(glob.glob(SONS + '/*.ogg')): B.setdefault(re.sub(r'_\d+$', '', os.path.basename(f)[:-4]), []).append(le(f))
CENAS = [(0, 'Mata de dia', 'aves, cigarras, vento nas folhas e a harpia'), (14, 'Andando e correndo', 'folha seca, capim, lama'), (25, 'Chegando ao rio', 'areia, água rasa, mergulho, nado e beber'),
         (39, 'Derrubando uma árvore', 'machado, estalos, queda e coleta'), (55, 'Construindo a casa', 'martelo, porta, baú, comida e fogueira'), (67, 'Noite', 'sapos, rãs e a fogueira'),
         (79, 'A onça', 'a mata se cala antes do ataque'), (92, 'Pycnonemosaurus', ''), (100, 'Amazonssauro', ''), (109, 'Oxalaia', ''), (118, 'Sucuri e cobra', ''), (125, 'Arco e flecha, pedra e ferramentas', '')]
FIM = 134; T = np.zeros((SR * FIM, 2)); ult = {}
def toca(t, nome, vol=1, dist=1.1, alcance=35, tom=1, varia=.07, lado=0, qual=None):
    g = B[nome]; i = rng.integers(len(g)) if qual is None else qual
    if qual is None and len(g) > 1 and ult.get(nome) == i: i = (i + 1) % len(g)
    ult[nome] = i; a = g[i]; p = tom * rng.uniform(1 - varia, 1 + varia); q = np.arange(0, len(a) - 1, p); a = np.stack([np.interp(q, np.arange(len(a)), a[:, c]) for c in (0, 1)], 1)
    x = min(1, dist / alcance); v = vol * (1 - x) ** 2 / (1 + 5 * x); j = int(t * SR); m = min(len(a), len(T) - j); T[j:j + m] += a[:m] * v * np.array([min(1, 1 - lado), min(1, 1 + lado)])
def fundo(nome, pontos, pan=0):
    a = B[nome][0]; a = np.resize(a, (len(T), 2)) if len(a) >= len(T) else np.concatenate([a] * (len(T) // len(a) + 1))[:len(T)]
    T[:] += a * np.interp(np.arange(len(T)) / SR, [p[0] for p in pontos], [p[1] for p in pontos])[:, None] * np.array([min(1, 1 - pan), min(1, 1 + pan)])
def anda(t, ate, piso, ritmo, forca):
    while t < ate: toca(t, 'passo_' + piso, forca, 1.9, 26); t += ritmo * rng.uniform(.96, 1.04)
M = .8
fundo('amb_dia', [(0, .85 * M), (55, .85 * M), (64, .6 * M), (68, 0), (90, 0), (92, .85 * M * .4), (117, .85 * M * .4), (124, .85 * M)])
fundo('amb_noite', [(0, 0), (64, 0), (69, .8 * M), (79, .8 * M), (81, .8 * M * .25), (90, .8 * M * .25), (92, 0)])
fundo('amb_vento', [(0, .3 * M), (6, .05), (11, .3 * M), (20, .05), (60, .25), (62, 0)]); fundo('amb_rio', [(0, 0), (23, 0), (27, .55 * M), (37, .7 * M), (41, 0)], .2)
for t, n, d, l, r in ((1.5, 'dia_japu', 24, -.6, 95), (4.6, 'dia_ave', 20, .5, 95), (8, 'harpia', 30, -.2, 130), (11.5, 'dia_pombo', 22, .7, 95), (16, 'dia_picapau', 26, -.5, 95), (21, 'dia_ave', 24, .3, 95), (44, 'dia_bugio', 40, .5, 150), (70, 'noite_sapo', 17, -.6, 95), (74, 'noite_ra', 18, .6, 95)): toca(t, n, M, d, r, 1, .05, l)
anda(14.2, 18, 'folha', .5, .7); anda(18, 20.5, 'capim', .5, .7); anda(20.5, 22.5, 'lama', .5, .7); anda(22.5, 25, 'folha', .31, 1); anda(25.2, 28, 'areia', .5, .7); anda(28, 30.3, 'agua', .52, .7)
toca(30.8, 'mergulho', 1, 1.9, 40)
for k in range(4): toca(32 + k * 1.15, 'nado', .65, 1.4, 25)
toca(36.9, 'bebe', .9, 1.1, 15)
for k in range(5): toca(39.6 + k * 1.05 - .15, 'golpe_ar', .9, 1.1, 18); toca(39.6 + k * 1.05, 'machado', 1, 2, 75)
toca(44.8, 'arvore_range', 1, 3.5, 90, 1, .02); toca(49.4, 'arvore_bate', 1, 5, 140); toca(52, 'colhe', .9, 1.5, 22); toca(53.4, 'pega', .9, 1.2, 20)
for k in range(3): toca(55.4 + k * 1.3, 'constroi', .9, 2.5, 45)
toca(59.6, 'porta_abre', .8, 2, 30); toca(61.2, 'porta_fecha', .8, 2, 30); toca(62.8, 'bau', .8, 1.8, 20); toca(64.6, 'come', .9, 1.1, 15)
fg = B['fogo'][0]; j = 62 * SR; k = 17 * SR; T[j:j + k] += np.concatenate([fg] * 9)[:k] * .9 * .45 * np.interp(np.arange(k), [0, SR, k - SR, k], [0, 1, 1, 0])[:, None]
toca(81.5, 'onca_ruge', 1, 12, 95, 1, .03, -.4, 0); toca(86, 'onca_ataca', 1, 2.5, 95, 1, .03, -.2); toca(86.5, 'dor', 1, 1, 25); toca(87.5, 'golpe_ar', .9); toca(87.7, 'acerto', 1, 2, 45); toca(87.8, 'onca_dor', .9, 2.5, 95, 1, .03); fundo('coracao', [(0, 0), (86.5, 0), (88, .5), (90.5, .5), (91.5, 0)])
for t, n, c in ((92, 'pycnonemosaurus', 7), (100, 'amazonssauro', 7), (109, 'oxalaia', 8)):
    for k in range(5): toca(t + .2 + k * .55, 'passo_bicho', .8, 14 - k * 1.8, 75, 8 / (c + 1.5) + .2)
    toca(t + 2.8, n + '_ruge', 1, 6, 170, 1, .02); toca(t + (6.6 if n[0] == 'p' else 7.4), n + '_ataca', 1, 3, 170, 1, .02)
toca(118.4, 'sucuri_ruge', 1, 2.5, 28); toca(121.8, 'cobra_ruge', 1, 1.5, 16); toca(123.8, 'cobra_ataca', 1, 1.2, 16)
toca(125.4, 'arco_puxa', .8, 1.1, 12); toca(126.4, 'arco_solta', 1, 1.1, 35); toca(126.8, 'flecha_crava', 1, 9, 55)
for k in range(3): toca(128 + k * .95, 'picareta', 1, 2, 60)
toca(131, 'quebra', 1, 1.1, 20); toca(132, 'fabrica', .8, 1.1, 20)
T *= G; pico = np.abs(T).max(); print(f'pico {20 * np.log10(pico):.1f} dB'); T *= .9 / pico
for a, (t, n, _) in enumerate(CENAS):
    f = CENAS[a + 1][0] if a + 1 < len(CENAS) else FIM; x = T[t * SR:f * SR].mean(1); print(f'{n:36s} media {20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9):6.1f} dB   pico {20 * np.log10(np.abs(x).max()):6.1f} dB')
# ---------- vídeo: o nome da cena e a onda ----------
W, H = 1280, 720; F = '/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf'
with tempfile.TemporaryDirectory() as d:
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', d + '/s.wav'], input=T.astype('<f4').tobytes(), check=True)
    lista = ''
    for a, (t, nome, sub) in enumerate(CENAS):
        im = Image.new('RGB', (W, H), (14, 26, 20)); D = ImageDraw.Draw(im); D.text((80, 90), 'AMAZON SURVIVAL', font=ImageFont.truetype(F % '-Bold', 22), fill=(201, 162, 78)); D.text((80, 150), nome, font=ImageFont.truetype(F % '-Bold', 52), fill=(238, 240, 232)); D.text((80, 226), sub, font=ImageFont.truetype(F % '', 28), fill=(168, 184, 170))
        for k in range(len(CENAS)): D.rounded_rectangle((80 + k * 94, 640, 80 + k * 94 + 84, 648), 4, fill=(201, 162, 78) if k <= a else (44, 62, 52))
        im.save(f'{d}/{a}.png'); f = CENAS[a + 1][0] if a + 1 < len(CENAS) else FIM; lista += f"file '{d}/{a}.png'\nduration {f - t}\n"
    open(d + '/l.txt', 'w').write(lista + f"file '{d}/{len(CENAS) - 1}.png'\n")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', d + '/l.txt', '-i', d + '/s.wav', '-filter_complex', f'[1:a]showwaves=s={W - 160}x260:mode=cline:rate=15:colors=0x7fbf8f:scale=sqrt[w];[0:v]fps=15,format=yuv420p[b];[b][w]overlay=80:330:shortest=1[v]', '-map', '[v]', '-map', '1:a', '-t', str(FIM), '-c:v', 'libx264', '-preset', 'fast', '-crf', '42', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', SAI], check=True)
