# Ícones 128 px dos itens, com os próprios modelos do jogo: python3 icones_unity.py <AmazonSurvival> <parte> <partes>
import bpy,sys,os,math,json,re
import numpy as np
from mathutils import Vector,Matrix,noise
R=os.path.abspath(sys.argv[1]); M=R+'/Modelos'; PT,NP=int(sys.argv[2]),int(sys.argv[3]); OUT=R+'/Interface/Icones'; os.makedirs(OUT,exist_ok=True)
cs=open(R+'/Scripts/Nucleo/Itens.cs').read()
IT=re.findall(r'\b(Add|Obra|Mov)\("(\w+)"',cs); ROUPA={m[0]:m[1] for m in re.findall(r'Roupa\("(\w+)",[^#\n]*"(#\w+)"',cs)}
OBRA={i for k,i in IT if k!='Add'}; ids=sorted({i for _,i in IT}|set(ROUPA)); MT={m['nome']:m for m in json.load(open(M+'/materiais.json'))['materiais']}
lin=lambda h:tuple((lambda c:c/12.92 if c<.04045 else ((c+.055)/1.055)**2.4)(int(h[i:i+2],16)/255) for i in(1,3,5))
def mat(tex=None,cor='#ffffff',liso=.2,metal=0,alfa=False,relevo=0,esc=40,cor2=None,nor=None):
    m=bpy.data.materials.new('i'); m.use_nodes=True; t=m.node_tree; b=t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=1-liso; b.inputs['Metallic'].default_value=metal; b.inputs[0].default_value=(*lin(cor),1)
    if tex:
        i=t.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(tex,check_existing=True); x=t.nodes.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs['Factor'].default_value=1; x.inputs['B'].default_value=(*lin(cor),1); t.links.new(i.outputs[0],x.inputs['A']); t.links.new(x.outputs['Result'],b.inputs[0])
        if alfa: t.links.new(i.outputs[1],b.inputs['Alpha'])
    if relevo or cor2:
        n=t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=esc; n.inputs['Detail'].default_value=6; g=t.nodes.new('ShaderNodeTexCoord'); t.links.new(g.outputs['Object'],n.inputs['Vector'])
        if relevo: u=t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value=relevo; u.inputs['Distance'].default_value=.02; t.links.new(n.outputs[0],u.inputs['Height']); t.links.new(u.outputs[0],b.inputs['Normal'])
        if cor2: r=t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.42; r.color_ramp.elements[1].position=.6; r.color_ramp.elements[0].color=(*lin(cor),1); r.color_ramp.elements[1].color=(*lin(cor2),1); t.links.new(n.outputs[0],r.inputs[0]); t.links.new(r.outputs[0],b.inputs[0])
    if nor: i=t.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(nor,check_existing=True); i.image.colorspace_settings.name='Non-Color'; k=t.nodes.new('ShaderNodeNormalMap'); t.links.new(i.outputs[0],k.inputs[1]); t.links.new(k.outputs[0],b.inputs['Normal'])
    return m
def nosso(n,cor=None):
    d=MT[n]; p=lambda f:os.path.normpath(f'{M}/Texturas/{f}') if f else None
    return mat(p(d['cor']),cor or d['tinta'],d['liso'],d['metal'],d['corte'],nor=p(d['normal']))
def fbx(f,ok=lambda o:True,cor=None):
    a=set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=f,use_anim=False); r=[]
    for o in set(bpy.data.objects)-a:
        if o.type!='MESH': 
            if o.type=='ARMATURE': o.data.pose_position='REST'
            continue
        if not ok(o): o.hide_render=True; continue
        r.append(o)
        for s in o.material_slots:
            n=re.sub(r'_u$','',re.sub(r'\.\d+$','',s.material.name))
            if n in MT: s.material=nosso(n,cor)
    return r
def bola(p,e,m,ru=0,fr=3,sub=4,gira=(0,0,0)):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,location=p,rotation=gira); o=bpy.context.object; o.data.materials.append(m)
    for v in o.data.vertices:
        c=v.co.copy(); v.co=c*(1+ru*noise.noise(c*fr+Vector(p)*7)); v.co=Vector((v.co.x*e[0],v.co.y*e[1],v.co.z*e[2]))
    bpy.ops.object.shade_smooth(); return o
def tubo(pts,r,m,res=6):
    c=bpy.data.curves.new('t','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=res; c.use_fill_caps=True; s=c.splines.new('POLY'); s.points.add(len(pts)-1)
    for q,p in zip(s.points,pts): q.co=(*p[:3],1); q.radius=p[3] if len(p)>3 else 1
    o=bpy.data.objects.new('t',c); o.data.materials.append(m); bpy.context.collection.objects.link(o); return o
def cubo(p,e,m,ch=.04,gira=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1,location=p,rotation=gira); o=bpy.context.object; o.scale=e; bpy.ops.object.transform_apply(location=False,rotation=False); b=o.modifiers.new('b','BEVEL'); b.width=ch; b.segments=4; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def folha(p,comp,larg,ang,inc,m):
    n=9; V=[];F=[]
    for i in range(n):
        t=i/(n-1); w=larg*math.sin(math.pi*t**.75)*.5+.002
        for s in(-1,0,1): V.append((s*w,t*comp,(abs(s)*w*.35)-t*t*comp*.25))
        if i: b=i*3; F+=[(b-3,b-2,b+1,b),(b-2,b-1,b+2,b+1)]
    e=bpy.data.meshes.new('f'); e.from_pydata(V,[],F); e.materials.append(m); o=bpy.data.objects.new('f',e); bpy.context.collection.objects.link(o); o.location=p; o.rotation_euler=(inc,0,ang)
    for q in e.polygons: q.use_smooth=True
    return o
rnd=np.random.default_rng(5); FR=(-.7,-1,.55); VERDE='#4f7a34'
def feixe(m,n,comp,esp,r):
    for _ in range(n):
        a,d=rnd.uniform(0,6.28),r*rnd.uniform(0,1)**.5; x,y=math.cos(a)*d,math.sin(a)*d; k=[1+abs(z)**1.7*1.7 for z in np.linspace(-1,1,9)]
        tubo([(x*q+rnd.normal(0,.004),y*q+rnd.normal(0,.004),z*comp/2,1-.5*abs(z)) for q,z in zip(k,np.linspace(-1,1,9))],esp,m,1)
def anel(r,z,e,m,n=40): tubo([(math.cos(a)*r,math.sin(a)*r,z) for a in np.linspace(0,6.2832,n)],e,m)
def prato(m,r=.3):  # cuia
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,radius=r); o=bpy.context.object
    import bmesh; b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b,geom=[v for v in b.verts if v.co.z>.03],context='VERTS'); b.to_mesh(o.data); o.scale.z=.72; s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.02; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def bife(c1,c2,osso):
    a=bola((0,0,0),(.34,.25,.085),mat(cor=c1,cor2=c2,liso=.45,relevo=.35,esc=14),.28,1.6); anel_=mat(cor='#e8d2b4' if osso else '#8a5226',liso=.4); 
    bola((0,.012,-.012),(.362,.27,.075),anel_,.28,1.6); bola((-.15,-.02,.07),(.05,.045,.03),mat(cor='#eee3cf',liso=.4),.1); return (-.35,-1,1.15)
def faz(i):
    if i in ROUPA:
        for o in fbx(M+'/Personagem/personagem_m.fbx',lambda o:o.name.split('.')[0]==i):
            j=next(p for p in json.load(open(M+'/Personagem/personagem_m.json'))['pecas'] if p['nome']==i); T=M+'/Personagem/Texturas/'
            x=mat(T+j['cor'],ROUPA[i],.4 if 'bota' in i else .15,alfa=j.get('alfa',False),nor=T+j['normal'] if j.get('normal') else None)
            for s in o.material_slots: s.material=x
            if i=='luva':
                import bmesh; b=bmesh.new(); b.from_mesh(o.data); w=o.matrix_world; bmesh.ops.delete(b,geom=[v for v in b.verts if (w@v.co).x<0],context='VERTS'); b.to_mesh(o.data)
        if i=='luva': return ((-.1,-1,.5),0)
        return ((-1,-.9,.45),0) if i in('bota_couro','bota_cano','tenis') else ((-.35,-1,.35),0) if 'chapeu' in i else ((-.3,-1,.12),0)
    if i in OBRA: fbx(f'{M}/Construcao/{i}.fbx'); return ((-.5,-1,.35) if i.startswith(('parede','porta','empena','cerca')) else FR),0
    mod={'flecha_timbo':'flecha'}.get(i,i); p=f'{M}/Construcao/{mod}.fbx'
    if os.path.exists(p):
        o=fbx(p)
        if i=='flecha_timbo':
            q=[Matrix(x.matrix_world)@v.co for x in o for v in x.data.vertices]; z=max(q,key=lambda v:v.length); bola(z*.93,(.02,.02,.05),mat(cor='#6fae2e',liso=.8),.2)
        return ((1,-.3,.12),0) if i=='cantil' else ((1,-.22,.1),math.radians(40))
    if i.startswith('peixe'):
        fbx(M+'/Criaturas/peixe.fbx',cor='#8a5a30' if 'assado' in i else None)
        if 'assado' in i: tubo([(0,-.32,0),(0,.32,0)],.007,nosso('cabo'))
        return ((1,-.25,.2),math.radians(18))
    if i=='madeira':
        for x,y,z in((-.11,0,0),(.11,.02,0),(0,-.02,.19)):
            bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=.1,depth=.62,location=(x,y,z),rotation=(math.pi/2,0,0)); o=bpy.context.object; o.data.materials.append(mat(cor='#6b4a2e',cor2='#4a3220',relevo=.9,esc=16)); o.data.materials.append(mat(cor='#d2a46c',cor2='#b98650',esc=9)); bpy.ops.object.shade_auto_smooth()
            for f in o.data.polygons:
                if len(f.vertices)>4: f.material_index=1
        return FR,0
    if i in('fibra','palha'):
        c=mat(cor='#7fa04a',cor2='#a9b765',esc=6) if i=='fibra' else mat(cor='#c9a55a',cor2='#a88442',esc=6); feixe(c,130,.7,.0055 if i=='fibra' else .008,.07); anel(.078,0,.014,mat(cor='#8a6a3c',relevo=.5)); return ((-.3,-1,.15),math.radians(28))
    if i=='pedra': 
        for p,e in(((0,0,0),(.24,.19,.15)),((.24,-.16,-.05),(.13,.11,.09)),((-.2,-.2,-.06),(.1,.1,.08))): bola(p,e,mat(cor='#8d8c86',cor2='#6d6c66',relevo=.7,esc=9),.55,1.7)
        return FR,0
    if i=='minerio':
        bola((0,0,0),(.26,.21,.18),mat(cor='#5b5550',cor2='#a4552b',relevo=.8,esc=7,liso=.35),.6,1.8)
        return FR,0
    if i=='ferro':
        m=mat(cor='#a3a6a8',metal=1,liso=.6,relevo=.12,esc=20)
        for p,g in(((-.1,0,0),0),((.1,0,0),.05),((0,0,.1),-.04)): cubo(p,(.17,.46,.09),m,.022,(0,0,g))
        return FR,0
    if i=='carvao':
        for k in range(7): bola((rnd.uniform(-.17,.17),rnd.uniform(-.15,.15),.1 if k>4 else 0),(.12,.1,.09),mat(cor='#232120',cor2='#3a3634',liso=.45,relevo=1,esc=14),.7,2.4,gira=tuple(rnd.uniform(0,3,3)))
        return FR,0
    if i in('couro','tecido'):
        if i=='couro':
            o=bola((0,0,0),(.36,.3,.02),mat(cor='#9a6238',cor2='#7a4a28',relevo=.5,esc=8,liso=.3),0); 
            for v in o.data.vertices: a=math.atan2(v.co.y,v.co.x); k=1+.16*math.cos(4*a+.8)+.05*math.sin(9*a); v.co.x*=k; v.co.y*=k; v.co.z+=.03*math.sin(v.co.x*11)+.02*math.cos(v.co.y*13)
            return ((-.2,-.8,1.3),0)
        for k in range(4): cubo((0,0,k*.062),(.5-.012*k,.38,.055),nosso('tecido'),.026,(0,0,.02*(-1)**k))
        return FR,0
    if i=='corda':
        m=nosso('corda') if 0 else mat(cor='#c2a067',cor2='#9b7a46',relevo=.8,esc=30)
        for k in range(5):
            for f in range(3): tubo([((.2+.014*math.cos(a*22+f*2.09)+.012*(k%2))*math.cos(a),(.2+.014*math.cos(a*22+f*2.09)+.012*(k%2))*math.sin(a),k*.042+.014*math.sin(a*22+f*2.09)) for a in np.linspace(0,6.2832,240)],.0165,m,2)
        return FR,0
    if i=='tranquilizante':
        c=mat(cor='#b98a4a',cor2='#9a6c34',liso=.55); bola((0,0,0),(.17,.17,.17),c); bola((0,0,.2),(.085,.085,.1),c); tubo([(0,0,.27),(0,0,.35)],.035,mat(cor='#6b4a2e')); anel(.088,.13,.012,mat(cor='#6f8f3a',relevo=.6)); 
        for k in range(3): folha((.02*k,-.09,.12),.17,.08,.9*k-1.4+math.pi,.3,mat(cor=VERDE,liso=.4))
        return FR,0
    if i in('camucamu','acai','buriti','castanha'):
        n,r,c,c2={'camucamu':(6,.1,'#a51f2e','#6e1230'),'acai':(24,.058,'#2c1a33','#4a3550'),'buriti':(3,.15,'#7d2f1a','#5a1e10'),'castanha':(5,.12,'#6a452a','#4c2f1c')}[i]; m=mat(cor=c,cor2=c2,liso=.72 if i=='camucamu' else .4,relevo=.7 if i=='castanha' else .0,esc=5 if i!='castanha' else 9); P=[]
        while len(P)<n:
            z=0 if len(P)<n*.65 else r*1.45; a,d=rnd.uniform(0,6.28),rnd.uniform(0,1)**.5*r*(n**.5)*(.95 if z==0 else .5); p=(math.cos(a)*d,math.sin(a)*d,z)
            if all(math.dist(p,q)>r*1.75 for q in P) or rnd.random()<.004: P.append(p)
        for p in P:
            if i=='buriti':
                bola(p,(r,r,r*1.25),m,gira=(.5,.3,p[0]*9)); o=bpy.context.object; o.data.materials[0]=mat(cor='#6a2412',liso=.6); t=o.data.materials[0].node_tree; v=t.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value=30; q=t.nodes.new('ShaderNodeValToRGB'); q.color_ramp.elements[0].color=(*lin('#a2482a'),1); q.color_ramp.elements[1].color=(*lin('#4a160a'),1); g=t.nodes.new('ShaderNodeTexCoord'); t.links.new(g.outputs['Object'],v.inputs['Vector']); t.links.new(v.outputs[0],q.inputs[0]); t.links.new(q.outputs[0],t.nodes['Principled BSDF'].inputs[0])
            elif i=='castanha':
                o=bola(p,(r*1.35,r*.72,r*.7),m,.06,3,gira=tuple(rnd.uniform(0,3,3)))
                for v in o.data.vertices: a=math.atan2(v.co.z,v.co.y); k=1-.2*math.cos(3*a); v.co.y*=k; v.co.z*=k
            else: bola(p,(r,r,r),m,.03)
        if i!='castanha':
            for k in range(2): folha((0,r*.6,r*.8),r*(3.4 if i!='acai' else 5),r*(1.5 if i!='acai' else 1.6),.9-1.7*k,.35,mat(cor=VERDE,cor2='#6d9a45',liso=.45,esc=5))
        return FR,0
    if i=='carne_crua': return bife('#b3302c','#8a1f22',True),0
    if i=='carne_assada': return bife('#6e3a1c','#43210f',False),0
    if i=='pacoca':
        folha((0,-.38,-.03),.8,.42,0,0,mat(cor=VERDE,liso=.4))
        for p,g in(((-.1,-.02,.05),.2),((.12,.03,.05),-.25),((.01,0,.16),.6)): cubo(p,(.2,.15,.11),mat(cor='#c99a5c',cor2='#7d4a52',relevo=.9,esc=26),.025,(0,0,g))
        return FR,0
    if i=='caldo':
        prato(mat(cor='#5a3a22',cor2='#46291a',liso=.5,esc=4)); bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=.283,depth=.01,location=(0,0,-.03)); bpy.context.object.data.materials.append(mat(cor='#c98a34',cor2='#d9a24a',liso=.85,relevo=.1,esc=8))
        for k in range(5): a=k*1.25; bola((math.cos(a)*.14,math.sin(a)*.13,-.02),(.065,.045,.03),mat(cor='#efe2cb',relevo=.4,esc=18),.3,gira=(0,0,a))
        for k in range(6): a=k*1.05+.5; folha((math.cos(a)*.08,math.sin(a)*.09,-.015),.06,.03,a*2,0,mat(cor='#5d9438'))
        return ((-.3,-1,.95),0)
    raise SystemExit('sem desenho: '+i)
for i in (sys.argv[4].split(',') if len(sys.argv)>4 else ids[PT::NP]):
    bpy.ops.wm.read_factory_settings(use_empty=True); (d,giro)=faz(i); s=bpy.context.scene; bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); P=[]
    for o in s.objects:
        if o.type not in('MESH','CURVE') or o.hide_render: continue
        e=o.evaluated_get(dg); q=e.to_mesh()
        if q and len(q.vertices): a=np.empty(len(q.vertices)*3); q.vertices.foreach_get('co',a); w=np.array(o.matrix_world); P.append(a.reshape(-1,3)@w[:3,:3].T+w[:3,3])
    P=np.concatenate(P); rot=Vector(d).normalized().to_track_quat('Z','Y').to_matrix()@Matrix.Rotation(-giro,3,'Z'); r=np.array(rot); q=P@r; lo,hi=q.min(0),q.max(0); T=float(max(hi[0]-lo[0],hi[1]-lo[1])); ce=r@np.array([(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,hi[2]+T])
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=T*1.06; c.clip_start=.001; c.clip_end=100; co=bpy.data.objects.new('c',c); s.collection.objects.link(co); co.matrix_world=Matrix.Translation(ce)@rot.to_4x4(); s.camera=co
    for v,f,w in(((-.5,.8,1),3.6,'#fff3de'),((1,.2,.35),1.1,'#cfe0ff')):
        l=bpy.data.lights.new('l','SUN'); l.energy=f; l.angle=.25; l.color=lin(w); lo_=bpy.data.objects.new('l',l); s.collection.objects.link(lo_); lo_.rotation_euler=(Vector(d).normalized().to_track_quat('Z','Y').to_matrix()@Vector(v)).to_track_quat('Z','Y').to_euler()
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.75,.82,.8,1); w.node_tree.nodes['Background'].inputs[1].default_value=.75
    s.render.engine='CYCLES'; s.cycles.samples=40; s.cycles.use_denoising=True; s.cycles.max_bounces=3; s.render.threads_mode='FIXED'; s.render.threads=1; s.render.film_transparent=True; s.view_settings.view_transform='Standard'; s.render.resolution_x=s.render.resolution_y=128; s.render.image_settings.color_mode='RGBA'; s.render.filepath=f'{OUT}/{i}.png'; bpy.ops.render.render(write_still=True)
