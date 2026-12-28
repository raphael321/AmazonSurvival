import * as THREE from 'three';

// Corpo humano em cima do esqueleto do modelo: eixos anatômicos, limites das juntas e a conta da perna (IK).
//
// Cada osso tem uma pose neutra (em pé, braços soltos, pé reto). A postura é dada por D = giro do osso em relação
// à neutra, nos eixos do corpo: X para a esquerda, Y para cima, Z para a frente. A junta é D do osso visto do pai.
// Girar em X: positivo leva o tronco para a frente e a perna para trás.

const { Quaternion: Q, Vector3: V, Matrix4: M, MathUtils: U } = THREE;
const G = Math.PI / 180, X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1);
export const gira = (x = 0, y = 0, z = 0) => new Q().setFromEuler(new THREE.Euler(x * G, y * G, z * G, 'YXZ'));

export const LADOS = ['Left', 'Right'];
export const PAI = { Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck' };
for (const L of LADOS) Object.assign(PAI, { [L + 'UpLeg']: 'Hips', [L + 'Leg']: L + 'UpLeg', [L + 'Foot']: L + 'Leg', [L + 'ToeBase']: L + 'Foot', [L + 'Shoulder']: 'Spine2', [L + 'Arm']: L + 'Shoulder', [L + 'ForeArm']: L + 'Arm', [L + 'Hand']: L + 'ForeArm' });
export const OSSOS = ['Hips', ...Object.keys(PAI)]; // pai sempre antes do filho? a ordem abaixo garante
OSSOS.sort((a, b) => fundo(a) - fundo(b));
export const CIMA_DO_CORPO = OSSOS.filter((n) => !/Leg|Foot|Toe|Hips/.test(n));
function fundo(n) { let k = 0; while ((n = PAI[n])) k++; return k; }

// Limites em graus, por eixo do lado esquerdo (o direito é espelhado): [mín, máx]. x = flexão com o sinal do eixo X,
// y = giro ao longo do osso, z = para o lado. Amplitudes médias de docs/13-locomocao.md, com folga onde o modelo
// divide o movimento entre vários ossos (coluna, clavícula).
export const LIMITES = {
  Spine: { x: [-12, 30], y: [-12, 12], z: [-12, 12] },
  Spine1: { x: [-12, 30], y: [-12, 12], z: [-12, 12] },
  Spine2: { x: [-12, 30], y: [-12, 12], z: [-12, 12] },
  Neck: { x: [-30, 30], y: [-40, 40], z: [-25, 25] },
  Head: { x: [-30, 30], y: [-40, 40], z: [-25, 25] },
  UpLeg: { x: [-122, 30], y: [-40, 50], z: [-20, 40] }, // flexão 122 com o joelho dobrado, extensão 30, giro interno 40, externo 50, abdução 40, adução 20
  Leg: { x: [0, 145], y: [-10, 10], z: [-6, 6] }, // joelho só dobra para trás
  Foot: { x: [-32, 45], y: [-20, 20], z: [-20, 30] }, // ponta para cima 32 (com peso, na corrida), para baixo 45
  ToeBase: { x: [-65, 40], y: [-5, 5], z: [-5, 5] },
  Shoulder: { x: [-20, 20], y: [-25, 25], z: [-12, 30] },
  Arm: { balanco: { frente: 170, tras: 50 }, y: [-90, 70] },
  ForeArm: { x: [-150, 0], y: [-85, 85], z: [-10, 12] }, // cotovelo de 0 a 150
  Hand: { x: [-20, 30], y: [-15, 15], z: [-60, 70] }, // desvio radial 20 e ulnar 30; dobra 70 e estende 60
};
const FOLGA = 5; // graus antes do limite em que a junta começa a endurecer
function segura(v, a, b) {
  const f = Math.min(FOLGA, (b - a) / 4);
  if (v > b - f) return b - f * Math.exp(-(v - b + f) / f);
  if (v < a + f) return a + f * Math.exp((v - a - f) / f);
  return v;
}
const _e = new THREE.Euler(), _q = new Q(), _q2 = new Q(), _v = new V();
/** Ângulos da junta em graus, no lado esquerdo: flexão x, giro y, lado z. */
export function angulos(q, lado) {
  _e.setFromQuaternion(q, 'XZY');
  return { x: _e.x / G, y: (_e.y / G) * lado, z: (_e.z / G) * lado };
}
/** Traz a junta para dentro do limite. Devolve quantos graus passava (0 = estava dentro). */
export function limita(q, nome, lado) {
  const L = LIMITES[nome];
  if (!L) return 0;
  if (L.balanco) { // ombro: primeiro a direção do braço, depois o giro no próprio eixo
    const s = Math.hypot(q.y, q.w) || 1;
    _q.set(0, (q.y / s) * Math.sign(q.w || 1), 0, Math.abs(q.w) / s); // giro no eixo do osso
    _q2.copy(q).multiply(_q.clone().invert());
    let t = (2 * Math.atan2(_q.y, _q.w)) / G * lado, passa = 0;
    const t2 = segura(t, ...L.y);
    if (t < L.y[0] || t > L.y[1]) passa = Math.max(L.y[0] - t, t - L.y[1]);
    _v.set(0, -1, 0).applyQuaternion(_q2); // para onde o braço aponta
    const atras = Math.atan2(-_v.z, Math.hypot(_v.y, _v.x)) / G;
    if (atras > L.balanco.tras - FOLGA) {
      const novo = segura(atras, -200, L.balanco.tras);
      passa = Math.max(passa, atras - L.balanco.tras);
      const h = Math.hypot(_v.x, _v.y) || 1, w = new V((_v.x / h) * Math.cos(novo * G), (_v.y / h) * Math.cos(novo * G), -Math.sin(novo * G));
      _q2.premultiply(new Q().setFromUnitVectors(_v, w));
    }
    q.copy(_q2).multiply(_q.setFromAxisAngle(Y, t2 * lado * G));
    return Math.max(0, passa);
  }
  const a = angulos(q, lado);
  let passa = 0;
  for (const k of ['x', 'y', 'z']) { passa = Math.max(passa, L[k][0] - a[k], a[k] - L[k][1]); a[k] = segura(a[k], ...L[k]); }
  q.setFromEuler(_e.set(a.x * G, a.y * lado * G, a.z * lado * G, 'XZY'));
  return Math.max(0, passa);
}
export const nomeDaJunta = (osso) => osso.replace(/^(Left|Right)/, '');
export const ladoDoOsso = (osso) => (osso.startsWith('Right') ? -1 : 1);

export class Esqueleto {
  /** raiz: cena do modelo na pose 'em pé' (braços soltos), com as matrizes em dia. Tudo no espaço da raiz, em metros. */
  constructor(raiz) {
    this.raiz = raiz;
    this.o = {};
    for (const n of OSSOS) this.o[n] = raiz.getObjectByName(n);
    raiz.updateWorldMatrix(true, true);
    const inv = new M().copy(raiz.matrixWorld).invert(), m = new M(), p = {}, q = {}, lixo = new V();
    for (const n of OSSOS) { m.multiplyMatrices(inv, this.o[n].matrixWorld); m.decompose((p[n] = new V()), (q[n] = new Q()), lixo); }
    m.multiplyMatrices(inv, this.o.Hips.parent.matrixWorld).decompose((this.pP = new V()), (this.pQ = new Q()), lixo);
    this.desvio = {}; // posição do osso no pai
    for (const n of OSSOS) if (PAI[n]) this.desvio[n] = p[n].clone().sub(p[PAI[n]]).applyQuaternion(q[PAI[n]].clone().invert());
    // pose neutra: gira cada osso o mínimo para o segmento ficar na vertical
    const N = (this.N = {}), reto = (n, filho, d) => q[n].clone().premultiply(new Q().setFromUnitVectors(p[filho].clone().sub(p[n]).normalize(), d));
    for (const n of ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head']) N[n] = q[n].clone();
    const baixo = new V(0, -1, 0);
    for (const L of LADOS) {
      N[L + 'UpLeg'] = reto(L + 'UpLeg', L + 'Leg', baixo);
      N[L + 'Leg'] = reto(L + 'Leg', L + 'Foot', baixo);
      const f = p[L + 'ToeBase'].clone().sub(p[L + 'Foot']), yaw = new Q().setFromAxisAngle(Y, -Math.atan2(f.x, f.z));
      N[L + 'Foot'] = q[L + 'Foot'].clone().premultiply(yaw);
      N[L + 'ToeBase'] = q[L + 'ToeBase'].clone().premultiply(yaw);
      N[L + 'Shoulder'] = q[L + 'Shoulder'].clone();
      N[L + 'Arm'] = reto(L + 'Arm', L + 'ForeArm', baixo);
      N[L + 'ForeArm'] = reto(L + 'ForeArm', L + 'Hand', baixo);
      const mao = this.o[L + 'HandMiddle1'] || raiz.getObjectByName(L + 'HandMiddle1');
      N[L + 'Hand'] = q[L + 'Hand'].clone();
      if (mao) N[L + 'Hand'].premultiply(new Q().setFromUnitVectors(mao.position.clone().applyQuaternion(q[L + 'Hand']).normalize(), baixo));
    }
    this.coxa = p.LeftLeg.distanceTo(p.LeftUpLeg); this.canela = p.LeftFoot.distanceTo(p.LeftLeg);
    this.meia = Math.abs(p.LeftUpLeg.x);
    this.pernaToda = this.coxa + this.canela;
    this.bola = Math.hypot(p.LeftToeBase.x - p.LeftFoot.x, p.LeftToeBase.z - p.LeftFoot.z);
    this.tornozelo = p.LeftFoot.y; this.alturaDedo = p.LeftToeBase.y;
    this.alturaBacia = this.desvioQuadril().y; // da bacia ao centro dos quadris (negativo)
    this.W = {}; this.P = {}; this.D = {}; this.local = {};
    for (const n of OSSOS) { this.W[n] = new Q(); this.P[n] = new V(); this.D[n] = new Q(); this.local[n] = new Q(); }
    this.posBacia = new V();
    this.torcao = { Left: 0, Right: 0 }; this.dobra = {}; this.punho = {};
    this.pega = {}; // onde a mão segura um cabo, visto do osso da mão
    for (const [L, n] of [['Left', 'pega_e'], ['Right', 'pega_d']]) { const o = raiz.getObjectByName(n); if (o) this.pega[L] = { p: o.position.clone(), q: o.quaternion.clone() }; }
  }

  desvioQuadril() { const a = this.desvio.LeftUpLeg.clone().add(this.desvio.RightUpLeg).multiplyScalar(0.5); return a.applyQuaternion(this.N.Hips); }

  /** Lê a pose que está nos ossos (a do clipe). */
  le() {
    for (const n of OSSOS) this.local[n].copy(this.o[n].quaternion);
    this.posBacia.copy(this.o.Hips.position).applyQuaternion(this.pQ).add(this.pP);
    this.anda();
    return this;
  }
  /** Refaz posições e giros no espaço do corpo a partir dos giros locais. */
  anda(de = OSSOS) {
    for (const n of de) {
      const pai = PAI[n];
      if (pai) {
        this.W[n].copy(this.W[pai]).multiply(this.local[n]);
        this.P[n].copy(this.desvio[n]).applyQuaternion(this.W[pai]).add(this.P[pai]);
      } else { this.W[n].copy(this.pQ).multiply(this.local[n]); this.P[n].copy(this.posBacia); }
      this.D[n].copy(this.W[n]).multiply(_q.copy(this.N[n]).invert());
    }
  }
  /** Giro local que deixa o osso com a postura D, dado o pai como está agora. */
  paraLocal(n, D, alvo = new Q()) {
    alvo.copy(D).multiply(this.N[n]);
    return alvo.premultiply(_q.copy(PAI[n] ? this.W[PAI[n]] : this.pQ).invert());
  }
  poe(n, D) { this.paraLocal(n, D, this.local[n]); this.anda([n]); }
  /** Junta: postura do osso vista do pai. A bacia não tem limite. */
  junta(n, alvo = new Q()) { return alvo.copy(this.D[PAI[n]]).invert().multiply(this.D[n]); }

  /** Aplica o limite da junta e devolve quantos graus ela passava. */
  limita(n) {
    const q = this.junta(n, new Q()), passa = limita(q, nomeDaJunta(n), ladoDoOsso(n));
    this.poe(n, q.premultiply(this.D[PAI[n]]));
    return passa;
  }

  /** Perna: põe o tornozelo em 'alvo' com o joelho apontando para 'frente'. pe: postura do pé. dedo: graus. */
  perna(L, alvo, frente, pe, dedo) {
    const h = this.P[L + 'UpLeg'], a = _v.copy(alvo).sub(h), l1 = this.coxa, l2 = this.canela;
    const d = U.clamp(a.length(), Math.abs(l1 - l2) + 0.05, (l1 + l2) * 0.9995);
    a.normalize();
    const eixo = new V().crossVectors(_up.copy(a).negate(), frente).normalize(); // eixo da dobradiça (para a esquerda)
    const A = Math.acos(U.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    const coxa = a.clone().applyAxisAngle(eixo, -A), joelho = h.clone().addScaledVector(coxa, l1);
    const canela = h.clone().addScaledVector(a, d).sub(joelho).normalize();
    const base = (dir) => { const y = dir.clone().negate(), z = new V().crossVectors(eixo, y); return new Q().setFromRotationMatrix(new M().makeBasis(eixo, y, z)); };
    this.poe(L + 'UpLeg', base(coxa));
    this.poe(L + 'Leg', base(canela));
    this.poe(L + 'Foot', pe);
    this.poe(L + 'ToeBase', pe.clone().multiply(gira(-dedo)));
  }

  /** Braço: põe o punho em 'alvo' com o cotovelo apontando para 'polo' (só ombro e cotovelo). Sem polo, o cotovelo cai para trás, para baixo e um pouco para fora. prona: graus que a palma vira para baixo. */
  braco(L, alvo, polo, prona = 0) {
    const l = ladoDoOsso(L), o = this.P[L + 'Arm'], a = alvo.clone().sub(o), l1 = this.desvio[L + 'ForeArm'].length(), l2 = this.desvio[L + 'Hand'].length();
    const d = U.clamp(a.length(), Math.abs(l1 - l2) + 0.09, (l1 + l2) * 0.985);
    a.normalize();
    const eixo = polo ? new V().crossVectors(a, polo) : new V(1, l * 0.6, 0).applyQuaternion(this.D.Spine2).cross(a).cross(a).negate(), A = Math.acos(U.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    // braço quase apontando para o polo: o cotovelo não tem lado certo. Ele roda em volta do braço no máximo 9 graus por conta, nunca de estalo
    const antes = this.dobra[L];
    if (antes) {
      antes.addScaledVector(a, -antes.dot(a));
      if (antes.lengthSq() > 0.02) { eixo.addScaledVector(antes.normalize(), 0.12).normalize(); const r = antes.angleTo(eixo) / G; if (r > 9) eixo.copy(antes.lerp(eixo, 9 / r)); }
    }
    this.dobra[L] = eixo.normalize().clone();
    const cima = a.clone().applyAxisAngle(eixo, A), ante = a.multiplyScalar(d).addScaledVector(cima, -l1).normalize();
    const base = (dir) => { const y = dir.clone().negate(); return new Q().setFromRotationMatrix(new M().makeBasis(eixo, y, new V().crossVectors(eixo, y))); };
    this.poe(L + 'Arm', base(cima)); this.limita(L + 'Arm');
    this.poe(L + 'ForeArm', base(ante).multiply(gira(0, -l * prona, 0))); this.limita(L + 'ForeArm');
  }
  /** Mão fechada num cabo: ponto da pega, direção do cabo e, se houver, para onde vai o gume. Sem gume, a palma fica como for mais natural; polegar: 1 para o lado da ponta, -1 para o pé do cabo. */
  agarra(L, ponto, dir, polo, gume = null, polegar = 1) {
    const r = this.pega[L], N = this.N[L + 'Hand'], mao = L + 'Hand', W = new Q();
    if (gume) {
      const z = gume.clone().addScaledVector(dir, -gume.dot(dir)).normalize();
      W.setFromRotationMatrix(new M().makeBasis(new V().crossVectors(dir, z), dir, z)).multiply(r.q.clone().invert());
      this.braco(L, ponto.clone().sub(r.p.clone().applyQuaternion(W)), polo);
    } else {
      this.braco(L, ponto, polo, 45);
      for (let i = 0; i < 2; i++) {
        W.copy(this.D[L + 'ForeArm']).multiply(N);
        const y = new V(0, 1, 0).applyQuaternion(r.q).applyQuaternion(W);
        W.premultiply(new Q().setFromUnitVectors(y, dir.clone().multiplyScalar(polegar)));
        this.braco(L, ponto.clone().sub(r.p.clone().applyQuaternion(W)), polo, 45);
      }
    }
    // o antebraço faz o giro da palma; o punho completa
    const D = W.clone().multiply(N.clone().invert()), f = this.D[L + 'ForeArm'].clone(), j = f.clone().invert().multiply(D);
    // giro contínuo: segue o lado em que já vinha e muda no máximo 16 graus por quadro, senão a palma vira de estalo
    const de = this.torcao[L]; let t = 2 * Math.atan2(j.y, j.w) / G;
    t -= 360 * Math.round((t - de) / 360);
    this.torcao[L] = t = de + U.clamp(U.clamp(t, -84, 84) - de, -16, 16);
    this.poe(L + 'ForeArm', f.multiply(gira(0, t, 0))); this.limita(L + 'ForeArm');
    this.poe(mao, D); this.limita(mao);
    const p = this.punho[L]; // o punho também não vira de estalo
    if (p) { const a = p.angleTo(this.local[mao]) / G; if (a > 17) { this.local[mao].copy(p.slerp(this.local[mao], 17 / a)); this.anda([mao]); } }
    this.punho[L] = this.local[mao].clone();
  }

  /** Escreve a pose nos ossos. */
  grava() {
    for (const n of OSSOS) this.o[n].quaternion.copy(this.local[n]);
    this.o.Hips.position.copy(this.posBacia).sub(this.pP).applyQuaternion(_q.copy(this.pQ).invert());
  }
}
const _up = new V();
export { X, Y, Z };
