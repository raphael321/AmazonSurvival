"""Relevo dos materiais: dobras e trama da roupa, poros da pele, pelo e escama dos animais, nervura das folhas.
Tudo sai dos arquivos que já estão em Modelos/ e de contas; nenhuma imagem de fora.
Uso: python3 unity/tools/materiais/realismo.py [roupa pele cabelo bichos folhas trama]   (sem nada = todos; precisa de bpy, numpy, scipy, pillow)

Sai, ao lado de cada textura de cor "x":
  x_n.jpg   relevo (normal, Y para cima)
  x_m.png   máscara do HDRP: R metal, G sombra das frestas, B força da trama, A liso
  Detalhe/*_dt.png  trama que se repete: R cor, G normal Y, B liso, A normal X (0,5 = neutro)
O Montador acha esses arquivos pelo nome."""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

AQUI = os.path.dirname(os.path.abspath(__file__))
MOD = os.path.join(AQUI, '../../Assets/AmazonSurvival/Modelos/')
PES, BIC, TEX, DET = MOD + 'Personagem/Texturas/', MOD + 'Criaturas/Texturas/', MOD + 'Texturas/', MOD + 'Detalhe/'
suave = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


# ---------- gravação ----------
def grava_normal(p, sx, sy):
    """sx, sy: inclinação da superfície (subida por comprimento) ao longo de U e de V"""
    k = 1 / np.sqrt(sx * sx + sy * sy + 1)
    Image.fromarray(np.uint8(np.clip(np.stack([-sx * k, -sy * k, k], -1) * 127.5 + 128, 0, 255))).save(p, quality=93, subsampling=0)

def grava_mascara(p, sombra, liso, trama=1.0):
    um = np.ones_like(sombra)
    Image.fromarray(np.uint8(np.clip(np.stack([um * 0, sombra, um * trama, liso], -1), 0, 1) * 255 + .5), 'RGBA').save(p)

def cinza(p, lado=None):
    im = Image.open(p).convert('RGB')
    if lado: im = im.resize((lado, lado), Image.LANCZOS)
    return np.asarray(im, 'f4') @ np.array([.3, .59, .11], 'f4') / 255

def relevo_da_cor(p, sai, forca, grosso=6, fino=.7, lado=None, modo='nearest', macho=.35):
    """relevo tirado do claro e escuro da foto, só nos detalhes menores que 'grosso' pixels"""
    g = cinza(p, lado)
    h = nd.gaussian_filter(g, fino, mode=modo) - nd.gaussian_filter(g, grosso, mode=modo)
    h = np.tanh(h / .12) * .12
    gy, gx = np.gradient(h)
    lim = lambda s: np.clip(s * forca, -macho * 2, macho * 2)
    if sai: grava_normal(sai, lim(gx), lim(-gy))
    return h


# ---------- ruído que emenda nas bordas ----------
def onda(rng, n, fx, fy, larg):
    """ruído periódico em torno da frequência (fx, fy) ciclos por ladrilho"""
    f = np.fft.fft2(rng.normal(size=(n, n)))
    u, v = np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n)
    r = np.hypot(u / max(fx, 1e-6), v / max(fy, 1e-6))
    a = np.fft.ifft2(f * np.exp(-((r - 1) / larg) ** 2)).real
    return a / a.std()

def celulas(rng, n, k, fuga=.8):
    """distância às duas sementes mais próximas (Voronoi periódico)"""
    from scipy.spatial import cKDTree
    i, j = np.meshgrid(np.arange(k), np.arange(k)); q = np.stack([i + .5 + (j % 2) * .5, j + .5], -1).reshape(-1, 2) + rng.uniform(-.5, .5, (k * k, 2)) * fuga
    x = (np.stack(np.meshgrid(np.arange(n), np.arange(n)), -1).reshape(-1, 2) + .5) / n * k
    d, _ = cKDTree(q % k, boxsize=k).query(x, k=2)
    return d[:, 0].reshape(n, n), d[:, 1].reshape(n, n)

def grava_trama(nome, h, passo, cor, liso):
    """h em unidades de 'passo' pixels; cor e liso entre -1 e 1"""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2 * passo; gy = -(np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2 * passo
    k = 1 / np.sqrt(gx * gx + gy * gy + 1)
    a = np.stack([cor, -gy * k, liso, -gx * k], -1) * .5 + .5
    a[..., [1, 3]] += .5 / 255
    Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255 + .5), 'RGBA').save(DET + nome + '_dt.png')

def tramas():
    os.makedirs(DET, exist_ok=True); n = 512; rng = np.random.default_rng(7)
    y, x = np.mgrid[0:n, 0:n] / n; T = 2 * np.pi
    # malha de camiseta: colunas de pontos em V
    fio = 1 + .12 * onda(rng, n, 3, 40, .7)
    c, l = 32, 40; u = x * c % 1; lado = np.where(u < .5, 1, -1)
    v = np.abs(np.sin(T / 2 * (y * l + lado * (u % .5) * 1.1))); h = (np.sin(T * u % np.pi) ** .6 * .7 + v * .5) * fio
    grava_trama('malha', h, 3.2, (h - h.mean()) * .28 + onda(rng, n, 2, 30, .6) * .035, -(h - h.mean()) * .1)
    # sarja: diagonal da calça de brim e de lona
    d = np.sin(T * (x * 36 + y * 36)); tr = np.sin(T * (x * 72 - y * 24)); h = d * .5 + tr * .18 + onda(rng, n, 4, 60, .6) * .14
    grava_trama('sarja', h, 2.2, h * .16 + onda(rng, n, 40, 40, .6) * .04, -h * .06)
    # couro: placas pequenas com sulco
    a, b = celulas(rng, n, 34); s = suave(0, .28, b - a); h = s + onda(rng, n, 60, 60, .5) * .05
    grava_trama('couro', h, 2.6, (s - s.mean()) * .22, (s - s.mean()) * .25)
    # pele: rede de linhas finas e poros
    a, b = celulas(rng, n, 46, 1); p1, _ = celulas(rng, n, 26, 1); s = suave(0, .3, b - a); poro = np.exp(-(p1 / .16) ** 2); h = s * .55 - poro * 1.0 + onda(rng, n, 20, 20, .6) * .07
    grava_trama('pele', h, 3.0, -poro * .16 + onda(rng, n, 9, 9, .7) * .03, -poro * .3 + (s - s.mean()) * .12)
    # pelo curto: fios quase paralelos, em mechas
    w = onda(rng, n, 3, 3, .6) * .012; yy = np.arange(n)[:, None]; xx = np.arange(n)[None]
    f = onda(rng, n, 90, 16, .45) + .8 * onda(rng, n, 150, 30, .45); f = nd.map_coordinates(f, [yy + 0 * w, xx + w * n], order=1, mode='grid-wrap')
    grava_trama('pelo', f * .35, 1.5, f * .10, f * .05)
    # escama: placas redondas com sulco fundo
    a, b = celulas(rng, n, 22, .55); s = suave(0, .22, b - a); h = s * (1 - a * a * .5) + onda(rng, n, 50, 50, .6) * .03
    grava_trama('escama', h, 3.2, (s - s.mean()) * .32, (s - s.mean()) * .4)


# ---------- roupa: dobras a partir do corpo ----------
_malhas = {}
def cena(g):
    import bpy
    if g not in _malhas:
        bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=f'{MOD}Personagem/personagem_{g}.fbx')
        m = {}
        for o in bpy.data.objects:
            if o.type != 'MESH': continue
            me = o.data; me.calc_loop_triangles(); nv, nt, nl = len(me.vertices), len(me.loop_triangles), len(me.loops)
            co = np.empty(nv * 3, 'f4'); me.vertices.foreach_get('co', co); uv = np.empty(nl * 2, 'f4'); me.uv_layers.active.data.foreach_get('uv', uv)
            tl = np.empty(nt * 3, 'i4'); me.loop_triangles.foreach_get('loops', tl); tv = np.empty(nt * 3, 'i4'); me.loop_triangles.foreach_get('vertices', tv)
            M = np.array(o.matrix_world); m[o.name] = (co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3], tv.reshape(-1, 3), uv.reshape(-1, 2)[tl.reshape(-1, 3)])
        ossos = {b.name: np.array(o.matrix_world @ b.head_local) for o in bpy.data.objects if o.type == 'ARMATURE' for b in o.data.bones}
        _malhas[g] = m, ossos
    return _malhas[g]

def pinta_posicao(malha, n):
    """posição no corpo (m) de cada pixel da textura; NaN fora do molde"""
    co, tv, uv = malha; P = np.full((n, n, 3), np.nan, 'f4'); q = uv * [n, -n] + [0, n]
    for t, v in zip(q, tv):
        x0, y0 = np.maximum(np.floor(t.min(0)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(t.max(0)).astype(int) + 2, n)
        if x1 <= x0 or y1 <= y0: continue
        a, b, c = t; d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(d) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
        w1 = ((X - a[0]) * (c[1] - a[1]) - (Y - a[1]) * (c[0] - a[0])) / d; w2 = ((b[0] - a[0]) * (Y - a[1]) - (b[1] - a[1]) * (X - a[0])) / d; w0 = 1 - w1 - w2
        ok = (w0 > -.02) & (w1 > -.02) & (w2 > -.02); P[y0:y1, x0:x1][ok] = (w0[..., None] * co[v[0]] + w1[..., None] * co[v[1]] + w2[..., None] * co[v[2]])[ok]
    return P

def ruido3(p, f, sem):
    """ruído suave no espaço (m); f = ciclos por metro em cada eixo"""
    rng = np.random.default_rng(sem); G = rng.uniform(-1, 1, (32, 32, 32)).astype('f4')
    return nd.map_coordinates(G, [(p[..., i] * f[i] + 7.3 * i) for i in range(3)], order=3, mode='grid-wrap', prefilter=True)

def prega(fase, fio=.55):
    """crista de tecido: subida macia, fundo estreito"""
    s = .5 + .5 * np.sin(fase); return s ** fio

def dobras(p, ossos, parte):
    """altura do pano em metros"""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; h = np.zeros(x.shape, 'f4'); lado = np.where(x > 0, 1, -1)
    warp = ruido3(p, (7, 7, 7), 1); manchas = suave(-.25, .45, ruido3(p, (5.5, 5.5, 8), 2)); B = lambda n: ossos[n]
    if parte in ('cima', 'tudo'):
        ombro, cot, mao = B('LeftArm'), B('LeftForeArm'), B('LeftHand'); ax = np.abs(x); sx = abs(ombro[0])
        eixo = np.array([abs(cot[0]) - sx, cot[2] - ombro[2]]); L = np.hypot(*eixo); eixo = eixo / L
        ao = (ax - sx) * eixo[0] + (z - ombro[2]) * eixo[1]; manga = suave(-.01, .06, ao) * suave(0, .05, ax - sx + .03)
        corpo = 1 - manga; axila = np.array([sx + .005, ombro[2] - .10]); quad = B('Spine')[2]
        dx, dz = ax - axila[0], z - axila[1]; r = np.hypot(dx, dz) + .015; ang = np.arctan2(dz, -dx)
        # puxão da axila para o peito e para a cintura
        h += corpo * .0042 * prega(ang * 9 + warp * 2.6 + r * 9) * np.exp(-((r - .07) / .12) ** 2) * (.35 + .65 * manchas)
        # sobra de pano que se deita acima do cós
        cint = np.exp(-((z - quad - .02) / .085) ** 2); h += corpo * .0050 * prega((z * 1 + ax * .22 + y * .15) * 105 + warp * 3.4 + ruido3(p, (4, 4, 2), 3) * 3) * cint * (.15 + .85 * manchas)
        # caimento comprido no resto do tronco
        h += corpo * .0032 * 1.5 * ruido3(p + warp[..., None] * .015, (13, 13, 4.5), 4) * (1 - cint * .6)
        # anéis tortos na manga, mais juntos no cotovelo
        s = ao / L; perto = np.exp(-((s - 1) / .30) ** 2) + .55 * np.exp(-((s - .18) / .2) ** 2) + .18
        h += manga * .0014 * prega(ao * 150 + y * 34 + warp * 3.6) * perto * (.2 + .8 * manchas)
    if parte in ('baixo', 'tudo'):
        cox, joe, pe = B('LeftUpLeg'), B('LeftLeg'), B('LeftFoot'); gan = cox[2] - .07; ax = np.abs(x); abaixo = suave(cox[2] + .16, cox[2] + .02, z)
        r = np.hypot(ax, z - gan) + .02; ang = np.arctan2(z - gan, ax)
        h += abaixo * .0046 * prega(ang * 6 + warp * 3.4 + r * 6) * np.exp(-((r - .10) / .10) ** 2) * suave(.05, -.03, z - gan) * suave(.015, .05, ax) * (.35 + .65 * manchas)  # gancho
        kn = np.exp(-((z - joe[2]) / .085) ** 2); tras = suave(-.03, .05, y - joe[1]); h += .0050 * prega((z + (ax - abs(joe[0])) * .5 * np.where(y > joe[1], 1, -1)) * 120 + warp * 3.6) * kn * (.25 + .75 * tras) * (.3 + .7 * manchas)
        bar = np.exp(-((z - pe[2] - .07) / .07) ** 2); h += .0060 * prega((z + y * .25) * 112 + warp * 4) * bar * (.25 + .75 * manchas)
        h += abaixo * .0030 * ruido3(p + warp[..., None] * .015, (14, 14, 3.6), 5) * (1 - np.maximum(kn, bar) * .6)
    return h

def fecha(a, vale):
    """estica as bordas do molde para fora, para o mipmap não puxar cor de fora"""
    i = nd.distance_transform_edt(~vale, return_distances=False, return_indices=True); return a[tuple(i)]

# peça: (parte do corpo, força da dobra, liso, relevo da cor por cima)
ROUPA = {'camiseta': ('cima', 2.4, .22), 'blusa_trico': ('cima', 2.2, .15), 'base_top': ('cima', .8, .25), 'calca_la': ('baixo', 2.3, .22)}
# as que já têm costura e dobra pintadas: o relevo sai da foto
FOTO = {'calca_cargo': ('calca_cargo.png', 2.2, .26), 'bota_cano': ('bota_cano.jpg', 2.0, .42), 'luva': ('luva.jpg', 1.8, .36), 'tenis': ('tenis.jpg', 1.8, .34), 'chapeu_mata': ('chapeu_mata.jpg', 1.8, .2)}

def roupa(n=1024):
    for nome, (parte, forca, liso) in ROUPA.items():
        m, ossos = cena('f' if nome == 'base_top' else 'm'); P = pinta_posicao(m[nome], n); vale = ~np.isnan(P[..., 0]); P = np.nan_to_num(fecha(P, vale)); h = dobras(P, ossos, parte) * forca
        h = nd.gaussian_filter(h, .8)
        # inclinação = subida dividida pelo comprimento do pano em cada pixel
        du = np.linalg.norm(np.gradient(P, axis=1), axis=-1); dv = np.linalg.norm(np.gradient(P, axis=0), axis=-1); med = np.median(np.r_[du[vale], dv[vale]]); du, dv = (np.clip(nd.median_filter(d, 5), med * .5, med * 2) for d in (du, dv))
        sx = np.gradient(h, axis=1) / du; sy = -np.gradient(h, axis=0) / dv; dentro = nd.binary_erosion(vale, iterations=2); sx, sy = fecha(sx, dentro), fecha(sy, dentro); lim = lambda s: 1.1 * np.tanh(s / 1.1)
        grava_normal(PES + nome + '_n.jpg', lim(sx), lim(sy))
        fundo = nd.gaussian_filter(h, .012 / med) - h; sombra = np.clip(1 - np.clip(fundo, 0, None) / .0090 * .5, .45, 1); sombra = fecha(sombra, dentro)
        grava_mascara(PES + nome + '_m.png', sombra, liso + (sombra - 1) * .1)
        print('ROUPA', nome, 'altura %.1f mm' % ((h[vale].max() - h[vale].min()) * 1000), 'inclinação média %.2f' % np.hypot(sx, sy)[vale].mean(), flush=True)
    for nome, (arq, forca, liso) in FOTO.items():
        # a calça cargo já tem relevo de fábrica: só ganha a máscara
        sai = None if nome == 'calca_cargo' else PES + nome + '_n.jpg'
        h = relevo_da_cor(PES + arq, sai, forca * 4, grosso=9)
        s = np.clip(1 + nd.gaussian_filter(h, 1.5) * 5, .45, 1); grava_mascara(PES + nome + '_m.png', s, liso + (s - 1) * .15)


# ---------- pele ----------
def pele(n=1024):
    import bpy
    for g in 'mf':
        m, ossos = cena(g); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=f'{MOD}Personagem/personagem_{g}.fbx')
        s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 48; s.cycles.use_denoising = False; o = bpy.data.objects['corpo']; o.parent = None
        for md in list(o.modifiers): o.modifiers.remove(md)
        for q in bpy.data.objects: q.hide_render = q.name not in ('corpo', 'olhos')
        w = bpy.data.worlds.new('w'); s.world = w; w.light_settings.distance = .06; im = bpy.data.images.new('ao', n, n, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
        for x in o.data.materials: x.use_nodes = True; t = x.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; x.node_tree.nodes.active = t
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; s.render.bake.margin = 8; bpy.ops.object.bake(type='AO')
        a = np.array(im.pixels[:], 'f4').reshape(n, n, 4)[::-1, :, 0]; P = pinta_posicao(m['corpo'], n); vale = ~np.isnan(P[..., 0]); P = np.nan_to_num(fecha(P, vale)); a = fecha(nd.gaussian_filter(a, 1), nd.binary_erosion(vale, iterations=2)); a = np.clip(a * 1.12, 0, 1)
        cab = ossos['Head']; alto = P[vale][:, 2].max(); z = (P[..., 2] - cab[2]) / (alto - cab[2]); frente = suave(-.02, -.07, P[..., 1] - cab[1]); rosto = frente * suave(.02, .12, z) * (np.abs(P[..., 0]) < .09)
        # testa, nariz e queixo brilham mais; o resto do corpo é seco
        meio = np.exp(-(P[..., 0] / .022) ** 2) * suave(.2, .3, z) * suave(.95, .8, z); testa = suave(.55, .65, z) * suave(.9, .8, z) * np.exp(-(P[..., 0] / .045) ** 2); oleo = rosto * np.maximum(meio, testa)
        for i in (1, 2, 3):
            f = PES + f'pele_{g}{i}.jpg'; c = np.asarray(Image.open(f).convert('RGB').resize((n, n), Image.LANCZOS), 'f4') / 255; r = c[..., 0] - (c[..., 1] + c[..., 2]) / 2
            labio = rosto * suave(.03, .08, z) * suave(.42, .34, z) * suave(.06, .14, r - np.median(r[vale])) * (np.abs(P[..., 0]) < .035)
            liso = .40 + .13 * oleo + .16 * nd.gaussian_filter(labio, 1.5) + (a - 1) * .12; grava_mascara(PES + f'pele_{g}{i}_m.png', a, liso, 1 - .6 * nd.gaussian_filter(labio, 1.5))
            relevo_da_cor(f, PES + f'pele_{g}{i}_n.jpg', 6, grosso=7, fino=1.1, macho=.22)
        print('PELE', g, 'sombra média %.2f' % a[vale].mean(), flush=True)


def tom_igual(f, marca='amazon_tom'):
    """o cabelo comprido veio com uma faixa clara no alto, que parecia uma tiara, e pontas vermelhas: iguala a cor de cima a baixo"""
    from PIL.PngImagePlugin import PngInfo
    im = Image.open(f)
    if im.info.get(marca) == '1': return
    a = np.asarray(im.convert('RGBA')).astype('f4'); v = a[..., 3] > 100; n = v.sum(1); tem = n > 20; soma = (a[..., :3] * v[..., None]).sum(1)
    lin = np.where(tem[:, None], soma / np.maximum(n, 1)[:, None], np.nan); alvo = np.nanmedian(lin, 0); k = np.arange(len(lin)); lin = np.stack([np.interp(k, k[tem], lin[tem, c]) for c in range(3)], 1); lin = nd.gaussian_filter1d(lin, 12, axis=0)
    a[..., :3] = np.clip(a[..., :3] * np.clip((alvo * .75 + lin * .25) / lin, .3, 2.6)[:, None], 0, 255); i = PngInfo(); i.add_text(marca, '1'); Image.fromarray(a.astype('u1'), 'RGBA').save(f, pnginfo=i); print('CABELO tom igualado', f)


def cabelo():
    for g in 'mf':
        if os.path.exists(PES + f'cabelo_longo_{g}.png'): tom_igual(PES + f'cabelo_longo_{g}.png')
    for f in sorted(os.listdir(PES)):
        if (f.startswith('cabelo_') or f == 'barba.png') and f.endswith('.png'): relevo_da_cor(PES + f, PES + f[:-4] + '_n.jpg', 9, grosso=4, fino=.5)


# ---------- animais: relevo da foto e brilho que acompanha ----------
def bichos():
    for nome, forca, liso in (('onca', 1.6, .3), ('amazonssauro', 5, .3), ('oxalaia', 5, .36), ('pycnonemosaurus', 5, .32), ('sucuri', 4, .34), ('harpia', 4, .24), ('peixe', 3, .72)):
        h = relevo_da_cor(BIC + nome + '_d.jpg', BIC + nome + '_n.jpg', forca, grosso=8, fino=.9)
        s = np.clip(1 + nd.gaussian_filter(h, 1.2) * (2 if nome == 'onca' else 5), .5, 1); grava_mascara(BIC + nome + '_m.png', s, liso + (s - 1) * .2)


# ---------- folhas ----------
def folhas():
    p = TEX + 'folhagem.png'; im = Image.open(p); a = np.asarray(im).copy(); alfa = a[..., 3] > 100; n = a.shape[0]; q = n // 4
    # o capim foi pintado para um realce por vértice que o Unity não usa: sem ele ficava quase preto
    marca = 'amazon_capim'; c = a[3 * q:, 3 * q:, :3].astype('f4')
    if im.info.get(marca) != '1':
        from PIL.PngImagePlugin import PngInfo
        a[3 * q:, 3 * q:, :3] = np.uint8(np.clip(c * np.array([1.40, 1.355, 1.146]), 0, 235)); i = PngInfo(); i.add_text(marca, '1'); Image.fromarray(a, 'RGBA').save(p, pnginfo=i); print('FOLHAS capim clareado')
    g = np.asarray(Image.fromarray(a[..., :3]).convert('L'), 'f4') / 255; g = fecha(g, alfa); h = nd.gaussian_filter(g, .8) - nd.gaussian_filter(g, 7); h = np.tanh(h / .1) * .1; gy, gx = np.gradient(h)
    grava_normal(TEX + 'folhagem_n.jpg', np.clip(gx * 7, -.6, .6), np.clip(-gy * 7, -.6, .6))


if __name__ == '__main__':
    tudo = dict(trama=tramas, roupa=roupa, pele=pele, cabelo=cabelo, bichos=bichos, folhas=folhas)
    for k in sys.argv[1:] or tudo: tudo[k]()
