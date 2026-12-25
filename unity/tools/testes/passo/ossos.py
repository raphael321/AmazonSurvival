import bpy
M='../../../Assets/AmazonSurvival/Modelos/Criaturas/'
f=open('ossos.txt','w')
for n in('oxalaia','pycnonemosaurus','amazonssauro','sucuri','harpia','cobra'):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=M+n+'.fbx'); r=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
    for b in r.data.bones: p=r.matrix_world@b.head_local; q=r.matrix_world@b.tail_local; print(n,b.name,b.parent.name if b.parent else '-',-p.x,p.z,-p.y,-q.x,q.z,-q.y,file=f)
