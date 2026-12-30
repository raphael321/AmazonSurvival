"""Ferramentas para modelar bichos por código, sem abrir o Blender: volume por distância, malha, pesos de osso e .glb.

Medidas em unidades do jogo (1 m = 48). Frente = +X, esquerda = +Y, cima = +Z; o arquivo sai com Y para cima.
A cor de vértice leva o comprimento do pelo no canal alfa (0 = pele nua, 1 = pelo inteiro); quem usa é src/pelagem.js.
"""
import json
import math
import struct

import numpy as np
from scipy.ndimage import gaussian_filter
from skimage.measure import marching_cubes


# ---------- formas ----------
def capsula(P, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    t = np.clip(((P - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)


def inclina(P, c, a):
    q = P - np.array(c, float)
    s, k = math.sin(a), math.cos(a)
    return np.stack((q[..., 0] * k + q[..., 2] * s, q[..., 1], -q[..., 0] * s + q[..., 2] * k), -1)


def elipse(P, c, r, incl=0.0):
    q, r = inclina(P, c, incl), np.array(r, float)
    k0, k1 = np.linalg.norm(q / r, axis=-1), np.linalg.norm(q / (r * r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def caixa(P, c, h, r, incl=0.0):
    q = np.abs(inclina(P, c, incl)) - (np.array(h, float) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r


def une(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def suave(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------- malhas: cada peça é um dicionário V, F, C (rgba), UV, W (vértice x osso) ----------
def do_volume(f, lo, hi, passo, borra=0.6):
    lo, hi = np.array(lo, float), np.array(hi, float)
    P = np.stack(np.meshgrid(*[np.arange(a, b, passo) for a, b in zip(lo, hi)], indexing='ij'), -1)
    D = np.concatenate([f(x) for x in np.array_split(P, 16)])
    V, F, _, _ = marching_cubes(gaussian_filter(D, borra), 0, spacing=(passo,) * 3)
    return V + lo, F.astype(np.int64)


def tubo(pontos, raios, n=8, achata=1.0, fecha=True):
    """Tubo ao longo de uma linha; devolve V, F e a posição (0 a 1) de cada vértice na linha."""
    p, r = np.array(pontos, float), np.array(raios, float)
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    cima = np.array([0, 0, 1.0]) if abs(t[:, 2]).max() < 0.95 else np.array([0, 1.0, 0])
    L = np.concatenate(([0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))))
    V, u = [], []
    for i in range(len(p)):
        a = np.cross(cima, t[i])
        a /= np.linalg.norm(a)
        b = np.cross(t[i], a)
        for k in range(n):
            w = 2 * math.pi * k / n
            V.append(p[i] + r[i] * (math.cos(w) * a + achata * math.sin(w) * b))
            u.append(L[i] / L[-1])
    F = []
    for i in range(len(p) - 1):
        for k in range(n):
            q, s = i * n + k, i * n + (k + 1) % n
            F += [(q, s, s + n), (q, s + n, q + n)]
    if fecha:
        for i, inv in ((0, True), (len(p) - 1, False)):
            V.append(p[i] + t[i] * (r[i] * (-0.6 if inv else 0.6)))
            u.append(L[i] / L[-1])
            c = len(V) - 1
            for k in range(n):
                q, s = i * n + k, i * n + (k + 1) % n
                F.append((c, s, q) if inv else (c, q, s))
    return np.array(V), np.array(F), np.array(u)


def esfera(c, r, n=10, m=7):
    V, F = [], []
    for i in range(m + 1):
        th = math.pi * i / m
        for k in range(n):
            ph = 2 * math.pi * k / n
            V.append((c[0] + r * math.sin(th) * math.cos(ph), c[1] + r * math.sin(th) * math.sin(ph), c[2] + r * math.cos(th)))
    for i in range(m):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n
            F += [(a, a + n, b + n), (a, b + n, b)]
    return np.array(V), np.array(F)


def normais(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    N = np.zeros_like(V)
    for k in range(3):
        np.add.at(N, F[:, k], n)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)


def espelha(peca, troca):
    """Lado direito a partir do esquerdo; 'troca' leva cada osso ao seu par."""
    q = dict(peca)
    q['V'] = peca['V'] * [1, -1, 1]
    q['F'] = peca['F'][:, ::-1]
    q['W'] = peca['W'][:, troca]
    return q


def pesos(V, ossos, usa, F=None, forca=4.0, alisa=0):
    """Peso pela distância a cada osso, descontado o raio dele; alisado pela vizinhança da malha."""
    W = np.zeros((len(V), len(ossos)))
    for i, o in enumerate(ossos):
        if o['nome'] in usa:
            r = o.get('raio', 0)
            W[:, i] = 1 / (0.15 * max(r, 0.3) + np.maximum(0, capsula(V, o['a'], np.array(o['b']) + 1e-6, r, r))) ** forca
    W /= W.sum(1, keepdims=True)
    for _ in range(alisa):
        S, n = np.zeros_like(W), np.zeros(len(V))
        for a, b in ((0, 1), (1, 2), (2, 0)):
            for p, q in ((a, b), (b, a)):
                np.add.at(S, F[:, p], W[F[:, q]])
                np.add.at(n, F[:, p], 1)
        W = 0.5 * W + 0.5 * S / np.maximum(n, 1)[:, None]
    return W


def junta(pecas):
    base, F = 0, []
    for p in pecas:
        F.append(p['F'] + base)
        base += len(p['V'])
    return {'F': np.concatenate(F), **{k: np.concatenate([p[k] for p in pecas]) for k in ('V', 'C', 'UV', 'W')}}


# ---------- arquivo ----------
def glb(caminho, grupos, ossos=None, imagem=None):
    """grupos = [(nome, material, peça)]; ossos sem rotação própria (o código gira a partir do zero)."""
    bin_, vistas, acess = bytearray(), [], []
    imagens = [imagem] if isinstance(imagem, str) else list(imagem or [])

    def poe(arr, tipo, alvo=None, limites=False):
        while len(bin_) % 4:
            bin_.append(0)
        vistas.append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': arr.nbytes, **({'target': alvo} if alvo else {})})
        bin_.extend(arr.tobytes())
        comp = {'float32': 5126, 'uint32': 5125, 'uint16': 5123, 'uint8': 5121}[arr.dtype.name]
        a = {'bufferView': len(vistas) - 1, 'componentType': comp, 'count': arr.size if tipo == 'SCALAR' else len(arr), 'type': tipo}
        if limites:
            a['min'], a['max'] = arr.min(0).tolist(), arr.max(0).tolist()
        acess.append(a)
        return len(acess) - 1

    gira = lambda V: np.stack((V[:, 0], V[:, 2], -V[:, 1]), -1)
    J = {'asset': {'version': '2.0', 'generator': 'amazon-survival/bichos'}, 'scene': 0, 'nodes': [], 'meshes': [], 'materials': []}
    nos, raiz = J['nodes'], []
    if ossos:
        idx = {o['nome']: i for i, o in enumerate(ossos)}
        cab = gira(np.array([o['a'] for o in ossos], float))
        for i, o in enumerate(ossos):
            pai = idx[o['pai']] if o.get('pai') else None
            nos.append({'name': o['nome'], 'translation': (cab[i] - (cab[pai] if pai is not None else 0)).tolist()})
            if pai is None:
                raiz.append(i)
            else:
                nos[pai].setdefault('children', []).append(i)
        inv = np.tile(np.eye(4), (len(ossos), 1, 1))
        inv[:, 3, :3] = -cab
        J['skins'] = [{'joints': list(range(len(ossos))), 'inverseBindMatrices': poe(inv.astype('float32').reshape(-1, 16), 'MAT4'), 'skeleton': raiz[0]}]
    for nome, mat, p in grupos:
        m = {'name': nome, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': mat.get('aspero', 0.85), 'baseColorFactor': [*mat.get('tinta', (1, 1, 1)), 1]}}
        if mat.get('dupla'):
            m['doubleSided'] = True
        if mat.get('imagem'):
            m['pbrMetallicRoughness']['baseColorTexture'] = {'index': 0}
            if len(imagens) == 3:  # cor, normal, oclusão + aspereza
                m['normalTexture'] = {'index': 1}
                m['pbrMetallicRoughness'].update(metallicRoughnessTexture={'index': 2}, roughnessFactor=1)
        J['materials'].append(m)
        at = {'POSITION': poe(gira(p['V']).astype('float32'), 'VEC3', 34962, True),
              'NORMAL': poe(gira(normais(p['V'], p['F'])).astype('float32'), 'VEC3', 34962)}
        if not mat.get('imagem') or mat.get('cores'):  # com as duas, a cor do vértice escurece a pintura e guarda o pelo
            at['COLOR_0'] = poe(np.clip(p['C'], 0, 1).astype('float32'), 'VEC4', 34962)
        if mat.get('imagem'):
            at['TEXCOORD_0'] = poe(p['UV'].astype('float32'), 'VEC2', 34962)
        if ossos:
            o4 = np.argsort(-p['W'], 1)[:, :4]
            w4 = np.take_along_axis(p['W'], o4, 1)
            w4[w4 < 0.01] = 0
            w4 /= w4.sum(1, keepdims=True)
            o4[w4 == 0] = 0
            at['JOINTS_0'], at['WEIGHTS_0'] = poe(o4.astype('uint16'), 'VEC4', 34962), poe(w4.astype('float32'), 'VEC4', 34962)
        J['meshes'].append({'name': nome, 'primitives': [{'attributes': at, 'indices': poe(p['F'].astype('uint32').ravel(), 'SCALAR', 34963), 'material': len(J['materials']) - 1}]})
        raiz.append(len(nos))
        nos.append({'name': nome, 'mesh': len(J['meshes']) - 1, **({'skin': 0} if ossos else {})})
    if imagens:
        J.update(images=[], textures=[])
        for i, arq in enumerate(imagens):
            while len(bin_) % 4:
                bin_.append(0)
            dados = open(arq, 'rb').read()
            vistas.append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(dados)})
            bin_.extend(dados)
            J['images'].append({'bufferView': len(vistas) - 1, 'mimeType': 'image/png'})
            J['textures'].append({'source': i, 'sampler': 0})
        J.update( samplers=[{'magFilter': 9729, 'minFilter': 9987}])
    while len(bin_) % 4:
        bin_.append(0)
    J.update(scenes=[{'nodes': raiz}], bufferViews=vistas, accessors=acess, buffers=[{'byteLength': len(bin_)}])
    t = json.dumps(J, separators=(',', ':')).encode()
    t += b' ' * (-len(t) % 4)
    with open(caminho, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(bin_)))
        f.write(struct.pack('<II', len(t), 0x4E4F534A) + t)
        f.write(struct.pack('<II', len(bin_), 0x004E4942) + bytes(bin_))
    print(f'>> {nome}: {sum(len(p["F"]) for _, _, p in grupos)} triângulos antes de reduzir', flush=True)
