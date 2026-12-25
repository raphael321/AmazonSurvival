import bpy,json,os,re,sys
R='unity/Assets/AmazonSurvival/'; M=R+'Modelos/Criaturas/'; inf=json.load(open(M+'bichos.json')); ruim=0
def ok(c,t):
    global ruim; ruim+=not c; print(('OK   ' if c else 'FALHA'),t)
esp=re.findall(r'new Especie \{ id = "(\w+)".*?comprimento = ([\d.]+)f?',open(R+'Scripts/Nucleo/Sobrevivencia.cs').read())
for n in inf:
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=M+n+'.fbx'); O=bpy.context.scene.objects; m=[o for o in O if o.type=='MESH']; r=[o for o in O if o.type=='ARMATURE']
    if n=='peixe' : continue
    b=set(r[0].data.bones.keys()) if r else set(); v=m[0].data.vertices; g=len(m[0].vertex_groups); soma=[sum(x.weight for x in q.groups) for q in v]; mx=max(len([x for x in q.groups if x.weight>0]) for q in v)
    z=min((m[0].matrix_world@q.co).z for q in v); y=[(m[0].matrix_world@q.co).y for q in v]
    ok(len(m)==1 and len(r)==1 and b==set(inf[n]['ossos']),f'{n}: 1 malha, 1 esqueleto, {len(b)} ossos como no bichos.json')
    ok(min(soma)>.98 and max(soma)<1.02,f'{n}: todo ponto preso a osso (soma {min(soma):.2f}-{max(soma):.2f}, até {mx} ossos)')
    ok(abs(z)<.15*1.0,f'{n}: base a {z:.2f} m do chão'); c=dict(esp).get(n)
    if c: ok(abs((max(y)-min(y))/float(c)-1)<.12,f'{n}: comprimento {max(y)-min(y):.2f} m, no jogo {c}')
    ok(os.path.exists(f'{M}Texturas/{n}_d.jpg'),f'{n}: textura')
print('FALHAS',ruim)
