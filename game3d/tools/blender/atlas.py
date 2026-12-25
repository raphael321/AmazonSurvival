"""Atlas de folhagem (Blender local, `pip install bpy`): galhos montados com folhas fotografadas
(ambientCG, CC0) e renderizados de frente com fundo transparente. Saída: atlas.png 2048x2048.
Uso: python3 atlas.py <pasta com l/LeafSetXXX> <saida.png>"""
import bpy, sys, math, random, os
import numpy as np
from mathutils import Vector, Matrix, Euler
SRC, OUT = sys.argv[-2], sys.argv[-1]
TAU = math.tau

def leaves(name, scale=None):
    """recorta cada folha da prancha: lista de (u0,v0,u1,v1) com v para cima"""
    im = bpy.data.images.load(f'{SRC}/{name}/{name}_1K-PNG_Opacity.png'); w, h = im.size
    a = np.empty(w*h*4, 'f4'); im.pixels.foreach_get(a); m = a.reshape(h, w, 4)[..., 0] > .4
    s = 8; g = m[:h//s*s, :w//s*s].reshape(h//s, s, w//s, s).any((1, 3)); lab = np.zeros(g.shape, int); out = []; n = 0
    for y, x in zip(*np.nonzero(g)):
        if lab[y, x]: continue
        n += 1; st = [(y, x)]; lab[y, x] = n; pts = []
        while st:
            cy, cx = st.pop(); pts.append((cy, cx))
            for dy, dx in ((1,0),(-1,0),(0,1),(0,-1)):
                q, r = cy+dy, cx+dx
                if 0 <= q < g.shape[0] and 0 <= r < g.shape[1] and g[q, r] and not lab[q, r]: lab[q, r] = n; st.append((q, r))
        p = np.array(pts)
        if len(p) < 25: continue
        y0, x0 = p.min(0); y1, x1 = p.max(0)+1; out.append((x0*s/w, y0*s/h, x1*s/w, y1*s/h, len(p)))
    return out

MAT = {}
def mat(name, tint=(1,1,1), gain=1.0, back=None):
    k = (name, tint, gain)
    if k in MAT: return MAT[k]
    m = bpy.data.materials.new(str(k)); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N = nt.nodes.new; L = nt.links.new
    c = N('ShaderNodeTexImage'); c.image = bpy.data.images.load(f'{SRC}/{name}/{name}_1K-PNG_Color.png', check_existing=True)
    o = N('ShaderNodeTexImage'); o.image = bpy.data.images.load(f'{SRC}/{name}/{name}_1K-PNG_Opacity.png', check_existing=True); o.image.colorspace_settings.name = 'Non-Color'
    at = N('ShaderNodeAttribute'); at.attribute_name = 'tom'
    mx = N('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1
    L(c.outputs['Color'], mx.inputs['A']); L(at.outputs['Color'], mx.inputs['B'])
    df = N('ShaderNodeBsdfDiffuse'); tl = N('ShaderNodeBsdfTranslucent'); ad = N('ShaderNodeMixShader'); ad.inputs[0].default_value = .35
    for b in (df, tl): L(mx.outputs['Result'], b.inputs['Color'])
    L(df.outputs[0], ad.inputs[1]); L(tl.outputs[0], ad.inputs[2])
    tr = N('ShaderNodeBsdfTransparent'); ms = N('ShaderNodeMixShader'); L(o.outputs['Color'], ms.inputs[0]); L(tr.outputs[0], ms.inputs[1]); L(ad.outputs[0], ms.inputs[2])
    ou = N('ShaderNodeOutputMaterial'); L(ms.outputs[0], ou.inputs[0]); MAT[k] = m; return m

class Batch:
    def __init__(s): s.d = {}
    def leaf(s, name, rect, base, direction, normal, length, aspect=None, tone=(1,1,1), bend=.18, flip=False, horizontal=False):
        """folha com a base em `base`, apontando para `direction`; dobrada no meio e curvada"""
        u0, v0, u1, v1 = rect[:4]; d = Vector(direction).normalized(); n = Vector(normal); x = d.cross(n)
        if x.length < 1e-4: x = d.cross(Vector((.3,.2,1)))
        x.normalize(); n = x.cross(d).normalized(); ar = aspect or ((v1-v0)/(u1-u0) if horizontal else (u1-u0)/(v1-v0)); W = length*ar
        V, F, U, C = s.d.setdefault(name, ([], [], [], [])); o = len(V); S = 4
        for i in range(S+1):
            t = i/S; c = Vector(base) + d*length*t - n*bend*length*t*t
            for j, w in enumerate((-.5, 0, .5)):
                V.append(c + x*W*w + n*(abs(w)*.22*W)); q = w+.5
                U.append((u0+(u1-u0)*(1-t if flip else t), v0+(v1-v0)*q) if horizontal else (u0+(u1-u0)*q, v0+(v1-v0)*(1-t if flip else t))); C.append(tone)
        for i in range(S):
            for j in range(2): a = o+i*3+j; F.append((a, a+1, a+4, a+3))
    def tube(s, pts, r0, r1, col):
        V, F, U, C = s.d.setdefault('_galho', ([], [], [], [])); o = len(V); n = len(pts)
        for i, p in enumerate(pts):
            p = Vector(p); d = (Vector(pts[min(i+1, n-1)])-Vector(pts[max(i-1, 0)])).normalized(); x = d.orthogonal().normalized(); y = d.cross(x); r = r0+(r1-r0)*i/(n-1)
            for k in range(6): a = TAU*k/6; V.append(p+(x*math.cos(a)+y*math.sin(a))*r); U.append((0, 0)); C.append(col)
        for i in range(n-1):
            for k in range(6): a = o+i*6+k; b = o+i*6+(k+1)%6; F.append((a, b, b+6, a+6))
    def build(s):
        for name, (V, F, U, C) in s.d.items():
            me = bpy.data.meshes.new('b'); me.from_pydata(V, [], F); uv = me.uv_layers.new(name='UV'); at = me.attributes.new('tom', 'FLOAT_COLOR', 'POINT')
            at.data.foreach_set('color', np.c_[np.array(C), np.ones(len(C))].astype('f4').ravel())
            for l in me.loops: uv.data[l.index].uv = U[l.vertex_index]
            if name == '_galho':
                m = bpy.data.materials.get('_galho') or bpy.data.materials.new('_galho'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
                a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'tom'; d = nt.nodes.new('ShaderNodeBsdfDiffuse'); o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(a.outputs['Color'], d.inputs['Color']); nt.links.new(d.outputs[0], o.inputs[0])
            else: m = mat(name)
            me.materials.append(m); me.polygons.foreach_set('use_smooth', [True]*len(me.polygons)); bpy.context.scene.collection.objects.link(bpy.data.objects.new('b', me))

L = {n: leaves(n) for n in ('LeafSet022','LeafSet024','LeafSet018','LeafSet003','LeafSet013','LeafSet025','LeafSet007','LeafSet023','Foliage008','Foliage006','Foliage001')}
for k, v in L.items(): print(k, len(v), [tuple(round(q, 2) for q in r[:4]) for r in v[:3]])
WOOD = (.10, .075, .05); PET = (.16, .20, .07)
def tone(R, base=(1,1,1), v=.25): k = R.uniform(1-v, 1+v*.6); w = R.uniform(-.06, .10); return (base[0]*k*(1+w), base[1]*k, base[2]*k*(1-w))

# Cada ladrilho desenha em [-1,1]² (largura pode ser 2:1); y para cima, câmera olhando -z
def sprig(R, sets, n=140, lsize=(.30, .42), base=(1,1,1), spread=1.0, droop=.15, twigs=15):
    """ramalhete cheio visto de lado/cima: galhinhos saindo do centro-baixo"""
    B = Batch()
    for t in range(twigs):
        a = math.pi/2 + (t/twigs-.5)*TAU*spread + R.uniform(-.16, .16); Lg = R.uniform(.70, .84) if t % 3 else R.uniform(.38, .55); z = R.uniform(-.3, .3)
        o = Vector((R.uniform(-.06,.06), -.06, -.15)); e = o + Vector((math.cos(a)*Lg, math.sin(a)*Lg+.06, z)); m = (o+e)/2 + Vector((0, .06, 0)); B.tube([o, m, e], .014, .005, WOOD)
        k = n//twigs
        for i in range(k):
            f = .22+.78*(i+.5)/k; p = o*(1-f)**2 + m*2*f*(1-f) + e*f*f; dr = (e-o).normalized(); sd = Vector((-dr.y, dr.x, 0))*(1 if i % 2 else -1)
            d = dr*R.uniform(.35, .8) + sd*R.uniform(.5, 1.0) + Vector((0, -droop, R.uniform(-.35, .5)))
            if i == k-1: d = dr
            s = R.choice(sets); B.leaf(s, R.choice(L[s]), p, d, (R.uniform(-.5,.5), R.uniform(-.2,.6), 1), R.uniform(*lsize), tone=tone(R, base), bend=R.uniform(.05, .35))
    B.build()
def whorl(R, set_, clusters=11, fingers=6, lsize=.36, base=(1,1,1)):
    """folha palmada (samauma, mamorana): 5-7 foliolos saindo do mesmo ponto"""
    B = Batch()
    for c in range(clusters):
        r = .70*math.sqrt((c+.4)/clusters); a = 2.4*c+R.uniform(-.2,.2); p = Vector((math.cos(a)*r, math.sin(a)*r, .35-.45*r+R.uniform(-.25,.25))); B.tube([(0,-.45,-.3), p*.55+Vector((0,-.08,-.12)), p], .012, .005, PET)
        o = R.random()*TAU; f = fingers+R.randint(-1, 1)
        for i in range(f):
            b = o+TAU*i/f; d = Vector((math.cos(b), math.sin(b), R.uniform(-.35, -.05))); B.leaf(set_, R.choice(L[set_]), p+d*.03, d, (0, .15, 1), lsize*R.uniform(.85, 1.12), aspect=.34, tone=tone(R, base), bend=.2)
    B.build()
def pinnate_sprig(R, n=14, base=(1,1,1)):
    """folha composta (angelim, acapu): foliolos em pares ao longo da raque"""
    B = Batch()
    for t in range(n):
        a = math.pi/2+(t/n-.5)*TAU+R.uniform(-.12,.12); o = Vector((0,-.05,0)); Lg = R.uniform(.76,.90) if t % 2 else R.uniform(.5,.68); e = o+Vector((math.cos(a)*Lg, math.sin(a)*Lg+.05, R.uniform(-.25,.25))); m = (o+e)/2+Vector((0,.09,0)); B.tube([o,m,e], .010, .004, PET)
        for i in range(9):
            f = .24+.76*i/8; p = o*(1-f)**2+m*2*f*(1-f)+e*f*f; dr = (e-m).normalized(); 
            for sg in (1,-1):
                d = dr*.55+Vector((-dr.y, dr.x, 0))*sg+Vector((0,-.08,R.uniform(-.1,.3))); B.leaf('LeafSet003', R.choice(L['LeafSet003']), p, d, (0,.2,1), .20*(1-.35*abs(f-.55))*R.uniform(.9,1.1), aspect=.40, tone=tone(R, base), bend=.12)
    B.build()
def frond(R, n=34, droop=.9, width=.42, base=(1,1,1), wide=False):
    """folha de palmeira deitada em x de -2 a 2 (ladrilho 2:1), foliolos dos dois lados"""
    B = Batch(); pts = [(-1.96+3.8*i/8, .02*math.sin(i*.6), 0) for i in range(9)]; B.tube(pts, .026, .006, (.22,.26,.10)); st = 'Foliage008' if not wide else 'LeafSet018'
    for i in range(n):
        t = i/(n-1); x = -1.72+3.5*t; w = width*(math.sin(math.pi*min(1,.16+t*.80))**.55)*2.0
        for sg in (1,-1):
            a = (1.25-.75*t)*sg+R.uniform(-.07,.07); d = Vector((math.cos(a), math.sin(a), R.uniform(-.28,.12)))
            r = R.choice(L[st]); B.leaf(st, r, (x+R.uniform(-.02,.02), 0, 0), d, (0,0,1), min(w, .97/max(.2,abs(math.sin(a)))), aspect=.15 if not wide else .30, tone=tone(R, base), bend=.12*droop, horizontal=not wide)
    B.build()
def fanleaf(R, base=(1,1,1)):
    """leque do buriti"""
    B = Batch(); c = Vector((0,-.30,0)); B.tube([(0,-1,0),(0,-.6,0),c], .035, .02, (.22,.27,.10)); n = 40
    for i in range(n):
        a = math.pi/2+(-2.55+5.1*i/(n-1)); d = Vector((math.cos(a), math.sin(a), R.uniform(-.12,.12))); q = 1.18 if abs(a-math.pi/2) < 1.4 else .72+.4*max(0,1-(abs(a-math.pi/2)-1.4))
        B.leaf('Foliage008', R.choice(L['Foliage008']), c+d*.02, d, (0,0,1), q*R.uniform(.92,1.03), aspect=.16, tone=tone(R, base, .3), bend=.10, horizontal=True)
    B.build()
def cecropia(R):
    """folha da embauba: grande, redonda, 9-11 lobos"""
    B = Batch(); c = Vector((0,-.05,0)); B.tube([(0,-1,-.1),(0,-.5,-.05),c], .03, .02, (.28,.22,.14)); n = 10
    for i in range(n):
        a = math.pi/2+(-2.5+5.0*i/(n-1)); d = Vector((math.cos(a), math.sin(a), -.05)); Lg = .93-.24*(abs(i-(n-1)/2)/(n/2))**2; B.leaf('LeafSet018', R.choice(L['LeafSet018']), c-d*.04, d, (0,0,1), Lg, aspect=.40, tone=(.80,1.0,.85), bend=.12)
    B.build()
def vine(R):
    """cipo folhoso pendurado (ladrilho alto)"""
    B = Batch()
    for s in range(3):
        x0 = (-.45,.1,.5)[s]; ln = (2.0,1.75,1.45)[s]; pts = [(x0+.09*math.sin(i*1.3+s), 1-ln*i/10, R.uniform(-.05,.05)) for i in range(11)]; B.tube(pts, .016, .008, WOOD)
        for i in range(30):
            f = i/30*10; j = int(f); p = Vector(pts[j]).lerp(Vector(pts[min(10,j+1)]), f-j); sg = 1 if i % 2 else -1; B.leaf('LeafSet023', R.choice(L['LeafSet023']), p, (sg*R.uniform(.4,1), -R.uniform(.5,1), R.uniform(0,.4)), (0,.3,1), R.uniform(.20,.31), tone=tone(R, (.8,1.0,.62)), bend=.2, horizontal=True, aspect=.75)
    B.build()
def broadblade(R, kind):
    """folha unica larga (heliconia/bananeira-brava)"""
    B = Batch(); B.tube([(-2,0,0),(0,0,.02),(1.9,0,0)], .03, .008, (.30,.38,.14)); r = L['LeafSet018'][kind]
    B.leaf('LeafSet018', r, (-1.75,0,-.01), (1,0,0), (0,0,1), 3.65, aspect=.50, tone=(.72,.86,.62), bend=0); B.build()
def grass(R):
    B = Batch()
    for i in range(46):
        x = R.uniform(-.75,.75); a = math.pi/2-(x*.5)+R.uniform(-.28,.28); B.leaf('Foliage008', R.choice(L['Foliage008']), (x*.6,-1,R.uniform(-.2,.2)), (math.cos(a),math.sin(a),R.uniform(-.2,.2)), (R.uniform(-.6,.6),0,1), R.uniform(1.0,1.9), aspect=.075, tone=tone(R,(1.8,1.75,1.1),.35), bend=R.uniform(-.25,.35), horizontal=True)
    B.build()

# (coluna, linha, larg, alt em ladrilhos de 512; linha 0 = topo) -> desenho
T = {
 'folha_a': (0,0,1,1, lambda R: sprig(R, ['LeafSet022'], 165, (.24,.34), (1.10,1.22,.95))),
 'folha_b': (1,0,1,1, lambda R: sprig(R, ['LeafSet024','LeafSet022'], 165, (.20,.30), (1.0,1.18,.85))),
 'castanha': (2,0,1,1, lambda R: sprig(R, ['LeafSet003'], 120, (.32,.46), (1.5,1.65,1.2), droop=.4)),
 'composta': (3,0,1,1, lambda R: pinnate_sprig(R, 17, (1.65,1.8,1.25))),
 'palmada': (0,1,1,1, lambda R: whorl(R, 'LeafSet022', 26, 6, .33, (1.15,1.32,.95))),
 'ipe': (1,1,1,1, lambda R: sprig(R, ['LeafSet007'], 330, (.11,.18), (1.45,1.35,.62), twigs=17, droop=0)),
 'embauba': (2,1,1,1, cecropia),
 'leque': (3,1,1,1, lambda R: fanleaf(R, (1.7,1.75,1.25))),
 'palma': (0,2,2,1, lambda R: frond(R, 52, .9, .46, (1.75,1.85,1.35))),
 'palma_larga': (2,2,2,1, lambda R: frond(R, 15, .5, .46, (.80,.95,.65), True)),
 'lamina': (0,3,2,1, lambda R: broadblade(R, 0)),
 'cipo': (2,3,1,1, vine),
 'capim': (3,3,1,1, grass),
}
sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 20; sc.cycles.use_denoising = False; sc.cycles.transparent_max_bounces = 40; sc.render.film_transparent = True
sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = .85
su = bpy.data.lights.new('s', 'SUN'); su.energy = 1.1; su.angle = .3; so = bpy.data.objects.new('s', su); so.rotation_euler = (-.7, .35, 0); sc.collection.objects.link(so)
cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; co = bpy.data.objects.new('c', cd); co.location = (0, 0, 6); sc.collection.objects.link(co); sc.camera = co
A = np.zeros((2048, 2048, 4), 'f4'); tmp = OUT+'.tile.png'
for name, (cx, cy, tw, th, fn) in T.items():
    for o in [o for o in bpy.data.objects if o.type == 'MESH']: bpy.data.objects.remove(o)
    fn(random.Random(sum(map(ord, name)))); sc.render.resolution_x = tw*512; sc.render.resolution_y = th*512; cd.ortho_scale = 2.04*max(tw, th)
    sc.render.filepath = tmp; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(tmp); a = np.empty(tw*512*th*512*4, 'f4'); im.pixels.foreach_get(a); bpy.data.images.remove(im); y0 = (4-cy-th)*512
    A[y0:y0+th*512, cx*512:(cx+tw)*512] = a.reshape(th*512, tw*512, 4); print('ok', name, flush=True)
# espalha a cor para fora das folhas (sem halo escuro nos mipmaps)
rgb, al = A[..., :3].copy(), A[..., 3:4].copy(); k = al > .5; col = np.where(k, rgb, 0); wgt = k.astype('f4')
for r in range(9):
    s = 2**r; acc = col*wgt; ww = wgt.copy(); 
    for ax in (0, 1):
        acc = acc+np.roll(acc, s, ax)+np.roll(acc, -s, ax); ww = ww+np.roll(ww, s, ax)+np.roll(ww, -s, ax)
    m = (wgt == 0) & (ww > 0); col = np.where(m, acc/np.maximum(ww, 1e-6), col); wgt = np.where(m, 1, wgt)
A[..., :3] = col
os.remove(tmp)
import struct, zlib
b = (np.clip(A[::-1], 0, 1)*255+.5).astype('u1'); raw = b''.join(b'\0'+r.tobytes() for r in b)
ch = lambda t, d: struct.pack('>I', len(d))+t+d+struct.pack('>I', zlib.crc32(t+d))
open(OUT, 'wb').write(b'\x89PNG\r\n\x1a\n'+ch(b'IHDR', struct.pack('>IIBBBBB', 2048, 2048, 8, 6, 0, 0, 0))+ch(b'IDAT', zlib.compress(raw, 6))+ch(b'IEND', b''))
