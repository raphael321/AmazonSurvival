"""Flora para o Unity: reaproveita game3d/tools/blender/flora.py com o dobro de folhas e troncos mais redondos.
Cada espécie vira um FBX com LOD0 (denso), LOD1 (versão do navegador) e LOD2 (duas fotos cruzadas).
Uso: python3 flora_unity.py <pasta ph> <atlas.png> <flora.json> <saida>"""
import sys, os, re, json
PH, ATLAS, META, SAIDA = sys.argv[1:5]; AQUI = os.path.dirname(os.path.abspath(__file__))
fonte = open(os.path.join(AQUI, '../../../game3d/tools/blender/flora.py')).read().split("if '--sem-longe' not in sys.argv:")[0]
os.makedirs(SAIDA, exist_ok=True)
def roda(q):
    s = fonte
    if q > 1:
        s = s.replace('for i in range(n):\n            z=1-(i+.5)/n*1.6', 'nn=int(n*6)\n        for i in range(nn):\n            z=1-(i+.5)/nn*1.6').replace('s=r*size*(', 's=r*size*.60*(')
        s = s.replace('pts=[A(*p) for p in pts]; n=len(pts)', 'sides=int(sides*2.4)+1; pts=[A(*p) for p in pts]; n=len(pts)').replace('if n>tr:', 'tr=tr*5\n        if n>tr:')
    sys.argv = ['flora.py', PH, ATLAS, SAIDA]; g = {'__name__': 'flora'}; exec(compile(s, 'flora.py', 'exec'), g); import bpy
    # camu-camu: arbusto da beira do rio com frutas vermelhas
    import random, math; R = random.Random(3); T, F, B = g['Mesh'](), g['Mesh'](), g['Mesh'](); A = g['A']
    for i in range(5): a = i * 1.26; g['tube'](T, g['curve']((0, 0, -.1), (math.cos(a) * .4, math.sin(a) * .4, 1.1), (math.cos(a) * .08, math.sin(a) * .08, 0), 4), [.03, .022, .015, .008], 5)
    pads = [(A(math.cos(i * 1.26) * .42, math.sin(i * 1.26) * .42, 1.15 + .15 * (i % 2)), .42, .4) for i in range(5)] + [(A(0, 0, 1.5), .5, .4)]; g['crown'](F, pads, R, ['folha_b'], 12 if q == 1 else 9, .8)
    for i in range(38 * q):
        c, r_, z_ = pads[i % 6]; a, h = R.random() * 6.28, R.uniform(-.8, .5); w = math.sqrt(max(0, 1 - h * h)); p = c + A(math.cos(a) * w * r_, math.sin(a) * w * r_, h * z_) * 1.02; e = .022; V = [p + A(*d) * e for d in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]
        B.add(V, [(0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5)], [(0, 0)] * 6, [(1, 1, 1)] * 6, [v - p for v in V])
    g['MATS']['fruta'] = bpy.data.materials.new('fruta'); g['commit']('camu__T', T, 'casca_rugosa'); g['commit']('camu__F', F, 'folhagem'); g['commit']('camu__B', B, 'fruta')
    r = {}
    for o in bpy.data.objects:
        if o.type == 'MESH' and '__' in o.name: me = o.data.copy(); me.use_fake_user = True; r[o.name] = (me, o.data.materials[0].name.split('.')[0])
    return r
alto, baixo = roda(2), roda(1)
import bpy, bmesh, numpy as np
from mathutils import Matrix
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
M = {}
def mat(n):
    if n not in M: M[n] = bpy.data.materials.new('mat_' + n); M[n].name = n if n not in bpy.data.materials else n + '_u'
    return M[n]
def junta(nome, partes):
    os_ = []
    for me, m in partes:
        for a in list(me.color_attributes): me.color_attributes.remove(a)
        me.materials.clear(); me.materials.append(mat(m)); o = bpy.data.objects.new(nome, me); bpy.context.scene.collection.objects.link(o); os_.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in os_: o.select_set(True)
    bpy.context.view_layer.objects.active = os_[0]
    if len(os_) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = o.data.name = nome; return o
longe = json.load(open(META))['tam']; info = {}
def cruz(nome, sp):
    larg, alt, k0, vistas = longe[sp]; V, F, U = [], [], []
    for q in range(2):
        a = (-1.9 if vistas > 1 else -np.pi / 2) * q; k = k0 + (q if vistas > 1 else 0); cx, cy = k % 8, k // 8; c, s = np.cos(a), np.sin(a); b = len(V)
        for x, z in ((-1, 0), (1, 0), (1, 1), (-1, 1)): V.append((c * x * larg / 2, s * x * larg / 2, z * alt)); U.append(((cx + (x + 1) / 2 * .98 + .01) / 8, (3 - cy + z * .98 + .01) / 4))
        F.append((b, b + 1, b + 2, b + 3))
    me = bpy.data.meshes.new(nome); me.from_pydata(V, [], F); uv = me.uv_layers.new(name='UVMap')
    for l in me.loops: uv.data[l.index].uv = U[l.vertex_index]
    me.normals_split_custom_set_from_vertices([(v[0] * .1, v[1] * .1, 1) for v in V]); return junta(nome, [(me, 'longe')])
especies = sorted({k.split('__')[0] for k in alto})
for sp in especies:
    ob = [junta(f'{sp}_LOD{i}', [v for k, v in sorted(d.items(), reverse=True) if k.split('__')[0] == sp]) for i, d in enumerate((alto, baixo))]
    base = sp if sp in longe else sp.rstrip('2')
    if base in longe: ob.append(cruz(f'{sp}_LOD2', base))
    bpy.ops.object.select_all(action='DESELECT')
    for o in ob: o.select_set(True)
    bpy.ops.export_scene.fbx(filepath=f'{SAIDA}/{sp}.fbx', use_selection=True, object_types={'MESH'}, apply_scale_options='FBX_SCALE_ALL', bake_space_transform=True, mesh_smooth_type='OFF', bake_anim=False, path_mode='STRIP')
    info[sp] = [sum(len(p.vertices) - 2 for p in o.data.polygons) for o in ob]
print('FLORA', json.dumps(info), sorted(M))
if len(sys.argv) > 5 or os.environ.get('PREVIA'):
    import math; T = os.environ['TEX']; s = bpy.context.scene
    TX = dict(casca_clara='palm_tree_bark_diff', casca_rugosa='tree_bark_03_diff', casca_escura='jolcham_oak_bark_01_diff', casca_palmeira='palm_bark_diff')
    for n, m in M.items():
        m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .8; i = m.node_tree.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{T}/{TX[n]}.jpg' if n in TX else ATLAS); m.node_tree.links.new(i.outputs[0], b.inputs[0])
        if n == 'folhagem': m.node_tree.links.new(i.outputs[1], b.inputs['Alpha'])
    X = 0
    for o in bpy.data.objects:
        o.hide_render = True
    for sp, L in (('angelim', 0), ('matamata', 0), ('acai', 0), ('castanheira', 0), ('castanheira', 1)): o = bpy.data.objects[f'{sp}_LOD{L}']; o = o.copy(); o.hide_render = False; o.location = (X, 0, 0); X += 15; s.collection.objects.link(o)
    s.render.engine = 'CYCLES'; s.cycles.samples = 12; s.cycles.transparent_max_bounces = 24; s.cycles.use_denoising = True; s.render.resolution_x = 1500; s.render.resolution_y = 640; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; b = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); b.inputs[0].default_value = (.6, .72, .8, 1)
    l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN')); l.data.energy = 4; l.rotation_euler = (.7, .3, .4); s.collection.objects.link(l); c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(c); s.camera = c; c.data.type = 'ORTHO'; c.data.ortho_scale = 76; c.location = (30, -90, 13); c.rotation_euler = (math.pi / 2, 0, 0); c.data.clip_end = 500; s.render.filepath = os.environ['PREVIA']; bpy.ops.render.render(write_still=True)
