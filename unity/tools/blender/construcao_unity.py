"""Kit de construção (palafita, 3 m por módulo), móveis, ferramentas e armas. Tudo modelado por código.
Origem das peças no centro da base; paredes na borda de trás do módulo ficam por conta do jogo.
Uso: python3 construcao_unity.py <saida> [previa.png]"""
import bpy, sys, os, math, random, json
import numpy as np
from mathutils import Matrix, Vector
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); TAU = math.tau; R = random.Random(7)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
MATS = {}
class P:
    """peça: caixas e roliços com UV em metros"""
    def __init__(s): s.v, s.f, s.u, s.m = [], [], [], []
    def malha(s, V, F, U, m): b = len(s.v); s.v += [tuple(v) for v in V]; s.f += [tuple(i + b for i in f) for f in F]; s.u += U; s.m += [m] * len(F)
    def tabua(s, c, tam, m='tabua', rot=(0, 0, 0), jit=.004, esc=.5):
        """tábua com cantos quebrados; o veio segue o lado mais comprido"""
        c = Vector(c); t = Vector(tam) / 2; L = max(range(3), key=lambda i: tam[i]); M = Matrix.Rotation(rot[2], 3, 'Z') @ Matrix.Rotation(rot[1], 3, 'Y') @ Matrix.Rotation(rot[0], 3, 'X'); o = (R.random() * 4, R.random() * 4); ch = min(t) * .25
        for ax in range(3):
            a, b = [i for i in range(3) if i != ax]
            for sg in (1, -1):
                pts, uv = [], []
                for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    p = Vector((0, 0, 0)); p[ax] = sg * t[ax]; p[a] = x * (t[a] - ch); p[b] = y * (t[b] - ch); q = p + Vector([R.uniform(-jit, jit) for _ in range(3)]); pts.append(c + M @ q); l, w = (p[a], p[b]) if a == L or b != L else (p[b], p[a]); uv.append((l * esc + o[1], w * esc + o[0]))
                F = [(0, 1, 2, 3)]
                n = (pts[1] - pts[0]).cross(pts[2] - pts[0]); 
                if n.dot(M @ Vector([sg if i == ax else 0 for i in range(3)])) < 0: F = [(3, 2, 1, 0)]
                s.malha(pts, F, uv, m)
        # chanfros: casco convexo simples por eixo comprido
        a, b = [i for i in range(3) if i != L]
        for x, y in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
            q = []
            for e, (dx, dy) in ((-1, (0, 1)), (1, (0, 1)), (1, (1, 0)), (-1, (1, 0))):
                p = Vector((0, 0, 0)); p[L] = e * (t[L] - ch * .2); p[a] = x * (t[a] - ch * dx); p[b] = y * (t[b] - ch * dy); q.append(c + M @ p)
            n = (q[1] - q[0]).cross(q[2] - q[0]); d = Vector((0, 0, 0)); d[a] = x; d[b] = y; F = [(0, 1, 2, 3)] if n.dot(M @ d) > 0 else [(3, 2, 1, 0)]; s.malha(q, F, [(-t[L] * esc + o[1], .02 + o[0]), (t[L] * esc + o[1], .02 + o[0]), (t[L] * esc + o[1], o[0]), (-t[L] * esc + o[1], o[0])], m)
    def rolico(s, a, b, r0, r1=None, m='tronco', lados=10, seg=4, torto=.012, tampa=True):
        a, b = Vector(a), Vector(b); r1 = r1 or r0 * .9; d = (b - a).normalized(); x = d.orthogonal().normalized(); y = d.cross(x); L = (b - a).length; V, U, F = [], [], []; w = Vector([R.uniform(-1, 1) for _ in range(3)]) * torto; rep = max(1, round(TAU * r0 / .7)); o = R.random()
        for i in range(seg + 1):
            t = i / seg; c = a.lerp(b, t) + w * math.sin(t * math.pi) * L; r = r0 + (r1 - r0) * t
            for k in range(lados + 1): g = TAU * k / lados; V.append(c + (x * math.cos(g) + y * math.sin(g)) * r); U.append((k / lados * rep, t * L / .9 + o))
        for i in range(seg):
            for k in range(lados): q = i * (lados + 1) + k; F.append((q, q + 1, q + lados + 2, q + lados + 1))
        s.malha(V, F, U, m)
        if tampa:
            for t, sg in ((0, -1), (seg, 1)):
                anel = [V[t * (lados + 1) + k] for k in range(lados)]; s.malha(anel, [tuple(range(lados)) if sg > 0 else tuple(reversed(range(lados)))], [(.5 + math.cos(TAU * k / lados) * r0, .5 + math.sin(TAU * k / lados) * r0) for k in range(lados)], 'topo')
    def corda(s, c, r, eixo, n=3, e=.014):
        c = Vector(c); d = Vector(eixo).normalized(); x = d.orthogonal().normalized(); y = d.cross(x)
        for j in range(n):
            q = c + d * (j - (n - 1) / 2) * e * 1.7; K = 12
            for k in range(K): a, b = TAU * k / K, TAU * (k + 1) / K; s.rolico(q + (x * math.cos(a) + y * math.sin(a)) * r, q + (x * math.cos(b) + y * math.sin(b)) * r, e * .8, e * .8, 'corda', 5, 1, 0, False)
    def lamina(s, perfil, esp, m='metal'):
        """chapa no plano YZ com fio nas bordas; perfil = [(y,z)...]"""
        n = len(perfil); cy = sum(p[0] for p in perfil) / n; cz = sum(p[1] for p in perfil) / n; V = [(0, y, z) for y, z in perfil] + [(esp, cy + (y - cy) * .7, cz + (z - cz) * .8) for y, z in perfil] + [(-esp, cy + (y - cy) * .7, cz + (z - cz) * .8) for y, z in perfil]; F = [tuple(range(n, 2 * n)), tuple(reversed(range(2 * n, 3 * n)))]
        for i in range(n): j = (i + 1) % n; F += [(i, j, n + j, n + i), (j, i, 2 * n + i, 2 * n + j)]
        s.malha(V, F, [(v[1] * 2, v[2] * 2) for v in V], m)
    def faz(s, nome):
        me = bpy.data.meshes.new(nome); me.from_pydata(s.v, [], s.f); uv = me.uv_layers.new(name='UVMap')
        for l in me.loops: uv.data[l.index].uv = s.u[l.vertex_index]
        for n in sorted(set(s.m)):
            if n not in MATS: MATS[n] = bpy.data.materials.new(n)
            me.materials.append(MATS[n])
        ns = sorted(set(s.m))
        for p, n in zip(me.polygons, s.m): p.material_index = ns.index(n); p.use_smooth = n in ('tronco', 'corda', 'bambu')
        import bmesh; b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=[f for f in b.faces if ns[f.material_index] == 'metal']) if 'metal' in ns else None; b.to_mesh(me); b.free()
        o = bpy.data.objects.new(nome, me); bpy.context.scene.collection.objects.link(o); return o
G = 3.0; H = 2.8; PE = []
def peca(f): PE.append(f().faz(f.__name__)); return f
def assoalho(p, z, n=14):
    w = G / n
    for i in range(n): p.tabua((-G / 2 + w * (i + .5), R.uniform(-.01, .01), z + R.uniform(-.004, .004)), (w * .95, G * R.uniform(.985, 1), .04))
@peca
def fundacao():
    p = P(); assoalho(p, -.02)
    for y in (-1.2, 0, 1.2): p.rolico((-1.5, y, -.13), (1.5, y, -.13), .085, .08)
    for x in (-1.25, 1.25):
        p.rolico((x, -1.5, -.29), (x, 1.5, -.29), .095, .09)
        for y in (-1.25, 1.25): p.rolico((x, y, -3.6), (x, y, -.2), .13, .11, lados=12); p.corda((x, y, -.32), .125, (0, 0, 1))
    return p
@peca
def piso():
    p = P(); assoalho(p, -.02)
    for y in (-1.2, 0, 1.2): p.rolico((-1.5, y, -.11), (1.5, y, -.11), .07, .065)
    return p
def moldura(p, h=H):
    for x in (-1.42, 1.42): p.rolico((x, 0, 0), (x, 0, h), .075, .07)
    for z in (.1, h - .08): p.rolico((-1.5, 0, z), (1.5, 0, z), .06, .055)
    for x in (-1.42, 1.42):
        for z in (.1, h - .08): p.corda((x, 0, z), .085, (0, 0, 1))
def tabuas_v(p, x0, x1, z0, z1):
    n = max(1, round((x1 - x0) / .2)); w = (x1 - x0) / n
    for i in range(n): p.tabua((x0 + w * (i + .5), R.uniform(-.008, .008) + .05, (z0 + z1) / 2), (w * .94, .03, (z1 - z0) * R.uniform(.985, 1)), rot=(0, R.uniform(-.006, .006), 0))
@peca
def parede(): p = P(); moldura(p); tabuas_v(p, -1.4, 1.4, .04, H - .02); return p
@peca
def parede_porta():
    p = P(); moldura(p); tabuas_v(p, -1.4, -.55, .04, H - .02); tabuas_v(p, .55, 1.4, .04, H - .02); tabuas_v(p, -.55, .55, 2.15, H - .02)
    for x in (-.55, .55): p.rolico((x, 0, 0), (x, 0, H - .08), .05, .05)
    p.rolico((-.6, 0, 2.12), (.6, 0, 2.12), .045, .045); return p
@peca
def parede_janela():
    p = P(); moldura(p); tabuas_v(p, -1.4, -.6, .04, H - .02); tabuas_v(p, .6, 1.4, .04, H - .02); tabuas_v(p, -.6, .6, .04, 1.0); tabuas_v(p, -.6, .6, 1.95, H - .02)
    for z in (1.0, 1.95): p.tabua((0, .02, z), (1.3, .12, .06))
    for x in (-.6, .6): p.tabua((x, .02, 1.475), (.06, .12, .95))
    return p
@peca
def porta():  # dobradiça em x=0
    p = P()
    for i in range(5): p.tabua((.1 + .2 * i + .02, 0, 1.04), (.19, .035, 2.04))
    for z in (.4, 1.7): p.tabua((.52, -.035, z), (.95, .03, .14))
    p.tabua((.52, -.035, 1.05), (1.5, .03, .12), rot=(0, -.95, 0)); p.corda((.93, -.06, 1.05), .05, (1, 0, 0), 2); return p
@peca
def telhado():  # sobe de y=-1.5 (z=0) a y=+1.5 (z=1.7), com beiral
    p = P(); inc = math.atan2(1.7, 3); c, s = math.cos(inc), math.sin(inc); q = lambda x, t, h: (x, -1.5 + t * c - h * s, t * s + h * c); L = 3 / c
    for x in (-1.42, -.5, .5, 1.42): p.rolico(q(x, -.45, 0), q(x, L, 0), .055, .05)
    for t in np.linspace(-.3, L - .1, 6): p.rolico(q(-1.5, t, .07), q(1.5, t, .07), .028, .026, 'tronco', 6)
    n = 9
    for i in range(n):  # camadas de palha, de baixo para cima
        t0 = -.62 + i * (L + .3) / n; V, U, F = [], [], []; K = 22; comp = .72
        for k in range(K + 1):
            x = -1.54 + 3.08 * k / K; fr = R.uniform(-.09, .05); al = .13 + R.uniform(-.012, .02)
            V += [q(x, t0 + fr, al + .035), q(x, t0 + comp * .55, al + .06), q(x, t0 + comp, al - .02), q(x, t0 + fr, al - .03)]; U += [(x * .5 + i * .37, 0), (x * .5 + i * .37, .28), (x * .5 + i * .37, .5), (x * .5 + i * .37, -.03)]
            if k: b = 4 * (k - 1); F += [(b, b + 4, b + 5, b + 1), (b + 1, b + 5, b + 6, b + 2), (b + 3, b + 7, b + 4, b)]
        p.malha(V, F, U, 'palha')
    V, U = [], []
    for x, t in ((-1.5, -.4), (1.5, -.4), (1.5, L), (-1.5, L)): V.append(q(x, t, .09)); U.append((x * .5, t * .5))
    p.malha(V, [(3, 2, 1, 0)], U, 'palha'); return p
@peca
def empena():  # triângulo que fecha a lateral do telhado
    p = P(); n = 14
    for i in range(n): x = -1.5 + 3 * (i + .5) / n; h = (x + 1.5) / 3 * 1.7; p.tabua((x, .05, h / 2), (.2, .03, max(.05, h)))
    p.rolico((-1.5, 0, 0), (1.5, 0, 1.7), .05, .05); return p
@peca
def escada():
    p = P(); n = 10
    for x in (-.55, .55): p.rolico((x, -1.9, -2.2), (x, 0, 0), .07, .065)
    for i in range(n): t = (i + .5) / n; p.tabua((0, -1.9 * (1 - t), -2.2 * (1 - t) + .05), (1.2, .22, .045))
    return p
@peca
def cerca():
    p = P()
    for x in (-1.45, 0, 1.45): p.rolico((x, 0, -.4), (x, 0, 1.25), .065, .05)
    for z in (.45, 1.0): p.rolico((-1.5, 0, z), (1.5, 0, z + R.uniform(-.04, .04)), .04, .035)
    return p
@peca
def fogueira():
    p = P()
    for i in range(11):
        a = TAU * i / 11; r = R.uniform(.09, .135); c = Vector((math.cos(a) * .47, math.sin(a) * .47, r * .45)); V, F, U = [], [], []; e = [R.uniform(.85, 1.25) for _ in range(3)]
        for j in range(7):
            for k in range(9): t = math.pi * j / 6; g = TAU * (k % 8) / 8; ru = 1 + .14 * math.sin(3 * g + i) * math.sin(t) + .1 * math.cos(5 * t + i); V.append(c + Vector((math.sin(t) * math.cos(g) * e[0], math.sin(t) * math.sin(g) * e[1], math.cos(t) * e[2] * .8)) * r * ru); U.append((k / 8 * .4 + i * .1, j / 6 * .3))
        for j in range(6):
            for k in range(8): b = j * 9 + k; F.append((b, b + 9, b + 10, b + 1))
        p.malha(V, F, U, 'pedra')
    for i in range(6): a = TAU * i / 6 + .3; p.rolico((math.cos(a) * .36, math.sin(a) * .36, .04), (-math.cos(a) * .05, -math.sin(a) * .05, .3), .045, .035, 'carvao', 8)
    for s in (-1, 1): p.rolico((s * .62, 0, -.1), (s * .6, 0, .95), .03, .024)
    p.rolico((-.68, 0, .93), (.68, 0, .93), .02, .02); return p
@peca
def bau():
    p = P()
    for y in (-.28, .28):
        for i in range(3): p.tabua((0, y, .1 + .17 * i), (1.0, .035, .165))
    for x in (-.49, .49):
        for i in range(3): p.tabua((x, 0, .1 + .17 * i), (.035, .56, .165))
    p.tabua((0, 0, .02), (.98, .56, .03))
    for i in range(4): p.tabua((0, -.22 + .147 * i, .53), (1.04, .142, .035))
    for x in (-.36, .36): p.tabua((x, 0, .555), (.07, .6, .02), 'metal')
    return p
@peca
def bancada():
    p = P()
    for i in range(4): p.tabua((0, -.33 + .22 * i, .88), (1.9, .21, .06))
    for x in (-.8, .8):
        for y in (-.32, .32): p.rolico((x, y, 0), (x, y, .86), .055, .05)
        p.rolico((x, -.36, .25), (x, .36, .25), .035)
    p.rolico((-.8, 0, .25), (.8, 0, .25), .035); return p
@peca
def rede():  # rede de dormir entre dois esteios
    p = P(); V, U, F = [], [], []; n, m = 20, 8
    for x in (-1.4, 1.4): p.rolico((x, 0, -.3), (x, 0, 1.7), .07, .06); p.corda((x, 0, 1.45), .075, (0, 0, 1))
    for i in range(n + 1):
        t = i / n * 2 - 1; ab = max(.03, (1 - t * t) ** .6)
        for j in range(m + 1): u = j / m * 2 - 1; V.append((t * 1.15, u * .42 * ab, 1.42 - .85 * (1 - t * t) + abs(u) ** 2 * .2 * ab)); U.append((i / n * 2.4, j / m))
    for i in range(n):
        for j in range(m): b = i * (m + 1) + j; F.append((b, b + m + 1, b + m + 2, b + 1))
    p.malha(V, F, U, 'tecido')
    for x in (-1, 1): p.rolico((x * 1.13, 0, 1.42), (x * 1.36, 0, 1.46), .015, .015, 'corda', 5, 1)
    return p
# ferramentas: cabo ao longo de +Z, mão na origem, fio para -Y
@peca
def machado(): p = P(); p.rolico((0, 0, -.12), (0, 0, .62), .017, .02, 'cabo', 10, 5, .01); p.lamina([(-.17, .44), (-.185, .53), (-.17, .62), (-.06, .57), (.05, .575), (.05, .505), (-.06, .505)], .014); return p
@peca
def machado_pedra(): p = P(); p.rolico((0, 0, -.12), (0, 0, .58), .018, .021, 'cabo', 10, 5, .02); p.lamina([(-.15, .43), (-.17, .5), (-.15, .57), (-.03, .55), (.07, .53), (.07, .48), (-.03, .455)], .028, 'pedra'); p.corda((0, 0, .5), .03, (.3, 0, 1), 4, .008); return p
@peca
def picareta(): p = P(); p.rolico((0, 0, -.12), (0, 0, .62), .018, .02, 'cabo', 10, 5, .01); p.lamina([(-.26, .5), (-.12, .57), (0, .595), (.12, .57), (.26, .5), (.12, .535), (0, .55), (-.12, .535)], .016); return p
@peca
def facao(): p = P(); p.rolico((0, 0, -.07), (0, 0, .07), .017, .018, 'cabo', 10, 2, 0); p.lamina([(-.022, .06), (-.03, .3), (-.036, .5), (-.01, .57), (.018, .52), (.018, .06)], .003); return p
@peca
def lanca(): p = P(); p.rolico((0, 0, -.8), (0, 0, .95), .016, .013, 'cabo', 8, 6, .006); p.lamina([(0, .9), (-.032, 1.0), (0, 1.19), (.032, 1.0)], .009); p.corda((0, 0, .93), .017, (0, 0, 1), 4, .006); return p
@peca
def tocha(): p = P(); p.rolico((0, 0, -.18), (0, 0, .42), .018, .022, 'cabo', 8, 3); p.rolico((0, 0, .36), (0, 0, .52), .04, .034, 'carvao', 10, 3, 0); return p
@peca
def arco():
    p = P(); n = 14; pt = lambda t: (0, -.16 * math.cos(t * math.pi / 2) + .16 - .16, t * .75) if abs(t) < .92 else (0, -.16 * math.cos(t * math.pi / 2) - .03, t * .75)
    for i in range(n): a, b = -1 + 2 * i / n, -1 + 2 * (i + 1) / n; e = lambda t: .017 * (1 - .55 * abs(t)); p.rolico(pt(a), pt(b), e(a), e(b), 'cabo', 8, 1, 0, False)
    p.rolico(pt(-1), pt(1), .0022, .0022, 'corda', 4, 1, 0); p.corda(pt(0), .018, (0, 0, 1), 6, .006)
    for v in range(len(p.v)): x, y, z = p.v[v]; p.v[v] = (x, y + .16, z)
    return p
@peca
def flecha(): p = P(); p.rolico((0, 0, 0), (0, 0, .72), .0045, .0045, 'cabo', 6, 1, 0); p.lamina([(0, .71), (-.012, .74), (0, .79), (.012, .74)], .004); [p.tabua((math.cos(a) * .014, math.sin(a) * .014, .07), (.024, .0015, .1), 'tecido', (0, 0, a), 0) for a in (0, TAU / 3, 2 * TAU / 3)]; return p
@peca
def cantil(): p = P(); p.rolico((0, 0, -.09), (0, 0, .07), .055, .058, 'cabo', 14, 3, 0); p.rolico((0, 0, .07), (0, 0, .12), .02, .018, 'cabo', 10, 1, 0); p.corda((0, 0, .03), .06, (0, 0, 1), 2, .006); return p
inf = {}
for o in PE:
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.export_scene.fbx(filepath=f'{OUT}/{o.name}.fbx', use_selection=True, object_types={'MESH'}, apply_scale_options='FBX_SCALE_ALL', bake_space_transform=True, mesh_smooth_type='FACE', bake_anim=False, path_mode='STRIP'); inf[o.name] = sum(len(q.vertices) - 2 for q in o.data.polygons)
print('KIT', json.dumps(inf), sorted(MATS))
if len(sys.argv) > 2:
    T = '/tmp/claude-0/s/386965647775/scratchpad/t2k/'; TX = dict(tabua='weathered_brown_planks_diff', tronco='rough_wood_diff', palha='thatch_roof_angled_diff', pedra='mossy_rock_diff', cabo='rough_wood_diff'); COR = dict(metal=(.35, .36, .38), corda=(.42, .32, .18), topo=(.5, .38, .24), carvao=(.05, .045, .04), tecido=(.55, .3, .16))
    for n, m in MATS.items():
        m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .8
        if n in TX: i = m.node_tree.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(T + TX[n] + '.jpg'); m.node_tree.links.new(i.outputs[0], b.inputs[0])
        else: b.inputs[0].default_value = (*COR[n], 1)
    for o in PE: o.hide_render = True
    def poe(n, l, r=0): o = bpy.data.objects.new(n, bpy.data.meshes[n]); o.location = l; o.rotation_euler = (0, 0, r); bpy.context.scene.collection.objects.link(o)
    for x in (0, 3):
        for y in (0, 3): poe('fundacao', (x, y, 0))
        poe('telhado', (x, 0, H)); poe('telhado', (x, 3, H), math.pi)
    poe('parede_porta', (0, -1.5, 0)); poe('parede_janela', (3, -1.5, 0)); poe('parede', (4.5, 0, 0), math.pi / 2); poe('parede_janela', (4.5, 3, 0), math.pi / 2); poe('empena', (4.5, 0, H), math.pi / 2); poe('porta', (-.52, -1.5, 0), -1.2); poe('escada', (0, -1.55, 0))
    poe('fundacao', (6, 0, 0)); poe('fogueira', (6.2, -.2, 0)); poe('bau', (5.4, 1, 0)); poe('fundacao', (6, 3, 0)); poe('rede', (6, 3, 0)); poe('fundacao', (-3, 0, 0)); poe('bancada', (-3, .6, 0)); poe('cerca', (-3, 1.4, 0)); poe('cerca', (-4.4, 0, 0), math.pi / 2)
    for i, n in enumerate(['machado', 'machado_pedra', 'picareta', 'facao', 'lanca', 'tocha', 'arco', 'flecha', 'cantil']): poe(n, (-4.3 + i * .33, -1.2, .85), math.pi / 2)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 20; s.cycles.use_denoising = True; s.render.resolution_x = 1400; s.render.resolution_y = 800; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; b = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); b.inputs[0].default_value = (.6, .7, .78, 1); b.inputs[1].default_value = .9
    l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN')); l.data.energy = 3.5; l.rotation_euler = (.75, .25, .4); s.collection.objects.link(l); bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -2.3)); c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(c); s.camera = c; c.data.lens = 38; c.location = (-3.2, -12, 3.6); c.rotation_euler = (math.radians(80), 0, math.radians(-17)); s.render.filepath = sys.argv[2]; bpy.ops.render.render(write_still=True)
