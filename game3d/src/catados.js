import * as THREE from 'three';

// Galhos e pedras soltas que se catam do chão. O sorteio sai da semente: são sempre os mesmos no mesmo lugar.
const _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _g = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

/** Matriz de uma peça do kit (em metros) deitada no terreno. */
export function deita(field, x, y, z, rot, s) {
  const e = 8;
  _n.set(field.H(x - e, y) - field.H(x + e, y), 2 * e, field.H(x, y - e) - field.H(x, y + e)).normalize();
  _q.setFromUnitVectors(Y, _n).multiply(_g.setFromAxisAngle(Y, rot));
  return new THREE.Matrix4().compose(_p.set(x, z, y), _q, _s.setScalar(48 * s));
}

function sorteio(a, b, c) {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822519) + 0x6d2b79f5; h ^= h >>> 13; return (h >>> 0) / 4294967296; };
}

const LADO = 1024; // pedaço do mapa (16 x 64)
export function catados(world, ci, cj, out) {
  const f = world.field, r = sorteio(ci, cj, (f.p.seed | 0) + 4099);
  for (let k = 0; k < 13; k++) {
    const x = (ci + r()) * LADO, y = (cj + r()) * LADO, tipo = r(), giro = r() * 6.283, tam = r(), h = f.H(x, y);
    if (h < 3 || f.slope(x, y) > 0.7) continue;
    const hab = f.habitat(x, y), beira = h < 26 || hab === 'serra' || hab === 'praia', sp = tipo < (beira ? 0.75 : 0.42) ? 'pedrinha' : 'galho';
    if (sp === 'galho' && hab === 'serra') continue;
    const s = sp === 'galho' ? 0.8 + 0.6 * tam : 0.75 + 0.55 * tam;
    out.push({ id: `k${ci},${cj},${k}`, kind: 'catar', sp, x, y, z: h, m: deita(f, x, y, h - 0.4, giro, s) });
  }
}
