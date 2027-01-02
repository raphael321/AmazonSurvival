import * as THREE from 'three';
import { RABO } from './projetil.js';

// Tiro com arco: segurar puxa a corda, soltar lança.
// Tiro: só a conta do tempo e da força. CorpoDoArco: o corpo de verdade em cima da captura de movimento (o clipe 'arco'):
// tronco e braço esquerdo levam o arco para onde se mira, a mão direita segura a corda, a corda e as pontas do arco cedem, a flecha fica encaixada.
const { Vector3: V, Quaternion: Q, MathUtils: U } = THREE, M = 48, G = Math.PI / 180;

export const ERGUE = 0.3, PUXA = 0.6, MINIMO = 0.3, SEGUE = 0.42; // segundos até encaixar, até puxar tudo; força mínima; tempo do corpo depois do tiro
export class Tiro {
  constructor() { this.fase = null; this.t = 0; this.puxa = 0; this.forca = 0; }
  get ativo() { return this.fase !== null; }
  get mirando() { return this.fase === 'puxa'; }
  para() { if (this.fase === 'puxa') { this.fase = 'baixa'; this.t = 0; } }
  /** segura: o botão está apertado; aperta: começou agora; pode: arco na mão, flecha na mochila e o corpo livre. Devolve 'tiro' no quadro em que a flecha sai. */
  passo(dt, { segura, aperta, pode }) {
    this.t += dt;
    if (!pode) { if (this.fase === 'puxa') this.para(); }
    else if (aperta && this.fase !== 'puxa') { this.fase = 'puxa'; this.t = 0; this.puxa = 0; }
    if (this.fase === 'puxa') {
      this.puxa = U.smoothstep(this.t, ERGUE, ERGUE + PUXA);
      if (!segura) {
        if (this.puxa < MINIMO) this.para();
        else { this.forca = (this.puxa - MINIMO) / (1 - MINIMO); this.fase = 'solta'; this.t = 0; return 'tiro'; }
      }
    } else if (this.fase && this.t > SEGUE) this.fase = null;
    return null;
  }
}

const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _q = new Q(), _p = new Q(), _w = new Q(), UM = new Q(), _m = new THREE.Matrix4();
const MEXE = ['Spine', 'Spine1', 'Spine2', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm'];
const REPOUSO = -0.096, CHEIO = -0.6, PUNHO = 0.08; // no espaço do arco (m): a corda solta, puxada até o queixo, e a pega. +Y é para onde ele atira, Z o comprimento

export class CorpoDoArco {
  constructor(raiz, grupo, malhaDaFlecha) {
    this.raiz = raiz; this.o = {}; raiz.traverse((o) => { if (o.isBone) this.o[o.name] = o; });
    this.arco = grupo.children[0]; this.madeiras = []; this.w = 0; this.estica = 0; this.vibra = 0;
    let corda = null;
    this.arco.traverse((m) => {
      if (!m.isMesh) return;
      const P = m.geometry.attributes.position; let so = true, tem = false;
      for (let i = 0; i < P.count; i++) if (P.getY(i) < -0.0935 && Math.abs(P.getX(i)) < 0.0025) tem = true; else so = false;
      if (so) { m.visible = false; corda ||= m.material; return; } // a corda do modelo é reta: a nossa dobra
      m.geometry = m.geometry.clone();
      if (tem && /corda/.test(m.material.name)) { // a outra face da corda vem junto com o cordão da pega
        corda = m.material; const I = m.geometry.index, n = []; if (I) { for (let i = 0; i < I.count; i += 3) if (![0, 1, 2].every((k) => P.getY(I.getX(i + k)) < -0.09)) n.push(I.getX(i), I.getX(i + 1), I.getX(i + 2)); m.geometry.setIndex(n); }
      }
      const y = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) y.set([P.getX(i), P.getY(i), P.getZ(i)], i * 3);
      this.madeiras.push({ m, y });
    });
    const fio = new THREE.CylinderGeometry(0.0024, 0.0024, 1, 5).translate(0, 0.5, 0);
    this.fios = [0, 1].map(() => { const f = new THREE.Mesh(fio, corda || new THREE.MeshStandardMaterial({ color: '#cbb892' })); f.castShadow = true; f.frustumCulled = false; this.arco.add(f); return f; });
    this.flecha = malhaDaFlecha; this.flecha.scale.setScalar(1 / M); this.flecha.visible = false; this.arco.add(this.flecha);
    this.poeCorda(REPOUSO, true);
  }

  /** Corda no ponto y (espaço do arco); as pontas cedem com ela. */
  poeCorda(y, ja) {
    const k = U.clamp((REPOUSO - y) / (REPOUSO - CHEIO), -0.12, 1);
    if (!ja && Math.abs(k - this.k) < 0.002) return;
    this.k = k;
    const cede = (z) => [-0.135 * k * Math.pow(Math.abs(z), 2.3), z * (1 - 0.05 * k * z * z)];
    for (const { m, y: base } of this.madeiras) {
      const P = m.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) { const z = base[i * 3 + 2], [dy, nz] = cede(z); P.setXYZ(i, base[i * 3], base[i * 3 + 1] + dy, nz); }
      P.needsUpdate = true;
    }
    this.no = y;
    for (const [i, s] of [[0, 1], [1, -1]]) {
      const [dy, z] = cede(0.985); _a.set(0, y, 0); _b.set(0, REPOUSO + dy, z * s).sub(_a);
      this.fios[i].position.copy(_a); this.fios[i].scale.set(1, _b.length(), 1); this.fios[i].quaternion.setFromUnitVectors(_c.set(0, 1, 0), _b.normalize());
    }
  }

  onde(o, v) { return v.setFromMatrixPosition(o.matrixWorld); }
  /** Gira um osso por um giro do mundo. */
  gira(o, q) { o.parent.getWorldQuaternion(_p); o.quaternion.premultiply(_w.copy(_p).invert().multiply(q).multiply(_p)); o.updateWorldMatrix(false, true); }

  /** Antes da pose do quadro: desfaz o que o anterior mudou, senão o que a captura deixa parado iria somando. */
  devolve() { if (this.antes) { for (const n of MEXE) this.o[n].quaternion.copy(this.antes[n]); this.antes = null; } }

  /** Depois da pose do quadro. w: peso do gesto; mira: direção no mundo; tiro: Tiro. */
  atualiza(w, mira, tiro, dt) {
    const o = this.o, puxando = tiro.fase === 'puxa', quer = puxando ? U.lerp(REPOUSO, CHEIO, tiro.puxa) : REPOUSO;
    if (tiro.fase === 'solta' && tiro.t < dt * 1.5) this.vibra = 1;
    this.vibra *= Math.exp(-dt * 9);
    if (w < 0.002 || !mira) { this.braco = this.saiu = this.torce = this.viraMao = null; this.segura = 0; if (w < 0.002) this.final = null; this.flecha.visible = false; this.poeCorda(REPOUSO); return; }
    for (const n of MEXE) (this.antes ||= {})[n] = o[n].quaternion.clone();
    this.raiz.updateWorldMatrix(true, true);
    // tronco e braço do arco para a mira
    const braco = () => this.onde(o.LeftHand, _a).sub(this.onde(o.LeftArm, _b)).normalize();
    for (const n of ['Spine', 'Spine1', 'Spine2']) this.gira(o[n], _q.copy(UM).slerp(new Q().setFromUnitVectors(braco(), mira), 0.3 * w));
    this.gira(o.LeftArm, _q.copy(UM).slerp(new Q().setFromUnitVectors(braco(), mira), w));
    // a cabeça olha a ponta da flecha
    { const f = new V(0, 0, 1).applyQuaternion(o.Head.getWorldQuaternion(new Q())), q = new Q().setFromUnitVectors(f, mira), a = 2 * Math.acos(U.clamp(Math.abs(q.w), 0, 1)); this.gira(o.Head, UM.clone().slerp(q, Math.min(1, (45 * G) / Math.max(a, 1e-5)) * 0.85 * w)); }
    // arco: em pé, um pouco deitado para a direita, mais quando se mira para baixo (senão a ponta bate na perna); antebraço torce primeiro, o punho completa
    const up = new V(0, 1, 0).addScaledVector(mira, -mira.y).normalize().applyAxisAngle(mira, (13 + Math.max(0, -Math.asin(U.clamp(mira.y, -1, 1)) / G) * 0.8 + 8 * U.smoothstep(tiro.puxa, 0, 1)) * G);
    const quat = (z) => { const x = new V().crossVectors(mira, z); return new Q().setFromRotationMatrix(_m.makeBasis(x, mira, z)); };
    const atual = this.arco.getWorldQuaternion(new Q()), z0 = new V(0, 0, 1).applyQuaternion(atual);
    if (!this.lado || w < 0.05) this.lado = z0.dot(up) < 0 ? -1 : 1; // o arco é igual dos dois lados: fica o que já estava para cima
    const alvo = quat(up.clone().multiplyScalar(this.lado)), falta = () => alvo.clone().multiply(this.arco.getWorldQuaternion(new Q()).invert());
    { const e = this.onde(o.LeftHand, new V()).sub(this.onde(o.LeftForeArm, _b)).normalize(), q = falta(); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); 
      // perto de meia volta os dois lados servem: segue o lado em que o antebraço já vinha torcendo, senão ele ia de +95 a -95 graus num quadro
      let t = 2 * Math.atan2(q.x * e.x + q.y * e.y + q.z * e.z, q.w); if (this.torce != null) t += Math.round((this.torce - t) / (2 * Math.PI)) * 2 * Math.PI; if (Math.abs(t) > 1.5 * Math.PI) t -= Math.sign(t) * 2 * Math.PI; this.torce = t;
      this.gira(o.LeftForeArm, new Q().setFromAxisAngle(e, U.clamp(t, -95 * G, 95 * G) * w)); }
    { const q = falta(); this.punho = (2 * Math.acos(U.clamp(Math.abs(q.w), 0, 1))) / G; 
      // o mesmo cuidado no punho: de dois caminhos opostos até a pega, segue o do quadro anterior
      if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const k = this.punho * G, r = new V(q.x, q.y, q.z).normalize(); let v = r.clone().multiplyScalar(k); const r2 = r.clone().multiplyScalar(k - 2 * Math.PI);
      if (this.viraMao && k > 1.9 && r2.distanceTo(this.viraMao) < v.distanceTo(this.viraMao)) v = r2; this.viraMao = v;
      const a = v.length() * w; this.gira(o.LeftHand, new Q().setFromAxisAngle(a > 1e-5 ? v.clone().normalize() : v.set(0, 0, 1), a)); }
    // mão direita na corda: dois ossos até o encaixe da flecha
    const larga = Math.max(0, (this.segura || 0) - dt / 0.22); // baixou o arco sem atirar, ou flecha nova em cima do tiro: a mão sai da corda aos poucos
    const segura = Math.max(larga, puxando ? U.smoothstep(tiro.t, 0.08, 0.26) : tiro.fase === 'solta' ? 1 - U.smoothstep(tiro.t, 0.02, 0.24) : 0);
    this.segura = segura;
    let y = quer + (tiro.fase === 'solta' ? this.vibra * 0.03 * Math.sin(tiro.t * 170) : 0);
    if (segura <= 0.001) this.braco = this.saiu = null;
    if (segura > 0.001) { // solta a corda, a mão fica onde estava e só depois relaxa
      if (puxando) this.pega = y;
      const no = this.arco.localToWorld(new V(0, puxando ? y : this.pega ?? y, 0)), dedos = () => this.onde(o.RightHandIndex2, new V()).add(this.onde(o.RightHandMiddle2, _b)).multiplyScalar(0.5);
      const clipe = [o.RightArm.quaternion.clone(), o.RightForeArm.quaternion.clone()];
      // cotovelo para fora, alto e um pouco para trás, sempre no mesmo lado. A conta parte da pose do quadro anterior:
      // partindo do clipe, ela às vezes achava a outra solução e o braço virava de estalo
      const polo = new V().crossVectors(mira, new V(0, 1, 0)).normalize().multiplyScalar(0.8).addScaledVector(mira, -0.3).addScaledVector(_c.set(0, 1, 0), 0.4);
      if (this.braco) { o.RightArm.quaternion.copy(this.braco[0]); o.RightForeArm.quaternion.copy(this.braco[1]); o.RightArm.updateWorldMatrix(false, true); }
      for (let volta = 0; volta < 5; volta++) this.alcanca(no.clone().sub(dedos()).add(this.onde(o.RightHand, _d)), polo);
      this.braco = [o.RightArm.quaternion.clone(), o.RightForeArm.quaternion.clone()];
      // entra e sai da corda andando a partir de onde o braço está: misturar duas poses quase opostas trocava de lado no meio
      const k = segura * w, antes = this.saiu || { q: clipe, k: 0 }, passo = k > 0.999 ? 1 : k >= antes.k ? (k - antes.k) / Math.max(1e-4, 1 - antes.k) : 1 - k / antes.k, rumo = k >= antes.k ? this.braco : clipe;
      const q = [0, 1].map((i) => antes.q[i].clone().slerp(rumo[i], U.clamp(passo, 0, 1))); this.saiu = { q, k };
      o.RightArm.quaternion.copy(q[0]); o.RightForeArm.quaternion.copy(q[1]); o.RightArm.updateWorldMatrix(false, true);
      if (puxando && tiro.puxa > 0) { const r = this.arco.worldToLocal(dedos()); if (segura > 0.99) y = U.clamp(r.y, CHEIO - 0.08, REPOUSO); } // o braço que não chega até lá puxa até onde chega
    }
    for (const n of MEXE) if (/Arm|Hand/.test(n)) ((this.final ||= {})[n] ||= new Q()).copy(o[n].quaternion);
    this.poeCorda(y);
    this.flecha.visible = puxando && tiro.t > 0.1;
    if (this.flecha.visible) { // rabo na corda, corpo encostado na pega
      const n = _a.set(0, this.no, 0), g = _b.set(0.021 * -this.lado, PUNHO, 0).sub(n).normalize();
      this.flecha.quaternion.setFromUnitVectors(_c.set(0, 1, 0), g); this.flecha.position.copy(n).addScaledVector(g, RABO / M);
    }
  }

  /** Como os braços estavam na mira do quadro anterior, uma vez só. */
  larga() { const f = this.final; this.final = null; return f; }

  alcanca(alvo, para) {
    const o = this.o, A = this.onde(o.RightArm, new V()), B = this.onde(o.RightForeArm, new V()), C = this.onde(o.RightHand, new V()), l1 = A.distanceTo(B), l2 = B.distanceTo(C), d = alvo.clone().sub(A), L = U.clamp(d.length(), Math.abs(l1 - l2) + 0.5, (l1 + l2) * 0.998);
    d.normalize();
    const polo = para.clone(); polo.addScaledVector(d, -polo.dot(d)); if (polo.lengthSq() < 1e-3) polo.set(0, 1, 0); polo.normalize();
    const c = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), s = Math.sqrt(Math.max(0, 1 - c * c)), E = A.clone().addScaledVector(d, l1 * c).addScaledVector(polo, l1 * s);
    this.gira(o.RightArm, new Q().setFromUnitVectors(B.sub(A).normalize(), E.clone().sub(A).normalize()));
    const B2 = this.onde(o.RightForeArm, new V()), C2 = this.onde(o.RightHand, new V()), fim = A.clone().addScaledVector(d, L);
    this.gira(o.RightForeArm, new Q().setFromUnitVectors(C2.sub(B2).normalize(), fim.sub(B2).normalize()));
  }
}
