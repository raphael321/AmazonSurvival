"""Limpa defeitos de modelagem direto no FBX pronto: python3 conserta_bichos.py <pasta Criaturas> onca cobra
onca: tira os bigodes, que vieram como varetas grossas soldadas no focinho. cobra: tira os três tufos de planta soltos.
Pode rodar de novo: se não achar o defeito, só regrava o arquivo."""
import sys, json
import bpy, bmesh, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
PASTA = sys.argv[1]

def bigodes(bm, W):
    bm.faces.ensure_lookup_table(); T = BVHTree.FromBMesh(bm); esc = W.to_scale().x; y0 = min((W @ v.co).y for v in bm.verts); fino = set()
    for f in bm.faces:
        c = W @ f.calc_center_median()
        if not (c.y < y0 + .17 and abs(c.x) > .025 and .52 < c.z < .72): continue
        n = 0
        for v in [f.calc_center_median()] + [(f.calc_center_median() + v.co) / 2 for v in f.verts]:  # vareta: a parede de trás está a poucos milímetros
            h = T.ray_cast(v - f.normal * 1e-4 / esc, -f.normal, .011 / esc); n += h[0] is not None
        if n >= 2: fino.add(f)
    # guarda só grupos grandes e pega a raiz, um anel em volta
    visto, sai = set(), set()
    for f in fino:
        if f in visto: continue
        g = [f]; visto.add(f)
        for x in g:
            for v in x.verts:
                for y in v.link_faces:
                    if y in fino and y not in visto: visto.add(y); g.append(y)
        P = np.array([W @ v.co for x in g for v in x.verts]); comp = np.linalg.norm(P.max(0) - P.min(0))
        print('  grupo', len(g), P.min(0).round(3), P.max(0).round(3))
        if comp > .02: sai |= set(g)
    for _ in range(1): sai |= {y for f in sai for v in f.verts for y in v.link_faces if abs((W @ y.calc_center_median()).x) > .03}
    return sai

def fecha(bm, luv, W, foto):
    """tapa cada buraco com uma almofada levemente estufada, pintada numa área livre da textura com as cores da borda"""
    import PIL.Image; T = np.asarray(PIL.Image.open(foto).convert('RGB')).astype(int); H, L = T.shape[:2]; peso = bm.verts.layers.deform.active
    cor = lambda u: T[int((1 - u.y % 1) * H) % H, int(u.x % 1 * L) % L]; solta = {e for e in bm.edges if e.is_boundary}; n = 0; N = 100 * L // 2048
    cheio = np.zeros((H, L), bool); novo_t = T.astype('f4')
    for f in bm.faces:
        U = np.array([l[luv].uv for l in f.loops]) % 1; a, b = U.min(0), U.max(0); cheio[max(0, int((1 - b[1]) * H) - 3):int((1 - a[1]) * H) + 4, max(0, int(a[0] * L) - 3):int(b[0] * L) + 4] = True
    while solta:
        e = solta.pop(); f = e.link_faces[0]; l = next(l for l in f.loops if l.edge == e); ini, v = l.vert, l.link_loop_next.vert; anel = [v]  # sentido contrário ao da face vizinha
        fila = {}
        for x in [e, *solta]: l = next(l for l in x.link_faces[0].loops if l.edge == x); fila.setdefault(l.link_loop_next.vert, []).append((l.vert, x))
        v = ini
        while v is not anel[0] and v in fila and len(anel) < 400: anel.append(v); w, x = fila[v].pop(); solta.discard(x); v = w; fila[anel[-1]] or fila.pop(anel[-1])
        if len(anel) < 3: continue
        P = [x.co.copy() for x in anel]; c = sum(P, Vector()) / len(P); nor = sum((( P[i - 1] - c).cross(P[i] - c) for i in range(len(P))), Vector()).normalized(); raio = sum((p - c).length for p in P) / len(P)
        # cores ao longo da borda, lidas da pele que ficou
        ex = max(((p - c) - nor * (p - c).dot(nor) for p in P), key=lambda q: q.length).normalized(); ey = nor.cross(ex); plano = lambda p: ((p - c).dot(ex), (p - c).dot(ey)); ptos, cores = [], []
        for i in range(len(anel)):
            ed = bm.edges.get((anel[i - 1], anel[i])); l = ed.link_loops[0]; q = l.link_loop_next
            for k in np.linspace(0, 1, 6): ptos.append(plano(l.vert.co.lerp(q.vert.co, k))); x = l[luv].uv.lerp(q[luv].uv, k); cores.append(cor(x))
        ptos, cores = np.array(ptos), np.array(cores, 'f4'); R = np.abs(ptos).max() * 1.12
        ij = next((y, x) for x in range(L - N - 2, 0, -4) for y in range(2, H - N, 4) if not cheio[y:y + N, x:x + N].any()); cheio[ij[0]:ij[0] + N, ij[1]:ij[1] + N] = True
        gx, gy = np.meshgrid((np.arange(N) + .5) / N * 2 - 1, 1 - (np.arange(N) + .5) / N * 2); G = np.stack([gx, gy], -1) * R; d = np.linalg.norm(G[:, :, None] - ptos, axis=-1) + R * .02; w = d ** -3.; tinta = (w[..., None] * cores).sum(2) / w.sum(2)[..., None]
        ruido = np.random.default_rng(len(P)); tinta *= 1 + ruido.normal(0, .035, (N, N, 1))
        cima = W.to_3x3().inverted() @ Vector((0, 0, 1)); cima = np.array([cima.dot(ex), cima.dot(ey)]); cima /= np.linalg.norm(cima); lado = np.array([cima[1], -cima[0]])  # fileiras de pintas de onde saem os bigodes
        for fila_ in range(4):
            for k in range(5):
                o = (cima * (.30 - fila_ * .2) + lado * ((k - 2) * .2 + (fila_ % 2) * .09)) * R; q = np.linalg.norm(G - o, axis=-1) / (R * .035); tinta *= (1 - .72 * np.clip(1.5 - q, 0, 1))[..., None]
        novo_t[ij[0]:ij[0] + N, ij[1]:ij[1] + N] = tinta; print('  buraco', len(anel), 'raio mm', round(raio * W.to_scale().x * 1000), 'textura em', ij)
        def pinta(f):
            f.smooth = True
            for l in f.loops: a, b = plano(l.vert.co); l[luv].uv = ((ij[1] + (a / R + 1) / 2 * N) / L, 1 - (ij[0] + (1 - b / R) / 2 * N) / H)
        ant = anel
        for k, alto in ((.66, .13), (.33, .2)):
            novo = []
            for x, p in zip(anel, P):
                y = bm.verts.new(c + (p - c) * k + nor * raio * alto)
                for g, w in x[peso].items(): y[peso][g] = w
                novo.append(y)
            fs = [bm.faces.new((ant[i - 1], ant[i], novo[i], novo[i - 1])) for i in range(len(P))]; ant = novo
            for f in fs: pinta(f)
            n += len(fs)
        pinta(bm.faces.new(ant)); n += 1
    if n: PIL.Image.fromarray(np.clip(novo_t, 0, 255).astype('u1')).save(foto, quality=93, subsampling=0)
    return n

inf = json.load(open(f'{PASTA}/bichos.json'))
for nome in sys.argv[2:]:
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=f'{PASTA}/{nome}.fbx')
    m = next(o for o in bpy.data.objects if o.type == 'MESH'); rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); W = m.matrix_world
    bm = bmesh.new(); bm.from_mesh(m.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5 / W.to_scale().x); luv = bm.loops.layers.uv.active
    if nome == 'onca':
        sai = bigodes(bm, W); print(nome, 'faces de bigode', len(sai)); bmesh.ops.delete(bm, geom=list(sai), context='FACES')
    ilhas, visto = [], set()
    for v in bm.verts:
        if v in visto: continue
        g = [v]; visto.add(v)
        for x in g:
            for e in x.link_edges:
                w = e.other_vert(x)
                if w not in visto: visto.add(w); g.append(w)
        ilhas.append(g)
    ilhas.sort(key=len, reverse=True); print(nome, 'pedaços', [len(i) for i in ilhas][:12]); bmesh.ops.delete(bm, geom=[v for i in ilhas[1:] for v in i], context='VERTS')
    if nome == 'onca': print(nome, 'remendo', fecha(bm, luv, W, f'{PASTA}/Texturas/onca_d.jpg'))
    bm.normal_update(); bm.to_mesh(m.data); bm.free(); m.data.update()
    if m.data.has_custom_normals: bpy.context.view_layer.objects.active = m; bpy.ops.mesh.customdata_custom_splitnormals_clear()
    m.data.polygons.foreach_set('use_smooth', [True] * len(m.data.polygons))
    co = np.array([W @ v.co for v in m.data.vertices]); inf[nome].update(tam=(co.max(0) - co.min(0)).round(2).tolist(), tris=sum(len(p.vertices) - 2 for p in m.data.polygons))
    for a in bpy.data.actions: a.name = a.name.split('|', 1)[-1].split('|', 1)[-1]
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.fbx(filepath=f'{PASTA}/{nome}.fbx', use_selection=True, object_types={'ARMATURE', 'MESH'}, apply_scale_options='FBX_SCALE_ALL', bake_space_transform=False, add_leaf_bones=False,
        bake_anim=bool(bpy.data.actions), bake_anim_use_all_actions=True, bake_anim_use_nla_strips=False, mesh_smooth_type='OFF', path_mode='STRIP')
json.dump(inf, open(f'{PASTA}/bichos.json', 'w'), indent=1)
