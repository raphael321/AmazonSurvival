"""Criaturas (modelos do Raphael) para o Unity: frente em -Y, pés no chão, tamanho real em metros, FBX + textura.
Uso: python3 bichos_unity.py <pasta dos glb> <saida>"""
import bpy, sys, os, glob, math, json
import numpy as np
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from esqueletos import monta, neutra
ENT, OUT = sys.argv[1:3]; SO = os.environ.get('SO', '').split()  # SO='oxalaia sucuri' refaz só esses; os.makedirs(OUT + '/Texturas', exist_ok=True)
# nome: (arquivo, comprimento em m, triângulos no LOD0, giro manual em graus ou None = pela cabeça)
B = {'onca': ('leopard_pattern_tiles_3d_model.glb', 2.1, 0, None), 'amazonssauro': ('dinosaur_3d_model_2.glb', 11, 0, None), 'cobra': ('snake_3d_model.glb', 1.7, 0, None),
     'oxalaia': ('oxalaia.glb', 12, 0, -90), 'pycnonemosaurus': ('Pycnonemosaurus.glb', 8, 0, -90), 'harpia': ('harpia.glb', 1.0, 24000, -90), 'sucuri': ('sucuri.glb', 6, 24000, -90)}
inf = json.load(open(OUT + '/bichos.json')) if SO and os.path.exists(OUT + '/bichos.json') else {}
for nome, (arq, comp, tris, giro) in B.items():
    if SO and nome not in SO: continue
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for a in list(bpy.data.actions): bpy.data.actions.remove(a)
    f = sorted(glob.glob(f'{ENT}/*-{arq}'))[0]; ims = set(bpy.data.images); bpy.ops.import_scene.gltf(filepath=f); obs = list(bpy.context.scene.objects)
    mesh = [o for o in obs if o.type == 'MESH' and not o.name.startswith('Ico')]; rig = next((o for o in obs if o.type == 'ARMATURE'), None)
    for o in obs:
        if o.type == 'EMPTY' or (o.type == 'MESH' and o not in mesh): 
            for c in o.children: mw = c.matrix_world.copy(); c.parent = None; c.matrix_world = mw
            bpy.data.objects.remove(o)
    for i, im in enumerate(sorted(set(bpy.data.images) - ims, key=lambda i: i.name)):
        im.file_format = 'JPEG'; p = f'{OUT}/Texturas/{nome}{"_d" if i == 0 else "_n" if i == 1 else i}.jpg'; im.filepath_raw = p; im.save()
    m = mesh[0]; bpy.context.view_layer.update()
    if rig:
        for b in rig.data.bones: b.name = b.name.replace('tripo::', '').replace('tripo:', '').replace(':', '')
        wb = lambda n: rig.matrix_world @ rig.data.bones[n].head_local; nb = rig.data.bones.keys(); cab = next(n for n in ('Head_2', 'Head_1', 'Head_0') if n in nb); rab = next((n for n in ('Tail_2', 'Tail_1', 'Tail_0') if n in nb), 'Root'); d = wb(cab) - wb(rab)
        ang = math.atan2(-1, 0) - math.atan2(d.y, d.x)
    else: ang = math.radians(giro)
    co = np.array([m.matrix_world @ v.co for v in m.data.vertices]); tam = co.max(0) - co.min(0); k = comp / max(tam[0], tam[1]); c = (co.max(0) + co.min(0)) / 2; T = Matrix.Rotation(ang, 4, 'Z') @ Matrix.Scale(k, 4) @ Matrix.Translation((-c[0], -c[1], -co[:, 2].min()))
    raiz = rig or m; 
    if not rig: m.parent = None
    raiz.matrix_world = T @ raiz.matrix_world; bpy.context.view_layer.update(); bpy.ops.object.select_all(action='DESELECT')
    for o in ([rig] if rig else []) + [m]: o.select_set(True)
    bpy.context.view_layer.objects.active = raiz; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    n = sum(len(p.vertices) - 2 for p in m.data.polygons)
    if tris and n > tris:
        import bmesh; bm = bmesh.new(); bm.from_mesh(m.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5 * comp); bm.to_mesh(m.data); bm.free(); md = m.modifiers.new('d', 'DECIMATE'); md.ratio = tris / n; bpy.context.view_layer.objects.active = m; bpy.ops.object.modifier_apply(modifier='d')
    if nome == 'amazonssauro': neutra(m, rig, ('0', '1'))
    if not rig: rig = monta(nome, m)  # quem veio sem ossos ganha esqueleto aqui
    m.data.materials.clear(); mt = bpy.data.materials.new(nome); mt.name = nome; m.data.materials.append(mt); m.name = m.data.name = 'malha'
    if rig: rig.name = 'esqueleto'
    bpy.ops.object.select_all(action='DESELECT')
    for o in ([rig] if rig else []) + [m]: o.select_set(True)
    bpy.ops.export_scene.fbx(filepath=f'{OUT}/{nome}.fbx', use_selection=True, object_types={'ARMATURE', 'MESH'}, apply_scale_options='FBX_SCALE_ALL', bake_space_transform=not rig, add_leaf_bones=False, bake_anim=bool(rig and bpy.data.actions), bake_anim_use_all_actions=True, bake_anim_use_nla_strips=False, mesh_smooth_type='OFF', path_mode='STRIP')
    co = np.array([m.matrix_world @ v.co for v in m.data.vertices]); inf[nome] = dict(tam=(co.max(0) - co.min(0)).round(2).tolist(), tris=sum(len(p.vertices) - 2 for p in m.data.polygons), ossos=sorted(rig.data.bones.keys()) if rig else [], anim=[(a.name, tuple(a.frame_range)) for a in bpy.data.actions])
    # foto de conferência (de cima e de lado)
    if len(sys.argv) > 3:
        mt.use_nodes = True; nt = mt.node_tree; i = nt.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{OUT}/Texturas/{nome}_d.jpg'); nt.links.new(i.outputs[0], nt.nodes['Principled BSDF'].inputs[0]); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 6; s.render.resolution_x = 320; s.render.resolution_y = 200
        if not s.world: s.world = bpy.data.worlds.new('w')
        s.world.use_nodes = True; bg = next(n for n in s.world.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.7, .75, .8, 1); bg.inputs[1].default_value = 1
        cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(inf[nome]['tam']) * 1.25; cam.data.clip_end = 1000; v = Vector((1, -1.1, .6)).normalized() * comp * 3; cam.location = v + Vector((0, 0, inf[nome]['tam'][2] / 2)); cam.rotation_euler = (-v).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = f'{sys.argv[3]}/{nome}.png'; bpy.ops.render.render(write_still=True)
json.dump(inf, open(OUT + '/bichos.json', 'w'), indent=1); print('BICHOS', json.dumps(inf))
