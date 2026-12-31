import { garganta } from './voz-onca.js';

// As vozes das lendas, criadas na hora como as da onça (voz-onca.js). Cada função enche d (−1 a 1) na taxa sr.
const TAU = 6.283, r = () => Math.random() * 2 - 1, sobe = (t, a) => Math.min(1, t / a), sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const eco = (d, sr, L) => { for (const [s, k] of L) for (let i = d.length - 1, n = (s * sr) | 0; i >= n; i--) d[i] += d[i - n] * k; };

/** Assobio do Curupira: fino, de gente, uma nota longa que cai, um silêncio e outra que sobe; a mata devolve de longe. */
export function assobia(d, sr) {
  const notas = [[0, 0.95, 2350, 1720], [1.12, 0.22, 1900, 2050], [1.42, 0.85, 2080, 2560]]; let a = 0, b = 0;
  for (const [t0, dura, f0, f1] of notas) {
    let fase = 0;
    for (let i = 0; i < dura * sr; i++) {
      const t = i / sr, u = t / dura, f = (f0 + (f1 - f0) * u * u) * (1 + 0.008 * Math.sin(TAU * 5.6 * t) * sm(0.2, 0.5, u)); fase += f / sr;
      a += 0.5 * (r() - a); b += 0.25 * (a - b); // o ar que vaza entre os dentes
      d[((t0 * sr) | 0) + i] += (Math.sin(TAU * fase) + 0.05 * Math.sin(2 * TAU * fase) + (a - b) * 0.16) * sobe(t, 0.06) * Math.min(1, (1 - u) * 6) * (0.75 + 0.25 * Math.sin(TAU * 0.9 * t + 1)) * 0.42;
    }
  }
  eco(d, sr, [[0.19, 0.24], [0.43, 0.2], [0.71, 0.1]]);
}
/** Grito do Mapinguari: puxa o ar, e sai da barriga um berro grave de gente e bicho que treme. 3 s, casado com TEMPO de mapinguari.js. */
export function berra(d, sr) {
  const n0 = (0.6 * sr) | 0, g = new Float32Array(d.length - n0), L = 1.75; let a = 0, b = 0;
  garganta(g, sr, { nota: (t) => (t < 0.35 ? 46 + 95 * t : 80 - 18 * (t / L)) * (1 + 0.07 * Math.sin(TAU * 7.5 * t)), sopro: (t) => 0.42 + 0.1 * Math.sin(TAU * 7.5 * t), aspera: 0.8, bocas: [[240, 110, 1], [560, 170, 1.9], [1150, 280, 1.7], [2300, 520, 0.9]], forca: (t) => sobe(t, 0.09) * (1 - sm(L * 0.72, L, t)) });
  for (let i = 0; i < n0; i++) { const u = i / n0; a += (0.05 + 0.16 * u) * (r() - a); b += 0.03 * (a - b); d[i] = (a - b) * Math.sin(Math.PI * u) ** 1.5 * 0.8; }
  for (let i = 0; i < g.length; i++) d[n0 + i] += g[i];
  eco(d, sr, [[0.27, 0.22], [0.58, 0.14]]);
}
/** O mesmo grito a quilômetros: três chamados longos, sem agudos, com a mata respondendo. */
export function chama(d, sr) {
  for (const [t0, dura, k] of [[0.1, 1.25, 0.7], [1.75, 1.7, 1], [3.9, 1.0, 0.5]]) {
    const g = new Float32Array((dura * sr) | 0); garganta(g, sr, { nota: (t) => 62 + 34 * Math.sin((Math.PI * t) / dura), sopro: () => 0.3, aspera: 0.6, bocas: [[250, 90, 1], [520, 130, 1.4], [900, 240, 0.7]], forca: (t) => sobe(t, 0.22) * Math.min(1, (dura - t) * 2.6) });
    for (let i = 0; i < g.length; i++) d[((t0 * sr) | 0) + i] += g[i] * k;
  }
  let a = 0, b = 0; for (let i = 0; i < d.length; i++) { a += 0.09 * (d[i] - a); b += 0.09 * (a - b); d[i] = b * 1.7; }
  eco(d, sr, [[0.33, 0.35], [0.74, 0.2]]);
}
/** Bufo curto, de quem fareja ou levou um golpe. */
export function bufa(d, sr) { garganta(d, sr, { nota: (t) => 74 - 40 * t, sopro: () => 0.7, aspera: 0.8, bocas: [[300, 130, 1], [780, 240, 1.6], [1700, 500, 1]], forca: (t) => sobe(t, 0.02) * Math.max(0, 1 - t / 0.6) ** 1.5 }); }
/** Passo de quem pesa 700 kg no folhiço. */
export function pisa(d, sr) { let a = 0, c = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, w = r(); a += 0.035 * (w - a); c += 0.4 * (w - c); d[i] = a * Math.exp(-t * 13) * 3 + Math.sin(TAU * (52 - 40 * t) * t) * Math.exp(-t * 12) * 0.8 + (Math.random() < 0.05 * Math.exp(-t * 9) ? c * 0.8 : 0); } }
/** O Boitatá: chiado de cobra que é também chama puxando ar. Emenda sozinho (som.laco). */
export function chia(d, sr) {
  let a = 0, b = 0, c = 0; const n = d.length;
  for (let i = 0; i < n; i++) { const t = i / sr, w = r(), v = 0.5 + 0.5 * Math.sin((TAU * 3 * i) / n - 1); a += 0.62 * (w - a); b += 0.2 * (a - b); c += 0.012 * (w - c); d[i] = (a - b) * (0.12 + 0.5 * v ** 3) + c * (1.6 + 1.2 * Math.sin((TAU * 7 * i) / n)) + (Math.random() < 0.0007 ? r() * 0.7 : 0); void t; }
}
