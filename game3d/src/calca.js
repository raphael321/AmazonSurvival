import * as THREE from 'three';
import { porDistancia } from './sombra.js';

// Alfaiataria da calça: a malha que veio do modelo tem nove pontos por volta da perna, lisa como um cano. Aqui ela é
// refinada e ganha dobras de verdade: o pano que sobra em cima da bota, os vincos atrás do joelho, o repuxo da coxa e do
// gancho, e o bolso de cargo. O resto (costura, ponto, joelho gasto) é desenhado por veste.js, com o que fica em aCalca:
// seno e cosseno da volta da perna (0 = frente, 90 graus = lado de fora) e quanto o ponto está no fundo de uma dobra.
// Medidas em metros, corpo em pé de frente para +Z.

const { smoothstep: sm, lerp } = THREE.MathUtils;
const G = Math.PI / 180, R = 0.088; // raio médio da perna

const azar = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function ruido(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k);
  const L = (c) => lerp(lerp(azar(i, j, c), azar(i + 1, j, c), u), lerp(azar(i, j + 1, c), azar(i + 1, j + 1, c), u), v);
  return lerp(L(k), L(k + 1), w);
}
// pano dobrado: lombo largo e redondo, fundo estreito
const prega = (u) => Math.pow(Math.abs(Math.sin(u * Math.PI)), 0.62);
const sino = (x, l) => Math.exp(-(x * x) / (l * l));

export const BOLSO = { meio: 97 * G, larg: 0.066, baixo: 0.600, alto: 0.758, aba: 0.712 };

/** Quanto o pano sai do lugar (m) e quanto está no fundo de uma dobra (0..1). a = volta da perna, lado = -1 ou 1. */
function caimento(a, y, lado, x, cargo) {
  const c = Math.cos(a), s = Math.sin(a), n = ruido(c * 1.6 + lado * 9 + 20, y * 11, s * 1.6 + 20), n2 = ruido(c * 3.1 + 40, y * 23 + lado * 5, s * 3.1 + 40);
  let h = 0.003, fundo = 0;
  const soma = (peso, alto, u) => { const p = prega(u); h += peso * alto * (p - 0.45); fundo += peso * (1 - p); };
  // sobra em cima do cano da bota
  const b = sm(y, 0.33, 0.405) * (1 - sm(y, 0.45, 0.56));
  h += b * 0.011 * (0.65 + 0.7 * n);
  soma(b, 0.013, y / 0.052 + 1.5 * n + 0.35 * Math.sin(a * 2 + lado));
  // atrás do joelho: vincos em arco; na frente, a joelheira que o uso deixou
  soma(sino(y - 0.535, 0.075) * sm(-c, -0.15, 0.7), 0.012, (y - 0.03 * s * s) / 0.037 + 0.8 * n);
  h += 0.011 * sino(y - 0.55, 0.065) * Math.max(0, c);
  // repuxo em diagonal na canela e na coxa
  soma(0.75 * sm(y, 0.42, 0.50) * (1 - sm(y, 0.70, 0.80)) * sm(n2, 0.25, 0.7), 0.010, y / 0.125 + (a / Math.PI) * (a > 0 ? 1 : -1) * 1.1 + 1.7 * n);
  // gancho: pregas que abrem em leque a partir do meio
  const X = Math.abs(x), leque = Math.atan2(0.86 - y, X + 0.03);
  soma(sm(y, 0.66, 0.76) * (1 - sm(y, 0.82, 0.87)) * (1 - sm(X, 0.09, 0.17)), 0.009, leque * 2.6 + 0.9 * n);
  h += 0.006 * (n - 0.5) + 0.003 * (n2 - 0.5);
  if (cargo) {
    const v = Math.abs(a - BOLSO.meio) * R, dentro = (1 - sm(v, BOLSO.larg - 0.006, BOLSO.larg + 0.006)) * sm(y, BOLSO.baixo - 0.006, BOLSO.baixo + 0.006) * (1 - sm(y, BOLSO.alto - 0.004, BOLSO.alto + 0.005));
    const cheio = 0.011 + 0.007 * sino(y - 0.645, 0.05) * (1 - (v / BOLSO.larg) ** 2) + 0.004 * n2 + 0.005 * sm(y, BOLSO.aba - 0.003, BOLSO.aba + 0.003);
    h = lerp(h, 0.45 * h + cheio, dentro); fundo *= 1 - 0.6 * dentro;
  }
  const solto = 1 - sm(y, 0.83, 0.90); // debaixo da jaqueta fica justa, senão atravessa
  return [h * solto, Math.min(1, fundo * solto)];
}

/** Refina e esculpe a malha da calça. niveis: quantas vezes cada triângulo vira quatro · forca: quanto das dobras (o jeans já traz as dele). */
export function talhaCalca(o, { niveis = 3, cargo = true, forca = 1 } = {}) {
  const g = o.geometry; if (g.userData.talhada) return;
  const rep = new THREE.Matrix4().makeRotationX(-Math.PI / 2).multiply(o.skeleton.boneInverses[0]), volta = rep.clone().invert(), v = new THREE.Vector3(), A = g.attributes;
  const pos = [], uv = [], ossos = []; let I = [...g.index.array];
  for (let i = 0; i < A.position.count; i++) {
    v.fromBufferAttribute(A.position, i).applyMatrix4(rep); pos.push([v.x, v.y, v.z]); uv.push([A.uv.getX(i), A.uv.getY(i)]);
    const m = new Map(); for (let k = 0; k < 4; k++) { const w = A.skinWeight.getComponent(i, k), b = A.skinIndex.getComponent(i, k); if (w > 0) m.set(b, (m.get(b) || 0) + w); }
    ossos.push(m);
  }
  // normal lisa, a mesma nos dois lados de uma emenda de textura
  const normais = () => {
    const casa = new Map(), id = pos.map((p) => { const k = p.map((c) => Math.round(c * 5e3)).join(); if (!casa.has(k)) casa.set(k, casa.size); return casa.get(k); }), S = Array.from({ length: casa.size }, () => [0, 0, 0]);
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [pos[I[t]], pos[I[t + 1]], pos[I[t + 2]]], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
      for (let k = 0; k < 3; k++) for (let e = 0; e < 3; e++) S[id[I[t + k]]][e] += n[e];
    }
    for (const n of S) { const l = Math.hypot(...n) || 1; n[0] /= l; n[1] /= l; n[2] /= l; }
    return id.map((k) => S[k]);
  };
  let grossa = I;
  for (let q = 0; q < niveis; q++) {
    grossa = I; // o nível anterior usa os mesmos pontos, já esculpidos: basta para a sombra, com um quarto das faces
    const N = normais(), meio = new Map(), J = [];
    const parte = (a, b) => {
      const k = a < b ? a * 1e6 + b : b * 1e6 + a; if (meio.has(k)) return meio.get(k);
      // o ponto novo segue a curva das normais, não a corda: a perna deixa de ser facetada
      const pa = pos[a], pb = pos[b], m = [0, 1, 2].map((e) => (pa[e] + pb[e]) / 2), d = (n, p) => (m[0] - p[0]) * n[0] + (m[1] - p[1]) * n[1] + (m[2] - p[2]) * n[2], da = d(N[a], pa), db = d(N[b], pb);
      pos.push(m.map((c, e) => c - 0.375 * (da * N[a][e] + db * N[b][e])));
      uv.push([(uv[a][0] + uv[b][0]) / 2, (uv[a][1] + uv[b][1]) / 2]);
      const w = new Map(); for (const f of [ossos[a], ossos[b]]) for (const [i, x] of f) w.set(i, (w.get(i) || 0) + x / 2);
      ossos.push(w); meio.set(k, pos.length - 1); return pos.length - 1;
    };
    for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t], I[t + 1], I[t + 2]], x = parte(a, b), y = parte(b, c), z = parte(c, a); J.push(a, x, z, x, b, y, z, y, c, x, y, z); }
    I = J;
  }
  // eixo de cada perna, por altura
  const F = 0.04, eixo = new Map(); for (const p of pos) { const k = Math.floor(p[1] / F); let e = eixo.get(k); if (!e) eixo.set(k, e = [9, -9, 9, -9]); const X = Math.abs(p[0]); e[0] = Math.min(e[0], X); e[1] = Math.max(e[1], X); e[2] = Math.min(e[2], p[2]); e[3] = Math.max(e[3], p[2]); }
  const centro = (y) => { const t = y / F - 0.5, k = Math.floor(t), a = eixo.get(k) || eixo.get(k + 1) || [0, 0.2, -0.08, 0.1], b = eixo.get(k + 1) || a, m = (i, j) => lerp((a[i] + a[j]) / 2, (b[i] + b[j]) / 2, t - k); return [m(0, 1), m(2, 3)]; };
  const N = normais(), calca = [];
  pos.forEach((p, i) => {
    const [ex, ez] = centro(p[1]), a = Math.atan2(Math.abs(p[0]) - ex, p[2] - ez), [h, f] = caimento(a, p[1], p[0] < 0 ? -1 : 1, p[0], cargo);
    calca.push(Math.sin(a), Math.cos(a), f * forca);
    N[i] = [...N[i]]; p.novo = p.map((c, e) => c + N[i][e] * h * forca);
  });
  pos.forEach((p) => { [p[0], p[1], p[2]] = p.novo; });
  const NF = normais(), giro = new THREE.Matrix3().setFromMatrix4(volta), n = pos.length, novo = new THREE.BufferGeometry();
  const P = new Float32Array(n * 3), Q = new Float32Array(n * 3), U = new Float32Array(n * 2), B = new Uint8Array(n * 4), W = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    v.set(...pos[i]).applyMatrix4(volta).toArray(P, i * 3);
    v.set(...NF[i]).applyMatrix3(giro).normalize().toArray(Q, i * 3);
    U.set(uv[i], i * 2);
    const w = [...ossos[i]].sort((a, b) => b[1] - a[1]).slice(0, 4), t = w.reduce((x, e) => x + e[1], 0) || 1; w.forEach(([b, x], k) => { B[i * 4 + k] = b; W[i * 4 + k] = x / t; });
  }
  for (const [k, a, t] of [['position', P, 3], ['normal', Q, 3], ['uv', U, 2], ['skinWeight', W, 4], ['aCalca', new Float32Array(calca), 3]]) novo.setAttribute(k, new THREE.BufferAttribute(a, t));
  novo.setAttribute('skinIndex', new THREE.BufferAttribute(B, 4)); novo.setIndex([...I, ...grossa]);
  novo.userData.talhada = true; o.geometry = novo; porDistancia(o, [[170, 0, I.length], [1e9, I.length, grossa.length]], [I.length, grossa.length]);
}
