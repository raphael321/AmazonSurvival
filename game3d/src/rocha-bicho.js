import * as THREE from 'three';
import { bvhFor } from './physics3d.js';

// A rocha para os bichos. Quem anda em cima da terra segue a altura do terreno, e o terreno não sabe da caverna: sem isto
// a onça andava no ar por cima do buraco do túnel, atravessava o arco e mordia quem estava lá embaixo.

const CELA = 16, LONGE = 60; // lado da célula do mapa e até onde vale medir a distância da pedra
const _r = new THREE.Ray(), _o = new THREE.Vector3(), _d = new THREE.Vector3();
const bate = (b, x, y, z, dx, dy, dz) => { // coordenadas do jogo; devolve a face atingida, em coordenadas do corpo
  _r.set(_o.set(x, z, y).applyMatrix4(b.inv), _d.set(dx, dz, dy).transformDirection(b.inv));
  return b.bvh.raycastFirst(_r, THREE.DoubleSide);
};
const dist = (b, h, x, y, z) => { const p = _o.copy(h.point).applyMatrix4(b.m); return Math.hypot(p.x - x, p.y - z, p.z - y); };

/** Quem está em (p.x, p.y, p.z) está dentro da caverna? Guarda a última resposta: todos os bichos perguntam do mesmo jogador. */
export function naCaverna(world, p) {
  const c = world.cave; if (!c || !c.ready) return false;
  const u = (c.ultimo ||= {}); if (u.x === p.x && u.y === p.y && u.z === p.z) return u.v;
  u.x = p.x; u.y = p.y; u.z = p.z; return (u.v = c.inside(p.x, p.y, p.z || 0));
}

const mapas = new WeakMap(); // malha da boca -> distância da pedra em cada célula, medida na primeira vez que alguém passa
function daPedra(b, field, x, y) {
  let M = mapas.get(b); if (!M) mapas.set(b, (M = new Map()));
  const i = Math.round(x / CELA), j = Math.round(y / CELA), k = i * 65536 + j; let v = M.get(k); if (v !== undefined) return v;
  const cx = i * CELA, cy = j * CELA, H = field.H(cx, cy); v = LONGE;
  for (const z of [H + 14, H + 30, H + 48]) {
    for (let a = 0; a < 12; a++) { const h = bate(b, cx, cy, z, Math.cos(a * 0.5236), Math.sin(a * 0.5236), 0); if (h) v = Math.min(v, dist(b, h, cx, cy, z)); }
    const cima = bate(b, cx, cy, z, 0, 0, 1); if (cima && cima.face.normal.dot(_r.direction) > 0) v = 0; // sai da pedra por dentro: o ponto está no miolo
  }
  M.set(k, v); return v;
}

/** Bicho da superfície não pisa aqui: buraco do túnel ou pedra da boca da caverna. */
export function bocaOcupa(world, x, y, folga) {
  const c = world.cave; if (!c || !c.ready || !c.mouth) return false;
  const m = Math.hypot(x - c.mouth.x, y - c.mouth.y); if (m > 1800) return false;
  const [ax, ay] = c.holeA, [bx, by] = c.holeB, ux = bx - ax, uy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1)));
  if (Math.hypot(x - ax - ux * t, y - ay - uy * t) < c.holeR + folga) return true;
  return !!c.mouthBody && m < c.size * 1.2 && daPedra(c.mouthBody, world.field, x, y) < folga + 6; // a medida é do meio da célula
}

/** Há rocha (caverna, boca ou penhasco) na linha reta entre dois pontos [x, y, z]? */
export function rochaEntre(world, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz); if (l < 1) return false;
  const corta = (c) => { const h = bate(c, a[0], a[1], a[2], dx / l, dy / l, dz / l); return !!h && dist(c, h, a[0], a[1], a[2]) < l; };
  const c = world.cave;
  if (c && c.ready && c.near2D(a[0], a[1], 200) && ((c.body && corta(c.body)) || (c.mouthBody && corta(c.mouthBody)))) return true;
  const M = world.pool && world.pool.models; if (!M || !world.streamer) return false;
  for (const p of world.streamer.propsNear(a[0], a[1], l + 500)) {
    if (p.kind !== 'cliff' || !p.phys) continue;
    const model = p.phys.model || M[p.phys.name]; if (!model) continue;
    if (corta({ bvh: bvhFor(model), m: p.phys.m, inv: p.phys.inverse || new THREE.Matrix4().copy(p.phys.m).invert() })) return true;
  }
  return false;
}

/** Alguma malha sólida (tora caída, pedra, parede, penhasco) corta a linha reta entre dois pontos [x, y, z]? Tronco em pé não conta. */
export function malhaEntre(world, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz); if (l < 1) return false;
  return world.physics.bodiesNear((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, l / 2 + 20).some((c) => { const h = bate(c, a[0], a[1], a[2], dx / l, dy / l, dz / l); return !!h && dist(c, h, a[0], a[1], a[2]) < l; });
}
