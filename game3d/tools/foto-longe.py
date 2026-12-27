"""Põe as fotos de foto-longe.js nos ladrilhos de tex/longe.webp e atualiza src/flora-meta.js.
Uso: python foto-longe.py <fotos-longe.json> <longe.webp de origem> <longe.webp de saída> <flora-meta.js>"""
import sys, json, base64, re
import numpy as np
from PIL import Image
J, DE, PARA, META = sys.argv[1:5]
d = json.load(open(J)); X = np.asarray(Image.open(DE).convert('RGBA')).astype('f4') / 255
if X.shape[0] < 2560: X = np.concatenate([X, np.zeros((2560 - X.shape[0], 2048, 4), 'f4')])  # 8 colunas x 5 fileiras
for k, b in d['fotos']:
    t = np.frombuffer(base64.b64decode(b), 'u1').reshape(512, 256, 4).astype('f4') / 255; cx, cy = k % 8, k // 8
    # a cor da folha escorre para fora do recorte, senão a borda fica escura quando a foto diminui
    al = t[..., 3:4] > .35; col = np.where(al, t[..., :3], 0); w = al.astype('f4')
    for r in range(8):
        s = 2 ** r; a, ww = col * w, w.copy()
        for ax in (0, 1): a = a + np.roll(a, s, ax) + np.roll(a, -s, ax); ww = ww + np.roll(ww, s, ax) + np.roll(ww, -s, ax)
        m = (w == 0) & (ww > 0); col = np.where(m, a / np.maximum(ww, 1e-6), col); w = np.where(m, 1, w)
    t[..., :3] = col; X[cy * 512:(cy + 1) * 512, cx * 256:(cx + 1) * 256] = t
Image.fromarray((np.clip(X, 0, 1) * 255 + .5).astype('u1')).save(PARA, quality=88, exact=True, method=6)
s = open(META, encoding='utf-8').read(); i = s.index('{'); L = json.loads(s[i:s.rindex('}') + 1]); L.update(d['tam'])
open(META, 'w', encoding='utf-8', newline='').write(s[:i] + json.dumps(L) + ';\n')
