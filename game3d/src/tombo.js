import * as THREE from 'three';
import RAPIER from './vendor/rapier.js';
import { grupo, CHAO, SOLTO, GENTE, BICHO, ESQ, DIR } from './fisica.js';

// O corpo de um bicho abatido: cai mole, do jeito em que estava e com a velocidade que levava, e se ajeita no chão.
// Cada pedaço (bacia, peito, pescoço, cabeça, duas partes por perna, cauda) é um casco tirado da própria malha, na
// pose da hora do golpe, preso ao de cima por uma junta com limites de bicho de verdade.
const M = 48, V = THREE.Vector3, ANG = [3, 4, 5]; // eixos de giro da junta no Rapier: em volta do eixo dado e os outros dois
const MOLA = { peito: [700, 700, 45], cabeca: [160, 160, 20], cauda: [6, 6, 5] }; // rigidez ao dobrar, ao abrir e torcer, e amortecimento
const DIRS = []; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) DIRS.push(new V(x, y, z).normalize());
const ABRE = { peito: 18, cabeca: 28, cauda: 70 }; // até onde cada junta sai da pose do golpe, em graus
const _v = new V(), _w = new V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
const acima = (b) => { const L = []; for (; b && b.isBone; b = b.parent) L.push(b); return L; };
const comum = (bs) => bs.filter(Boolean).map(acima).reduce((a, b) => a.filter((x) => b.includes(x)))[0];

/** Quais ossos mandam em cada pedaço. Vale para os esqueletos da Tripo, que mudam de bicho para bicho. */
function pedacos(rig) {
  if (rig.medidas.pedacos) return rig.medidas.pedacos;
  const B = rig.bones, nome = (b) => Object.keys(B).find((n) => B[n] === b), L = [], frente = rig.legs.filter((l) => l.front), tras = rig.legs.filter((l) => !l.front);
  const bacia = comum([...tras.map((l) => l.chain[0].parent), ...frente.map((l) => l.chain[0].parent), B.Spine_0]) || B.Root, peito = comum([...frente.map((l) => l.chain[0].parent), B.Head_0?.parent]);
  L.push({ osso: nome(bacia), tipo: 'bacia' });
  const m = (rig.len * rig.group.scale.x) / M; // roedor e dinossauro têm o dorso duro: com duas partes, a malha torcia no meio
  if (peito && peito !== bacia && m > 1 && m < 5) L.push({ osso: nome(peito), tipo: 'peito' });
  const longo = B.Head_2 && B.Head_0.getWorldPosition(new V()).distanceTo(B.Head_2.getWorldPosition(new V())) > rig.group.scale.x * rig.len * 0.2; // pescoço comprido: dobra em três lugares
  for (const n of longo ? ['Head_0', 'Head_1', 'Head_2'] : ['Head_0']) if (B[n]) L.push({ osso: n, tipo: 'cabeca' });
  for (const l of rig.legs) for (let k = 0; k < Math.min(2, l.chain.length); k++) L.push({ osso: nome(l.chain[k]), tipo: k ? 'canela' : 'coxa', esq: l.left, pe: nome(l.chain[Math.min(k + 1, l.chain.length - 1)]) });
  if (B.Tail_1) for (const n of ['Tail_0', 'Tail_1']) L.push({ osso: n, tipo: 'cauda' });
  return (rig.medidas.pedacos = L);
}

/** Cascos na pose de agora: 26 pontos extremos de cada pedaço, em metros. Dividir pela soma dos pesos é preciso:
 * arredondados, eles não somam 1, e longe do centro do mapa isso punha vértices a mais de um metro do lugar. */
function cascos(rig, dono) {
  const pts = new Map([...new Set(dono.values())].map((s) => [s, []]));
  rig.root.traverse((o) => {
    if (!o.isSkinnedMesh || o.userData.pelo) return;
    const g = o.geometry, n = g.attributes.position.count, I = g.attributes.skinIndex, P = g.attributes.skinWeight, passo = Math.max(1, Math.floor(n / 2500));
    for (let i = 0; i < n; i += passo) {
      let w = -1, j = 0, soma = 0; for (let c = 0; c < 4; c++) { const a = P.getComponent(i, c); soma += a; if (a > w) { w = a; j = I.getComponent(i, c); } }
      const s = dono.get(o.skeleton.bones[j]); if (!s) continue;
      pts.get(s).push(o.getVertexPosition(i, new V()).applyMatrix4(o.matrixWorld).divideScalar(M * soma));
    }
  });
  return pts;
}

export function monta(F, rig, d) {
  rig.group.updateMatrixWorld(true); // a partir do grupo: com a matriz dele velha, metade dos ossos ficava noutro lugar e os cascos saíam esticados
  const P = pedacos(rig), B = rig.bones, seg = P.map((p) => ({ ...p, b: B[p.osso] })), porOsso = new Map(seg.map((s) => [s.b, s])), dono = new Map();
  for (const b of Object.values(B)) { const s = acima(b).map((x) => porOsso.get(x)).find(Boolean) || seg[0]; dono.set(b, s); }
  const pts = cascos(rig, dono), C = F.entra({ tipo: 'bicho', max: 7, rig, d }), anda = new V(Math.cos(d.a), 0, Math.sin(d.a)), corpo = d.speed / M;
  const lado = new V(-Math.sin(d.a), 0, Math.cos(d.a)), g = d.golpe || { x: 0, y: 0, forca: 0 };
  const tam = (rig.len * rig.group.scale.x) / M; // comprimento em metros
  const presas = F.mundo.impulseJoints.raw;
  for (const s of seg) {
    s.pos = s.b.getWorldPosition(new V()).divideScalar(M); s.quat = s.b.getWorldQuaternion(new THREE.Quaternion()); s.local = s.b.quaternion.clone();
    s.pai = acima(s.b).slice(1).map((x) => porOsso.get(x)).find(Boolean);
    const tronco = s.tipo === 'bacia' || s.tipo === 'peito', c = (s.c = F.corpo(RAPIER.RigidBodyDesc.dynamic().setTranslation(s.pos.x, s.pos.y, s.pos.z).setLinearDamping(0.05).setAngularDamping(tronco ? 0.8 : 1.6).setCanSleep(false).setCcdEnabled(tam < 1), C));
    const L = pts.get(s) || [], centro = L.reduce((a, p) => a.add(p), new V()).divideScalar(L.length || 1); let feito = false;
    // a carne amassa: o casco é um pouco menor que a pele, e o corpo assenta no chão em vez de pousar em cima dele
    const e = new Float32Array(26 * 3), enc = tam < 1 ? 0.97 : tronco ? 0.93 : 0.88;
    if (L.length > 7) {
      DIRS.forEach((n, k) => { let m = -Infinity, x = null; for (const p of L) { const t = p.dot(n); if (t > m) { m = t; x = p; } } _v.copy(x).sub(centro).multiplyScalar(enc).add(centro).sub(s.pos); e.set([_v.x, _v.y, _v.z], k * 3); });
      const h = RAPIER.ColliderDesc.convexHull(e); if (h) { F.mundo.createCollider(veste(h, s, tronco), c.b); feito = true; }
    }
    if (!feito) F.mundo.createCollider(veste(RAPIER.ColliderDesc.ball(tam * 0.03), s, tronco), c.b);
    Object.assign(c, { raio: Math.max(0.04, tam * (tronco ? 0.12 : 0.04)), dens: 940 });
    // o que ele levava: a corrida, o pulo e o tranco do golpe, maior no alto do corpo
    const alto = Math.max(0, Math.min(1, (s.pos.y - d.z / M) / (rig.height * rig.group.scale.x / M)));
    _v.copy(anda).multiplyScalar(corpo).addScaledVector(_w.set(g.x, 0.12, g.y), g.forca * (0.35 + alto)).setY(_v.y + (d.jz > 0 ? (d.vz || 0) / M : 0));
    c.b.setLinvel(_v, true); c.v.copy(_v);
  }
  // sem golpe de lado (de frente, por trás) as pernas dobram e ele deita para um dos lados
  const q = (g.x * lado.x + g.y * lado.z) || (Math.random() - 0.5), k = Math.sign(q) * Math.min(1.6, 1 / Math.sqrt(tam));
  // o corpo inteiro gira em volta dos pés, para onde o golpe empurra: girar só o tronco não vence as pernas plantadas
  const eixo = anda.clone().multiplyScalar(Math.sign(q)), pe = d.z / M, deita = (w, solto) => { // solto: gira em volta do próprio corpo, sem empurrar
    const o = seg[0].c.p1, y = solto ? o.y : C.t ? F.world.field.H(o.x * M, o.z * M) / M : pe;
    for (const s of seg) { const p = s.c.p1, a = s.c.b.angvel(), v = s.c.b.linvel(), r = _v.set(p.x - o.x, p.y - y, p.z - o.z), g = _w.copy(eixo).multiplyScalar(w), l = r.crossVectors(g, r.clone()); s.c.b.setAngvel({ x: a.x + g.x, y: a.y, z: a.z + g.z }, true); s.c.b.setLinvel({ x: v.x + l.x, y: v.y + l.y, z: v.z + l.z }, true); }
  };
  deita(Math.abs(k));

  // cede primeiro o lado para onde ele cai; as pernas do outro lado seguram mais um instante, e é isso que o deita
  const duras = [], escora = (s) => _v.copy(s.b.getWorldPosition(_v)).divideScalar(M).sub(seg[0].pos).dot(lado) * Math.sign(q) < 0;
  for (const s of seg) {
    if (!s.pai) continue;
    const a = s.pos.clone().sub(s.pai.pos), o = { x: 0, y: 0, z: 0 };
    if (s.tipo === 'canela') { // joelho: dobradiça, para o lado em que já é dobrada, e quase não passa de esticada
      const j = F.mundo.createImpulseJoint(RAPIER.JointData.revolute(a, o, lado), s.pai.c.b, s.c.b, true), u = _v.copy(s.pos).sub(s.pai.pos), pe = B[s.pe].getWorldPosition(new V()).divideScalar(M).sub(s.pos), t = Math.atan2(_w.crossVectors(u, pe).dot(lado), u.dot(pe));
      j.setContactsEnabled(false); if (tam > 5) j.setLimits(-1.1, 1.1); else if (t > 0) j.setLimits(-t * 0.9, 0.6); else j.setLimits(-0.6, -t * 0.9);
      const mole = () => j.configureMotorPosition((t > 0 ? 1 : -1) * (tam > 5 ? 1 : 0.25), tam > 5 ? 30 : 9, 5); // a perna cede: esticada como coluna, ela seguraria o corpo em pé
      if (escora(s)) { j.configureMotorPosition(0, 160, 12); duras.push(mole); } else mole();
      continue;
    }
    if (s.tipo === 'coxa') { // quadril e ombro: a perna vai para a frente e para trás e não sai do plano do corpo, senão a malha torce na virilha
      const j = F.mundo.createImpulseJoint(RAPIER.JointData.revolute(a, o, lado), s.pai.c.b, s.c.b, true); j.setContactsEnabled(false); j.setLimits(-0.5, 0.5); const mole = () => j.configureMotorPosition(0, tam > 5 ? 2 : 12, tam > 5 ? 2 : 5); if (escora(s)) { j.configureMotorPosition(0, 160, 12); duras.push(mole); } else mole();
      continue;
    }
    // as outras giram para todo lado, seguras por mola: limite de ângulo em três eixos ao mesmo tempo fazia o corpo tremer sem parar
    const j = F.mundo.createImpulseJoint(RAPIER.JointData.generic(a, o, lado, 7), s.pai.c.b, s.c.b, true), [dobra, abre, mole] = MOLA[s.tipo]; j.setContactsEnabled(false); // 7: preso nas três direções, livre para girar
    ANG.forEach((x, k) => presas.jointConfigureMotor(j.handle, x, 0, 0, (k ? abre : dobra) * (tam <= 5 ? 1 : s.tipo === 'cabeca' ? 0.3 : 0.25), mole));
  }
  C.sossego = tam < 1 ? 0.3 : 0.24; 
  C.som = tam > 0.45 ? ['baque', Math.min(0.9, 0.2 + tam * 0.12), tam > 4 ? 0.55 : tam > 1.5 ? 0.85 : 1.3] : null; C.forte = tam > 4;

  // os ossos seguem os cascos: o grupo anda com a bacia, e cada pedaço gira o seu osso em relação ao de cima
  const G = rig.group, g0 = G.matrix.compose(G.position, G.quaternion, G.scale).clone(), raiz = seg[0], t0 = new THREE.Matrix4().makeTranslation(raiz.pos.clone().multiplyScalar(-M));
  const ordem = seg.filter((s) => s.pai).sort((a, b) => acima(a.b).length - acima(b.b).length), p = new V(), r = new THREE.Quaternion(), mundoDe = new Map();
  for (const s of ordem) { // rotação do osso logo acima em relação ao pedaço de cima: não muda enquanto ele cai
    s.meio = s.b.parent.getWorldQuaternion(new THREE.Quaternion());
  }
  C.desenha = () => {
    F.pose(raiz.c, p, r); mundoDe.set(raiz, r.clone());
    _m.compose(p.multiplyScalar(M), r, _w.setScalar(1)).multiply(t0).multiply(g0).decompose(G.position, G.quaternion, G.scale);
    for (const s of ordem) {
      F.pose(s.c, p, r); const w = r.clone(); mundoDe.set(s, w);
      // mundo do osso = giro do pedaço × mundo na hora do golpe; o de cima vale o mesmo com o giro do pedaço dele
      s.b.quaternion.copy(_q.multiplyQuaternions(mundoDe.get(s.pai), s.meio).invert().multiply(_q2.multiplyQuaternions(w, s.quat)));
    }
    rig.root.updateMatrixWorld(true); rig.group.updateMatrixWorld(true);
    const o = raiz.b.getWorldPosition(_v); d.x = o.x; d.y = o.z; d.speed = 0; d.want = 0; d.jz = d.vz = 0; d.z = F.world.groundZ(d.x, d.y);
  };
  const quieta = 1.1 + 0.3 * Math.sqrt(tam), base = (s) => (s.tipo === 'bacia' || s.tipo === 'peito' ? 0.8 : 1.6);
  C.dobra = () => seg.filter((s) => s.pai && s.tipo !== 'canela' && s.tipo !== 'cauda').map((s) => [s.tipo, s.c.q1.angleTo(s.pai.c.q1)]); // quanto cada junta saiu da pose do golpe (provas)
  const limite = () => {
    for (const s of seg) {
      const max = ABRE[s.tipo] / 57.3; if (!s.pai || !max) continue;
      _q.copy(s.pai.c.q1).invert().premultiply(s.c.q1); if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w);
      const a = 2 * Math.acos(Math.min(1, _q.w)); if (a < max) continue;
      const e = _w.set(_q.x, _q.y, _q.z).normalize(), f = s.c.b.angvel(), p = s.pai.c.b.angvel(), sobra = (f.x - p.x) * e.x + (f.y - p.y) * e.y + (f.z - p.z) * e.z + Math.min(9, (a - max) * 16); // volta devagar para dentro
      if (sobra > 0) s.c.b.setAngvel({ x: f.x - e.x * sobra, y: f.y - e.y * sobra, z: f.z - e.z * sobra }, true);
    }
  };
  const incl = (f) => { const p = raiz.c.p1, h = (k) => F.world.field.H((p.x + f.x * k) * M, (p.z + f.z * k) * M), t = tam * 0.4; return Math.max(-0.7, Math.min(0.7, (h(t) - h(-t)) / M / (2 * t))); }; // a ladeira conta
  const troncos = seg.filter((s) => s.tipo === 'bacia' || s.tipo === 'peito'), gira = (s, e, w) => { const a = s.c.b.angvel(); s.c.b.setAngvel({ x: a.x + e.x * w, y: a.y + e.y * w, z: a.z + e.z * w }, true); }, em = (s, e) => { const a = s.c.b.angvel(); return a.x * e.x + a.y * e.y + a.z * e.z; };
  C.antes = () => {
    limite(); if (duras.length && C.t > 0.22 + 0.16 * Math.sqrt(tam)) for (const f of duras.splice(0)) f();
    // sem força nas patas, ninguém para em pé nem de barriga no chão: enquanto o dorso aponta para cima, o corpo vai para o lado
    const up = _v.set(0, 1, 0).applyQuaternion(raiz.c.q1).y, rola = em(raiz, eixo);
    if (C.t < quieta + 1.5 && up > 0.5 && rola < (tam > 5 ? 1.2 : 3)) deita(((tam > 5 ? 6 : 8 + Math.min(1, C.t / 0.4) * 16) * up) / 60);
    if (up < 0.35) deita(-rola * (tam > 5 ? 0.12 : 0.3) - (up < -0.15 && C.t < quieta + 1.5 ? 0.25 : 0), true); // deitou: rola pouco, não vira de barriga para cima
    for (const s of troncos) {
      // correndo, ele tropeça e escorrega: o corpo inteiro não vira por cima da cabeça
      const f = _v.copy(anda).applyQuaternion(s.c.q1), y = f.y - incl(f), e = _w.set(-f.z, 0, f.x).normalize(); // girar em volta de e levanta a frente
      if (C.t < quieta + 1.5) { const w = em(s, e), quer = -y * 5, m = Math.sign(y) === Math.sign(w) ? w * Math.max(0, 1 - Math.abs(y) / 0.22) : w; gira(s, e, (Math.abs(y) > 0.22 ? (y > 0 ? Math.min(m, quer) : Math.max(m, quer)) : m) - w); }
    }
    if (C.t > quieta + 0.5) C.sossego = 0.6; // deitado, não fica se ajeitando
    // depois do tombo o corpo se aquieta: sem isto as juntas tremiam para sempre no limite
    if (C.t > quieta) for (const s of seg) { const k = Math.min(1, C.t - quieta); s.c.b.setAngularDamping(base(s) + k * 22); s.c.b.setLinearDamping(0.05 + (s.c.v.length() < 1.4 ? k * 4 : 0)); }
  };
  C.nemCaiu = () => C.t < quieta + 2 && _v.set(0, 1, 0).applyQuaternion(raiz.c.q1).y > 0.6;
  C.para = () => { F.sai(C); C.parado = true; };
  C.erro = () => { F.sai(C); d.tombo = null; for (const b of Object.values(B)) b.quaternion.copy(b.userData.rest); }; // conta estourou: volta para a queda de antes
  C.tira = () => F.sai(C);
  rig.tombo = C;
  return C;
}
function veste(desc, s, tronco) {
  // do mesmo bicho, só as canelas de um lado batem nas do outro: as coxas já nascem encostadas e se empurrariam sem parar
  const fora = CHAO | SOLTO | GENTE, g = s.tipo !== 'canela' ? grupo(BICHO, fora) : s.esq ? grupo(ESQ, fora | DIR) : grupo(DIR, fora | ESQ);
  return desc.setDensity(1000).setFriction(tronco ? 0.95 : s.tipo === 'cabeca' ? 0.15 : 0.35).setRestitution(0).setCollisionGroups(g);
}
