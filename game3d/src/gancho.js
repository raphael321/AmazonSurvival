import * as THREE from 'three';
import { madeira } from './ferramentas.js';
import { materialDaCorda } from './linha.js';

// Gancho da corda: três forquilhas de galho amarradas em volta de uma haste, com uma pedra comprida de peso no meio.
// Metros; +Y é para onde a corda sai, as garras ficam embaixo e viram para cima.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let modelo = null;
function vara(pts, r0, r1) { // galho que afina, com aFio (madeira gasta onde se pega)
  const c = new THREE.CatmullRomCurve3(pts), N = pts.length * 4, L = 7, g = new THREE.TubeGeometry(c, N, 1, L, false), P = g.attributes.position, d = new Float32Array(P.count);
  for (let i = 0; i <= N; i++) { const o = c.getPointAt(i / N), r = (r0 + (r1 - r0) * (i / N)) * (1 + 0.09 * Math.sin(i * 2.3)); for (let k = 0; k <= L; k++) { const q = i * (L + 1) + k; P.setXYZ(q, o.x + (P.getX(q) - o.x) * r, o.y + (P.getY(q) - o.y) * r, o.z + (P.getZ(q) - o.z) * r); d[q] = 0.3; } }
  g.setAttribute('aFio', new THREE.BufferAttribute(d, 1)); g.computeVertexNormals(); return g;
}
export function fazGancho() {
  if (!modelo) {
    modelo = new THREE.Group(); const M = madeira('#8d6a43'), fibra = materialDaCorda(), poe = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; modelo.add(o); };
    poe(vara([V(0, 0.13, 0), V(0.002, 0.05, 0.001), V(0, -0.06, -0.002), V(0.001, -0.17, 0)], 0.0135, 0.0165), M);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.3, c = Math.cos(a), s = Math.sin(a), p = (r, y) => V(c * r, y, s * r); poe(vara([p(0.021, 0.055), p(0.022, -0.03), p(0.024, -0.10), p(0.046, -0.152), p(0.088, -0.150), p(0.116, -0.112), p(0.124, -0.068)], 0.0105, 0.0035), M); }
    const volta = (y0, y1, r, n) => { const P = []; for (let i = 0; i <= n * 10; i++) { const a = (i / 10) * Math.PI * 2; P.push(V(Math.cos(a) * r, y0 + (y1 - y0) * (i / (n * 10)), Math.sin(a) * r)); } const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), n * 12, 0.0032, 5), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i), u.getX(i) * n * 1.6); poe(g, fibra); };
    volta(0.012, 0.058, 0.0335, 7); volta(-0.092, -0.066, 0.0345, 4); volta(0.092, 0.122, 0.0165, 5);
  }
  const g = modelo.clone(); g.scale.setScalar(48); return g;
}
const _y = new THREE.Vector3(0, 1, 0);
/** Vira o gancho para a corda sair na direção d. */
export function noGancho(g, d) { g.quaternion.setFromUnitVectors(_y, d); }
