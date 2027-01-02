import * as THREE from 'three';

// A forma da canoa e do remo, em metros: x para a esquerda, y para cima, z para a proa. Origem no meio, na quilha.
// É um casco de um tronco só, como os do interior da Amazônia: aberto com fogo e enxó, pontas cheias e chatas, por
// dentro mais escuro que por fora, dois bancos atravessados. O remo é o de pá larga e arredondada, de uma peça.
export const CASCO = { meio: 2.1, boca: 0.37, alto: 0.37, cala: 0.13, parede: 0.034, fundo: 0.06, banco: -0.72, assento: 0.27 };
export const REMO = { comprido: 1.42, pa: 0.46, larga: 0.105 };

const { Vector3: V, MathUtils: U } = THREE, liso = (a, b, v) => (a < b ? U.smoothstep(v, a, b) : 1 - U.smoothstep(v, b, a)), TRONCO = 1, CORDA = 3;
/** Meia largura do casco na borda, em t (−1 popa, 1 proa). */
export const meiaBoca = (t) => { const a = Math.min(1, Math.abs(t)); return 0.075 + (CASCO.boca - 0.075) * (1 - a ** 2.5) ** 0.85; };
const quilha = (t) => 0.17 * Math.abs(t) ** 3.4, borda = (t) => CASCO.alto + 0.12 * Math.abs(t) ** 2.6 + (t > 0 ? 0.03 * t * t : 0);
/** Altura do fundo por dentro, em t: sobe até a borda perto das pontas, que são madeira cheia. */
export const fundoDentro = (t) => { const a = Math.abs(t), q = quilha(t) + CASCO.fundo; return q + (borda(t) - q) * liso(0.68, 0.87, a); };
const ruido = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Marcas da enxó: facetas rasas, alongadas no sentido do tronco. */
const enxo = (z, s) => { const i = Math.floor(z * 7.5 + ruido(Math.floor(s * 11), 3) * 3), j = Math.floor(s * 11); return (ruido(i, j) - 0.5); };

class Malha {
  constructor() { this.p = []; this.u = []; this.c = []; this.i = []; }
  v(x, y, z, u, v, tom, luz, cam = TRONCO) { this.p.push(x, y, z); this.u.push(u, v); this.c.push(tom, luz, cam / 8); return this.p.length / 3 - 1; }
  /** Grade de linhas por colunas já criada em sequência a partir de o. */
  grade(o, linhas, col, vira) { for (let i = 0; i < linhas; i++) for (let j = 0; j < col; j++) { const a = o + i * (col + 1) + j, b = a + col + 1; if (vira) this.i.push(a, a + 1, b, a + 1, b + 1, b); else this.i.push(a, b, a + 1, a + 1, b, b + 1); } }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aPeca', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i); g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}

/** Tubo por pontos com raio (e achatamento) próprios. */
function tubo(m, pts, lados = 10, cam = TRONCO, luz = 0.95) {
  const o = m.p.length / 3; let l = 0;
  pts.forEach(([x, y, z, rx, ry = rx, tom = 0.55], i) => {
    if (i) l += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1], z - pts[i - 1][2]);
    for (let k = 0; k <= lados; k++) { const a = (k / lados) * Math.PI * 2; m.v(x + Math.cos(a) * rx, y + Math.sin(a) * ry, z, 0.15 + (k / lados) * 0.22, l / 1.05, tom, luz, cam); }
  });
  m.grade(o, pts.length - 1, lados, true);
}

export function geoCanoa() {
  const m = new Malha(), N = 56, C = 12, { meio, parede } = CASCO;
  const T = (i) => { const k = (i / N) * 2 - 1; return Math.sign(k) * (1 - (1 - Math.abs(k)) ** 1.25); }; // mais fatias nas pontas
  // por fora: da borda esquerda, pela quilha, à borda direita
  const L = C * 2; let o = 0;
  for (let i = 0; i <= N; i++) {
    const t = T(i), z = t * meio, w = meiaBoca(t), q = quilha(t), b = borda(t);
    for (let j = 0; j <= L; j++) {
      const s = (j - C) / C, a = Math.abs(s), g = a * Math.PI / 2, x = Math.sign(s) * w * Math.sin(g) ** 0.72 * (1 - 0.05 * liso(0.75, 1, a)), y = q + (b - q) * (1 - Math.cos(g) ** 1.05);
      const f = a < 1 ? enxo(z, s + 5) * 0.007 : 0, r = ruido(i * 0.7 | 0, j);
      m.v(x * (1 + f / 0.36), y + f * 0.6, z, s * 0.62 + 0.5, z / 1.15, 0.40 + 0.07 * r + 0.10 * a - 0.30 * liso(0.55, 0.2, a) - 0.22 * liso(0.20 + 0.03 * Math.sin(z * 7 + s) + 0.02 * r, 0.14, y), /* faixa molhada */ 0.55 + 0.45 * liso(0.05, 0.7, a));
    }
  }
  m.grade(o, N, L, true);
  // por dentro: mesma conta, mais estreito; escuro do fogo no fundo, gasto na borda
  o = m.p.length / 3;
  for (let i = 0; i <= N; i++) {
    const t = T(i), z = t * (meio - 0.02 * Math.abs(t)), cheia = liso(0.68, 0.87, Math.abs(t)), w = Math.max(0.02, meiaBoca(t) - parede), q = fundoDentro(t), b = borda(t);
    for (let j = 0; j <= L; j++) {
      const s = (j - C) / C, a = Math.abs(s), g = a * Math.PI / 2, x = Math.sign(s) * w * U.lerp(Math.sin(g) ** 0.78, a, cheia), f = enxo(z + 3, s * 0.8) * 0.012 * (1 - cheia), y = q + (b - q) * (1 - Math.cos(g) ** 1.15) + f * (1 - a) + 0.004 * cheia * ruido(i, j);
      const fundo = (1 - cheia) * liso(0.95, 0.35, a), mancha = 0.5 + 0.5 * Math.sin(z * 5.1 + s * 3) * Math.sin(z * 2.3 - s * 5 + 1), queima = U.lerp(0.58, U.lerp(-0.13, 0.10, mancha), liso(1.02, 0.62, a) * (1 - 0.75 * cheia)); // o carvão que o fogo deixou
      m.v(x + f * a * -Math.sign(s), y, z, s * 0.55 + 1.6, z / 1.15 + 0.37, queima + 0.09 * (ruido(i, j + 40) - 0.5), U.lerp(1, 0.55, fundo));
    }
  }
  m.grade(o, N, L, false);
  // borda: a espessura da parede, arredondada
  for (const l of [-1, 1]) {
    o = m.p.length / 3;
    for (let i = 0; i <= N; i++) {
      const t = T(i), z = t * meio, w = meiaBoca(t), b = borda(t), d = Math.max(0.02, w - parede);
      for (let j = 0; j <= 3; j++) { const k = j / 3; m.v(l * U.lerp(w * 0.95, d, k), b + 0.012 * Math.sin(k * Math.PI), z - 0.02 * t * k, 0.2 + k * 0.05, z / 1.15 + l, 0.66 + 0.08 * ruido(i, 9 + l), 1); }
    }
    m.grade(o, N, 3, l > 0);
  }
  // tampas das pontas
  for (const e of [-1, 1]) {
    o = m.p.length / 3; const w = meiaBoca(1), q = quilha(1), b = borda(e), z = e * meio;
    m.v(0, (q + b) / 2, z + e * 0.03, 0.5, 0.5, 0.45, 0.9, 4);
    for (let j = 0; j <= 14; j++) { const s = (j / 14) * 2 - 1, g = Math.abs(s) * Math.PI / 2; m.v(Math.sign(s) * w * Math.sin(g) ** 0.72 * 0.98, q + (b - q) * (1 - Math.cos(g) ** 1.05), z, 0.5 + s * 0.2, 0.5 + (Math.abs(s) - 0.5) * 0.4, 0.45, 0.9, 4); }
    for (let j = 1; j <= 14; j++) if (e > 0) m.i.push(o, o + j, o + j + 1); else m.i.push(o, o + j + 1, o + j);
    m.i.push(...(e > 0 ? [o, o + 15, o + 1] : [o, o + 1, o + 15]));
  }
  // bancos: tábuas encaixadas nas paredes
  for (const [z, alt] of [[CASCO.banco, CASCO.assento], [0.82, 0.30]]) {
    const w = meiaBoca(z / meio) - 0.03, h = 0.032, p = 0.2;
    const f = [[[-w, h, -p / 2], [w, h, -p / 2], [w, h, p / 2], [-w, h, p / 2], 1], [[-w, 0, p / 2], [w, 0, p / 2], [w, 0, -p / 2], [-w, 0, -p / 2], 0.35], [[-w, 0, -p / 2], [w, 0, -p / 2], [w, h, -p / 2], [-w, h, -p / 2], 0.7], [[-w, h, p / 2], [w, h, p / 2], [w, 0, p / 2], [-w, 0, p / 2], 0.7]];
    for (const [a, b, c, d, luz] of f) { const n = [a, b, c, d].map(([x, y, q]) => m.v(x, y + alt, q + z, 0.62 + (q + y) * 0.9, x / 1.05 + z, 0.63, luz)); m.i.push(n[0], n[2], n[1], n[0], n[3], n[2]); }
  }
  return m.geo();
}

/** Remo de pé na origem do punho de cima: a pá para −y, a face da pá para ±z. */
export function geoRemo() {
  const m = new Malha(), { comprido: L, pa, larga } = REMO, pts = [];
  // punho em meia-lua, cabo roliço que engrossa um nada, pá em folha com nervura
  const corta = [[0.012, 0.012, 0.012], [0.006, 0.040, 0.013], [-0.008, 0.056, 0.015], [-0.028, 0.050, 0.016], [-0.05, 0.024, 0.0165], [-0.08, 0.0165, 0.0165], [-0.45, 0.0175, 0.0175], [-(L - pa) + 0.05, 0.0185, 0.018]];
  for (const [y, a, b] of corta) pts.push([y, a, b]);
  for (let k = 1; k <= 14; k++) { const s = k / 14; pts.push([-(L - pa) + 0.05 - s * (pa + 0.03), Math.max(0.004, 0.0185 + (larga - 0.0185) * Math.sin(Math.PI * Math.min(1, s ** 0.8 * 0.56)) ** 1.5 * (s > 0.72 ? Math.sqrt(Math.max(0, 1 - ((s - 0.72) / 0.285) ** 2)) : 1)), U.lerp(0.018, 0.006, Math.min(1, s * 1.5))]); }
  const lados = 14, o = 0;
  pts.forEach(([y, a, b], i) => { for (let k = 0; k <= lados; k++) { const g = (k / lados) * Math.PI * 2, c = Math.cos(g), s = Math.sin(g), nerv = y < -(L - pa) ? 0.007 * Math.exp(-(((c * a) / 0.014) ** 2)) * liso(-L + 0.05, -(L - pa), y) : 0; m.v(c * a, y, s * b + Math.sign(s) * nerv * Math.abs(s), 0.3 + c * a * 0.9 + (s > 0 ? 0.3 : 0), y / 1.05, 0.70 - 0.12 * liso(-(L - pa), -L, y), 1); } });
  m.grade(o, pts.length - 1, lados, true);
  return m.geo();
}
