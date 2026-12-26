"""Confere os sons prontos: estouro, volume, silêncio no começo, corte seco no fim e emenda dos ciclos. Uso: python3 confere.py"""
import glob, os, re, subprocess, sys
import numpy as np
AQUI = os.path.dirname(os.path.abspath(__file__)); P = os.path.join(AQUI, '../../Assets/AmazonSurvival/Sons'); SR = 44100
def le(f):
    c = int(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=channels', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout.split()[0].strip(','))
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).reshape(-1, c)
def e(x): return np.sqrt((x ** 2).mean() + 1e-12)
falhas = 0; L = []
for f in sorted(glob.glob(P + '/*.ogg')):
    k = os.path.basename(f)[:-4]; x = le(f); m = x.mean(1); ruim = []; pk = np.abs(x).max(); ciclo = k.startswith('amb_') or k in ('fogo', 'coracao')
    if pk > .999: ruim.append(f'estoura {pk:.2f}')
    if pk < .02: ruim.append('quase mudo')
    if abs(m.mean()) > .003: ruim.append('fora do zero')
    env = np.array([e(b) for b in np.array_split(m, max(4, len(m) // 220))]); ini = np.argmax(env > env.max() * .1) * 220 / SR * 1000
    if not ciclo and not k.startswith(('dia_', 'noite_')) and ini > (170 if len(m) / SR > 1.5 else 75): ruim.append(f'demora {ini:.0f} ms')
    if not ciclo and e(m[-100:]) > env.max() * .05: ruim.append('corte seco no fim')
    if ciclo:
        # a emenda tem de ser igual a qualquer outro ponto: salto e energia
        salto = np.abs(x[0] - x[-1]).max(); normal = np.quantile(np.abs(np.diff(x, axis=0)), .999); j = min(4410, len(m) // 8)
        if salto > normal * 1.5 + 1e-3: ruim.append(f'estalo na emenda {salto:.3f} > {normal:.3f}')
        if k != 'coracao':
            a, b = e(m[:j]), e(m[-j:]); es = [e(q) for q in np.array_split(m, len(m) // j)]
            if not np.quantile(es, .01) * .6 < min(a, b) <= max(a, b) < np.quantile(es, .99) * 1.6: ruim.append('volume muda na emenda')
    falhas += bool(ruim); L.append((k, len(m) / SR, 20 * np.log10(pk), 20 * np.log10(env.max()), ini, '; '.join(ruim)))
for l in L:
    if l[5] or '-v' in sys.argv: print('%-24s %5.2fs pico %5.1f  forte %5.1f dB  começa %4.0f ms  %s' % l)
print(len(L), 'sons,', round(sum(os.path.getsize(f) for f in glob.glob(P + '/*.ogg')) / 1e6, 1), 'MB, FALHAS', falhas); sys.exit(falhas > 0)
