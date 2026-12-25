"""Personagem realista do Amazon Survival (Blender local: pip install bpy + add-on MPFB 2).
Corpo, peles, cabelos e roupas: MakeHuman, CC0. Movimentos: captura da CMU, uso livre.
Uso: python3 personagem.py m|f <mpfb.zip> <pasta dados CC0> <pasta bvh> <saida> [previa]
Sai: <corpo>.fbx (corpo por zonas + roupas + clipes), texturas e <corpo>.json (lido pelo Unity)."""
import bpy, sys, os, glob, json, math
import numpy as np
from mathutils import Matrix, Vector, Quaternion
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
import movimento as mv
G, ZIP, D, BVH, OUT = sys.argv[1:6]; PREVIA = len(sys.argv) > 6
bpy.ops.extensions.package_install_files(filepath=ZIP, repo='user_default', enable_on_install=True)
from bl_ext.user_default.mpfb.services.humanservice import HumanService as H
from bl_ext.user_default.mpfb.services.targetservice import TargetService as T
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
os.makedirs(f'{OUT}/Texturas', exist_ok=True)
arq = lambda t, n, e: sorted(glob.glob(f'{D}/{t}/{n}/*.{e}'))[0]

# peça: (nome no jogo, tipo, pacote, encaixe, opções). parte = separa a peça de cima ou de baixo de um conjunto
PECAS = [
  ('base_short', 'clothes', 'cortu_jeans_shorts', 'base', {}),
  ('camiseta', 'clothes', 'toigo_basic_tucked_t-shirt', 'torso', {'cinza': 1}),
  ('blusa_trico', 'clothes', 'toigo_fisherman_sweater', 'torso', {'cinza': 1}),
  ('camisa_social', 'clothes', 'male_casualsuit01', 'torso', {'parte': 'cima'}),
  ('jaqueta_campo', 'clothes', 'male_casualsuit05', 'torso', {'parte': 'cima'}),
  ('jeans', 'clothes', 'male_casualsuit01', 'pernas', {'parte': 'baixo'}),
  ('calca_cargo', 'clothes', 'cortu_cargo_pants', 'pernas', {}),
  ('calca_la', 'clothes', 'toigo_wool_pants', 'pernas', {'cinza': 1}),
  ('macacao', 'clothes', 'male_worksuit01', 'corpo', {}),
  ('bota_couro', 'clothes', 'toigo_ankle_boots_male', 'pes', {}),
  ('bota_cano', 'clothes', 'rehmanpolanski_viking_boots', 'pes', {}),
  ('tenis', 'clothes', 'shoes05', 'pes', {}),
  ('luva', 'clothes', 'toigo_gloves_short', 'maos', {'cinza': 1}),
  ('chapeu', 'clothes', 'fedora01', 'cabeca', {'cinza': 1}),
  ('chapeu_mata', 'clothes', 'aethelraed_unraed_cloche_hat', 'cabeca', {}),
]
if G == 'm': PECAS += [('cabelo_curto', 'hair', 'short01', 'cabelo', {}), ('cabelo_penteado', 'hair', 'short04', 'cabelo', {}), ('cabelo_longo', 'hair', 'long01', 'cabelo', {}), ('cabelo_crespo', 'hair', 'afro01', 'cabelo', {}), ('barba', 'clothes', 'rehmanpolanski_beard_viking', 'barba', {})]
else: PECAS += [('base_top', 'clothes', 'toigo_camisole_top', 'base', {'liso': 1}), ('cabelo_rabo', 'hair', 'ponytail01', 'cabelo', {}), ('cabelo_tranca', 'hair', 'braid01', 'cabelo', {}), ('cabelo_curto', 'hair', 'short01', 'cabelo', {}), ('cabelo_crespo', 'hair', 'afro01', 'cabelo', {}), ('cabelo_longo', 'hair', 'long01', 'cabelo', {})]
PELES = {'m': ['young_african_male', 'young_asian_male', 'young_caucasian_male'], 'f': ['young_african_female', 'young_asian_female', 'cutoff3d_indian_female_skin']}[G]
# clipe: (arquivo, início, fim em quadros de 120 Hz, ciclo, dedos fechados)
CLIPES = {'parado': ('07_01', 120, 248, 1, 0), 'andar': ('07_01', 120, 248, 1, 0), 'correr': ('16_35', 5, 101, 1, 0), 'pular': ('16_01', 84, 200, 0, 0), 'nadar': ('79_02', 460, 606, 1, 0),
          'machado': ('79_01', 268, 372, 0, 1), 'espada': ('02_07', 350, 446, 0, 1), 'arco': ('79_86', 270, 560, 0, 1), 'coletar': ('69_70', 270, 450, 0, 0), 'martelar': ('62_07', 796, 900, 1, 1), 'beber': ('13_09', 200, 520, 0, 0)}

# ---------- corpo ----------
def aplica(o):
    """congela forma e modificadores (menos o esqueleto)"""
    bpy.context.view_layer.objects.active = o
    if o.data.shape_keys: o.shape_key_add(name='final', from_mix=True); co = np.empty(len(o.data.vertices) * 3, 'f4'); o.data.shape_keys.key_blocks['final'].data.foreach_get('co', co); o.shape_key_clear(); o.data.vertices.foreach_set('co', co)
    for md in list(o.modifiers):
        if md.type != 'ARMATURE': o.modifiers.remove(md)
m = T.get_default_macro_info_dict(); m.update(gender=1 if G == 'm' else 0, muscle=.62, weight=.48, age=.5, height=.55, proportions=.72); m['race'] = dict(african=.33, asian=.34, caucasian=.33)
corpo = H.create_human(macro_detail_dict=m); aplica(corpo); rig = H.add_builtin_rig(corpo, 'mixamo_unity')
H.set_character_skin(arq('skins', PELES[0], 'mhmat'), corpo, skin_type='MAKESKIN')
def poe(tipo, nome): return H.add_mhclo_asset(arq(tipo, nome, 'mhclo'), corpo, asset_type=tipo.capitalize(), subdiv_levels=0)
def ilhas(me):
    """ilha de costura (UV) de cada face"""
    uv = me.uv_layers.active.data; ids = {}; p = []; fk = []
    def f(a):
        while p[a] != a: p[a] = p[p[a]]; a = p[a]
        return a
    for q in me.polygons:
        ks = []
        for l in q.loop_indices:
            u = uv[l].uv; k = (me.loops[l].vertex_index, round(u[0], 4), round(u[1], 4))
            if k not in ids: ids[k] = len(p); p.append(len(p))
            ks.append(ids[k])
        for k in ks[1:]: p[f(ks[0])] = f(k)
        fk.append(ks[0])
    return [f(k) for k in fk]
def cobre(o):
    """vértices da pele logo abaixo do tecido, longe da barra"""
    from mathutils.bvhtree import BVHTree
    t = BVHTree.FromPolygons([v.co for v in o.data.vertices], [f.vertices for f in o.data.polygons]); me = corpo.data; s = {v.index for v in me.vertices if t.ray_cast(v.co - v.normal * .004, v.normal, .06)[0]}
    for _ in range(2):
        fora = {v for e in me.edges for v in e.vertices if e.vertices[0] not in s or e.vertices[1] not in s}; s -= fora
    return s
def apaga(o, faces):
    import bmesh; b = bmesh.new(); b.from_mesh(o.data); b.faces.ensure_lookup_table(); bmesh.ops.delete(b, geom=[b.faces[i] for i in faces], context='FACES')
    bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS'); b.to_mesh(o.data); b.free()

def salva(img, nome, tam, cinza=False, liso=False, vaza=False):
    from PIL import Image
    p = bpy.path.abspath(img) if isinstance(img, str) else bpy.path.abspath(img.filepath); im = Image.open(p); alfa = vaza and im.mode in ('RGBA', 'LA') and im.getchannel('A').getextrema()[0] < 250
    im = im.convert('RGBA' if alfa else 'RGB'); k = tam / max(im.size)
    if k < 1: im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    if cinza or liso:
        a = np.asarray(im).astype('f4'); l = a[..., :3].mean(-1, keepdims=True)
        l = np.full_like(l, 205) + np.random.default_rng(1).normal(0, 7, l.shape) if liso else np.clip(175 + (l / np.percentile(l, 60) - 1) * 80, 60, 235)
        a[..., :3] = np.clip(l, 0, 255); im = Image.fromarray(a.astype('u1'), im.mode)
    f = f'{nome}.png' if alfa else f'{nome}.jpg'; im.save(f'{OUT}/Texturas/{f}', quality=90); return f, alfa
def mhmat(tipo, nome):
    d = {}
    for l in open(arq(tipo, nome, 'mhmat'), errors='ignore'):
        t = l.split()
        if len(t) > 1 and t[0] in ('diffuseTexture', 'normalmapTexture', 'diffuseColor'): d[t[0]] = t[1:]
    q = lambda k: os.path.join(os.path.dirname(arq(tipo, nome, 'mhmat')), ' '.join(d[k])) if k in d else None
    return q('diffuseTexture'), q('normalmapTexture')

man = {'corpo': G, 'peles': [], 'pecas': [], 'zonas': [], 'clipes': []}
for i, s in enumerate(PELES): man['peles'].append(salva(mhmat('skins', s)[0], f'pele_{G}{i + 1}', 2048)[0])
objs, some = [], {}
for nome, tipo, pac, slot, op in PECAS:
    o = poe(tipo, pac); aplica(o); g = corpo.vertex_groups.get('Delete.' + os.path.basename(arq(tipo, pac, 'mhclo'))[:-6].replace(' ', '_'))
    esconde = {v.index for v in corpo.data.vertices if any(x.group == g.index for x in v.groups)} if g else set(); corte = None
    if not esconde and tipo == 'clothes' and slot not in ('cabeca', 'barba'): esconde = cobre(o)
    if op.get('parte'):
        il = ilhas(o.data); z = np.array([v.co.z for v in o.data.vertices]); ps = o.data.polygons; q = op['parte'] == 'cima'; soma = {}
        for f, r in zip(ps, il): soma.setdefault(r, []).append(z[list(f.vertices)].mean())
        cima = {r: np.mean(v) > .56 * z.max() for r, v in soma.items()}; corte = min(min(soma[r]) for r in soma if cima[r]) if q else max(max(soma[r]) for r in soma if not cima[r])
        apaga(o, [f.index for f, r in zip(ps, il) if cima[r] != q])
        op = dict(op, corte=(corte, q))
    tx = f'{nome}_{G}' if slot == 'cabelo' else nome
    if nome == 'bota_cano':  # cano folgado para a calça caber dentro
        for v in o.data.vertices: v.co += v.normal * .009 * min(1, max(0, (v.co.z - .1) / .08))
    if nome == 'chapeu':  # folga para o cabelo curto
        for v in o.data.vertices: v.co += v.normal * .016 + Vector((0, 0, .012))
    if slot in ('pernas', 'corpo') and nome != 'calca_cargo':  # boca da calça por fora do sapato
        for v in o.data.vertices: v.co += v.normal * .012 * min(1, max(0, (.22 - v.co.z) / .08))
    if nome == 'blusa_trico':
        lo = min(v.co.z for v in o.data.vertices)
        for v in o.data.vertices: v.co += v.normal * .02 * min(1, max(0, 1 - (v.co.z - lo) / .2))
    if nome == 'camiseta':  # barra mais comprida, por cima do cós
        zs = [v.co.z for v in o.data.vertices]; lo = min(zs); al = (max(zs) - lo) * .3
        for v in o.data.vertices: k = max(0, 1 - (v.co.z - lo) / al); v.co.z -= .075 * k; v.co += Vector((v.normal.x, v.normal.y, 0)) * .014 * k
    o.name = o.data.name = nome; objs.append(o); some[nome] = (esconde, op.get('corte')); cor, nor = mhmat(tipo, pac); p = {'nome': nome, 'encaixe': slot, 'tris': sum(len(f.vertices) - 2 for f in o.data.polygons)}
    if cor: p['cor'], p['alfa'] = salva(cor, tx, 1024, op.get('cinza'), op.get('liso'), slot in ('cabelo', 'barba') or nome == 'calca_cargo')
    if nor and os.path.exists(nor): p['normal'] = salva(nor, tx + '_n', 1024)[0]
    man['pecas'].append(p); print('PECA', nome, p['tris'], len(esconde), corte, flush=True)
for nome, tipo, pac in [('olhos', 'eyes', 'low-poly'), ('sobrancelha', 'eyebrows', 'eyebrow010'), ('cilios', 'eyelashes', 'eyelashes02')]:
    o = poe(tipo, pac); aplica(o); o.name = o.data.name = nome; objs.append(o); c = mhmat(tipo, pac)[0] if tipo != 'eyes' else None; p = {'nome': nome, 'encaixe': 'fixo'}
    p['cor'], p['alfa'] = salva(c or sorted(p for p in glob.glob(f'{D}/eyes/**/*', recursive=True) if 'brown' in p.lower() and p.lower().endswith(('png', 'jpg')))[0], nome, 512, vaza=tipo != 'eyes'); man['pecas'].append(p)

# corpo: só a pele, dividida em zonas pelo que cada roupa cobre; o que a roupa de baixo cobre sai de vez
aplica(corpo); me = corpo.data; gb = corpo.vertex_groups['body'].index; pele = {v.index for v in me.vertices if any(x.group == gb for x in v.groups)}
z = np.array([v.co.z for v in me.vertices]); tira, zona, chaves = [], {}, {}
def coberta(f, nome):
    s, c = some[nome]
    if not all(v in s for v in f.vertices): return False
    zc = z[list(f.vertices)].mean(); return c is None or (zc > c[0] + .02 if c[1] else zc < c[0] - .02)
for f in me.polygons:
    if not all(v in pele for v in f.vertices) or any(coberta(f, p[0]) for p in PECAS if p[3] == 'base'): tira.append(f.index); continue
    k = tuple(p[0] for p in PECAS if p[3] not in ('base', 'cabelo', 'barba') and coberta(f, p[0])); chaves.setdefault(k, len(chaves)); zona[f.index] = chaves[k]
me.materials.clear()
for k, i in chaves.items(): me.materials.append(bpy.data.materials.new(f'zona_{i}')); man['zonas'].append({'nome': f'zona_{i}', 'somecom': list(k)})
for f in me.polygons: f.material_index = zona.get(f.index, 0)
apaga(corpo, tira); corpo.name = me.name = 'corpo'; print('CORPO', len(me.polygons), 'zonas', len(chaves), flush=True)
topo = max(v.co.z for v in bpy.data.objects['bota_cano'].data.vertices) - .035
for o in objs:
    o.data.materials.clear(); o.data.materials.append(bpy.data.materials.new('m_' + o.name)); p = next(p for p in man['pecas'] if p['nome'] == o.name)
    if p['encaixe'] in ('pernas', 'corpo'):  # a canela some dentro da bota de cano
        o.data.materials.append(bpy.data.materials.new('canela_' + o.name)); p['canelaSomeCom'] = ['bota_cano']
        for f in o.data.polygons: f.material_index = int(max(o.data.vertices[v].co.z for v in f.vertices) < topo)
for o in objs + [corpo]:
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    for a in list(o.vertex_groups):
        if a.name.startswith(('Delete', 'helper', 'joint')) or a.name in ('body', 'Mid', 'Left', 'Right'): o.vertex_groups.remove(a)

# ---------- esqueleto: nomes limpos e um osso de pega em cada mão ----------
for b in rig.data.bones: b.name = b.name.replace('mixamorig:', '')
for o in objs + [corpo]:
    for a in o.vertex_groups: a.name = a.name.replace('mixamorig:', '')
bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT'); eb = rig.data.edit_bones
for L, S in (('Left', 'e'), ('Right', 'd')):
    a, b, h = eb[L + 'HandIndex1'].head, eb[L + 'HandPinky1'].head, eb[L + 'Hand'].head; meio = (a + b) / 2; dorso = (a - h).cross(b - h).normalized() * (1 if L == 'Left' else -1)
    n = eb.new('pega_' + S); n.head = meio * .75 + h * .25 - dorso * .035 * (1 if (dorso.z > 0) else -1); n.tail = n.head + (a - b).normalized() * .08; n.parent = eb[L + 'Hand']; n.align_roll(meio - h)  # Z do osso = para onde o fio da ferramenta aponta
bpy.ops.object.mode_set(mode='OBJECT')

# ---------- movimentos ----------
rest = {}; bs = rig.data.bones
for t in mv.MAPA: R = np.array(bs[t].matrix_local.to_3x3()); rest[t] = (R, R[:, 1])
R0 = {b.name: np.array(b.matrix_local.to_3x3()) for b in bs}; quad = np.array(bs['Hips'].head_local); rest['Hips'] = (R0['Hips'], R0['Hips'][:, 1], quad[2]); ordem = [b.name for b in bs]
for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'
sc = bpy.context.scene; sc.render.fps = 30
DEDOS = [L + 'Hand' + d + str(i) for L in ('Left', 'Right') for d in ('Index', 'Middle', 'Ring', 'Pinky') for i in (1, 2, 3)]
rig.animation_data_create()
for nome, (f, a, b, ciclo, pega) in CLIPES.items():
    W, pos = mv.clipe(f'{BVH}/{f}.bvh', rest, a, b, ciclo=bool(ciclo), frente=nome != 'arco' or True); n = len(pos)
    if nome == 'parado': W, pos = mv.respira(W, pos); n = len(pos)
    ac = bpy.data.actions.new(nome); ac.use_fake_user = True; rig.animation_data.action = ac
    for i in range(n):
        P = {}
        for t in ordem:
            pai = bs[t].parent; base = (P[pai.name] @ R0[pai.name].T if pai else np.eye(3)) @ R0[t]; P[t] = W[t][i] if t in W else base; pb = rig.pose.bones[t]
            if t in W: pb.rotation_quaternion = Matrix(base.T @ P[t]).to_quaternion(); pb.keyframe_insert('rotation_quaternion', frame=i)
            if t == 'Hips': pb.location = Vector(R0[t].T @ (pos[i] - quad * [0, 0, 1])); pb.keyframe_insert('location', frame=i)
    for t in DEDOS:
        g = (62 if pega else 14) if t.startswith('Right') or nome in ('machado', 'martelar', 'arco') else 14; pb = rig.pose.bones[t]; pb.rotation_quaternion = Quaternion((1, 0, 0), math.radians(g)); pb.keyframe_insert('rotation_quaternion', frame=0); P = None
    man['clipes'].append({'nome': nome, 'ciclo': bool(ciclo), 'duracao': round((n - 1) / 30, 3)}); print('CLIPE', nome, n, flush=True)
json.dump(man, open(f'{OUT}/personagem_{G}.json', 'w'), ensure_ascii=False, indent=1)
bpy.context.view_layer.update()

if not PREVIA:
    rig.animation_data.action = bpy.data.actions['parado']
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs + [corpo, rig]: o.hide_set(False); o.select_set(True)
    rig.name = 'esqueleto'
    bpy.ops.export_scene.fbx(filepath=f'{OUT}/personagem_{G}.fbx', use_selection=True, object_types={'ARMATURE', 'MESH'}, apply_scale_options='FBX_SCALE_ALL', add_leaf_bones=False, use_armature_deform_only=False,
        bake_anim=True, bake_anim_use_all_actions=True, bake_anim_use_nla_strips=False, bake_anim_simplify_factor=.3, mesh_smooth_type='OFF', path_mode='STRIP')
    print('FBX', os.path.getsize(f'{OUT}/personagem_{G}.fbx') // 1024, 'KB'); sys.exit()
exec(open(sys.argv[6]).read())
