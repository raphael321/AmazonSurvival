"""Esqueletos dos animais que vieram sem ossos (oxalaia, pycnonemosaurus, sucuri, harpia).
Os nomes dos ossos são os que o RigBicho.cs do jogo procura. Medidas em metros, frente em -Y, esquerda em +X.
Usado por bichos_unity.py: rig = monta(nome, malha)"""
import bpy, bmesh, math
import numpy as np
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree

# (osso, pai, pontos y,z em cadeia) no meio do corpo; pernas e braços: (x, y, z) do lado esquerdo e do direito, como estão no modelo
D = {
 'oxalaia': dict(
    meio=[('Root', None, (-.45, 3.5), (-1.5, 3.8)), ('Spine_0', 'Root', (-1.5, 3.8), (-2.9, 4.1)), ('Head_0', 'Spine_0', (-2.9, 4.1), (-3.65, 4.75)), ('Head_1', 'Head_0', (-3.65, 4.75), (-4.2, 5.4)), ('Head_2', 'Head_1', (-4.2, 5.4), (-5.9, 5.35)),
          ('Tail_0', 'Root', (.5, 3.1), (2.1, 2.6)), ('Tail_1', 'Tail_0', (2.1, 2.6), (3.9, 2.65)), ('Tail_2', 'Tail_1', (3.9, 2.65), (5.9, 2.05))],
    perna=dict(Left=[(.62, -.55, 3.35), (.98, -1.15, 2.1), (1.02, -.95, .95), (1.05, -1.3, .22), (1.2, -1.95, .1)], Right=[(-.62, -.55, 3.35), (-.98, -.15, 1.95), (-1.0, .5, 1.1), (-1.02, .4, .25), (-1.2, -.2, .1)]),
    braco=dict(Left=[(.6, -2.75, 3.35), (.8, -3.0, 2.85), (.88, -3.45, 2.35), (.9, -3.6, 1.95)], Right=[(-.6, -2.65, 3.2), (-.8, -2.65, 2.7), (-.85, -2.85, 2.1), (-.85, -2.9, 1.7)])),
 'pycnonemosaurus': dict(
    meio=[('Root', None, (-.2, 2.4), (-1.0, 2.5)), ('Spine_0', 'Root', (-1.0, 2.5), (-1.9, 2.65)), ('Head_0', 'Spine_0', (-1.9, 2.65), (-2.4, 3.0)), ('Head_1', 'Head_0', (-2.4, 3.0), (-2.85, 3.5)), ('Head_2', 'Head_1', (-2.85, 3.5), (-3.9, 3.5)),
          ('Tail_0', 'Root', (.4, 2.05), (1.4, 1.75)), ('Tail_1', 'Tail_0', (1.4, 1.75), (2.6, 1.78)), ('Tail_2', 'Tail_1', (2.6, 1.78), (3.9, 1.4))],
    perna=dict(Left=[(.4, -.25, 2.25), (.6, -.75, 1.45), (.62, -.62, .65), (.66, -.85, .17), (.78, -1.3, .07)], Right=[(-.4, -.25, 2.25), (-.6, -.1, 1.35), (-.62, .4, .75), (-.66, .32, .18), (-.78, -.1, .07)]),
    braco=dict(Left=[(.42, -1.7, 2.25), (.55, -1.8, 2.0), (.62, -2.05, 1.85), (.66, -2.15, 1.65)], Right=[(-.42, -1.7, 2.25), (-.55, -1.75, 2.0), (-.62, -1.9, 1.85), (-.66, -2.0, 1.65)])),
 'harpia': dict(
    meio=[('Root', None, (-.17, .35), (-.22, .52)), ('Spine_0', 'Root', (-.22, .52), (-.27, .62)), ('Head_0', 'Spine_0', (-.27, .62), (-.32, .7)), ('Head_1', 'Head_0', (-.32, .7), (-.42, .8)), ('Tail_0', 'Root', (.14, .3), (.3, .2)), ('Tail_1', 'Tail_0', (.3, .2), (.49, .08))],
    asa=dict(Left=[(.17, -.33, .56), (.2, -.08, .43), (.13, .18, .28)], Right=[(-.17, -.33, .56), (-.2, -.08, .43), (-.13, .18, .28)]),
    apoio=dict(Left=[(.1, -.16, .3), (.1, -.16, .1), (.11, -.24, .015)], Right=[(-.1, -.16, .3), (-.1, -.16, .1), (-.11, -.24, .015)])),
 # a sucuri é uma linha pelo meio do corpo, da nuca ao rabo; cada ponto se ajusta sozinho ao centro da fatia do corpo
 'sucuri': dict(linha=[(-.05, -2.05, .28), (-.2, -1.72, .3), (-.62, -1.45, .28), (-.72, -1.12, .28), (-.45, -.93, .3), (-.05, -.92, .3), (.32, -.72, .3), (.5, -.36, .3), (.4, -.02, .3), (.1, .22, .3), (-.2, .55, .3), (-.1, .9, .3), (.25, 1.12, .3), (.65, 1.5, .28), (.45, 2.02, .24), (.3, 2.4, .2), (.5, 2.75, .18), (.85, 2.93, .18)],
    cabeca=[(-.05, -2.05, .28), (-.05, -2.22, .55), (-.05, -2.42, .85), (-.05, -2.95, .9)]),
}


def limpa_mato(m):
    """A sucuri veio com tufos de planta colados no modelo. Dois são peças soltas; o terceiro está soldado no corpo e sai pela cor."""
    me = m.data; tex = next(n.image for n in me.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and any(l.to_socket.name == 'Base Color' for l in n.outputs[0].links)); W, H = tex.size; px = np.array(tex.pixels[:]).reshape(H, W, -1)
    uv = me.uv_layers[0].data; L = [Vector(p) for p in D['sucuri']['linha']]
    def eixo(p):
        return min((p - (a + (b - a) * max(0, min(1, (p - a).dot(b - a) / (b - a).length_squared)))).length for a, b in zip(L, L[1:]))
    verde, resto = [], []
    for f in me.polygons:
        c = m.matrix_world @ f.center
        if not (-.95 < c.x < -.3 and -2.15 < c.y < -1.5 and c.z < .45): continue
        u = sum((uv[i].uv for i in f.loop_indices), Vector((0, 0))) / f.loop_total; r, g, b_ = px[int(u.y % 1 * H) % H, int(u.x % 1 * W) % W][:3]
        (verde if g > r * 1.05 and g - b_ > .12 else resto).append((f.index, c))
    kd = KDTree(len(verde)); [kd.insert(c, i) for i, (_, c) in enumerate(verde)]; kd.balance()
    fora = {i for i, _ in verde} | {i for i, c in resto if kd.find(c)[2] < .07 and eixo(c) > .27}
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.faces[i] for i in fora], context='FACES'); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.verts.ensure_lookup_table()
    visto, pecas = set(), []
    for v in bm.verts:
        if v in visto: continue
        p, pilha = [], [v]; visto.add(v)
        while pilha:
            q = pilha.pop(); p.append(q)
            for e in q.link_edges:
                o = e.other_vert(q)
                if o not in visto: visto.add(o); pilha.append(o)
        pecas.append(p)
    pecas.sort(key=len, reverse=True); print('PECAS', [len(p) for p in pecas][:8], 'faces do tufo', len(fora))
    bmesh.ops.delete(bm, geom=[v for p in pecas[1:] for v in p], context='VERTS')
    # fecha o buraco que o tufo deixou, com a textura da pele vizinha
    borda = [e for e in bm.edges if e.is_boundary]; luv = bm.loops.layers.uv.active; perto = {}
    for e in borda:
        for v in e.verts: perto[v] = v.link_loops[0][luv].uv.copy()
    novas = bmesh.ops.holes_fill(bm, edges=borda, sides=0)['faces']; novas = bmesh.ops.triangulate(bm, faces=novas)['faces']
    for f in novas:
        u = perto.get(f.verts[0]); f.smooth = True
        for l in f.loops: l[luv].uv = u + Vector((l.vert.co.x - f.verts[0].co.x, l.vert.co.y - f.verts[0].co.y)) * .02 if u else l[luv].uv
    print('REMENDO', len(novas)); bm.to_mesh(me); bm.free()


def centra(co, pts, raio=.42, vezes=6):
    P = [Vector(p) for p in pts]
    for _ in range(vezes):
        N = [p.copy() for p in P]
        for i in range(1, len(P) - 1):
            t = (P[i + 1] - P[i - 1]).normalized(); d = co - np.array(P[i]); ao = d @ np.array(t); per = np.linalg.norm(d - ao[:, None] * np.array(t), axis=1); q = co[(abs(ao) < .07) & (per < raio)]
            if len(q) > 12: c = Vector((q.max(0) + q.min(0)) / 2); N[i] = P[i].lerp(c, .6)
        P = N
    return P


def ossos(nome, m):
    d = D[nome]; L = []
    for n, pai, a, b in d.get('meio', []): L.append((n, pai, Vector((0, *a)), Vector((0, *b))))
    for s in ('Left', 'Right'):
        for chave, pre, pai in (('perna', f'0_{s}_Limb_', 'Root'), ('braco', f'Arm_{s}_', 'Spine_0'), ('asa', f'Wing_{s}_', 'Spine_0'), ('apoio', f'Foot_{s}_', 'Root')):
            p = d.get(chave, {}).get(s)
            for i in range(len(p) - 1 if p else 0): L.append((f'{pre}{i}', f'{pre}{i-1}' if i else pai, Vector(p[i]), Vector(p[i + 1])))
    if 'linha' in d:
        co = np.array([m.matrix_world @ v.co for v in m.data.vertices]); P = centra(co, d['linha']); C = d['cabeca']
        L.append(('Root', None, P[0], P[1])); C = [P[0]] + [Vector(c) for c in C[1:]]
        for i in range(3): L.append((f'Head_{i}', f'Head_{i-1}' if i else 'Root', C[i], C[i + 1]))
        for i in range(1, len(P) - 1): L.append((f'Spine_{i:02d}', f'Spine_{i-1:02d}' if i > 1 else 'Root', P[i], P[i + 1]))
    return L


def pesos(m, rig, L):
    """Peso por calor numa cópia soldada (as costuras da textura abririam a malha) e depois passado ponto a ponto."""
    c = m.copy(); c.data = m.data.copy(); bpy.context.collection.objects.link(c); bm = bmesh.new(); bm.from_mesh(c.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4 * max(m.dimensions)); bm.to_mesh(c.data); bm.free()
    c.vertex_groups.clear(); bpy.ops.object.select_all(action='DESELECT'); c.select_set(True); rig.select_set(True); bpy.context.view_layer.objects.active = rig; bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    nomes = [l[0] for l in L]; W = np.zeros((len(c.data.vertices), len(nomes)))
    for v in c.data.vertices:
        for g in v.groups: W[v.index, nomes.index(c.vertex_groups[g.group].name)] = g.weight
    co = np.array([v.co for v in c.data.vertices]); A = np.array([l[2] for l in L]); B = np.array([l[3] for l in L]); AB = B - A
    t = np.clip(((co[:, None] - A) * AB).sum(2) / (AB * AB).sum(1), 0, 1); dist = np.linalg.norm(co[:, None] - (A + t[..., None] * AB), axis=2)
    vazio = W.sum(1) < 1e-3; W[vazio, dist[vazio].argmin(1)] = 1
    # alisa pela malha e mantém os 4 ossos mais fortes
    e = np.array([x.vertices for x in c.data.edges])
    for _ in range(3):
        S = W.copy(); n = np.ones(len(W)); np.add.at(S, e[:, 0], W[e[:, 1]]); np.add.at(S, e[:, 1], W[e[:, 0]]); np.add.at(n, e[:, 0], 1); np.add.at(n, e[:, 1], 1); W = S / n[:, None]
    corte = np.sort(W, 1)[:, -4][:, None]; W[W < corte] = 0; W[W < .01] = 0; W /= W.sum(1)[:, None]
    kd = KDTree(len(co)); [kd.insert(p, i) for i, p in enumerate(co)]; kd.balance(); m.vertex_groups.clear(); G = [m.vertex_groups.new(name=n) for n in nomes]
    for v in m.data.vertices:
        i = kd.find(v.co)[1]
        for j in np.nonzero(W[i])[0]: G[j].add([v.index], float(W[i, j]), 'REPLACE')
    bpy.data.objects.remove(c); print('PESOS', rig.name, 'sem calor', int(vazio.sum()), 'de', len(co)); return W


def neutra(m, rig, pares=('0',)):
    """Os dinos foram modelados no meio de um passo. Leva cada par de pernas à pose média, para o andar sair igual dos dois lados."""
    B = rig.pose.bones; giro = {}
    for pre in pares:
        E, R = ([B[n] for n in (f'{pre}_{s}_Limb_{i}' for i in range(4)) if n in B] for s in ('Left', 'Right')); n = min(len(E), len(R)); dedos = len(E) == len(R) == 4
        fim = lambda P, i: P[i + 1].bone.head_local if i + 1 < len(P) else P[i].bone.tail_local
        ang = lambda P, i: math.atan2(fim(P, i).z - P[i].bone.head_local.z, fim(P, i).y - P[i].bone.head_local.y)
        for i in range(n):
            # sem dedos, o último osso é o pé inteiro e continua plano
            d = (ang(R, i) - ang(E, i) + math.pi) % (2 * math.pi) - math.pi if dedos or i < n - 1 else 0; giro[E[i].name], giro[R[i].name] = d / 2, -d / 2
    for bo in B:
        if bo.name not in giro: continue
        bpy.context.view_layer.update(); cab = bo.parent.matrix @ (bo.parent.bone.matrix_local.inverted() @ bo.bone.head_local); bo.matrix = Matrix.Translation(cab) @ Matrix.Rotation(giro[bo.name], 4, 'X') @ bo.bone.matrix_local.to_3x3().to_4x4()
    bpy.context.view_layer.update(); bpy.ops.object.select_all(action='DESELECT'); m.select_set(True); bpy.context.view_layer.objects.active = m; md = next(x for x in m.modifiers if x.type == 'ARMATURE'); md.use_deform_preserve_volume = True; bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.armature_apply(selected=False); bpy.ops.object.mode_set(mode='OBJECT')
    md = m.modifiers.new('Armature', 'ARMATURE'); md.object = rig
    # pés de volta ao chão
    pe = {}
    for pre in pares:
        for s in ('Left', 'Right'):
            nomes = [f'{pre}_{s}_Limb_{i}' for i in (2, 3)]; g = {m.vertex_groups[n].index for n in nomes if n in m.vertex_groups}; pe[pre + s] = min(v.co.z for v in m.data.vertices if sum(x.weight for x in v.groups if x.group in g) > .6)
    base = sum(pe.values()) / len(pe); T = Matrix.Translation((0, 0, -base)); m.data.transform(T); rig.data.transform(T); print('PES', {k: round(v, 3) for k, v in pe.items()}, 'desce', round(base, 3))


def monta(nome, m):
    if nome not in D: return None
    if nome == 'sucuri': limpa_mato(m)
    L = ossos(nome, m); a = bpy.data.armatures.new('esqueleto'); rig = bpy.data.objects.new('esqueleto', a); bpy.context.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
    for n, pai, h, t in L:
        b = a.edit_bones.new(n); b.head, b.tail = h, t; b.parent = a.edit_bones[pai] if pai else None
    bpy.ops.object.mode_set(mode='OBJECT'); pesos(m, rig, L); m.parent = rig; md = m.modifiers.new('Armature', 'ARMATURE'); md.object = rig
    if 'perna' in D[nome]: neutra(m, rig)
    return rig
