"""Passo 1 da harpia para o navegador: tira do .blend (feito por unity/tools/blender/harpia_voo.py) os triângulos do corpo.
Uso: blender -b --factory-startup harpia.blend -P malha.py -- <saida.npz>"""
import bpy, sys
import numpy as np

o = bpy.data.objects['malha']; me = o.data; me.calc_loop_triangles(); rig = bpy.data.objects['esqueleto']
def pega(col, attr, k, t='f4'): a = np.empty(len(col) * k, t); col.foreach_get(attr, a); return a.reshape(-1, k) if k > 1 else a
tl, tv, mi = pega(me.loop_triangles, 'loops', 3, 'i4'), pega(me.loop_triangles, 'vertices', 3, 'i4'), pega(me.loop_triangles, 'material_index', 1, 'i4')
corpo = mi == [m.name for m in me.materials].index('harpia')
nomes = [g.name for g in o.vertex_groups]; W = np.zeros((len(me.vertices), len(nomes)), 'f4')
for v in me.vertices:
    for g in v.groups: W[v.index, g.group] = g.weight
np.savez_compressed(sys.argv[-1], pos=pega(me.vertices, 'co', 3), nor=pega(me.vertices, 'normal', 3), uv=pega(me.uv_layers[0].data, 'uv', 2)[tl[corpo]], tri=tv[corpo], W=W, nomes=np.array(nomes),
                    ossos=np.array([[*b.head_local, *b.tail_local] for b in rig.data.bones]), osso_nome=np.array([b.name for b in rig.data.bones]))
print('MALHA', corpo.sum(), 'triangulos do corpo de', len(mi))
