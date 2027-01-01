// Lê um movimento do Ajian Motion (JSON, licença MIT) e devolve a postura de cada osso do nosso corpo.
// Lá: 51 ossos, pose de repouso em A, esquerda em -X. Aqui: postura D em relação ao corpo em pé de braços soltos
// (esqueleto.js), esquerda em +X. A bacia sai em metros da perna de referência deles e depois é posta na nossa escala.
import * as THREE from 'three';
const { Quaternion: Q, Vector3: V } = THREE;

const OSSO = { Hips: 1, Neck: 4, Head: 5, LeftShoulder: 6, LeftArm: 7, LeftForeArm: 8, LeftHand: 9, RightShoulder: 32, RightArm: 33, RightForeArm: 34, RightHand: 35, LeftUpLeg: 69, LeftLeg: 70, LeftFoot: 71, LeftToeBase: 72, RightUpLeg: 83, RightLeg: 84, RightFoot: 85, RightToeBase: 86 };
const FILHO = { 7: 8, 8: 9, 9: 13, 33: 34, 34: 35, 35: 39, 69: 70, 70: 71, 83: 84, 84: 85 };
export const PERNA = 0.84; // coxa + canela do esqueleto deles (m)
export const BACIA0 = 0.91; // altura da bacia deles em pé

/** rig e clipe: os JSON deles. Devolve quadros [{ D: { osso: Quaternion }, p: Vector3 }], a 60 por segundo. */
export function le(rig, clipe) {
  const ids = rig.ids, vira = (v) => new V(-v[0], v[1], v[2]), baixo = new V(0, -1, 0), A0 = {};
  for (const [a, b] of Object.entries(FILHO)) A0[a] = new Q().setFromUnitVectors(baixo, vira(rig.rest[b]).sub(vira(rig.rest[a])).normalize());
  const quadros = clipe.poses.map((r) => {
    const G = {};
    ids.forEach((id, i) => {
      const o = 3 + i * 4, q = new Q(r[o], -r[o + 1], -r[o + 2], r[o + 3]).normalize(), pai = G[rig.parent[id]];
      G[id] = pai ? pai.clone().multiply(q) : q;
    });
    const D = {};
    for (const [n, id] of Object.entries(OSSO)) D[n] = A0[id] ? G[id].clone().multiply(A0[id]) : G[id].clone();
    const peito = G[3];
    D.Spine = D.Hips.clone().slerp(peito, 1 / 3); D.Spine1 = D.Hips.clone().slerp(peito, 2 / 3); D.Spine2 = peito.clone();
    return { D, p: new V(-r[0], r[1], r[2]) };
  });
  const n = Math.round(clipe.duration * 60), F = quadros.length - 1;
  return Array.from({ length: n + 1 }, (_, i) => { // tudo a 60 quadros por segundo
    const x = Math.min(F, (i / 60 / clipe.duration) * F), a = Math.floor(x), b = Math.min(F, a + 1), t = x - a, D = {};
    for (const k in quadros[a].D) D[k] = quadros[a].D[k].clone().slerp(quadros[b].D[k], t);
    return { D, p: quadros[a].p.clone().lerp(quadros[b].p, t) };
  });
}
