import * as THREE from 'three';
import { cabo, casca, facetada, madeira } from './ferramentas.js';
import { ruido } from './gruta.js';

// Picareta feita à mão: cabo de galho, cabeça de pedra lascada e amarração de fibra. Metros; Y = cabo, Z = bico.
// O golpe muda com a altura do minério: há uma pose alta e uma baixa, e a mistura das duas leva o bico até o pedaço.

export const BICO = [0, 0.532, 0.192]; // ponta que bate, a partir da mão

export function fazPicareta() {
  const g = new THREE.Group(), sm = THREE.MathUtils.smoothstep, curva = (t) => 0.007 * Math.sin(t * 4.1);
  g.add(new THREE.Mesh(cabo(-0.125, 0.602, (t) => [curva(t), 0.0135 + 0.003 * sm(t, 0.7, 0.95), 0.0155 + 0.004 * sm(t, 0.7, 0.95) + 0.003 * Math.exp(-((t / 0.05) ** 2)), Math.max(Math.exp(-(((t - 0.17) / 0.1) ** 2)), 0.6 * Math.exp(-(((t - 0.55) / 0.12) ** 2)))], 60), madeira('#7d6244')));
  // cabeça: fuso de pedra, bico fino na frente e cunha curta atrás, lascado em planos
  const F = [], n = 15, zc = curva(0.94);
  for (let i = 0; i <= n; i++) {
    const t = i / n, z = zc - 0.128 + (BICO[2] - zc + 0.128) * t, corpo = Math.sin(Math.min(1, t / 0.42) * 1.57) * 0.55 + 0.45, afina = 1 - sm(t, 0.42, 1) * 0.95, y = 0.552 - 0.02 * sm(t, 0.45, 1), f = [];
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2, r = corpo * afina * (0.86 + 0.32 * ruido(i * 0.8, k * 1.3, 4)); f.push([Math.cos(a) * 0.027 * r, y + Math.sin(a) * 0.037 * r, z, 0]); }
    F.push(f);
  }
  const pedra = facetada(casca(F)), p = pedra.attributes.position, cor = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) { const v = 0.05 + 0.05 * ruido(p.getX(i) * 90, p.getY(i) * 90, p.getZ(i) * 90) + 0.06 * sm(p.getZ(i), 0.12, 0.19); for (let k = 0; k < 3; k++) cor.set([v * 1.04, v, v * 0.95], (i + k) * 3); } // bico gasto, mais claro
  pedra.setAttribute('color', new THREE.BufferAttribute(cor, 3));
  g.add(new THREE.Mesh(pedra, new THREE.MeshStandardMaterial({ name: 'pedra_lascada', vertexColors: true, roughness: 0.62, side: THREE.DoubleSide })));
  // amarração em X por cima da pedra e voltas no cabo
  const fibra = new THREE.MeshStandardMaterial({ name: 'fibra', color: '#6d5637', roughness: 0.92 }), fio = (pts, r) => g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, r, 5), fibra));
  for (const s of [1, -1]) { const P = []; for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2 * 4, q = (i / 96 - 0.5) * 0.014; P.push(new THREE.Vector3(Math.cos(a) * 0.0295, 0.552 + Math.sin(a) * 0.043, zc + s * Math.sin(a) * 0.024 + q)); } fio(P, 0.0023); }
  const V = []; for (let i = 0; i <= 110; i++) { const t = i / 110, a = t * Math.PI * 2 * 9; V.push(new THREE.Vector3(Math.sin(a) * 0.0172, 0.462 + 0.044 * t, curva(0.83) + Math.cos(a) * 0.0205)); } fio(V, 0.0022);
  g.name = 'picareta';
  return g;
}

const mistura = (a, b, k) => (typeof a === 'number' ? a + (b - a) * k : Array.isArray(a) ? a.map((x, i) => mistura(x, b[i], k)) : typeof a === 'object' ? Object.fromEntries(Object.keys(a).map((c) => [c, mistura(a[c], b[c], k)])) : a);

/** Golpe com o bico na altura pedida (m acima do pé). ALTO e BAIXO vêm de golpes.js, com a altura medida do bico em cada um. */
export function golpeNaAltura([alto, baixo], h, corpo = 'm') { const a = alto.altura[corpo], b = baixo.altura[corpo]; return mistura(baixo, alto, Math.max(0, Math.min(1, (h - b) / (a - b)))); }
