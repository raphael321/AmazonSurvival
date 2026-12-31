import { garganta } from './voz-onca.js';

// Os sons do golpe, criados na hora: cada arma em cada material, a dor de cada bicho, a árvore que range e tomba, o pé na pedra e na tábua.
// Cada função enche d (−1 a 1) na taxa sr; q é a afinação da variante. Contas puras: tools/estudio/golpes-som.mjs mede sem navegador.
const TAU = 6.283, E = Math.exp, S = Math.sin, r = () => Math.random() * 2 - 1, sobe = (t, a) => Math.min(1, t / a);

/** Filtro de faixa: f em Hz, Q = quanto aperta. Chamar com (amostra) ou (amostra, nova frequência). */
function faixa(sr, f, Q) {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, fa = -1, b = 0, a1 = 0, a2 = 0;
  return (x, g = f) => {
    if (g !== fa) { fa = g; const w = (TAU * Math.min(g, sr * 0.45)) / sr, al = S(w) / (2 * Q), n = 1 + al; b = al / n; a1 = (-2 * Math.cos(w)) / n; a2 = (1 - al) / n; }
    const y = b * (x - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y;
  };
}
/** Leva o pico a 0,9 e apaga o fim, para não estalar. */
function fecha(d, sr, pico = 0.9) {
  let m = 1e-6; const n = Math.min(d.length, (sr * 0.012) | 0);
  for (let i = 0; i < n; i++) d[d.length - 1 - i] *= i / n;
  for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= pico / m;
}
/** Corpo que ressoa. modos: [Hz, queda por segundo, volume] */
const modos = (L, q) => { const F = L.map(([f, c, v]) => [f * q * (1 + 0.03 * r()), c, v * (1 + 0.25 * r()), Math.random() * 0.6]); return (t) => { let y = 0; for (const [f, c, v, o] of F) y += S(TAU * f * t + o) * E(-t * c) * v; return y; }; };

// ---------- lâmina na carne: o fio que abre, a polpa molhada e o peso do corpo que recebe ----------
function carne(d, sr, q, { fio, corte, polpa, peso, grave, osso = 0, puxa = 0 }) {
  const a = faixa(sr, corte * q, 0.8), b = faixa(sr, 560 * q, 0.7), c = faixa(sr, 900, 1.6), o = faixa(sr, 1900 * q, 1.4); let g = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr, w = r(); g += 0.02 * (Math.random() - g);
    let y = a(w) * E(-t * 62) * fio * 3 + b(w) * E(-t * 26) * polpa * 3.4 * (0.5 + 5 * Math.abs(g - 0.5)) + S(TAU * (grave * q - 95 * t) * t) * E(-t * 21) * peso;
    if (osso) y += o(Math.random() < 0.09 * E(-t * 60) ? r() * 6 : 0) * osso;
    if (puxa && t > 0.09) { const u = t - 0.09; y += c(w, 500 + 3600 * u) * S(Math.PI * Math.min(1, u / 0.17)) * puxa * 2.4; } // a lâmina que sai
    d[i] = Math.tanh(y * 1.5) * sobe(t, 0.0015);
  }
  fecha(d, sr);
}
// ---------- lâmina no tronco: estalo seco, o tronco que responde e farpas que se soltam ----------
function lenho(d, sr, q, { estalo, L, farpa = 0, vara = 0 }) {
  const a = faixa(sr, 2300 * q, 0.6), m = modos(L, q), f = faixa(sr, 3000, 1);
  for (let i = 0; i < d.length; i++) {
    const t = i / sr, w = r();
    let y = a(w) * E(-t * 130) * estalo * 3 + m(t) + f(t > 0.03 && Math.random() < 0.014 * E(-t * 13) ? r() * 9 : 0) * farpa;
    if (vara) y += S(TAU * 118 * q * t) * Math.abs(S(TAU * 31 * t)) * E(-t * 9) * vara; // a haste cravada fica tremendo
    d[i] = Math.tanh(y * 1.3) * sobe(t, 0.0008);
  }
  fecha(d, sr);
}
// ---------- garganta dos bichos ----------
const grita = (d, sr, q, { de, ate, sopro, aspera, bocas, cai = 1.4, abre = 0.02 }) => { const L = d.length / sr; garganta(d, sr, { nota: (t) => (de + (ate - de) * (t / L)) * q, sopro: () => sopro, aspera, bocas, forca: (t) => sobe(t, abre) * Math.max(0, 1 - t / L) ** cai }); };
function chiada(d, sr, q, { f, treme, cai }) { const a = faixa(sr, f * q, 1.1), b = faixa(sr, f * 0.45 * q, 1); for (let i = 0; i < d.length; i++) { const t = i / sr, w = r(); d[i] = (a(w) + b(w) * 0.6) * (treme ? 0.35 + 0.65 * Math.abs(S(TAU * treme * t)) : 1) * sobe(t, 0.02) * E(-t * cai); } fecha(d, sr); }
function trina(d, sr, q, vezes) { const n = d.length / vezes; let fase = 0; for (let i = 0; i < d.length; i++) { const u = (i % n) / n; fase += ((5600 - 2700 * u) * q) / sr; d[i] = S(TAU * fase) * S(Math.PI * Math.min(1, u * 1.5)) ** 2 * (1 - (0.6 * i) / d.length); } fecha(d, sr, 0.6); }

const ONCA = [[480, 150, 1], [1080, 240, 1.9], [2300, 460, 1.7]], ROEDOR = [[1250, 240, 1], [2500, 400, 1.6], [4100, 700, 0.8]], GRANDE = [[230, 80, 1], [510, 130, 1.8], [980, 240, 1.6]];

/** nome: [segundos, quantas variantes, função(d, sr, q)] */
export const GOLPES_SOM = {
  // carne, por arma
  carne_facao: [0.26, 4, (d, sr, q) => carne(d, sr, q, { fio: 1, corte: 3100, polpa: 0.8, peso: 0.45, grave: 128 })],
  carne_espada: [0.32, 4, (d, sr, q) => carne(d, sr, q, { fio: 1.15, corte: 2500, polpa: 1, peso: 0.6, grave: 112, puxa: 0.3 })],
  carne_machado: [0.36, 4, (d, sr, q) => carne(d, sr, q, { fio: 0.8, corte: 1700, polpa: 1.5, peso: 0.8, grave: 92, osso: 1.1 })],
  carne_picareta: [0.3, 3, (d, sr, q) => carne(d, sr, q, { fio: 0.35, corte: 2600, polpa: 0.7, peso: 0.6, grave: 118, osso: 2.2 })],
  carne_lanca: [0.34, 4, (d, sr, q) => carne(d, sr, q, { fio: 0.7, corte: 1500, polpa: 0.8, peso: 0.6, grave: 105, puxa: 0.85 })],
  carne_flecha: [0.22, 3, (d, sr, q) => carne(d, sr, q, { fio: 0.6, corte: 1900, polpa: 0.6, peso: 0.55, grave: 135 })],
  carne_tocha: [0.6, 3, (d, sr, q) => { carne(d, sr, q, { fio: 0.2, corte: 900, polpa: 1.1, peso: 0.6, grave: 120 }); const f = faixa(sr, 4200, 0.7); for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] = d[i] * 0.85 + f(r()) * (0.7 + (Math.random() < 0.006 ? 3 : 0)) * sobe(t, 0.04) * E(-t * 6) * 0.9; } fecha(d, sr); }], // chamusca
  // tronco, por arma
  madeira_machado: [0.55, 4, (d, sr, q) => lenho(d, sr, q, { estalo: 1, farpa: 1, L: [[132, 15, 0.8], [287, 24, 0.75], [476, 36, 0.5], [820, 58, 0.35], [1390, 90, 0.2]] })],
  madeira_facao: [0.3, 4, (d, sr, q) => lenho(d, sr, q, { estalo: 1, farpa: 0.5, L: [[238, 34, 0.45], [530, 46, 0.6], [960, 66, 0.4], [1720, 100, 0.25]] })],
  madeira_espada: [0.36, 4, (d, sr, q) => lenho(d, sr, q, { estalo: 0.8, farpa: 0.4, L: [[205, 30, 0.5], [455, 42, 0.55], [880, 62, 0.35], [2380, 28, 0.07], [3610, 34, 0.05]] })],
  madeira_picareta: [0.4, 3, (d, sr, q) => lenho(d, sr, q, { estalo: 0.8, farpa: 0.6, L: [[168, 22, 0.7], [362, 34, 0.6], [690, 55, 0.35]] })],
  madeira_lanca: [0.42, 4, (d, sr, q) => lenho(d, sr, q, { estalo: 0.6, vara: 0.16, L: [[262, 38, 0.6], [612, 56, 0.5], [1180, 84, 0.25]] })],
  madeira_flecha: [0.5, 4, (d, sr, q) => lenho(d, sr, q, { estalo: 0.7, vara: 0.32, L: [[340, 52, 0.55], [790, 74, 0.45], [1540, 110, 0.25]] })],
  // dor e morte
  dor_onca: [0.42, 3, (d, sr, q) => grita(d, sr, q, { de: 172, ate: 88, sopro: 0.42, aspera: 0.6, bocas: ONCA })],
  morte_onca: [1.25, 2, (d, sr, q) => grita(d, sr, q, { de: 118, ate: 38, sopro: 0.5, aspera: 0.75, bocas: ONCA, cai: 1.1, abre: 0.05 })],
  dor_roedor: [0.2, 3, (d, sr, q) => grita(d, sr, q, { de: 690, ate: 430, sopro: 0.18, aspera: 0.35, bocas: ROEDOR, cai: 0.9 })],
  morte_roedor: [0.42, 2, (d, sr, q) => grita(d, sr, q, { de: 610, ate: 230, sopro: 0.3, aspera: 0.45, bocas: ROEDOR })],
  dor_grande: [1.0, 3, (d, sr, q) => grita(d, sr, q, { de: 78, ate: 50, sopro: 0.3, aspera: 0.5, bocas: GRANDE, abre: 0.06 })],
  morte_grande: [2.4, 2, (d, sr, q) => grita(d, sr, q, { de: 66, ate: 27, sopro: 0.4, aspera: 0.7, bocas: GRANDE, cai: 1, abre: 0.12 })],
  dor_cobra: [0.55, 2, (d, sr, q) => chiada(d, sr, q, { f: 4300, cai: 5 })],
  dor_aranha: [0.35, 2, (d, sr, q) => chiada(d, sr, q, { f: 3300, treme: 46, cai: 6 })],
  dor_morcego: [0.3, 2, (d, sr, q) => trina(d, sr, q, 4)],
  // a árvore: fibras que rangem e arrebentam cada vez mais depressa, a copa que passa pelo ar (1,7 s até o chão); depois o tombo
  rangido: [1.75, 2, (d, sr, q) => {
    const L = d.length / sr, g = new Float32Array(d.length), copa = faixa(sr, 1500, 0.5), lasca = faixa(sr, 1300 * q, 0.9);
    garganta(g, sr, { nota: (t) => (13 + 42 * (t / L) ** 2) * q, sopro: () => 0.12, aspera: 1, bocas: [[360, 50, 1], [830, 90, 1.7], [1750, 220, 1.2]], forca: (t) => sobe(t, 0.08) * (0.35 + 0.65 * (t / L)) * Math.min(1, (L - t) * 5) });
    for (let i = 0, k = 0; i < d.length; i++) { const u = i / d.length; if (Math.random() < (2 + 26 * u * u) / sr) k = 0.6 + 0.9 * Math.random(); k *= 1 - 170 / sr; d[i] = g[i] * 0.55 + lasca(r() * k) * 2.6 + copa(r(), 900 + 1500 * u) * u ** 3 * 0.9; }
    fecha(d, sr);
  }],
  tombo: [2.3, 2, (d, sr, q) => {
    const folha = faixa(sr, 2100, 0.45), m = modos([[58, 5, 0.9], [96, 8, 0.6], [171, 12, 0.5], [318, 20, 0.35]], q), galho = faixa(sr, 1500 * q, 1.2), terra = faixa(sr, 300, 0.6);
    for (let i = 0; i < d.length; i++) { const t = i / sr, quica = t > 0.34 ? m(t - 0.34) * 0.35 : 0; d[i] = Math.tanh(m(t) + quica + terra(r()) * E(-t * 9) * 2.6 + folha(r()) * sobe(t, 0.03) * E(-t * 2.3) * 1.5 + galho(Math.random() < 0.004 * E(-t * 2.6) ? r() * 14 : 0)); }
    fecha(d, sr);
  }],
  // o pé na pedra (calcanhar, areia que raspa, ponta) e na tábua oca
  passo_pedra: [0.2, 5, (d, sr, q) => { const a = faixa(sr, 1150 * q, 0.8), b = faixa(sr, 3400 * q, 0.9), m = 0.075 + 0.03 * Math.random(); for (let i = 0; i < d.length; i++) { const t = i / sr, u = t - m, w = r(); d[i] = a(w) * (E(-t * 85) + (u > 0 ? 0.55 * E(-u * 95) : 0)) * 2 + b(Math.random() < 0.12 ? w * 2 : 0) * S(Math.PI * Math.min(1, t / 0.15)) * 0.55 + S(TAU * 150 * q * t) * E(-t * 60) * 0.4; } fecha(d, sr); }],
  passo_tabua: [0.26, 5, (d, sr, q) => { const a = faixa(sr, 1000 * q, 0.7), M = modos([[148, 26, 0.8], [292, 36, 0.55], [540, 52, 0.3]], q), m = 0.08 + 0.03 * Math.random(); for (let i = 0; i < d.length; i++) { const t = i / sr, u = t - m; d[i] = M(t) + (u > 0 ? M(u) * 0.4 : 0) + a(r()) * E(-t * 75) * 1.1; } fecha(d, sr); }],
};

/** De quem é a voz: bicho (kind de dinos.js e cavelife.js) → família. */
export const VOZ = { onca: 'onca', cutia: 'roedor', paca: 'roedor', amazon: 'grande', pycno: 'grande', oxalaia: 'grande', sucuri: 'cobra', aranha: 'aranha', morcego: 'morcego' };
