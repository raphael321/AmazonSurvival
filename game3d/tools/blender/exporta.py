"""Leva as pessoas, os animais e as ferramentas do projeto Unity para o jogo no navegador.

Uso (precisa dos módulos bpy, Pillow e, para a capivara, scipy e scikit-image; e do gltf-transform no PATH ou em GLTF_TRANSFORM):
  python3 tools/blender/exporta.py <pasta Modelos> <pasta de saída> [pessoa_m pessoa_f onca ... ferramentas]

<pasta Modelos> é unity/Assets/AmazonSurvival/Modelos da branch que tem os modelos corrigidos
(claude/project-thread-61ep4w-modelos). Cada item vira um .glb com malha comprimida e texturas WebP.
"""
import json, math, os, subprocess, sys, tempfile

import bpy  # antes do bmesh: é ele que o registra
import bmesh
from PIL import Image, ImageEnhance, ImageOps

MOD, SAIDA = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
ITENS = sys.argv[3:]
TMP = tempfile.mkdtemp()
GT = os.environ.get('GLTF_TRANSFORM', 'gltf-transform')
ANIMAIS = {'onca': 1024, 'sucuri': 1024, 'peixe': 512, 'amazonssauro': 1024, 'oxalaia': 1024, 'pycnonemosaurus': 1024}
# roupa de cada corpo; as outras peças do guarda-roupa ficam de fora para o arquivo ser leve
ROUPA = {
    'm': ['jaqueta_campo', 'calca_cargo', 'bota_cano', 'cabelo_curto'],
    'f': ['camisa_social', 'jeans', 'bota_cano', 'cabelo_rabo'],
}
# acerto de cor (saturação, multiplicador RGB): tecido cáqui e pele queimada de sol, para o tom da mata
COR = {
    'jaqueta_campo': (0.45, (1.75, 1.48, 1.08)),
    'calca_cargo': (0.8, (2.5, 2.2, 1.75)),
    'onca': (0.82, (0.98, 0.98, 0.98)),
    'pycnonemosaurus': (0.9, (0.80, 0.68, 0.55)),
    'pele_m2': (1.0, (0.80, 0.70, 0.62)),
    'pele_f2': (1.0, (0.78, 0.66, 0.57)),
    'camisa_social': (0.45, (1.5, 1.45, 1.2)),
}
FIXAS = ['olhos', 'sobrancelha', 'cilios']
CLIPES = ['parado', 'andar', 'correr', 'pular', 'nadar', 'machado', 'espada', 'arco', 'coletar']


def abre(caminho):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=caminho)


def reduz(origem, lado, nome=None, trata=None):
    """Textura no tamanho da web, em PNG temporário (o WebP vem no fim)."""
    im = Image.open(origem)
    if trata:
        im = trata(im)
    if max(im.size) > lado:
        im = im.resize((round(im.width * lado / max(im.size)), round(im.height * lado / max(im.size))), Image.LANCZOS)
    f = os.path.join(TMP, (nome or os.path.splitext(os.path.basename(origem))[0]) + '.png')
    im.save(f)
    return f


def orm(im):
    """Máscara do Unity (R metal, G oclusão, A lisura) para a do glTF (R oclusão, G aspereza, B metal)."""
    r, g, _, a = im.convert('RGBA').split()
    return Image.merge('RGB', (g, a.point(lambda v: 255 - v), r))


def tinge(im, sat, mult):
    alfa = im.getchannel('A') if im.mode == 'RGBA' else None
    r = ImageEnhance.Color(im.convert('RGB')).enhance(sat)
    r = Image.merge('RGB', [c.point(lambda v, k=k: min(255, round(v * k))) for c, k in zip(r.split(), mult)])
    if alfa:
        r.putalpha(alfa)
    return r


def terroso(im):
    """Oxalaia: troca o preto e branco de zebra por barro escuro, oliva e areia, sem perder o desenho."""
    g = im.convert('L')
    return ImageOps.colorize(g, '#2b2519', '#a8946a', '#6a5a3c', 0, 235, 105)


def tom(nome):
    return lambda im: tinge(im, *COR[nome])


def material(nome, cor=None, normal=None, mascara=None, alfa=False, tinta=(1, 1, 1), aspero=0.75, metal=0.0):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    nos, liga = m.node_tree.nodes, m.node_tree.links
    b = nos['Principled BSDF']
    b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = aspero, metal

    def imagem(f, dado=False):
        t = nos.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(f)
        if dado:
            t.image.colorspace_settings.name = 'Non-Color'
        return t

    if cor:
        t = imagem(cor)
        liga.new(t.outputs['Color'], b.inputs['Base Color'])
        if alfa:
            liga.new(t.outputs['Alpha'], b.inputs['Alpha'])
    else:
        b.inputs['Base Color'].default_value = (*tinta, 1)
    if normal:
        n = nos.new('ShaderNodeNormalMap')
        liga.new(imagem(normal, True).outputs['Color'], n.inputs['Color'])
        liga.new(n.outputs['Normal'], b.inputs['Normal'])
    if mascara:
        s = nos.new('ShaderNodeSeparateColor')
        liga.new(imagem(mascara, True).outputs['Color'], s.inputs[0])
        liga.new(s.outputs[1], b.inputs['Roughness'])
        liga.new(s.outputs[2], b.inputs['Metallic'])
    return m


def so_material(o, m):
    """A malha inteira com um material só (uma chamada de desenho)."""
    o.data.materials.clear()
    o.data.materials.append(m)
    o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons))


def salva(nome):
    cru, fim = os.path.join(TMP, nome + '.glb'), os.path.join(SAIDA, nome + '.glb')
    bpy.ops.export_scene.gltf(
        filepath=cru, export_format='GLB', export_yup=True, export_skins=True, export_animations=True,
        export_animation_mode='ACTIONS', export_optimize_animation_size=True, export_all_influences=False,
        export_influence_nb=4, export_def_bones=False, export_image_format='AUTO', export_extras=False, export_tangents=False)
    subprocess.run([GT, 'webp', cru, cru, '--quality', '82'], check=True, stdout=subprocess.DEVNULL)
    subprocess.run([GT, 'resample', cru, cru], check=True, stdout=subprocess.DEVNULL)
    subprocess.run([GT, 'meshopt', cru, fim, '--level', 'medium'], check=True, stdout=subprocess.DEVNULL)
    print(f'>> {nome}: {os.path.getsize(fim) // 1024} KB', flush=True)


def tira(o):
    bpy.data.objects.remove(o, do_unlink=True)


def pessoa(g):
    abre(f'{MOD}/Personagem/personagem_{g}.fbx')
    ficha = json.load(open(f'{MOD}/Personagem/personagem_{g}.json'))
    pecas, usa, T = {p['nome']: p for p in ficha['pecas']}, ROUPA[g], f'{MOD}/Personagem/Texturas/'
    # pele que a roupa cobre não vai para o arquivo: menos triângulos e nada atravessa o tecido
    some = {z['nome'] for z in ficha['zonas'] if set(z['somecom']) & set(usa)}
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        if o.name != 'corpo' and o.name not in usa + FIXAS:
            tira(o)
            continue
        nomes = [m.name.split('.')[0] for m in o.data.materials]
        fora = some if o.name == 'corpo' else {n for n in nomes if n.startswith('canela_')} if 'bota_cano' in usa else set()
        if fora:
            b = bmesh.new()
            b.from_mesh(o.data)
            bmesh.ops.delete(b, geom=[f for f in b.faces if nomes[f.material_index] in fora], context='FACES')
            b.to_mesh(o.data)
            b.free()
        cor = f'pele_{g}2.jpg' if o.name == 'corpo' else pecas[o.name]['cor']
        base = os.path.splitext(cor)[0]
        lado = 1024 if o.name in ('corpo', *usa) else 256
        normal, masc = f'{T}{base}_n.jpg', f'{T}{base}_m.png'
        so_material(o, material(
            o.name, reduz(T + cor, lado, trata=tom(base) if base in COR else None), reduz(normal, lado) if os.path.exists(normal) else None,
            reduz(masc, 512, trata=orm) if os.path.exists(masc) else None,
            alfa=o.name != 'corpo' and pecas[o.name]['alfa'],
            aspero=0.12 if o.name == 'olhos' else 0.8))
    for a in list(bpy.data.actions):
        a.name = a.name.split('|')[-1]
        if a.name not in CLIPES:
            bpy.data.actions.remove(a)
    salva(f'pessoa-{g}')


def animal(n):
    abre(f'{MOD}/Criaturas/{n}.fbx')
    T, lado = f'{MOD}/Criaturas/Texturas/{n}', ANIMAIS[n]
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        so_material(o, material(n, reduz(T + '_d.jpg', lado, trata=TRATO.get(n)), reduz(T + '_n.jpg', lado),
                                reduz(T + '_m.png', 512, trata=orm) if os.path.exists(T + '_m.png') else None))
    for a in bpy.data.actions:
        a.name = 'walk'
    salva(f'bicho-{n}')


def lamina(nome, comp, larg, grossa, mats):
    """Espada reta: lâmina de dois gumes com vinco no meio, guarda, punho e pomo. Cabo em +Z, gume em -Y."""
    b = bmesh.new()

    def anel(z, rx, ry, n, mat):
        return [b.verts.new((rx * math.cos(2 * math.pi * k / n), ry * math.sin(2 * math.pi * k / n), z)) for k in range(n)]

    def tubo(cortes, n, mat):
        aneis = [anel(z, rx, ry, n, mat) for z, rx, ry in cortes]
        for p, q in zip(aneis, aneis[1:]):
            for k in range(n):
                b.faces.new((p[k], p[(k + 1) % n], q[(k + 1) % n], q[k])).material_index = mat
        b.faces.new(aneis[0][::-1]).material_index = mat
        b.faces.new(aneis[-1]).material_index = mat

    tubo([(0.10, grossa, larg), (0.10 + comp * 0.8, grossa * 0.8, larg * 0.78), (0.10 + comp * 0.94, grossa * 0.6, larg * 0.5), (0.10 + comp, 0.0005, 0.001)], 4, 1)
    tubo([(-0.09, 0.013, 0.016), (-0.03, 0.015, 0.018), (0.03, 0.014, 0.017), (0.085, 0.013, 0.016)], 10, 0)
    tubo([(-0.125, 0.010, 0.012), (-0.115, 0.019, 0.022), (-0.10, 0.019, 0.022), (-0.09, 0.012, 0.014)], 10, 1)
    tubo([(0.082, 0.013, 0.075), (0.090, 0.016, 0.082), (0.102, 0.013, 0.075)], 8, 1)
    uv = b.loops.layers.uv.new('UVMap')
    for f in b.faces:
        for l in f.loops:
            l[uv].uv = (l.vert.co.y * 4, l.vert.co.z * 4)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    me = bpy.data.meshes.new(nome)
    b.to_mesh(me)
    for m in mats:
        me.materials.append(m)
    o = bpy.data.objects.new(nome, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def ferramentas():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for n in ('facao', 'machado', 'arco', 'flecha'):
        bpy.ops.import_scene.fbx(filepath=f'{MOD}/Construcao/{n}.fbx')
    fichas = {m['nome']: m for m in json.load(open(f'{MOD}/materiais.json'))['materiais']}
    feitos = {}

    def pega(nome):
        nome = nome.split('.')[0]
        if nome not in feitos:
            f = fichas.get(nome, {})
            srgb = [int(f.get('tinta', '#8a7a60')[k:k + 2], 16) / 255 for k in (1, 3, 5)]
            lin = [((c + 0.055) / 1.055) ** 2.4 if c > 0.04 else c / 12.92 for c in srgb]
            t = lambda c: reduz(f'{MOD}/Texturas/{f[c]}', 256) if f.get(c) else None
            feitos[nome] = material(nome, t('cor'), t('normal'), tinta=lin, aspero=1 - f.get('liso', 0.2), metal=f.get('metal', 0))
        return feitos[nome]

    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        for k, m in enumerate(o.data.materials):
            o.data.materials[k] = pega(m.name)
    lamina('espada', 0.72, 0.026, 0.0045, [pega('cabo'), pega('metal')])
    salva('ferramentas')


TRATO = {'onca': tom('onca'), 'pycnonemosaurus': tom('pycnonemosaurus'), 'oxalaia': terroso}
for item in ITENS or ['pessoa_m', 'pessoa_f', *ANIMAIS, 'capivara', 'ferramentas']:
    if item.startswith('pessoa_'):
        pessoa(item[-1])
    elif item == 'ferramentas':
        ferramentas()
    elif item == 'capivara':
        import capivara  # modelada por código, não vem do Unity
        capivara.faz(TMP, material)
        salva('bicho-capivara')
    else:
        animal(item)
