"""Harpia pousada para o navegador: a mesma escultura, com as asas fechadas no corpo. Só malha e ossos: o jogo usa o material do corpo da harpia de voo (o mesmo recorte de textura).
Uso: blender -b --factory-startup -P pousada.py -- <harpia.fbx> <saida.glb> <gltf-transform>"""
import bpy, os, subprocess, sys
FBX, SAI, GT = sys.argv[sys.argv.index('--') + 1:]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bpy.ops.import_scene.fbx(filepath=FBX); O = bpy.context.scene.objects
rig = next(o for o in O if o.type == 'ARMATURE'); corpo = next(o for o in O if o.type == 'MESH')
bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active = rig; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me = corpo.data; total = sum(len(p.vertices) - 2 for p in me.polygons)
if me.has_custom_normals:
    bpy.context.view_layer.objects.active = corpo; bpy.ops.mesh.customdata_custom_splitnormals_clear()
me.shade_smooth(); me.materials.clear(); m = bpy.data.materials.new('harpia'); m.use_backface_culling = True; me.materials.append(m)
if total > 14000:
    d = corpo.modifiers.new('reduz', 'DECIMATE'); d.ratio = 14000 / total; bpy.context.view_layer.objects.active = corpo; corpo.modifiers.move(len(corpo.modifiers) - 1, 0); bpy.ops.object.modifier_apply(modifier='reduz')
cru = SAI + '.cru.glb'
bpy.ops.export_scene.gltf(filepath=cru, use_selection=True, export_format='GLB', export_yup=True, export_skins=True, export_animations=False, export_influence_nb=4, export_extras=False)
subprocess.run(['node', GT, 'meshopt', cru, SAI, '--level', 'medium'], check=True, stdout=subprocess.DEVNULL); os.remove(cru)
co = [v.co for v in me.vertices]; print('POUSADA', os.path.getsize(SAI) // 1024, 'KB', total, '->', sum(len(p.vertices) - 2 for p in me.polygons), 'z', min(c.z for c in co), max(c.z for c in co), 'y', min(c.y for c in co), max(c.y for c in co))
for b in rig.data.bones: print('OSSO', b.name, tuple(round(x, 3) for x in b.head_local), tuple(round(x, 3) for x in b.tail_local), b.parent and b.parent.name)
