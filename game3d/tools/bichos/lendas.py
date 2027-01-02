"""Modela as lendas. Mapinguari: corpo por volume, um olho na testa, boca de pé na barriga e unhas de preguiça-gigante.
Curupira: corpo miúdo por volume, com os pés virados para trás; cabeça e mãos partem do corpo MakeHuman (CC0) do jogo.
Boitatá: cobra de 12 m com a espinha de 44 ossos soltos; quem a põe no lugar é src/boitata.js.

Uso: python tools/bichos/lendas.py www/assets [mapinguari curupira boitata]   (o curupira precisa de bpy: pip install bpy)
O pelo comprido não está no arquivo: src/mechas.js planta as mechas na abertura, pelo alfa da cor (0 = pele nua).
"""
import math
import os
import sys

import numpy as np

PEDIDOS = sys.argv[2:]
sys.argv = [sys.argv[0], sys.argv[1] if len(sys.argv) > 1 else 'www/assets']
from faz import GT, SAIDA, TMP, V3, fecha, mistura, peca, rigido  # noqa: E402
from malha import capsula, do_volume, elipse, esfera, glb, junta, normais, suave, tubo, une  # noqa: E402

# O braço é esculpido pendurado e guardado aberto: encostado no corpo, a malha dele grudava no tronco e na coxa.
ABRE, EIXO = math.radians(36), (27.0, 98.0)


def abre(p, s=1):
    p = np.array(p, float); y, z = p[..., 1] - EIXO[0], p[..., 2] - EIXO[1]; c, k = math.cos(ABRE * s), math.sin(ABRE * s)
    q = p.copy(); q[..., 1] = EIXO[0] + y * c - z * k; q[..., 2] = EIXO[1] + y * k + z * c
    return q


# ---------- esqueleto (1 m = 48; frente +X, esquerda +Y) ----------
J = {
    'Quadril': (V3(-7, 0, 56), None), 'Lombo': (V3(-7, 0, 66), 'Quadril'), 'Peito': (V3(-3, 0, 88), 'Lombo'),
    'Pescoco': (V3(8, 0, 107), 'Peito'), 'Cabeca': (V3(17, 0, 113), 'Pescoco'), 'Queixo': (V3(19, 0, 106), 'Cabeca'),
    'Lingua': (V3(4, 0, 60), 'Lombo'),
}
LADO = {
    'Labio': (V3(9, 17, 72), 'Lombo'),
    'Coxa': (V3(-7, 14, 54), 'Quadril'), 'Canela': (V3(4, 19, 31), 'Coxa'), 'Pe': (V3(-5, 19, 9), 'Canela'), 'Dedos': (V3(8, 20, 4), 'Pe'),
    'Ombro': (V3(-1, 14, 100), 'Peito'), 'Braco': (V3(1, 27, 98), 'Ombro'), 'Antebraco': (abre((-5, 37, 67)), 'Braco'), 'Mao': (abre((9, 37, 39)), 'Antebraco'), 'Unhas': (abre((14, 36, 28)), 'Mao'),
}
OSSOS = [{'nome': n, 'a': p, 'b': p + (0, 0, 1), 'pai': pai} for n, (p, pai) in J.items()]
for s, l in ((1, 'E'), (-1, 'D')):
    for n, (p, pai) in LADO.items():
        OSSOS.append({'nome': f'{n}_{l}', 'a': p * [1, s, 1], 'b': p * [1, s, 1] + (0, 0, 1), 'pai': pai if pai in J else f'{pai}_{l}'})
NOMES = [o['nome'] for o in OSSOS]
IX = {n: i for i, n in enumerate(NOMES)}
P0 = {o['nome']: o['a'] for o in OSSOS}

OLHO = V3(28.2, 0, 116.6)
BOCA = V3(24, 0, 72)  # meio da boca, na pele da barriga
MEIA = 18.5  # meia altura
LARG = 6.2  # meia largura em repouso


def ruido(P, f, s):
    x, y, z = P[..., 0] * f + s, P[..., 1] * f + s * 1.7, P[..., 2] * f - s
    return (np.sin(x + 1.7 * np.sin(y * 0.8)) * np.sin(y * 1.1 + 1.3 * np.sin(z)) + np.sin(z * 1.3 + 1.1 * np.sin(x * 0.9))) * 0.5


def fenda(P):
    """Distância (aprox.) à beira da boca vista de frente: negativa dentro da fenda."""
    t = np.clip((P[..., 2] - BOCA[2]) / MEIA, -1.4, 1.4)
    w = LARG * np.sqrt(np.maximum(0, 1 - t * t)) * (1 + 0.10 * np.sin(P[..., 2] * 0.55))
    return np.where(np.abs(t) < 1, np.abs(P[..., 1]) - w, np.hypot(np.abs(P[..., 1]), (np.abs(t) - 1) * MEIA))


def corpo(P0_):
    P = P0_.copy()
    P[..., 1] = np.abs(P[..., 1])
    # tronco: barril pesado, corcova, bacia larga e barriga que empurra a boca para a frente
    d = elipse(P, (-5, 0, 60), (19, 22, 17))
    d = une(d, elipse(P, (-3, 0, 80), (21, 23.5, 27)), 8)
    d = une(d, elipse(P, (5, 0, 71), (19.5, 19, 23)), 8)
    d = une(d, elipse(P, (-5, 0, 101), (17, 23, 15.5), 0.3), 9)
    d = une(d, elipse(P, (9, 9, 95), (9, 11.5, 9)), 6)  # peitoral
    # braços compridos: ombro caído, antebraço grosso como o das preguiças-gigantes
    T, P = P, abre(P, -1)
    d = une(d, elipse(T, (0, 25, 98), (11.5, 11, 12)), 7)
    b = capsula(P, (0, 27, 97), (-5, 37, 68), 9.6, 7.6)
    b = une(b, elipse(P, (3.5, 31, 86), (6.5, 6.5, 11), -0.1), 4)
    b = une(b, capsula(P, (-5, 37, 67), (8.5, 37, 41), 8.2, 5.8), 3.5)
    b = une(b, elipse(P, (-1, 38.5, 58), (7.8, 7.6, 11), -0.45), 4)
    b = une(b, elipse(P, (-7.5, 37.5, 68), (4.5, 5, 5)), 3)  # ponta do cotovelo
    b = une(b, elipse(P, (12, 36.5, 34), (5.6, 6.6, 7.6), -0.4), 3)
    for i, y in enumerate((32.2, 36.4, 40.6)):  # dedos curtos, de onde saem as unhas
        b = une(b, capsula(P, (13, y, 32), (17.5, y - 0.4, 25), 3.0, 2.4), 1.6)
    b = une(b, capsula(P, (12.5, 31, 36), (18, 28, 31), 2.6, 1.9), 1.6)  # polegar
    d = une(d, b, np.where(P[..., 2] > 60, 0.8 + 6.2 * suave(76, 94, P[..., 2]), 0.8))
    P = T
    # pernas curtas e grossas; o pé pisa como mão de pilão, redondo
    d = une(d, capsula(P, (-7, 13.5, 53), (3, 19, 32), 14.2, 9.6), 6)
    d = une(d, elipse(P, (4.5, 19, 33), (8.6, 8.4, 8.6)), 4)
    d = une(d, capsula(P, (3, 19, 30), (-4.5, 19, 11), 8.4, 6.8), 4)
    d = une(d, elipse(P, (-5, 19, 22), (7.4, 7.0, 10), 0.2), 4)
    d = une(d, elipse(P, (-2, 19.5, 6.5), (11.5, 8.6, 6.8)), 4)
    d = une(d, elipse(P, (7, 20, 4.8), (7.5, 8.2, 4.9)), 3)
    # pescoço grosso enterrado na corcova
    d = une(d, capsula(P, (-1, 0, 103), (17, 0, 112), 13.5, 9.2), 7)
    # cabeça: crânio baixo e comprido de preguiça, arcada pesada por cima do olho, focinho largo e caído
    d = une(d, elipse(P, (17, 0, 114.6), (12.0, 8.8, 8.2), 0.10), 4)
    d = une(d, elipse(P, (18, 6.6, 110.0), (7.4, 3.8, 6.4), 0.2), 3)  # queixada
    d = une(d, elipse(P, (30, 0, 109.0), (10.4, 6.1, 5.2), 0.30), 3.5)
    d = une(d, elipse(P, (36.6, 0, 105.9), (3.6, 5.2, 3.3), 0.30), 2.6)
    d = une(d, elipse(P, (38.6, 2.4, 107.0), (1.9, 2.3, 2.1)), 0.9)  # abas do nariz
    d = une(d, elipse(P, (26.3, 0, 100.9), (10.5, 5.3, 3.7), 0.21), 1.8)  # queixo
    ab = np.stack((P[..., 0] - OLHO[0] - 0.5, P[..., 1], P[..., 2] - OLHO[2]), -1)
    anel = np.hypot(np.hypot(ab[..., 1] * 0.74, ab[..., 2] * 1.12) - 3.3, ab[..., 0] + 0.16 * ab[..., 1] ** 1.6) - 1.25
    d = une(d, anel, 1.8)  # pálpebras
    for k, (rz, rr) in enumerate(((5.6, 0.85), (7.6, 0.7))):  # bolsas de pele embaixo do olho
        e = np.hypot(np.hypot(ab[..., 1] * 0.8, ab[..., 2]) - rz, ab[..., 0] + 0.10 * ab[..., 1] ** 1.6 - 1.2 - k * 1.4) - rr
        d = np.where(ab[..., 2] < 0.5, une(d, e, 1.4), d)
    d = une(d, elipse(P, (27.2, 0, 120.4), (5.2, 7.8, 2.7), 0.42), 2.2)  # arcada saltada
    d = une(d, elipse(P, (26.8, 4.6, 118.6), (3.0, 3.4, 2.2), 0.5), 1.6)
    d = np.maximum(d, -(np.linalg.norm(P - (OLHO[0] + 0.5, 0, OLHO[2]), axis=-1) - 3.05))
    d = np.maximum(d, -elipse(P, (40.2, 2.5, 106.9), (2.9, 1.25, 1.35), -0.35))  # narinas
    d = d + 0.24 * np.sin(P[..., 0] * 2.3 + 0.9 * P[..., 1] + 1.2 * ruido(P0_, 0.4, 5.0)) * suave(24, 28, P[..., 0]) * suave(38, 35, P[..., 0]) * suave(106, 109, P[..., 2]) * suave(119, 112, P[..., 2])  # rugas do focinho
    lb = 103.0 + 0.10 * (P[..., 0] - 28) * -1.6 + 0.02 * P[..., 1] ** 2
    d = np.maximum(d, -np.maximum(np.abs(P[..., 2] - lb) - 0.45, np.maximum(19.5 - P[..., 0], np.abs(P[..., 1]) - 9)))  # boca da cara, fechada
    # músculo e couro irregular por baixo do pelo
    d = d + 0.55 * ruido(P0_, 0.16, 0.3) * suave(30, 20, P[..., 0]) + 0.16 * ruido(P0_, 0.55, 2.1)
    # boca da barriga: beiço grosso em volta e a goela funda
    f = fenda(P0_)
    na_frente = suave(2, 10, P[..., 0])
    beico = np.hypot(np.maximum(0, np.abs(f - 1.3) - 0.4), np.maximum(0, np.abs(d) - 0.6)) - (2.2 + 0.8 * ruido(P0_, 0.33, 7.0) + 0.45 * np.sin(np.arctan2(P[..., 2] - BOCA[2], (P[..., 1] + 0.1) * 2.6) * 21))  # beiço de carne, em pregas
    tz = np.abs(P[..., 2] - BOCA[2]) < MEIA + 6
    d = np.where(tz & (P[..., 0] > 3), une(d, beico + 40 * (1 - na_frente), 2.6), d)
    fundo = suave(MEIA * 1.03, MEIA * 0.45, np.abs(P[..., 2] - BOCA[2]))
    goela = np.maximum(f + 0.0, 24 - 20 * fundo - P[..., 0])
    larga = elipse(P, (13, 0, 73), (12, 9.5, 17))  # por dentro abre mais que a fenda
    d = np.maximum(d, -np.where(tz, np.minimum(goela, np.maximum(larga, P[..., 0] - 20)), 99))
    return d


def pesos_corpo(V):
    """Pesos à mão: cada região pelo eixo dela, com passagem larga nas juntas."""
    W = np.zeros((len(V), len(OSSOS)))
    x, y, z = V.T
    ay = np.abs(y)

    def ao_longo(a, b):
        d = b - a
        return ((V * [1, 0, 1] + np.stack((0 * x, ay, 0 * x), -1)) - a) @ d / (d @ d)

    def longe(a, b, r):
        Q = np.stack((x, ay, z), -1)
        return capsula(Q, a, b, r, r)
    L = {n: p for n, (p, _) in LADO.items()}
    # tronco
    t0 = suave(58, 74, z); t1 = suave(80, 98, z)
    tr = {'Quadril': 1 - t0, 'Lombo': t0 * (1 - t1), 'Peito': t0 * t1}
    # pescoço e cabeça
    u = ((V - P0['Pescoco']) @ (P0['Cabeca'] - P0['Pescoco'])) / np.sum((P0['Cabeca'] - P0['Pescoco']) ** 2)
    pe = suave(-0.75, 0.35, u) * suave(24, 14, ay) * suave(97, 104, z + 0.35 * x)
    cb = suave(0.35, 1.15, u) * pe
    lb = 103.0 - 0.16 * (x - 28) + 0.02 * ay ** 2
    q = suave(0.5, -0.5, z - lb) * suave(17, 22, x) * cb
    # braço: pertence a ele o que está mais perto da cápsula dele que do barril
    db = np.minimum(longe(L['Braco'], L['Antebraco'], 9.5), longe(L['Antebraco'], L['Mao'], 7.5))
    db = np.minimum(db, longe(L['Mao'], abre((17, 35, 26)), 6))
    Q = np.stack((x, ay, z), -1)
    dt = np.minimum(elipse(Q, (-3, 0, 80), (21, 22, 27)), elipse(Q, (-5, 0, 60), (19, 21, 17)))
    br = suave(4.5, -6.5, db - dt) * suave(18, 31, ay)
    ob = suave(10, 22, ay) * suave(84, 96, z) * (1 - br) * 0.7
    tb = ao_longo(L['Braco'], L['Antebraco']); ta = ao_longo(L['Antebraco'], L['Mao']); tm = ao_longo(L['Mao'], L['Unhas'])
    co = suave(0.80, 1.20, tb); pu = suave(0.80, 1.18, ta) * co; un = suave(0.5, 1.2, tm) * pu
    # perna
    dc = np.minimum(longe(L['Coxa'], L['Canela'], 12), longe(L['Canela'], L['Pe'], 8))
    pn = suave(66, 46, z + 0.25 * np.maximum(0, x)) * suave(1.0, 9.5, ay) * (1 - br)
    pn = np.maximum(pn, suave(44, 36, z) * (1 - br))
    tc = ao_longo(L['Coxa'], L['Canela']); tk = ao_longo(L['Canela'], L['Pe'])
    jo = suave(0.72, 1.22, tc) * suave(48, 38, z); to = suave(0.72, 1.12, tk) * jo; de = suave(3, 11, x) * to
    # beiços: portas que giram para fora
    f = fenda(V)
    lb = suave(13, 1.0, f) * suave(5, 13, x) * suave(MEIA + 7, MEIA - 7, np.abs(z - BOCA[2])) * (1 - br)
    for s, l in ((1, 'E'), (-1, 'D')):
        m = np.where(y * s > 0, 1.0, 0.0)
        meio = suave(-1.5, 1.5, y * s)
        W[:, IX[f'Braco_{l}']] = m * br * (1 - co); W[:, IX[f'Antebraco_{l}']] = m * br * (co - pu)
        W[:, IX[f'Mao_{l}']] = m * br * (pu - un); W[:, IX[f'Unhas_{l}']] = m * br * un
        W[:, IX[f'Ombro_{l}']] = m * ob * (1 - pe)
        W[:, IX[f'Coxa_{l}']] = m * pn * (1 - jo); W[:, IX[f'Canela_{l}']] = m * pn * (jo - to)
        W[:, IX[f'Pe_{l}']] = m * pn * (to - de); W[:, IX[f'Dedos_{l}']] = m * pn * de
        W[:, IX[f'Labio_{l}']] = meio * lb * (1 - pn) * 0.95
    resta = np.maximum(0, 1 - W.sum(1))
    W[:, IX['Queixo']] = resta * q; W[:, IX['Cabeca']] = resta * (cb - q); W[:, IX['Pescoco']] = resta * (pe - cb)
    for n, k in tr.items():
        W[:, IX[n]] += resta * (1 - pe) * k
    return W / W.sum(1, keepdims=True)


def alisa(W, F, n, voltas):
    from scipy.sparse import coo_matrix
    i = np.concatenate([F[:, a] for a in (0, 1, 2)] * 2); j = np.concatenate([F[:, 1], F[:, 2], F[:, 0], F[:, 2], F[:, 0], F[:, 1]])
    A = coo_matrix((np.ones(len(i)), (i, j)), (n, n)).tocsr(); A = A.multiply(1 / np.maximum(1, A.sum(1))).tocsr()
    for _ in range(voltas):
        W = 0.5 * W + 0.5 * (A @ W)
    return W


def dente(base, ponta, r, osso, cor=(0.30, 0.215, 0.115), curva=(0, 0, 0)):
    t = np.linspace(0, 1, 6)[:, None]
    p = base * (1 - t) + ponta * t + np.array(curva, float) * (4 * t * (1 - t))
    V, F, u = tubo(p, r * np.array([1.0, 0.98, 0.84, 0.62, 0.34, 0.05]), 9)
    C = np.tile([*cor, 0.0], (len(V), 1))
    mistura(C, (0.075, 0.032, 0.018), suave(0.62, 0.0, u) * 0.9)
    return peca(V, F, C, rigido(len(V), OSSOS, osso))


def garra(pts, r, osso):
    p = np.array(pts, float); t = np.linspace(0, 1, 11)
    # curva de Bézier pelos quatro pontos
    B = ((1 - t) ** 3)[:, None] * p[0] + (3 * t * (1 - t) ** 2)[:, None] * p[1] + (3 * t * t * (1 - t))[:, None] * p[2] + (t ** 3)[:, None] * p[3]
    V, F, u = tubo(B, r * (1 - t) ** 0.75 * (1 + 0.15 * np.sin(t * 9)) + 0.06, 10, 1.35)
    C = np.tile([0.060, 0.043, 0.030, 0.0], (len(V), 1))
    mistura(C, (0.150, 0.112, 0.070), suave(0.35, 1.0, u) * 0.8)
    mistura(C, (0.016, 0.012, 0.010), suave(0.22, 0.0, u))
    C[:, :3] *= (1 + 0.18 * np.sin(u * 60 + V[:, 1] * 3))[:, None]
    return peca(V, F, C, rigido(len(V), OSSOS, osso))


def mapinguari():
    V, F = do_volume(corpo, (-34, -76, -3), (48, 76, 130), 0.8, 0.5)
    chao = V[:, 2] < 0.4
    V[chao, 2] = 0.4
    N = normais(V, F)
    W = alisa(pesos_corpo(V), F, len(V), 5)
    x, y, z = V.T
    ay = np.abs(y)
    # ---- cor (linear) e comprimento do pelo ----
    n1, n2 = ruido(V, 0.07, 4.0), ruido(V, 0.21, 9.0)
    C = np.tile([0.062, 0.027, 0.012, 1.0], (len(V), 1))  # ferrugem escura
    mistura(C, (0.112, 0.048, 0.018), np.clip(0.45 + 0.6 * n1, 0, 1) * 0.7)
    mistura(C, (0.026, 0.013, 0.008), suave(44, 8, z) * 0.75)
    mistura(C, (0.036, 0.018, 0.012), suave(6, 20, x) * suave(45, 90, z) * suave(20, 10, ay) * 0.55)
    # limo no dorso, como nas preguiças de hoje
    dorso = np.clip(N[:, 2] * 0.7 - N[:, 0] * 0.55, 0, 1) * suave(66, 96, z) * suave(118, 108, z + 0.2 * x)
    mistura(C, (0.036, 0.044, 0.014), np.clip(dorso * (0.75 + 0.7 * n2), 0, 0.85))
    couro = np.array([0.026, 0.019, 0.016])
    B = abre(np.stack((x, ay, z), -1), -1)
    pelo = np.ones(len(V))
    # cara nua: focinho, em volta do olho, beiços
    olho = np.linalg.norm((V - (OLHO[0] + 0.5, 0, OLHO[2])) * (1, 0.8, 1), axis=1)
    cab = (z > 97) & (ay < 14)
    cara = np.maximum(suave(25.5, 31.5, x) * suave(118, 112, z), suave(7.4, 5.0, olho)) * cab
    mistura(C, couro, cara); mistura(C, (0.012, 0.009, 0.009), suave(36, 39.5, x) * cab)
    mistura(C, (0.060, 0.022, 0.018), suave(4.6, 3.4, olho) * cab * 0.8)  # pálpebra úmida
    pelo *= 1 - cara; pelo *= 1 - 0.35 * suave(14, 24, x) * cab
    # palma, dedos e sola
    mao = suave(37, 29, B[:, 2]) * suave(24, 28, B[:, 1]) * (ay > 24)
    mistura(C, couro, mao); pelo *= 1 - 0.95 * mao
    sola = suave(5.5, 1.5, z); mistura(C, couro, sola); pelo *= 1 - sola
    # boca da barriga
    f = fenda(V); perto = (x > 4) & (np.abs(z - BOCA[2]) < MEIA + 9) & (ay < 24) & (z < 100)
    mistura(C, (0.008, 0.005, 0.005), suave(1.0, 0.0, elipse(np.stack((x, ay, z), -1), (40.2, 2.5, 106.9), (2.9, 1.25, 1.35), -0.35)) * cab)
    lab = np.where(perto, suave(3.0 + 0.9 * n2, 0.9, f), 0)
    mistura(C, (0.040, 0.017, 0.014), lab); pelo *= 1 - lab
    # dentro: a pele que olha para o eixo da boca ou está funda
    dentro = np.where(perto & (x < 34), np.maximum(suave(1.6, -0.6, f), suave(0.15, 0.5, -N[:, 1] * np.sign(y)) * suave(12, 8, ay) * suave(4.5, 2.0, f)), 0)
    dentro = np.maximum(dentro, np.where((elipse(np.stack((x, ay, z), -1), (13, 0, 73), (12.6, 10.4, 17.8)) < 0.6) & (z > 48) & (z < 92) & (x < 25), 1.0, 0))
    mistura(C, (0.062, 0.008, 0.008), dentro)
    mistura(C, (0.016, 0.002, 0.002), dentro * suave(20, 7, x))
    pelo *= 1 - np.clip(dentro, 0, 1)
    C[:, 3] = np.clip(pelo, 0, 1)
    C[:, :3] *= (1 + 0.10 * n2)[:, None]
    pele = peca(V, F, C, W)
    print('volume:', len(V), 'vértices')

    duro, mole = [], []
    rs = np.random.default_rng(5)
    # dentes nas duas beiras, desencontrados, como um zíper
    for s, l in ((1, 'E'), (-1, 'D')):
        for i in range(15):
            t = -0.90 + 1.80 * (i + (0.25 if s > 0 else 0.75)) / 15 + rs.uniform(-0.02, 0.02)
            zz = BOCA[2] + t * MEIA
            w = LARG * math.sqrt(1 - t * t) * (1 + 0.10 * math.sin(zz * 0.55))
            # pele da barriga naquela altura
            perto_ = np.argsort(np.abs(z - zz) * 2 + np.abs(y - s * (w + 1.5)) * 2 + np.where(x > 8, 0, 99))[:12]
            xf = x[perto_].max()
            comp = (5.0 + 6.0 * math.cos(t * 1.5)) * rs.uniform(0.42, 1.2)
            duro.append(dente(V3(xf - 5.6, s * (w + 1.8), zz), V3(xf - 5.0 + rs.uniform(-1.6, 1.0), s * (w + 0.6 - comp), zz - t * 2.6 + rs.uniform(-0.5, 0.5)), rs.uniform(0.9, 1.5), f'Labio_{l}', curva=(1.0, 0, 0)))
        for i in range(11):
            t = -0.78 + 1.56 * (i + (0.7 if s > 0 else 0.2)) / 11; zz = BOCA[2] + t * MEIA; w = LARG * math.sqrt(1 - t * t) + 2.2
            duro.append(dente(V3(15.5 - 3 * t * t, s * (w + 1.6), zz), V3(16.5, s * (w - rs.uniform(3.0, 5.0)), zz + rs.uniform(-1, 1)), rs.uniform(0.7, 1.0), f'Labio_{l}'))
    # presas curtas da cara, saindo do beiço
    for s in (1, -1):
        duro.append(dente(V3(33.6, 3.5 * s, 101.0), V3(34.8, 4.6 * s, 105.6), 0.85, 'Queixo', curva=(0.5, 0.4 * s, 0)))
        duro.append(dente(V3(30.6, 3.9 * s, 101.5), V3(31.0, 4.8 * s, 104.4), 0.6, 'Queixo'))
    # língua larga e chata, deitada no fundo da goela, com a ponta que cai por cima do beiço de baixo
    LP = np.array([(-1, 56.5), (5, 57.5), (11, 57.5), (15.5, 58.0), (18.5, 60.5), (20.6, 64.0), (21.4, 68.0)], float); LW = np.array([5.5, 7.2, 7.8, 7.2, 6.0, 4.2, 1.6])
    te = np.linspace(0, 1, 40); base_ = np.linspace(0, 1, 7)
    cx, cz, cw = [np.interp(te, base_, q) for q in (LP[:, 0], LP[:, 1], LW)]

    def lingua(P):
        melhor = np.full(P.shape[:-1], 1e9)
        for i in range(39):
            a_, b_ = np.array((cx[i], cz[i])), np.array((cx[i + 1], cz[i + 1])); e = b_ - a_
            q = P[..., [0, 2]] - a_; t = np.clip(q @ e / (e @ e), 0, 1); r_ = q - t[..., None] * e; nrm = np.array((-e[1], e[0])) / np.linalg.norm(e)
            alto = r_ @ nrm; ao = np.abs(r_ @ (e / np.linalg.norm(e))); w = cw[i] + (cw[i + 1] - cw[i]) * t; u = np.abs(P[..., 1]) / w
            esp = 1.7 * np.sqrt(np.maximum(0.02, 1 - u * u)) ; d = np.hypot(np.maximum(0, np.abs(P[..., 1]) - w), np.hypot(alto - 1.1 * u * u + 0.9 * np.exp(-(P[..., 1] / 0.9) ** 2), ao)) - esp
            melhor = np.minimum(melhor, d)
        return melhor * 0.8 + 0.12 * ruido(P, 1.4, 3.0)
    Vl, Fl = do_volume(lingua, (-5, -11, 48), (27, 11, 72), 0.6, 0.6)
    Cl = np.tile([0.060, 0.012, 0.018, 0.0], (len(Vl), 1)); mistura(Cl, (0.016, 0.004, 0.008), suave(16, 4, Vl[:, 0])); mistura(Cl, (0.026, 0.008, 0.014), np.clip(ruido(Vl, 0.8, 5) + 0.3, 0, 1) * 0.8)
    mole.append(peca(Vl, Fl, Cl, rigido(len(Vl), OSSOS, 'Lingua')))
    # unhas
    for s, l in ((1, 'E'), (-1, 'D')):
        S = np.array([1, s, 1.0])
        for i, yy in enumerate((32.0, 36.2, 40.6)):
            k = (0.92, 1.12, 0.95)[i]
            duro.append(garra(abre([(16.2, yy, 27.5), (22.0, yy, 22.5 - 1), (22.5 * 1.0, yy - 1.2, 27.5 - 13 * k), (12.5, yy - 2.6, 27.5 - 20 * k)]) * S, 2.35 * k, f'Unhas_{l}'))
        duro.append(garra(abre([(17.0, 28.6, 31.6), (21.5, 27.0, 29.5), (22.5, 25.8, 24.5), (17.5, 24.8, 20.5)]) * S, 1.6, f'Mao_{l}'))
        for i, yy in enumerate((14.6, 20.2, 25.4)):
            a = (i - 1) * 0.16
            duro.append(garra(np.array([(11.2 - abs(a) * 6, yy, 5.6), (16.5, yy + a * 6, 7.0), (20.0, yy + a * 11, 4.8), (22.0 - abs(a) * 9, yy + a * 14, 0.9)]) * S, 2.0, f'Dedos_{l}'))
    e, fe = esfera(OLHO, 2.8, 12, 8)
    olho_p = [peca(e, fe, (0.5, 0.4, 0.3, 0), rigido(len(e), OSSOS, 'Cabeca'))]
    glb(f'{TMP}/bicho-mapinguari.glb', [('mapinguari', {'aspero': 0.8}, pele), ('osso', {'aspero': 0.42}, junta(duro)), ('lingua', {'aspero': 0.28}, junta(mole)), ('olho', {'aspero': 0.05}, junta(olho_p))], OSSOS)
    fecha('bicho-mapinguari', 0.16, 0.0006)



# ================================================================ curupira
CJ = {'Quadril': (V3(0, 0, 25.5), None), 'Lombo': (V3(-0.3, 0, 29.5), 'Quadril'), 'Peito': (V3(-0.6, 0, 36.5), 'Lombo'), 'Pescoco': (V3(0.2, 0, 43.0), 'Peito'), 'Cabeca': (V3(1.6, 0, 46.6), 'Pescoco')}
CEIXO, CABRE = (7.6, 40.6), math.radians(30)


def cabre(p, s=1):
    p = np.array(p, float); y, z = p[..., 1] - CEIXO[0], p[..., 2] - CEIXO[1]; c, k = math.cos(CABRE * s), math.sin(CABRE * s)
    q = p.copy(); q[..., 1] = CEIXO[0] + y * c - z * k; q[..., 2] = CEIXO[1] + y * k + z * c
    return q


CL = {
    'Coxa': (V3(0, 3.9, 25.2), 'Quadril'), 'Canela': (V3(1.2, 4.5, 14.4), 'Coxa'), 'Pe': (V3(-0.2, 4.6, 3.4), 'Canela'), 'Dedos': (V3(-5.6, 5.0, 1.3), 'Pe'),
    'Ombro': (V3(-0.4, 3.0, 41.2), 'Peito'), 'Braco': (V3(-0.4, 7.6, 40.6), 'Ombro'), 'Antebraco': (cabre((-1.2, 8.6, 30.6)), 'Braco'), 'Mao': (cabre((0.6, 8.8, 21.4)), 'Antebraco'),
}
COSSOS = [{'nome': n, 'a': p, 'b': p + (0, 0, 1), 'pai': pai} for n, (p, pai) in CJ.items()]
for s, l in ((1, 'E'), (-1, 'D')):
    for n, (p, pai) in CL.items():
        COSSOS.append({'nome': f'{n}_{l}', 'a': p * [1, s, 1], 'b': p * [1, s, 1] + (0, 0, 1), 'pai': pai if pai in CJ else f'{pai}_{l}'})
CIX = {o['nome']: i for i, o in enumerate(COSSOS)}
CP = {o['nome']: o['a'] for o in COSSOS}


def corpo_c(P0_):
    P = P0_.copy(); P[..., 1] = np.abs(P[..., 1])
    d = elipse(P, (0.0, 0, 26.6), (4.4, 5.6, 4.6))
    d = une(d, elipse(P, (0.5, 0, 31.0), (4.1, 4.9, 4.6)), 2.0)
    d = une(d, elipse(P, (-0.2, 0, 37.2), (4.7, 6.5, 6.0), 0.10), 2.2)
    d = une(d, elipse(P, (2.4, 2.9, 38.6), (2.0, 2.9, 2.2)), 1.4)
    d = une(d, capsula(P, (-0.9, 0, 41.8), (-0.7, 7.0, 40.9), 2.0, 2.3), 1.6)
    d = une(d, capsula(P, (-0.4, 0, 41.0), (0.8, 0, 47.0), 2.5, 2.15), 1.4)
    T, P = P, cabre(P, -1)
    d = une(d, elipse(T, (-0.4, 7.6, 40.2), (2.5, 2.4, 2.7)), 1.2)
    b = capsula(P, (-0.4, 7.6, 40.2), (-1.2, 8.6, 30.8), 2.0, 1.5)
    b = une(b, elipse(P, (0.4, 8.0, 36.4), (1.5, 1.45, 3.0), -0.08), 0.8)
    b = une(b, elipse(P, (-1.6, 8.4, 36.0), (1.2, 1.4, 3.2)), 0.8)
    b = une(b, capsula(P, (-1.2, 8.6, 30.6), (0.5, 8.8, 22.0), 1.65, 1.0), 0.8)
    b = une(b, elipse(P, (-0.6, 8.9, 28.4), (1.7, 1.75, 3.0), -0.15), 0.8)
    d = une(d, b, 0.25 + 1.3 * suave(35, 39.5, P[..., 2])); P = T
    # pernas de quem corre a vida toda; o pé inteiro virado para trás
    d = une(d, capsula(P, (0, 3.7, 25.0), (1.1, 4.5, 15.0), 3.35, 2.05), 1.2)
    d = une(d, elipse(P, (1.0, 4.0, 20.6), (2.6, 2.6, 4.6), 0.1), 1.2)
    d = une(d, elipse(P, (2.3, 4.5, 14.6), (1.5, 1.7, 1.9)), 0.9)
    d = une(d, capsula(P, (0.9, 4.5, 13.8), (-0.1, 4.6, 4.0), 1.75, 1.1), 1.0)
    d = une(d, elipse(P, (-0.7, 4.6, 10.6), (1.95, 1.8, 3.4), 0.08), 0.9)
    d = une(d, elipse(P, (-0.2, 4.6, 3.4), (1.35, 1.65, 1.4)), 0.8)  # tornozelo
    d = une(d, elipse(P, (1.05, 4.6, 1.45), (1.5, 1.2, 1.3)), 1.0)  # calcanhar, na frente
    d = une(d, capsula(P, (0.6, 4.7, 2.3), (-4.6, 4.8, 1.35), 1.45, 1.15), 1.0)
    d = une(d, elipse(P, (-4.3, 5.0, 1.35), (2.4, 2.35, 1.2)), 0.9)
    d = une(d, elipse(P, (-2.4, 4.0, 2.6), (2.6, 1.2, 1.0), -0.22), 0.8)  # peito do pé
    for i, (yy, xx, rr) in enumerate(((3.25, -8.2, 0.80), (4.35, -8.1, 0.58), (5.25, -7.8, 0.54), (6.05, -7.3, 0.50), (6.8, -6.7, 0.46))):
        d = une(d, capsula(P, (-5.6, 3.9 + 0.62 * i, 1.15), (xx + rr, yy, 0.95), rr * 0.95, rr * 0.9), 0.35)
        d = une(d, elipse(P, (xx + rr * 0.8, yy, 0.85), (rr * 1.25, rr * 1.02, rr * 1.0)), 0.2)
    d = np.maximum(d, 0.12 - P[..., 2])
    return d + 0.05 * ruido(P0_, 1.1, 2.0) + 0.02 * ruido(P0_, 3.1, 7.0) * suave(7, 4, P0_[..., 2])


def pesos_c(V):
    W = np.zeros((len(V), len(COSSOS))); x, y, z = V.T; ay = np.abs(y); Q = np.stack((x, ay, z), -1); L = {n: p for n, (p, _) in CL.items()}
    eixo = lambda a, b: (Q - a) @ (b - a) / ((b - a) @ (b - a))
    t0, t1, t2 = suave(26, 30.5, z), suave(33, 38.5, z), suave(42.0, 45.0, z) * suave(5, 3, ay); t3 = suave(45.5, 48, z) * t2
    db = np.minimum(capsula(Q, L['Braco'], L['Antebraco'], 1.9, 1.6), capsula(Q, L['Antebraco'], L['Mao'], 1.6, 1.0)); dt = elipse(Q, (-0.2, 0, 37.2), (4.7, 6.2, 6.0))
    br = suave(0.9, -1.3, db - dt) * suave(5.2, 8.2, ay) * suave(18, 22, z); ob = suave(3, 6.5, ay) * suave(37.5, 41, z) * (1 - br) * 0.6
    co, pu = suave(0.82, 1.16, eixo(L['Braco'], L['Antebraco'])), suave(0.86, 1.1, eixo(L['Antebraco'], L['Mao']))
    pn = np.maximum(suave(28.5, 22.5, z) * suave(0.2, 2.6, ay), suave(22, 19.5, z)) * (1 - br)
    jo, to, de = suave(0.80, 1.18, eixo(L['Coxa'], L['Canela'])) * suave(20, 16, z), suave(0.84, 1.08, eixo(L['Canela'], L['Pe'])), suave(-4.8, -6.4, x) * suave(4, 3, z); to = np.maximum(to, suave(3.6, 2.6, z)) * jo; de = de * to
    for s, l in ((1, 'E'), (-1, 'D')):
        m = (y * s > 0) * 1.0
        for n, w in (('Braco', br * (1 - co)), ('Antebraco', br * co * (1 - pu)), ('Mao', br * co * pu), ('Ombro', ob), ('Coxa', pn * (1 - jo)), ('Canela', pn * (jo - to)), ('Pe', pn * (to - de)), ('Dedos', pn * de)):
            W[:, CIX[f'{n}_{l}']] = m * w
    r = np.maximum(0, 1 - W.sum(1))
    for n, w in (('Quadril', 1 - t0), ('Lombo', t0 * (1 - t1)), ('Peito', t0 * t1 * (1 - t2)), ('Pescoco', t0 * t1 * (t2 - t3)), ('Cabeca', t0 * t1 * t3)):
        W[:, CIX[n]] += r * w
    return W / W.sum(1, keepdims=True)


def gente():
    """Cabeça e mãos do corpo do jogo (pessoa-m.glb), na pose de descanso: V em metros (frente +X, esquerda +Y), F e cor linear por vértice."""
    import subprocess
    import bpy
    cru = f'{TMP}/pessoa.glb'
    for p in (['copy', f'{SAIDA}/pessoa-m.glb', cru], ['dequantize', cru, cru]):
        subprocess.run([GT, *p], check=True, stdout=subprocess.DEVNULL)
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=cru)
    arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]; arm.data.pose_position = 'REST'; bpy.context.view_layer.update()
    vira = lambda p: np.array([-p[1], p[0], p[2]])
    osso = {b.name: vira(arm.matrix_world @ b.head_local) for b in arm.data.bones}
    o = bpy.data.objects['corpo'].evaluated_get(bpy.context.evaluated_depsgraph_get()); m = o.to_mesh(); m.calc_loop_triangles()
    V = np.array([vira(o.matrix_world @ v.co) for v in m.vertices]); F = np.array([t.vertices for t in m.loop_triangles]); UV = np.zeros((len(V), 2)); uv = m.uv_layers.active.data
    for l in m.loops:
        UV[l.vertex_index] = uv[l.index].uv
    im = next(i for i in bpy.data.images if i.name.startswith('pele_m2') and not i.name.endswith(('_n', '_m'))); w, h = im.size
    px = np.array(im.pixels[:]).reshape(h, w, 4)[..., :3]; C = px[np.clip((UV[:, 1] * h).astype(int), 0, h - 1), np.clip((UV[:, 0] * w).astype(int), 0, w - 1)]
    return V, F, np.where(C < 0.04045, C / 12.92, ((C + 0.055) / 1.055) ** 2.4), osso


def recorta_malha(V, F, C, fica):
    f = F[fica[F].all(1)]; usa = np.unique(f); novo = np.full(len(V), -1); novo[usa] = np.arange(len(usa))
    return V[usa].copy(), novo[f], C[usa].copy()


def afina(V, F, C):
    """Divide cada triângulo em quatro; o ponto novo sobe até a curva que as normais das pontas pedem (Phong), sem quina."""
    N = normais(V, F); E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); u, inv = np.unique(E, axis=0, return_inverse=True); inv = inv.reshape(3, -1) + len(V)
    a, b = V[u[:, 0]], V[u[:, 1]]; m = (a + b) / 2; na, nb = N[u[:, 0]], N[u[:, 1]]
    pa, pb = m - na * np.sum((m - a) * na, 1, keepdims=True), m - nb * np.sum((m - b) * nb, 1, keepdims=True); m = m * 0.35 + (pa + pb) / 2 * 0.65
    ab, bc, ca = inv; F2 = np.concatenate([np.stack(t, 1) for t in ((F[:, 0], ab, ca), (F[:, 1], bc, ab), (F[:, 2], ca, bc), (ab, bc, ca))])
    return np.concatenate([V, m]), F2, np.concatenate([C, (C[u[:, 0]] + C[u[:, 1]]) / 2])


def envelhece(a, f, olhos):
    """Um velho da mata: o osso aparece, a pele cai e dobra. a em metros, no lugar da cabeça do corpo do jogo. Devolve a pele nova e quanto cada ponto está no fundo de uma dobra."""
    x, y, z = a[:, 0].copy(), np.abs(a[:, 1]), a[:, 2].copy(); lado = np.sign(a[:, 1]); N = normais(a, f); face = suave(0.055, 0.095, x); g = lambda q, l: np.exp(-(q / l) ** 2)
    ez, ey = np.mean([e[2] for e in olhos]), np.mean([abs(e[1]) for e in olhos]); torto = 0.0012 * np.sin(a[:, 1] * 95 + 1.3)  # nenhum rosto é igual dos dois lados
    sobe, sulco = np.zeros(len(a)), np.zeros(len(a))
    def dobra(k, fundo, beira=0.0, onde=1.0):  # k: distância à linha, em larguras; a pele se junta de um lado (beira) e afunda na linha
        nonlocal sobe, sulco
        v = np.exp(-k ** 2) * onde * face; sobe -= fundo * v; sulco = np.maximum(sulco, v * min(1, fundo / 0.0018)); sobe += beira * np.exp(-((k - 1.9) / 1.2) ** 2) * onde * face
    # testa: três rugas fundas, desencontradas, e as duas do cenho
    for zt, fundo, q in ((1.7055, 0.0016, 0.7), (1.7125, 0.0019, 2.1), (1.7195, 0.0015, 4.0)):
        dobra((z - zt - 0.0022 * np.sin(a[:, 1] * 75 + q) + 0.10 * np.maximum(0, y - 0.022)) / 0.0019, fundo, 0.0009, suave(0.050, 0.034, y))
    dobra((y - 0.0075 - 0.25 * np.maximum(0, z - 1.694)) / 0.0021, 0.0022, 0.0012, suave(1.679, 1.686, z) * suave(1.707, 1.700, z)); dobra((z - 1.6815) / 0.0018, 0.0015, 0.0006, suave(0.013, 0.008, y))
    # olho: bolsa embaixo, pálpebra de cima caída no canto de fora, pés de galinha
    q = np.hypot((y - ey) * 0.80, z - ez + 0.002); baixo = suave(0.000, -0.008, z - ez); sobe += 0.0026 * g(q - 0.0165, 0.0042) * baixo * face; dobra((q - 0.0225) / 0.0020, 0.0022, 0.0, baixo); dobra((q - 0.0290 - 0.10 * (y - ey)) / 0.0021, 0.0011, 0.0, baixo * suave(ey - 0.012, ey, y))
    cai = g(z - ez - 0.0135, 0.0070) * suave(ey - 0.004, ey + 0.016, y) * suave(ey + 0.034, ey + 0.022, y) * face; a[:, 2] -= 0.0050 * cai; sobe += 0.0018 * cai
    for k in (-1.1, -0.3, 0.5, 1.2):
        dobra((z - ez + 0.001 - k * 0.0052 - k * (y - ey - 0.018) * 0.50) / 0.0014, 0.0012, 0.0004, suave(ey + 0.0185, ey + 0.022, y) * suave(ey + 0.036, ey + 0.028, y))
    # osso da face alto, bochecha funda, têmpora funda
    sobe += 0.0042 * g(y - 0.052, 0.013) * g(z - 1.6535, 0.0085) * face; sobe -= 0.0088 * g(y - 0.0475, 0.0125) * g(z - 1.6215, 0.0150) * suave(0.03, 0.07, x); sobe -= 0.0050 * g(y - 0.064, 0.012) * g(z - 1.7000, 0.014)
    # do nariz ao canto da boca, e do canto da boca ao queixo; a pele pesa para fora da dobra
    dobra(((y + torto - 0.0215) - (1.6385 - z) * 0.44) / 0.0026, 0.0034, 0.0024, suave(1.590, 1.600, z) * suave(1.643, 1.635, z)); dobra(((y + torto - 0.0300) - (1.598 - z) * 0.16) / 0.0022, 0.0026, 0.0016, suave(1.568, 1.576, z) * suave(1.601, 1.596, z))
    dobra((y + torto - 0.0440 - (1.632 - z) * 0.25) / 0.0021, 0.0013, 0.0006, suave(1.594, 1.604, z) * suave(1.640, 1.628, z))
    # boca murcha: lábio fino, para dentro, com risquinhos em volta; queixo pontudo e papada
    boca = g(z - 1.6055, 0.0105) * suave(0.034, 0.022, y) * suave(0.10, 0.125, x); a[:, 0] -= 0.0052 * boca; a[:, 2] += (1.6055 - z) * 0.34 * g(z - 1.6055, 0.0090) * suave(0.034, 0.024, y) * face
    dobra(np.sin(a[:, 1] * 720 + 0.6) * 1.6 + 1.6, 0.0008, 0.0, np.maximum(g(z - 1.6215, 0.0045), 0.8 * g(z - 1.5895, 0.0035)) * suave(0.024, 0.017, y))
    sobe += 0.0046 * g(z - 1.5745, 0.0085) * suave(0.022, 0.006, y) * face; dobra((z - 1.5865 - 6.0 * y ** 2) / 0.0024, 0.0020, 0.0, suave(0.022, 0.012, y)); pap = g(y - 0.046, 0.013) * g(z - 1.5820, 0.012) * suave(0.03, 0.06, x); sobe += 0.0042 * pap; a[:, 2] -= 0.0040 * pap
    # nariz que cresceu a vida toda: ponta caída, dorso ossudo
    pn = suave(0.135, 0.155, x) * suave(0.022, 0.010, y) * suave(1.635, 1.645, z); a[:, 2] -= 0.0050 * pn; a[:, 0] += 0.0030 * pn; sobe += 0.0022 * g(z - 1.6695, 0.0050) * suave(0.010, 0.003, y) * face
    return a + N * sobe[:, None], np.clip(sulco, 0, 1)


def curupira():
    Vg, Fg, Cg, osso = gente()
    PELE = np.array([0.088, 0.034, 0.014])  # barro escuro
    pecas = []
    # ---- corpo ----
    V, F = do_volume(corpo_c, (-11, -19, -1), (8, 19, 49), 0.30, 0.5); W = alisa(pesos_c(V), F, len(V), 6); x, y, z = V.T
    n1, n2 = ruido(V, 0.35, 1.0), ruido(V, 1.2, 5.0)
    pelo = np.clip(suave(2.4, 8.5, z + 0.8 * n1), 0, 1); B = cabre(np.stack((x, np.abs(y), z), -1), -1); punho = suave(20.5, 27.0, B[:, 2] + 0.8 * n1); pelo *= np.where(np.abs(y) > 9, punho, 1)
    C = np.tile([*PELE, 1.0], (len(V), 1)); mistura(C, (0.088, 0.026, 0.009), pelo); mistura(C, (0.048, 0.016, 0.008), pelo * np.clip(0.4 + 0.7 * n1, 0, 1) * 0.8); mistura(C, (0.045, 0.024, 0.014), suave(2.2, 0.3, z) * 0.8); C[:, 3] = pelo
    C[:, :3] *= (1 + 0.12 * n2)[:, None]
    pecas.append(peca(V, F, C, W))
    # unhas dos pés, por cima do dedo (que aponta para trás)
    duro = []
    for s, l in ((1, 'E'), (-1, 'D')):
        for yy, xx, rr in ((3.25, -8.2, 0.80), (4.35, -8.1, 0.58), (5.25, -7.8, 0.54), (6.05, -7.3, 0.50), (6.8, -6.7, 0.46)):
            Vu, Fu = esfera((0, 0, 0), 1, 10, 6); Vu = Vu * (rr * 0.62, rr * 0.62, rr * 0.22) + (xx + rr * 0.25, yy * s, 0.85 + rr * 0.86)
            duro.append(peca(Vu, Fu if s > 0 else Fu, (0.13, 0.085, 0.05, 0), rigido(len(Vu), COSSOS, f'Dedos_{l}')))
    # ---- cabeça: traços de gente, puxados para bicho do mato ----
    K = 48 * 1.20; piv = osso['Head']
    a, f, c = recorta_malha(Vg, Fg, Cg, (Vg[:, 2] > 1.50) & (np.abs(Vg[:, 1]) < 0.105))
    olhos = [osso['LeftEye'], osso['RightEye']]
    for e in olhos:  # olho maior
        e = e + (0.010, 0, 0); q = a - e; r_ = np.linalg.norm(q * (0.75, 0.85, 1.15), axis=1); k = suave(0.040, 0.012, r_); a += q * (k * 0.52)[:, None] * (0.25, 1, 1.1)
    rel = a - (0.150, 0, 1.655); nariz = suave(0.045, 0.010, np.linalg.norm(rel * (0.6, 1, 1), axis=1)); a[:, 1] *= 1 + 0.34 * nariz; a[:, 2] += 0.004 * nariz  # nariz largo
    zigoma = np.exp(-((np.abs(a[:, 1]) - 0.052) / 0.018) ** 2 - ((a[:, 2] - 1.650) / 0.018) ** 2) * suave(0.05, 0.10, a[:, 0]); a[:, 0] += 0.006 * zigoma; a[:, 1] += 0.004 * np.sign(a[:, 1]) * zigoma
    sobr = np.exp(-((a[:, 2] - 1.697) / 0.011) ** 2) * suave(0.10, 0.13, a[:, 0]); a[:, 0] += 0.007 * sobr; a[:, 2] -= 0.006 * sobr * suave(0.05, 0.01, np.abs(a[:, 1]))
    queixo = suave(1.625, 1.575, a[:, 2]) * suave(0.03, 0.09, a[:, 0]); a[:, 1] *= 1 - 0.14 * queixo; a[:, 2] += 0.008 * queixo
    # orelha comprida, de ponta para cima e para trás
    oy = np.abs(a[:, 1]); orel = suave(0.071, 0.083, oy) * suave(1.60, 1.63, a[:, 2]) * suave(0.055, 0.02, a[:, 0]); alto = suave(1.640, 1.700, a[:, 2])
    a[:, 2] += orel * alto * 0.040; a[:, 0] -= orel * alto * 0.022; a[:, 1] += np.sign(a[:, 1]) * orel * (0.016 + 0.050 * alto)
    print('cabeça:', len(a), 'pontos,', len(f), 'triângulos; olho', olhos[0].round(4), 'nariz', a[np.argmax(a[:, 0])].round(4))
    a, f, c = afina(*afina(a, f, np.column_stack([c, orel]))[:3]); c, orel = c[:, :3], c[:, 3]; a, sulco = envelhece(a, f, olhos)
    v = (a - piv) * K + CP['Cabeca'] + (0.4, 0, 1.0)
    # cor: barro, mais escuro em volta do olho, com a pele áspera e manchada
    lum = c.mean(1, keepdims=True) / 0.20; cor = PELE * (0.45 * lum + 0.55 * c / np.array([0.40, 0.185, 0.095]))
    nn1, nn2 = ruido(v, 0.8, 3.0), ruido(v, 2.6, 8.0); cor *= (1 + 0.16 * nn1 + 0.12 * nn2)[:, None]
    org = (v - CP['Cabeca'] - (0.4, 0, 1.0)) / K + piv
    perto = np.min([np.linalg.norm((org - e - (0.012, 0, 0)) * (0.7, 0.8, 1.15), axis=1) for e in olhos], axis=0); C = np.concatenate([cor * 1.35, np.zeros((len(v), 1))], 1)
    rx, ry, rz = org[:, 0], np.abs(org[:, 1]), org[:, 2]; alto = suave(-0.2, 0.9, nn1) * suave(0.08, 0.12, rx)
    mistura(C, (0.150, 0.072, 0.036), alto * 0.35); mancha = suave(0.55, 0.85, ruido(v, 1.7, 21.0)) * suave(0.04, 0.09, rx); mistura(C, (0.030, 0.012, 0.007), mancha * 0.55)  # pele gasta, com manchas da idade
    mistura(C, (0.016, 0.007, 0.005), sulco * 0.80)
    mistura(C, (0.022, 0.010, 0.007), suave(0.034, 0.015, perto) * 0.8); mistura(C, (0.060, 0.022, 0.014), np.exp(-((org[:, 2] - 1.605) / 0.009) ** 2) * suave(0.125, 0.14, org[:, 0]) * suave(0.030, 0.020, np.abs(org[:, 1])) * 0.6)
    linha = 1.722 - 0.80 * (0.14 - org[:, 0]); dentro = suave(-0.026, 0.020, org[:, 2] - linha + 0.006 * nn1) * (1 - orel)  # onde nasce o cabelo
    nuca = suave(1.575, 1.545, org[:, 2]); C[:, 3] = dentro; mistura(C, (0.030, 0.010, 0.006), dentro); mistura(C, (0.070, 0.022, 0.008), nuca); C[:, 3] = np.maximum(dentro, 0.4 * nuca)
    # onde nascem a sobrancelha e a barba rala, brancas: o alfa baixo diz a curupira.js que ali é pelo de velho
    sobra = np.exp(-((rz - 1.6955 - 0.10 * (ry - 0.03)) / 0.0048) ** 2) * suave(0.010, 0.016, ry) * suave(0.058, 0.050, ry) * suave(0.07, 0.10, rx); barba = suave(1.582, 1.576, rz) * suave(1.553, 1.560, rz) * suave(0.022, 0.014, ry) * suave(0.095, 0.115, rx)
    C[:, 3] = np.where(np.maximum(sobra, barba) > 0.3, 0.03, C[:, 3])
    Wc = np.zeros((len(v), len(COSSOS))); kp = suave(1.535, 1.585, org[:, 2]); Wc[:, CIX['Cabeca']] = kp; Wc[:, CIX['Pescoco']] = 1 - kp
    pecas.append(peca(v, f, C, Wc))
    # ---- mãos ----
    for s, l, lado in ((1, 'E', 'Left'), (-1, 'D', 'Right')):
        pulso, med, ind, mind = [osso[f'{lado}Hand{n}'] for n in ('', 'Middle1', 'Index1', 'Pinky1')]; ant = osso[f'{lado}ForeArm']
        tt = ((Vg - ant) @ (pulso - ant)) / np.sum((pulso - ant) ** 2); a, f, c = recorta_malha(Vg, Fg, Cg, (tt > 0.80) & (Vg[:, 1] * s > 0.3))
        X0 = med - pulso; X0 /= np.linalg.norm(X0); N0 = np.cross(ind - mind, X0) * s; N0 /= np.linalg.norm(N0); Z0 = np.cross(X0, N0)
        X1 = CP[f'Mao_{l}'] - CP[f'Antebraco_{l}']; X1 = X1 / np.linalg.norm(X1); N1 = np.array([0, s, 0.0]); N1 = N1 - X1 * (N1 @ X1); N1 /= np.linalg.norm(N1); Z1 = np.cross(X1, N1)
        # dedos meio fechados, como os de quem não pensa neles (o polegar, ao lado, fecha menos)
        q = a - pulso; dx, dn, dz = q @ X0, q @ N0, q @ Z0; nz, dir_ = (ind - mind) @ Z0, 1; d0 = 0.84 * ((med - pulso) @ X0); pol = suave(0.022, 0.040, (dz - (ind - pulso) @ Z0) * np.sign(nz))
        ang = np.clip((dx - d0) / 0.085, 0, 1.15) * 1.35 * (1 - pol); m = ang > 0; R_ = 0.085 / 1.35; e = dn * 1.0
        nx, nn_ = d0 + (R_ + e) * np.sin(ang), -R_ + (R_ + e) * np.cos(ang); dx, dn = np.where(m, nx, dx), np.where(m, nn_, dn); dn = dn - 0.018 * pol * suave(0.03, 0.09, dx); q = (np.outer(dx, X0) + np.outer(dn, N0) + np.outer(dz, Z0)) * 48 * 0.92; v = np.outer(q @ X0, X1) + np.outer(q @ N0, N1) + np.outer(q @ Z0, Z1) + CP[f'Mao_{l}']
        cor = PELE * (0.35 * c.mean(1, keepdims=True) / 0.20 + 0.55) * (1 + 0.14 * ruido(v, 1.1, 2.0))[:, None]; C = np.concatenate([cor, np.zeros((len(v), 1))], 1)
        pecas.append(peca(v, f, C, rigido(len(v), COSSOS, f'Mao_{l}')))
    print('olhos:', [((e - piv) * K + CP['Cabeca'] + (0.4, 0, 1.0)).round(2).tolist() for e in olhos], 'raio', 0.0145 * K * 1.12)
    glb(f'{TMP}/bicho-curupira.glb', [('curupira', {'aspero': 0.62}, pecas[0]), ('rosto', {'aspero': 0.55}, junta(pecas[1:])), ('unha', {'aspero': 0.45}, junta(duro))], COSSOS)
    fecha('bicho-curupira', 0.27, 0.0005)



# ================================================================ boitatá
BN, BPASSO, BRAIO = 44, 13.0, 8.6  # ossos da espinha, distância entre eles e raio do pescoço
BOSSOS = [{'nome': 'Raiz', 'a': V3(0, 0, 0), 'b': V3(0, 0, 1), 'pai': None}, {'nome': 'Cabeca', 'a': V3(0, 0, 0), 'b': V3(0, 0, 1), 'pai': 'Raiz'}, {'nome': 'Queixo', 'a': V3(2, 0, -1.5), 'b': V3(2, 0, 0), 'pai': 'Cabeca'}]
BOSSOS += [{'nome': f'E{i}', 'a': V3(-8 - i * BPASSO, 0, 0), 'b': V3(-8 - i * BPASSO, 0, 1), 'pai': 'Raiz'} for i in range(BN)]
BQ = math.radians(15)  # a boca fica aberta no modelo, para os beiços não se fundirem


def cranio(P):
    P = P.copy(); P[..., 1] = np.abs(P[..., 1])
    d = capsula(P, (-26, 0, 0), (-4, 0, 0), BRAIO, BRAIO)
    d = une(d, elipse(P, (7, 0, 2.2), (15, 10.0, 6.6)), 4.0)
    d = une(d, elipse(P, (5, 7.4, 0.4), (9.5, 5.4, 6.0)), 3.0)   # as bochechas largas da sucuri
    d = une(d, elipse(P, (22, 0, 1.6), (13.5, 6.8, 4.6), 0.06), 3.5)
    d = une(d, elipse(P, (32.5, 0, 1.2), (4.2, 5.2, 3.7)), 2.0)
    d = une(d, capsula(P, (6.5, 6.6, 7.4), (19.5, 5.2, 6.5), 2.0, 1.2), 1.6)  # arcada dura sobre o olho
    d = une(d, capsula(P, (-3, 0, 8.0), (20, 0, 6.4), 1.8, 0.9), 2.4)
    d = np.maximum(d, -une(elipse(P, (14.2, 8.4, 3.9), (3.9, 3.4, 2.9)), elipse(P, (17.5, 8.2, 3.4), (2.5, 2.0, 1.4)), 0.6))
    d = np.maximum(d, -elipse(P, (34.4, 2.5, 3.0), (1.1, 0.8, 0.7)))
    # céu da boca: tira tudo o que fica abaixo da linha dos beiços, na frente da articulação
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; linha = -1.4 - 0.035 * (x - 4) + 0.9 * np.exp(-((x - 26) / 6) ** 2)
    baixo = np.maximum(z - linha, 0.5 + 5.5 * suave(4.5, 7.5, y) - x)  # o que está abaixo da linha e à frente da articulação
    return np.maximum(np.maximum(d, -baixo), -elipse(P, (17, 0, -1.6), (16.5, 5.6, 3.4)))


def queixada(P):
    Q = P.copy(); Q[..., 1] = np.abs(Q[..., 1]); x, z = Q[..., 0] - 2, Q[..., 2] + 1.5; c, s = math.cos(BQ), math.sin(BQ)
    Q[..., 0] = 2 + x * c - z * s; Q[..., 2] = -1.5 + x * s + z * c  # desfaz a abertura
    d = elipse(Q, (6, 0, -2.4), (12, 9.6, 5.0))
    d = une(d, elipse(Q, (20, 0, -2.6), (14.5, 6.6, 3.3)), 3.0)
    d = une(d, elipse(Q, (31.0, 0, -2.4), (3.9, 4.6, 2.6)), 1.6)
    d = np.maximum(d, Q[..., 2] + 1.7 + 0.035 * (Q[..., 0] - 4))
    d = np.maximum(d, -elipse(Q, (17, 0, -1.4), (15.5, 5.4, 2.6)))
    return np.maximum(d, 1.0 - Q[..., 0] - 3.0)


def cobra_corpo(P):
    d = np.minimum(cranio(P), queixada(P)); return d + 0.10 * ruido(P, 0.45, 2.0) * suave(2, 10, P[..., 0])


def boitata():
    V, F = do_volume(cobra_corpo, (-30, -15, -16), (39, 15, 13), 0.42, 0.6); x, y, z = V.T
    Pq = queixada(V) < cranio(V); W = np.zeros((len(V), len(BOSSOS))); IXB = {o['nome']: i for i, o in enumerate(BOSSOS)}
    nuca = suave(-13, 0, x); q = np.where(Pq, suave(-1, 5, x), 0.0); W[:, IXB['Queixo']] = q; W[:, IXB['Cabeca']] = (1 - q) * nuca
    u = np.clip((-x - 8) / BPASSO, 0, BN - 1.001); i0 = u.astype(int); f = u - i0; r = 1 - W.sum(1)
    for k in range(4):
        m = i0 == k; W[m, IXB[f'E{k}']] += (r * (1 - f))[m]; W[m, IXB[f'E{k + 1}']] += (r * f)[m]
    # alfa = brasa: por dentro da boca é fornalha
    C = np.tile([0.020, 0.014, 0.011, 0.0], (len(V), 1)); dentro = elipse(np.stack((x, np.abs(y), z), -1), (15, 0, -3.8), (17.5, 5.9, 5.2), -0.12); C[:, 3] = suave(0.9, -0.5, dentro) * suave(0.0, 5.0, x) * suave(33.5, 29, x)
    pecas = [peca(V, F, C, alisa(W, F, len(V), 3))]
    # corpo em anéis, do pescoço à ponta do rabo
    comp, n, m = 8 + BPASSO * (BN - 1), 190, 26; s_ = np.linspace(14, comp + 8, n); t = (s_ - 14) / (s_[-1] - 14)
    R = BRAIO + 0.02 + 6.8 * suave(0.0, 0.34, t) - 14.6 * np.maximum(0, (t - 0.42) / 0.58) ** 1.45; R = np.maximum(R, 0.25); ang = np.arange(m) / m * 2 * math.pi
    Vt = np.stack([np.repeat(-s_, m), (R[:, None] * np.sin(ang)).ravel(), (R[:, None] * np.cos(ang) * np.where(np.cos(ang) < 0, 0.90, 1.0)).ravel()], 1)
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m), indexing='ij'); a = (i * m + j).ravel(); b = (i * m + (j + 1) % m).ravel(); Ft = np.concatenate([np.stack((a, a + m, b), 1), np.stack((b, a + m, b + m), 1)])
    c_ = np.cross(Vt[Ft[0, 1]] - Vt[Ft[0, 0]], Vt[Ft[0, 2]] - Vt[Ft[0, 0]]); 
    if c_ @ (Vt[Ft[0, 0]] * (0, 1, 1)) < 0: Ft = Ft[:, ::-1]
    Wt = np.zeros((len(Vt), len(BOSSOS))); u = np.clip((-Vt[:, 0] - 8) / BPASSO, 0, BN - 1.0001); i0 = u.astype(int); f = u - i0; ll = np.arange(len(Vt)); b0 = IXB['E0']
    Wt[ll, b0 + i0] = 1 - f; Wt[ll, b0 + np.minimum(i0 + 1, BN - 1)] += f
    pecas.append(peca(Vt, Ft, (0.020, 0.014, 0.011, 0), Wt))
    # dentes curvos para trás, em duas fileiras
    duro = []
    for s in (1, -1):
        for k in range(9):
            x0 = 31 - k * 2.7; y0 = (5.6 * math.sqrt(max(0, 1 - ((x0 - 17) / 16.5) ** 2)) + 0.55) * s; h = 3.9 if k in (1, 2) else 2.6 - 0.12 * k
            for osso, z0, dz in (('Cabeca', -0.7 - 0.035 * (x0 - 4), -1), ('Queixo', -2.6, 1)):
                p, q_ = V3(x0, y0, z0), V3(x0 - h * 0.35, y0 * 0.97, z0 + dz * h * (1 if dz < 0 else 0.8))
                if osso == 'Queixo':
                    gira = lambda v: V3(2 + (v[0] - 2) * math.cos(BQ) + (v[2] + 1.5) * math.sin(BQ), v[1], -1.5 - (v[0] - 2) * math.sin(BQ) + (v[2] + 1.5) * math.cos(BQ)); p, q_ = gira(p), gira(q_)
                tt = np.linspace(0, 1, 5)[:, None]; pp = p * (1 - tt) + q_ * tt + np.array([0.5, 0, 0]) * (4 * tt * (1 - tt)); Vd, Fd, _ = tubo(pp, 0.55 * np.array([1, 0.9, 0.7, 0.42, 0.06]), 7)
                duro.append(peca(Vd, Fd, (0.30, 0.22, 0.12, 0), rigido(len(Vd), BOSSOS, osso)))
    # língua de duas pontas, deitada no queixo
    gq = lambda v: V3(2 + (v[0] - 2) * math.cos(BQ) + (v[2] + 1.5) * math.sin(BQ), v[1], -1.5 - (v[0] - 2) * math.sin(BQ) + (v[2] + 1.5) * math.cos(BQ))
    for s in (1, -1):
        pp = np.array([gq(q) for q in ((12, 0.35 * s, -2.6), (22, 0.35 * s, -1.6), (30, 0.4 * s, -0.9), (35, 1.3 * s, -0.8), (39, 2.8 * s, -1.6))]); Vd, Fd, _ = tubo(pp, np.array([1.1, 1.0, 0.8, 0.45, 0.08]), 8)
        duro.append(peca(Vd, Fd, (0.018, 0.006, 0.006, 0), rigido(len(Vd), BOSSOS, 'Queixo')))
    glb(f'{TMP}/bicho-boitata.glb', [('boitata', {'aspero': 0.5}, junta(pecas)), ('dente', {'aspero': 0.35}, junta(duro))], BOSSOS)
    fecha('bicho-boitata', 0.5, 0.0004)


for nome in PEDIDOS or ('mapinguari', 'curupira', 'boitata'):
    {'mapinguari': mapinguari, 'curupira': curupira, 'boitata': boitata}[nome]()
