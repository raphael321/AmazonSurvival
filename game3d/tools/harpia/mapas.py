"""Passo 2 da harpia para o navegador: mapas físicos (cor com sulcos, normal, e oclusão/aspereza/metal) do corpo e das asas.
Uso: python mapas.py <malha.npz> <harpia_d.jpg> <harpia_asas_d.jpg> <pasta de saída>
O relevo do corpo é calculado no espaço 3D (cada pena nasce num ponto da pele e cobre a de trás), por isso não há emenda visível
entre as ilhas da textura. Convenção do glTF: verde do normal para cima; R oclusão, G aspereza, B metal."""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.spatial import cKDTree

NPZ, COR, ASAS, SAI = sys.argv[1:5]; N = 2048; FIM = 1024; rng = np.random.default_rng(11)
suave = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
un = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def grava(nome, cor, nx, ny, oc, asp):
    lado = lambda im, k=FIM: im.resize((k, k), Image.LANCZOS)
    lin = (np.clip(cor, 0, 255) / 255) ** 2.2; lin = np.clip(np.sqrt(lin ** 2 + .036 ** 2) * np.where(lin.mean(-1, keepdims=True) < .1, (1, 1, .98), 1), .036, .6); cor = lin ** (1 / 2.2) * 255   # faixa de luz do docs/12-padrao-visual.md
    lado(Image.fromarray(np.clip(cor, 0, 255).astype('u1'))).save(f'{SAI}/{nome}_cor.png')
    c = [np.asarray(Image.fromarray(x.astype('f4')).resize((FIM, FIM), Image.BOX)) for x in (nx, ny)]
    v = un(np.stack([c[0], c[1], np.ones_like(c[0])], -1)); Image.fromarray(np.round((v * .5 + .5) * 255).astype('u1')).save(f'{SAI}/{nome}_n.png')
    lado(Image.fromarray(np.clip(np.stack([oc, asp, np.zeros_like(oc)], -1) * 255, 0, 255).astype('u1')), 512).save(f'{SAI}/{nome}_orm.png')


# ---------- corpo: de que ponto da pele é cada ponto da textura ----------
m = np.load(NPZ); cor = np.asarray(Image.open(COR).convert('RGB').resize((N, N), Image.LANCZOS)).astype('f4')
uv = m['uv'].astype(float) * N; uv[..., 1] = N - uv[..., 1]; tri = m['tri']
dono = np.full((N, N), -1, 'i4'); bar = np.zeros((N, N, 3), 'f4')
for k, (a, b, c) in enumerate(uv):
    x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1
    x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, N), min(y1, N); det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if abs(det) < 1e-9 or x1 <= x0 or y1 <= y0: continue
    X, Y = np.arange(x0, x1)[None] + .5, np.arange(y0, y1)[:, None] + .5
    q = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / det; r = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / det
    d = (q >= -1e-4) & (r >= -1e-4) & (q + r <= 1.0001); dono[y0:y1, x0:x1][d] = k; bar[y0:y1, x0:x1][d] = np.stack(np.broadcast_arrays(1 - q - r, q, r), -1)[d]
M = dono >= 0; T = tri[dono[M]]; Bc = bar[M][..., None]
mistura = lambda a: (a[T] * Bc).sum(1)
P, Nn = mistura(m['pos']), un(mistura(m['nor'])); W = m['W']; nomes = list(m['nomes']); peso = lambda *n: mistura(sum(W[:, nomes.index(x)] for x in n)[:, None])[:, 0]
# metros por ponto da textura, em cada direção
e1, e2 = m['pos'][tri[:, 1]] - m['pos'][tri[:, 0]], m['pos'][tri[:, 2]] - m['pos'][tri[:, 0]]; u1, u2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]; dt = u1[:, 0] * u2[:, 1] - u2[:, 0] * u1[:, 1]; dt = np.where(abs(dt) < 1e-6, 1e-6, dt)[:, None]
mu, mv = [np.clip(np.linalg.norm(x, axis=1), 1e-4, 4e-3)[dono[M]] for x in ((e1 * u2[:, 1:] - e2 * u1[:, 1:]) / dt, (e2 * u1[:, :1] - e1 * u2[:, :1]) / dt)]
print('textura coberta', round(M.mean(), 3), 'mm por ponto', round(float(np.median(mu)) * 1000, 2), round(float(np.median(mv)) * 1000, 2))

# ---------- partes: penas, bico, garras, patas, olhos ----------
C = cor[M]; claro = C.mean(1); pata = (C[:, 0] - C[:, 2] > 55); cab, pe = peso('Head_0', 'Head_1'), peso('Foot_Left_0', 'Foot_Left_1', 'Foot_Right_0', 'Foot_Right_1')
ij = np.stack(np.nonzero(M), 1); acha = lambda x, y: P[np.argmin(((ij - np.array([y, x])) ** 2).sum(1))]
olhos = [acha(870, 812), acha(1082, 1510)]   # onde os olhos estão pintados na textura
cabeca = P[cab > .8]; bico_p = cabeca[np.argmin(cabeca[:, 1])]
do = np.min([np.linalg.norm(P - o, axis=1) for o in olhos], axis=0); olho = do < .0125
bico = (cab > .8) & (P[:, 1] < bico_p[1] + .078) & (claro < 105) & (P[:, 2] < olhos[0][2] + .012) & ~olho
ta = cKDTree(P[pata][::7]); garra = (pe > .5) & (claro < 95) & (ta.query(P)[0] < .05) & (peso('Foot_Left_1', 'Foot_Right_1') > .5)
crista = (cab > .8) & (P[:, 2] > olhos[0][2] + .035) & (claro < 130)
print('bico', bico_p.round(3), 'olhos', np.round(olhos, 3).tolist(), 'partes', {k: int(v.sum()) for k, v in dict(pata=pata, bico=bico, garra=garra, crista=crista, olho=olho).items()})

# para onde as penas correm: para trás no corpo, saindo do bico na cabeça, ao longo da perna na coxa
F = np.tile(np.array([0, 1., -.12]), (len(P), 1)); sai = un(P - (bico_p + np.array([0, .03, .0]))); F = F * (1 - cab[:, None]) + sai * cab[:, None]
os_ = {n: o for n, o in zip(m['osso_nome'], m['ossos'])}; perna = os_['Foot_Left_0'][3:] - os_['Foot_Left_0'][:3]; perna[0] = 0; F = un(F * (1 - pe[:, None]) + un(perna) * pe[:, None])
tam = .029 - .013 * suave(cab * 1.2) - .008 * suave(pe); tam = np.where(pata, .0062, tam)

# ---------- cada pena é um ponto na pele; a da frente cobre a de trás ----------
def semeia(quais):
    ids = rng.permutation(np.nonzero(quais)[0])[:260000]; tr = cKDTree(P[ids]); vivo = np.ones(len(ids), bool); fica = []
    for i in range(len(ids)):
        if vivo[i]: fica.append(ids[i]); vivo[tr.query_ball_point(P[ids[i]], tam[ids[i]] * .78)] = False
    return np.array(fica)
h = np.zeros(len(P)); tom = np.ones(len(P)); borda = np.zeros(len(P)); pena = ~(pata | bico | garra | olho | crista)
S = semeia(pena); tr = cKDTree(P[S]); Fs = un(F[S] - Nn[S] * (F[S] * Nn[S]).sum(1, keepdims=True)); Ls = np.cross(Nn[S], Fs); tint = rng.normal(0, 1, len(S)); print('penas no corpo', len(S))
idx = np.nonzero(pena)[0]
for a in range(0, len(idx), 200000):
    I = idx[a:a + 200000]; p = P[I]; _, k = tr.query(p, 16); r = p[:, None] - P[S][k]; s = tam[S][k]; u = (r * Fs[k]).sum(-1) / (s * 2.1); v = (r * Ls[k]).sum(-1) / (s * .80)
    fio = v * s * .80 / .0026 * (1 - .22 * np.clip(u, 0, 1)); q = np.floor(fio); sorte = np.abs(np.sin(q * 12.9898 + k * 78.233) * 43758.5453) % 1; ue = u / (1 - .34 * sorte)   # cada fio acaba num comprimento
    t = np.clip(ue, 0, 1); perf = np.sqrt(np.clip(1 - np.clip((t - .35) / .65, 0, 1) ** 2, 0, 1)); dentro = (u > -.25) & (ue < 1) & (abs(v) < perf) & ((Nn[I][:, None] * Nn[S][k]).sum(-1) > .3)
    j = np.where(dentro, u, -9).argmax(1); l = np.arange(len(I)); ok = dentro.any(1); u, v, s, perf, ue, sorte, fio = u[l, j], np.abs(v[l, j]), s[l, j], np.maximum(perf[l, j], .05), ue[l, j], sorte[l, j], fio[l, j]
    onda = np.cos(2 * np.pi * (fio - np.floor(fio) - .5)); falta = np.minimum(perf - v, (1 - ue) * 1.6)      # distância até a beirada da pena
    alto = s * (.018 + .042 * np.clip(u, 0, 1) - .030 * v ** 2) * suave(falta / .38 + .25) + .00013 * onda + .00016 * sorte
    h[I] = np.where(ok, alto, 0); tom[I] = np.where(ok, (.80 + .30 * suave(np.clip(u, 0, 1) * 1.1)) * (1 + .07 * tint[k[l, j]] + .08 * (sorte - .5) + .02 * onda), .82); borda[I] = np.where(ok, np.clip(1 - falta / .30, 0, 1) * (u > .35), 0)
# patas: placas; bico e garras: lisos com estrias de crescimento; crista: barbas ao longo da pena
Sp = semeia(pata); dd, _ = cKDTree(P[Sp]).query(P[pata], 2); h[pata] = .00055 * suave((dd[:, 1] - dd[:, 0]) / .0028) + .0001 * np.sin(P[pata] @ np.array([900, 1400, 1100.])); tom[pata] = .84 + .14 * suave((dd[:, 1] - dd[:, 0]) / .0024) + .05 * np.sin(P[pata] @ np.array([90, 60, 75.]))
h[bico] = .00005 * np.sin(np.linalg.norm(P[bico] - bico_p, axis=1) * 2 * np.pi / .0045); h[garra] = .00005 * np.sin((P[garra] @ un(perna)) * 2 * np.pi / .004)
La = np.cross(Nn, F); h[crista] = .00016 * np.sin((P * F).sum(1) * 2 * np.pi / .003 + 9 * np.sin((P * La).sum(1) * 220))[crista]; tom[crista] = 1 + .05 * np.sin((P * F).sum(1) * 2 * np.pi / .003)[crista]

# relevo pintado na cor original (olheira, sulcos do bico) também conta, só dentro de cada parte
lum = np.zeros((N, N)); lum[M] = claro; peso_m = gaussian_filter(M.astype(float), 5); alta = lum - gaussian_filter(lum, 5) / np.maximum(peso_m, 1e-3); h += np.clip(alta[M], -14, 14) * .000012 * (bico | garra | pata | (cab > .8))
H = np.zeros((N, N)); H[M] = h; ii = distance_transform_edt(~M, return_distances=False, return_indices=True); cheio = lambda a: a[tuple(ii)]
H = cheio(H); gx, gy = np.gradient(H, axis=1), np.gradient(H, axis=0); G = np.zeros((N, N, 2)); G[M] = np.stack([-gx[M] / mu, gy[M] / mv], 1); G = np.clip(cheio(G), -1.3, 1.3)
fundo = np.zeros((N, N)); fundo[M] = h / np.maximum(tam, .008); fundo = cheio(fundo); sulco = np.clip(gaussian_filter(fundo, 9) - fundo, 0, .05) / .05; eo = np.zeros((N, N)); eo[M] = olho; eo = cheio(eo) > .5; sulco[eo] = 0; oc = 1 - .6 * sulco
A = np.zeros((N, N)); A[M] = np.select([olho, bico, garra, pata, crista], [.06, .34, .38, .55, .58], np.where(claro < 120, .76, .80)) + np.where(pena, .05 * (tom - 1) / .05 * .5, 0); A = cheio(A) + .12 * sulco * (cheio(A) > .4)
G[eo] = 0
tt = np.ones((N, N)); tt[M] = tom; bb = np.zeros((N, N)); bb[M] = borda * (claro < 120); K = cheio(cor) * (cheio(tt) * (1 - .22 * sulco) * np.where(eo, 1.35, 1))[..., None]; lz = K.mean(-1, keepdims=True); K = np.where((K[..., :1] - K[..., 2:] > 45), lz + (K - lz) * .95, K); K = K + (np.array([112, 114, 118.]) - K) * (.55 * cheio(bb))[..., None]
grava('corpo', K, G[..., 0], G[..., 1], oc, A)

# ---------- asas: uma pena por quadro (ver harpia_penas.py) ----------
def ruido(h_, w, ny, nx): return np.asarray(Image.fromarray(rng.random((ny, nx)).astype('f4')).resize((w, h_), Image.BICUBIC))
cor = np.asarray(Image.open(ASAS).convert('RGB')).astype('f4'); H = np.zeros((N, N)); A = np.full((N, N), .66); Fd = np.zeros((N, N)); esc = np.ones((N, N))
def pena_h(alt, comp, larg):
    """relevo em metros de uma pena de comp x larg: haste, barbas, curvatura e algumas falhas nas barbas"""
    w = 256; t = np.linspace(1, 0, alt)[:, None] * np.ones((1, w)); u = np.linspace(-1, 1, w)[None] * np.ones((alt, 1)); a = abs(u)
    f = t * comp - a * larg * .5 * 1.15 + .0012 * (ruido(alt, w, 12, 5) - .5); b = np.sin(2 * np.pi * f / .0027) * (.35 + .65 * ruido(alt, w, 30, 6)); falha = np.zeros((alt, w))
    for sx in (-1, 1):
        for _ in range(3):   # barbas que se separam na beirada
            c = rng.uniform(.25, .95) * comp; ate = rng.uniform(.35, .7); falha = np.maximum(falha, np.clip(1 - abs(f - c + .5 * larg * .5) / (.0016 * np.clip((a - ate) / (1 - ate), 0, 1) + 1e-6), 0, 1) * (u * sx > ate))
    haste = np.clip(1 - (a / (.055 * (1.15 - t))) ** 2, 0, 1) ** .5
    return .00009 * b * (1 - haste) + .0011 * haste * (1.1 - t) - .0050 * a ** 2 * (larg / .07) - .0007 * falha, b, haste, falha
for y, alt, comp, larg in ((0, 1024, .40, .074), (1024, 512, .10, .044), (1536, 512, .10, .044)):
    for c in range(8):
        cc, ll = (.40, .072) if y == 1024 and c > 5 else (comp, larg); hh, b, haste, falha = pena_h(alt, cc, ll); s = np.s_[y:y + alt, c * 256:c * 256 + 256]
        g = np.stack([-np.gradient(hh, axis=1) / (ll / 256), np.gradient(hh, axis=0) / (cc / alt)], -1); Fd[s] = np.clip(g[..., 0], -1, 1); H[s] = np.clip(g[..., 1], -1, 1)
        escuro = cor[s].mean(-1) < 120; A[s] = np.where(escuro, .84, .82) + .05 * b - .10 * haste + .1 * falha; esc[s] = (1 + .04 * b) * (1 - .3 * falha) * (1 + .25 * haste * escuro)
for c in (0, 1): s = np.s_[1536:2048, c * 256:c * 256 + 256]; Fd[s] = H[s] = 0; A[s] = .72; esc[s] = 1   # pele entre as penas
# contraste que se lê de longe: base da pena escura, ponta com borda clara, barras bem separadas do fundo
t = np.zeros((N, N))
for y, alt in ((0, 1024), (1024, 512), (1536, 512)): t[y:y + alt] = np.linspace(1, 0, alt)[:, None]
a = np.abs(np.tile(np.linspace(-1, 1, 256), 8))[None] * np.ones((N, 1)); lum = cor.mean(-1); escuro = lum < 120; cob = np.zeros((N, N), bool); cob[1024:1536, :1536] = True
esc *= np.where(cob, .62 + .40 * suave(t * 1.3), 1); esc *= np.where(escuro & ~cob, np.interp(lum, [30, 38, 48, 60], [.62, .68, .98, 1.05]), 1); fr = np.clip((np.maximum(a, (t - .8) / .2) - .80) / .2, 0, 1) * (cob & escuro)
cor = cor + (np.array([128, 129, 131.]) - cor) * (.32 * fr)[..., None]
grava('asas', cor * esc[..., None], Fd, H, np.clip(esc, .5, 1), A)
