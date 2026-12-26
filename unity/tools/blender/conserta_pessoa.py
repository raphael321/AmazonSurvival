"""Conserta a pose das pessoas direto no FBX pronto: punhos, dedos, cabeça e a postura parada.

Rode depois do personagem.py, uma vez para cada corpo:
  python3 unity/tools/blender/conserta_pessoa.py ENTRADA.fbx SAIDA.fbx

Por que existe: a captura da CMU parte de braços abertos na horizontal, e o nosso corpo parte de braços caídos
com o antebraço para a frente. O personagem.py compensa isso no braço e no antebraço, mas não na mão nem na cabeça,
por isso a mão ficava quebrada para dentro (cerca de 70 graus) e a cabeça olhava para o chão.
"""
import sys, math
import bpy, numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

ENTRA, SAI = sys.argv[1:3]
GRUDA = {'machado', 'martelar', 'arco'}  # clipes em que as duas mãos fecham
SOLTA = {'parado', 'andar', 'correr', 'nadar', 'pular', 'beber', 'coletar'}  # nenhuma mão fecha
OLHAR = {'andar': 15, 'correr': 14, 'pular': 10, 'martelar': 8, 'coletar': 8, 'machado': 4}  # graus que a cabeça sobe; nos outros clipes, nada

def gira(eixo, graus): return np.array(Matrix.Rotation(math.radians(graus), 3, Vector(eixo)))
def uni(v): v = np.asarray(v, float); return v / np.linalg.norm(v)
def leva(a, b): return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())
def base(d, s): d = uni(d); s = np.asarray(s, float); s = uni(s - d * (s @ d)); return np.stack([d, s, np.cross(d, s)], 1)
def quadro(d0, s0, d1, s1): return base(d1, s1) @ base(d0, s0).T  # leva direção e lado de repouso aos desejados

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=ENTRA)
rig = bpy.data.objects['esqueleto']; osso = rig.data.bones; cena = bpy.context.scene; cena.render.fps = 30
R0 = {b.name: np.array(b.matrix_local.to_3x3()) for b in osso}; P0 = {b.name: np.array(b.head_local) for b in osso}
CORPO = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [L + o for L in ('Left', 'Right') for o in ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase')]
CORPO = [b.name for b in osso if b.name in CORPO]
DEDOS = {'Index': (14, 20, 12), 'Middle': (18, 24, 14), 'Ring': (22, 27, 16), 'Pinky': (25, 28, 18)}

def dirs(L):
    """direções de repouso do lado L: braço, antebraço, mão e palma"""
    a, f, h = P0[L + 'Arm'], P0[L + 'ForeArm'], P0[L + 'Hand']; i, m, p = (P0[f'{L}Hand{d}1'] for d in ('Index', 'Middle', 'Pinky'))
    s = 1 if L == 'Left' else -1; return uni(f - a), uni(h - f), uni(m - h), uni(np.cross(i - h, p - h)) * -s
def corrige_braco(L):
    """matriz local (à direita da rotação de mundo) que falta no antebraço e na mão"""
    s = 1 if L == 'Left' else -1; _, f, m, palma = dirs(L); A = leva(f, (s, 0, 0)); q = A @ palma
    giro = math.degrees(math.atan2(np.cross(q, (0, 0, -1)) @ np.array([1, 0, 0]), q @ np.array([0, 0, -1])))
    f0, h0 = R0[L + 'ForeArm'], R0[L + 'Hand']; print('PALMA', L, 'direção', m.round(2), 'palma', palma.round(2), 'torção', round(giro), flush=True)
    return f0.T @ A.T @ gira((1, 0, 0), giro * .5) @ A @ f0, h0.T @ gira((1, 0, 0), giro) @ A @ h0

def postura(n=90):
    """parado: de pé, pernas retas, braços soltos ao lado do corpo, com respiração"""
    M = {'Hips': np.eye(3), 'Spine': np.eye(3), 'Spine1': np.eye(3), 'Spine2': np.eye(3), 'Neck': gira((1, 0, 0), 2), 'Head': gira((1, 0, 0), 1)}
    for L, s, pe in (('Left', 1, 13), ('Right', -1, 7)):
        a, f, m, palma = dirs(L); dobra = np.cross(a, f)
        da, df, dm = uni((s * .15, .04, -.98)), uni((s * .10, -.25, -.96)), uni((s * .02, -.24, -.97)); pd = uni((-s * .93, .30, .1))
        M[L + 'Shoulder'] = gira((0, 1, 0), 9 * s); M[L + 'Arm'] = quadro(a, dobra, da, np.cross(da, uni((-s * .25, -1, -.6))))
        h = quadro(m, palma, dm, pd); solto = leva(da, df) @ quadro(a, dobra, da, np.cross(da, uni((-s * .25, -1, -.6)))) @ quadro(f, dobra, f, dobra)
        reto = leva(solto @ f, df) @ solto  # antebraço sem torção; metade da torção da mão vai para ele
        hf = leva(h @ f, df) @ h; q = (Matrix(reto).to_quaternion()).slerp(Matrix(hf).to_quaternion(), .5); q = np.array(q.to_matrix())
        M[L + 'ForeArm'] = leva(q @ f, df) @ q; M[L + 'Hand'] = h
        cx, jo, tz = P0[L + 'UpLeg'], P0[L + 'Leg'], P0[L + 'Foot']
        M[L + 'UpLeg'] = gira((0, 0, 1), pe * .6 * s) @ leva(jo - cx, (s * .04, -.035, -1)); M[L + 'Leg'] = gira((0, 0, 1), pe * .8 * s) @ leva(tz - jo, (s * .03, .045, -1))
        M[L + 'Foot'] = M[L + 'ToeBase'] = gira((0, 0, 1), pe * s)
    alto = [M[L + 'UpLeg'] @ (P0[L + 'Leg'] - P0[L + 'UpLeg']) + M[L + 'Leg'] @ (P0[L + 'Foot'] - P0[L + 'Leg']) for L in ('Left', 'Right')]
    quadril = np.array([0, P0['Hips'][1], P0['Hips'][2]]); quadril[2] += np.mean([P0[L + 'Foot'][2] - (P0[L + 'UpLeg'] + d)[2] for L, d in zip(('Left', 'Right'), alto)])
    quadril[1] += np.mean([P0[L + 'Foot'][1] - (P0[L + 'UpLeg'] + d)[1] for L, d in zip(('Left', 'Right'), alto)]) * .5
    G = {'Spine1': 1., 'Spine2': 1.4, 'LeftShoulder': 1.2, 'RightShoulder': 1.2, 'Head': -.5}; t = np.sin(np.arange(n) / (n - 1) * 2 * np.pi)
    return [{o: gira((1, 0, 0), -G.get(o, 0) * k) @ M[o] @ R0[o] for o in CORPO} for k in t], [quadril + (0, 0, 0) for k in t]

def dedos(L, fecha):
    s = 1 if L == 'Left' else -1; pb = rig.pose.bones; r = {}
    for d, g in DEDOS.items():
        for i in (1, 2, 3): r[f'{L}Hand{d}{i}'] = Quaternion((1, 0, 0), math.radians(62 if fecha else g[i - 1]))
    # polegar: em repouso ele aponta 60 graus para fora; aproxima do indicador e, ao segurar, fecha sobre a palma
    _, _, m, palma = dirs(L); t = [uni(osso[f'{L}HandThumb{i}'].tail_local - osso[f'{L}HandThumb{i}'].head_local) for i in (1, 2, 3)]
    ix = uni(P0[L + 'HandIndex2'] - P0[L + 'HandIndex1']); alvo = uni(ix * .55 + palma * (.95 if fecha else .35)); e = uni(np.cross(t[0], alvo)); W = gira(e, 30 if fecha else 26)
    ef = uni(np.cross(m, palma)); ant = np.eye(3)
    for i, g in ((1, 0), (2, 26 if fecha else 8), (3, 34 if fecha else 10)):
        n = f'{L}HandThumb{i}'; Wi = W if i == 1 else gira(uni(ant @ ef), g) @ ant; r[n] = Matrix((ant @ R0[n]).T @ Wi @ R0[n]).to_quaternion(); ant = Wi
    return r

# ---------- roupa: a barra sai de dentro da calça e o cabelo comprido sai de dentro da blusa ----------
def arvore(n): o = bpy.data.objects[n]; return BVHTree.FromPolygons([v.co for v in o.data.vertices], [p.vertices for p in o.data.polygons])
def por_fora(nome, de_quem, folga, vale, raio_liso=.045, topo_liso=None):
    """empurra, na horizontal e a partir do eixo do corpo, o que ficou por dentro das outras peças"""
    o = bpy.data.objects.get(nome); T = [arvore(n) for n in de_quem if n in bpy.data.objects]
    if not o or not T: return
    v = np.array([x.co for x in o.data.vertices]); d = np.zeros(len(v)); r = np.zeros_like(v); ok = np.zeros(len(v), bool)
    gr = {g.index for g in o.vertex_groups if 'Arm' in g.name or 'Hand' in g.name}
    for i, x in enumerate(o.data.vertices):
        if not vale(x.co) or sum(g.weight for g in x.groups if g.group in gr) > .3: continue
        c = Vector((0, .02, x.co.z)); u = x.co - c; raio = u.length; u.normalize(); ok[i] = True; r[i] = u
        for t in T:
            q = t.ray_cast(c + u * .4, -u, .39)[0]
            if q is not None: d[i] = min(.04, max(d[i], (q - c).length + folga - raio))
    falta = d.copy(); k = np.nonzero(ok)[0]; perto = np.linalg.norm(v[k][:, None] - v[k][None], axis=2) < raio_liso
    d[k] = np.where(perto, falta[k][None], 0).max(1)  # frente e verso do pano andam juntos: a barra não amassa
    for _ in range(2): d[k] = (perto * d[k][None]).sum(1) / perto.sum(1)
    d = np.where(ok, np.maximum(d, falta * .7), 0)
    if topo_liso: q = np.clip((topo_liso - v[:, 2]) / .16, 0, 1); d *= q * q * (3 - 2 * q)
    for i in np.nonzero(d > 0)[0]: o.data.vertices[i].co += Vector(r[i] * d[i])
    print('POR FORA', nome, int((falta > 0).sum()), 'pontos, até', round(d.max() * 100, 1), 'cm', flush=True)
CALCAS = ['calca_la', 'jeans', 'calca_cargo']; topo = max(v.co.z for n in CALCAS for v in bpy.data.objects[n].data.vertices)
def segue(nome, guia, ini, fim):
    """abaixo de ini a peça passa a acompanhar os ossos da peça-guia; em fim, por inteiro"""
    o, q = bpy.data.objects[nome], bpy.data.objects[guia]; T = arvore(guia); no = {g.index: g.name for g in q.vertex_groups}; meu = {g.index: g.name for g in o.vertex_groups}
    for x in o.data.vertices:
        w = min(1, max(0, (ini - x.co.z) / (ini - fim))); de = {meu[g.group]: g.weight for g in x.groups}
        if w == 0 or sum(k for n, k in de.items() if 'Arm' in n or 'Hand' in n) > .3: continue
        c, _, f, _ = T.find_nearest(x.co); vs = [q.data.vertices[i] for i in q.data.polygons[f].vertices]; pesos = np.array([1 / ((v.co - c).length + 1e-4) for v in vs]); pesos /= pesos.sum(); novo = {}
        for v, k in zip(vs, pesos):
            for g in v.groups: novo[no[g.group]] = novo.get(no[g.group], 0) + g.weight * k
        tudo = {n: de.get(n, 0) * (1 - w) + novo.get(n, 0) * w for n in {*de, *novo}}; tudo = dict(sorted(tudo.items(), key=lambda t: -t[1])[:4]); soma = sum(tudo.values())
        for g in o.vertex_groups: g.remove([x.index])
        for n, k in tudo.items(): (o.vertex_groups.get(n) or o.vertex_groups.new(name=n)).add([x.index], k / soma, 'REPLACE')
def alisa(nome, altura, vezes=14):
    """tira o amassado da barra: cada ponto vai para a média dos vizinhos, com força só perto da borda"""
    o = bpy.data.objects[nome]; v = np.array([x.co for x in o.data.vertices]); e = np.array([x.vertices[:] for x in o.data.edges]); lo = v[:, 2].min(); gr = {g.index for g in o.vertex_groups if 'Arm' in g.name or 'Hand' in g.name}
    k = np.clip((lo + altura - v[:, 2]) / (altura * .5), 0, 1) * [sum(g.weight for g in x.groups if g.group in gr) < .3 for x in o.data.vertices]; n = np.maximum(np.bincount(e.ravel(), minlength=len(v)), 1)[:, None]
    for _ in range(vezes):
        s = np.zeros_like(v); np.add.at(s, e[:, 0], v[e[:, 1]]); np.add.at(s, e[:, 1], v[e[:, 0]]); v += (s / n - v) * (k * .6)[:, None]
    for x, c in zip(o.data.vertices, v): x.co = c
def afina(k):
    """braço e ombro mais finos, iguais na pele e em toda roupa: com o braço abaixado eles pareciam ombreira"""
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        nomes = {g.index: g.name for g in o.vertex_groups}
        for x in o.data.vertices:
            for L in ('Left', 'Right'):
                p = sum(g.weight for g in x.groups if nomes[g.group] == L + 'Arm')
                if p < .02: continue
                a, u = Vector(P0[L + 'Arm']), Vector(uni(P0[L + 'ForeArm'] - P0[L + 'Arm'])); d = x.co - a; t = d.dot(u) / np.linalg.norm(P0[L + 'ForeArm'] - P0[L + 'Arm'])
                x.co -= (d - u * d.dot(u)) * k * min(1, p) * min(1, max(0, (1.05 - t) / .35))  # some antes do cotovelo
afina(.14 if ENTRA.endswith('_f.fbx') else .11)
alisa('blusa_trico', .11)
for n in ('camiseta', 'blusa_trico'): por_fora(n, CALCAS, .009, lambda c: c.z < topo + .06); segue(n, 'calca_la', topo + .06, topo - .03)
pele = arvore('corpo')
for n in ('base_short', 'base_top'):  # a pele furava o tecido da roupa de baixo
    for x in (bpy.data.objects[n].data.vertices if n in bpy.data.objects else ()):
        q, nq, _, _ = pele.find_nearest(x.co); f = (x.co - q).dot(nq)
        if -.03 < f < .01: x.co += nq * (.01 - f)
por_fora('cabelo_longo', ['camiseta', 'camisa_social', 'blusa_trico', 'jaqueta_campo'], .008, lambda c: c.y > .0 and c.z < P0['Neck'][2], .10, P0['Neck'][2])

def curvas(ac): return ac.layers[0].strips[0].channelbags[0].fcurves
arruma = {L: corrige_braco(L) for L in ('Left', 'Right')}
meia = {L: np.array(Quaternion().slerp(Matrix(arruma[L][1]).to_quaternion(), .5).to_matrix()) for L in arruma}  # no machado, meio caminho: o cabo passa por trás do ombro e não no rosto
for ac in list(bpy.data.actions):
    nome = ac.name.split('|')[-1]; rig.animation_data.action = ac; rig.animation_data.action_slot = ac.slots[0]; a, b = (int(round(x)) for x in ac.frame_range)
    quadros = range(a, b + 1); W, H = [], []
    for f in quadros:
        cena.frame_set(f); W.append({o: np.array(rig.pose.bones[o].matrix.to_3x3().normalized()) for o in CORPO})
    if nome == 'parado': W, H = postura(len(W))
    else:
        sobe = OLHAR.get(nome, 0)
        for w in W:
            lado = uni(w['Spine2'][:, 0]) * (1 if w['Spine2'][0, 0] > 0 else -1)
            w['Neck'] = gira(lado, -sobe * .4) @ w['Neck']; w['Head'] = gira(lado, -sobe) @ w['Head']
            for L in ('Left', 'Right'):
                if nome in ('andar', 'correr'):  # o antebraço balança ao lado do corpo, não na frente da barriga
                    fora = gira(w[L + 'Arm'][:, 1], (-1 if L == 'Left' else 1) * (20 if nome == 'andar' else 14))
                    for o in ('Arm', 'ForeArm', 'Hand'): w[L + o] = fora @ w[L + o]
                s = 1 if L == 'Left' else -1; w[L + 'Shoulder'] = gira(np.cross(lado, uni(w['Spine2'][:, 1])), -5 * s) @ w[L + 'Shoulder']  # ombro solto, não encolhido
                if nome == 'coletar':  # agachado com os joelhos para a frente, não em borboleta
                    abre = max(0, w[L + 'UpLeg'][0, 1] * s); fecha = gira((0, 0, 1), -48 * s * abre)
                    for o in ('UpLeg', 'Leg', 'Foot', 'ToeBase'): w[L + o] = fecha @ w[L + o]
                w[L + 'ForeArm'] = w[L + 'ForeArm'] @ arruma[L][0]; w[L + 'Hand'] = w[L + 'Hand'] @ (meia[L] if nome == 'machado' else arruma[L][1])
    mao = {**dedos('Left', nome in GRUDA), **dedos('Right', nome not in SOLTA)}; fc = curvas(ac); troca = {f'pose.bones["{o}"].rotation_quaternion' for o in list(mao) + CORPO}
    if H: troca.add('pose.bones["Hips"].location')
    for c in [c for c in fc if c.data_path in troca]: fc.remove(c)
    for o in rig.pose.bones: o.rotation_mode = 'QUATERNION'
    antes = {}
    for k, (f, w) in enumerate(zip(quadros, W)):
        V = {}
        for x in osso:
            o, pai = x.name, x.parent; bs = (V[pai.name] @ R0[pai.name].T if pai else np.eye(3)) @ R0[o]; V[o] = w.get(o, bs)
            if o in w:
                q = Matrix(bs.T @ V[o]).to_quaternion()
                if o in antes and q.dot(antes[o]) < 0: q.negate()
                antes[o] = q; pb = rig.pose.bones[o]; pb.rotation_quaternion = q; pb.keyframe_insert('rotation_quaternion', frame=f)
        if H: pb = rig.pose.bones['Hips']; pb.location = Vector(R0['Hips'].T @ (H[k] - P0['Hips'])); pb.keyframe_insert('location', frame=f)
    for o, q in mao.items(): pb = rig.pose.bones[o]; pb.rotation_quaternion = q; pb.keyframe_insert('rotation_quaternion', frame=a)
    print('CLIPE', nome, a, b, flush=True)

for ac in bpy.data.actions: ac.name = ac.name.split('|')[-1]; ac.use_fake_user = True
rig.animation_data.action = bpy.data.actions['parado']; rig.animation_data.action_slot = rig.animation_data.action.slots[0]
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.fbx(filepath=SAI, use_selection=True, object_types={'ARMATURE', 'MESH'}, apply_scale_options='FBX_SCALE_ALL', add_leaf_bones=False, use_armature_deform_only=False,
    bake_anim=True, bake_anim_use_all_actions=True, bake_anim_use_nla_strips=False, bake_anim_simplify_factor=.3, mesh_smooth_type='OFF', path_mode='STRIP')
print('PRONTO', SAI)
