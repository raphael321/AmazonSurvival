import { RIO } from './nivel.js';
import * as THREE from 'three';
import RAPIER, { init } from './vendor/rapier.js';
import { formaDoTronco } from './world3d.js';
import { monta } from './tombo.js';

// O que cai e rola: árvore cortada, toras, coisas largadas, peças de casa e bichos abatidos (tombo.js). O motor é o
// Rapier (vendor/rapier.js e assets/rapier.wasm). O jogador continua com a colisão dele (physics3d.js): aqui ele só
// entra como um corpo que empurra o que está solto.
// Nada disso existe enquanto nada cai: o chão, os troncos e as pedras viram corpos em ladrilhos de 16 m só em volta
// do que se move, e o que para sai da conta e volta a ser peça comum do mundo. Em metros; o jogo usa 48 por metro.
const M = 48, PASSO = 1 / 60, G = 11, LADO = 16, CELULAS = 24, RANGER = 1.75;
export const CHAO = 1, SOLTO = 2, GENTE = 4, BICHO = 8, ESQ = 16, DIR = 32, TORA = 64;
/** quem sou, em quem bato */
export const grupo = (sou, bato) => ((sou << 16) | bato) >>> 0;
const TUDO = CHAO | SOLTO | GENTE | BICHO | TORA;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);

export class Fisica {
  /** Baixa e liga o motor. Devolve null se o navegador não deixar: o jogo segue com as quedas de antes. */
  static async abre(world, o, base = '') {
    try {
      const b64 = globalThis.window?.__EMBEDDED_ASSETS?.['assets/rapier.wasm'];
      const bytes = o.bytes || (b64 ? Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) : await fetch(base + 'assets/rapier.wasm').then((r) => { if (!r.ok) throw new Error('rapier.wasm: ' + r.status); return r.arrayBuffer(); }));
      await init(bytes);
      const F = new Fisica(world, o); F.aquece(); return F;
    } catch (e) { console.warn('física não ligou; as quedas ficam como antes', e); return null; }
  }

  /** o: { scene, som(nome, volume, tom), impactos, tranco(f), camera } */
  constructor(world, o) {
    Object.assign(this, { world, o, R: RAPIER, coisas: [], ladrilhos: new Map(), fixos: new Map(), fila: [], acc: 0, vazio: 0, ms: 0, passos: 0 });
    this.mundo = null;
  }

  novo() {
    this.mundo = new RAPIER.World({ x: 0, y: -G, z: 0 });
    this.mundo.timestep = PASSO; this.mundo.numSolverIterations = 6;
    this.gente = this.mundo.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -500, 0));
    this.mundo.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.27).setTranslation(0, 0.92, 0).setFriction(0.4).setCollisionGroups(grupo(GENTE, SOLTO | TORA | BICHO | ESQ | DIR)), this.gente);
  }
  /** Um ensaio na abertura: sem ele, o primeiro golpe do jogo pagava a compilação do motor. */
  aquece() {
    this.novo(); const P = new Float32Array(78); for (let i = 0; i < 78; i++) P[i] = Math.sin(i * 7.3) * 0.3; const L = [], W = this.mundo;
    W.createCollider(RAPIER.ColliderDesc.heightfield(CELULAS, CELULAS, new Float32Array((CELULAS + 1) ** 2), { x: LADO, y: 1, z: LADO }));
    for (let i = 0; i < 8; i++) { const b = W.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(i * 0.4, 0.4, 0)); W.createCollider(RAPIER.ColliderDesc.convexHull(P), b); if (i) W.createImpulseJoint(i % 2 ? RAPIER.JointData.revolute({ x: 0.2, y: 0, z: 0 }, { x: -0.2, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }) : RAPIER.JointData.generic({ x: 0.2, y: 0, z: 0 }, { x: -0.2, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, 7), L[i - 1], b, true); L.push(b); }
    for (let i = 0; i < 60; i++) W.step(); this.limpa();
  }
  limpa() { this.mundo?.free(); this.mundo = null; this.ladrilhos.clear(); this.fixos.clear(); this.fila.length = 0; }

  // ---------- o que não se move ----------
  /** Chão do ladrilho (i, j), na hora; troncos, pedras e construções entram na fila: tudo num quadro só dava um tranco. */
  ladrilho(i, j) {
    const k = i + ',' + j; if (this.ladrilhos.has(k)) return false;
    const n = CELULAS, h = new Float32Array((n + 1) ** 2), F = this.world.field, x0 = i * LADO, y0 = j * LADO, d = LADO / n;
    for (let c = 0; c <= n; c++) for (let l = 0; l <= n; l++) h[c * (n + 1) + l] = F.H((x0 + c * d) * M, (y0 + l * d) * M) / M;
    this.mundo.createCollider(RAPIER.ColliderDesc.heightfield(n, n, h, { x: LADO, y: 1, z: LADO }).setTranslation(x0 + LADO / 2, 0, y0 + LADO / 2).setFriction(0.9).setCollisionGroups(grupo(CHAO, 0xffff)));
    this.ladrilhos.set(k, true);
    const cx = (x0 + LADO / 2) * M, cy = (y0 + LADO / 2) * M, r = LADO * M * 0.75;
    for (const p of this.world.streamer.propsNear(cx, cy, r)) if (p.collider && (p.kind === 'tree') && !this.world.cut.has(p.id) && !this.fixos.has(p.id) && !this.fila.some((f) => f.k === p.id)) this.fila.push({ k: p.id, x: p.x, y: p.y, faz: () => this.tronco(p) });
    for (const b of this.world.physics.bodiesNear(cx, cy, r, false)) if (b.model.geometry && !this.fixos.has(b.m) && !this.fila.some((f) => f.k === b.m)) this.fila.push({ k: b.m, x: b.m.elements[12], y: b.m.elements[14], faz: () => this.malha(b) }); // a matriz é de um corpo só: serve de chave
    return true;
  }
  /** Madeira e trouxa boiam. Altura (no jogo) da peça parada na água de agora; null se ela afunda. */
  static flor(p) {
    const s = p.s ?? 1, [raio, dens, meio] = p.sp === 'tora' ? [0.155 * s, 0.62, 0.15 * s] : p.sp === 'trouxa' ? [0.14, 0.7, 0.13 * s] : []; if (!raio) return null;
    const alto = p.m.elements[5] / Math.hypot(p.m.elements[4], p.m.elements[5], p.m.elements[6]); // a origem fica na base da peça: conta o quanto ela rolou
    return { boia: RIO.z - M * (raio * (2 * dens - 1) + meio * alto), seco: M * (raio - meio * alto) };
  }
  /** Um pouco da fila, do mais perto do que se move para o mais longe. */
  andaFila(teto = this.coisas.some((C) => C.tipo !== 'arvore') ? 3 : 1.5) { // coisa solta chega logo ao chão; a árvore dá tempo
    const F = this.fila, c = this.coisas[0]?.corpos[0]?.p1; if (!F.length) return; const t0 = performance.now();
    if (c) { const d = (f) => (f.x - c.x * M) ** 2 + (f.y - c.z * M) ** 2; F.sort((a, b) => d(b) - d(a)); }
    do { // malha grande devolve o trabalho em fatias
      const f = F[F.length - 1]; if (!f.resto) f.resto = f.faz(); if (!f.resto || f.resto.next().done) F.pop();
    } while (F.length && performance.now() - t0 < teto);
  }
  tronco(p) {
    const L = []; this.fixos.set(p.id, L);
    const T = [...formaDoTronco(p, p.z + 20)], C = [];
    for (let i = 0; i < T.length; i += 3) if (T[i + 2] > 5) C.push([T[i], T[i + 1], T[i + 2]]);
    C.sort((a, b) => b[2] - a[2]);
    for (const [x, y, r] of C.slice(0, 6)) L.push(this.mundo.createCollider(RAPIER.ColliderDesc.cylinder(4, r / M).setTranslation(x / M, p.z / M + 3, y / M).setFriction(0.7).setCollisionGroups(grupo(CHAO, 0xffff))));
  }
  /** Pedra, tronco caído ou construção, com a forma dela. As grandes (pedra de escalar: 42 mil triângulos) entram em pedaços de 3 m, um pouco por quadro. */
  malha(b) {
    const g = b.model.geometry, a = g.attributes.position, n = (g.index || a).count, L = [], poe = (v, t) => L.push(this.mundo.createCollider(RAPIER.ColliderDesc.trimesh(v, t).setFriction(0.8).setCollisionGroups(grupo(CHAO, 0xffff))));
    this.fixos.set(b.m, L); const v = new Float32Array(a.count * 3), t = g.index?.array.slice(), no = (i) => (t ? t[i] : i);
    const leva = (i) => { _v.fromBufferAttribute(a, i).applyMatrix4(b.m); v[i * 3] = _v.x / M; v[i * 3 + 1] = _v.y / M; v[i * 3 + 2] = _v.z / M; };
    if (n <= 12000) { for (let i = 0; i < a.count; i++) leva(i); poe(v, Uint32Array.from({ length: n }, (_, i) => no(i))); return null; }
    return (function* () {
      const casas = new Map(), novo = new Int32Array(a.count).fill(-1);
      for (let i = 0; i < a.count; i++) { leva(i); if (i % 4000 === 3999) yield; }
      for (let i = 0; i < n; i += 3) {
        const A = no(i) * 3, k = Math.floor(v[A] / 3) + ',' + Math.floor(v[A + 1] / 3) + ',' + Math.floor(v[A + 2] / 3); let c = casas.get(k); if (!c) casas.set(k, (c = []));
        c.push(no(i), no(i + 1), no(i + 2)); if (i % 9000 === 8997) yield;
      }
      for (const c of casas.values()) for (let i = 0; i < c.length; i += 3000) {
        const T = c.slice(i, i + 3000), P = []; for (let q = 0; q < T.length; q++) { const o = T[q]; if (novo[o] < 0) { novo[o] = P.length / 3; P.push(v[o * 3], v[o * 3 + 1], v[o * 3 + 2]); } T[q] = novo[o]; }
        for (let q = i; q < Math.min(c.length, i + 3000); q++) novo[c[q]] = -1;
        poe(new Float32Array(P), new Uint32Array(T)); yield;
      }
    })();
  }
  /** O que era fixo e vai cair deixa de ser parede. */
  arranca(k) { this.fila = this.fila.filter((f) => f.k !== k); for (const c of this.fixos.get(k) || []) this.mundo?.removeCollider(c, true); this.fixos.delete(k); }

  // ---------- o que se move ----------
  corpo(desc, coisa) {
    const b = this.mundo.createRigidBody(desc), p = b.translation(), q = b.rotation();
    const c = { b, coisa, p0: new THREE.Vector3(p.x, p.y, p.z), p1: new THREE.Vector3(p.x, p.y, p.z), q0: new THREE.Quaternion(q.x, q.y, q.z, q.w), q1: new THREE.Quaternion(q.x, q.y, q.z, q.w), v: new THREE.Vector3(), raio: 0.2, dens: 900 };
    coisa.corpos.push(c); return c;
  }
  entra(coisa) { if (!this.mundo) this.novo(); Object.assign(coisa, { corpos: [], t: 0, calma: 0, bateu: 0 }); this.coisas.push(coisa); return coisa; }
  sai(coisa) {
    if (coisa.fora) return; coisa.fora = true; this.coisas.splice(this.coisas.indexOf(coisa), 1);
    for (const c of coisa.corpos) this.mundo.removeRigidBody(c.b);
    for (const b of coisa.presos || []) this.mundo.removeRigidBody(b);
  }
  /** Pose de um corpo neste quadro, em metros. */
  pose(c, p, q) { p.lerpVectors(c.p0, c.p1, this.k); q.slerpQuaternions(c.q0, c.q1, this.k); }

  /** Uma peça que se cata (tora, pedra, trouxa) solta no ar. pos: base dela, no jogo (three); vel e giro em m/s e rad/s. */
  solta(prop, { pos, quat, vel = _v.set(0, 0, 0), giro = _s.set(0, 0, 0) }) {
    const e = this.world.pool.entries.get('o:' + prop.sp), s = prop.s; if (!e) return false;
    const C = this.entra({ tipo: 'peca', prop, max: 14 }), D = RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x / M, pos.y / M, pos.z / M).setRotation(quat).setLinvel(vel.x, vel.y, vel.z).setAngvel(giro).setLinearDamping(0.05).setAngularDamping(0.5).setCcdEnabled(true);
    const c = this.corpo(D, C), poe = (d, dens, atrito = 0.8) => this.mundo.createCollider(d.setDensity(dens).setFriction(atrito).setRestitution(0.12).setCollisionGroups(grupo(SOLTO, TUDO | ESQ | DIR)), c.b);
    if (prop.sp === 'tora') {
      poe(RAPIER.ColliderDesc.cylinder(0.6 * s, 0.155 * s).setRotation(_q.setFromUnitVectors(Y, X)).setTranslation(0, 0.15 * s, 0), 620);
      poe(RAPIER.ColliderDesc.ball(0.05 * s).setTranslation(0.29 * s, 0.28 * s, 0.22 * s), 620); // o toco de galho faz ela rolar aos trancos e parar
      Object.assign(c, { raio: 0.155 * s, dens: 620 }); C.som = ['madeira', 0.5, 0.62];
    } else if (prop.sp === 'pedrinha') { poe(RAPIER.ColliderDesc.cuboid(0.09 * s, 0.05 * s, 0.075 * s).setTranslation(0, 0.05 * s, 0), 2500); poe(RAPIER.ColliderDesc.ball(0.045 * s).setTranslation(0.16 * s, 0.04 * s, 0.07 * s), 2500); Object.assign(c, { raio: 0.08, dens: 2500 }); C.som = ['pedra', 0.2, 1.6]; }
    else { poe(RAPIER.ColliderDesc.cuboid(0.13 * s, 0.1 * s, 0.12 * s).setTranslation(0, 0.11 * s, 0), 400, 1); poe(RAPIER.ColliderDesc.ball(0.14 * s).setTranslation(0, 0.14 * s, 0), 400, 1); Object.assign(c, { raio: 0.14, dens: 700 }); C.som = ['baque', 0.12, 1.8]; }
    // enquanto cai, o desenho é desta malha: a da mata demora alguns quadros para ser refeita. Instanciada, usa o mesmo shader
    const o = new THREE.InstancedMesh(e.geo, e.mat, 1); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; this.o.scene.add(o);
    prop.parts = []; prop.solta = C; this.world.pool.velho = true;
    C.desenha = () => {
      this.pose(c, _p, _q); prop.m.compose(_p.multiplyScalar(M), _q, _s.setScalar(M * s)); prop.x = _p.x; prop.y = _p.z; prop.z = _p.y;
      o.setMatrixAt(0, prop.m); o.instanceMatrix.needsUpdate = true;
    };
    C.antes = () => { if (C.t > 3) c.b.setAngularDamping(0.5 + (C.t - 3) * 0.9); }; // na ladeira não rola para sempre
    C.para = () => {
      this.sai(C); prop.solta = null; prop.quat = _q.toArray().map((v) => Math.round(v * 1e4) / 1e4);
      if (this.world.obras.includes(prop)) { prop.parts = null; this.world.pool.velho = true; this.saindo.push({ o, n: 0 }); C.fim?.(prop); } else o.removeFromParent();
    };
    C.tira = () => { this.sai(C); o.removeFromParent(); };
    C.desenha(); return true;
  }
  saindo = [];

  /** Árvore cortada: presa ao toco por uma dobradiça, cai com o peso dela e para no terreno.
   *  Passa pelas vizinhas: na mata fechada, ficava presa nelas quase em pé.
   *  Devolve { matriz, parou, em(d) } ou null. alt: altura do tronco; copa: { y, r }, em metros a partir do pé. */
  arvore(q, [dx, dy], alt, copa) {
    if (!(alt > 2)) return null;
    this.arranca(q.id);
    // a dobradiça fica na altura do corte: rente ao chão, o tronco deitado nascia enterrado e era cuspido de volta
    const r0 = Math.min(0.9, raioDoTronco(q)), corte = Math.min(alt * 0.12, r0 * 1.1 + 0.1), C = this.entra({ tipo: 'arvore', max: 11, sossego: 0.2 }), pe = new THREE.Vector3(q.x, (q.z || 0) + corte * M, q.y).divideScalar(M), eixo = new THREE.Vector3(dy, 0, -dx);
    const toco = this.mundo.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(pe.x, pe.y, pe.z)); C.presos = [toco];
    const c = this.corpo(RAPIER.RigidBodyDesc.dynamic().setTranslation(pe.x, pe.y, pe.z).setAngularDamping(0.04).setCcdEnabled(true).setCanSleep(false), C);
    const cil = (a, b, r) => this.mundo.createCollider(RAPIER.ColliderDesc.capsule(Math.max(0.05, (b - a) / 2 - r), r).setTranslation(0, (a + b) / 2, 0).setDensity(750).setFriction(0.8).setRestitution(0.05).setCollisionGroups(grupo(TORA, SOLTO)), c.b);
    alt -= corte; copa = { y: copa.y - corte, r: copa.r }; cil(Math.min(alt * 0.3, 2.2), alt * 0.6, r0 * 0.7); cil(alt * 0.5, alt * 0.88, r0 * 0.45);
    const nucleo = Math.min(copa.r * 0.22, alt * 0.12); this.mundo.createCollider(RAPIER.ColliderDesc.ball(nucleo).setTranslation(0, Math.min(copa.y, alt * 0.85), 0).setDensity(120).setFriction(1).setCollisionGroups(grupo(TORA, 0)), c.b);
    this.mundo.createImpulseJoint(RAPIER.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, eixo), toco, c.b, true).setLimits(-0.05, 2.1);
    const m = new THREE.Matrix4(), p0 = pe.clone(), F = this.world.field, meio = new THREE.Vector3(); c.raio = 0;
    const piso = (p) => Math.max(F.H(p.x * M, p.z * M), RIO.z - 14) / M; // no rio, o tronco boia
    const gira = (w) => { const g = c.b.worldCom(), v = _v.copy(eixo).multiplyScalar(w).cross(_p.set(g.x - pe.x, g.y - pe.y, g.z - pe.z)); c.b.setAngvel({ x: eixo.x * w, y: 0, z: eixo.z * w }, true); c.b.setLinvel(v, true); }; // em volta da dobradiça, não do meio do tronco
    c.b.recomputeMassPropertiesFromColliders(); gira(0.32); // o último golpe empurra: ela começa a ceder na hora
    // o ranger dura 1,75 s e acaba no tombo: adianta a queda na conta para saber quando começar
    let k = (1.35 * G) / alt, antesW = 0.32; const vira = () => 2 * Math.atan2(Math.hypot(c.q1.x, c.q1.z), c.q1.w), fim = 1.5 - Math.atan2(piso(_v.set(pe.x + dx * alt * 0.8, 0, pe.z + dy * alt * 0.8)) - pe.y, alt * 0.8);
    const falta = (o, w) => { let t = 0; for (; t < 4 && o < fim; t += 0.04) { w += k * Math.sin(o) * 0.04; o += w * 0.04; } return t; };
    C.antes = () => {
      if (!S.range) { const a = c.b.angvel(), w = a.x * eixo.x + a.z * eixo.z, o = vira(); if (o > 0.06 && w > antesW) k += ((w - antesW) / PASSO / Math.sin(o) - k) * 0.1; antesW = w; if (falta(o, Math.max(0, w)) <= RANGER) S.range = true; }
      // o tronco encosta no terreno: conta direta, porque o contato do motor cuspia tronco comprido de volta para o alto
      let fundo = 0; for (const [d, r] of [[0.35, 0.7], [0.55, 0.6], [0.75, 0.45], [0.95, 0.3]]) { _v.set(0, alt * d, 0).applyQuaternion(c.q1).add(c.p1); fundo = Math.max(fundo, (piso(_v) + r0 * r - _v.y) / (alt * d)); }
      if (fundo > 0) S.bateu = true;
      if (fundo > 0) { const a = c.b.angvel(), w = a.x * eixo.x + a.z * eixo.z, n = Math.min(-Math.min(0.5, fundo * 6), w > 0.25 ? -w * 0.14 : 0); if (w > n) gira(n); }
      // a copa amassa no chão e segura a queda
      meio.set(0, copa.y, 0).applyQuaternion(c.q1).add(c.p1);
      const e = piso(meio) + copa.r * 0.75 - meio.y; if (e <= 0) return;
      const a = c.b.angvel(); gira((a.x * eixo.x + a.z * eixo.z) * Math.exp(-PASSO * 3 * Math.min(1, e / copa.r)));
      if (!C.folhas) { C.folhas = true; for (let i = 0; i < 4; i++) this.o.impactos?.solta('folha', _p.copy(meio).multiplyScalar(M).add(_v.set((Math.random() - 0.5) * copa.r * M, 0, (Math.random() - 0.5) * copa.r * M)), Y, Y, 9, 1.3); }
    };
    C.desenha = () => { this.pose(c, _p, _q); m.compose(_p.multiplyScalar(M), _q, _s.setScalar(1)).multiply(_m.makeTranslation(-p0.x * M, -p0.y * M, -p0.z * M)); };
    C.nemCaiu = () => c.q1.w > 0.94; // até 40 graus ainda está começando a cair, por mais devagar que seja
    const S = { matriz: m, parou: false, range: false, bateu: false, /* a hora do ranger e do tombo: quem toca é combat.js */ em: (d) => { const v = _v.set(0, d / M - corte, 0).applyQuaternion(c.q1).add(c.p1).multiplyScalar(M).clone(); return { pos: v, eixo: Y.clone().applyQuaternion(c.q1) }; } };
    C.para = () => { C.desenha(); S.parou = S.range = S.bateu = true; this.sai(C); };
    C.desenha(); return S;
  }

  /** Peça de construção que perdeu o apoio: cai, tomba e, parada, chama fim(). */
  peca(malha, m0, chave, caixa, fim) {
    this.arranca(chave);
    const C = this.entra({ tipo: 'obra', max: 3.5 }), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(); m0.decompose(P, Q, S);
    const k = S.x / M, h = caixa.getSize(new THREE.Vector3()).multiplyScalar(k / 2), o = caixa.getCenter(new THREE.Vector3()).multiplyScalar(k), R = () => Math.random() - 0.5;
    const c = this.corpo(RAPIER.RigidBodyDesc.dynamic().setTranslation(P.x / M, P.y / M, P.z / M).setRotation(Q).setLinvel(R() * 0.6, 0, R() * 0.6).setAngvel({ x: R() * 1.6, y: R() * 0.5, z: R() * 1.6 }).setAngularDamping(0.4), C);
    this.mundo.createCollider(RAPIER.ColliderDesc.cuboid(Math.max(0.04, h.x * 0.94), Math.max(0.04, h.y * 0.94), Math.max(0.04, h.z * 0.94)).setTranslation(o.x, o.y, o.z).setDensity(300).setFriction(0.7).setRestitution(0.1).setCollisionGroups(grupo(SOLTO, CHAO | SOLTO | GENTE)), c.b);
    Object.assign(c, { raio: 0.15, dens: 500 }); C.som = ['baque', 0.45, 0.9];
    C.desenha = () => { this.pose(c, _p, _q); malha.matrix.compose(_p.multiplyScalar(M), _q, S); malha.matrixWorldNeedsUpdate = true; };
    C.para = () => { C.desenha(); this.sai(C); fim(); };
    return C;
  }

  /** Bicho abatido (só com `bichos` ligado; a queda de antes ainda deita melhor): devolve true se o corpo dele é da física (caindo ou já parado). */
  bicho(rig, d) {
    if (d.tombo === undefined) d.tombo = !this.bichos || d.sp.cave || !rig.quatro || d.swim > 0.25 || rig.len * rig.group.scale.x > 5 * M ? null : monta(this, rig, d);
    return !!d.tombo;
  }

  // ---------- quadro ----------
  update(dt, player) {
    for (const s of this.saindo) { const P = this.world.pool; if (!P.velho && !P.obra && !P.dirty && ++s.n > 3) s.o.removeFromParent(); }
    if (this.saindo.length) this.saindo = this.saindo.filter((s) => s.o.parent);
    if (!this.coisas.length) { this.ms = 0; if (this.mundo && (this.vazio += dt) > 5) this.limpa(); return; }
    const t0 = performance.now(); this.vazio = 0;
    this.andaFila(); this.acc = Math.min(this.acc + dt, PASSO * 3); // quadro lento: a queda atrasa um pouco em vez de pesar mais
    while (this.acc >= PASSO) { this.acc -= PASSO; this.passo(player); }
    this.k = this.acc / PASSO;
    for (const C of [...this.coisas]) {
      if (C.ruim) { C.erro?.(); if (!C.fora) C.para(); continue; }
      C.desenha();
      if (C.calma > 0.3 || C.t > C.max) C.para();
    }
    this.ms = performance.now() - t0; this.pior = Math.max(this.pior || 0, this.ms);
  }
  k = 1;

  /** Chão debaixo de tudo o que se move, um pouco antes de chegar lá. */
  cerca(c) {
    const f = c.coisa.tipo === 'arvore' ? null : c.p1, v = c.b.linvel(), r = 1.2;
    if (!f) { for (let d = 0; d < 26; d += 6) { _v.set(0, d, 0).applyQuaternion(c.q1).add(c.p1); if (_v.y - this.world.field.H(_v.x * M, _v.z * M) / M < 7) this.ladrilho(Math.floor(_v.x / LADO), Math.floor(_v.z / LADO)); } return; }
    for (const [a, b] of [[-r, -r], [r, -r], [-r, r], [r, r]]) this.ladrilho(Math.floor((f.x + a + Math.max(0, v.x * 0.3) + Math.min(0, v.x * 0.3)) / LADO), Math.floor((f.z + b + v.z * 0.3) / LADO));
  }

  passo(player) {
    const W = this.mundo, F = this.world.field; let perto = false;
    for (const C of this.coisas) {
      C.t += PASSO; C.antes?.();
      for (const c of C.corpos) {
        this.cerca(c);
        if (player && Math.hypot(player.x / M - c.p1.x, player.y / M - c.p1.z) < 6) perto = true;
        if (c.raio && c.p1.y < RIO.z / M + c.raio + 0.1) this.agua(c, F);
        if (c.raio) { // pequeno e rápido, passou do chão: volta para cima dele
          const e = F.H(c.p1.x * M, c.p1.z * M) / M - c.p1.y; if (e > 0.02 && e < 3 && C.t > 0.05) { const v = c.b.linvel(); c.b.setLinvel({ x: v.x * 0.8, y: Math.max(v.y, Math.min(1.2, 0.2 + e * 8)), z: v.z * 0.8 }, true); }
        }
      }
    }
    if (perto && !player.subsolo) { // o jogador empurra o que está solto
      const g = this.gente.translation(), n = { x: player.x / M, y: (player.z || 0) / M, z: player.y / M };
      if (Math.hypot(g.x - n.x, g.y - n.y, g.z - n.z) > 0.6) this.gente.setTranslation(n, false); else this.gente.setNextKinematicTranslation(n);
    } else if (this.gente.translation().y > -400) this.gente.setTranslation({ x: 0, y: -500, z: 0 }, false);
    W.step(); this.passos++;
    for (const C of this.coisas) {
      let agito = 0, tranco = 0, onde = null;
      for (const c of C.corpos) {
        const p = c.b.translation(), q = c.b.rotation(), v = c.b.linvel(), a = c.b.angvel();
        if (!(Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z) < 90) || !Number.isFinite(p.x + q.w)) { C.ruim = true; break; }
        c.p0.copy(c.p1); c.q0.copy(c.q1); c.p1.set(p.x, p.y, p.z); c.q1.set(q.x, q.y, q.z, q.w);
        const muda = Math.hypot(v.x - c.v.x, v.y - c.v.y + G * PASSO, v.z - c.v.z) + (C.tipo === 'arvore' ? Math.max(0, (c.w || 0) - Math.hypot(a.x, a.z)) * 5 : 0); c.w = Math.hypot(a.x, a.z);
        if (muda > tranco) { tranco = muda; onde = c; }
        c.v.set(v.x, v.y, v.z);
        agito = Math.max(agito, Math.hypot(v.x, v.y, v.z) + Math.hypot(a.x, a.y, a.z) * 0.12);
      }
      C.calma = agito < (C.sossego || 0.09) && C.t > 0.4 && !C.nemCaiu?.() ? C.calma + PASSO : 0;
      if (tranco > 1.1 && C.t - C.bateu > 0.16 && C.som) { C.bateu = C.t; this.baque(C, onde, tranco); }
    }
  }
  baque(C, c, f) {
    const [nome, vol, tom] = C.som, p = _p.copy(c.p1).multiplyScalar(M), cam = this.o.camera?.position, longe = cam ? Math.max(0, 1 - p.distanceTo(cam) / 1600) : 1;
    C.golpes = (C.golpes || 0) + 1;
    this.o.som?.(nome, vol * longe * Math.min(1, 0.25 + f / 5), tom * (0.92 + Math.random() * 0.16));
    if (C.forte) this.o.tranco?.(Math.min(0.9, 0.2 + f * 0.12) * longe);
  }
  /** Empuxo, arrasto e a correnteza que devolve à margem: na água a madeira boia. */
  agua(c, F) {
    const H = F.A(c.p1.x * M, c.p1.z * M); if (H >= 0) return;
    const m = c.b.mass(), f = Math.max(0, Math.min(1, (c.raio + RIO.z / M - c.b.worldCom().y) / (2 * c.raio))), v = c.b.linvel(), a = c.b.angvel(), k = m * PASSO * f; if (!f) return;
    let gx = 0, gz = 0; if (H < -6) { gx = F.H(c.p1.x * M + 60, c.p1.z * M) - F.H(c.p1.x * M - 60, c.p1.z * M); gz = F.H(c.p1.x * M, c.p1.z * M + 60) - F.H(c.p1.x * M, c.p1.z * M - 60); const l = Math.hypot(gx, gz) || 1; gx *= 1.1 / l; gz *= 1.1 / l; }
    c.b.applyImpulse({ x: k * (gx - v.x * 1.4), y: k * ((1000 / c.dens) * G - v.y * 4), z: k * (gz - v.z * 1.4) }, true);
    const e = Math.exp(-PASSO * 2 * f); c.b.setAngvel({ x: a.x * e, y: a.y * e, z: a.z * e }, true);
  }
}

/** Raio do tronco a uns 3 m do chão, em metros. */
function raioDoTronco(q) {
  let r = 0; const T = formaDoTronco(q, (q.z || 0) + 130 * (q.s || 1));
  for (let i = 2; i < T.length; i += 3) r = Math.max(r, T[i]);
  return Math.max(0.05, r / M);
}
