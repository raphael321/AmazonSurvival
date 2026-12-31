import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

// O que os corpos das lendas têm em comum: ossos sem rotação própria (+X frente, +Y cima, +Z direita), molas e alcance de dois ossos.

const { Vector3: V, Quaternion: Q, Matrix4: M4 } = THREE, { clamp } = THREE.MathUtils, v3 = (x, y, z) => new V(x, y, z), EUL = new THREE.Euler();
const _m = new M4(), _a = new V(), _b = new V(), _c = new V(), _q = new Q();
/** Rotação que leva o par (eixo, lado) de descanso ao par pedido. */
const base = (d, n, out) => { _a.copy(d).normalize(); _c.crossVectors(_a, n).normalize(); _b.crossVectors(_c, _a); return out.setFromRotationMatrix(_m.makeBasis(_a, _b, _c)); };
const leva = (d0, n0, d1, n1, out) => { base(d0, n0, _q).invert(); return base(d1, n1, out).multiply(_q); };

export class CorpoLenda {
  constructor(scene, gltf) {
    this.scene = scene; this.root = SkeletonUtils.clone(gltf.scene); this.root.updateMatrixWorld(true); this.b = {}; this.malhas = []; this.P = {}; this.pos0 = {};
    this.root.traverse((o) => { if (o.isBone) { this.b[o.name] = o; this.P[o.name] = o.userData.p0 = o.getWorldPosition(new V()); this.pos0[o.name] = o.position.clone(); } if (o.isSkinnedMesh) this.malhas.push(o); });
    this.group = new THREE.Group(); this.group.add(this.root); scene.add(this.group);
    this.pes = null; this.fase = 0; this.s = {}; this.t = 0; this.pisou = []; // pisou: lados que tocaram o chão neste quadro
  }
  dispose() { this.scene.remove(this.group); }

  /** Mola suave: valor nomeado que persegue o alvo. */
  vai(n, alvo, r, dt) { return (this.s[n] = this.s[n] === undefined ? alvo : this.s[n] + (alvo - this.s[n]) * (1 - Math.exp(-dt * r))); }
  giraOsso(n, x, y, z) { this.b[n].quaternion.setFromEuler(EUL.set(x, y, z, 'YZX')); }

  /** Dois ossos até o alvo (espaço do modelo). polo = para onde a dobra aponta. Devolve a rotação do último trecho. */
  alcanca(pai, a, b, c, alvo, polo, qPai) {
    const P = this.P, A = this.onde(a), l1 = P[b].distanceTo(P[a]), l2 = P[c].distanceTo(P[b]), d = v3().subVectors(alvo, A), m = 0.09 * (l1 + l2), cheio = l1 + l2 - m, D = Math.max(d.length() > cheio ? cheio + (m - 0.15) * (1 - Math.exp((cheio - d.length()) / m)) : d.length(), Math.abs(l1 - l2) + 0.5); d.normalize(); // perto de esticar de todo, o membro chega aos poucos: sem isso o joelho estala
    const k = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), h = l1 * Math.sqrt(1 - k * k), n = v3().copy(polo).addScaledVector(d, -polo.dot(d)).normalize();
    const joelho = v3().copy(A).addScaledVector(d, l1 * k).addScaledVector(n, h), fim = v3().copy(A).addScaledVector(d, D);
    const r1 = v3().subVectors(P[b], P[a]), r2 = v3().subVectors(P[c], P[b]), eixo0 = v3().crossVectors(r1, r2).normalize(), eixo1 = v3().crossVectors(v3().subVectors(joelho, A), v3().subVectors(fim, joelho)).normalize();
    if (eixo1.lengthSq() < 0.5) eixo1.copy(eixo0);
    const q1 = leva(r1, eixo0, v3().subVectors(joelho, A), eixo1, new Q()), q2 = leva(r2, eixo0, v3().subVectors(fim, joelho), eixo1, new Q());
    this.b[a].quaternion.copy(qPai).invert().multiply(q1); this.b[b].quaternion.copy(q1).invert().multiply(q2); return q2;
  }
  /** Posição e rotação de um osso no espaço do modelo, com a pose já posta nos ossos acima dele. */
  onde(n) { const L = []; for (let o = this.b[n]; o?.isBone; o = o.parent) L.push(o); const p = v3(); for (const o of L) p.applyQuaternion(o.quaternion).add(o.position); return p; }
  gira(n) { const q = new Q(); for (let o = this.b[n]; o?.isBone; o = o.parent) q.premultiply(o.quaternion); return q; }
}
