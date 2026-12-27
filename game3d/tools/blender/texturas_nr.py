"""Relevo + aspereza num arquivo só (nome_nr.webp): R, G = normal OpenGL, B = aspereza.
Uso: python texturas_nr.py <pasta com os mapas do Poly Haven, 1k> <www/assets/tex>
Os mapas chegam como <asset>__<...nor_gl>.jpg e <asset>__<...arm>.jpg (CC0)."""
import sys, os
import numpy as np
from PIL import Image, ImageFilter
PH, O = sys.argv[1:3]
def salva(nome, n, r, alvo, faixa, s, q):
    n = np.asarray(n.resize((s, s), Image.LANCZOS), 'f4'); r = np.asarray(r.resize((s, s), Image.LANCZOS), 'f4') / 255
    r = np.clip(alvo + (r - r.mean()) * faixa, 0.12, 1)  # média na aspereza de referência do padrão visual
    p = f'{O}/{nome}_nr.webp'
    Image.fromarray(np.dstack([n[..., 0], n[..., 1], r * 255]).round().astype('u1')).save(p, quality=q, method=6)
    print(nome, s, os.path.getsize(p) // 1024, 'KB')
def ph(nome, asset, alvo, s=512, q=78, pre='', faixa=1.0):
    salva(nome, Image.open(f'{PH}/{asset}__{pre}nor_gl.jpg').convert('RGB'), Image.open(f'{PH}/{asset}__{pre}arm.jpg').convert('RGB').split()[1], alvo, faixa, s, q)
ph('chao_folhas', 'leaves_forest_ground', 0.85, 1024, 72); ph('chao_lama', 'brown_mud', 0.8, 1024, 74); ph('chao_rocha', 'mossy_rock', 0.78, 1024, 72)
ph('chao_musgo', 'forest_leaves_03', 0.88); ph('chao_areia', 'aerial_beach_01', 0.9); ph('chao_capim', 'grass_ground', 0.85)
for k, v in {'casca_clara': 'palm_tree_bark', 'casca_rugosa': 'tree_bark_03', 'casca_escura': 'jolcham_oak_bark_01', 'casca_palmeira': 'palm_bark'}.items(): ph(k, v, 0.85)
for a in ('anthurium_botany_01', 'calathea_orbifolia_01', 'fern_02'): ph(f'scan_{a}_S', a, 0.5)
ph('scan_potted_plant_02_S', 'potted_plant_02', 0.5, pre='leaves_'); ph('scan_pachira_aquatica_01_S', 'pachira_aquatica_01', 0.5, pre='leaves_'); ph('scan_pachira_aquatica_01_B', 'pachira_aquatica_01', 0.85, pre='bark_')
for a, r in (('rock_moss_set_02', 0.8), ('boulder_01', 0.75), ('dead_tree_trunk', 0.85), ('dead_tree_trunk_02', 0.85)): ph(f'scan_{a}_R', a, r)
# o atlas de folhas é uma montagem nossa: relevo tirado da própria foto (nervuras claras sobem)
im = Image.open(f'{O}/folhagem.webp').convert('RGBA'); rgb = np.asarray(im, 'f4') / 255; a = rgb[..., 3]
l = rgb[..., :3] @ np.array([.3, .6, .1], 'f4')
def borra(x, s): return np.asarray(Image.fromarray((np.clip(x, 0, 1) * 255).astype('u1')).filter(ImageFilter.GaussianBlur(s)), 'f4') / 255
m = np.maximum(borra(a, 9), .02); h = borra(l, 1.2) - borra(l * a, 9) / m
h = np.where(a > .4, h, 0); gy, gx = np.gradient(h); k = 7.0 * im.width / 1024
nx, ny = -gx * k, gy * k; z = 1 / np.sqrt(1 + nx**2 + ny**2)
n = np.dstack([nx * z, ny * z, z]) * 127.5 + 127.5
salva('folhagem', Image.fromarray(n.round().clip(0, 255).astype('u1')), Image.fromarray(((.5 - h * 1.5).clip(0, 1) * 255).astype('u1')), 0.5, 1.0, im.width if im.width <= 1024 else 1024, 78)
