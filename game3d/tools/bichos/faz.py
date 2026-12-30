"""Modela os bichos feitos por código: capivara, cutia, paca, aranha-caranguejeira, morcego e pirarucu.

Uso: python tools/bichos/faz.py www/assets [capivara cutia paca aranha morcego pirarucu]
Precisa de numpy, scipy, scikit-image e Pillow, e do gltf-transform (no PATH ou em GLTF_TRANSFORM).
"""
import math
import os
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.sparse import coo_matrix

from malha import capsula, caixa, do_volume, elipse, esfera, espelha, glb, junta, normais, pesos, suave, tubo, une

SAIDA = os.path.abspath(sys.argv[1])
TMP = tempfile.mkdtemp()
GT = os.environ.get('GLTF_TRANSFORM', 'gltf-transform')
V3 = lambda *v: np.array(v, float)


def fecha(nome, reduz=None, erro=0.002, beira=False):
    cru, fim = f'{TMP}/{nome}.glb', f'{SAIDA}/{nome}.glb'
    passos = [['weld', cru, cru]]
    if reduz:
        passos.append(['simplify', cru, cru, '--ratio', str(reduz), '--error', str(erro)] + (['--lock-border', 'true'] if beira else []))  # beira: fitas soltas (bigode) ficam como estão
    passos += [['webp', cru, cru, '--quality', '84'], ['meshopt', cru, fim, '--level', 'medium']]
    for p in passos:
        subprocess.run([GT, *p], check=True, stdout=subprocess.DEVNULL, shell=os.name == 'nt')
    print(f'>> {nome}: {os.path.getsize(fim) // 1024} KB', flush=True)


def peca(V, F, C, W, UV=None):
    C = np.broadcast_to(np.array(C, float), (len(V), 4)).copy()
    return {'V': V, 'F': F, 'C': C, 'W': W, 'UV': np.zeros((len(V), 2)) if UV is None else UV}


def mistura(C, cor, k):
    C[:, :3] += (np.array(cor) - C[:, :3]) * np.asarray(k)[:, None]


def rigido(n, ossos, nome):
    W = np.zeros((n, len(ossos)))
    W[:, [o['nome'] for o in ossos].index(nome)] = 1
    return W


def pares(ossos, a, b):
    """Índice do osso do outro lado para cada osso."""
    nomes = [o['nome'] for o in ossos]
    return [nomes.index(n.replace(a, b) if a in n else n.replace(b, a)) for n in nomes]


# ---------------------------------------------------------------- capivara
CAB = V3(-0.060, 0, 0.066)  # a cabeça foi desenhada solta e encaixada mais perto do peito
SOBE = 0.036
C_FRENTE = [V3(0.165, 0.105, 0.33), V3(0.110, 0.112, 0.205), V3(0.150, 0.108, 0.080), V3(0.165, 0.110, 0.022)]
C_TRAS = [V3(-0.245, 0.105, 0.33), V3(-0.185, 0.128, 0.205), V3(-0.305, 0.118, 0.105), V3(-0.275, 0.120, 0.020)]
C_OLHO = V3(0.505, 0.070, 0.515)


def capivara():
    def volume(P):
        P = P.copy()
        P[..., 1] = np.abs(P[..., 1])
        z = SOBE
        d = elipse(P, (-0.20, 0, 0.345 + z), (0.25, 0.165, 0.178), -0.08)
        d = une(d, elipse(P, (0.02, 0, 0.332 + z), (0.28, 0.168, 0.168)), 0.08)
        d = une(d, elipse(P, (0.17, 0, 0.342 + z), (0.17, 0.140, 0.160), 0.25), 0.07)
        d = une(d, capsula(P, (0.20, 0, 0.385 + z), (0.36, 0, 0.478 + z), 0.136, 0.104), 0.07)
        Q = P - CAB
        d = une(d, elipse(Q, (0.455, 0, 0.462), (0.125, 0.083, 0.098), 0.12), 0.05)
        d = une(d, caixa(Q, (0.565, 0, 0.440), (0.115, 0.061, 0.080), 0.044, -0.14), 0.045)
        d = une(d, elipse(Q, (0.652, 0.018, 0.440), (0.036, 0.046, 0.062)), 0.03)
        d = une(d, elipse(Q, (0.585, 0, 0.385), (0.075, 0.040, 0.028), -0.1), 0.025)
        d = une(d, elipse(Q, (0.47, 0.052, 0.432), (0.070, 0.036, 0.052)), 0.03)
        d = une(d, elipse(Q, (C_OLHO[0], 0.058, C_OLHO[2] + 0.006), (0.034, 0.019, 0.022), -0.1), 0.018)
        for J, r in ((C_TRAS, (0.112, 0.066, 0.034, 0.030)), (C_FRENTE, (0.084, 0.050, 0.033, 0.029))):
            perna = capsula(P, J[0], J[1], r[0], r[1])
            perna = une(perna, capsula(P, J[1], J[2], r[1], r[2]), 0.035)
            perna = une(perna, capsula(P, J[2], J[3], r[2], r[3] * 0.9), 0.02)
            d = une(d, perna, 0.05)
            n = 4 if J is C_FRENTE else 3
            for k in range(n):
                a = (k - (n - 1) / 2) * 0.30
                fim = J[3] + (0.046 * math.cos(a), 0.046 * math.sin(a), -0.008)
                d = une(d, capsula(P, J[3] - (0, 0, 0.002), fim, 0.017, 0.012), 0.008)
        o = elipse(Q, (0.392, 0.066, 0.553), (0.020, 0.027, 0.032), 0.25)
        o = np.maximum(o, -elipse(Q, (0.408, 0.074, 0.560), (0.014, 0.017, 0.022), 0.25))
        d = une(d, o, 0.012)
        d = np.maximum(d, -elipse(Q, (0.687, 0.019, 0.478), (0.012, 0.0055, 0.008)))
        boca = np.maximum(np.abs(Q[..., 2] - (0.402 - 0.10 * (Q[..., 0] - 0.62))) - 0.0022, 0.535 - Q[..., 0])
        return np.maximum(d, np.minimum(-boca, d + 0.006))

    V, F = do_volume(volume, (-0.52, -0.24, -0.02), (0.74, 0.24, 0.66), 0.0065)
    V[:, 2] = np.maximum(V[:, 2], 0)
    N = normais(V, F)
    x, z = V[:, 0], V[:, 2]
    q = V * [1, 0, 1] + np.stack((x * 0, np.abs(V[:, 1]), x * 0), -1) - CAB
    perto = lambda c, r0, r1: suave(r0, r1, np.linalg.norm(q - np.array(c), axis=1))
    # castanho-avermelhado; focinho e pés escuros, flanco e barriga mais claros
    C = np.tile([0.235, 0.125, 0.056, 1.0], (len(V), 1))
    mistura(C, [0.360, 0.225, 0.115], suave(0.40, 0.23, z) * suave(0.46, 0.36, x) * 0.8)
    mistura(C, [0.150, 0.074, 0.033], suave(0.48, 0.57, z) * suave(0.38, 0.2, x) * 0.5)
    mistura(C, [0.085, 0.050, 0.030], suave(0.585, 0.66, q[:, 0]) * 0.8)
    mistura(C, [0.070, 0.042, 0.027], suave(0.13, 0.05, z))
    mistura(C, [0.080, 0.042, 0.024], suave(0.545, 0.565, q[:, 2]) * suave(0.45, 0.42, q[:, 0]) * suave(0.33, 0.36, q[:, 0]))
    nariz = perto((0.686, 0.019, 0.478), 0.011, 0.005)
    mistura(C, [0.012, 0.008, 0.006], nariz)
    mistura(C, [0.035, 0.020, 0.013], perto(C_OLHO, 0.028, 0.014))
    C[:, :3] *= (0.72 + 0.28 * suave(-0.9, 0.2, N[:, 2]))[:, None]
    # pelo: comprido no lombo, raso no focinho, nas orelhas, em volta do olho e nos pés
    C[:, 3] = (1 - 0.72 * suave(0.42, 0.54, q[:, 0])) * (1 - 0.85 * suave(0.12, 0.05, z)) * (0.75 + 0.25 * suave(0.3, 0.45, z))
    C[:, 3] *= (1 - perto(C_OLHO, 0.050, 0.027)) * (1 - perto((0.690, 0.019, 0.470), 0.045, 0.028)) * (1 - 0.7 * suave(0.54, 0.555, q[:, 2]) * suave(0.45, 0.42, q[:, 0]))

    C[:, :3] *= 0.50
    ossos = []

    def osso(nome, a, b, raio, pai=None):
        ossos.append({'nome': nome, 'a': V3(*a), 'b': V3(*b), 'raio': raio, 'pai': pai})

    z = SOBE
    osso('Root', (-0.25, 0, 0.35 + z), (-0.10, 0, 0.35 + z), 0.15)
    osso('Spine_0', (-0.10, 0, 0.35 + z), (0.06, 0, 0.35 + z), 0.15, 'Root')
    osso('Spine_1', (0.06, 0, 0.35 + z), (0.21, 0, 0.37 + z), 0.14, 'Spine_0')
    osso('Head_0', (0.21, 0, 0.385 + z), (0.29, 0, 0.44 + z), 0.125, 'Spine_1')
    osso('Head_1', (0.29, 0, 0.44 + z), (0.36, 0, 0.49 + z), 0.11, 'Head_0')
    osso('Head_2', (0.36, 0, 0.49 + z), (0.60, 0, 0.47 + z), 0.085, 'Head_1')
    osso('Tail_0', (-0.36, 0, 0.35 + z), (-0.43, 0, 0.33 + z), 0.04, 'Root')
    for pre, J, pai, r in (('0', C_TRAS, 'Root', (0.085, 0.05, 0.03, 0.02)), ('1', C_FRENTE, 'Spine_1', (0.065, 0.04, 0.03, 0.02))):
        for lado, s in (('Left', 1), ('Right', -1)):
            Q = [j * [1, s, 1] for j in J] + [J[3] * [1, s, 1] + (0.05, 0, -0.008)]
            for k in range(4):
                osso(f'{pre}_{lado}_Limb_{k}', Q[k], Q[k + 1], r[k], f'{pre}_{lado}_Limb_{k - 1}' if k else pai)
    W = np.zeros((len(V), len(ossos)))
    for lado, s in (('Left', 1), ('Right', -1)):  # cada metade só ouve as pernas do seu lado
        m = V[:, 1] * s >= 0
        usa = {o['nome'] for o in ossos if 'Limb' not in o['nome'] or lado in o['nome']}
        W[m] = pesos(V[m], ossos, usa, forca=3.5)
    # o alto da coxa e do ombro pertence ao tronco: a perna gira por baixo da pele, sem rasgar o flanco
    tronco = [i for i, o in enumerate(ossos) if 'Limb' not in o['nome']]
    T = pesos(V, ossos, {ossos[i]['nome'] for i in tronco}, forca=3.5)
    k = suave(0.27, 0.41, V[:, 2])[:, None]
    W = W * (1 - k) + T * k
    for _ in range(14):
        S, n = np.zeros_like(W), np.zeros(len(V))
        for a, b in ((0, 1), (1, 2), (2, 0)):
            np.add.at(S, F[:, a], W[F[:, b]]); np.add.at(n, F[:, a], 1)
        W = 0.4 * W + 0.6 * S / np.maximum(n, 1)[:, None]
    olhos = []
    for s in (1, -1):
        e, f = esfera((C_OLHO + CAB) * [1, s, 1] + V3(0, 0.0015 * s, 0), 0.0155, 16, 10)
        olhos.append(peca(e, f, (0.012, 0.007, 0.004, 0), rigido(len(e), ossos, 'Head_2')))
    glb(f'{TMP}/bicho-capivara.glb', [('capivara', {}, peca(V, F, C, W)), ('olho', {'aspero': 0.08}, junta(olhos))], ossos)
    fecha('bicho-capivara', 0.16)


# ---------------------------------------------------------------- cutia (Dasyprocta leporina), medidas em metros
# Proporções tiradas do esqueleto e do exemplar montado do Museu de Anatomia Veterinária da USP (fotos com régua) e de
# fotos do bicho vivo de perfil: lombo arqueado mais alto que o ombro, coxa cheia, canela e pé compridos e finos, pescoço
# curto, focinho rombudo. Pé de trás com 3 dedos, mão com 4 que tocam o chão. Ver docs/14-marcha-dos-bichos.md.
U_TRAS = [V3(-0.150, 0.038, 0.222), V3(-0.090, 0.046, 0.162), V3(-0.158, 0.043, 0.086), V3(-0.130, 0.043, 0.013)]
U_FRENTE = [V3(0.088, 0.034, 0.194), V3(0.046, 0.040, 0.132), V3(0.060, 0.034, 0.047), V3(0.071, 0.034, 0.012)]
U_NARIZ = V3(0.3085, 0.0078, 0.2995)
U_OLHO = V3(0.2455, 0.0248, 0.3250)

U_BOCA = lambda x: 0.2790 + 0.10 * (0.300 - x)


def cutia():
    # eixos da orelha: u = para cima, n = para onde a concha abre
    u = V3(-0.24, 0.42, 0.88); u /= np.linalg.norm(u)
    n = V3(0.62, 0.72, -0.10); n -= u * (n @ u); n /= np.linalg.norm(n)
    w, base = np.cross(u, n), V3(0.198, 0.0185, 0.3385)

    def orelha(P):
        q = P - base
        a, b, c = q @ u, q @ w, q @ n
        fundo = c + 0.0065 - 26 * b * b - 5.5 * (a - 0.016) ** 2  # chapa curva: as bordas vêm para a frente
        disco = (np.sqrt((b / 0.0200) ** 2 + ((a - 0.0165) / 0.0230) ** 2) - 1) * 0.0200
        return -une(-disco, 0.0030 - np.abs(fundo) / np.sqrt(1 + (52 * b) ** 2 + (11 * (a - 0.016)) ** 2), 0.0025) - 0.0006

    def volume(P):
        P = P.copy()
        P[..., 1] = np.abs(P[..., 1])
        # tronco: garupa redonda, lombo arqueado, peito mais estreito
        d = elipse(P, (-0.130, 0, 0.236), (0.110, 0.067, 0.101), 0.12)
        d = une(d, elipse(P, (-0.040, 0, 0.234), (0.120, 0.065, 0.088), -0.04), 0.035)
        d = une(d, elipse(P, (0.055, 0, 0.223), (0.095, 0.055, 0.082), -0.02), 0.035)
        d = une(d, capsula(P, (0.075, 0, 0.234), (0.182, 0, 0.292), 0.066, 0.043), 0.035)
        # cabeça em cunha: crânio, bochecha, cana do nariz alta, focinho rombudo, queixo, pálpebra
        d = une(d, elipse(P, (0.206, 0, 0.311), (0.052, 0.0295, 0.0385), -0.10), 0.020)
        d = une(d, elipse(P, (0.243, 0, 0.304), (0.048, 0.0230, 0.0335), -0.22), 0.016)
        d = une(d, elipse(P, (0.224, 0.012, 0.293), (0.038, 0.0175, 0.0265), -0.15), 0.014)
        d = une(d, caixa(P, (0.268, 0, 0.299), (0.034, 0.0150, 0.0210), 0.0140, -0.20), 0.018)
        d = une(d, elipse(P, (0.2985, 0, 0.2950), (0.0140, 0.0118, 0.0170), -0.15), 0.010)
        d = une(d, elipse(P, (0.264, 0, 0.277), (0.030, 0.0120, 0.0095), -0.12), 0.010)
        d = une(d, elipse(P, (U_OLHO[0] - 0.001, 0.0220, U_OLHO[2] + 0.001), (0.0125, 0.0068, 0.0095), -0.1), 0.007)
        # coxa e braço cheios, por fora do tronco
        d = une(d, elipse(P, (-0.134, 0.040, 0.196), (0.066, 0.033, 0.076), -0.18), 0.022)
        d = une(d, elipse(P, (0.074, 0.032, 0.188), (0.040, 0.024, 0.056), 0.35), 0.022)
        for J, r, fim, n_ in ((U_TRAS, (0.034, 0.0245, 0.0112, 0.0084), 0.041, 3), (U_FRENTE, (0.026, 0.0150, 0.0086, 0.0080), 0.022, 4)):
            perna = capsula(P, J[0], J[1], r[0], r[1])
            perna = une(perna, capsula(P, J[1], J[2], r[1], r[2]), 0.012)
            perna = une(perna, capsula(P, J[2], J[3], r[2] * 0.92, r[3]), 0.006)
            if n_ == 3:  # calcanhar
                perna = une(perna, np.linalg.norm(P - (J[2] + (-0.006, 0, 0.003)), axis=-1) - 0.0085, 0.008)
            d = une(d, perna, 0.014)
            for k in range(n_):
                s = k - (n_ - 1) / 2
                a, c = s * (0.20 if n_ == 3 else 0.24), fim * (1 - 0.13 * abs(s) ** 1.5)
                ini = J[3] + (0.002, s * 0.0062, -0.0035)
                d = une(d, capsula(P, ini, ini + (c * math.cos(a), c * math.sin(a), -0.0040), 0.0058, 0.0042), 0.0035)
                ponta = ini + (c * math.cos(a), c * math.sin(a), -0.0030)
                d = une(d, capsula(P, ponta, ponta + (0.0105, 0.0105 * math.tan(a), -0.0022), 0.0034, 0.0016), 0.0015)  # unha comprida, quase um casco
        d = une(d, orelha(P), 0.005)
        d = une(d, capsula(P, (-0.228, 0, 0.208), (-0.243, 0, 0.197), 0.008, 0.005), 0.009)  # rabo: um toco
        # narina e linha da boca
        d = np.maximum(d, -elipse(P, U_NARIZ, (0.0048, 0.0024, 0.0017), 0.5))
        d = d + 0.0016 * np.exp(-(P[..., 1] / 0.0013) ** 2) * suave(0.300, 0.306, P[..., 0]) * suave(0.299, 0.294, P[..., 2])  # lábio partido
        d = d + 0.0022 * np.exp(-((P[..., 2] - U_BOCA(P[..., 0])) / 0.0020) ** 2) * suave(0.262, 0.275, P[..., 0])
        return d

    V, F = do_volume(volume, (-0.265, -0.095, -0.004), (0.324, 0.095, 0.396), 0.0017)
    V[:, 2] = np.maximum(V[:, 2], 0)
    N = normais(V, F)
    lado = np.where(V[:, 1] < 0, -1.0, 1.0)
    q, Nq = V.copy(), N.copy()
    q[:, 1] *= lado
    Nq[:, 1] *= lado
    x, z = q[:, 0], q[:, 2]
    perto = lambda c, r0, r1: suave(r0, r1, np.linalg.norm(q - np.array(c), axis=1))
    eh_orelha = suave(0.0035, 0.0010, orelha(q)) * suave(0.342, 0.358, z)
    dentro = eh_orelha * suave(0.1, 0.5, Nq @ n)
    # oliva mosqueado na frente, laranja vivo na garupa, nuca preta, pernas quase pretas, barriga amarelada
    C = np.tile([0.066, 0.043, 0.017, 1.0], (len(V), 1))
    mistura(C, [0.175, 0.058, 0.0115], suave(0.045, -0.165, x + 0.35 * (0.25 - z)) * suave(0.115, 0.165, z))
    mistura(C, [0.075, 0.034, 0.014], suave(0.285, 0.330, z) * suave(0.10, 0.02, x) * suave(-0.215, -0.120, x) * 0.75)
    mistura(C, [0.030, 0.021, 0.015], suave(0.030, 0.095, x) * suave(0.222, 0.196, x) * suave(0.026, 0.004, q[:, 1] - 0.25 * (z - 0.30)) * suave(0.262, 0.300, z) * 0.9)
    mistura(C, [0.230, 0.132, 0.052], suave(-0.55, -0.92, N[:, 2]) * suave(0.125, 0.140, z) * suave(0.23, 0.10, x) * 0.7)
    perna = suave(0.150, np.where(x < -0.02, 0.095, 0.100), z)
    mistura(C, [0.034, 0.021, 0.014], perna)
    mistura(C, [0.098, 0.057, 0.030], suave(0.232, 0.275, x) * 0.75)
    mistura(C, [0.150, 0.080, 0.057], suave(0.280, 0.300, x) * 0.7)
    mistura(C, [0.070, 0.042, 0.024], perto(U_OLHO, 0.0125, 0.0080) * 0.8)
    mistura(C, [0.080, 0.042, 0.030], eh_orelha)
    mistura(C, [0.175, 0.075, 0.053], dentro)
    mistura(C, [0.020, 0.010, 0.008], perto(U_NARIZ, 0.0042, 0.0022))
    mistura(C, [0.035, 0.018, 0.014], np.exp(-((z - U_BOCA(x)) / 0.0018) ** 2) * suave(0.262, 0.275, x) * 0.85)
    mistura(C, [0.070, 0.050, 0.034], suave(0.016, 0.011, z) * np.where(x < 0, suave(-0.088, -0.084, x), suave(0.0935, 0.0965, x)))
    C[:, :3] *= (0.70 + 0.30 * suave(-0.9, 0.2, N[:, 2]))[:, None]
    # pelo: fios longos que caem por cima da garupa, raso na cabeça e nas pernas, pele nua na orelha e nos pés
    C[:, 3] = (0.50 + 0.50 * suave(0.02, -0.14, x)) * (1 - 0.72 * suave(0.150, 0.225, x)) * (1 - 0.88 * perna)
    C[:, 3] *= (1 - perto(U_OLHO, 0.020, 0.0095)) * (1 - eh_orelha) * suave(0.022, 0.050, z) * (1 - perto((0.311, 0.004, 0.298), 0.019, 0.010))

    ossos = []

    def osso(nome, a, b, raio, pai=None):
        ossos.append({'nome': nome, 'a': V3(*a), 'b': V3(*b), 'raio': raio, 'pai': pai})

    osso('Root', (-0.150, 0, 0.240), (-0.085, 0, 0.250), 0.062)
    osso('Spine_0', (-0.085, 0, 0.250), (-0.005, 0, 0.245), 0.062, 'Root')
    osso('Spine_1', (-0.005, 0, 0.245), (0.085, 0, 0.240), 0.058, 'Spine_0')
    osso('Head_0', (0.095, 0, 0.246), (0.140, 0, 0.275), 0.052, 'Spine_1')
    osso('Head_1', (0.140, 0, 0.275), (0.180, 0, 0.303), 0.040, 'Head_0')
    osso('Head_2', (0.180, 0, 0.303), (0.290, 0, 0.302), 0.026, 'Head_1')
    osso('Tail_0', (-0.230, 0, 0.207), (-0.244, 0, 0.196), 0.007, 'Root')
    for pre, J, pai, r, ponta in (('0', U_TRAS, 'Root', (0.034, 0.018, 0.010, 0.007), 0.041), ('1', U_FRENTE, 'Spine_1', (0.026, 0.014, 0.009, 0.007), 0.022)):
        for nome, s in (('Left', 1), ('Right', -1)):
            Q = [j * [1, s, 1] for j in J] + [J[3] * [1, s, 1] + (ponta, 0, -0.006)]
            for k in range(4):
                osso(f'{pre}_{nome}_Limb_{k}', Q[k], Q[k + 1], r[k], f'{pre}_{nome}_Limb_{k - 1}' if k else pai)
    W = np.zeros((len(V), len(ossos)))
    for nome, s in (('Left', 1), ('Right', -1)):  # cada metade só ouve as pernas do seu lado
        m = lado == s
        W[m] = pesos(V[m], ossos, {o['nome'] for o in ossos if 'Limb' not in o['nome'] or nome in o['nome']}, forca=4)
    T = pesos(V, ossos, {o['nome'] for o in ossos if 'Limb' not in o['nome']}, forca=4)
    k = suave(0.165, 0.245, z)[:, None]
    W = W * (1 - k) + T * k
    k = suave(0.178, 0.200, x)[:, None]  # a cabeça é rígida: o focinho nunca dobra
    W = W * (1 - k) + rigido(len(V), ossos, 'Head_2') * k
    for _ in range(16):
        S, c = np.zeros_like(W), np.zeros(len(V))
        for a, b in ((0, 1), (1, 2), (2, 0)):
            np.add.at(S, F[:, a], W[F[:, b]]); np.add.at(c, F[:, a], 1)
        W = 0.4 * W + 0.6 * S / np.maximum(c, 1)[:, None]
    olhos = []
    for s in (1, -1):
        e, f = esfera(U_OLHO * [1, s, 1], 0.0078, 18, 12)
        olhos.append(peca(e, f, (0.012, 0.006, 0.004, 0), rigido(len(e), ossos, 'Head_2')))
    glb(f'{TMP}/bicho-cutia.glb', [('cutia', {}, peca(V, F, C, W)), ('olho', {'aspero': 0.06}, junta(olhos))], ossos)
    fecha('bicho-cutia', 0.055, 0.003)


# ---------------------------------------------------------------- paca (Cuniculus paca), medidas em metros
# 70 cm de corpo, 29 cm no ombro e pé de trás de 12 cm (GBIF: 50 a 77 cm, 27 a 31 cm, 113 a 130 mm). Barril pesado e mais
# alto atrás, pernas curtas e grossas, cabeça grande e rombuda de bochecha larga, orelha curta, rabo que quase não se vê.
# Quatro fileiras de manchas claras no flanco, as de baixo quase emendadas. Ver docs/14-marcha-dos-bichos.md.
P_TRAS = [V3(-0.178, 0.062, 0.240), V3(-0.108, 0.069, 0.152), V3(-0.205, 0.070, 0.074), V3(-0.158, 0.070, 0.016)]
P_FRENTE = [V3(0.128, 0.054, 0.200), V3(0.082, 0.068, 0.130), V3(0.106, 0.060, 0.046), V3(0.118, 0.060, 0.015)]
P_NARIZ = V3(0.3925, 0.0115, 0.2455)
P_OLHO = V3(0.3080, 0.0430, 0.2890)
P_BOCA = lambda x: 0.2160 + 0.14 * (0.392 - x)
P_LO, P_HI = V3(-0.36, 0, 0), V3(0.42, 0, 0.39)  # janela da pintura, vista de lado


def paca_pintura(w=2048, h=1024):
    """Cor vista de lado (x, z): dorso castanho-escuro, manchas creme em fileira, barriga e garganta claras."""
    x, z = np.meshgrid(P_LO[0] + (np.arange(w) + 0.5) / w * (P_HI[0] - P_LO[0]), P_HI[2] - (np.arange(h) + 0.5) / h * (P_HI[2] - P_LO[2]))
    rng = np.random.default_rng(7)
    nuvem = sum(gaussian_filter(rng.standard_normal((h, w)), s) * s for s in (9, 28)) * 1.1
    fina = gaussian_filter(rng.standard_normal((h, w)), (2, 5)); fina /= fina.std()
    C = np.tile([0.048, 0.0265, 0.0155], (h, w, 1))

    def poe(cor, k):
        C[...] += (np.array(cor) - C) * np.clip(k, 0, 1)[..., None]
    poe([0.082, 0.043, 0.022], suave(0.265, 0.175, z) * 0.8)
    poe([0.030, 0.016, 0.010], suave(0.300, 0.345, z) * suave(0.24, 0.12, x) * 0.7)
    barriga = suave(0.152, 0.124, z + 0.006 * nuvem) * suave(-0.215, -0.150, x) * suave(0.175, 0.125, x)
    poe([0.50, 0.37, 0.24], barriga * 0.9)
    poe([0.56, 0.44, 0.31], suave(0.224, 0.204, z + 0.22 * np.maximum(0, 0.285 - x) + 0.006 * nuvem) * suave(0.185, 0.262, x) * suave(0.392, 0.360, x) * (0.80 - 0.35 * suave(0.315, 0.345, x)))
    creme = np.zeros((h, w))
    linha = lambda q, k: 0.292 - 0.034 * k - 0.16 * (q + 0.07) ** 2 * (1 + 0.5 * k) - 0.05 * np.maximum(0, q - 0.05)
    for k, (a, b, passo, larg, alt) in enumerate(((-0.235, 0.090, 0.030, 0.0068, 0.0052), (-0.268, 0.140, 0.027, 0.0092, 0.0058), (-0.262, 0.150, 0.025, 0.0112, 0.0060), (-0.170, 0.128, 0.026, 0.0104, 0.0050))):
        q = a
        while q < b:
            # como no bicho de verdade: umas manchas viram traço, outras são pingos, há falhas, e a fileira ondula
            tipo = rng.random()
            f = 0.0 if tipo < 0.07 else 0.55 if tipo < 0.28 else 1.7 if tipo > 0.80 and q > -0.215 else 1.0
            c, l, t, tomba = q + rng.uniform(-0.004, 0.004), larg * f * rng.uniform(0.75, 1.25) + 1e-5, alt * (0.72 if f == 0.55 else 1) * rng.uniform(0.7, 1.3), rng.uniform(-0.6, 0.6)
            onda = 0.0040 * math.sin(c * (31 + 6 * k) + 1.9 * k) + 0.0019 * math.sin(c * (83 - 9 * k) + 4.1 * k)
            dx, dz = x - c, z - linha(c, k) - onda - rng.uniform(-0.0036, 0.0036)
            dz = dz - dx * (linha(c + 0.002, k) - linha(c - 0.002, k)) / 0.004 - dx * tomba * 0.5
            r = np.sqrt((dx / l) ** 2 + (dz / t) ** 2) + 0.20 * nuvem + 0.10 * fina
            creme = np.maximum(creme, suave(1.25, 0.62, r) * rng.uniform(0.62, 1) * (f > 0))
            q += passo * rng.uniform(0.68, 1.32) * (1.25 if f > 1.5 else 1)
    for _ in range(16):  # pingos soltos entre as fileiras
        c, k = rng.uniform(-0.25, 0.13), rng.uniform(0.4, 2.7)
        r = np.sqrt(((x - c) / rng.uniform(0.0028, 0.0050)) ** 2 + ((z - linha(c, k)) / rng.uniform(0.0024, 0.0036)) ** 2) + 0.20 * nuvem + 0.10 * fina
        creme = np.maximum(creme, suave(1.25, 0.62, r) * rng.uniform(0.45, 0.85))
    poe([0.52, 0.41, 0.285], creme * 0.94)
    pe = suave(0.115, 0.070, z) * np.maximum(suave(-0.09, -0.12, x), suave(0.055, 0.075, x) * suave(0.20, 0.17, x))
    poe([0.040, 0.022, 0.014], pe * 0.85)
    poe([0.070, 0.044, 0.031], suave(0.345, 0.385, x) * suave(0.205, 0.225, z) * 0.6)
    C *= (1 + 0.10 * nuvem)[..., None]
    s = np.clip(C, 0, 1)
    s = np.where(s <= 0.0031308, s * 12.92, 1.055 * s ** (1 / 2.4) - 0.055)
    arq = f'{TMP}/paca.png'
    Image.fromarray((s * 255 + 0.5).astype('uint8')).save(arq)
    if os.environ.get('PINTURA'):
        Image.fromarray((s * 255 + 0.5).astype('uint8')).save(os.environ['PINTURA'])
    return arq


def paca():
    u = V3(-0.30, 0.42, 0.86); u /= np.linalg.norm(u)
    n = V3(0.66, 0.70, -0.10); n -= u * (n @ u); n /= np.linalg.norm(n)
    w, base = np.cross(u, n), V3(0.252, 0.0345, 0.3080)

    def orelha(P):
        q = P - base
        a, b, c = q @ u, q @ w, q @ n
        fundo = c + 0.007 - 20 * b * b - 4.5 * (a - 0.018) ** 2
        disco = (np.sqrt((b / 0.0205) ** 2 + ((a - 0.0160) / 0.0250) ** 2) - 1) * 0.0205
        return -une(-disco, 0.0034 - np.abs(fundo) / np.sqrt(1 + (40 * b) ** 2 + (9 * (a - 0.018)) ** 2), 0.0028) - 0.0006

    def volume(P):
        P = P.copy()
        P[..., 1] = np.abs(P[..., 1])
        # barril: garupa larga e alta, lombo arqueado, peito que desce para o pescoço curto
        d = elipse(P, (-0.160, 0, 0.238), (0.148, 0.102, 0.120), 0.10)
        d = une(d, elipse(P, (-0.040, 0, 0.229), (0.165, 0.101, 0.116), -0.07), 0.06)
        d = une(d, elipse(P, (0.085, 0, 0.215), (0.135, 0.087, 0.106), -0.05), 0.06)
        d = une(d, capsula(P, (0.120, 0, 0.222), (0.236, 0, 0.256), 0.088, 0.069), 0.045)
        # cabeça: crânio largo, arco da bochecha saltado, cana alta, focinho quadrado
        d = une(d, elipse(P, (0.268, 0, 0.268), (0.066, 0.053, 0.058), -0.08), 0.025)
        d = une(d, elipse(P, (0.286, 0.036, 0.236), (0.055, 0.040, 0.043), -0.12), 0.016)
        d = une(d, elipse(P, (0.318, 0, 0.264), (0.058, 0.039, 0.045), -0.25), 0.020)
        d = une(d, caixa(P, (0.356, 0, 0.243), (0.037, 0.0250, 0.0285), 0.0205, -0.14), 0.018)
        d = une(d, elipse(P, (0.3785, 0.007, 0.234), (0.0180, 0.0190, 0.0230), -0.12), 0.013)
        d = une(d, elipse(P, (0.336, 0, 0.210), (0.044, 0.0240, 0.0150), -0.10), 0.013)
        # olho no fundo de uma órbita rasa, com a pálpebra em aro por toda a volta
        d = une(d, elipse(P, (P_OLHO[0] - 0.001, 0.0375, P_OLHO[2] + 0.001), (0.0165, 0.0095, 0.0135), -0.12), 0.008)
        q = P - (P_OLHO + (0, 0.0045, 0))
        d = une(d, np.sqrt((np.sqrt((q[..., 0] / 1.12) ** 2 + q[..., 2] ** 2) - 0.0102) ** 2 + q[..., 1] ** 2) - 0.0026, 0.0035)
        # o barril só leva uma sombra da coxa e do ombro: a perna é outro volume e corre por baixo da pele, sem esticá-la
        d = une(d, elipse(P, (-0.158, 0.060, 0.204), (0.096, 0.042, 0.080), -0.22), 0.050)
        d = une(d, elipse(P, (0.112, 0.050, 0.188), (0.056, 0.034, 0.066), 0.30), 0.035)
        d = une(d, orelha(P), 0.006)
        d = une(d, capsula(P, (-0.298, 0, 0.198), (-0.317, 0, 0.183), 0.0150, 0.0095), 0.016)
        d = np.maximum(d, -elipse(P, P_NARIZ, (0.0070, 0.0036, 0.0028), 0.5))
        d = d + 0.0034 * np.exp(-(P[..., 1] / 0.0021) ** 2) * suave(0.376, 0.386, P[..., 0]) * suave(0.248, 0.241, P[..., 2])
        d = d + 0.0048 * np.exp(-((P[..., 2] - P_BOCA(P[..., 0])) / 0.0028) ** 2) * suave(0.318, 0.340, P[..., 0])
        return d

    def pernas(P):
        P = P.copy()
        P[..., 1] = np.abs(P[..., 1])
        d = np.full(P.shape[:-1], 9.0)
        for J, r, fim, n_, musculo in ((P_TRAS, (0.046, 0.0330, 0.0225, 0.0150), 0.034, 3, ((-0.146, 0.066, 0.190), (0.078, 0.042, 0.066), -0.50)),
                                       (P_FRENTE, (0.034, 0.0215, 0.0165, 0.0130), 0.023, 4, ((0.108, 0.053, 0.172), (0.042, 0.032, 0.056), 0.45))):
            perna = une(elipse(P, *musculo), capsula(P, J[0], J[1], r[0] * 0.86, r[1]), 0.030)
            perna = une(perna, capsula(P, J[1], J[2], r[1], r[2]), 0.018)
            perna = une(perna, capsula(P, J[2], J[3], r[2] * 0.94, r[3]), 0.009)
            if n_ == 3:  # calcanhar, e o dedinho de fora que mal toca o chão
                perna = une(perna, np.linalg.norm(P - (J[2] + (-0.007, 0, 0.002)), axis=-1) - 0.0145, 0.010)
                perna = une(perna, capsula(P, J[3] + (-0.016, 0.012, 0.012), J[3] + (0.004, 0.0165, 0.002), 0.0050, 0.0034), 0.003)
            for k in range(n_):
                s = k - (n_ - 1) / 2
                a, c = s * (0.22 if n_ == 3 else 0.25), fim * (1 - 0.14 * abs(s) ** 1.5)
                ini = J[3] + (0.002, s * (0.0100 if n_ == 3 else 0.0082), -0.0040)
                perna = une(perna, capsula(P, ini, ini + (c * math.cos(a), c * math.sin(a), -0.0045), 0.0084, 0.0064), 0.0045)
                ponta = ini + (c * math.cos(a), c * math.sin(a), -0.0035)
                perna = une(perna, capsula(P, ponta, ponta + (0.0115, 0.0115 * math.tan(a), -0.0030), 0.0050, 0.0026), 0.0018)  # unha grossa, quase casco
            d = np.minimum(d, perna)
        return d

    V, F = do_volume(volume, (-0.340, -0.135, 0.080), (0.412, 0.135, 0.368), 0.0024)
    Vp, Fp = do_volume(pernas, (-0.340, -0.135, -0.004), (0.260, 0.135, 0.300), 0.0024)
    eh_perna = np.arange(len(V) + len(Vp)) >= len(V)
    V, F = np.concatenate((V, Vp)), np.concatenate((F, Fp + len(V)))
    V[:, 2] = np.maximum(V[:, 2], 0)
    N = normais(V, F)
    lado = np.where(V[:, 1] < 0, -1.0, 1.0)
    q, Nq = V.copy(), N.copy()
    q[:, 1] *= lado
    Nq[:, 1] *= lado
    x, z = q[:, 0], q[:, 2]
    perto = lambda c, r0, r1: suave(r0, r1, np.linalg.norm(q - np.array(c), axis=1))
    eh_orelha = suave(0.004, 0.0012, orelha(q)) * suave(0.312, 0.326, z)
    # a cor vem da pintura; aqui só o que ela não alcança: orelha, narina, olho e a sombra por baixo
    C = np.ones((len(V), 4))
    mistura(C, [0.45, 0.42, 0.42], perto(P_NARIZ, 0.0060, 0.0032))
    mistura(C, [0.45, 0.42, 0.40], perto(P_OLHO, 0.0165, 0.0110) * 0.8)
    mistura(C, [0.42, 0.36, 0.32], np.exp(-((z - P_BOCA(x)) / 0.0024) ** 2) * suave(0.330, 0.348, x) * 0.8)
    # as pernas escurecem para baixo; no alto têm a cor do flanco
    mistura(C, [0.34, 0.31, 0.32], eh_perna * suave(0.165, 0.085, z))
    unha = np.minimum(np.linalg.norm(q - (P_TRAS[3] + (0.044, 0, -0.010)), axis=1), np.linalg.norm(q - (P_FRENTE[3] + (0.034, 0, -0.010)), axis=1))
    mistura(C, [1.0, 0.95, 0.9], eh_perna * suave(0.020, 0.010, unha) * 0.35)
    C[:, :3] *= (0.72 + 0.28 * suave(-0.9, 0.2, N[:, 2]))[:, None]
    # pelo curto e duro, sem lã por baixo; raso na cabeça e nas pernas
    C[:, 3] = (1 - 0.72 * suave(0.205, 0.290, x)) * (1 - 0.45 * suave(0.325, 0.365, x)) * (1 - 0.80 * suave(0.150, 0.085, z))
    C[:, 3] *= (1 - perto(P_OLHO, 0.026, 0.0130)) * (1 - eh_orelha) * suave(0.028, 0.055, z) * (1 - perto((0.396, 0.006, 0.243), 0.026, 0.014))
    zt = np.where(eh_perna, 0.161, z)  # a perna é lisa: nem o creme da barriga nem as manchas, que são do flanco
    UV = np.stack(((x - P_LO[0]) / (P_HI[0] - P_LO[0]), 1 - (zt - P_LO[2]) / (P_HI[2] - P_LO[2])), -1)

    ossos = []

    def osso(nome, a, b, raio, pai=None):
        ossos.append({'nome': nome, 'a': V3(*a), 'b': V3(*b), 'raio': raio, 'pai': pai})

    osso('Root', (-0.180, 0, 0.245), (-0.090, 0, 0.245), 0.090)
    osso('Spine_0', (-0.090, 0, 0.245), (0.010, 0, 0.238), 0.092, 'Root')
    osso('Spine_1', (0.010, 0, 0.238), (0.125, 0, 0.230), 0.085, 'Spine_0')
    osso('Head_0', (0.135, 0, 0.232), (0.185, 0, 0.246), 0.074, 'Spine_1')
    osso('Head_1', (0.185, 0, 0.246), (0.232, 0, 0.262), 0.062, 'Head_0')
    osso('Head_2', (0.232, 0, 0.262), (0.375, 0, 0.250), 0.044, 'Head_1')
    osso('Tail_0', (-0.306, 0, 0.195), (-0.319, 0, 0.185), 0.007, 'Root')
    for pre, J, pai, r, ponta in (('0', P_TRAS, 'Root', (0.050, 0.028, 0.016, 0.011), 0.034), ('1', P_FRENTE, 'Spine_1', (0.036, 0.022, 0.014, 0.011), 0.023)):
        for nome, s in (('Left', 1), ('Right', -1)):
            Q = [j * [1, s, 1] for j in J] + [J[3] * [1, s, 1] + (ponta, 0, -0.007)]
            for k in range(4):
                osso(f'{pre}_{nome}_Limb_{k}', Q[k], Q[k + 1], r[k], f'{pre}_{nome}_Limb_{k - 1}' if k else pai)
    # barril: só ossos do tronco. Perna: só os da perna dela, mais um resto de tronco no alto da coxa e do ombro, que fica enterrado
    tronco = {o['nome'] for o in ossos if 'Limb' not in o['nome']}
    W = pesos(V, ossos, tronco, forca=4)
    k = suave(0.222, 0.252, x)[:, None] * ~eh_perna[:, None]
    W = W * (1 - k) + rigido(len(V), ossos, 'Head_2') * k
    for pre in ('0', '1'):
        for nome, s in (('Left', 1), ('Right', -1)):
            m = eh_perna & (lado == s) & ((x < 0) if pre == '0' else (x >= 0))
            Wp = pesos(V[m], ossos, {o['nome'] for o in ossos if o['nome'].startswith(f'{pre}_{nome}')}, forca=4)
            Wt = rigido(m.sum(), ossos, 'Root' if pre == '0' else 'Spine_1')
            k = (suave(0.150, 0.225, z[m]) if pre == '0' else suave(0.135, 0.195, z[m]))[:, None] * 0.95
            W[m] = Wp * (1 - k) + Wt * k
    A = coo_matrix((np.ones(len(F) * 6), (F[:, [0, 1, 1, 2, 2, 0]].ravel(), F[:, [1, 0, 2, 1, 0, 2]].ravel())), shape=(len(V),) * 2).tocsr()
    A.data[:] = 1
    grau = np.asarray(A.sum(1)).ravel()[:, None]
    forte = 0.6 * np.where(eh_perna, suave(0.085, 0.140, z), 1)[:, None]  # muito no corpo e pouco nos pés, onde os ossos são curtos
    for i in range(40):
        f = 0.6 if i < 14 else forte
        W = (1 - f) * W + f * (A @ W) / np.maximum(grau, 1)
    olhos = []
    for s in (1, -1):
        e, f = esfera((P_OLHO + (0, -0.0012, 0)) * [1, s, 1], 0.0104, 18, 12)
        olhos.append(peca(e, f, (0.012, 0.006, 0.004, 0), rigido(len(e), ossos, 'Head_2')))
        # bigode: fitas finas para trás e para baixo, com frente e verso
        for i in range(12):
            u, v_ = (i % 4) / 3, (i // 4) / 2
            a = V3(0.366 - 0.017 * u, 0.0235 + 0.003 * u, 0.246 - 0.013 * v_)
            comp, sobe = 0.052 + 0.030 * u - 0.008 * v_, 0.42 - 0.62 * v_ + 0.10 * math.sin(i * 2.4)
            t = np.linspace(0, 1, 6)[:, None]
            m = a + t * comp * V3(-0.30 - 0.35 * u, 0.80, sobe) + t ** 2 * comp * V3(-0.34, -0.10, -0.26)
            larg = 0.0009 * (1 - 0.8 * t) * V3(0, 0, 1)
            for giro in (1, -1):
                e = np.concatenate((m + larg, m - larg)) + V3(0.00006 * giro, 0, 0)
                f = np.array([[k, k + 6, k + 1] if j else [k + 1, k + 6, k + 7] for k in range(5) for j in (0, 1)])
                olhos.append(peca(e * [1, s, 1], f if giro > 0 else f[:, ::-1], (0.10, 0.085, 0.07, 0), rigido(len(e), ossos, 'Head_2')))
    glb(f'{TMP}/bicho-paca.glb', [('paca', {'imagem': True, 'cores': True}, peca(V, F, C, W, UV)), ('olho', {'aspero': 0.16}, junta(olhos))], ossos, paca_pintura())
    fecha('bicho-paca', 0.066, 0.003, beira=True)


# ---------------------------------------------------------------- aranha-caranguejeira (Avicularia, de pontas rosadas)
def aranha():
    ossos = [{'nome': 'Corpo', 'a': V3(0, 0, 15), 'b': V3(8, 0, 15), 'raio': 8},
             {'nome': 'Abdome', 'a': V3(-7, 0, 15.5), 'b': V3(-22, 0, 18), 'raio': 9, 'pai': 'Corpo'},
             {'nome': 'Quel_Esq', 'a': V3(12, 3, 15.5), 'b': V3(17, 3, 11), 'raio': 3, 'pai': 'Corpo'},
             {'nome': 'Quel_Dir', 'a': V3(12, -3, 15.5), 'b': V3(17, -3, 11), 'raio': 3, 'pai': 'Corpo'}]

    def corpo(P):
        P = P.copy()
        y = P[..., 1] = np.abs(P[..., 1])
        d = elipse(P, (3, 0, 15.2), (11, 9, 4.6))
        d = une(d, elipse(P, (9.5, 0, 16.4), (5.0, 5.2, 4.2)), 2.5)  # cabeça mais alta
        # sulcos do meio para as patas, e a covinha no centro
        ang = np.arctan2(y, P[..., 0] - 2)
        r = np.hypot(y, P[..., 0] - 2)
        d = d + 0.45 * np.exp(-(((ang * 2.05) % 1 - 0.5) / 0.13) ** 2) * suave(1.5, 4, r) * suave(9, 7, r)
        d = d + 0.8 * np.exp(-((r / 1.3) ** 2))
        d = une(d, elipse(P, (11.4, 0, 19.6), (1.7, 2.1, 1.2)), 0.8)  # calombo dos olhos
        d = une(d, capsula(P, (-6, 0, 15), (-9, 0, 15.5), 2.0, 2.2), 1.2)  # cintura
        d = une(d, elipse(P, (-19.5, 0, 17.5), (13, 10, 9.4), 0.10), 1.5)
        for s in (1,):  # fiandeiras
            d = une(d, capsula(P, (-31, 1.8 * s, 15.5), (-36, 2.8 * s, 16.5), 1.3, 0.7), 0.8)
        return d

    V, F = do_volume(corpo, (-39, -12, 7), (17, 12, 29), 0.42)
    V = V.copy()
    W = pesos(V, ossos, {'Corpo', 'Abdome'}, F, alisa=2)
    abd = suave(-6, -10, V[:, 0])
    W = np.zeros_like(W); W[:, 1] = abd; W[:, 0] = 1 - abd
    C = np.tile([0.050, 0.036, 0.030, 0.35], (len(V), 1))
    mistura(C, [0.115, 0.072, 0.048], suave(5, 9.5, np.hypot(V[:, 0] - 3, V[:, 1])) * (1 - abd))  # orla mais clara
    mistura(C, [0.040, 0.026, 0.022], abd)
    mistura(C, [0.150, 0.066, 0.036], abd * suave(24, 14, V[:, 2]) * suave(-14, -30, V[:, 0]) * 0.8)
    C[:, 3] = 0.30 + 0.70 * abd
    C[np.linalg.norm(V - [11.4, 0, 20], axis=1) < 2.4, 3] = 0
    pecas = [peca(V, F, C, W)]

    # quelíceras peludas com presa curva
    def quel(P):
        d = elipse(P, (15.0, 3.0, 14.2), (4.4, 2.7, 3.5), 0.35)
        return une(d, elipse(P, (17.0, 3.0, 11.8), (2.6, 2.3, 2.8)), 1.2)

    V, F = do_volume(quel, (9, -0.2, 7), (21, 7, 19), 0.42)
    C = np.tile([0.070, 0.044, 0.034, 0.55], (len(V), 1))
    mistura(C, [0.24, 0.075, 0.035], suave(12, 9.6, V[:, 2]))
    lado = [peca(V, F, C, rigido(len(V), ossos, 'Quel_Esq'))]
    t = np.linspace(0, 1, 7)
    V, F, _ = tubo(np.stack((18.2 - 2.2 * t ** 2, 3.0 - 0.6 * t, 10.2 - 5.4 * t), -1), 0.85 * (1 - t) + 0.06, 7)
    lado.append(peca(V, F, (0.012, 0.008, 0.008, 0), rigido(len(V), ossos, 'Quel_Esq')))
    pecas_osso = lado

    # patas: raiz, direção no plano (graus a partir da frente), comprimentos e apoio
    patas = [('P0', (10.0, 4.6, 14.2), 24, (9.5, 9, 7), 1.55, 17.5),  # palpo
             ('P1', (8.0, 6.6, 14.0), 38, (15.5, 17, 15.5), 2.2, 33),
             ('P2', (4.2, 7.8, 13.8), 72, (14.5, 15.5, 14.5), 2.1, 30),
             ('P3', (-0.2, 7.8, 13.8), 108, (13.5, 14.5, 14.5), 2.1, 29),
             ('P4', (-4.2, 6.4, 14.0), 146, (15.5, 17.5, 17.5), 2.2, 35)]
    esq = []
    for nome, r0, graus, L, raio, alcance in patas:
        a = math.radians(graus)
        fora, r0 = V3(math.cos(a), math.sin(a), 0), V3(*r0)
        # joelho e tornozelo para o pé cair no apoio
        pe = r0 + fora * alcance
        pe[2] = 0.7
        u, w = alcance, pe[2] - r0[2]
        # último trecho quase em pé; os dois primeiros fecham o triângulo
        ult = V3(math.sin(0.42), -math.cos(0.42), 0) * L[2]
        tx, tz = u - ult[0], w - ult[1]
        D = min(math.hypot(tx, tz), (L[0] + L[1]) * 0.995)
        b = math.atan2(tz, tx) + math.acos((L[0] ** 2 + D * D - L[1] ** 2) / (2 * L[0] * D))
        p1 = r0 + fora * L[0] * math.cos(b) + V3(0, 0, L[0] * math.sin(b))
        p2 = r0 + fora * tx + V3(0, 0, tz)
        for k, (p, q) in enumerate(((r0, p1), (p1, p2), (p2, pe))):
            esq.append({'nome': f'{nome}_Esq_{k}', 'a': p, 'b': q, 'raio': raio, 'pai': f'{nome}_Esq_{k - 1}' if k else 'Corpo'})
    dir_ = [{**o, 'nome': o['nome'].replace('Esq', 'Dir'), 'a': o['a'] * [1, -1, 1], 'b': o['b'] * [1, -1, 1], 'pai': o['pai'].replace('Esq', 'Dir')} for o in esq]
    ossos += esq + dir_
    amplia = lambda p: {**p, 'W': np.concatenate((p['W'], np.zeros((len(p['V']), len(ossos) - p['W'].shape[1]))), 1)}
    pecas, lado = [amplia(p) for p in pecas], [amplia(p) for p in pecas_osso]
    nomes = [o['nome'] for o in ossos]
    for nome, r0, graus, L, raio, _ in patas:
        S = [next(o for o in esq if o['nome'] == f'{nome}_Esq_{k}') for k in range(3)]
        cen = [V3(2, 0, 14.2) * 0.35 + S[0]['a'] * 0.65, S[0]['a'], S[1]['a'], S[2]['a'], S[2]['b']]
        # pontos ao longo da pata; em cada junta a perna afina e volta a engrossar
        pts, rs, dono, tom = [], [], [], []
        for k in range(4):
            n = 3 if k == 0 else 9
            for j in range(n):
                t = j / n
                f = [1.05, 1.0, 0.92, 0.66][k] * raio
                gomo = 0.80 + 0.26 * math.sin(math.pi * min(1, t * 1.12)) ** 0.6 if k else 1
                if k == 2:  # joelheira curta, depois a tíbia
                    gomo *= 0.86 if 0.24 < t < 0.36 else 1
                if k == 3:  # a ponta alarga: almofada do pé
                    gomo *= 1 - 0.22 * t + (0.34 if t > 0.62 else 0)
                pts.append(cen[k] * (1 - t) + cen[k + 1] * t)
                rs.append(f * gomo)
                dono.append((k - 1, t))
                tom.append((k, t))
        pts.append(cen[4]); rs.append(raio * 0.40); dono.append((2, 1)); tom.append((3, 1))
        V, F, _ = tubo(pts, rs, 9)
        # vértices por anel: 9; tampas no fim
        anel = np.minimum(np.arange(len(V)) // 9, len(pts) - 1)
        anel[-2], anel[-1] = 0, len(pts) - 1
        W, C = np.zeros((len(V), len(ossos))), np.tile([0.052, 0.036, 0.030, 0.85], (len(V), 1))
        for i, an in enumerate(anel):
            k, t = dono[an]
            if k < 0:
                W[i, 0] = 1
                continue
            j = nomes.index(f'{nome}_Esq_{k}')
            dobra = max(0, 1 - t / 0.12) * 0.5
            W[i, j] = 1 - dobra
            W[i, 0 if k == 0 else j - 1] += dobra
            seg, u = tom[an]
            if seg == 3 and u > 0.62:
                C[i] = [0.46, 0.17, 0.125, 0.45]  # ponta rosada
            elif u < 0.09 or (seg == 2 and 0.25 < u < 0.36):
                C[i] = [0.20, 0.125, 0.085, 0.5]  # anel claro nas juntas
            else:
                C[i, :3] = np.array([0.055, 0.038, 0.032]) * (1.25 if seg == 2 else 1)
        lado.append(peca(V, F, C, W))
    troca = pares(ossos, 'Esq', 'Dir')
    olhos = []
    for ex, ey, ez, er in ((12.6, 0.75, 20.3, 0.55), (12.2, 1.75, 19.9, 0.42), (10.9, 1.7, 20.3, 0.38), (11.2, 1.0, 20.7, 0.34)):
        for s in (1, -1):
            e, f = esfera((ex, ey * s, ez), er, 8, 6)
            olhos.append(peca(e, f, (0.006, 0.005, 0.006, 0), rigido(len(e), ossos, 'Corpo')))
    for p in pecas + lado:
        p['C'][:, :3] *= 0.42
    glb(f'{TMP}/bicho-aranha.glb', [('aranha', {'aspero': 0.7}, junta(pecas + lado + [espelha(p, troca) for p in lado])), ('olho', {'aspero': 0.06}, junta(olhos))], ossos)
    fecha('bicho-aranha', 0.45)


# ---------------------------------------------------------------- morcego de folha no nariz (Vampyrum)
def morcego():
    # asa esquerda aberta, plana: o código dobra e bate
    A = {'ombro': V3(4, 3.2, 1.5), 'cotovelo': V3(-4.5, 14, 1.0), 'punho': V3(8.5, 29, 1.6),
         'd2': V3(8.0, 38, 1.6), 'd3m': V3(5.0, 43, 1.4), 'd3': V3(-5.5, 58, 0.8), 'd4m': V3(-1.5, 38.5, 1.2), 'd4': V3(-16.5, 45, 0.5),
         'd5m': V3(-4.5, 31.5, 1.1), 'd5': V3(-19.5, 31, 0.4), 'pe': V3(-16.5, 5.2, -0.6), 'quadril': V3(-9, 2.6, 0)}
    ossos = [{'nome': 'Corpo', 'a': V3(-2, 0, 0), 'b': V3(4, 0, 0.5), 'raio': 5},
             {'nome': 'Cabeca', 'a': V3(7, 0, 2), 'b': V3(13, 0, 3), 'raio': 3.6, 'pai': 'Corpo'}]
    seg = [('Umero', 'ombro', 'cotovelo', 'Corpo'), ('Antebraco', 'cotovelo', 'punho', 'Umero'), ('D3a', 'punho', 'd3m', 'Antebraco'), ('D3b', 'd3m', 'd3', 'D3a'),
           ('D4a', 'punho', 'd4m', 'Antebraco'), ('D4b', 'd4m', 'd4', 'D4a'), ('D5a', 'punho', 'd5m', 'Antebraco'), ('D5b', 'd5m', 'd5', 'D5a'), ('Perna', 'quadril', 'pe', 'Corpo')]
    for lado, s in (('Esq', 1), ('Dir', -1)):
        for n, a, b, pai in seg:
            ossos.append({'nome': f'{n}_{lado}', 'a': A[a] * [1, s, 1], 'b': A[b] * [1, s, 1], 'raio': 0.5, 'pai': pai if pai == 'Corpo' else f'{pai}_{lado}'})
    nomes = [o['nome'] for o in ossos]
    ix = lambda n: nomes.index(n if n in nomes else n + '_Esq')

    def corpo(P):
        P = P.copy()
        P[..., 1] = np.abs(P[..., 1])
        d = elipse(P, (1.5, 0, 0), (7.5, 4.6, 4.5))
        d = une(d, elipse(P, (-5.5, 0, -0.3), (6.0, 3.5, 3.3)), 2)
        d = une(d, elipse(P, (9.8, 0, 2.4), (4.0, 3.3, 3.2)), 1.6)
        d = une(d, elipse(P, (13.2, 0, 1.4), (2.7, 1.45, 1.35), -0.1), 0.9)  # focinho
        d = une(d, elipse(P, (12.7, 0, 0.2), (2.2, 1.05, 0.65)), 0.3)  # queixo
        return d

    V, F = do_volume(corpo, (-13, -6, -6), (18, 6, 8), 0.27)
    k = suave(5.5, 8.5, V[:, 0])
    W = np.zeros((len(V), len(ossos)))
    W[:, 1], W[:, 0] = k, 1 - k
    C = np.tile([0.150, 0.080, 0.043, 1.0], (len(V), 1))
    mistura(C, [0.230, 0.140, 0.085], suave(0.5, -3.5, V[:, 2]) * 0.8)
    foc = suave(12.4, 14.0, V[:, 0])
    mistura(C, [0.120, 0.066, 0.050], foc)
    C[:, 3] = 1 - 0.95 * suave(11.3, 13.2, V[:, 0])
    corpo_p = [peca(V, F, C, W)]

    def orelha(P):  # concha alta e redonda, com trago
        d = elipse(P, (8.8, 2.9, 7.6), (1.5, 1.9, 4.0), 0.18)
        d = np.maximum(d, -elipse(P, (9.75, 3.05, 7.7), (1.45, 1.5, 3.5), 0.18))
        return np.minimum(d, capsula(P, (9.5, 2.6, 5.0), (10.3, 2.7, 7.0), 0.45, 0.12))

    V, F = do_volume(orelha, (6, 0.2, 3), (12, 6, 13), 0.23)
    C = np.tile([0.135, 0.070, 0.055, 0.12], (len(V), 1))
    cab = [peca(V, F, C, rigido(len(V), ossos, 'Cabeca'))]
    # folha do nariz: lança fina em pé
    folha = lambda P: np.maximum(elipse(P, (15.1, 0, 2.9), (0.34, 0.85, 1.9), -0.25), -(P[..., 2] - 1.4))
    V, F = do_volume(folha, (13, -2, 1), (18, 2, 8), 0.2)
    meio = [peca(V, F, (0.17, 0.085, 0.07, 0), rigido(len(V), ossos, 'Cabeca'))]
    # dedos, braço, perna e pé
    esq = []

    def ossinho(linha, r0, r1, donos, cor=(0.105, 0.060, 0.048, 0), n=6):
        p = np.array(linha)
        V, F, u = tubo(p, np.linspace(r0, r1, len(p)), n)
        W = np.zeros((len(V), len(ossos)))
        d = u * (len(donos) - 1) if len(donos) > 1 else u * 0
        for i, x in enumerate(d):
            a = min(int(x), len(donos) - 1); b = min(a + 1, len(donos) - 1)
            W[i, ix(donos[a])] += 1 - (x - a); W[i, ix(donos[b])] += x - a
        esq.append(peca(V, F, cor, W))

    linha = lambda a, b, n: [A[a] * (1 - t) + A[b] * t for t in np.linspace(0, 1, n)]
    ossinho(linha('ombro', 'cotovelo', 5), 1.6, 0.9, ['Umero'], (0.14, 0.076, 0.044, 0.55))
    ossinho(linha('cotovelo', 'punho', 6), 1.05, 0.62, ['Antebraco'], (0.12, 0.066, 0.05, 0.1))
    for d, m in (('d3', 'D3'), ('d4', 'D4'), ('d5', 'D5')):
        ossinho(linha('punho', d + 'm', 4), 0.5, 0.36, [m + 'a'])
        ossinho(linha(d + 'm', d, 5), 0.36, 0.14, [m + 'b'])
    ossinho([A['punho'], A['punho'] + (2.6, 0.6, 0.4), A['punho'] + (4.2, 0.4, -0.7)], 0.5, 0.14, ['Antebraco'])  # polegar
    ossinho(linha('quadril', 'pe', 5), 1.0, 0.5, ['Perna'])
    for j in range(5):
        a = (j - 2) * 0.22
        ossinho([A['pe'], A['pe'] + (-2.0 * math.cos(a), 2.0 * math.sin(a), -0.2), A['pe'] + (-3.2 * math.cos(a), 3.2 * math.sin(a), -1.1)], 0.3, 0.08, ['Perna'])

    # membrana: superfícies entre duas linhas de ossos, com a borda de trás recuada em arco
    memb = []

    def pele(la, da, lb, db, nu=12, nv=8, arco=0.0, uv0=0.0):
        """la, lb = pontos das duas bordas; da, db = osso de cada ponto (peso misto entre as bordas)."""
        def amostra(l, d, t):
            x = t * (len(l) - 1); i = min(int(x), len(l) - 2); f = x - i
            w = np.zeros(len(ossos)); w[ix(d[i])] += 1 - f; w[ix(d[i + 1])] += f
            return l[i] * (1 - f) + l[i + 1] * f, w
        V, W, UV = [], [], []
        for i in range(nu + 1):
            for j in range(nv + 1):
                t, s = i / nu, j / nv
                t2 = t * (1 - arco * 4 * s * (1 - s) * t)  # quanto mais perto da borda de trás, mais recua
                (p, wp), (q, wq) = amostra(la, da, t2), amostra(lb, db, t2)
                V.append(p * (1 - s) + q * s + V3(0, 0, 0.5 * math.sin(math.pi * s) * t)); W.append(wp * (1 - s) + wq * s); UV.append((uv0 + s, t))
        F = []
        for i in range(nu):
            for j in range(nv):
                a = i * (nv + 1) + j; b = a + nv + 1
                F += [(a, b, b + 1), (a, b + 1, a + 1)]
        V, F = np.array(V), np.array(F)
        if normais(V, F)[:, 2].mean() < 0:
            F = F[:, ::-1]
        # veias: linhas escuras ramificadas; perto dos ossos a pele é mais grossa e escura
        UV = np.array(UV)
        s = UV[:, 0] - uv0
        C = np.tile([0.135, 0.070, 0.052, 0.0], (len(V), 1))
        mistura(C, [0.070, 0.038, 0.032], np.maximum(suave(0.16, 0, s), suave(0.84, 1, s)) * 0.8)
        memb.append(peca(V, F, C, np.array(W), UV))

    P = A
    pele([P['punho'], P['d3m'], P['d3']], ['D3a', 'D3b', 'D3b'], [P['punho'], P['d4m'], P['d4']], ['D4a', 'D4b', 'D4b'], arco=0.20)
    pele([P['punho'], P['d4m'], P['d4']], ['D4a', 'D4b', 'D4b'], [P['punho'], P['d5m'], P['d5']], ['D5a', 'D5b', 'D5b'], arco=0.17, uv0=1)
    # do quinto dedo ao flanco: a borda de cima é o antebraço e o braço
    flanco, tornozelo = V3(-3, 4.0, 0.2), P['pe']
    pele([P['punho'], P['cotovelo'], P['ombro'], ], ['Antebraco', 'Umero', 'Corpo'],
         [P['d5'], P['d5'] * 0.52 + tornozelo * 0.48 + V3(4.2, 0, 0), tornozelo], ['D5b', 'Antebraco', 'Perna'], nu=16, nv=12, uv0=2)
    pele([P['ombro'], flanco, P['quadril']], ['Corpo', 'Corpo', 'Corpo'], [P['ombro'], P['ombro'] * 0.5 + tornozelo * 0.5 + V3(0, 1.0, 0), tornozelo], ['Corpo', 'Corpo', 'Perna'], nu=8, nv=4, uv0=3)
    pele([P['punho'], P['cotovelo']], ['Antebraco', 'Antebraco'], [P['punho'] + V3(1.5, -1, 0), P['ombro'] + V3(4, 0.2, 0.4)], ['Antebraco', 'Corpo'], nu=10, nv=5, uv0=4)  # à frente do braço
    # entre as pernas
    rabo = [V3(-9, 0, -0.4), V3(-13.5, 0, -0.6)]
    pele([P['quadril'], P['pe']], ['Corpo', 'Perna'], rabo, ['Corpo', 'Corpo'], nu=5, nv=4, uv0=5)
    troca = pares(ossos, 'Esq', 'Dir')
    dobra = lambda L: junta(L + [espelha(p, troca) for p in L])
    for p in corpo_p + meio + cab + esq + memb:
        p['C'][:, :3] *= 0.6
    olhos = []
    for s in (1, -1):
        e, f = esfera((12.0, 2.15 * s, 3.1), 0.55, 10, 7)
        olhos.append(peca(e, f, (0.01, 0.006, 0.005, 0), rigido(len(e), ossos, 'Cabeca')))
    glb(f'{TMP}/bicho-morcego.glb', [('morcego', {'aspero': 0.8}, junta(corpo_p + meio + [dobra(cab + esq)])),
                                     ('asa', {'aspero': 0.55, 'dupla': True}, dobra(memb)), ('olho', {'aspero': 0.06}, junta(olhos))], ossos)
    fecha('bicho-morcego', 0.4)


# ---------------------------------------------------------------- pirarucu
def pirarucu():
    """Corpo por seções (comprimento 2,5, frente +X), textura pintada com as escamas de borda vermelha."""
    n, X = 28, np.array([1.25, 1.235, 1.20, 1.12, 1.0, 0.85, 0.65, 0.4, 0.1, -0.2, -0.5, -0.75, -0.95, -1.08, -1.14])
    H = np.interp(X, [-1.14, -0.95, -0.5, 0.1, 0.65, 0.85, 1.0, 1.12, 1.2, 1.25], [0.052, 0.085, 0.160, 0.205, 0.200, 0.175, 0.135, 0.095, 0.060, 0.022])
    L = np.interp(X, [-1.14, -0.95, -0.5, 0.1, 0.65, 0.85, 1.0, 1.12, 1.2, 1.25], [0.018, 0.045, 0.110, 0.165, 0.180, 0.168, 0.140, 0.110, 0.078, 0.030])
    cz = np.interp(X, [-1.14, 0.5, 0.85, 1.25], [0.0, 0.0, 0.0, 0.055])  # boca virada para cima
    V, UV, F = [], [], []
    for i in range(len(X)):
        for k in range(n + 1):
            w = 2 * math.pi * k / n
            V.append((X[i], L[i] * np.sign(math.sin(w)) * abs(math.sin(w)) ** 0.9, cz[i] + H[i] * np.sign(math.cos(w)) * abs(math.cos(w)) ** 0.9))
            UV.append(((X[i] + 1.25) / 2.5, 0.5 + 0.5 * abs(1 - 2 * k / n) * 0.98 - 0.0))
    for i in range(len(X) - 1):
        for k in range(n):
            a = i * (n + 1) + k; b = a + n + 1
            F += [(a, b, b + 1), (a, b + 1, a + 1)]
    V, UV, F = np.array(V), np.array(UV), np.array(F)
    if (normais(V, F) * (V * [0, 1, 1])).sum() < 0:
        F = F[:, ::-1]
    # v: 1 no dorso e na barriga some a costura; guarda a altura (0 barriga, 1 dorso) na metade de cima da textura
    alt = (V[:, 2] - np.interp(V[:, 0], X[::-1], cz[::-1])) / np.interp(V[:, 0], X[::-1], H[::-1])
    UV[:, 1] = 0.5 - 0.5 * np.arcsin(np.clip(alt, -1, 1)) / (math.pi / 2) * 0.96
    pecas = [peca(V, F, (1, 1, 1, 1), np.zeros((len(V), 1)), UV * [1, 0.75])]

    def barbatana(contorno_base, contorno_ponta, uv_t, y=0.0, vira=0.0):
        """Lâmina entre a base (no corpo) e a ponta; textura de raios na faixa de baixo."""
        a, b = np.array(contorno_base, float), np.array(contorno_ponta, float)
        m = 5
        V, UV = [], []
        for i in range(len(a)):
            for j in range(m):
                t = j / (m - 1)
                p = a[i] * (1 - t) + b[i] * t
                V.append((p[0], y + vira * t, p[1])); UV.append((i / (len(a) - 1), 0.78 + 0.2 * t))
        F = []
        for i in range(len(a) - 1):
            for j in range(m - 1):
                q = i * m + j
                F += [(q, q + 1, q + m + 1), (q, q + m + 1, q + m)]
        V, F, UV = np.array(V), np.array(F), np.array(UV)
        # dois lados com uma pequena espessura: serve no material comum, sem face dupla
        e = V3(0, 0.004, 0)
        F2 = F if normais(V, F)[:, 1].mean() > 0 else F[:, ::-1]
        for s, f in ((1, F2), (-1, F2[:, ::-1])):
            pecas.append(peca(V + e * s, f, (1, 1, 1, 1), np.zeros((len(V), 1)), UV))

    xs = np.linspace(-0.42, -1.05, 9)
    alto = np.interp(xs, X[::-1], H[::-1])
    arco = np.sin(np.linspace(0.35, 2.75, 9)) * 0.10
    barbatana(np.stack((xs, alto * 0.9), -1), np.stack((xs - 0.05, alto + arco), -1), 0)
    barbatana(np.stack((xs, -alto * 0.9), -1), np.stack((xs - 0.05, -alto - arco), -1), 0)
    g = np.linspace(-1.35, 1.35, 9)
    barbatana(np.stack((np.full(9, -1.10), 0.045 * np.sin(g)), -1), np.stack((-1.10 - 0.15 * np.cos(g * 0.85), 0.125 * np.sin(g)), -1), 0)
    for s in (1, -1):
        barbatana([(0.74, -0.13), (0.70, -0.14), (0.66, -0.145)], [(0.60, -0.17), (0.50, -0.20), (0.47, -0.24)], 0, y=0.12 * s, vira=0.13 * s)
        barbatana([(-0.20, -0.15), (-0.24, -0.15), (-0.28, -0.148)], [(-0.31, -0.21), (-0.37, -0.23), (-0.40, -0.21)], 0, y=0.05 * s, vira=0.05 * s)
    # textura 1024 x 512: corpo em cima (75%), nadadeiras embaixo
    larg, altu = 1024, 512
    u, v = np.meshgrid((np.arange(larg) + 0.5) / larg, (np.arange(altu) + 0.5) / altu)
    x, h = u * 2.5 - 1.25, 1 - 2 * v / 0.75  # h: 1 dorso, -1 barriga
    rs = np.random.default_rng(4)
    ruido = gaussian_filter(rs.standard_normal((altu, larg)), 9); ruido /= ruido.std()
    fila = 0.052
    j = np.floor(v / 0.75 / fila)
    fx = (x / 0.088 + 0.5 * (j % 2)) % 1 - 0.5
    fy = (v / 0.75 / fila) % 1 - 0.5
    r = np.hypot((fx - 0.42) * 0.95, fy * 1.0)  # cada escama é um leque com a borda para trás
    borda = suave(0.52, 0.66, r) * suave(1.0, 0.86, r)
    corpo_c = np.stack([np.interp(h, [-1, -0.3, 0.3, 1], c) for c in ((0.62, 0.42, 0.24, 0.105), (0.52, 0.38, 0.24, 0.105), (0.42, 0.29, 0.17, 0.075))], -1)
    corpo_c *= (1 + 0.07 * ruido)[..., None]
    corpo_c *= (1 - 0.35 * borda)[..., None]
    verm = (suave(0.55, -0.75, x) * 0.95 * borda * suave(-1.05, -0.5, h))[..., None]
    corpo_c = corpo_c * (1 - verm) + np.array([0.62, 0.10, 0.07]) * verm
    fundo = suave(-0.55, -1.0, x)[..., None] * 0.35
    corpo_c = corpo_c * (1 - fundo) + np.array([0.50, 0.12, 0.08]) * fundo
    cabeca = suave(0.74, 0.80, x)[..., None]  # placas lisas e escuras
    osso = np.stack([np.interp(h, [-1, 0, 1], c) for c in ((0.42, 0.23, 0.13), (0.38, 0.23, 0.14), (0.30, 0.17, 0.10))], -1) * (1 + 0.16 * ruido)[..., None]
    corpo_c = corpo_c * (1 - cabeca) + osso * cabeca
    op = np.exp(-((x - (0.765 + 0.05 * h ** 2)) / 0.010) ** 2)[..., None]  # opérculo
    corpo_c *= 1 - 0.55 * op
    boca = np.exp(-((h - (0.05 + (x - 1.05) * 1.6)) / 0.05) ** 2) * suave(1.03, 1.06, x)
    corpo_c *= (1 - 0.6 * boca)[..., None]
    ol = np.hypot(x - 1.045, (h - 0.42) * 0.115)
    corpo_c = np.where((ol < 0.021)[..., None], np.array([0.55, 0.42, 0.16]), corpo_c)
    corpo_c = np.where((ol < 0.012)[..., None], 0.02, corpo_c)
    raio = 0.75 + 0.25 * np.sin(u * 90 + ruido * 0.4)
    nad = np.array([0.30, 0.13, 0.09]) * raio[..., None] * (1 + 0.1 * ruido)[..., None]
    img = np.where((v > 0.765)[..., None], nad, corpo_c)
    Image.fromarray((np.clip(img, 0, 1) * 255).astype('uint8')).save(f'{TMP}/pirarucu.png')
    # relevo: cada escama é uma telha que levanta na borda de trás; cabeça de placas com sulcos; raios na nadadeira
    esc = suave(0.70, 0.60, r) * (0.35 + 0.65 * suave(-0.1, 0.62, r))
    fino = gaussian_filter(rs.standard_normal((altu, larg)), 1.6); fino /= fino.std()
    grosso = gaussian_filter(rs.standard_normal((altu, larg)), 5); grosso /= grosso.std()
    cab = cabeca[..., 0]
    alt = esc * (1 - cab) + cab * (0.6 + 0.10 * grosso - 0.25 * np.exp(-(grosso / 0.18) ** 2)) - 0.9 * op[..., 0] - 0.6 * boca + 0.025 * fino
    olho = ol < 0.024
    alt = np.where(olho, 0.6 + 0.6 * np.sqrt(np.clip(1 - (ol / 0.024) ** 2, 0, 1)), alt)
    alt = np.where(v > 0.765, raio * 1.6, alt)
    alt = gaussian_filter(alt, 0.8)
    dy, dx = np.gradient(alt)
    n3 = np.stack((-dx * 4.0, dy * 4.0, np.ones_like(alt)), -1)  # +Y do glTF aponta para cima na imagem
    n3 /= np.linalg.norm(n3, axis=-1, keepdims=True)
    Image.fromarray(((n3 * 0.5 + 0.5) * 255).astype('uint8')).save(f'{TMP}/pirarucu-n.png')
    asp = np.where(v > 0.765, 0.45, (0.68 - 0.12 * esc) * (1 - cab) + (0.56 + 0.05 * grosso) * cab) + 0.03 * fino
    asp = np.where(olho, 0.05, asp)
    ocl = np.clip(0.45 + 0.55 * suave(0.0, 0.55, alt), 0, 1)
    Image.fromarray((np.clip(np.stack((ocl, asp, np.zeros_like(asp)), -1), 0, 1) * 255).astype('uint8')).save(f'{TMP}/pirarucu-r.png')
    glb(f'{TMP}/bicho-pirarucu.glb', [('pirarucu', {'imagem': True}, junta(pecas))], None, [f'{TMP}/pirarucu{x}.png' for x in ('', '-n', '-r')])
    fecha('bicho-pirarucu')


FEITOS = {'capivara': capivara, 'cutia': cutia, 'paca': paca, 'aranha': aranha, 'morcego': morcego, 'pirarucu': pirarucu}
if __name__ == '__main__':
    for nome in sys.argv[2:] or FEITOS:
        FEITOS[nome]()
