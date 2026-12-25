"""Transfere captura de movimento (BVH da CMU, livre para uso comercial) para o esqueleto do personagem.
Só matemática (numpy); quem grava as chaves no Blender é o personagem.py."""
import numpy as np

def eixo(a, g):
    g = np.radians(g); c, s = np.cos(g), np.sin(g); o = np.zeros_like(c); u = np.ones_like(c)
    m = {'X': [[u,o,o],[o,c,-s],[o,s,c]], 'Y': [[c,o,s],[o,u,o],[-s,o,c]], 'Z': [[c,-s,o],[s,c,o],[o,o,u]]}[a]
    return np.moveaxis(np.array(m), -1, 0)

def le_bvh(p):
    J, pilha, L = [], [], open(p).read().split('\n'); k = 0
    while not L[k].startswith('MOTION'):
        t = L[k].split(); k += 1
        if not t: continue
        if t[0] in ('ROOT', 'JOINT'): J.append(dict(n=t[1], pai=pilha[-1] if pilha else -1, ch=[], fim=None)); pilha.append(len(J) - 1); alvo = 'off'
        elif t[0] == 'End': pilha.append(pilha[-1]); alvo = 'fim'
        elif t[0] == 'OFFSET': J[pilha[-1]][alvo] = np.array(t[1:], float)
        elif t[0] == 'CHANNELS': J[pilha[-1]]['ch'] = t[2:]
        elif t[0] == '}': pilha.pop()
    n = int(L[k + 1].split()[1]); D = np.array([l.split() for l in L[k + 3:k + 3 + n]], float)
    W, P, c = {}, {}, 0
    for i, j in enumerate(J):
        R = np.repeat(np.eye(3)[None], n, 0); off = np.repeat(j['off'][None], n, 0)
        for ch in j['ch']:
            v = D[:, c]; c += 1
            if ch.endswith('position'): off = off.copy(); off[:, 'XYZ'.index(ch[0])] += v
            else: R = R @ eixo(ch[0], v)
        if j['pai'] < 0: W[i], P[i] = R, off
        else: W[i] = W[j['pai']] @ R; P[i] = P[j['pai']] + (W[j['pai']] @ off[..., None])[..., 0]
    # Y para cima, olhando +Z  ->  Blender: Z para cima, olhando -Y
    C = np.array([[1,0,0],[0,0,-1],[0,1,0]], float); nomes = {j['n']: i for i, j in enumerate(J)}
    return {k: C @ W[i] @ C.T for k, i in nomes.items()}, {k: P[i] @ C.T for k, i in nomes.items()}, {j['n']: j for j in J}, C

def gira(a, b):
    """menor rotação que leva a direção a em b"""
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b
    if c < -.9999: return np.diag([-1., -1., 1.])
    K = np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3) + K + K @ K / (1 + c)

# osso do personagem -> (osso da captura, osso-filho que dá a direção de repouso)
MAPA = {'Hips': ('Hips', None), 'Spine': ('LowerBack', 'Spine'), 'Spine1': ('Spine', 'Spine1'), 'Spine2': ('Spine1', None), 'Neck': ('Neck', None), 'Head': ('Head', None)}
for L in ('Left', 'Right'):
    MAPA.update({L+'Shoulder': (L+'Shoulder', None), L+'Arm': (L+'Arm', L+'ForeArm'), L+'ForeArm': (L+'ForeArm', L+'Hand'), L+'Hand': (L+'Hand', None),
                 L+'UpLeg': (L+'UpLeg', L+'Leg'), L+'Leg': (L+'Leg', L+'Foot'), L+'Foot': (L+'Foot', None), L+'ToeBase': (L+'ToeBase', None)})

def clipe(p, rest, ini, fim, fps=30, ciclo=False, parado=True, frente=True):
    """rest: osso -> (matriz 3x3 de repouso, direção). Devolve {osso: rotações de mundo}, posição do quadril."""
    W, P, J, C = le_bvh(p); q = np.arange(ini, fim, 120 / fps).round().astype(int)
    esc = rest['Hips'][2] / np.median(P['Hips'][:, 2]); pos = P['Hips'][q] * esc
    ax = np.arange(len(q)); giro = np.eye(3)
    if frente:  # vira o clipe para a frente do personagem (-Y)
        f = (W['Hips'][q] @ np.array([0, -1., 0])); f = f[:, :2].mean(0)
        a = np.arctan2(-1, 0) - np.arctan2(f[1], f[0]); giro = np.array([[np.cos(a),-np.sin(a),0],[np.sin(a),np.cos(a),0],[0,0,1]])
    pos = pos @ giro.T
    if parado:  # o jogo é que move o personagem: tira o deslocamento, deixa o balanço
        for k in (0, 1): pos[:, k] -= np.polyval(np.polyfit(ax, pos[:, k], 1 if ciclo else 0), ax)
    R = {}
    for t, (s, filho) in MAPA.items():
        A = np.eye(3)
        if filho: A = gira(rest[t][1], C @ J[filho]['off'])
        R[t] = giro @ W[s][q] @ A @ rest[t][0]
        if t.endswith('Shoulder'): R[t] = giro @ W[s][q] @ eixo('Y', np.array([7. if t[0] == 'L' else -7.]))[0] @ rest[t][0]  # ombro relaxado
    if ciclo:  # emenda o fim no começo
        n = len(q); k = max(3, n // 5)
        for t in R:
            for i in range(k):
                w = (i + 1) / (k + 1) * .5; a, b = R[t][n - k + i].copy(), R[t][0]; m = a * (1 - w * 2 * .5) + b * w; u, _, v = np.linalg.svd(m); R[t][n - k + i] = u @ v
        d = pos[0] - pos[-1]
        for i in range(k): pos[n - k + i] += d * ((i + 1) / k)
    return R, pos

def acha_ciclo(p, a, b, lo, hi):
    """melhor par (início, fim) para um passo completo"""
    W, *_ = le_bvh(p); S = np.concatenate([W[k].reshape(len(W[k]), -1) for k in ('LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LeftArm','RightArm')], 1); m = (9e9, a, a + lo)
    for i in range(a, b - lo, 4):
        for n in range(lo, min(hi, b - i - 4), 2):
            e = np.abs(S[i] - S[i + n]).mean() + np.abs(S[i + 4] - S[i + n + 4 if i + n + 4 < len(S) else -1]).mean()
            if e < m[0]: m = (e, i, i + n)
    return m

def respira(R, pos, n=90):
    """postura parada: a média do passo (braços soltos, pernas retas) com respiração"""
    t = np.sin(np.arange(n) / (n - 1) * 2 * np.pi); S = {}
    for k, r in R.items():
        u, _, v = np.linalg.svd(r.mean(0)); m = u @ v
        a = {'Spine1': 1.0, 'Spine2': 1.4, 'LeftShoulder': 1.6, 'RightShoulder': 1.6, 'LeftArm': 1.2, 'RightArm': 1.2, 'Head': -.6}.get(k, 0)
        d = 1 if k.startswith('Left') else -1
        if k.endswith(('UpLeg', 'Leg', 'Foot', 'ToeBase')): m = eixo('Z', np.array([12. * d]))[0] @ eixo('Y', np.array([-4.5 * d]))[0] @ m if k.endswith(('Foot', 'ToeBase')) else eixo('Y', np.array([-4.5 * d]))[0] @ m
        elif k.endswith(('Arm', 'Hand')): m = eixo('X', np.array([13. if not k.endswith('ForeArm') else 8.]))[0] @ eixo('Y', np.array([-3. * d]))[0] @ m
        S[k] = eixo('X', t * a) @ m
    p = np.repeat(pos.mean(0)[None], n, 0); p[:, 2] += t * .002 - .004; p[:, :2] = 0; return S, p
