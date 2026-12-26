# Tucunaré (Cichla) modelado por código: python3 peixe_unity.py <Modelos>  (depois: unity/tools/materiais/realismo.py bichos, para o relevo)
# Também mede todos os modelos e grava tamanhos.json, que o montador do Unity usa para pegar erro de escala ou eixo.
import bpy,sys,os,math,json,glob
import numpy as np
from PIL import Image
M=os.path.abspath(sys.argv[1]); L=.46
from scipy.interpolate import PchipInterpolator as Curva
C=.375; ZB,ZH=-.16,.30   # comprimento do corpo sem a cauda; faixa vertical que a textura cobre
T_=[0,.03,.08,.16,.27,.40,.55,.70,.84,.94,1]
cima=Curva(T_,[.004,.016,.029,.046,.063,.070,.066,.053,.037,.031,.033]); baixo=Curva(T_,[-.010,-.021,-.032,-.045,-.057,-.062,-.057,-.043,-.030,-.026,-.029]); larg=Curva(T_,[.006,.013,.019,.0255,.031,.033,.030,.022,.013,.008,.006])
y=lambda t:-L/2+t*C
OLHO=(.128,.020,.0098)  # t, altura, raio
bpy.ops.wm.read_factory_settings(use_empty=True)
V=[];F=[];UV={};N=56;K=28
for i in range(N):
    t=(i/(N-1))**1.15; c,b,w=float(cima(t)),float(baixo(t)),float(larg(t)); m,h=(c+b)/2,(c-b)/2
    for k in range(K):
        a=2*math.pi*k/K; co,se=math.cos(a),math.sin(a); z=m+h*se; x=w*math.copysign(abs(co)**(.82 if se<0 else 1.05),co)
        g=(t-.285+.6*(z/.062)**2*.06)/.012; x*=1+.05*math.exp(-(g if g<0 else g*2.5)**2*.35)*(abs(z)<.05)       # borda da guelra saltada
        if t<.125: x*=1-.22*math.exp(-((z+.004+.10*(t*C))/.0022)**2)                                             # fenda da boca
        V.append((x,y(t),z))
for i in range(N-1):
    for k in range(K): F.append((i*K+k,i*K+(k+1)%K,(i+1)*K+(k+1)%K,(i+1)*K+k))
F.append(tuple(range(K))[::-1]); F.append(tuple((N-1)*K+k for k in range(K))); LISO=len(F)
def nad(base,ponta,raios,grosso=.0022,serra=.10,uvs=None,fora=None):
    """nadadeira com raios: base e ponta são linhas (y,z); a borda recua entre um raio e outro"""
    A,B=np.array(base,float),np.array(ponta,float); n=raios*2+1; q=np.linspace(0,1,n); pa=np.linspace(0,1,len(A)); pb=np.linspace(0,1,len(B)); A=np.stack([Curva(pa,A[:,j])(q) if len(A)>2 else np.interp(q,pa,A[:,j]) for j in range(A.shape[1])],1); B=np.stack([Curva(pb,B[:,j])(q) for j in range(B.shape[1])],1); M_=5
    for lado in (1,-1):
        o=len(V)
        for i in range(n):
            raio=i%2==0; fim=1-(0 if raio else serra)
            for j in range(M_+1):
                f=j/M_*fim; P=A[i]*(1-f)+B[i]*f; e=lado*(grosso*(1-f)**1.4*(1 if raio else .45)+.00025); on=.0035*math.sin(q[i]*9+f*2)*f
                if fora is None: V.append((e+on,P[0],P[1]))
                else: s,ab=fora; V.append((s*(P[2]+ab*f**.8+e*.6),P[0]+e*.5,P[1]))
                if uvs: UV[len(V)-1]=(uvs[0]+q[i]*uvs[2],uvs[1]+f*uvs[3])
        for i in range(n-1):
            for j in range(M_):
                r=(o+i*(M_+1)+j,o+(i+1)*(M_+1)+j,o+(i+1)*(M_+1)+j+1,o+i*(M_+1)+j+1); s=1 if fora is None else fora[0]; F.append(r[::-1] if lado*s>0 else r)
S=lambda t:float(cima(t))-.004; I=lambda t:float(baixo(t))+.004
nad([(y(t),S(t)) for t in(.30,.40,.50,.60)],[(y(.335),.080),(y(.43),.106),(y(.53),.099),(y(.635),.071)],9,serra=.22)          # dorsal de espinhos
nad([(y(t),S(t)) for t in(.60,.70,.80,.89)],[(y(.655),.072),(y(.78),.101),(y(.91),.097),(y(.955),.056)],9)                    # dorsal mole
nad([(y(t),I(t)) for t in(.68,.75,.82,.88)],[(y(.73),-.066),(y(.83),-.088),(y(.92),-.083),(y(.95),-.050)],7)                   # anal
nad([(y(.965),z) for z in(.028,.012,-.010,-.025)],[(L/2-.018,.066),(L/2+.001,.032),(L/2+.001,-.030),(L/2-.018,-.064)],10,grosso=.004,serra=.05)
for s in(1,-1):
    nad([(y(.315),-.004,float(larg(.315))*.93),(y(.320),-.014,float(larg(.320))*.88)],[(y(.44),.012,.026),(y(.505),.002,.032),(y(.515),-.014,.032),(y(.485),-.029,.030),(y(.42),-.036,.026)],7,grosso=.0014,serra=.06,uvs=(.03,.01,.30,.095),fora=(s,.020))    # peitoral
    nad([(y(.345),-.049,.012),(y(.40),-.055,.010)],[(y(.44),-.098,.014),(y(.475),-.088,.012),(y(.50),-.068,.010)],5,grosso=.0014,serra=.08,uvs=(.38,.01,.24,.095),fora=(s,.010))                                         # pélvica
    # olho: meia esfera; a textura é a mesma projeção de lado
    t,z0,r=OLHO; o=len(V); x0=float(larg(t))*.80
    for i in range(7):
        f=i/6*math.pi/2
        for k in range(16): a=2*math.pi*k/16; V.append((s*(x0+r*.40*math.cos(f)),y(t)+r*1.04*math.sin(f)*math.cos(a),z0+r*1.04*math.sin(f)*math.sin(a)))
    for i in range(6):
        for k in range(16): r4=(o+i*16+k,o+(i+1)*16+k,o+(i+1)*16+(k+1)%16,o+i*16+(k+1)%16); F.append(r4 if s>0 else r4[::-1])
me=bpy.data.meshes.new('peixe'); me.from_pydata(V,[],F); o=bpy.data.objects.new('malha',me); bpy.context.collection.objects.link(o)
uv=me.uv_layers.new()
for l in me.loops: _,yy,z=me.vertices[l.vertex_index].co; uv.data[l.index].uv=UV.get(l.vertex_index,((yy+L/2)/L*.96+.02,(z-ZB)/ZH))
for p in me.polygons: p.use_smooth=len(p.vertices)==4
import bmesh; bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.dissolve_degenerate(bm,dist=1e-6,edges=bm.edges); bm.to_mesh(me); bm.free(); me.validate()
# pintura de perfil
W,H=2048,1024; X,Y=np.meshgrid(((np.arange(W)+.5)/W-.02)/.96*L,ZB+ZH-(np.arange(H)+.5)/H*ZH); t=X/C; rng=np.random.default_rng(3); tc=np.clip(t,0,1)
from scipy.ndimage import gaussian_filter as gf
def lerp(a,b,k): k=np.clip(k,0,1)[...,None]; return a*(1-k)+b*k
c=lambda *v:np.array(v,float); mancha=lambda s:(lambda q:q/q.std())(gf(rng.normal(0,1,(H,W)),s))
cz,bz=cima(tc),baixo(tc); alt=(Y-(cz+bz)/2)/((cz-bz)/2); corpo=(np.abs(alt)<1.05)&(t<=1.0)&(t>=-.02)
im=lerp(c(214,190,96)*np.ones((H,W,3)),c(142,138,52),(alt+.25)*1.1); im=lerp(im,c(62,72,38),(alt-.35)*1.5); im=lerp(im,c(232,214,170),(-alt-.5)*2.2)
im*=(1+.05*mancha(14)+.03*mancha(3))[...,None]
u=X/.0046; r=Y/.0037; li=np.floor(r); fu=(u+(li%2)*.5)%1; fr=r%1-.5; d=np.hypot((fu-.35)*.85,fr); borda_=np.clip((d-.36)/.16,0,1); so=np.clip((t-.27)/.03,0,1)   # escamas com borda escura e meio claro
im*=(1+so*(.07-.22*borda_))[...,None]
for q,f in((.40,.050),(.585,.046),(.77,.042)): im=lerp(im,c(28,32,24),np.exp(-((t-q-.010*np.sin(Y*110+q*9)-.004*mancha(9))/f*1.55)**4)*np.clip((alt+.62)*1.5,0,1)*(.80-.25*borda_*so))
im=lerp(im,c(30,32,24),np.exp(-((t-.225)/.018)**2-((Y-.030)/.016)**2)*.7)
g=(t-.285+.6*(Y/.062)**2*.06); im=lerp(im,im*.42,np.exp(-(g/.0045)**2)*(np.abs(alt)<.86)); im=lerp(im,c(214,104,44),np.exp(-((t-.20)/.07)**2-((Y+.034)/.016)**2)*.75)    # guelra e garganta laranja
mb=Y+.004+.10*X; im=lerp(im,im*.22,np.exp(-(mb/.0011)**2)*(t<.125)); im=lerp(im,c(196,160,96),np.exp(-((mb+.0045)/.003)**2)*(t<.115)*.6)
# nadadeiras: membrana mais clara, raios escuros, pintas em cima, vermelho embaixo
nd=lerp(c(140,62,42)*np.ones((H,W,3)),c(92,104,76),(Y+.012)*30); raios=.5+.5*np.sin(np.where(X>C*.95,(Y/(np.maximum(X-C*.80,.02)))*150,(X-np.abs(Y)*.45)*1050)); nd*=(.80+.28*raios)[...,None]; pin=np.sin(X*520+np.sin(Y*300))*np.sin(Y*560+np.sin(X*260)); nd=lerp(nd,c(168,178,136),(pin-.6)*1.6*(Y>.0)); nd*=(1+.05*mancha(5))[...,None]
im=lerp(im,nd,gf((~corpo).astype(float),2.5))
par=Y<ZB+.125*ZH; fv=(Y-ZB)/ZH; xx=(X/L*.96+.02); im=np.where(par[...,None],lerp(c(158,142,92)*np.ones((H,W,3)),c(150,74,46),(xx-.35)*40)*(.74+.4*(.5+.5*np.sin(xx*420)))[...,None]*(1.05-1.6*fv)[...,None],im)
R=lambda x0,y0,q:np.hypot(X-x0,Y-y0)/q
q=R(C*1.035,.014,.0105); im=lerp(im,c(232,190,72),(1.5-q)*5); im=lerp(im,c(16,16,14),(1-q)*6)                                     # ocelo da cauda
q=R(OLHO[0]*C,OLHO[1],OLHO[2]); im=lerp(im,im*.45,(1.28-q)*6); im=lerp(im,c(176,44,22),(1.0-q)*9); im=lerp(im,c(214,150,52),(.62-q)*9); im=lerp(im,c(8,8,8),(.50-q)*12)
im*=(1+rng.normal(0,.02,(H,W)))[...,None]
os.makedirs(M+'/Criaturas/Texturas',exist_ok=True); tex=M+'/Criaturas/Texturas/peixe_d.jpg'; Image.fromarray(np.clip(im,0,255).astype('uint8')).save(tex,quality=92)
m=bpy.data.materials.new('peixe'); me.materials.append(m)
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
bpy.ops.export_scene.fbx(filepath=M+'/Criaturas/peixe.fbx',use_selection=True,apply_scale_options='FBX_SCALE_ALL',bake_space_transform=True,object_types={'MESH'},mesh_smooth_type='FACE',use_tspace=False,add_leaf_bones=False,bake_anim=False)
j=json.load(open(M+'/materiais.json')); j['materiais']=[x for x in j['materiais'] if x['nome']!='peixe']+[dict(nome='peixe',cor='../Criaturas/Texturas/peixe_d.jpg',normal='../Criaturas/Texturas/peixe_n.jpg',liso=.72,metal=0,corte=False,doisLados=False,vento=False,tinta='#ffffff',forca=1)]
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
