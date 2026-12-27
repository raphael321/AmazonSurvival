"""Passo 3 da harpia para o navegador: junta malha, ossos, animações e mapas num .glb leve (meshopt + WebP).
Uso: blender -b --factory-startup harpia.blend -P exporta.py -- <pasta dos mapas> <saida.glb> <gltf-transform> [antes: cor do corpo] [antes: cor das asas]
Com as duas cores no fim, exporta a versão de comparação: a mesma malha, só com cor e aspereza fixa."""
import bpy, os, subprocess, sys

ARG = sys.argv[sys.argv.index('--') + 1:]; MAPAS, SAI, GT = ARG[:3]; ANTES = ARG[3:5]
o = bpy.data.objects['malha']; me = o.data; rig = bpy.data.objects['esqueleto']
def material(nome, cor, normal=None, orm=None):
    m = bpy.data.materials.new(nome); m.use_nodes = True; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Metallic'].default_value = 0; b.inputs['Roughness'].default_value = .75
    def imagem(f, dado): t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f); t.image.colorspace_settings.name = 'Non-Color' if dado else 'sRGB'; return t.outputs['Color']
    nt.links.new(imagem(cor, False), b.inputs['Base Color']); m.use_backface_culling = not ANTES   # cada pena tem frente e verso próprios: sem isto o forro claro aparece por cima, entre as penas
    if normal:
        n = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(imagem(normal, True), n.inputs['Color']); nt.links.new(n.outputs[0], b.inputs['Normal'])
        s = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(imagem(orm, True), s.inputs[0]); nt.links.new(s.outputs[1], b.inputs['Roughness']); nt.links.new(s.outputs[2], b.inputs['Metallic'])
    return m
for i, (nome, peca) in enumerate((('harpia', 'corpo'), ('harpia_asas', 'asas'))):
    k = [x.name for x in me.materials].index(nome); me.materials[k].name = 'velho_' + nome
    me.materials[k] = material(nome, ANTES[i]) if ANTES else material(nome, *(f'{MAPAS}/{peca}_{x}.png' for x in ('cor', 'n', 'orm')))
# as penas saem do harpia_voo.py com a face virada para dentro; o miolo da asa (quadros 0 e 1 da fila de baixo) já está certo
if not ANTES:
    import bmesh
    b = bmesh.new(); b.from_mesh(me); luv = b.loops.layers.uv.active; k = [x.name for x in me.materials].index('harpia_asas')
    def miolo(f): u = [l[luv].uv for l in f.loops]; return all(p.x < .25 and p.y < .25 for p in u)
    bmesh.ops.reverse_faces(b, faces=[f for f in b.faces if f.material_index == k and not miolo(f)]); b.to_mesh(me); b.free()
# o corpo perde triângulos (as penas dele agora estão no relevo da textura); as asas ficam como estão
g = o.vertex_groups.new(name='reduz'); g.add(list({v for p in me.polygons if me.materials[p.material_index].name == 'harpia' for v in p.vertices}), 1, 'REPLACE')
if not ANTES:
    d = o.modifiers.new('reduz', 'DECIMATE'); total = sum(len(p.vertices) - 2 for p in me.polygons); d.ratio = (total - 11000) / total; d.vertex_group = 'reduz'; d.use_symmetry = False
    bpy.context.view_layer.objects.active = o; o.modifiers.move(len(o.modifiers) - 1, 0); bpy.ops.object.modifier_apply(modifier='reduz')
o.vertex_groups.remove(o.vertex_groups['reduz'])
for x in bpy.context.scene.objects: x.select_set(x in (o, rig))
cru = SAI + '.cru.glb'
bpy.ops.export_scene.gltf(filepath=cru, use_selection=True, export_format='GLB', export_yup=True, export_skins=True, export_animations=True, export_animation_mode='ACTIONS', export_optimize_animation_size=True,
                          export_all_influences=False, export_influence_nb=4, export_def_bones=False, export_image_format='AUTO', export_extras=False, export_tangents=False)
for passo in (['webp', cru, cru, '--quality', '78'], ['resample', cru, cru], ['meshopt', cru, SAI, '--level', 'medium']): subprocess.run(['node', GT, *passo], check=True, stdout=subprocess.DEVNULL)
os.remove(cru); print('GLB', os.path.basename(SAI), os.path.getsize(SAI) // 1024, 'KB', sum(len(p.vertices) - 2 for p in o.data.polygons), 'triangulos')
