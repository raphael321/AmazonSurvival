"""Empacota as texturas (Poly Haven / ambientCG, CC0) em webp para o jogo.
Uso: python3 texturas.py <ph> <build> <www/assets/tex>"""
import sys, os, glob
import numpy as np
from PIL import Image
PH, B, O = sys.argv[1:4]; os.makedirs(O, exist_ok=True); tot = 0
def save(im, name, q=80):
    global tot; p = f'{O}/{name}.webp'; im.save(p, quality=q, method=6, exact=True); tot += os.path.getsize(p); print(name, im.size, os.path.getsize(p)//1024, 'KB')
def op(p, s, mode='RGB'): return Image.open(p).convert(mode).resize((s, s), Image.LANCZOS)
save(Image.open(B+'/atlas.png'), 'folhagem', 84); save(Image.open(B+'/longe.png'), 'longe', 80)
for k, v in {'casca_clara':'palm_tree_bark','casca_rugosa':'tree_bark_03','casca_escura':'jolcham_oak_bark_01','casca_palmeira':'palm_bark'}.items():
    save(op(f'{PH}/t/{v}_d.jpg', 512), k, 78); save(op(f'{PH}/t/{v}_n.jpg', 512), k+'_n', 72)
for k, v in {'chao_folhas':'leaves_forest_ground','chao_musgo':'forest_leaves_03','chao_lama':'brown_mud','chao_areia':'aerial_beach_01','chao_rocha':'mossy_rock','chao_capim':'grass_ground'}.items():
    save(op(f'{PH}/t/{v}_d.jpg', 1024), k, 72)
save(op(f'{PH}/t/leaves_forest_ground_n.jpg', 1024), 'chao_folhas_n', 66); save(op(f'{PH}/t/mossy_rock_n.jpg', 512), 'chao_rocha_n', 70)
def scan(asset, tag, stem=None, s=512):
    fs = glob.glob(f'{PH}/m/{asset}/textures/{stem or asset}*'); d = [f for f in fs if '_diff' in f][0]; a = [f for f in fs if 'alpha' in f.lower() or 'opacity' in f.lower() or 'mask' in f.lower()]
    im = op(d, s); 
    if a: v = np.asarray(Image.open(a[0]).convert('I') if Image.open(a[0]).mode.startswith('I') else Image.open(a[0]).convert('L'), 'f4'); im.putalpha(Image.fromarray((v*255/max(v.max(), 1)).astype('u1')).resize((s, s), Image.LANCZOS))
    elif d.endswith('.png') and Image.open(d).mode == 'RGBA': im = op(d, s, 'RGBA')
    save(im, f'scan_{asset}_{tag}', 80); print('   alfa' if im.mode == 'RGBA' else '   sem alfa', os.path.basename(d))
for a, t, st in (('anthurium_botany_01','S',None),('calathea_orbifolia_01','S',None),('fern_02','S',None),('potted_plant_02','S','potted_plant_02_leaves'),('pachira_aquatica_01','B','pachira_aquatica_01_bark'),('pachira_aquatica_01','S','pachira_aquatica_01_leaves'),('rock_moss_set_02','R',None),('dead_tree_trunk','R',None),('dead_tree_trunk_02','R',None),('boulder_01','R',None)): scan(a, t, st)
Image.MAX_IMAGE_PIXELS = None
sk = Image.open(f'{PH}/sky/kloofendal_48d_partly_cloudy_puresky.jpg'); w, h = sk.size; save(sk.crop((0, 0, w, h//2)).resize((3072, 768), Image.LANCZOS), 'ceu', 82)
print('TOTAL', tot//1024, 'KB')
