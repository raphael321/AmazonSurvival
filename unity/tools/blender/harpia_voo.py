"""Harpia de asas abertas, para voar: usa corpo, cabeça, pés e cauda do modelo pousado e ganha asas novas, pena por pena.
As asas do modelo original são um relevo do corpo (não há asa por dentro para desdobrar): aqui elas são alisadas no flanco.
Uso: blender -b --factory-startup -P harpia_voo.py -- <pasta Criaturas> <saida.fbx> [arquivo.blend]
Medidas em metros, frente em -Y, esquerda em +X. Materiais: 'harpia' (textura do corpo) e 'harpia_asas' (harpia_penas.py)."""
import bpy, sys, os, math
import numpy as np
from mathutils import Matrix, Vector, Quaternion

ARG = sys.argv[sys.argv.index('--') + 1:]; ENT, SAI = ARG[:2]
suave = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bpy.ops.import_scene.fbx(filepath=ENT + '/harpia.fbx')
cena = bpy.context.scene; rig = next(o for o in cena.objects if o.type == 'ARMATURE'); corpo = next(o for o in cena.objects if o.type == 'MESH')
bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active = rig; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me = corpo.data; n = len(me.vertices); co = np.empty(n * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3).astype(float)

# ---------- 1. asas fechadas viram flanco ----------
# vinco de cima (x, z) e de baixo (x, z) entre a asa e o corpo, medidos em fatias ao longo do corpo
V = np.array([(-.40, .115, .59, .115, .55), (-.36, .115, .59, .115, .55), (-.33, .13, .605, .13, .50), (-.30, .15, .615, .147, .435), (-.25, .145, .635, .162, .405), (-.19, .12, .63, .165, .365), (-.13, .10, .612, .155, .335), (-.08, .085, .577, .142, .325),
              (-.02, .07, .523, .133, .315), (.03, .08, .455, .122, .302), (.09, .08, .393, .11, .282), (.15, .082, .305, .09, .24), (.20, .09, .25, .09, .23)])
q = [np.interp(co[:, 1], V[:, 0], V[:, i]) for i in range(1, 5)]
U, L = np.stack(q[:2], 1), np.stack(q[2:], 1); P = np.stack([abs(co[:, 0]), co[:, 2]], 1); D = U - L; comp = np.linalg.norm(D, axis=1); D /= comp[:, None]; N = np.stack([D[:, 1], -D[:, 0]], 1)
d = ((P - L) * N).sum(1); t = ((P - L) * D).sum(1) / comp; tc = np.clip(t, 0, 1)
asa = (d > 0) & (co[:, 1] > -.41) & (co[:, 1] < .19) & (P[:, 1] > L[:, 1] - .07) & (P[:, 1] < U[:, 1] + .07)
alvo = L + (U - L) * tc[:, None] + N * (comp * .17 * 4 * tc * (1 - tc) + .10 * d)[:, None]
f = asa * (1 - suave((co[:, 1] - .14) / .05)); novo = P + (alvo - P) * f[:, None]
sinal = np.sign(co[:, 0]); co[:, 0] = np.where(asa, novo[:, 0] * sinal, co[:, 0]); co[:, 2] = np.where(asa, novo[:, 1], co[:, 2])
ar = np.empty(len(me.edges) * 2, 'i4'); me.edges.foreach_get('vertices', ar); ar = ar.reshape(-1, 2)
def alisa(p, peso, vezes):
    for _ in range(vezes):
        s = np.zeros_like(p); k = np.zeros(len(p)); np.add.at(s, ar[:, 0], p[ar[:, 1]]); np.add.at(s, ar[:, 1], p[ar[:, 0]]); np.add.at(k, ar[:, 0], 1); np.add.at(k, ar[:, 1], 1); p = p + (s / np.maximum(k, 1)[:, None] - p) * peso[:, None]
    return p
co = alisa(co, asa * .5, 14)
# a cauda fechada vira um toco; as penas em leque vêm depois
bc, ec = np.array([0, .19, .265]), np.array([0, .30, -.18]); ec /= np.linalg.norm(ec); r = co - bc; ao = r @ ec; per = r - ao[:, None] * ec; k = suave(ao / .30); rabo = (ao > 0) & (co[:, 1] > .15) & (co[:, 2] < .42)
co[rabo] = (bc + (ao * (1 - .62 * k))[:, None] * ec + per * np.stack([1 - .55 * k, 1 - .88 * k, 1 - .88 * k], 1))[rabo]
me.vertices.foreach_set('co', co.astype('f4').ravel()); me.update()
print('ASA VIROU FLANCO', int(asa.sum()), 'de', n)

# pesos das asas antigas passam para o corpo
G = corpo.vertex_groups; W = {g.name: np.zeros(n) for g in G}
for v in me.vertices:
    for g in v.groups: W[G[g.group].name][v.index] = g.weight
velho = sum(W.pop(k) for k in list(W) if k.startswith('Wing')); frente = 1 - suave((co[:, 1] + .30) / .30)
W['Spine_0'] += velho * frente; W['Root'] += velho * (1 - frente); G.clear()
def grava(ob, W):
    for k, w in W.items():
        g = ob.vertex_groups.new(name=k)
        for i in np.nonzero(w > .004)[0]: g.add([int(i)], float(w[i]), 'REPLACE')
grava(corpo, W)

# ---------- 2. pose de voo: corpo deitado, cabeça à frente, pernas recolhidas ----------
B = rig.pose.bones
def gira(nome, graus):
    b = B[nome]; bpy.context.view_layer.update(); h = b.matrix.translation.copy(); b.matrix = Matrix.Translation(h) @ Matrix.Rotation(math.radians(graus), 4, 'X') @ Matrix.Translation(-h) @ b.matrix
gira('Root', 32); gira('Head_0', -13); gira('Head_1', -13); gira('Tail_0', -4)
for s in ('Left', 'Right'): gira(f'Foot_{s}_0', 42); gira(f'Foot_{s}_1', 66)
bpy.context.view_layer.update(); md = next(x for x in corpo.modifiers if x.type == 'ARMATURE'); md.use_deform_preserve_volume = True
bpy.ops.object.select_all(action='DESELECT'); corpo.select_set(True); bpy.context.view_layer.objects.active = corpo; bpy.ops.object.modifier_apply(modifier=md.name)
bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.armature_apply(selected=False); bpy.ops.object.mode_set(mode='OBJECT')
sub = -.0 - rig.data.bones['Root'].head_local.y; T = Matrix.Translation((0, sub, 0)); me.transform(T); rig.data.transform(T)
cf = np.empty(n * 3, 'f4'); me.vertices.foreach_get('co', cf); cf = cf.reshape(-1, 3)

# ---------- 3. asa esquerda ----------
om = np.nonzero(asa & (sinal > 0) & (np.abs(tc - .55) < .2))[0]; om = om[np.argsort(cf[om, 1])[:40]].copy(); S = cf[om].mean(0); print('OMBRO', S.round(3))
S = np.array([.075, S[1] + .055, S[2] + .012])
J = np.array([S, S + (.185, .085, .022), S + (.40, -.030, .046), S + (.545, .012, .056)])   # ombro, cotovelo, punho, ponta da mão
arco = np.r_[0, np.cumsum(np.linalg.norm(np.diff(J, axis=0), axis=1))]; arco /= arco[-1]; sC, sP = arco[1], arco[2]
def lin(s, v): return np.array([np.interp(s, arco, [p[i] for p in v]) for i in range(3)])
osso = lambda s: lin(s, J)
borda = lambda s: lin(s, [S + (0, -.085, 0), S + (.18, -.048, .018), S + (.395, -.072, .044), S + (.56, -.012, .056)])   # bordo de ataque
raizp = lambda s: osso(s) + np.array([0, .035 * (1 - s) + .008, -.002])                          # linha de onde saem as penas de voo
grossura = lambda s: np.interp(s, [0, sC, sP, 1], [.040, .027, .018, .007])
ang = lambda s: math.radians(np.interp(s, [0, sC, (sC + sP) / 2, sP, sP + (1 - sP) * .5, 1], [97, 93, 87, 76, 44, 9]))   # 0 = para fora, 90 = para trás
def pesa(s):
    a = 1 - suave(np.array(s / .13)); r = {'Spine_0': float(a)}; k = [suave(np.array((s - c) / .30 + .5)) for c in (sC, sP)]
    r['Wing_Left_0'] = float((1 - a) * (1 - k[0])); r['Wing_Left_1'] = float((1 - a) * k[0] * (1 - k[1])); r['Wing_Left_2'] = float((1 - a) * k[1]); return r
vs, fs, uvs, pes = [], [], [], []
un = lambda v: v / np.linalg.norm(v)

def quadro(col, fila): x = col / 8; return (x + .004, (.5, .25, 0)[fila] + .004, .125 - .008, (.5, .25, .25)[fila] - .008)
def folha(base, di, cima, comp, larg, perfil, nl, quad, w, curva=0., conc=.10, verso=False, flexa=0.):
    """uma face de pena: 3 colunas de vértices, da base à ponta"""
    di = un(di); lado = un(np.cross(di, cima)); cima = un(np.cross(lado, di)); k0 = len(vs); x0, y0, dx, dy = quad
    for i in range(nl + 1):
        t = 1 - (1 - i / nl) ** 1.45; h = perfil(t) * larg / 2; c = base + di * comp * t + cima * curva * comp * t * t
        for j in (-1, 0, 1):
            vs.append(c + lado * h * j - cima * conc * h * abs(j)); uvs.append((x0 + dx * (.5 + .5 * j * (.25 + .75 * min(1, perfil(t)))), y0 + dy * t)); ww = dict(w)
            if flexa and 'Wing_Left_2' in ww: m = float(suave(np.array(t * 1.5))) * ww['Wing_Left_2'] * flexa; ww['Wing_Left_3'] = m; ww['Wing_Left_2'] -= m
            pes.append(ww)
    for i in range(nl):
        for j in (0, 1): a = k0 + i * 3 + j; b = (a, a + 1, a + 4, a + 3); fs.append(b[::-1] if not verso else b)

ponta = lambda t, c: math.sqrt(max(0., 1 - max(0., (t - c) / (1 - c)) ** 2))
p_prim = lambda t: (.55 + .45 * min(1, t / .22)) * (1 - .34 * float(suave(np.array((t - .42) / .22)))) * max(.34, ponta(t, .86))
p_sec = lambda t: (.6 + .4 * min(1, t / .2)) * max(.42, ponta(t, .84))
p_cob = lambda t: (.6 + .4 * min(1, t / .25)) * max(.30, ponta(t, .52))
Z = np.array([0, 0, 1.])
def dirige(a, z=0.): return np.array([math.cos(a), math.sin(a), z])

voo = [(s, 'p') for s in np.linspace(sP + .01, 1, 10)] + [(s, 's') for s in np.linspace(.03, sP - .012, 17)]
for k, (s, tipo) in enumerate(sorted(voo)):
    a = ang(s); base = raizp(s) + Z * (.0011 * (k % 3) - .0009 * k * .5); w = pesa(s)
    if tipo == 'p': e = (s - sP) / (1 - sP); comp = .365 + .115 * math.sin(math.pi * min(1, e * 1.12) * .72) - .05 * max(0, e - .8) * 5; larg = .076 - .012 * e; cur = .07 + .09 * e; pf = p_prim; cols = (k % 2, 2 + k % 2); nl = 10
    else: comp = np.interp(s, [0, sC, sP], [.300, .345, .372]); larg = .070; cur = .0; pf = p_sec; cols = (4 + k % 2, 6 + k % 2); nl = 7
    di = dirige(a, -.045 if tipo == 's' else -.02); rol = un(Z + .05 * np.array([math.sin(a), -math.cos(a), 0]))  # penas em telhado
    folha(base + rol * .0008, di, rol, comp, larg, pf, nl, quadro(cols[0], 0), w, cur, flexa=.95); folha(base - rol * .0008, di, rol, comp, larg, pf, nl, quadro(cols[1], 0), w, cur, verso=True, flexa=.95)

# miolo da asa: braço e pele, em seção de aerofólio
ST = np.linspace(0, 1, 15); K = 12; k0 = len(vs)
def secao(s, g):
    a, b = borda(s), raizp(s) + np.array([0, .012, 0]); c = (a + b) / 2; th = grossura(s); f = .5 - .5 * math.cos(g); alto = math.sin(g) * th * (1.35 - .7 * f) * (1 if g <= math.pi else .55)
    return a + (b - a) * f + Z * alto
for s in ST:
    for j in range(K):
        g = 2 * math.pi * j / K; vs.append(secao(s, g)); x0, y0, dx, dy = quadro(0 if g < math.pi else 1, 2); uvs.append((x0 + dx * .5, y0 + dy * (.2 + .6 * s))); pes.append(pesa(s))
for i in range(len(ST) - 1):
    for j in range(K): a = k0 + i * K + j; b = k0 + i * K + (j + 1) % K; fs.append((a, a + K, b + K, b))
fs.append(tuple(k0 + (len(ST) - 1) * K + j for j in range(K))[::-1])

# coberteiras: fileiras de escamas sobre o miolo, da borda de trás para a da frente
rng = np.random.default_rng(3)
def fileira(fr, n, comp, larg, cima, cols, s0=.0, s1=1., ergue=.10):
    for i in range(n):
        s = s0 + (s1 - s0) * (i + .5 + .25 * (rng.random() - .5)) / n; g0 = g = math.acos(1 - 2 * fr); g = g if cima else 2 * math.pi - g; p = secao(s, g); p2 = secao(s, g + (.12 if cima else -.12)); a = ang(min(s, 1)) * (.9 if s > sP else 1)
        incl = np.clip((p2 - p)[2] / max(1e-4, np.linalg.norm((p2 - p)[:2])), -.9, .9); e = 1 if cima else -1; k = np.interp(s, [0, sP, 1], [1.05, 1, .72]) * (.94 + .12 * rng.random())
        cc = comp * k; alto = math.sin(g0) * grossura(s) * (1.35 - .7 * fr) * (1 if cima else .55); folga = .011 if cima else .007
        rampa = max(e * incl * .85 + ergue, (folga - alto) / cc + .10)   # a ponta pousa sobre as penas de voo, nunca atravessa
        di = un(dirige(a, e * rampa - .04 * fr)); nn = un(Z * e - di * (Z * e @ di)); folha(p - di * comp * .12 + nn * .001, di, nn, comp * k, larg * k, p_cob, 4, quadro(cols[i % len(cols)], 1), pesa(s), curva=-.10, conc=.22, verso=False)
for r in ((.90, 27, .135, .044, (0, 1)), (.72, 24, .098, .043, (0, 1)), (.55, 23, .080, .040, (1, 2)), (.39, 22, .068, .038, (0, 1)), (.25, 21, .058, .037, (1, 2)), (.13, 20, .050, .036, (0, 1)), (.04, 20, .042, .035, (1, 2))): fileira(r[0], r[1], r[2], r[3], True, r[4])
for r in ((.88, 25, .120, .046, (4, 5)), (.64, 22, .088, .044, (3, 4)), (.42, 20, .072, .042, (5, 3)), (.22, 19, .058, .040, (3, 4)), (.07, 19, .046, .037, (3,))): fileira(r[0], r[1], r[2], r[3], False, r[4], ergue=.06)

# flanco: escamas escuras onde a asa fechada ficava
no = np.empty(n * 3, 'f4'); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3); cand = np.nonzero(asa & (sinal > 0) & (f > .9) & (tc > .06) & (tc < .90) & (abs(no[:, 1]) < .6) & (no[:, 0] > .15))[0]; rng.shuffle(cand); pos = []
for i in cand:
    if all(np.linalg.norm(cf[i] - cf[j]) > .034 for j in pos): pos.append(i)
for i in pos:
    nn = un(no[i].astype(float)); di = np.array([0, 1., -.12]); di = un(di - nn * (di @ nn)); w = {k: float(x[i]) for k, x in W.items() if x[i] > .02}; z = sum(w.values()); w = {k: x / z for k, x in w.items()}; k = .9 + .2 * rng.random()
    folha(cf[i] - di * .012 + nn * .001, un(di + nn * .13), nn, .078 * k, .050 * k, p_cob, 4, quadro(int(rng.integers(0, 3)), 1), w, curva=-.12, conc=.22)
# cauda em leque: 12 penas barradas, as do meio por cima
b0, b1 = (np.array(rig.data.bones[x].head_local) for x in ('Tail_0', 'Tail_1')); eixo = un(b1 - b0); eixo[0] = 0; cimac = un(np.cross(np.array([1., 0, 0]), eixo)); cimac = cimac if cimac[2] > 0 else -cimac; rz = b1 - eixo * .10 + cimac * .004
def cauda(ang_, x, comp, larg, h, quad, verso, nl=8, curva=-.03, pf=p_sec):
    a = math.radians(ang_); di = eixo * math.cos(a) + np.array([1., 0, 0]) * math.sin(a); nn = cimac
    folha(rz + np.array([x, 0, 0]) + cimac * h, di, nn, comp, larg, pf, nl, quad, {'Tail_1': .75, 'Tail_0': .25}, curva=curva, conc=.10, verso=verso)
for i in range(6):   # só o lado esquerdo; o espelho faz o outro
    g_ = 2.2 + 4.3 * i; h = .010 - .0022 * i; cauda(g_, .006 + .009 * i, .40 - .0035 * i * i, .072, h + .0008, quadro(6, 1), False); cauda(g_, .006 + .009 * i, .40 - .0035 * i * i, .072, h - .0008, quadro(7, 1), True)
for i in range(4): cauda(3 + 7 * i, .010 + .016 * i, .17 - .012 * i, .060, .020 - .002 * i, quadro(i % 3, 1), False, 4, -.10, p_cob); cauda(3 + 6 * i, .010 + .016 * i, .20 - .016 * i, .066, -.026 + .003 * i, quadro(3, 1), True, 4, .10, p_cob)

# ---------- 4. duas asas, ossos e malha única ----------
vs = np.array(vs); m = len(vs); esp = vs * (-1, 1, 1)
am = bpy.data.meshes.new('asas'); am.from_pydata(np.concatenate([vs, esp]).tolist(), [], fs + [tuple(i + m for i in f[::-1]) for f in fs]); lu = am.uv_layers.new(name=me.uv_layers[0].name)
vi = np.empty(len(am.loops), 'i4'); am.loops.foreach_get('vertex_index', vi); lu.data.foreach_set('uv', np.array(uvs, 'f4')[vi % m].ravel()); am.shade_smooth(); asas = bpy.data.objects.new('asas', am); cena.collection.objects.link(asas)
WA = {}
for i, w in enumerate(pes):
    for k, x in w.items():
        for lado, o in (('Left', 0), ('Right', m)): WA.setdefault(k.replace('Left', lado), np.zeros(2 * m))[i + o] = x
grava(asas, WA)
bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = rig; rig.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); eb = rig.data.edit_bones
for b in [b for b in eb if b.name.startswith('Wing')]: eb.remove(b)
fim = J[3] + dirige(ang(.93)) * .38; meio = J[3] + (fim - J[3]) * .22
for lado, sx in (('Left', 1), ('Right', -1)):
    pts = [Vector((p[0] * sx, p[1], p[2])) for p in (J[0], J[1], J[2], meio, fim)]; pai = eb['Spine_0']
    for i in range(4): b = eb.new(f'Wing_{lado}_{i}'); b.head, b.tail = pts[i], pts[i + 1]; b.parent = pai; pai = b
bpy.ops.object.mode_set(mode='OBJECT')
def mat(nome, arq):
    mt = bpy.data.materials.new(nome); mt.name = nome; mt.use_nodes = True; nt = mt.node_tree; i = nt.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{ENT}/Texturas/{arq}'); b = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'); nt.links.new(i.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .75; nt.nodes.active = i; return mt
for x in list(bpy.data.materials): bpy.data.materials.remove(x)
me.materials.clear(); me.materials.append(mat('harpia', 'harpia_d.jpg')); am.materials.append(mat('harpia_asas', 'harpia_asas_d.jpg'))
bpy.context.view_layer.objects.active = corpo
if me.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
me.shade_smooth(); bpy.ops.object.select_all(action='DESELECT'); asas.select_set(True); corpo.select_set(True); bpy.ops.object.join(); corpo.name = corpo.data.name = 'malha'; rig.name = 'esqueleto'; corpo.parent = rig
for x in list(corpo.modifiers): corpo.modifiers.remove(x)
corpo.modifiers.new('Armature', 'ARMATURE').object = rig

# ---------- 5. animações: bater asas e planar ----------
cena.render.fps = 30; R0 = {b.name: b.matrix_local.to_3x3() for b in rig.data.bones}
def poe(nome, quadro_, ex=0., ey=0., ez=0.):
    r = R0[nome]; Q = Matrix.Rotation(math.radians(ez), 3, 'Z') @ Matrix.Rotation(math.radians(ey), 3, 'Y') @ Matrix.Rotation(math.radians(ex), 3, 'X'); b = B[nome]; b.rotation_mode = 'QUATERNION'; b.rotation_quaternion = (r.inverted() @ Q @ r).to_quaternion(); b.keyframe_insert('rotation_quaternion', frame=quadro_)
def acao(nome, nq, f):
    a = bpy.data.actions.new(nome); a.use_fake_user = True; rig.animation_data_create(); rig.animation_data.action = a
    for q_ in range(nq + 1): f(q_, 2 * math.pi * q_ / nq)
    return a
def bate(q_, w):
    c = math.cos; sobe = max(0., -math.sin(w)) ** 1.3   # w=0: asa no alto; a primeira metade desce
    for lado, e in (('Left', -1), ('Right', 1)):   # subir a asa esquerda = giro negativo em Y
        poe(f'Wing_{lado}_0', q_, ex=-7 * math.sin(w), ey=e * (8 + 33 * c(w)), ez=-e * 7 * sobe)
        poe(f'Wing_{lado}_1', q_, ex=-4 * math.sin(w), ey=e * (2 + 13 * c(w - .55) - 10 * sobe), ez=e * 16 * sobe)
        poe(f'Wing_{lado}_2', q_, ey=e * (1 + 13 * c(w - .95) - 15 * sobe), ez=-e * 26 * sobe)
        poe(f'Wing_{lado}_3', q_, ey=e * (15 * c(w - 1.5)))
    poe('Spine_0', q_, ex=1.8 * c(w - .4)); poe('Head_0', q_, ex=-1.2 * c(w - .4)); poe('Head_1', q_, ex=-.6 * c(w - .4)); poe('Tail_0', q_, ex=3 * c(w - 1.2)); poe('Tail_1', q_, ex=4 * c(w - 1.9))
    b = B['Root']; b.location = R0['Root'].inverted() @ Vector((0, 0, -.028 * c(w - .35))); b.keyframe_insert('location', frame=q_); poe('Root', q_)
def plana(q_, w):
    s = math.sin
    for lado, e in (('Left', -1), ('Right', 1)):
        poe(f'Wing_{lado}_0', q_, ey=e * (7 + 1.4 * s(w)) + .8 * s(w)); poe(f'Wing_{lado}_1', q_, ey=e * (1 + .8 * s(w - .5))); poe(f'Wing_{lado}_2', q_, ey=e * (2 + 1.2 * s(w - .9))); poe(f'Wing_{lado}_3', q_, ey=e * (5 + 2.2 * s(2 * w - 1.2)))
    poe('Spine_0', q_); poe('Head_0', q_, ez=3 * s(w)); poe('Head_1', q_, ez=4 * s(w)); poe('Tail_0', q_, ey=2.5 * s(w + 1)); poe('Tail_1', q_, ey=3 * s(w + .6)); b = B['Root']; b.location = (0, 0, 0); b.keyframe_insert('location', frame=q_); poe('Root', q_)
acao('voar', 22, bate); pl = acao('planar', 90, plana); rig.animation_data.action = pl; cena.frame_start, cena.frame_end = 0, 90; cena.frame_set(0)

bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True); corpo.select_set(True); bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.fbx(filepath=SAI, use_selection=True, object_types={'ARMATURE', 'MESH'}, apply_scale_options='FBX_SCALE_ALL', bake_space_transform=False, add_leaf_bones=False, bake_anim=True, bake_anim_use_all_actions=True, bake_anim_use_nla_strips=False, mesh_smooth_type='OFF', path_mode='STRIP')
cc = np.empty(len(corpo.data.vertices) * 3, 'f4'); corpo.data.vertices.foreach_get('co', cc); cc = cc.reshape(-1, 3)
print('HARPIA', 'tam', (cc.max(0) - cc.min(0)).round(3), 'tris', sum(len(p.vertices) - 2 for p in corpo.data.polygons), 'asa', sum(len(f) - 2 for f in fs), 'ossos', len(rig.data.bones), 'acoes', [a.name for a in bpy.data.actions])
if len(ARG) > 2: bpy.ops.wm.save_as_mainfile(filepath=ARG[2])
