"""Capivara modelada por código: volume por distância (formas arredondadas fundidas), malha, esqueleto,
cor por vértice e pelo em textura repetida. Medidas em metros; frente = +X até o fim, quando gira para -Y."""
import math

import bpy
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from skimage.measure import marching_cubes


def capsula(P, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    t = np.clip(((P - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)


def elipse(P, c, r, incl=0.0):
    q = P - np.array(c)
    if incl:  # inclina no plano XZ
        s, k = math.sin(incl), math.cos(incl)
        q = np.stack((q[..., 0] * k + q[..., 2] * s, q[..., 1], -q[..., 0] * s + q[..., 2] * k), -1)
    r = np.array(r)
    k0, k1 = np.linalg.norm(q / r, axis=-1), np.linalg.norm(q / (r * r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def caixa(P, c, h, r, incl):
    q = P - np.array(c)
    s, k = math.sin(incl), math.cos(incl)
    q = np.abs(np.stack((q[..., 0] * k + q[..., 2] * s, q[..., 1], -q[..., 0] * s + q[..., 2] * k), -1)) - (np.array(h) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r


def une(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


# juntas (x, y do lado esquerdo, z): usadas na malha e no esqueleto
FRENTE = [(0.17, 0.105, 0.27), (0.10, 0.118, 0.165), (0.145, 0.112, 0.065), (0.175, 0.112, 0.018)]
TRAS = [(-0.27, 0.105, 0.30), (-0.17, 0.135, 0.175), (-0.31, 0.125, 0.085), (-0.255, 0.125, 0.018)]
OLHO = (0.505, 0.070, 0.515)
PELO = 0.24  # tamanho do quadrado de pelo, em metros
CAB = (-0.060, 0.0, 0.030)  # a cabeça foi desenhada solta e encaixada mais perto do peito


def volume(P):
    P = P.copy()
    P[..., 1] = np.abs(P[..., 1])  # simétrica
    # tronco em barril: garupa alta e redonda, dorso levemente arqueado, barriga cheia
    d = elipse(P, (-0.21, 0, 0.345), (0.25, 0.168, 0.185), -0.08)
    d = une(d, elipse(P, (0.02, 0, 0.325), (0.28, 0.172, 0.178)), 0.08)
    d = une(d, elipse(P, (0.17, 0, 0.335), (0.17, 0.145, 0.165), 0.25), 0.07)
    # pescoço curto e grosso, cabeça quadrada, focinho alto e rombudo
    d = une(d, capsula(P, (0.20, 0, 0.38), (0.36, 0, 0.475), 0.140, 0.104), 0.07)
    T, P = P, P - np.array(CAB)
    d = une(d, elipse(P, (0.455, 0, 0.462), (0.125, 0.083, 0.098), 0.12), 0.05)
    d = une(d, caixa(P, (0.565, 0, 0.440), (0.115, 0.061, 0.080), 0.044, -0.14), 0.045)
    d = une(d, elipse(P, (0.652, 0.018, 0.440), (0.036, 0.046, 0.062)), 0.03)
    d = une(d, elipse(P, (0.585, 0, 0.385), (0.075, 0.040, 0.028), -0.1), 0.025)  # queixo
    d = une(d, elipse(P, (0.47, 0.052, 0.432), (0.070, 0.036, 0.052)), 0.03)  # bochecha
    d = une(d, elipse(P, (OLHO[0], 0.058, OLHO[2] + 0.006), (0.034, 0.019, 0.022), -0.1), 0.018)  # órbita
    P = T
    # coxas e pernas
    for J, r in ((TRAS, (0.112, 0.056, 0.031, 0.030)), (FRENTE, (0.082, 0.046, 0.031, 0.029))):
        perna = capsula(P, J[0], J[1], r[0], r[1])
        perna = une(perna, capsula(P, J[1], J[2], r[1], r[2]), 0.03)
        perna = une(perna, capsula(P, J[2], J[3], r[2], r[3] * 0.9), 0.02)
        d = une(d, perna, 0.045)
        n = 4 if J is FRENTE else 3
        for k in range(n):  # dedos abertos
            a = (k - (n - 1) / 2) * 0.30
            p = np.array(J[3])
            fim = p + (0.052 * math.cos(a), 0.052 * math.sin(a), -0.006)
            d = une(d, capsula(P, p + (0, 0, -0.002), fim, 0.016, 0.0115), 0.008)
    P = P - np.array(CAB)
    # orelha pequena e redonda, com concha
    o = elipse(P, (0.392, 0.066, 0.553), (0.020, 0.027, 0.032), 0.25)
    o = np.maximum(o, -elipse(P, (0.408, 0.074, 0.560), (0.014, 0.017, 0.022), 0.25))
    d = une(d, o, 0.012)
    # narina e boca marcadas
    d = np.maximum(d, -elipse(P, (0.687, 0.019, 0.478), (0.012, 0.0055, 0.008)))
    boca = np.maximum(np.abs(P[..., 2] - (0.402 - 0.10 * (P[..., 0] - 0.62))) - 0.0022, 0.535 - P[..., 0])
    return np.maximum(d, np.minimum(-boca, d + 0.006))


def pelo(pasta, n=512):
    """Fios curtos no sentido do corpo, sem emenda: cor (cinza claro) e relevo."""
    rs = np.random.default_rng(7)
    fio = sum(gaussian_filter(rs.standard_normal((n, n)), (sy, sx), mode='wrap') * sx ** 0.5 * p
              for sy, sx, p in ((0.8, 9, 1), (1.3, 16, 1.1), (2.6, 26, 1.2)))
    fio /= fio.std()
    mancha = gaussian_filter(rs.standard_normal((n, n)), 34, mode='wrap')
    c = np.clip(0.80 + 0.060 * fio + 0.05 * mancha / mancha.std(), 0.35, 1)
    Image.fromarray((np.stack((c, c * 0.985, c * 0.96), -1) * 255).astype('uint8')).save(f'{pasta}/pelo_d.png')
    gx, gy = np.roll(fio, -1, 1) - np.roll(fio, 1, 1), np.roll(fio, -1, 0) - np.roll(fio, 1, 0)
    N = np.stack((-gx * 0.5, gy * 0.5, np.ones_like(fio)), -1)
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    Image.fromarray(((N * 0.5 + 0.5) * 255).astype('uint8')).save(f'{pasta}/pelo_n.png')
    return f'{pasta}/pelo_d.png', f'{pasta}/pelo_n.png'


def suave(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def cores(V, N):
    """Castanho-avermelhado; focinho e pés escuros, flanco e barriga mais claros."""
    x, y, z = V[:, 0], np.abs(V[:, 1]), V[:, 2]
    base = np.array([0.215, 0.105, 0.045])
    hx, hy, hz = x - CAB[0], y, z - CAB[2]
    C = np.tile(base, (len(V), 1))

    def mistura(cor, k):
        nonlocal C
        C += (np.array(cor) - C) * k[:, None]

    mistura([0.330, 0.195, 0.095], suave(0.36, 0.20, z) * suave(0.46, 0.36, x) * 0.8)  # flanco e barriga
    mistura([0.130, 0.062, 0.028], suave(0.45, 0.54, z) * suave(0.38, 0.2, x) * 0.5)  # dorso
    mistura([0.085, 0.048, 0.028], suave(0.585, 0.66, hx) * 0.8)  # focinho
    mistura([0.060, 0.034, 0.021], suave(0.13, 0.05, z))  # canelas e pés
    mistura([0.016, 0.012, 0.010], suave(0.020, 0.008, z) * suave(0.02, 0.035, np.minimum(np.abs(x - 0.175), np.abs(x + 0.255))))
    mistura([0.080, 0.042, 0.024], suave(0.545, 0.565, hz) * suave(0.45, 0.42, hx) * suave(0.33, 0.36, hx))  # orelha

    def perto(c, r0, r1):
        return suave(r0, r1, np.linalg.norm(np.stack((hx - c[0], hy - c[1], hz - c[2]), -1), axis=-1))

    mistura([0.012, 0.008, 0.006], perto((0.686, 0.019, 0.478), 0.011, 0.005))
    mistura([0.035, 0.020, 0.013], perto(OLHO, 0.028, 0.014))
    ao = 0.72 + 0.28 * suave(-0.9, 0.2, N[:, 2])
    return C * ao[:, None]


def malha(passo=0.0065):
    lo, hi = np.array([-0.52, -0.24, -0.02]), np.array([0.74, 0.24, 0.62])
    eixos = [np.arange(a, b, passo) for a, b in zip(lo, hi)]
    P = np.stack(np.meshgrid(*eixos, indexing='ij'), -1)
    D = np.concatenate([volume(f) for f in np.array_split(P, 12)])
    V, F, _, _ = marching_cubes(gaussian_filter(D, 0.6), 0, spacing=(passo,) * 3)
    V += lo
    V[:, 2] = np.maximum(V[:, 2], 0.0)  # sola plana
    me = bpy.data.meshes.new('capivara')
    me.from_pydata(V.tolist(), [], F[:, ::-1].tolist())
    o = bpy.data.objects.new('capivara', me)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    m = o.modifiers.new('d', 'DECIMATE')
    m.ratio = 11000 / len(F)
    bpy.ops.object.modifier_apply(modifier='d')
    me = o.data
    me.shade_smooth()
    return o


def pinta(o):
    me = o.data
    n = len(me.vertices)
    V, N = np.empty(n * 3), np.empty(n * 3)
    me.vertices.foreach_get('co', V)
    me.vertices.foreach_get('normal', N)
    V, N = V.reshape(-1, 3), N.reshape(-1, 3)
    cor = me.color_attributes.new('Cor', 'FLOAT_COLOR', 'POINT')
    cor.data.foreach_set('color', np.concatenate((cores(V, N), np.ones((n, 1))), 1).ravel())
    # pelo projetado por eixo dominante de cada face: fios sempre no sentido do corpo (ou da perna)
    uv = me.uv_layers.new(name='UVMap')
    for f in me.polygons:
        c, nn = f.center, f.normal
        perna = c.z < 0.17 or abs(nn.x) > max(abs(nn.y), abs(nn.z))  # de frente e de costas o fio desce
        for li in f.loop_indices:
            p = me.vertices[me.loops[li].vertex_index].co
            if perna:
                uv.data[li].uv = (p.z / PELO, (p.y if abs(nn.x) > abs(nn.y) else p.x) / PELO)
            else:
                uv.data[li].uv = (p.x / PELO, (p.y if abs(nn.z) > abs(nn.y) else p.z) / PELO)


def esqueleto(o):
    ar = bpy.data.armatures.new('esqueleto')
    r = bpy.data.objects.new('esqueleto', ar)
    bpy.context.scene.collection.objects.link(r)
    bpy.context.view_layer.objects.active = r
    bpy.ops.object.mode_set(mode='EDIT')

    def osso(nome, a, b, pai=None):
        e = ar.edit_bones.new(nome)
        e.head, e.tail = a, b
        if pai:
            e.parent = ar.edit_bones[pai]

    osso('Root', (-0.25, 0, 0.35), (-0.10, 0, 0.35))
    osso('Spine_0', (-0.10, 0, 0.35), (0.06, 0, 0.35), 'Root')
    osso('Spine_1', (0.06, 0, 0.35), (0.21, 0, 0.37), 'Spine_0')
    osso('Head_0', (0.21, 0, 0.38), (0.29, 0, 0.44), 'Spine_1')
    osso('Head_1', (0.29, 0, 0.44), (0.36, 0, 0.49), 'Head_0')
    osso('Head_2', (0.36, 0, 0.49), (0.60, 0, 0.47), 'Head_1')
    osso('Tail_0', (-0.25, 0, 0.35), (-0.40, 0, 0.35), 'Root')
    for pre, J, pai in (('0', TRAS, 'Root'), ('1', FRENTE, 'Spine_1')):
        for lado, s in (('Left', 1), ('Right', -1)):
            Q = [(x, y * s, z) for x, y, z in J] + [(J[3][0] + 0.05, J[3][1] * s, 0.012)]
            for k in range(4):
                osso(f'{pre}_{lado}_Limb_{k}', Q[k], Q[k + 1], f'{pre}_{lado}_Limb_{k - 1}' if k else pai)
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    r.select_set(True)
    bpy.context.view_layer.objects.active = r
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    return r


def faz(pasta, material):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    o = malha()
    pinta(o)
    m = material('capivara', *pelo(pasta), aspero=0.85)
    # cor por vértice multiplica o pelo
    nos, liga = m.node_tree.nodes, m.node_tree.links
    b = nos['Principled BSDF']
    tex = b.inputs['Base Color'].links[0].from_socket
    a, x = nos.new('ShaderNodeVertexColor'), nos.new('ShaderNodeMix')
    a.layer_name, x.data_type, x.blend_type = 'Cor', 'RGBA', 'MULTIPLY'
    x.inputs[0].default_value = 1
    liga.new(tex, x.inputs[6])
    liga.new(a.outputs[0], x.inputs[7])
    liga.new(x.outputs[2], b.inputs['Base Color'])
    o.data.materials.append(m)
    r = esqueleto(o)
    # olhos: bolinhas escuras e úmidas, presas à cabeça
    olho = material('olho', tinta=(0.012, 0.007, 0.004), aspero=0.08)
    for s in (1, -1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.0135, location=(OLHO[0] + CAB[0], OLHO[1] * s, OLHO[2] + CAB[2]))
        e = bpy.context.object
        e.name = 'olho'
        e.data.materials.append(olho)
        e.data.shade_smooth()
        bpy.ops.object.transform_apply(location=True)
        e.vertex_groups.new(name='Head_2').add(range(len(e.data.vertices)), 1, 'REPLACE')
        e.parent = r
        e.modifiers.new('a', 'ARMATURE').object = r
    # frente para -Y, como os outros modelos
    r.rotation_euler.z = -math.pi / 2
    bpy.context.view_layer.update()
    sem = sum(1 for v in o.data.vertices if not v.groups)
    print(f'>> capivara: {len(o.data.polygons)} triângulos, {sem} vértices sem osso', flush=True)
