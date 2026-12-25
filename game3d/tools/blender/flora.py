"""Flora do Amazon Survival (Blender local, `pip install bpy`).
Árvores: tronco com casca (UV em metros) + copa de cartões do atlas (atlas.py). 1 unidade = 1 m.
Sub-bosque, pedras e troncos: modelos escaneados da Poly Haven (CC0) reduzidos para jogo.
Uso: python3 flora.py <pasta ph> <atlas.png> <saida>   -> flora.glb + texturas .png + longe.png"""
import bpy, sys, math, random, os
import numpy as np
from mathutils import Vector
PH, ATLAS, OUT = sys.argv[-3:]
TAU = math.tau; A = lambda *v: np.array(v, float)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene

# ---------- malha acumulada: posição, uv, cor (r=g=b sombra; multiplica a textura) e normal ----------
class Mesh:
    def __init__(s): s.v=[]; s.t=[]; s.c=[]; s.n=[]; s.f=[]
    def add(s, vs, fs, ts, cs, ns):
        o=len(s.v); s.v+=[tuple(p) for p in vs]; s.t+=ts; s.c+=[tuple(c) for c in cs]; s.n+=[tuple(n) for n in ns]; s.f+=[tuple(i+o for i in f) for f in fs]
def commit(name, M, mat):
    me=bpy.data.meshes.new(name); me.from_pydata(M.v,[],M.f); uv=me.uv_layers.new(name='UVMap')
    li=np.empty(len(me.loops),int); me.loops.foreach_get('vertex_index',li); uv.data.foreach_set('uv', np.array(M.t,'f4')[li].ravel())
    at=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); at.data.foreach_set('color',np.c_[np.clip(np.array(M.c)/3,0,1),np.ones(len(M.c))]  # /3: o GLB só guarda até 1; o jogo multiplica por 3
        .astype('f4').ravel()); me.color_attributes.active_color=at
    me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); n=np.array(M.n,float); n/=np.linalg.norm(n,axis=1)[:,None]+1e-9; me.normals_split_custom_set_from_vertices([tuple(x) for x in n])
    me.materials.append(MATS[mat]); o=bpy.data.objects.new(name,me); sc.collection.objects.link(o); return o
def img(p, nc=False):
    i=bpy.data.images.load(p, check_existing=True)
    if nc: i.colorspace_settings.name='Non-Color'
    return i
MATS={}
def material(name, path, alpha=False):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); N=nt.nodes.new; L=nt.links.new
    im=N('ShaderNodeTexImage'); im.image=img(path); at=N('ShaderNodeVertexColor'); at.layer_name='Col'; mx=N('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs['Factor'].default_value=1
    v3=N('ShaderNodeVectorMath'); v3.operation='SCALE'; v3.inputs['Scale'].default_value=3; L(at.outputs['Color'],v3.inputs[0]); mx.clamp_result=False
    L(im.outputs['Color'],mx.inputs['A']); L(v3.outputs[0],mx.inputs['B']); b=N('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value=1; L(mx.outputs['Result'],b.inputs['Base Color'])
    if alpha: L(im.outputs['Alpha'],b.inputs['Alpha'])
    o=N('ShaderNodeOutputMaterial'); L(b.outputs[0],o.inputs[0]); MATS[name]=m
BARK={'casca_clara':'palm_tree_bark','casca_rugosa':'tree_bark_03','casca_escura':'jolcham_oak_bark_01','casca_palmeira':'palm_bark'}
for k,v in BARK.items(): material(k,f'{PH}/t/{v}_d.jpg')
material('folhagem',ATLAS,True)

# ---------- tronco ----------
def frame(d):
    d=d/(np.linalg.norm(d)+1e-9); a=A(0,0,1) if abs(d[2])<.95 else A(1,0,0); x=np.cross(a,d); x/=np.linalg.norm(x); return x,np.cross(d,x),d
def tube(M, pts, rad, sides, tone=None, tile=1.4):
    """tone(z, ang) -> cor que multiplica a casca (musgo no pé, marca d'água...)"""
    pts=[A(*p) for p in pts]; n=len(pts); px=None; vs=[];ts=[];cs=[];ns=[];fs=[]; ln=0; rep=max(1,round(TAU*max(rad)*.8/tile))
    for i,p in enumerate(pts):
        d=pts[min(i+1,n-1)]-pts[max(i-1,0)]; x,y,d=frame(d); ln+=np.linalg.norm(p-pts[i-1]) if i else 0
        if px is not None: x=px-d*np.dot(px,d); x/=np.linalg.norm(x)+1e-9; y=np.cross(d,x)
        px=x
        for k in range(sides+1):
            a=TAU*k/sides; o=x*math.cos(a)+y*math.sin(a); vs.append(p+o*rad[i]); ns.append(o); ts.append((k/sides*rep,ln/tile)); cs.append(tone(p[2],a) if tone else (1,1,1))
    for i in range(n-1):
        for k in range(sides): a=i*(sides+1)+k; fs.append((a,a+1,a+sides+2,a+sides+1))
    M.add(vs,fs,ts,cs,ns)
def curve(a,b,bow,n=5):
    a,b,bow=A(*a),A(*b),A(*bow); return [a+(b-a)*t+bow*(4*t*(1-t)) for t in np.linspace(0,1,n)]
def buttress(M, ang, L, H, th, r0, R, tone, n=6, tile=1.4):
    """sapopema: parede fina que desce em curva e serpenteia no chão"""
    s=R.choice([-1,1])*.35; P=[]
    for i in range(n+1):
        t=i/n; a=ang+s*t*t*.6; r=r0*.45+L*t; P.append((A(math.cos(a)*r,math.sin(a)*r,0),A(-math.sin(a),math.cos(a),0),H*(1-t)**2.0+.12*(1-t)+.03,th*(1-.5*t)))
    for sg in (1,-1):
        vs=[];ts=[];cs=[];ns=[];fs=[]
        for i,(c,w,h,k) in enumerate(P):
            for j,(z,m) in enumerate(((-.4,1.3),(h*.5,.9),(h,.42),(h+.02,0))):
                vs.append(c+w*sg*k*m+A(0,0,z)); ts.append((np.linalg.norm(c)/tile,z/tile)); cs.append(tone(max(0,z),i)); ns.append(w*sg+A(0,0,.15 if j<3 else 1.5))
        for i in range(n):
            for j in range(3): a=i*4+j; q=(a,a+4,a+5,a+1); fs.append(q if sg<0 else q[::-1])
        M.add(vs,fs,ts,cs,ns)
def moss(R, z0=3.5, g=(.62,.80,.45), top=(1,1,1)):
    p=R.random()*6
    def f(z,a):
        k=max(0,1-z/z0)*(.55+.45*math.sin(a+p)); s=.55+.45*min(1,(z+.3)/1.2); return tuple((top[i]*(1-k)+g[i]*k)*s for i in range(3))
    return f

# ---------- cartões do atlas ----------
CELL={'folha_a':(0,0,1,1),'folha_b':(1,0,1,1),'castanha':(2,0,1,1),'composta':(3,0,1,1),'palmada':(0,1,1,1),'ipe':(1,1,1,1),'embauba':(2,1,1,1),'leque':(3,1,1,1),'palma':(0,2,2,1),'palma_larga':(2,2,2,1),'lamina':(0,3,2,1),'cipo':(2,3,1,1),'capim':(3,3,1,1)}
def uvr(c,e=.004): x,y,w,h=CELL[c]; return x/4+e,1-(y+h)/4+e,(x+w)/4-e,1-y/4-e
def card(M,c,x,y,cell,col,nrm,cut=1.0):
    """quadrilátero centro c, meios-eixos x,y; nrm(p)->normal suave da copa"""
    u0,v0,u1,v1=uvr(cell); vs=[c-x-y,c+x-y,c+x+y,c-x+y]; M.add(vs,[(0,1,2),(0,2,3)],[(u0,v0),(u1,v0),(u1,v1),(u0,v1)],[col]*4,[nrm(p) for p in vs])
def crown(M, pads, R, cells, n=13, size=1.25, tint=(1,1,1), dark=.42):
    """copa: cartões cruzados na casca de cada tufo, normal para fora da copa toda (luz macia)"""
    P=np.array([p[0] for p in pads]); cc=P.mean(0)-A(0,0,1.2); z0=min(p[0][2]-p[2] for p in pads); z1=max(p[0][2]+p[2] for p in pads)
    for c,r,rz in pads:
        c=A(*c); S=A(r,r,rz); off=R.random()*TAU
        nr=lambda p:(p-cc)/np.linalg.norm(p-cc)*.75+(p-c)/S*.55+A(0,0,.25)
        for i in range(n):
            z=1-(i+.5)/n*1.6; q=math.sqrt(max(0,1-z*z)); a=off+2.4*i; d=A(math.cos(a)*q,math.sin(a)*q,z); f=R.uniform(.38,.86) if i%5 else R.uniform(.95,1.18); p=c+S*d*f
            nd=d*A(1,1,1.4)+A(R.uniform(-.7,.7),R.uniform(-.7,.7),R.uniform(-.2,.8)); x,y,_=frame(nd); t=R.random()*TAU; x,y=x*math.cos(t)+y*math.sin(t),y*math.cos(t)-x*math.sin(t); s=r*size*(R.uniform(.60,.86) if i%5 else R.uniform(.40,.55))
            k=(dark+(1-dark)*min(1,max(0,.15+.95*(p[2]-z0)/(z1-z0)))*(.72+.28*max(0,z)))*R.uniform(.86,1.1); w=R.uniform(-.05,.08)
            card(M,p,x*s,y*s,R.choice(cells),(tint[0]*k*(1+w),tint[1]*k,tint[2]*k*(1-w)),nr)
def ring(n,r,z,R,off=0,jr=.12,jz=.4):
    o=[]
    for i in range(n): a=off+TAU*i/n+R.uniform(-.15,.15); q=r*(1+R.uniform(-jr,jr)); o.append(A(math.cos(a)*q,math.sin(a)*q,z+R.uniform(-jz,jz)))
    return o
def limbs(T,pads,rb,tone,R,sides=5):
    for c,r,rz,b in pads:
        if b is None: continue
        e=c-A(0,0,rz*.3); tube(T,curve(b,e,(0,0,-.10*np.linalg.norm(e-A(*b))),4),[rb,rb*.75,rb*.5,rb*.28],sides,tone)
def vines(F,R,pads,z,n,cell='cipo'):
    """cortina de cipó folhoso pendurada da borda da copa"""
    for i in range(n):
        c,r,rz=pads[i%len(pads)][:3]; h=R.uniform(1.6,min(5,z)); a=R.random()*TAU; w=R.uniform(.5,.9); x=A(math.cos(a),math.sin(a),0)*w; p=c+A(R.uniform(-.5,.5)*r,R.uniform(-.5,.5)*r,-rz*.4-h/2); k=R.uniform(.55,.85)
        card(F,p,x,A(0,0,h/2),cell,(k,k,k),lambda q:A(q[0]-c[0]*.6,q[1]-c[1]*.6,.6)+A(.01,0,0))
def cipo(T,a,b,sag,R,r=.026,n=9):
    """cipó: barriga larga e torções, nunca reto"""
    a,b=A(*a),A(*b); L=np.linalg.norm(b-a); w=R.random()*6; k=.035*L; d=R.random()*TAU; m=(math.cos(d)*k*1.6,math.sin(d)*k*1.6,-sag); P=curve(a,b,m,n)
    for i in range(1,n-1): P[i]=P[i]+A(math.sin(i*1.7+w)*k*.5,math.cos(i*2.1+w)*k*.5,0)
    tube(T,P,[r*(1+.35*math.sin(i*2.3+w)) for i in range(n)],3,lambda z,x:(.95,.88,.72))
def bromelia(F,p,s,R,flor=(1.0,.25,.18)):
    p=A(*p)
    for i in range(7):
        a=TAU*i/7+R.uniform(-.2,.2); d=A(math.cos(a),math.sin(a),0); c=p+d*.24*s+A(0,0,.20*s); card(F,c,d*.30*s+A(0,0,.20*s),A(-d[1],d[0],0)*.055*s,'lamina',(1.3,1.4,1.0) if i else tuple(2.6*x for x in flor),lambda q:A(0,0,1)+d*.4)

SPEC={}
def finish(name,T,F,bark,h,crad):
    if T: commit(name+'__T',T,bark)
    commit(name+'__F',F,'folhagem'); SPEC[name]=(h,crad)
def big(name,seed,bark,pts,rads,pads,cells,tone,sides=9,n=13,size=1.25,tint=(1,1,1),extra=None,extraF=None,dark=.42):
    R=random.Random(seed*7+1); T=Mesh();F=Mesh(); tube(T,pts,rads,sides,tone); limbs(T,pads,rads[-1]*.62,tone,R); crown(F,[p[:3] for p in pads],R,cells,n,size,tint,dark)
    if extra: extra(T,R)
    if extraF: extraF(F,R)
    finish(name,T,F,bark,max(p[0][2]+p[2] for p in pads),max(math.hypot(p[0][0],p[0][1])+p[1] for p in pads))

def sumauma():
    R=random.Random(11); H=16.5; to=moss(R,4,(.66,.82,.50),(1.02,1.0,.94)); top=A(0,0,H-.4)
    pts=[(0,0,-.4),(0,0,1.5),(.05,0,4),(.1,.05,8),(.05,.1,12.5),(0,0,H)]; rads=[1.35,1.05,.82,.72,.64,.62]
    pads=[(p,3.3,1.3,top-A(0,0,R.uniform(0,1.2))) for p in ring(9,7.4,19.4,R,.3)]+[(p,3.4,1.3,top) for p in ring(5,3.8,21.0,R,.8)]+[(A(.2,0,21.9),3.4,1.3,top)]
    def ex(T,R):
        for i in range(6): buttress(T,TAU*i/6+R.uniform(-.2,.2),R.uniform(3.0,4.3),R.uniform(3.6,5.4),.19,.95,R,to)
        for i in range(3): cipo(T,pads[i][0],pads[i][0]*A(.95,.95,0),0,R,.04)
    big('sumauma',11,'casca_clara',pts,rads,pads,['palmada','folha_a'],to,11,13,1.25,(1.02,1.06,.96),ex)
def castanheira():
    R=random.Random(23); H=14.5; to=moss(R,3); top=A(0,0,H-.3)
    pads=[(p,2.6,1.6,top) for p in ring(6,3.3,16.9,R,.2)]+[(p,2.5,1.6,top) for p in ring(3,2.0,19.4,R,.9)]+[(A(0,.1,21.0),2.5,1.5,None)]
    big('castanheira',23,'casca_escura',[(0,0,-.4),(0,0,.8),(0,.03,3),(.05,0,8),(0,0,H)],[.95,.66,.56,.50,.44],pads,['castanha'],to,10,13,1.2,(.98,1.06,.92))
def angelim():
    R=random.Random(37); H=9.6; to=moss(R,2.5,top=(1.08,.98,.88)); top=A(.2,.1,H-.2)
    pads=[(p,2.45,1.1,top-A(0,0,R.uniform(0,.8))) for p in ring(7,4.1,12.0,R,.1)]+[(p,2.5,1.1,top) for p in ring(3,1.7,13.1,R,.6)]
    def ex(T,R):
        for i in range(4): buttress(T,TAU*i/4+R.uniform(-.3,.3),R.uniform(1.0,1.6),R.uniform(1.2,2.0),.10,.45,R,to,4)
    big('angelim',37,'casca_rugosa',[(0,0,-.3),(0,0,.9),(.1,0,3.5),(.25,.1,6.5),(.2,.1,H)],[.72,.46,.36,.32,.28],pads,['composta','composta','folha_b'],to,8,13,1.3,(1.12,1.12,.95),ex)
def matamata():
    R=random.Random(41); H=8.6; to=moss(R,6,(.55,.78,.40)); top=A(.1,.1,H-.2)
    pads=[(p,2.3,1.3,top-A(0,0,R.uniform(0,.9))) for p in ring(6,3.3,10.6,R,.5)]+[(p,2.3,1.2,top) for p in ring(2,1.1,11.8,R,.2)]
    def ex(T,R):
        n=26; tube(T,[(math.cos(i*.62)*(.42-.004*i),math.sin(i*.62)*(.42-.004*i)+.05,.1+i*.31) for i in range(n)],[.055]*n,4,lambda z,a:(.8,.75,.6))
        for i in range(4): c=pads[i][0]; cipo(T,c,c*A(.9,.9,0)+A(0,0,-.1 if i%2 else R.uniform(1.6,3)),0,R)
        cipo(T,pads[0][0]-A(0,0,.5),pads[1][0]-A(0,0,.5),3.2,R,.04)
    def exF(F,R):
        vines(F,R,pads,6,5)
        for z,a in ((5.2,.4),(6.9,2.6),(3.9,4.4)): bromelia(F,(math.cos(a)*.36,math.sin(a)*.36+.08,z),1.2,R)
        card(F,A(-.1,.42,3.6),A(.45,0,0),A(0,0,2.0),'cipo',(.8,.8,.8),lambda q:A(0,1,.3)); card(F,A(.1,-.36,3.0),A(.42,0,0),A(0,0,2.4),'cipo',(.7,.7,.7),lambda q:A(0,-1,.3))
    big('matamata',41,'casca_escura',[(0,0,-.3),(0,0,.8),(-.1,.05,3),(-.05,.15,6),(.1,.1,H)],[.62,.42,.35,.31,.27],pads,['folha_a','folha_b'],to,8,13,1.3,(.95,1.0,.9),ex,exF)
def ipe():
    R=random.Random(29); H=9.2; to=moss(R,2.5); top=A(0,0,H-.2)
    pads=[(p,2.1,1.35,top-A(0,0,R.uniform(0,.9))) for p in ring(6,2.8,11.4,R,.2)]+[(p,2.1,1.4,top) for p in ring(2,1.0,13.2,R,.6)]
    big('ipe',29,'casca_rugosa',[(0,0,-.3),(0,0,.8),(-.1,0,3.5),(.1,.1,6.5),(0,0,H)],[.55,.38,.32,.28,.24],pads,['ipe'],to,8,13,1.25,(1.15,1.12,1.0),dark=.62)
def igapo():
    R=random.Random(31); H=4.6; b=moss(R,.01); 
    def to(z,a): k=.40 if z<1.7+.06*math.sin(a*2) else 1; return (k,k*.98,k*.92)
    top=A(.15,.2,H-.2); pads=[(p,1.95,1.0,top-A(0,0,R.uniform(.2,1.6))) for p in ring(6,3.2,6.3,R,.3,.2,.6)]+[(p,2.0,1.0,top) for p in ring(2,1.1,7.2,R)]
    def ex(T,R):
        for i in range(6): buttress(T,TAU*i/6+R.uniform(-.2,.2),R.uniform(.7,1.2),R.uniform(.9,1.5),.10,.6,R,to,3)
        for i in range(3): c=pads[i][0]; cipo(T,c,c*A(.95,.95,0)+A(0,0,.2),0,R,.03,4)
    big('igapo',31,'casca_rugosa',[(0,0,-1.2),(0,0,-.2),(.1,0,1.0),(.2,.08,1.8),(.25,.1,2.6),(.15,.2,H)],[1.0,.72,.40,.36,.33,.27],pads,['folha_a','castanha'],to,8,12,1.3,(1.05,1.08,.98),ex,lambda F,R:vines(F,R,pads,3.5,3))
def frond(F,p,ang,L,rise,drop,W,cell,col,seg=4,twist=0):
    """folha de palmeira: fita em arco, dobrada em V na raque"""
    d=A(math.cos(ang),math.sin(ang),0); s=A(-d[1],d[0],0); u0,v0,u1,v1=uvr(cell); vm=(v0+v1)/2; vs=[];ts=[];cs=[];ns=[];fs=[]
    for i in range(seg+1):
        t=i/seg; c=A(*p)+d*L*(t-.14*t*t)+A(0,0,rise*math.sin(min(1,t*1.5)*math.pi/2)-drop*t*t); sag=W*(.30+.35*t); e=s*math.cos(twist*t)+A(0,0,math.sin(twist*t)); k=.62+.38*min(1,t*2.5)
        for sg,v in ((1,v1),(0,vm),(-1,v0)): vs.append(c+e*sg*W-(A(0,0,sag) if sg else 0)); ts.append((u0+(u1-u0)*t,v)); cs.append(tuple(x*k for x in col)); ns.append(A(0,0,.9)+s*sg*.45+d*.25)
    for i in range(seg): o=i*3; fs+=[(o,o+1,o+4,o+3),(o+1,o+2,o+5,o+4)]
    F.add(vs,fs,ts,cs,ns)
def tint(R,b=(1,1,1),v=.14): k=R.uniform(1-v,1+v); w=R.uniform(-.05,.07); return (b[0]*k*(1+w),b[1]*k,b[2]*k*(1-w))
def berries(T,p,n,r,s,R,col):
    for i in range(n): q=A(*p)+A(R.uniform(-s,s),R.uniform(-s,s),R.uniform(-s*2,0)); tube(T,[q+A(0,0,r),q+A(0,0,.3*r),q-A(0,0,.3*r),q-A(0,0,r)],[.01,r*.9,r*.9,.01],4,lambda z,a:col)
def acai():
    R=random.Random(5); T=Mesh();F=Mesh(); to=lambda z,a:(1.0,.98,.90)
    for i,(x,y,h) in enumerate(((0,0,9.2),(.55,.2,8.1),(-.45,.4,7.3),(.1,-.6,8.6),(-.5,-.35,5.4))):
        lean=A(x,y,0)*R.uniform(1.4,2.2); top=A(x,y,h)+lean; tube(T,curve((x*.55,y*.55,-.2),top,-lean*.25,5),[.12,.085,.08,.075,.07],6,to,.7); tube(T,[top,top+A(0,0,.8)],[.105,.05],5,lambda z,a:(.62,.85,.35)); c=top+A(0,0,.72); nf=9 if i<4 else 7
        for k in range(nf): hi=k%3==0; frond(F,c,TAU*k/nf+R.uniform(-.2,.2)+i,R.uniform(2.3,2.8),1.3 if hi else .55,R.uniform(1.3,2.0),.55,'palma',tint(R),4)
        if i in (0,1,3):
            for k in range(2): a=TAU*k/2+i; berries(T,top+A(math.cos(a)*.3,math.sin(a)*.3,-.15),7,.085,.12,R,(.16,.07,.15))
    finish('acai',T,F,'casca_clara',10.4,3.4)
def fan(F,p,ang,el,L,r,col):
    d=A(math.cos(ang)*math.cos(el),math.sin(ang)*math.cos(el),math.sin(el)); s=A(-math.sin(ang),math.cos(ang),0); c=A(*p)+d*L*.92-A(0,0,.10*L); f=d*.8+A(0,0,-.42); f/=np.linalg.norm(f); n=np.cross(s,f); n*=1 if n[2]>0 else -1
    u0,v0,u1,v1=uvr('leque'); um=(u0+u1)/2; vs=[];ts=[];ns=[]
    for j,y in enumerate((-1.25,-.1,.95)):
        for sg in (-1,0,1): vs.append(c+f*r*y+s*sg*r*1.02+n*(.24*r if sg else 0)-A(0,0,.10*r*j)); ts.append((u0 if sg<0 else u1 if sg>0 else um,v0+(v1-v0)*((y+1.25)/2.2))); ns.append(n+A(0,0,.6)+s*sg*.3)
    F.add(vs,[(j*3+k,j*3+k+1,j*3+k+4,j*3+k+3) for j in (0,1) for k in (0,1)],ts,[col]*9,ns)
def buriti():
    R=random.Random(8); T=Mesh();F=Mesh(); H=8.8; tube(T,[(0,0,-.2),(0,0,1.2),(.05,0,5),(.1,.05,H)],[.38,.28,.30,.26],9,lambda z,a:(1.35,1.28,1.12),.9); c=A(.1,.05,H-.05)
    for k in range(20):
        el=1.2-k*.095; a=2.4*k; L=R.uniform(1.7,2.2); d=A(math.cos(a)*math.cos(el),math.sin(a)*math.cos(el),math.sin(el)); tube(T,[c,c+d*L*.55,c+d*L*.9-A(0,0,.10*L)],[.05,.035,.02],3,lambda z,a:(1.1,1.5,.6)); fan(F,c,a,el,L,R.uniform(1.2,1.45),tint(R))
    for k in range(7): fan(F,c-A(0,0,.3),2.4*k+.5,-1.0,R.uniform(.9,1.2),.95,tint(R,(2.0,1.35,.75)))
    for k in range(3): a=TAU*k/3+.4; berries(T,c+A(math.cos(a)*.7,math.sin(a)*.7,-.5),12,.10,.17,R,(1.5,.55,.25))
    finish('buriti',T,F,'casca_palmeira',11.4,3.3)
def paxiuba():
    R=random.Random(13); T=Mesh();F=Mesh(); H=7.6; b=A(0,0,2.0); to=lambda z,a:(1.0,.97,.88)
    for k in range(11):
        a=TAU*k/11+R.uniform(-.15,.15); r=R.uniform(.75,1.15); tube(T,curve(b+A(math.cos(a)*.08,math.sin(a)*.08,R.uniform(-.35,.25)),(math.cos(a)*r,math.sin(a)*r,-.25),(math.cos(a)*.1,math.sin(a)*.1,.05),4),[.06,.055,.05,.06],4,lambda z,x:(.62,.52,.42),.7)
    tube(T,[b-A(0,0,.3),(0,0,4.5),(.08,0,H)],[.13,.125,.11],7,to,.8); tube(T,[(.08,0,H),(.08,0,H+.9)],[.14,.07],6,lambda z,a:(.55,.80,.45)); c=A(.08,0,H+.85)
    for k in range(9): frond(F,c,TAU*k/9+R.uniform(-.2,.2),R.uniform(2.1,2.7),.9 if k%2 else .4,R.uniform(1.0,1.6),.75,'palma_larga',tint(R),4)
    finish('paxiuba',T,F,'casca_clara',9.6,2.8)
def embauba():
    R=random.Random(17); T=Mesh();F=Mesh(); H=6.0; to=lambda z,a:(1.12,1.10,1.02); top=A(.05,.05,H); tips=[]; tube(T,[(0,0,-.2),(0,0,1.5),(.1,0,4),top],[.24,.17,.15,.12],8,to,.8)
    for k in range(5):
        a=TAU*k/5+R.uniform(-.2,.2); s=top-A(0,0,R.uniform(.2,1.3)); m=s+A(math.cos(a)*1.2,math.sin(a)*1.2,.15); e=m+A(math.cos(a)*.35,math.sin(a)*.35,R.uniform(1.1,1.9)); tube(T,[s,(s+m)/2-A(0,0,.05),m,e],[.10,.085,.08,.06],5,to,.8); tips.append(e)
    e=top+A(0,0,1.9); tube(T,[top,e],[.12,.07],5,to); tips.append(e)
    for c in tips:
        for k in range(9):
            a=2.4*k; el=.65-.75*k/9; d=A(math.cos(a)*math.cos(el),math.sin(a)*math.cos(el),math.sin(el)); s=A(-math.sin(a),math.cos(a),0); r=R.uniform(.55,.70); f=d*.8-A(0,0,.35); f/=np.linalg.norm(f); n=np.cross(s,f); n*=1 if n[2]>0 else -1; card(F,c+d*r*1.15,s*r,f*r,'embauba',tint(R,(1.05,1.1,1.0)),lambda q,n=n:n+A(0,0,.5))
    finish('embauba',T,F,'casca_clara',8.9,2.7)
# ---------- sub-bosque com o atlas ----------
def heliconia():
    R=random.Random(3); F=Mesh()
    for k in range(9): a=2.4*k; b=A(math.cos(a),math.sin(a),0)*(.05+.03*k); frond(F,b,a,R.uniform(1.0,1.4),R.uniform(1.5,2.2),R.uniform(.7,1.2),.21,'lamina',tint(R),4)
    for k in range(3):  # brácteas vermelhas em zigue-zague
        a=TAU*k/3+.6; b=A(math.cos(a)*.2,math.sin(a)*.2,.9); t=b+A(math.cos(a)*.18,math.sin(a)*.18,.8); s=A(-math.sin(a),math.cos(a),0)
        for j in range(6): q=b+(t-b)*(j*.18); sg=1 if j%2 else -1; card(F,q+s*sg*.13+A(0,0,.06),s*sg*.15+A(0,0,.07),A(0,0,.055),'lamina',(5.5,.42,.35) if j<5 else (5,2.2,.4),lambda p:A(math.cos(a),math.sin(a),.6))
    finish('heliconia',None,F,None,2.2,1.2)
def ubim():
    R=random.Random(6); F=Mesh()
    for k in range(10): frond(F,(0,0,.02),2.4*k,R.uniform(1.4,1.9),R.uniform(.9,1.6),R.uniform(.5,1.0),.40,'palma_larga' if k%3 else 'palma',tint(R,(.92,.98,.9)),3)
    finish('ubim',None,F,None,1.6,1.6)
def muda():
    """arvoreta fina do sub-bosque"""
    R=random.Random(44); T=Mesh();F=Mesh(); tube(T,[(0,0,-.2),(.06,.02,1.4),(.0,.08,2.9)],[.045,.032,.018],5,lambda z,a:(.8,.78,.7),.7); nr=lambda p:A(p[0],p[1],(p[2]-1.8)*.4+.7)
    for i in range(9): a=2.4*i; z=1.3+1.8*i/9; d=A(math.cos(a),math.sin(a),0); p=A(0,0,z)+d*(.5-.03*i); x,y,_=frame(A(d[0]*.4,d[1]*.4,.9)); k=R.uniform(.8,1.05); card(F,p,x*.52,y*.52,R.choice(['folha_a','castanha','folha_b']),(k,k,k),nr)
    finish('muda',T,F,'casca_rugosa',3.4,1.0)
def arvoreta(nome,seed,H,bark,cells,lean,larg):
    """andar do meio da mata: árvore jovem fina, tufos de folha em alturas diferentes"""
    R=random.Random(seed); T=Mesh();F=Mesh(); to=moss(R,2,(.7,.85,.5)); top=A(lean,lean*.4,H); P=curve((0,0,-.3),top,(-lean*.35,.12,0),5); tube(T,P,[.13,.10,.085,.06,.03],6,to,.9)
    pads=[]
    for i in range(7):
        t=.42+.58*i/6; b=A(*P[0])*(1-t)+top*t+A(-lean*.35,.12,0)*(4*t*(1-t)); a=2.4*i+R.uniform(-.4,.4); L=larg*(1.05-.55*t)*R.uniform(.8,1.15) if i<6 else .05; c=b+A(math.cos(a)*L,math.sin(a)*L,.25+.25*L); pads.append((c,R.uniform(.75,1.05)*larg*.62,R.uniform(.38,.55)*larg*.6,None))
        if i<6: tube(T,curve(b,c,(0,0,-.08),3),[.045,.03,.015],3,to)
    crown(F,[p[:3] for p in pads],R,cells,5,1.35,(1.05,1.1,.98),.5); finish(nome,T,F,bark,H+.6,larg*1.6)
def capim():
    R=random.Random(9); F=Mesh()
    for i in range(3): a=TAU*i/6+.2; card(F,A(0,0,.52),A(math.cos(a),math.sin(a),0)*.62,A(0,0,.58),'capim',tint(R,(2.1,1.95,1.35)),lambda q:A(q[0]*.5,q[1]*.5,1))
    finish('capim',None,F,None,1.1,.6)
for f in (sumauma,castanheira,angelim,matamata,ipe,igapo,acai,buriti,paxiuba,embauba,heliconia,ubim,muda,capim): f()
arvoreta('arvoreta',71,7.4,'casca_rugosa',['folha_a','castanha'],.5,1.9); arvoreta('arvoreta2',83,5.4,'casca_escura',['folha_b','composta','palmada'],-.8,2.2)

# ---------- foto das árvores para longe (cartão virado para a câmera) ----------
PLANTAS=['anturio','calateia','feto','taja','mamorana','heliconia','ubim','muda','arvoreta','arvoreta2']
TREES=['sumauma','castanheira','angelim','matamata','ipe','igapo','acai','buriti','paxiuba','embauba']
def far():
    sc.render.engine='CYCLES'; sc.cycles.samples=9; sc.cycles.use_denoising=False; sc.cycles.transparent_max_bounces=48; sc.render.film_transparent=True; sc.view_settings.view_transform='Standard'
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=0
    for m in MATS.values():  # só a cor (a luz é a do jogo)
        nt=m.node_tree; b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'); e=nt.nodes.new('ShaderNodeEmission'); t=nt.nodes.new('ShaderNodeBsdfTransparent'); x=nt.nodes.new('ShaderNodeMixShader'); nt.links.new(b.inputs['Base Color'].links[0].from_socket,e.inputs[0]); x.inputs[0].default_value=1
        if b.inputs['Alpha'].links: nt.links.new(b.inputs['Alpha'].links[0].from_socket,x.inputs[0])
        nt.links.new(t.outputs[0],x.inputs[1]); nt.links.new(e.outputs[0],x.inputs[2]); o=next(n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'); nt.links.new(x.outputs[0],o.inputs[0])
    su=bpy.data.lights.new('s','SUN'); su.energy=0; so=bpy.data.objects.new('s',su); so.rotation_euler=(.55,.2,0); sc.collection.objects.link(so)
    cd=bpy.data.cameras.new('c'); cd.type='ORTHO'; co=bpy.data.objects.new('c',cd); sc.collection.objects.link(co); sc.camera=co; co.rotation_euler=(math.pi/2,0,0)
    A4=np.zeros((2048,2048,4),'f4'); meta={}; S=256
    k=-1; tiles={}
    for i,n in enumerate(TREES+PLANTAS):
        vs=np.concatenate([np.array([v.co[:] for v in o.data.vertices]) for o in bpy.data.objects if o.name.startswith(n+'__')]); h=float(vs[:,2].max()); r=float(np.abs(vs[:,:2]).max()); SPEC[n]=(h,r); half=max(r*1.03,h*.2); tiles[n]=[k+1,2 if i<6 or n.startswith('arvoreta') else 1]
        for o in bpy.data.objects:
            if o.type=='MESH': o.hide_render=not o.name.startswith(n+'__')
        for v in range(tiles[n][1]):
            k+=1
            for o in bpy.data.objects:
                if o.name.startswith(n+'__'): o.rotation_euler=(0,0,v*1.9)
            H=h*1.02; asp=2*half/H; W=min(256,512*asp); cd.ortho_scale=H if asp<1 else 2*half; sc.render.resolution_y=512; sc.render.resolution_x=max(8,int(round(512*asp))) ; co.location=(0,-60,H/2-h*.005)
            p=OUT+'/_t.png'; sc.render.filepath=p; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
            if asp>=1: sc.render.resolution_x=512; sc.render.resolution_y=max(8,int(round(512/asp)))
            bpy.ops.render.render(write_still=True); im=bpy.data.images.load(p); w_,h_=im.size; a=np.empty(w_*h_*4,'f4'); im.pixels.foreach_get(a); a=a.reshape(h_,w_,4); bpy.data.images.remove(im)
            # encaixa no ladrilho 256x512 por média de área
            ys=(np.linspace(0,h_,513)).astype(int); xs=(np.linspace(0,w_,257)).astype(int); pm=a.copy(); pm[...,:3]*=a[...,3:]; I=np.add.reduceat(np.add.reduceat(pm,np.minimum(ys[:-1],h_-1),0),np.minimum(xs[:-1],w_-1),1); cnt=np.maximum(1,np.diff(ys))[:,None,None]*np.maximum(1,np.diff(xs))[None,:,None]; I/=cnt; al=I[...,3:4]; I[...,:3]=np.where(al>0,I[...,:3]/np.maximum(al,1e-4),0)
            cx,cy=k%8,k//8; A4[(3-cy)*512:(4-cy)*512,cx*256:(cx+1)*256]=I
        meta[n]=[round(2*half,3),round(h*1.02,3)]+tiles[n]
    return A4,meta
import json, struct, zlib
def bleed(X):
    al=X[...,3:4]; k=al>.35; col=np.where(k,X[...,:3],0); w=k.astype('f4')
    for r in range(8):
        s=2**r; a,ww=col*w,w.copy()
        for ax in (0,1): a=a+np.roll(a,s,ax)+np.roll(a,-s,ax); ww=ww+np.roll(ww,s,ax)+np.roll(ww,-s,ax)
        m=(w==0)&(ww>0); col=np.where(m,a/np.maximum(ww,1e-6),col); w=np.where(m,1,w)
    X[...,:3]=col; return X
def png(p,X):
    b=(np.clip(X[::-1],0,1)*255+.5).astype('u1'); h,w=b.shape[:2]; ch=lambda t,d:struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
    open(p,'wb').write(b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',w,h,8,6,0,0,0))+ch(b'IDAT',zlib.compress(b''.join(b'\0'+r.tobytes() for r in b),6))+ch(b'IEND',b''))
# ---------- escaneados: junta partes, põe no chão, reduz ----------
def scan(asset,parts,name,tris,size=None,grow=1):
    import bmesh
    bpy.ops.import_scene.gltf(filepath=f'{PH}/m/{asset}/{asset}.gltf'); new=[o for o in bpy.context.selected_objects]
    for part,tag,tr in parts:
        o=next(x for x in new if x.name.split('.')[0]==part); me=o.data.copy(); me.transform(o.matrix_world); q=bpy.data.objects.new(name+'__'+tag,me); sc.collection.objects.link(q)
        n=sum(len(p.vertices)-2 for p in me.polygons)
        if n>tr:
            if tag=='R': bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0005); bm.to_mesh(me); bm.free()
            m=q.modifiers.new('d','DECIMATE'); m.ratio=tr/n; dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(q.evaluated_get(dg)); q.modifiers.clear(); q.data=me
        co=np.empty(len(me.vertices)*3,'f4'); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); q['c']=[float((co[:,0].min()+co[:,0].max())/2),float((co[:,1].min()+co[:,1].max())/2),float(co[:,2].min())]
        me.materials.clear(); me.materials.append(bpy.data.materials.get('scan_'+asset+'_'+tag) or bpy.data.materials.new('scan_'+asset+'_'+tag))
    qs=[bpy.data.objects[name+'__'+t] for _,t,_ in parts]; base=qs[-1]['c'] if len(qs)==1 else [qs[0]['c'][0],qs[0]['c'][1],min(q['c'][2] for q in qs)]
    from mathutils import Matrix
    for q in qs: q.data.transform(Matrix.Scale(grow,4)@Matrix.Translation((-base[0],-base[1],-base[2])))
    for o in new: bpy.data.objects.remove(o)
scan('anthurium_botany_01',[('anthurium_botany_01_a','S',900)],'anturio',0,grow=1.5); scan('anthurium_botany_01',[('anthurium_botany_01_b','S',700)],'anturio2',0,grow=1.8)
scan('calathea_orbifolia_01',[('calathea_orbifolia_01_a','S',800)],'calateia',0,grow=1.8)
scan('fern_02',[('fern_02_b','S',1100)],'feto',0,grow=1.5); scan('fern_02',[('fern_02_c','S',1000)],'feto2',0,grow=1.4)
scan('potted_plant_02',[('potted_plant_02_leaves','S',1100)],'taja',0,grow=1.6)
scan('pachira_aquatica_01',[('pachira_aquatica_01_bark_c','B',260),('pachira_aquatica_01_leaves_c','S',1300)],'mamorana',0,grow=2.0); scan('pachira_aquatica_01',[('pachira_aquatica_01_bark_d','B',260),('pachira_aquatica_01_leaves_d','S',1700)],'mamorana2',0,grow=1.9)
for r,n in (('rock10','pedra_a'),('rock11','pedra_b'),('rock13','pedra_c')): scan('rock_moss_set_02',[('rock_moss_set_02_'+r,'R',420)],n,0)
scan('dead_tree_trunk_02',[('dead_tree_trunk_02','R',900)],'tronco_a',0,grow=1.5); scan('dead_tree_trunk',[('dead_tree_trunk','R',500)],'tronco_b',0,grow=2.4); scan('boulder_01',[('boulder_01','R',700)],'matacao',0,grow=1.6)
# materiais dos escaneados (só para a foto de longe)
def scanmat(m):
    asset,tag=m.name[5:].rsplit('_',1); st={'potted_plant_02':'potted_plant_02_leaves','pachira_aquatica_01':'pachira_aquatica_01_'+('leaves' if tag=='S' else 'bark')}.get(asset,asset); d=f'{PH}/m/{asset}/textures/{st}'
    m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); N=nt.nodes.new; c=N('ShaderNodeTexImage'); c.image=img(d+'_diff_1k.jpg'); b=N('ShaderNodeBsdfPrincipled'); nt.links.new(c.outputs['Color'],b.inputs['Base Color']); o=N('ShaderNodeOutputMaterial'); nt.links.new(b.outputs[0],o.inputs[0])
    if os.path.exists(d+'_alpha_1k.png'): a=N('ShaderNodeTexImage'); a.image=img(d+'_alpha_1k.png',True); nt.links.new(a.outputs['Color'],b.inputs['Alpha'])
for n in ('anturio','calateia','feto','taja','mamorana','heliconia','ubim','muda'):
    for o in bpy.data.objects:
        if o.name.startswith(n+'__') and o.data.materials[0].name.startswith('scan_') and not o.data.materials[0].name in MATS: MATS[o.data.materials[0].name]=o.data.materials[0]; scanmat(o.data.materials[0])
if '--sem-longe' not in sys.argv:
    X,meta=far(); X=X; png(OUT+'/longe.png',bleed(X)); json.dump({'ordem':TREES,'tam':meta,'altura':{k:v[0] for k,v in SPEC.items()},'raio':{k:v[1] for k,v in SPEC.items()}},open(OUT+'/flora.json','w')); os.path.exists(OUT+'/_t.png') and os.remove(OUT+'/_t.png')
for o in bpy.data.objects:
    if o.type=='MESH': o.rotation_euler=(0,0,0); o.hide_render=False

res={o.name:sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.data.objects if o.type=='MESH'}; print('TRIS',json.dumps(res))
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects: o.select_set(o.type=='MESH')
for m in bpy.data.materials:  # sem imagens dentro do GLB: as texturas vão separadas em webp
    m.use_nodes=True; nt=m.node_tree
    for n in list(nt.nodes):
        if n.type=='TEX_IMAGE': nt.nodes.remove(n)
bpy.ops.export_scene.gltf(filepath=OUT+'/flora.glb',use_selection=True,export_format='GLB',export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_active_vertex_color_when_no_material=True,export_yup=True,export_apply=False,export_animations=False)
