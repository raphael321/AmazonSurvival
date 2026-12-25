# Tucunaré (Cichla) modelado por código: python3 peixe_unity.py <Modelos>
# Também mede todos os modelos e grava tamanhos.json, que o montador do Unity usa para pegar erro de escala ou eixo.
import bpy,sys,os,math,json,glob
import numpy as np
from PIL import Image,ImageFilter
M=os.path.abspath(sys.argv[1]); L=.46
def perfil(t):  # meia altura e meia largura ao longo do corpo (t 0 focinho, 1 base da cauda)
    h=np.interp(t,[0,.06,.18,.36,.55,.75,.92,1],[.006,.036,.062,.074,.066,.044,.027,.026]); w=np.interp(t,[0,.06,.18,.36,.6,.85,1],[.004,.018,.031,.034,.025,.011,.006]); return h,w
bpy.ops.wm.read_factory_settings(use_empty=True)
V=[];F=[];N=26;K=16; C=.37
for i in range(N):
    t=i/(N-1); h,w=perfil(t)
    for k in range(K):
        a=2*math.pi*k/K; s=math.sin(a); V.append((w*math.copysign(abs(math.cos(a))**.85,math.cos(a)),-L/2+t*C,h*s+.004*math.sin(t*3)))
for i in range(N-1):
    for k in range(K): F.append((i*K+k,i*K+(k+1)%K,(i+1)*K+(k+1)%K,(i+1)*K+k))
F.append(tuple(range(K))[::-1]); F.append(tuple((N-1)*K+k for k in range(K)))
def nad(p):  # nadadeira plana, dos dois lados
    b=len(V); V.extend(p); F.append(tuple(range(b,b+len(p)))); b=len(V); V.extend([(x-.0008,y,z) for x,y,z in p]); F.append(tuple(range(b,b+len(p)))[::-1])
y=lambda t:-L/2+t*C
nad([(0,y(.27),.066),(0,y(.33),.108),(0,y(.5),.104),(0,y(.62),.082),(0,y(.72),.098),(0,y(.86),.076),(0,y(.9),.024)])
nad([(0,y(.66),-.05),(0,y(.76),-.088),(0,y(.88),-.07),(0,y(.9),-.024)])
nad([(0,y(.98),.026),(0,L/2-.03,.066),(0,L/2,.058),(0,L/2+.004,0),(0,L/2,-.058),(0,L/2-.03,-.066),(0,y(.98),-.024)])
for s in (1,-1):
    nad([(s*.030,y(.27),-.012),(s*.052,y(.40),.004),(s*.058,y(.47),-.022),(s*.036,y(.36),-.040)]); nad([(s*.014,y(.36),-.066),(s*.026,y(.45),-.104),(s*.018,y(.50),-.072)])
me=bpy.data.meshes.new('peixe'); me.from_pydata(V,[],F); me.validate(); o=bpy.data.objects.new('malha',me); bpy.context.collection.objects.link(o)
uv=me.uv_layers.new()
for l in me.loops: _,yy,z=me.vertices[l.vertex_index].co; uv.data[l.index].uv=((yy+L/2)/L*.96+.02,(z+.12)/.24)
for p in me.polygons: p.use_smooth=len(p.vertices)==4 and p.index<(N-1)*K
bpy.context.view_layer.objects.active=o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.dissolve_degenerate(); bpy.ops.object.mode_set(mode='OBJECT')
# pintura de perfil
W,H=1024,512; X,Y=np.meshgrid((np.arange(W)/W-.02)/.96*L,.12-np.arange(H)/H*.24); t=X/C; rng=np.random.default_rng(3)
def lerp(a,b,k): k=np.clip(k,0,1)[...,None]; return a*(1-k)+b*k
c=lambda *v:np.array(v,float)
alt=Y/np.maximum(perfil(np.clip(t,0,1))[0],.01); im=lerp(c(232,206,120)*np.ones((H,W,3)),c(126,130,48),(alt+.35)*.9); im=lerp(im,c(52,66,34),(alt-.45)*1.6); im=lerp(im,c(244,232,196),(-alt-.45)*2)
esc=np.sin(X*820+np.sin(Y*760)*1.4)*np.sin(Y*760); im*=(1+.075*esc)[...,None]
for q in(.36,.56,.76): im=lerp(im,c(30,34,24),np.exp(-((t-q-.012*np.sin(Y*90))/.026)**2)*np.clip((alt+.55)*1.4,0,1)*.88)
corpo=(np.abs(alt)<1.06)&(t<=1)&(t>=0); nd=lerp(c(146,60,40)*np.ones((H,W,3)),c(92,112,96),(Y+.02)*40); nd*=(1+.16*np.sin((X*1.0+Y*.35)*900))[...,None]; im=np.where(corpo[...,None],im,nd)
R=lambda x0,y0,r:np.hypot(X-x0,Y-y0)/r
r=R(.405,.018,.011); im=lerp(im,c(236,196,70),(1.45-r)*4); im=lerp(im,c(18,18,16),(1-r)*4)   # ocelo da cauda
g=np.abs(R(.055,-.004,.052)-1); im=lerp(im,im*.55,(.05-g)*20*(X>.075)); im=lerp(im,c(210,92,40),(.85-R(.075,-.03,.032))*1.2*.5)
r=R(.047,.018,.0098); im=lerp(im,c(196,54,28),(1.0-r)*6); im=lerp(im,c(10,10,10),(.55-r)*8); im=lerp(im,c(255,255,255),(.16-R(.0445,.0205,.0098))*12)
im=lerp(im,im*.35,(1-np.abs(Y+.006+.12*(X-.0))/.0014)*(X<.034)); im*=(1+rng.normal(0,.03,(H,W)))[...,None]
os.makedirs(M+'/Criaturas/Texturas',exist_ok=True); tex=M+'/Criaturas/Texturas/peixe_d.jpg'; Image.fromarray(np.clip(im,0,255).astype('uint8')).filter(ImageFilter.GaussianBlur(.6)).save(tex,quality=92)
m=bpy.data.materials.new('peixe'); me.materials.append(m)
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
bpy.ops.export_scene.fbx(filepath=M+'/Criaturas/peixe.fbx',use_selection=True,apply_scale_options='FBX_SCALE_ALL',bake_space_transform=True,object_types={'MESH'},mesh_smooth_type='FACE',use_tspace=False,add_leaf_bones=False,bake_anim=False)
j=json.load(open(M+'/materiais.json')); j['materiais']=[x for x in j['materiais'] if x['nome']!='peixe']+[dict(nome='peixe',cor='../Criaturas/Texturas/peixe_d.jpg',normal='',liso=.72,metal=0,corte=False,doisLados=False,vento=False,tinta='#ffffff',forca=1)]
json.dump(j,open(M+'/materiais.json','w'),indent=1,ensure_ascii=False)
# medidas, já nos eixos do Unity (x, altura, comprimento)
T=[]
for pasta in('Flora','Construcao','Criaturas'):
    for f in sorted(glob.glob(f'{M}/{pasta}/*.fbx')):
        bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=f,use_anim=False); n=os.path.basename(f)[:-4]
        ob=[x for x in bpy.context.scene.objects if x.type=='MESH']; l0=[x for x in ob if x.name.split('.')[0].endswith('_LOD0')]
        if pasta=='Flora': ob=l0 or ob[:1]
        for x in bpy.context.scene.objects:
            if x.type=='ARMATURE': x.data.pose_position='REST'
        dg=bpy.context.evaluated_depsgraph_get(); P=[]
        for x in ob:
            e=x.evaluated_get(dg); q=e.to_mesh(); a=np.empty(len(q.vertices)*3); q.vertices.foreach_get('co',a); w=np.array(x.matrix_world); P.append(a.reshape(-1,3)@w[:3,:3].T+w[:3,3])
        P=np.concatenate(P); s=P.max(0)-P.min(0); T.append(dict(nome=('flora_' if pasta=='Flora' else '')+n,x=round(float(s[0]),3),y=round(float(s[2]),3),z=round(float(s[1]),3)))
json.dump(dict(itens=T),open(M+'/tamanhos.json','w'),indent=1); print('\n'.join(f"{t['nome']}: {t['x']} {t['y']} {t['z']}" for t in T))
