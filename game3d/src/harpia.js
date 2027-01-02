import * as THREE from 'three';
import { loadGlb } from './assets.js';
import { afinaMaterial } from './real.js';
import { achaPoleiros } from './poleiros.js';
import { ouveTrovao } from './tempo-bicho.js';
import { CLIMA } from './clima.js';
import { RIO } from './nivel.js';

// Harpia: pousa em galho de verdade, observa, decola, circula por cima da mata e pousa em outra árvore.
// São duas malhas da mesma escultura: a pousada (asas fechadas) e a de voo (asas com penas e ossos). A de voo
// sabe fazer a pose da pousada (POSE) e recolher as asas, então a troca acontece com as duas na mesma posição.
// Tudo aqui em coordenadas do three (x, altura, z); M = unidades do jogo por metro.
const M = 48, G = 9.8;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), suave = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const vai = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const angDif = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3();

// giro de cada osso (graus, eixo de um lado ao outro) que leva a pose de voo à de pousada: o inverso do que harpia_voo.py fez
const POSE = { Root: -32, Head_0: 13, Head_1: 13, Tail_0: 4, Foot_Left_0: -42, Foot_Right_0: -42, Foot_Left_1: -66, Foot_Right_1: -66 };
const RAIZ = new THREE.Vector3(0, 0.35, 0.17), PES = new THREE.Vector3(0, 0.0, 0.2); // na pousada: osso da raiz e meio das garras (m)
export const DOBRA = [0.6, 1.35, 0, 0, 0.2]; // asa fechada (rad): rola no flanco, braço para trás, cotovelo, punho, mão
const CRUZEIRO = 10.5; // m/s
const PASSO = { pousada: 'pousada', decola: 'decolando', voa: 'voa', pousa: 'pousa', fecha: 'fecha' }; // estado -> método

/** Malha de voo e de pouso com a pose dada por números: usada pelo jogo e pelo estúdio de fotos. */
export class CorpoHarpia {
  constructor(voo, pousada) {
    this.grupo = new THREE.Group(); this.grupo.rotation.order = 'YXZ'; this.grupo.scale.setScalar(M);
    this.voo = this.prepara(voo.scene); this.pousada = this.prepara(pousada.scene);
    let corpo; voo.scene.traverse((o) => { if (o.isMesh && o.material.name === 'harpia') corpo = o.material; });
    pousada.scene.traverse((o) => { if (o.isMesh) o.material = corpo; }); // mesmo recorte de textura
    // a origem do grupo é o osso da raiz: é ele que voa e pousa
    this.voo.raiz.position.copy(this.voo.ossos.Root.userData.pos).negate();
    this.pousada.raiz.position.copy(this.pousada.ossos.Root.userData.pos).negate();
    this.clipes = {};
    for (const c of voo.animations) this.clipes[c.name] = { dur: c.duration, trilhas: c.tracks.map((t) => { const [no, prop] = t.name.split('.'); return { osso: this.voo.ossos[no], prop, em: t.createInterpolant() }; }).filter((t) => t.osso && t.prop !== 'scale') };
    this.fase = 0;
  }

  prepara(cena) {
    const raiz = new THREE.Group(), ossos = {}, malhas = [];
    cena.updateMatrixWorld(true);
    cena.traverse((o) => {
      if (o.isBone) { ossos[o.name] = o; o.userData.q = o.quaternion.clone(); o.userData.p = o.position.clone(); o.userData.pos = o.getWorldPosition(new THREE.Vector3()); const inv = o.getWorldQuaternion(new THREE.Quaternion()).invert(); o.userData.eixos = [X, Y, Z].map((e) => e.clone().applyQuaternion(inv)); }
      if (!o.isMesh) return;
      if (o.material.map) { afinaMaterial(o.material); }
      o.castShadow = o.receiveShadow = true; o.userData.move = true; malhas.push(o);
    });
    for (const o of malhas) o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.4, 0).applyMatrix4(o.matrixWorld.clone().invert()), 1.7 / o.matrixWorld.getMaxScaleOnAxis()); // vale para qualquer pose
    raiz.add(cena); this.grupo.add(raiz);
    return { raiz, ossos };
  }

  gira(b, eixo, ang) { if (b && ang) b.quaternion.multiply(_q.setFromAxisAngle(b.userData.eixos[eixo], ang)); }

  /** bate 0..1 (planar..bater), fase 0..1 da batida, pousa 0..1 (deitada..em pé), dobra 0..1 (asa aberta..fechada), leque (cauda), vira/ergue (cabeça) */
  poeVoo({ bate = 0, fase = 0, t = 0, pousa = 0, dobra = 0, leque = 0, vira = 0, ergue = 0, torce = 0 }) {
    const O = this.voo.ossos, C = this.clipes;
    this.voo.raiz.visible = true; this.pousada.raiz.visible = false;
    for (const b of Object.values(O)) { b.quaternion.copy(b.userData.q); b.position.copy(b.userData.p); b.scale.setScalar(1); }
    for (const s of C.planar.trilhas) { const v = s.em.evaluate((t % C.planar.dur)); s.prop === 'position' ? s.osso.position.fromArray(v) : s.osso.quaternion.fromArray(v); }
    if (bate > 0.001) for (const s of C.voar.trilhas) {
      const v = s.em.evaluate((((fase % 1) + 1) % 1) * C.voar.dur);
      if (s.prop === 'position') s.osso.position.lerp(_v.fromArray(v), bate); else s.osso.quaternion.slerp(_r.fromArray(v), bate);
    }
    for (const n in POSE) this.gira(O[n], 0, (POSE[n] * Math.PI / 180) * pousa);
    const d = dobra;
    for (const [n, e] of [['Left', 1], ['Right', -1]]) {
      const [a, b, c, f] = [0, 1, 2, 3].map((i) => O[`Wing_${n}_${i}`]);
      // recolher: o braço vai para trás e a asa deita no flanco, bordo da frente para baixo
      if (d) {
        for (const w of [a, b, c, f]) w.quaternion.slerp(w.userData.q, d);
        const [rola, tras, cot, pun, mao] = DOBRA; this.gira(a, 2, e * rola * d); this.gira(a, 1, e * tras * d); this.gira(b, 1, e * cot * d); this.gira(c, 1, e * pun * d); this.gira(f, 1, e * mao * d);
        a.scale.setScalar(1 - 0.3 * d); c.scale.setScalar(1 - 0.2 * d);
      }
      this.gira(a, 0, torce * (1 - d));
    }
    this.gira(O.Tail_0, 0, leque * 0.35);
    if (d) O.Tail_0.scale.x = 1 - 0.6 * d; // cauda em leque fecha
    this.gira(O.Head_0, 1, vira * 0.5); this.gira(O.Head_1, 1, vira * 0.5); this.gira(O.Head_1, 0, -ergue);
  }

  poePousada({ vira = 0, ergue = 0, tomba = 0, agacha = 0, respira = 0 }) {
    const O = this.pousada.ossos;
    this.voo.raiz.visible = false; this.pousada.raiz.visible = true;
    for (const b of Object.values(O)) { b.quaternion.copy(b.userData.q); b.position.copy(b.userData.p); }
    this.gira(O.Spine_0, 0, respira * 0.012);
    this.gira(O.Head_0, 1, vira * 0.45); this.gira(O.Head_1, 1, vira * 0.55); this.gira(O.Head_1, 2, tomba); this.gira(O.Head_1, 0, -ergue);
    this.gira(O.Root, 0, agacha * 0.42); for (const l of ['Left', 'Right']) this.gira(O[`Foot_${l}_0`], 0, -agacha * 0.42);
  }
}

export class Harpia {
  constructor(scene, world, base = '') {
    this.world = world; this.pronta = false; this.estado = 'espera'; this.t = 0; this.rel = 0;
    this.P = new THREE.Vector3(); this.V = new THREE.Vector3(); this.rumo = 0; this.inclina = 0; this.arfa = 0; this.fase = 0;
    this.pose = { bate: 0, pousa: 0, dobra: 1, leque: 0, vira: 0, ergue: 0, tomba: 0, agacha: 0 };
    this.especies = new Map(); this.eventos = [];
    ouveTrovao(({ forca = 0.5 }) => { if (this.estado === 'pousada' && forca > 0.6) this.espera = Math.min(this.espera, 0.4 + Math.random()); });
    this.carga = Promise.all([loadGlb(base, 'assets/bicho-harpia-voo.glb'), loadGlb(base, 'assets/bicho-harpia-pousada.glb')]).then(([v, p]) => {
      this.corpo = new CorpoHarpia(v, p); this.corpo.grupo.visible = false; scene.add(this.corpo.grupo); this.pronta = true;
    });
  }

  // ---------- lugares ----------
  arvores(x, z, raio, f) {
    for (const c of this.world.streamer.chunks.values()) for (const p of c.props?.list || []) if (p.kind === 'tree' && Math.abs(p.x - x) < raio && Math.abs(p.y - z) < raio && !this.world.cut.has(p.id)) f(p);
  }

  /** Galhos de uma árvore, já no mundo. */
  galhos(p) {
    const pool = this.world.pool;
    if (!p.parts || p.falta) pool.compoe(p);
    const T = p.parts.find((q) => q[0].endsWith('__T')), F = p.parts.find((q) => q[0].endsWith('__F'));
    if (!T || p.sp.startsWith('arvoreta')) return [];
    if (p.seco) { // galho seco, sem folha: o lugar preferido
      const { pouso, dir } = p.seco, d = new THREE.Vector3(dir[0], 0, dir[1]).transformDirection(T[1]);
      return [{ arv: p, seco: true, pos: new THREE.Vector3(...pouso).applyMatrix4(T[1]), nx: -d.z, nz: d.x, folhas: 0 }];
    }
    if (!this.especies.has(T[0])) this.especies.set(T[0], achaPoleiros(pool.entries.get(T[0]).geo, F && pool.entries.get(F[0]).geo));
    return this.especies.get(T[0]).map((g) => {
      const d = new THREE.Vector3(g.dx, 0, g.dz).transformDirection(T[1]);
      return { arv: p, pos: new THREE.Vector3(g.x, g.y, g.z).applyMatrix4(T[1]), nx: -d.z, nz: d.x, folhas: g.folhas };
    });
  }

  /** Galhos em volta de um ponto, entre duas distâncias (m), sem repetir a árvore de onde ela saiu. */
  lugares(x, z, de, ate) {
    const L = [];
    this.arvores(x, z, ate * M, (p) => { const d = Math.hypot(p.x - x, p.y - z) / M; if (d > de && d < ate && p !== this.galho?.arv) L.push(...this.galhos(p)); });
    const secos = L.filter((g) => g.seco);
    return secos.length && !(this.voltas < -30) ? secos : L; // sem galho seco livre por muito tempo, aceita um no meio das folhas
  }

  noGalho(g, lado = 1) {
    this.galho = g; this.rumo = Math.atan2(g.nx * lado, g.nz * lado);
    this.assento(g, this.rumo, this.P); this.V.set(0, 0, 0);
    this.estado = 'pousada'; this.rel = 0; this.espera = 25 + Math.random() * 45; this.olhar = 0; this.prox = 0;
    Object.assign(this.pose, { bate: 0, pousa: 1, dobra: 1, leque: 0, agacha: 0 }); this.arfa = this.inclina = 0;
  }
  /** Onde fica a raiz do corpo quando as garras seguram o galho. */
  assento(g, rumo, out) { return out.copy(RAIZ).sub(PES).applyAxisAngle(Y, rumo).multiplyScalar(M).add(g.pos); }

  /** Primeiro galho: perto do jogador, do lado para onde ele olha, o mais à vista. */
  comeca(jog, yaw = 0) {
    let melhor = null, nota = 1e9;
    for (const g of this.lugares(jog.x, jog.y, 9, 42)) {
      const dx = g.pos.x - jog.x, dz = g.pos.z - jog.y, d = Math.hypot(dx, dz) / M, a = Math.abs(angDif(yaw, Math.atan2(dz, dx)));
      const n = g.folhas * 0.06 + Math.abs(d - 15) * 0.5 + a * 7 + this.tampado(jog, g) * 4;
      if (n < nota) { nota = n; melhor = g; }
    }
    if (melhor) this.noGalho(melhor, Math.sign(melhor.nx * (jog.x - melhor.pos.x) + melhor.nz * (jog.y - melhor.pos.z)) || 1);
    return !!melhor;
  }

  /** Quantas copas ficam entre os olhos do jogador e o galho. */
  tampado(jog, g) {
    const dx = g.pos.x - jog.x, dz = g.pos.z - jog.y, L = Math.hypot(dx, dz), y0 = (jog.z || 0) + 80, E = this.world.pool.especies; let n = 0;
    this.arvores((jog.x + g.pos.x) / 2, (jog.y + g.pos.z) / 2, L / 2 + 150, (a) => {
      const t = ((a.x - jog.x) * dx + (a.y - jog.y) * dz) / (L * L); if (t < 0.03 || t > 0.97) return;
      const lado = Math.abs((a.x - jog.x) * dz - (a.y - jog.y) * dx) / L, y = y0 + (g.pos.y - y0) * t, h = this.alturaDe(a), r = (E[a.sp]?.r || 3) * a.s * M;
      if (lado < (a.collider || 10) || (lado < r * 0.8 && y > a.z + h * 0.45 && y < a.z + h)) n++;
    });
    return n;
  }

  /** Tronco ou chão no caminho? pts: pontos do mundo. folga em metros. */
  livre(pts, folga = 0.75) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); if (p.y < Math.max(RIO.z, this.world.field.H(p.x, p.z)) + 1.5 * M) return false; }
    let ok = true;
    this.arvores((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2 + 2 * M, (a) => {
      if (!ok || a === this.galho?.arv && pts.arv !== a) return;
      const topo = a.z + this.alturaDe(a) * 0.8, r = (a.collider || 10) * 0.7 + folga * M;
      for (const p of pts) if (p.y < topo && Math.hypot(p.x - a.x, p.z - a.y) < r) { ok = false; return; }
    });
    return ok;
  }
  alturaDe(a) { return (this.world.pool.especies?.[a.sp]?.h || 12) * a.s * M; }

  // ---------- decisões ----------
  decola(jog, susto = false) {
    this.estado = 'decola'; this.rel = 0; this.saiu = false;
    // sai para a frente do galho; se houver tronco ou se o jogador estiver ali, para o outro lado
    let melhor = this.rumo, nota = 1e9;
    for (const d of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) {
      const a = this.rumo + d, pts = []; pts.arv = this.galho.arv;
      for (let k = 1; k <= 14; k++) pts.push(new THREE.Vector3(this.P.x + Math.sin(a) * k * 1.2 * M, this.P.y + k * 0.3 * M, this.P.z + Math.cos(a) * k * 1.2 * M));
      const n = Math.abs(d) + (this.livre(pts) ? 0 : 6);
      if (n < nota) { nota = n; melhor = a; }
    }
    this.sai = melhor;
    this.eventos.push({ som: susto || Math.random() < 0.4 ? 'harpia_' + (1 + (Math.random() * 2 | 0)) : null });
    this.voltas = susto ? 9 + Math.random() * 6 : 12 + Math.random() * 14; this.giro = Math.random() < 0.5 ? 1 : -1;
  }

  tentaPousar(jog) {
    const L = [], dir = Math.atan2(this.V.x, this.V.z);
    for (const g of this.lugares(this.P.x, this.P.z, 18, 58)) {
      const dx = g.pos.x - this.P.x, dz = g.pos.z - this.P.z, d = Math.hypot(dx, dz) / M, a = Math.atan2(dx, dz);
      if (Math.abs(angDif(dir, a)) > 0.7 || (this.P.y - g.pos.y) / M > d * 0.62) continue; // de lado ou íngreme demais
      const jd = Math.hypot(g.pos.x - jog.x, g.pos.z - jog.y) / M;
      if (jd < 11 || jd > 75) continue;
      const lado = Math.sign(g.nx * dx + g.nz * dz) || 1, cruz = Math.abs(angDif(a, Math.atan2(g.nx * lado, g.nz * lado)));
      if (cruz > 1.1) continue;
      L.push([g.folhas * 0.02 + this.tampado(jog, g) * 1.5 + jd * 0.12 + cruz * 2, g, lado]);
    }
    L.sort((a, b) => a[0] - b[0]);
    for (const [, g, lado] of L.slice(0, 5)) {
      const c = this.curva(g, lado), pts = []; pts.arv = g.arv;
      for (let k = 1; k <= 22; k++) pts.push(this.naCurva(c, k / 24, new THREE.Vector3()));
      if (!this.livre(pts, this.voltas < -25 ? 0.2 : 0.75)) continue;
      this.curvaP = c; this.galho = g; this.estado = 'pousa'; this.rel = 0;
      return true;
    }
    return false;
  }
  curva(g, lado) {
    const rumo = Math.atan2(g.nx * lado, g.nz * lado), fim = this.assento(g, rumo, new THREE.Vector3()), d = fim.distanceTo(this.P), v0 = this.V.length();
    const v1 = new THREE.Vector3(Math.sin(rumo) * 1.7, 0.9, Math.cos(rumo) * 1.7).multiplyScalar(M); // chega por baixo e sobe até o galho
    return { a: this.P.clone(), b: fim, va: this.V.clone(), vb: v1, T: (d * 1.04) / ((v0 + v1.length()) / 2 + 0.8 * M), rumo };
  }
  naCurva({ a, b, va, vb, T }, u, out, vel) {
    const u2 = u * u, u3 = u2 * u;
    if (vel) vel.set(0, 0, 0).addScaledVector(a, (6 * u2 - 6 * u) / T).addScaledVector(va, 3 * u2 - 4 * u + 1).addScaledVector(b, (6 * u - 6 * u2) / T).addScaledVector(vb, 3 * u2 - 2 * u);
    return out.set(0, 0, 0).addScaledVector(a, 2 * u3 - 3 * u2 + 1).addScaledVector(va, (u3 - 2 * u2 + u) * T).addScaledVector(b, 3 * u2 - 2 * u3).addScaledVector(vb, (u3 - u2) * T);
  }

  // ---------- quadro a quadro ----------
  update(dt, jog, visivel = true, yaw = 0) {
    this.eventos.length = 0;
    if (!this.pronta || dt <= 0) return;
    if (this.estado === 'espera') {
      if (!visivel || !this.world.pool.especies || (this.prox = (this.prox || 0) - dt) > 0) return;
      this.prox = 1; if (!this.comeca(jog, yaw)) return;
    }
    this.t += dt; this.rel += dt;
    const p = this.pose, jd = Math.hypot(this.P.x - jog.x, this.P.z - jog.y, this.P.y - (jog.z || 0)) / M;
    this[PASSO[this.estado]](dt, jog, jd, p);
    this.corpo.grupo.visible = visivel;
    if (visivel) this.desenha(p);
  }

  pousada(dt, jog, jd, p) {
    // olha em volta aos trancos, como ave de rapina; com gente por perto, encara
    if ((this.prox -= dt) < 0) { this.prox = 0.8 + Math.random() * 3.2; this.olhar = (Math.random() * 2 - 1) * 1.15; this.torto = Math.random() < 0.25 ? (Math.random() - 0.5) * 0.7 : 0; this.alto = (Math.random() - 0.6) * 0.3; }
    const a = angDif(this.rumo, Math.atan2(jog.x - this.P.x, jog.y - this.P.z)), encara = jd < 24 && Math.abs(a) < 1.5;
    p.vira = vai(p.vira, encara ? clamp(a, -1.15, 1.15) : this.olhar, 11, dt);
    p.ergue = vai(p.ergue, encara ? -0.3 : this.alto || 0, 8, dt); p.tomba = vai(p.tomba, this.torto || 0, 7, dt); p.agacha = vai(p.agacha, 0, 6, dt);
    this.inclina = vai(this.inclina, 0, 8, dt); this.arfa = vai(this.arfa, 0, 8, dt);
    this.assento(this.galho, this.rumo, _v); this.P.lerp(_v, 1 - Math.exp(-9 * dt));
    const mexe = Math.hypot(jog.vx || 0, jog.vy || 0) / M, perto = jd < 8 || (jd < 14 && mexe > 3.4);
    this.espera -= dt * (CLIMA.chuva > 0.4 ? 0.35 : 1); // na chuva fica mais tempo no galho
    if (perto && this.rel > 2) this.decola(jog, true);
    else if (this.espera < 0 || this.world.cut.has(this.galho.arv.id)) this.decola(jog);
    else if (jd > 110) { this.P.set(jog.x + (this.P.x - jog.x) * 0.7, this.teto(jog.x, jog.y), jog.y + (this.P.z - jog.y) * 0.7); this.V.set(jog.x - this.P.x, 0, jog.y - this.P.z).setLength(CRUZEIRO * M); this.rumo = Math.atan2(this.V.x, this.V.z); Object.assign(p, { dobra: 0, pousa: 0 }); this.estado = 'voa'; this.rel = 9; this.voltas = 14; this.giro = 1; } // o jogador foi embora: ela aparece no céu, vindo atrás
  }

  teto(x, z) { return Math.max(RIO.z, this.world.field.H(x, z)) + 21 * M; }

  decolando(dt, jog, jd, p) {
    const A = 0.34; // agacha, joga o corpo para a frente e salta
    if (this.rel < A) {
      p.agacha = suave(this.rel / (A * 0.75)); p.vira = vai(p.vira, 0, 12, dt); p.ergue = vai(p.ergue, 0, 12, dt); p.tomba = vai(p.tomba, 0, 12, dt);
      this.P.y -= Math.sin((this.rel / A) * Math.PI) * 0.10 * M * dt / A;
      return;
    }
    const u = this.rel - A;
    if (!this.saiu) { this.saiu = true; this.fase = 0.93; Object.assign(p, { pousa: 0.62, dobra: 1, agacha: 0, bate: 1, vira: 0, ergue: 0, tomba: 0 }); this.V.set(Math.sin(this.rumo) * 2.4, 2.5, Math.cos(this.rumo) * 2.4).multiplyScalar(M); }
    p.dobra = 1 - suave(u / 0.24); p.bate = 1; p.pousa = 0.62 * (1 - suave((u - 0.15) / 0.9)); p.leque = 1 - suave((u - 0.5) / 1.2);
    this.fase += dt * (u < 0.2 ? 0.5 : THREE.MathUtils.lerp(2.7, 1.75, suave(u / 2.6)));
    this.dirige(dt, this.sai, 3.4 * M * (1 - 0.35 * suave(u / 3)), Math.min(CRUZEIRO, 3.6 + u * 3) * M, u < 0.6 ? 0.6 : 1.5, 3.2);
    this.arfa = vai(this.arfa, 0.5 * (1 - suave(u / 1.6)) + Math.atan2(this.V.y, Math.hypot(this.V.x, this.V.z)) * 0.6, 4.5, dt);
    if (u > 2.6 && this.P.y > this.teto(this.P.x, this.P.z) - 4 * M || u > 7) { this.estado = 'voa'; this.rel = 0; }
  }

  voa(dt, jog, jd, p) {
    this.voltas -= dt;
    // círculo largo em volta do jogador, por cima das copas
    const dx = this.P.x - jog.x, dz = this.P.z - jog.y, r = Math.hypot(dx, dz) / M, R = 24, fora = Math.atan2(dx, dz);
    const quer = fora + this.giro * (Math.PI / 2 + clamp((r - R) / 22, -0.9, 1.25));
    const alto = this.teto(this.P.x, this.P.z) + Math.sin(this.t * 0.23) * 3 * M, sobe = clamp((alto - this.P.y) * 0.5, -2.2 * M, 3 * M);
    this.dirige(dt, quer, sobe, CRUZEIRO * M, 0.75, 1.6);
    // bate algumas vezes e plana; subindo, bate sem parar
    if (this.batidas === undefined) this.batidas = 3;
    const sobeBem = this.V.y > 0.9 * M;
    if (this.batidas > 0 || sobeBem) { const antes = Math.floor(this.fase); this.fase += dt * 1.55; if (Math.floor(this.fase) > antes) this.batidas--; this.plana = 2.2 + Math.random() * 3.5; p.bate = vai(p.bate, 0.92, 5, dt); }
    else { this.plana -= dt; p.bate = vai(p.bate, 0, 4, dt); if (p.bate > 0.02) this.fase += dt * 1.2 * p.bate; if (this.plana < 0) { this.batidas = 2 + (Math.random() * 4 | 0); this.fase = Math.floor(this.fase) + 0.75; } }
    p.pousa = vai(p.pousa, 0, 3, dt); p.dobra = vai(p.dobra, 0, 6, dt); p.leque = vai(p.leque, 0.15, 2, dt);
    p.vira = vai(p.vira, clamp(angDif(this.rumo, Math.atan2(-dx, -dz)), -0.5, 0.5) * 0.7, 2.5, dt); p.ergue = vai(p.ergue, -0.12, 2, dt);
    this.arfa = vai(this.arfa, Math.atan2(this.V.y, Math.hypot(this.V.x, this.V.z)) * 0.7, 3, dt);
    if (this.voltas < 0 && (this.prox = (this.prox || 0) - dt) < 0) { this.prox = 0.35; this.tentaPousar(jog); }
  }

  pousa(dt, jog, jd, p) {
    const c = this.curvaP, u = Math.min(1, this.rel / c.T), falta = c.T - this.rel;
    const antes = this.rumo;
    this.naCurva(c, u, this.P, this.V);
    const h = Math.hypot(this.V.x, this.V.z), quer = h > 0.8 * M ? Math.atan2(this.V.x, this.V.z) : c.rumo, fim = suave(1 - falta / 0.8);
    this.rumo += angDif(this.rumo, quer + angDif(quer, c.rumo) * fim) * (1 - Math.exp(-9 * dt));
    const lado = clamp((-angDif(antes, this.rumo) / dt) * h / (G * M), -0.9, 0.9) * (1 - fim);
    this.inclina = vai(this.inclina, lado, 4, dt);
    // plana na descida; no fim ergue o corpo, abre a cauda, estica as pernas e freia batendo as asas
    const freia = suave(1 - (falta - 0.25) / 1.5);
    p.bate = vai(p.bate, falta < 1.7 ? 0.85 : 0, falta < 1.7 ? 7 : 3, dt); this.fase += dt * (falta < 1.7 ? 2.4 : 1.2 * p.bate);
    p.pousa = freia; p.leque = freia; p.dobra = vai(p.dobra, falta > 1.9 ? 0.10 : 0, 3, dt); p.vira = vai(p.vira, 0, 4, dt); p.ergue = vai(p.ergue, -0.1 * freia, 4, dt);
    this.arfa = vai(this.arfa, Math.atan2(this.V.y, h) * 0.75 * (1 - freia) + 0.62 * Math.sin(Math.PI * Math.min(1, freia * 0.62 + 0.0)) * (1 - 0.75 * suave(1 - falta / 0.35)), 9, dt);
    if (this.world.cut.has(this.galho.arv.id)) { this.estado = 'voa'; this.rel = 0; this.voltas = 4; return; }
    if (u >= 1) { this.estado = 'fecha'; this.rel = 0; this.rumo = c.rumo; this.eventos.push({ pousou: true }); }
  }

  // garras no galho: o corpo balança com o resto da velocidade enquanto as asas recolhem
  fecha(dt, jog, jd, p) {
    const u = this.rel, D = 0.62;
    this.assento(this.galho, this.rumo, this.P); this.P.y -= Math.sin(Math.min(1, u / 0.45) * Math.PI) * 0.05 * M;
    p.pousa = 1; p.bate = vai(p.bate, 0, 9, dt); p.dobra = suave((u - 0.12) / (D - 0.12)); p.leque = vai(p.leque, 0, 5, dt); this.fase += dt * p.bate;
    p.ergue = vai(p.ergue, 0, 6, dt); this.arfa = vai(this.arfa, -0.16 * Math.sin(Math.min(1, u / 0.5) * Math.PI), 10, dt); this.inclina = vai(this.inclina, 0, 8, dt);
    if (u >= D) { this.estado = 'pousada'; this.rel = 0; this.espera = 25 + Math.random() * 50; this.prox = 1; this.olhar = 0; p.agacha = 0; }
  }

  /** Voo livre: vira para um rumo, com a inclinação que a curva pede, e desvia de tronco. */
  dirige(dt, rumo, sobe, vel, giroMax, acel) {
    const v = Math.hypot(this.V.x, this.V.z), dir = Math.atan2(this.V.x, this.V.z);
    let quer = clamp(angDif(dir, rumo) * 1.6, -giroMax, giroMax);
    if (this.P.y < this.teto(this.P.x, this.P.z)) { // no meio das copas
      let pior = 0;
      this.arvores(this.P.x + Math.sin(dir) * 7 * M, this.P.z + Math.cos(dir) * 7 * M, 9 * M, (a) => {
        if (a === this.galho?.arv && this.rel < 2 || this.P.y > a.z + this.alturaDe(a) * 0.8) return;
        const dx = a.x - this.P.x, dz = a.y - this.P.z, f = (dx * Math.sin(dir) + dz * Math.cos(dir)) / M, l = (dx * Math.cos(dir) - dz * Math.sin(dir)) / M, r = (a.collider || 10) / M * 0.7 + 1.3;
        if (f > 0 && f < 13 && Math.abs(l) < r) { const k = (1 - f / 13) * (1 - Math.abs(l) / r * 0.5); if (k > Math.abs(pior)) pior = k * (l > 0 ? -1 : 1); }
      });
      if (pior) quer = clamp(quer * 0.3 + pior * 3.2, -1.9, 1.9);
    }
    this.vira = vai(this.vira || 0, quer, 3.5, dt);
    const nv = v + clamp(vel - v, -acel * M * dt * 2, acel * M * dt * 2), d = dir + this.vira * dt;
    this.V.set(Math.sin(d) * nv, vai(this.V.y, sobe, 2.2, dt), Math.cos(d) * nv);
    this.P.addScaledVector(this.V, dt);
    const chao = Math.max(RIO.z, this.world.field.H(this.P.x, this.P.z)) + 2.5 * M; if (this.P.y < chao) { this.P.y = chao; this.V.y = Math.max(0, this.V.y); }
    this.rumo += angDif(this.rumo, d) * (1 - Math.exp(-8 * dt));
    this.inclina = vai(this.inclina, clamp(-Math.atan((this.vira * nv) / (G * M)), -0.85, 0.85), 5, dt);
  }

  desenha(p) {
    const g = this.corpo.grupo;
    g.position.copy(this.P); g.rotation.set(-this.arfa, this.rumo, this.inclina);
    if (this.estado === 'pousada' || (this.estado === 'decola' && !this.saiu)) this.corpo.poePousada({ ...p, respira: Math.sin(this.t * 2.1) });
    else this.corpo.poeVoo({ ...p, fase: this.fase, t: this.t });
  }
}
