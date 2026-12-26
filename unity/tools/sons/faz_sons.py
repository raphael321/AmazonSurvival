"""
Faz todos os sons do jogo a partir de gravações livres (fontes.json) e de síntese por código.
Uso:  python3 baixa.py PASTA_BRUTA   (uma vez)
      python3 faz_sons.py PASTA_BRUTA [filtro]
Saída: unity/Assets/AmazonSurvival/Sons/*.ogg. Só precisa de numpy e ffmpeg.
Nomes: "passo_folha_1", "passo_folha_2"... são variações do mesmo som; o jogo sorteia entre elas.
"""
import os, subprocess, sys, zlib
import numpy as np
from concurrent.futures import ProcessPoolExecutor

SR = 44100
AQUI = os.path.dirname(os.path.abspath(__file__))
SAIDA = os.path.join(AQUI, '../../Assets/AmazonSurvival/Sons')
BRUTO = sys.argv[1] if len(sys.argv) > 1 else 'bruto'
rng = np.random.default_rng(7)

# ---------- ferramentas ----------
def le(nome, ini=0, dur=None, vel=1., canais=1):
    """Lê um trecho; vel < 1 deixa mais grave e mais longo, como um bicho maior."""
    f = next(os.path.join(BRUTO, nome + e) for e in ('.flac', '.mp3') if os.path.exists(os.path.join(BRUTO, nome + e)))
    c = ['ffmpeg', '-v', 'error', '-ss', str(ini)] + (['-t', str(dur)] if dur else []) + ['-i', f, '-ac', str(canais), '-ar', str(int(SR / vel)), '-f', 'f32le', '-']
    x = np.frombuffer(subprocess.run(c, capture_output=True, check=True).stdout, np.float32).astype(float)
    assert len(x) > 100, nome
    return x if canais == 1 else x.reshape(-1, 2)
def n(s): return int(round(s * SR))
def filtra(x, hp=0, lp=0, ordem=2):
    """Passa-alta e passa-baixa suaves (Butterworth de fase zero) no domínio da frequência."""
    m = len(x) + n(.05); F = np.fft.rfft(x, m, axis=0); f = np.fft.rfftfreq(m, 1 / SR); g = np.ones_like(f)
    if hp: g *= 1 / np.sqrt(1 + (hp / np.maximum(f, 1e-3)) ** (2 * ordem))
    if lp: g *= 1 / np.sqrt(1 + (f / lp) ** (2 * ordem))
    return np.fft.irfft(F * (g if x.ndim == 1 else g[:, None]), m, axis=0)[:len(x)]
def limpa(x, forca=2., q=.2, piso=.04):
    """Tira o chiado de fundo: o que em cada faixa não passa do nível mais comum é abaixado."""
    if x.ndim == 2: return np.stack([limpa(x[:, 0], forca, q, piso), limpa(x[:, 1], forca, q, piso)], 1)
    w, h = 2048, 512; j = np.sqrt(np.hanning(w + 1)[:w]); y = np.pad(x, (w, 2 * w)); k = np.arange(0, len(y) - w, h)
    F = np.fft.rfft(np.stack([y[i:i + w] for i in k]) * j, axis=1); A = np.abs(F)
    ruido = np.quantile(A[4:-6], q, axis=0) * forca; g = np.clip(1 - (ruido / (A + 1e-9)) ** 2, piso, 1)
    g[1:-1] = (g[:-2] + 2 * g[1:-1] + g[2:]) / 4; g[:, 1:-1] = (g[:, :-2] + 2 * g[:, 1:-1] + g[:, 2:]) / 4
    q2 = np.fft.irfft(F * g, w, axis=1) * j; s = np.zeros(len(y))
    for i, a in zip(k, q2): s[i:i + w] += a
    return s[w:w + len(x)] / 2
def borda(x, a=.004, b=.03):
    x = x.copy(); a, b = max(2, n(a)), max(2, n(b)); r = np.sin(np.linspace(0, np.pi / 2, a)) ** 2; d = np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    if x.ndim == 2: r, d = r[:, None], d[:, None]
    x[:a] *= r; x[-b:] *= d; return x
def soma(dur, *cam):
    """Junta camadas (som, atraso em segundos, ganho)."""
    y = np.zeros(n(dur))
    for x, t, g in cam:
        i = n(t); x = x[:max(0, len(y) - i)]; y[i:i + len(x)] += x * g
    k = n(min(.04, dur / 5)); y[-k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2; return y
def pico(x, v=1.): return x * v / max(np.abs(x).max(), 1e-9)
def satura(x, k): return np.tanh(pico(x) * k) / np.tanh(k)
def energia(x, jan=.05):
    m = x if x.ndim == 1 else x.mean(1); k = max(1, n(jan)); c = np.cumsum(np.pad(m * m, (k, 0))); return np.sqrt(np.maximum(c[k:] - c[:-k], 0) / k)
def nivel(x, db, teto=-2.5):
    """Iguala o volume percebido (a parte mais forte, com menos peso nos graves) e segura os picos."""
    f = filtra(x, hp=180, ordem=1); e = energia(f, min(.2, len(x) / SR / 2)); x = x * 10 ** (db / 20) / max(e.max(), 1e-9); t = 10 ** (teto / 20)
    joelho = t * .7; a = np.abs(x); return np.where(a > joelho, np.sign(x) * (joelho + (t - joelho) * np.tanh((a - joelho) / (t - joelho))), x)
def mata(x, dur=1.6, molhado=.25, lp=2600, cauda=None):
    """Eco de mata fechada: reflexões difusas em troncos, sem parede."""
    r = np.random.default_rng(3); m = n(dur); ir = r.normal(size=m) * np.exp(-np.arange(m) / SR * 5.2 / dur) * np.minimum(1, np.arange(m) / n(.03)); ir = filtra(ir, 200, lp)
    ir /= np.sqrt((ir ** 2).sum()); L = len(x) + m; w = np.fft.irfft(np.fft.rfft(x, L) * np.fft.rfft(ir, L), L); y = np.pad(x, (0, m)) * (1 - molhado * .5) + w * molhado
    return borda(y[:n(cauda) if cauda else L], .001, .25)
def ruido(dur, cor=0.):
    """Ruído; cor 0 = branco, 1 = rosa, 2 = marrom."""
    m = n(dur); F = np.fft.rfft(rng.normal(size=m)); f = np.fft.rfftfreq(m, 1 / SR); F[1:] /= f[1:] ** (cor / 2); F[0] = 0; return pico(np.fft.irfft(F, m))
def lento(dur, passo, a, b):
    """Curva que passeia devagar entre a e b e termina onde começou."""
    k = max(3, int(round(dur / passo))); p = rng.uniform(a, b, k); p = np.append(p, p[0]); t = np.linspace(0, k, n(dur), endpoint=False); i = t.astype(int); u = t - i; u = u * u * (3 - 2 * u); return p[i] * (1 - u) + p[i + 1] * u
def ciclo(x, cruz=3.):
    """Cruza o fim com o começo para o som repetir sem emenda."""
    c = n(cruz); t = np.linspace(0, np.pi / 2, c); a, b = np.sin(t), np.cos(t)
    if x.ndim == 2: a, b = a[:, None], b[:, None]
    y = x[:-c].copy(); y[:c] = x[:c] * a + x[-c:] * b; return y
def batidas(x, quantas, dur, vao=.25, antes=.012, jan=.012, dist=None):
    """Acha os golpes numa gravação e devolve os mais típicos (nem o mais fraco, nem o estourado)."""
    e = energia(x, jan); g = n(dist or vao); ps = []; r = e.copy()
    while len(ps) < 60:
        i = int(r.argmax())
        if r[i] < e.max() * .12 or r[i] <= 0: break
        ps.append((r[i], i)); r[max(0, i - g):i + g] = 0
    ps = [p for p in ps if p[1] > n(antes) and p[1] + n(dur) < len(x)]; med = np.median([p[0] for p in ps]); ps.sort(key=lambda p: abs(np.log(p[0] / med))); esc = sorted(ps[:quantas], key=lambda p: p[1])
    out = []
    for v, i in esc:
        lim = e[i] * .15; j = i
        while j > max(0, i - g // 2) and e[j] > lim: j -= 16
        j = max(0, j - n(antes)); out.append(borda(x[j:j + n(dur)], .003, dur * .45))
    assert len(out) == quantas, (len(out), quantas); return out
def baque(dur, f0, f1, cai=6.):
    t = np.arange(n(dur)) / SR; f = f1 + (f0 - f1) * np.exp(-t * 22); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * cai) * np.minimum(1, (dur - t) / (dur * .3))
def modos(dur, fs, cai, gs):
    t = np.arange(n(dur)) / SR; return pico(sum(g * np.sin(2 * np.pi * f * t + i) * np.exp(-t * c) for i, (f, c, g) in enumerate(zip(fs, cai, gs))) * np.minimum(1, (dur - t) / (dur * .3)))
def treme(x, hz, fundo):
    """Garganta: a amplitude pulsa rápido e irregular."""
    m = len(x) / SR; t = np.cumsum(hz * (1 + .25 * (lento(m, .15, -1, 1)[:len(x)]))) / SR; return x * (1 - fundo * (.5 + .5 * np.sin(2 * np.pi * t)) ** 2)

# ---------- os sons ----------
F = {}
def som(nome, db=-16, loop=False, q=5):
    def d(f): F[nome] = (f, db, loop, q); return f
    return d

def realca(x, *pontos):
    """Equalizador: pares (frequência, dB), ligados por uma curva suave."""
    X = np.fft.rfft(x, axis=0); f = np.maximum(np.fft.rfftfreq(len(x), 1 / SR), 20); g = np.interp(np.log(f), [np.log(p[0]) for p in pontos], [p[1] for p in pontos])
    return np.fft.irfft(X * (10 ** (g / 20))[:, None], len(x), axis=0)

# mata: um chão de insetos por hora do dia; os cantos entram soltos, em volta do jogador
@som('amb_dia', -22, True)
def _():
    a = filtra(le('dia_tambopata', 200, 62, canais=2), 160, ordem=3); b = filtra(le('dia_tauary', 128, 62, canais=2), 900, ordem=3)
    # os insetos agudos tomavam 80% da energia: sem baixá-los, a mata vira um chiado que cansa e esconde as aves
    return ciclo(realca(a / a.std() + .45 * b / b.std(), (250, 0), (3000, 0), (5500, -9), (7000, -14), (10000, -14), (14000, -10)))
@som('amb_noite', -21, True)
def _():
    a = filtra(le('noite_peten', 200, 62, canais=2), 250, ordem=3); b = filtra(le('noite_lagoa', 4, 62, canais=2), 1800, ordem=3); c = filtra(le('noite_coruja', 100, 62, canais=2), 1500, ordem=3)
    return ciclo(realca(a / a.std() + .55 * b / b.std() + .35 * c / c.std(), (250, 0), (2500, 0), (3500, -6), (5500, -9), (7500, -14), (12000, -12)))
@som('amb_vento', -23, True)
def _():
    d = 36; l = []
    for _ in range(2):
        r = ruido(d, 1.); forca = lento(d, 4.5, .15, 1); l.append(filtra(r, 140, 700) * forca * 1.5 + filtra(r, 900, 4200) * forca ** 2 * .9)
    f = limpa(filtra(le('VEGETree_CU_Drag_Also_For_Body', .4, 8.2, .8), 900, 9000), 1.2); f = np.resize(f, n(d)); y = np.stack(l, 1); y /= y.std(); q = lento(d, 4.5, .1, 1) ** 2; return ciclo(y * .7 + np.stack([f, np.roll(f, n(3.1))], 1) / f.std() * q[:, None] * .7, 4)
@som('amb_rio', -21, True)
def _():
    a = filtra(le('rio_mindo', 6, 44, canais=2), 160, 4200, 1); return ciclo(a / a.std() / lento(44, 6, .85, 1.2)[:, None])
@som('amb_corredeira', -21, True)
def _():
    a = filtra(le('rio_mindo', 150, 34, canais=2), 100); b = filtra(le('WATRFlow_MCU_Rapid_Rushing_Looped', 0, 29), 200); b = np.resize(b, len(a)); return ciclo(a / a.std() + .3 * (b / b.std())[:, None])
@som('amb_fundo', -20, True)
def _():
    d = 30; r = filtra(ruido(d, 2.), 40, 260); r = r / r.std() * lento(d, 3, .6, 1); b = le('WATRBubl_CU_Bathtub_Bubbles', .2, 6.6, .55); b = filtra(borda(b, .3, .6), 120, 1100); y = r.copy()
    for t, g in ((1.5, .9), (13, .6), (20, .7)): i = n(t); m = min(len(b), len(y) - i); y[i:i + m] += (b / b.std())[:m] * g
    return ciclo(y)
@som('fogo', -20, True)
def _():
    a = filtra(le('FIRECrkl_CU_Small_Crackling_Simulated', 6, 22), 300); b = filtra(le('FIREBurn_CU_Campfire_Crackling', 4, 22), 70, 1800); return ciclo(a / a.std() + .8 * b / b.std(), 2)

# cantos soltos, gravados na Amazônia (e bugio na América Central, mesma família)
def canto(nome, db, arq, ini, dur, hp, lp, forca=2.2, eco=.3):
    F[nome] = (lambda: mata(borda(limpa(filtra(le(arq, ini, dur), hp, lp, 4), forca), .08, .25), 1.5, eco), db, False, 5)
canto('dia_japu_1', -20, 'dia_yarina', 12.2, 1.6, 480, 9000); canto('dia_japu_2', -20, 'dia_yarina', 27.7, 1.5, 480, 9000); canto('dia_japu_3', -20, 'dia_yarina', 219.1, 1.5, 480, 9000)
canto('dia_ave_1', -23, 'dia_yarina', 203.8, 7.2, 1300, 5000); canto('dia_ave_2', -23, 'dia_yarina', 220.6, 5.6, 1300, 5000); canto('dia_ave_3', -23, 'dia_yarina', 176.4, 6.8, 1300, 5000)
canto('dia_pombo_1', -24, 'dia_yarina', 149.9, 4.4, 430, 1400); canto('dia_pombo_2', -24, 'dia_yarina', 16.7, 2.2, 430, 1400)
canto('dia_picapau_1', -21, 'dia_tauary', 244.2, 2.0, 250, 6000, 2.2, .1); canto('dia_picapau_2', -21, 'dia_tauary', 240.8, 1.5, 250, 6000, 2.2, .1)
canto('dia_cigarra', -27, 'dia_chorrera', 105.0, 2.6, 2000, 9000, 1.2, .2)
canto('dia_zogue', -22, 'zogzog', 3.6, 10, 220, 3000, 1.6)
canto('dia_bugio_1', -19, 'bugio_panama', 1.7, 4.4, 200, 4000); canto('dia_bugio_2', -19, 'bugio_panama', 107.7, 8, 200, 4000)
canto('noite_ra_1', -25, 'noite_lagoa', 6, 3.4, 2200, 9000, 1.5, .15); canto('noite_ra_2', -25, 'noite_lagoa', 12.5, 3, 2200, 9000, 1.5, .15)
canto('noite_sapo_1', -23, 'noite_sapos', 49.8, 5.2, 420, 1700); canto('noite_sapo_2', -23, 'noite_sapos', 134.2, 4, 420, 1700)
# harpia: assobio de um gavião de verdade, na metade da velocidade (ave maior, som mais grave)
def assobio(*ts): return mata(soma(len(ts) * 3.1, *[(pico(borda(limpa(filtra(le('gaviao', t, 1.75, .6), 1700, 9000, 4), 2.2, .1), .12, .3)), i * 3.1, 1 - .15 * i) for i, t in enumerate(ts)]), 1.2, .1, 4000)
som('harpia_1', -20)(lambda: assobio(2.0, 11.7)); som('harpia_2', -20)(lambda: assobio(23.45))

# passos por tipo de chão
def serie(nome, db, quantas, cria):
    feito = {}
    def pega(i):
        if 'v' not in feito: feito['v'] = cria()
        return feito['v'][i]
    for i in range(quantas): F[f'{nome}_{i + 1}'] = ((lambda i=i: pega(i)), db, False, 4)
def passada(arq, ini, dur, q, d, hp, lp=0, forca=1.6, corpo=.3, vel=1.):
    """Passos de uma caminhada gravada: tira o fundo, recorta os mais típicos e devolve um pouco do peso do pé."""
    x = limpa(filtra(le(arq, ini, dur, vel), hp, lp, 3), forca, .3, .02)
    return [soma(d, (pico(b), 0, 1), (baque(.1, 105 - 4 * i, 62, 36), .01, corpo * .3)) for i, b in enumerate(batidas(x, q, d, .34, .04, .03))]
def folha(): return passada('p_folhas_berlim', 40, 60, 6, .46, 260)
serie('passo_folha', -18, 6, folha)
serie('passo_capim', -21, 6, lambda: passada('p_folhas_it', 1, 16, 6, .4, 350, 5200, 1.8, .4))
serie('passo_areia', -21, 5, lambda: passada('p_praia', 300, 70, 5, .42, 250, 4200, 1.6, .5))
serie('passo_pedra', -18, 6, lambda: passada('p_cascalho', 10, 50, 6, .4, 260, 0, 1.6, .35))
def madeira():
    x = filtra(le('FEETHmn_Footsteps_On_Wood_Simulated', 0, 8.8), 70, 5000); return [soma(.36, (pico(b), 0, 1), (baque(.2, 130, 85, 24), 0, .5)) for b in batidas(x, 6, .36, .45)]
serie('passo_madeira', -17, 6, madeira)
def agua_curta(vel, dur, q, lp):
    r = []
    for i in range(q):
        v = vel * (.88 + .07 * i); p = le('WATRSplsh_CU_Water_Splash_Small', .02 * i, 1.2, v); g = le('WATRSplsh_Water_Splash_Big_Dive_Into_Water_Person_or_Animal', .05 + .35 * i, 1, v * 1.15)
        r.append(borda(filtra(soma(dur, (pico(borda(p, .01, .2)), 0, 1), (pico(borda(g, .03, .3)), .03, .7)), 160, lp), .01, dur * .5))
    return r
serie('passo_agua', -18, 5, lambda: agua_curta(1.35, .45, 5, 6000))
def lama():
    x = limpa(filtra(le('p_lama_mid', 0, 3.3), 120), 1.4, .3); a = agua_curta(.9, .3, 5, 1800); r = []
    for i, (t, v) in enumerate(((.08, 1), (.62, 1), (2.17, 1), (2.8, 1), (2.17, .88))):
        b = x[n(t):n(t + .42)]; b = np.interp(np.arange(0, len(b) - 1, v), np.arange(len(b)), b); r.append(soma(.44, (pico(borda(b, .01, .15)), 0, 1), (pico(a[i]), .06, .22), (baque(.12, 90, 50, 30), 0, .12)))
    return r
serie('passo_lama', -18, 5, lama)
def grande():
    c = filtra(le('FGHTBf_CU_Bodyfall_On_Grass', .1, .7, .55), 0, 1200); f = folha()
    return [soma(.95, (baque(.8, 70 - 6 * i, 34, 7), 0, 1), (pico(c), 0, .6), (pico(filtra(f[i], 0, 2500)), .03, .5)) for i in range(3)]
serie('passo_bicho', -17, 3, grande)
def bracada():
    r = []
    for i, k in enumerate((0, 2.6, 5.2, 7.4)):
        v = .8 + .025 * k; a = pico(borda(le('WATRSplsh_CU_Water_Splash_Small', .12, 1, v), .12, .5)); b = pico(borda(le('WATRSplsh_Water_Splash_Big_Dive_Into_Water_Person_or_Animal', .5 + .03 * k, 1, v), .2, .5)); c = pico(borda(le('WATRPour_Water', .6 + i, .8, .8), .2, .4))
        r.append(filtra(soma(1.1, (a, .1, .8), (b, 0, .8), (c, .15, .35)), 180, 5500))
    return r
serie('nado', -22, 4, bracada)
@som('mergulho', -17)
def _(): return borda(filtra(le('WATRSplsh_Water_Splash_Big_Dive_Into_Water_Person_or_Animal', 0, 2.6), 60), .005, .8)
@som('queda', -17)
def _(): return soma(.7, (pico(filtra(le('FGHTBf_CU_Bodyfall_On_Grass', .1, .8), 60)), 0, 1), (baque(.3, 110, 55, 14), .05, .8))

# golpes
def gira():
    x = le('SWSH_CU_Swishes_Big_Low', 0, 14.6, .9); return [filtra(b, 90, 5000) for b in batidas(x, 4, .32, .5, .06, .05)]
serie('golpe_ar', -22, 4, gira)
def lenha(q, dur, vel, hp=70): return batidas(filtra(le('lenha', 47, 74, vel), hp, 9000), q, dur, 1.2, .006, .01)
def mach():
    t = lenha(5, .34, .86); c = batidas(filtra(le('WOODImpt_CU_Board_Hits', 0, 10.8, .72), 90), 5, .2, .3)
    return [satura(soma(.42, (pico(t[i]), 0, 1), (pico(c[i]), .001, .5), (baque(.16, 150, 80, 26), 0, .45)), 1.5) for i in range(5)]
serie('machado', -14, 5, mach)
def faca():
    t = batidas(filtra(le('WOODImpt_CU_Board_Hits', 0, 10.8, 1.05), 200), 3, .2, .3); return [soma(.24, (pico(t[i]), 0, 1), (modos(.12, [540 + 40 * i, 910, 1650], [45, 60, 90], [1, .6, .4]), 0, .5)) for i in range(3)]
serie('corte', -17, 3, faca)
def pica():
    c = batidas(limpa(filtra(le('FEETHmn_MCU_Running_Rocky_Road', 0, 16.6), 500), 2.6, .3), 4, .24, .2); t = lenha(4, .16, 1.7, 500); r = []
    for i in range(4):
        m = modos(.09, [1880 + 130 * i, 2710 + 90 * i, 4020, 5640 + 200 * i], [130, 110, 150, 190], [.7, 1, .7, .5]); e = ruido(.02) * np.exp(-np.arange(n(.02)) / SR * 260)
        r.append(soma(.36, (pico(t[i]), 0, 1), (m, 0, .4), (e, 0, .5), (baque(.08, 260, 160, 50), 0, .4), (pico(c[i]), .035, .55)))
    return r
serie('picareta', -15, 4, pica)
def carne():
    b = batidas(filtra(le('FGHTImpt_CU_Boxing_Glove_Hits', 0, 50, .8), 60, 3500), 4, .3, .5); t = batidas(filtra(le('CLOTHImpt_CU_Swish_Impact_Fight', 0, 49), 200, 5000), 4, .2, .7)
    return [soma(.36, (pico(b[i]), 0, 1), (pico(t[i]), .0, .5), (baque(.2, 140, 65, 20), 0, .7)) for i in range(4)]
serie('acerto', -16, 4, carne)
@som('arvore_range', -17)
def _():
    d = 4.7; m = n(d); y = pico(filtra(le('VEGETree_Tree_Branches_Break', 3, 4.7 * .85, .85), 160)[:m]); y = np.pad(y, (0, m - len(y))) * np.linspace(.6, 1, m)
    est = batidas(filtra(le('WOODBrk_CU_Branch_Snaps_Crackles', 0, 11.6, .85), 150), 3, .3, .3) + batidas(filtra(le('WOODBrk_CU_Crackles_Snaps', 0, 6.3, .8), 150), 3, .3, .3); t = .02
    for i in range(16):
        e = est[rng.integers(len(est))]; j = n(t); k = min(len(e), m - j); y[j:j + k] += pico(e)[:k] * rng.uniform(.15, .45); t += .8 * .87 ** i + rng.uniform(.02, .25)
        if t > d - .4: break
    f = limpa(filtra(le('p_folhas_uk', 10, 8, .9), 350), 1.2); y += pico(np.resize(f, m)) * np.linspace(.1, 1, m) ** 2 * .9; return borda(y, .01, .15)
@som('arvore_bate', -11)
def _():
    d = 2.6; m = n(d); q = [pico(b) for b in batidas(filtra(le('WOODBrk_CU_Branch_Snaps_Crackles', 0, 11.6, .62), 90), 3, .5, .5) + batidas(filtra(le('VEGETree_Tree_Branches_Break', 0, 11.4, .7), 150), 5, .6, .5, .02, .03)]
    f = np.resize(filtra(le('p_folhas_uk', 10, 4, .75), 250, 6000), m); f = pico(f) * np.exp(-np.arange(m) / SR * 2.2)
    c = pico(filtra(le('FGHTBf_CU_Bodyfall_On_Grass', .1, .9, .6), 35, 1200)); g = pico(filtra(lenha(1, .34, .42)[0], 0, 2500))
    return satura(soma(d, (baque(.6, 80, 42, 9), 0, .6), (c, 0, 1), (g, .01, .9), (f, .02, .7), *[(b, .03 + .13 * i, .85 * .84 ** i) for i, b in enumerate(q)]), 1.3)
@som('arco_puxa', -25)
def _(): return borda(filtra(le('WOODFric_CU_Floorboard_Creak', 0, .8, 1.5), 300, 4000), .05, .15)
@som('arco_solta', -17)
def _():
    s = modos(.35, [118, 236, 356, 480, 730], [16, 18, 24, 30, 45], [1, .7, .5, .3, .2]); w = batidas(le('SWSH_CU_Stick_Small_Swishes_X4', 0, 3.6, 1.2), 1, .2, .4, .04, .03)[0]; return soma(.4, (s, 0, .6), (pico(w), .005, .9), (pico(ruido(.015)), 0, .35))
def crava():
    t = batidas(filtra(le('WOODImpt_CU_Board_Hits', 0, 10.8, 1.3), 180), 2, .16, .3); return [soma(.4, (pico(t[i]), 0, 1), (treme(modos(.35, [205 + 30 * i, 410, 640], [9, 14, 22], [1, .5, .3]), 24, .7), .01, .35)) for i in range(2)]
serie('flecha_crava', -18, 2, crava)

# mãos: colher, comer, beber, construir, fabricar
def colhe():
    x = limpa(filtra(le('VEGETree_Tree_Branches_Break', 0, 11.4, .9), 300, 5500), 2, .25); f = folha(); return [soma(.6, (pico(b), 0, .7), (pico(filtra(f[i], 300)), .06, .9), (pico(filtra(f[i + 1], 300)), .26, .5)) for i, b in enumerate(batidas(x, 4, .4, .6, .03, .05))]
serie('colhe', -22, 4, colhe)
@som('pega', -25)
def _(): return borda(filtra(le('CLOTHImpt_CU_Glove_Slap', 0, .3, .8), 150, 3500), .01, .15)
def come():
    x = limpa(filtra(le('FOODEat_Apple_Bite_Chewing', 0, 7.4), 200), 2.2, .3); a = borda(x[:n(.42)], .003, .1); b = borda(x[n(.76):n(1.1)], .003, .1); return [soma(1.0, (pico(a), 0, .9), (pico(b), .45, .45), (pico(a[::1]), .72, .25)), soma(.9, (pico(b), 0, .9), (pico(a), .4, .4))]
serie('come', -22, 2, come)
@som('bebe', -23)
def _():
    g = pico(limpa(le('HMNMisc_Swallow_Liquid', .05, .4), 1.5)); w = pico(filtra(le('WATRPour_Water', 1, 1.6), 300, 5000)); return borda(soma(1.6, (g, 0, 1), (g, .53, .9), (g, 1.03, .8), (w, 0, .16)), .02, .2)
def martelo():
    t = batidas(filtra(le('WOODImpt_CU_Board_Hits', 0, 10.8, .92), 120), 6, .22, .3); return [soma(1.05, *[(soma(.24, (pico(t[(i + k) % 6]), 0, 1), (modos(.16, [310, 520, 870], [32, 40, 60], [1, .7, .4]), 0, .5)), t0, g) for k, (t0, g) in enumerate(((0, .9), (.34, 1), (.7, .85)))]) for i in range(2)]
serie('constroi', -18, 2, martelo)
@som('desmonta', -17)
def _(): return soma(1.3, (pico(le('WOODImpt_CU_Board_Drop_01', 0, 1.2, .85)), 0, 1), (pico(le('WOODImpt_CU_Board_Drop_03', 0, .8, .9)), .16, .8), (pico(le('WOODBrk_CU_Twig_Snap', 0, .2, .6)), 0, .5))
@som('fabrica', -21)
def _(): return soma(1.1, (pico(filtra(le('WOODFric_CU_Board_Scrape_On_Concrete', .4, .5, 1.1), 250, 5000)), 0, .5), (pico(le('WOODImpt_CU_Board_Drop_04', 0, .25, 1.1)), .5, .9), (pico(le('WOODImpt_CU_Sticks_Small_Dropping', .1, .4)), .7, .4))
@som('porta_abre', -20)
def _(): return borda(filtra(le('DOORCreak_CU_Two_Long', .05, 1.1, 1.5), 200, 5000), .02, .25)
@som('porta_fecha', -17)
def _(): return borda(soma(1.1, (filtra(le('DOORCreak_CU_Two_Long', 3.4, .6, 1.6), 200, 5000), 0, .5), (pico(filtra(le('DOORWood_CU_Close_Reverberant', .05, 1), 60)), .36, .9)), .02, .3)
@som('bau', -18)
def _(): return soma(.8, (pico(filtra(le('WOODFric_CU_Floorboard_Creak', .1, .5, 1.2), 250, 4000)), 0, .3), (pico(le('DOORAntq_CU_Wooden_Treasure_Chest_Close', 0, .32)), .38, 1))
@som('veste', -24)
def _(): return borda(filtra(le('SWSH_MCU_Cloth_Swoosh', 7.55, .8, .8), 200, 6000), .05, .3)
@som('quebra', -16)
def _(): return soma(.7, (pico(filtra(le('WOODBrk_CU_Branch_Snaps_Crackles', .95, .5, .7), 100)), 0, 1), (pico(le('WOODImpt_CU_Sticks_Small_Dropping', 0, .6, .9)), .12, .5))

# corpo do jogador
def dor():
    x = limpa(filtra(le('HMNBrth_CU_Gasps_Short_Various', 0, 10.2), 130, 7000), 2); return [borda(x[n(a):n(a + d)], .01, .12) for a, d in ((1.85, .5), (3.35, .5), (4.9, .5), (8.2, .45))]
serie('dor', -17, 4, dor)
@som('morre', -17)
def _(): return mata(borda(limpa(filtra(le('HMNBrth_CU_Gasps_Short_Various', 6.55, .6, .8), 100, 5000), 2), .02, .2), 1.4, .25)
@som('coracao', -18, True)
def _():
    b = filtra(baque(.22, 95, 48, 17), 0, 300); return soma(.95, (b, .04, 1), (b, .33, .65))

# bichos: gravações de animais de verdade, empilhadas e mais lentas (corpo maior = garganta maior)
def camada(arq, ini, dur, vel, hp=60, lp=6000, a=.08, b=.35, lim=1.6): return pico(borda(limpa(filtra(le(arq, ini, dur, vel), hp, lp), lim, .12), a, b))
def grave(dur, f, hz=24):
    r = filtra(ruido(dur, 1.), f * .6, f * 3.2); t = np.arange(n(dur)) / SR; return pico(treme(r, hz, .85) * np.minimum(1, t / .25) * np.minimum(1, (dur - t) / .8))
CAO, TOURO, FERA, ELEF, BALEIA = 'ANMLDog_CU_Aggessive_Dog_Barks_Snarls_Inside_Window', 'ANMLFarm_CU_Bull_Growls_Bellows_Twice_Then_Snorts', 'CREABeast_Roars_Demonic', 'ANMLWild_CU_Elephant_Trumpet', 'ANMLAqua_CU_Humpback_Whale_Calling'
GATO, RONCO = 'ANMLCat_CU_Cat_Witch_s_Angry_Horror', 'ANMLCat_Cat_Purring_Looped'
def esturro(vezes, vel):
    p = [camada(CAO, a, .42, vel, 60, 3500, .05, .2) for a in (7.95, 29.1, 13.2)]; b = camada(GATO, 20.95, .7, vel * .95, 60, 3500, .05, .3); l = []; t = 0
    for i in range(vezes): g = .6 + .4 * np.sin(np.pi * (i + .6) / vezes); l += [(p[i % 3], t, g), (b, t + .02, .7 * g)]; t += .92
    return mata(satura(soma(t + .3, *l), 1.7), 1.1, .1, 2200)
som('onca_ruge_1', -13)(lambda: esturro(4, .52)); som('onca_ruge_2', -13)(lambda: esturro(2, .47))
som('onca_ataca', -12)(lambda: mata(satura(soma(1.7, (camada(GATO, 20.85, 1.1, .62, 60, 6000, .02), 0, 1), (camada(CAO, 29.05, 1., .6, 60, 5000, .02), 0, .9)), 1.8), .9, .1))
som('onca_dor', -14)(lambda: mata(satura(soma(1, (camada(GATO, 20.95, .8, .58, 80, 5000, .02, .2), 0, 1), (camada(CAO, 31.0, .4, .7, 90, 4000, .01, .1), 0, .6)), 1.4), .9, .1))
def ronco(dur, vel): return borda(pico(filtra(np.resize(le(RONCO, .2, 12, vel), n(dur)), 35, 1500)), .3, .9)
def rugido(dur, fera, vf, cao, vc, vg, extra, tremor=.5): return lambda: mata(satura(soma(dur, (camada(FERA, *fera, vf, 45, 5000, .12, .8), 0, 1), (camada(CAO, cao, 1.25, vc, 45, 4000, .05, .5), .05, 1), (camada(CAO, 29.05, 1.3, vc * .93, 45, 4000, .2, .7), 1.25 / vc * .55, .9), (camada(GATO, 20.9, 1.1, vg, 45, 4000, .1, .5), .3, .9), (ronco(dur - .2, .8), 0, tremor), *extra()), 1.9), 1.9, .16, 1900)
som('amazonssauro_ruge', -10)(rugido(5.6, (7.2, 2.7), .56, 7.85, .5, .5, lambda: [(camada(FERA, 6.7, 3.2, .72, 45, 4500, .3, .8), 1.1, .9), (camada(CAO, 13.1, 1.2, .46, 45, 4000, .1, .6), 2.6, .8), (camada(ELEF, 0, 1.9, .42, 70, 2600, .3, .9), .6, .1)], .1))
som('pycnonemosaurus_ruge', -10)(rugido(4.4, (6.7, 3.2), .8, 13.1, .56, .5, lambda: [(camada(TOURO, 12.6, 2.7, .62, 45, 3000, .3, .8), .2, .28)]))
som('oxalaia_ruge', -11)(rugido(5.3, (6.7, 3.2), .64, 31.0, .5, .44, lambda: [(camada(FERA, 7.2, 1.9, .82, 45, 4500, .1, .7), 1.9, .9), (camada(CAO, 7.85, 1.25, .45, 45, 4000, .05, .5), 2.2, .7)], .1))
def ataca(a, vel, f): return lambda: mata(satura(soma(1.7, (camada(CAO, a, .95, vel, 50, 4000, .02, .25), 0, 1), (camada(FERA, 14.35, .95, vel * 1.7, 60, 4500, .02, .3), .03, .8), (baque(.35, 140, 60, 14), .5, .7), (pico(filtra(le('WOODImpt_CU_Board_Hits', 2.45, .2, .6), 80, 2200)), .5, .7), (grave(1.4, f), 0, .5)), 1.9), 1.2, .18, 2000)
def geme(a, vel, f): return lambda: mata(satura(soma(1.5 / vel * .75 + .2, (camada(FERA, a, 1.3, vel * 1.2, 55, 4500, .03, .4), 0, 1), (camada(GATO, 20.9, .95, vel * .8, 55, 4500, .02, .3), 0, 1), (grave(1.4, f), 0, .4)), 1.8), 1.2, .14, 2000)
som('amazonssauro_ataca', -11)(ataca(7.95, .44, 58)); som('pycnonemosaurus_ataca', -11)(ataca(13.2, .5, 66)); som('oxalaia_ataca', -11)(ataca(29.1, .4, 50))
som('amazonssauro_dor', -12)(geme(7.2, .7, 60)); som('pycnonemosaurus_dor', -12)(geme(12.2, .78, 70)); som('oxalaia_dor', -12)(geme(38, .62, 52))
SILVO = 'ANMLRept_Snake_Hiss_Simulated_Vocal'
som('cobra_ruge_1', -19)(lambda: borda(limpa(filtra(le(SILVO, 14, 2.6), 900, 11000), 1.5), .05, .8)); som('cobra_ruge_2', -19)(lambda: borda(limpa(filtra(le(SILVO, 14, 2.6, .86), 800, 11000), 1.5), .05, .8))
som('cobra_ataca', -16)(lambda: borda(filtra(le('ANMLRept_Snake_Strike', 0, .9), 200), .003, .4))
som('sucuri_ruge', -15)(lambda: soma(4.2, (camada(SILVO, 14, 2.9, .72, 350, 7000, .1, 1.2), 0, 1), (ronco(4, .6), 0, .12)))
som('sucuri_ataca', -14)(lambda: soma(1.5, (camada('ANMLRept_Snake_Strike', 0, 1, .68, 100, 7000, .003, .6), 0, 1), (pico(filtra(le('FGHTBf_CU_Bodyfall_On_Grass', .1, .6, .7), 60, 1500)), .1, .5)))

# interface e recompensa: madeira e marimba, nada eletrônico
som('ui_clique', -26)(lambda: filtra(lenha(1, .07, 2.2, 400)[0], 0, 5000)); som('ui_abre', -25)(lambda: borda(filtra(le('SWSH_MCU_Cloth_Swoosh', 10.4, .5), 250, 5000), .03, .2)); som('ui_erro', -25)(lambda: soma(.3, (modos(.14, [330, 790], [32, 60], [1, .2]), 0, 1), (modos(.14, [262, 640], [32, 60], [1, .2]), .1, 1)))
def marimba(notas, passo): return mata(soma(len(notas) * passo + 1.1, *[(modos(1.1, [f, f * 3.93, f * 9.2], [5, 13, 30], [1, .28, .08]), i * passo, .8 + .05 * i) for i, f in enumerate(notas)]), 1.6, .25, 5000)
som('nivel', -18)(lambda: marimba([293.7, 392, 440, 587.3], .13)); som('amizade', -18)(lambda: marimba([261.6, 329.6, 392, 523.3, 659.3], .16))

# ---------- grava ----------
def faz(nome):
    global rng
    rng = np.random.default_rng(zlib.crc32(nome.rsplit('_', 1)[0].encode())); f, db, loop, q = F[nome]; x = np.asarray(f(), float); x = x - x.mean(0)
    x = nivel(x, db)
    if not loop and not nome.startswith(('dia_', 'noite_')):
        e = energia(x, .01); x = x[max(0, int(np.argmax(e > e.max() * .07)) - n(.004)):]  # responde na hora
    if not loop: x = borda(x, .002, min(.03, len(x) / SR * .2))
    p = os.path.join(SAIDA, nome + '.ogg'); c = 1 if x.ndim == 1 else 2
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(c), '-i', '-', '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', str(q), p], input=x.astype('<f4').tobytes(), check=True)
    return f'{nome:26s}{len(x) / SR:6.2f}s  {os.path.getsize(p) // 1024} KB'
if __name__ == '__main__':
    os.makedirs(SAIDA, exist_ok=True); fil = sys.argv[2] if len(sys.argv) > 2 else ''; quais = [k for k in F if k.startswith(tuple(fil.split(',')))] if fil else list(F)
    with ProcessPoolExecutor(os.cpu_count()) as ex:
        t = [(k, ex.submit(faz, k)) for k in quais]; ruim = 0
        for k, r in t:
            try: print(r.result())
            except Exception as e: ruim += 1; print('ERRO', k, type(e).__name__, str(e)[:200])
    print(len(quais), 'sons,', ruim, 'erros'); sys.exit(ruim > 0)
