// Marcha dos quadrúpedes: a ficha de cada bicho e a perna que persegue uma pata presa ao chão.
// Nada aqui vem de clipe. A pata no apoio fica parada num ponto do mundo; na volta ela sai de onde estava
// e pousa onde o quadril vai estar. Fontes e números em docs/14-marcha-dos-bichos.md.
import * as THREE from 'three';
import { unha } from './pele.js';

const { PI, sin, cos, max, min, abs, hypot, atan2, sqrt, acos } = Math;
const lerp = (a, b, t) => a + (b - a) * t, cl = (v, a, b) => max(a, min(b, v)), mod1 = (v) => v - Math.floor(v);
const suave = (t) => { const x = cl(t, 0, 1); return x * x * x * (x * (6 * x - 15) + 10); };
const G = PI / 180, Y = new THREE.Vector3(0, 1, 0);

// h = altura do quadril. v: velocidade dividida por raiz(g·h) · passada: ciclo inteiro, em h · apoio: fração do ciclo no chão
// par: quanto do ciclo a pata da frente toca depois da de trás do mesmo lado · ergue: altura da pata na volta, em h
// abaixa: quanto o corpo anda mais baixo que a pose da escultura, em h · sobe: metade do sobe e desce, em h
const F = (v, passada, apoio, par, ergue, abaixa, sobe) => ({ v, passada, apoio, par, ergue, abaixa, sobe });
export const MARCHAS = {
  // felino grande: passo lateral (frente 20 a 25% depois), trote em diagonal, galope com o lombo
  onca: {
    ficha: [F(0.1, 0.95, 0.74, 0.2, 0.055, 0.02, 0.006), F(0.3, 1.4, 0.68, 0.21, 0.065, 0.035, 0.01), F(0.64, 1.95, 0.6, 0.25, 0.09, 0.055, 0.014), F(0.95, 2.35, 0.48, 0.46, 0.15, 0.07, 0.02), F(1.5, 3.1, 0.4, 0.5, 0.17, 0.08, 0.025)],
    galope: [F(1.5, 3.3, 0.33, 0, 0.2, 0.1, 0.03), F(3.3, 5, 0.215, 0, 0.26, 0.13, 0.05)],
    // canela (hock ou punho até a pata): graus a partir da frente, no toque, no meio, na saída e na volta
    tras: { canela: [142, 124, 78, 66], sai: 52, dobra: 74, dentro: 0.55, casa: 0.02 }, frente: { casa: -0.045, canela: [112, 104, 62, 18], sai: 48, dobra: 105, dentro: 0.55 },
    ombro: 0.085, giro: 5, rola: 2.2, cabeca: 0.85, curva: 4.5,
  },
  capivara: {
    ficha: [F(0.1, 0.8, 0.74, 0.2, 0.08, 0.02, 0.006), F(0.41, 1.45, 0.62, 0.24, 0.11, 0.04, 0.012), F(0.98, 2.1, 0.46, 0.48, 0.14, 0.05, 0.02), F(1.6, 2.9, 0.38, 0.5, 0.16, 0.06, 0.025)],
    galope: [F(1.4, 2.9, 0.34, 0, 0.18, 0.07, 0.03), F(2.2, 4, 0.24, 0, 0.22, 0.08, 0.045)],
    tras: { canela: [128, 112, 80, 70], sai: 42, dobra: 60, dentro: 0.85, casa: 0.02 }, frente: { casa: -0.02, canela: [108, 98, 66, 30], sai: 40, dobra: 85, dentro: 0.85 },
    ombro: 0.06, giro: 4, rola: 2, cabeca: 0.8, curva: 3,
  },
  // cutia: anda miúdo e baixo, trota pouco e dispara em galope de lebre, com o lombo inteiro. Do dedo ao calcanhar o pé é comprido
  // troca: pressa em passar ao galope; folga: altura mínima do quadril sobre o calcanhar no ar, em comprimentos de coxa + perna
  cutia: { troca: 9, folga: 0.3,
    ficha: [F(0.1, 0.8, 0.72, 0.21, 0.09, 0.03, 0.006), F(0.4, 1.5, 0.62, 0.24, 0.13, 0.05, 0.012), F(0.95, 2.3, 0.46, 0.47, 0.17, 0.06, 0.022), F(1.6, 3.2, 0.36, 0.5, 0.2, 0.07, 0.03)],
    galope: [F(1.4, 3.4, 0.32, 0, 0.17, 0.06, 0.04), F(4.8, 7.6, 0.18, 0, 0.2, 0.07, 0.08)],
    tras: { canela: [134, 120, 80, 42], limpa: 0.1, sai: 46, dobra: 66, dentro: 0.85, casa: 0.03 }, frente: { casa: 0.025, canela: [112, 102, 66, 28], sai: 42, dobra: 90, dentro: 0.8 },
    ombro: 0.06, giro: 4, rola: 2, cabeca: 0.9, curva: 4,
  },
  // paca: passo curto e pesado, perto do chão; foge num galope baixo, de pouca suspensão, porque a perna é curta para o corpo
  paca: { troca: 8, folga: 0.3, recolhe: 0.36, nada: { frente: [0.16, 0.2, 0.17, 0.08], tras: [-0.12, 0.24, 0.15, 0.07] },
    ficha: [F(0.1, 0.8, 0.73, 0.21, 0.08, 0.03, 0.006), F(0.4, 1.45, 0.62, 0.24, 0.11, 0.045, 0.012), F(0.98, 2.15, 0.46, 0.48, 0.14, 0.055, 0.02), F(1.6, 3, 0.38, 0.5, 0.17, 0.06, 0.026)],
    galope: [F(1.4, 3, 0.33, 0, 0.15, 0.02, 0.03), F(4.2, 6, 0.2, 0, 0.17, 0.02, 0.05)],
    tras: { canela: [132, 118, 80, 48], limpa: 0.1, sai: 44, dobra: 64, dentro: 0.85, casa: 0.025 }, frente: { casa: 0.01, canela: [110, 100, 66, 30], sai: 40, dobra: 86, dentro: 0.82 },
    ombro: 0.06, giro: 4.5, rola: 2.4, cabeca: 0.85, curva: 3.5,
  },
  // saurópode: sempre com apoio em diagonal, frente 31 a 44% depois da de trás (pegadas do Cretáceo), pernas de coluna
  amazon: {
    ficha: [F(0.08, 0.55, 0.8, 0.32, 0.075, 0.032, 0.004), F(0.21, 0.8, 0.75, 0.36, 0.085, 0.044, 0.006), F(0.35, 0.98, 0.7, 0.4, 0.092, 0.056, 0.008), F(0.51, 1.18, 0.65, 0.43, 0.1, 0.07, 0.01)],
    tras: { sai: 24, dobra: 26, dentro: 0.95 }, frente: { sai: 20, dobra: 22, dentro: 0.95 },
    ombro: 0.075, giro: 2.2, rola: 1.4, cabeca: 0.7, curva: 1.5,
  },
};
function naV(L, v) {
  if (v <= L[0].v) return L[0];
  for (let i = 1; i < L.length; i++) if (v <= L[i].v) { const o = {}, t = (v - L[i - 1].v) / (L[i].v - L[i - 1].v); for (const k in L[i]) o[k] = lerp(L[i - 1][k], L[i][k], t); return o; }
  return L[L.length - 1];
}
// atraso de cada pata (T/F, esquerda/direita) no galope: traseiras quase juntas, salto, dianteiras, corpo encolhido no ar
const GALOPE = { Te: 0, Td: 0.1, Fd: 0.44, Fe: 0.57 };

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e = new THREE.Vector3(), eixo = new THREE.Vector3();
const ex = new THREE.Vector3(), ey = new THREE.Vector3(), ez = new THREE.Vector3(), lado = new THREE.Vector3();
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qp = new THREE.Quaternion(), qs = new THREE.Quaternion(), m = new THREE.Matrix4();

export class Quadrupede {
  /** B = RigBody já montado, na pose de descanso; ficha = uma entrada de MARCHAS. */
  constructor(B, marcha, peles) {
    this.B = B; this.M = marcha; this.fase = Math.random(); this.anda = 0; this.galope = 0; this.vx = this.vy = 0; this.giroV = 0; this.fora = 0;
    const inv = m.copy(B.root.matrixWorld).invert().clone();
    this.pernas = B.legs.map((l) => {
      const [q, j, t] = l.chain, felino = l.chain.length > 3 && !!marcha.tras.canela, pata = felino ? l.chain[3] : t;
      const P = { l, q, j, t, pata, felino, nome: (l.front ? 'F' : 'T') + (l.left ? 'e' : 'd'), C: l.front ? marcha.frente : marcha.tras, lado: l.left ? -1 : 1 };
      P.l1 = q.userData.pos.distanceTo(j.userData.pos); P.l2 = j.userData.pos.distanceTo(t.userData.pos); P.l3 = felino ? t.userData.pos.distanceTo(pata.userData.pos) : 0;
      P.casa = new THREE.Vector3(q.userData.pos.dot(B.fwd), 0, q.userData.pos.dot(B.side));
      P.descanso = q0.setFromRotationMatrix(m.multiplyMatrices(inv, pata.matrixWorld)).clone();
      this.sola(P, peles, inv);
      P.r = new Map();
      for (const [o, f] of [[q, j], [j, t], ...(felino ? [[t, pata]] : [])]) P.r.set(o, this.quadro(a.copy(f.userData.pos).sub(o.userData.pos), B.side, new THREE.Quaternion()).invert().multiply(q0.setFromRotationMatrix(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld))));
      return P;
    });
    // casa simétrica: a escultura nasce no meio de um passo, a marcha não
    for (const fr of [true, false]) {
      const par = this.pernas.filter((p) => p.l.front === fr), x = par.reduce((s, p) => s + p.casa.x, 0) / 2, z = par.reduce((s, p) => s + abs(p.casa.z), 0) / 2;
      for (const p of par) { p.casa.x = x + (p.C.casa || 0) * B.len; p.casa.z = p.lado * z * p.C.dentro; }
    }
    this.h = this.pernas.reduce((s, p) => s + p.q.userData.pos.y - B.baseY, 0) / 4; // altura do quadril, em unidades do modelo
  }

  /** Acha a posição em que a sola assenta (a escultura tem patas no ar) e onde ficam a ponta e o calcanhar, em relação ao osso da pata. */
  sola(P, peles, inv) {
    const { B } = this, bom = (B.medidas.solas[P.nome] ||= this.procuraSola(P, peles, inv));
    // giro que assenta a sola: primeiro inclina (eixo do lado), depois rola (eixo da frente)
    P.chata = new THREE.Quaternion().setFromAxisAngle(B.fwd, bom.r * G).multiply(q1.setFromAxisAngle(B.side, bom.g * G)).multiply(P.descanso);
    P.assenta = [bom.g, bom.r];
    for (const u of bom.unhas || []) unha(P.pata, u.p, u.fora, u.r);
    P.ponta = [lerp(bom.x0, bom.x1, 0.86), bom.y]; P.calca = [bom.x0, bom.y]; P.meio = (P.ponta[0] + P.calca[0]) / 2;
  }
  procuraSola(P, peles, inv) {
    const { B } = this, O = P.pata.userData.pos, pts = [], dentro = new Set(); P.pata.traverse((o) => dentro.add(o));
    for (const o of peles) {
      const ids = new Set(o.skeleton.bones.map((x, i) => (dentro.has(x) ? i : -1)).filter((i) => i >= 0)), si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
      for (let i = 0; i < si.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (ids.has(si.getComponent(i, k))) w += sw.getComponent(i, k); if (w > 0.6) { a.fromBufferAttribute(o.geometry.attributes.position, i); o.applyBoneTransform(i, a); a.applyMatrix4(o.matrixWorld).applyMatrix4(inv).sub(O); pts.push([a.dot(B.fwd), a.y, a.dot(B.side)]); } }
    }
    const lim = P.felino ? 60 : 24; let bom = null;
    for (let g = -lim; g <= lim; g += 3) for (let r = -21; r <= 21; r += 7) {
      const cg = cos(g * G), sg = sin(g * G), cr = cos(r * G), sr = sin(r * G);
      const L = pts.map(([x, y, z]) => { const y1 = x * sg + y * cg; return [x * cg - y * sg, y1 * cr - z * sr, y1 * sr + z * cr]; });
      let mi = 1e9, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of L) { mi = min(mi, p[1]); x0 = min(x0, p[0]); x1 = max(x1, p[0]); }
      const faixa = (x1 - x0) * 0.07, B0 = L.filter((p) => p[1] < mi + faixa); x0 = z0 = 1e9; x1 = z1 = -1e9;
      for (const p of B0) { x0 = min(x0, p[0]); x1 = max(x1, p[0]); z0 = min(z0, p[2]); z1 = max(z1, p[2]); }
      const nota = (x1 - x0) * (z1 - z0) * (1 - (abs(g) + abs(r)) * 0.002);
      if (!bom || nota > bom.nota) bom = { nota, g, r, y: mi + faixa * 0.25, x0, x1 };
    }
    // onde nascem as unhas: a beira da frente do pé, já assentado, em três direções
    const dedos = B.sp.unhas?.[P.l.front ? 'F' : 'T'];
    if (dedos) {
      const cg = cos(bom.g * G), sg = sin(bom.g * G), cr = cos(bom.r * G), sr = sin(bom.r * G), L = pts.map(([x, y, z]) => { const y1 = x * sg + y * cg; return [x * cg - y * sg, y1 * cr - z * sr, y1 * sr + z * cr]; });
      const comp = bom.x1 - bom.x0, chao = bom.y, cx = (bom.x0 + bom.x1) / 2, baixo = L.filter((p) => p[1] < chao + comp * 0.3), cz = baixo.reduce((s, p) => s + p[2], 0) / baixo.length;
      const volta = (x, y, z) => { const y1 = y * cr + z * sr, z0 = -y * sr + z * cr; return new THREE.Vector3().addScaledVector(B.fwd, x * cg + y1 * sg).addScaledVector(Y, -x * sg + y1 * cg).addScaledVector(B.side, z0); };
      bom.unhas = dedos.map((g) => {
        const c1 = cos(g * G), s1 = sin(g * G), r = comp * (g ? 0.085 : 0.1);
        let ate = 0; for (const p of baixo) if (abs((p[2] - cz) * c1 - (p[0] - cx) * s1) < r) ate = max(ate, (p[0] - cx) * c1 + (p[2] - cz) * s1);
        return { p: volta(cx + (ate - r * 0.42) * c1, chao + r * 0.62, cz + (ate - r * 0.42) * s1).add(O), fora: volta(c1, 0.25, s1), r };
      });
    }
    return bom;
  }

  /** Rotação que leva os eixos do mundo para (dir, cima, lado), com o lado o mais perto possível de 'lado'. */
  quadro(dir, lado, out) {
    ex.copy(dir).normalize(); ez.copy(lado).addScaledVector(ex, -lado.dot(ex)).normalize(); ey.crossVectors(ez, ex);
    return out.setFromRotationMatrix(m.makeBasis(ex, ey, ez));
  }
  /** Põe o osso apontando para 'dir' (mundo). A torção vem da pose de descanso, então nunca vira para o lado errado. */
  aponta(P, o, dir) {
    const r = (P.r ||= new Map()).get(o); this.quadro(dir, lado, q1).multiply(r);
    o.parent.getWorldQuaternion(qp).invert(); o.quaternion.copy(qp.multiply(q1)); o.updateWorldMatrix(false, true);
  }

  /** Antes de posar o corpo: relógio, velocidade de verdade e postura. Devolve quanto o corpo desce (unidades do modelo). */
  antes(d, k, dt) {
    const { M, B } = this; dt = max(dt, 1e-4);
    const salto = this.x === undefined || hypot(d.x - this.x, d.y - this.y) > max(60, 900 * dt) * d.scale + 30;
    if (salto) { this.x = d.x; this.y = d.y; this.a = d.a; this.vx = cos(d.a) * d.speed; this.vy = sin(d.a) * d.speed; this.giroV = 0; for (const p of this.pernas) p.pe = null; }
    else {
      const s = 1 - Math.exp(-dt * 12), w = atan2(sin(d.a - this.a), cos(d.a - this.a)) / dt;
      this.vx += ((d.x - this.x) / dt - this.vx) * s; this.vy += ((d.y - this.y) / dt - this.vy) * s; this.giroV += (cl(w, -6, 6) - this.giroV) * s;
      this.x = d.x; this.y = d.y; this.a = d.a;
    }
    const h = this.h * k, v = hypot(this.vx, this.vy), vr = v / 48 / sqrt((9.81 * h) / 48);
    const quer = M.galope ? suave((vr - 1.35) / 0.5) : 0; this.galope += (quer - this.galope) * (1 - Math.exp(-dt * (M.troca || 5)));
    let f = naV(M.ficha, vr); if (M.galope && this.galope > 0.001) { const g = naV(M.galope, vr), o = {}; for (const n in f) o[n] = lerp(f[n], g[n], this.galope); f = o; }
    // girando no lugar, as patas também andam
    const gira = abs(this.giroV) * abs(this.pernas[0].casa.x) * k, move = max(v, gira);
    this.f = f; this.v = v; this.ciclo = (f.passada * h) / max(move, 0.02 * h);
    this.parado = move < 0.045 * h && this.pernas.every((p) => p.pe && !p.pe.ar);
    this.anda += ((move > 0.05 * h ? 1 : 0) - this.anda) * (1 - Math.exp(-dt * 6));
    if (move > 0.03 * h) this.fase += dt / this.ciclo;
    this.dt = dt; this.k = k;
    const tau = 2 * PI, on = this.galope;
    this.bob = (lerp(cos(2 * tau * (this.fase - f.par * 0.5 - 0.05)), cos(tau * (this.fase - 0.36)), on)) * f.sobe * this.h * this.anda;
    // perna de apoio que não alcança (degrau, ladeira, curva): o corpo cede em vez de a pata sair do lugar
    let falta = 0; for (const p of this.pernas) if (p.pe && !p.pe.ar) falta = max(falta, (p.erro || 0) / k);
    this.cede = cl((this.cede || 0) + falta * (1 - Math.exp(-dt * 26)) - (falta < 0.002 * this.h ? dt * 0.12 * this.h : 0), 0, 0.16 * this.h);
    this.cedeu = (this.cedeu || 0) + (this.cede - (this.cedeu || 0)) * (1 - Math.exp(-dt * 10));
    return f.abaixa * this.h * lerp(0.45, 1, this.anda) - this.bob + this.cedeu;
  }

  /** Tronco: bacia e ombros em sentidos opostos, lombo que ondula, cabeça que não balança junto. */
  tronco(peso) {
    const { M, B, fase, galope } = this, tau = 2 * PI, w = this.anda * peso * (1 - galope), S = B.costas, n = S.length;
    const giro = M.giro * G * cos(tau * (fase - 0.06)) * w, rola = M.rola * G * cos(tau * (fase - this.f.apoio * 0.45)) * w;
    if (S[0]) { B.rot(S[0], 'upAxis', giro); B.rot(S[0], 'frenteAxis', rola); }
    for (let i = 1; i < n; i++) { B.rot(S[i], 'upAxis', (-giro * 1.9) / (n - 1) + (cl(this.giroV, -2, 2) * -0.05 * M.curva * peso) / (n * 2)); B.rot(S[i], 'frenteAxis', (-rola * 1.8) / (n - 1)); }
    const dobra = cos(tau * (fase - 0.88)) * galope * peso; // positivo = encolhido, com as quatro patas embaixo do corpo
    if (galope > 0.01) S.forEach((o, i) => B.rot(o, 'sideAxis', (i < n / 2 ? 1 : -1) * (dobra * 0.11 - 0.01)));
    const balanco = 1.6 * G * cos(2 * tau * (fase - this.f.par - 0.1)) * w;
    B.neck.forEach((o, i) => { B.rot(o, 'upAxis', (giro * 0.9 * M.cabeca) / B.neck.length); B.rot(o, 'sideAxis', (i === 0 ? 1 : -0.5 * M.cabeca) * balanco - (dobra * 0.05) / B.neck.length); });
    // cauda: a mesma onda da bacia, chegando mais tarde em cada osso
    B.tail.forEach((o, i) => { B.rot(o, 'upAxis', -M.giro * 1.5 * G * cos(tau * (fase - 0.14 - 0.11 * i)) * w); B.rot(o, 'sideAxis', cos(tau * (fase - 1 - 0.1 * i)) * 0.09 * galope); });
  }

  /** Depois do tronco posado: cada pata no seu lugar do mundo e a perna atrás dela. solto = 0 no chão, 1 no ar (pulo) ou nadando. */
  pes(d, chao, { solto = 0, nado = 0, deita = 0, vz = 0, senta = 0, maos = 0, boca = null, arma = 0, sapateia = 0, agil = 0, bote = 0 }) {
    if (vz) this.vzUlt = vz; else if (bote && solto > 0.01) vz = this.vzUlt || 0; // pousou: a pose do ar se desfaz a partir da descida, sem voltar à da subida
    const { B, M, k, f, dt } = this, h = this.h * k, tau = 2 * PI, cx = cos(d.a), sx = sin(d.a);
    const vx = this.v > 0.02 * h ? this.vx : 0, vy = this.v > 0.02 * h ? this.vy : 0, tApoio = f.apoio * this.ciclo;
    B.group.updateMatrixWorld(true);
    // ponto do corpo (frente, lado) no mundo daqui a t segundos
    const casa = (P, t) => { const g = d.a + cl(this.giroV * t, -0.6, 0.6), X = (P.casa.x + (P.l.front ? deita * P.l.alt * 0.42 + arma * 0.26 * this.h : deita * P.l.alt * 0.16 + senta * P.l3 * 2.1 + arma * 0.16 * this.h)) * k, Z = P.casa.z * k; return [d.x + vx * t + cos(g) * X - sin(g) * Z, d.y + vy * t + sin(g) * X + cos(g) * Z, g]; };
    for (const P of this.pernas) {
      const at = lerp((P.l.front ? f.par : 0) + (P.l.left ? 0 : 0.5), GALOPE[P.nome], M.galope ? this.galope : 0), ph = mod1(this.fase - at), C = P.C;
      if (!P.pe) {
        // nasce já no meio do passo certo
        const no = ph < f.apoio, [x, y, g] = casa(P, no ? (f.apoio / 2 - ph) * this.ciclo * (this.v > 0.05 * h ? 1 : 0) : 0);
        P.pe = { x, y, g, z: chao(x, y), ar: false, t: 0, u: 0 };
      }
      const pe = P.pe, andando = max(this.v, abs(this.giroV) * abs(P.casa.x) * k) > 0.045 * h;
      const agora = casa(P, 0), longe = hypot(pe.x - agora[0], pe.y - agora[1]), passo = (f.passada * h * f.apoio) / 2;
      if (!pe.ar) {
        const sai = andando ? ph >= f.apoio && ph < 0.93 : longe > 0.13 * h && this.pernas.filter((o) => o !== P && o.pe?.ar).length < (agil > 0.3 ? 2 : 1); // agil: freou ou errou o bote e junta as patas depressa
        if (sai || longe > passo * 1.5 + 0.16 * h || ((P.erro || 0) > 0.05 * h && longe > 0.12 * h && this.pernas.filter((o) => o.pe?.ar).length < 2)) { pe.ar = true; pe.de = [pe.x, pe.y, pe.z, pe.g]; pe.rel = null; pe.t = 0; pe.ph0 = andando && ph >= f.apoio ? ph : f.apoio; pe.u0 = pe.u; }
        else pe.u = andando ? cl(ph / f.apoio, 0, 1) : pe.u + (0.4 - pe.u) * (1 - Math.exp(-dt * 7));
      }
      if (pe.ar) {
        const falta = andando && ph >= f.apoio ? (1 - ph) * this.ciclo : 0;
        const novo = andando && ph >= f.apoio ? (ph - pe.ph0) / max(1 - pe.ph0, 0.02) : pe.t + dt / lerp(0.34, 0.17, min(1, agil));
        const era = pe.t; pe.t = max(pe.t, min(novo, pe.t + dt / 0.07)); if (agil > 0.3) pe.t = max(pe.t, era + dt / 0.2); // freando, o relógio do passo para: a pata não espera por ele no ar
        if (andando && ph < f.apoio) pe.t = max(pe.t, 0) + dt / 0.12;
        const adiante = falta + (andando ? tApoio / 2 : 0), [x, y, g] = casa(P, agil > 0.3 ? min(adiante, this.v / 1600) : adiante);
        pe.para = [x, y, chao(x, y), g]; pe.falta = falta;
        if (pe.t >= 1) { pe.ar = false; pe.x = x; pe.y = y; pe.z = pe.para[2]; pe.g = g; pe.t = 1; pe.u = 0; }
      }
      // ponta da pata no mundo, inclinação da pata e da canela
      let px, py, pz, pg, incl, canela; const K = C.canela;
      if (pe.ar) {
        const t = cl(pe.t, 0, 1), s = suave(t), r = cl((t - 0.05) / 0.85, 0, 1), t2 = r * r, t3 = t2 * r, volta = 0.85 * (1 - f.apoio) * this.ciclo,
          // visto do corpo: sai e chega recuando com o chão (não arrasta), sem passar muito do ponto na corrida
          rec = -min(volta, 1.1 * tApoio), hm = 2 * t3 - 3 * t2 + r, hp = 3 * t2 - 2 * t3, cai = max(0, t - 0.42) / 0.58, sobe = min(1, t / 0.38), alto = (1 - (1 - sobe) ** 2.4) * (1 - cai * cai) * f.ergue * (1 - 0.65 * min(1, agil)) * h * (P.l.front ? 1.1 : 0.7);
        if (r <= 0) { px = pe.de[0]; py = pe.de[1]; } else if (r >= 1) { px = pe.para[0]; py = pe.para[1]; } else {
          pe.rel ||= [pe.de[0] - d.x, pe.de[1] - d.y];
          const ate = max(0, pe.falta - 0.1 * (1 - f.apoio) * this.ciclo);
          px = d.x + lerp(pe.rel[0], pe.para[0] - d.x - vx * ate, hp) + vx * rec * hm; py = d.y + lerp(pe.rel[1], pe.para[1] - d.y - vy * ate, hp) + vy * rec * hm;
        }
        pz = lerp(pe.de[2], pe.para[2], s) + alto + (C.limpa || 0) * h * (1 - (2 * t - 1) ** 4); pg = pe.de[3] + atan2(sin(pe.para[3] - pe.de[3]), cos(pe.para[3] - pe.de[3])) * s;
        const dobra = C.dobra * (K ? 0.6 + 0.4 * suave(this.v / 48 / sqrt((9.81 * h) / 48) / 1.2) : 1), ini = suave((pe.u0 - 0.62) / 0.38) * C.sai; // inclinação com que saiu do chão
        incl = t < 0.36 ? lerp(ini, dobra, suave(t / 0.36)) : lerp(dobra, -6, suave((t - 0.36) / 0.52)); if (t > 0.88) incl = lerp(-6, 0, suave((t - 0.88) / 0.12));
        if (K) { const sai = this.canela(K, pe.u0); canela = t < 0.4 ? lerp(sai, K[3], suave(t / 0.4)) : lerp(K[3], K[0], suave((t - 0.4) / 0.6)); }
      } else {
        px = pe.x; py = pe.y; pz = pe.z; pg = pe.g; incl = suave((pe.u - 0.62) / 0.38) * C.sai; if (K) canela = this.canela(K, pe.u);
        if (K && senta > 0.001 && !P.l.front) { canela = lerp(canela, 168, senta); incl *= 1 - senta; } // sentada: o pé inteiro no chão, do dedo ao calcanhar
      }
      if (maos > 0.001 && P.l.front && boca) { // segurando a comida: as duas mãos juntas na altura da boca
        const s = suave(maos), l = boca.lado * P.lado, a1 = (maos * (1 - maos)) * 0.5 * h;
        px = lerp(px, boca.x - sx * l + cx * a1, s); py = lerp(py, boca.y + cx * l + sx * a1, s); pz = lerp(pz, boca.z, s); pg = d.a; incl = lerp(incl, 20, s); if (K) canela = lerp(canela, 250, s);
      }
      if (sapateia && !P.l.front && !pe.ar) pz += max(0, sapateia * P.lado) * 0.09 * h; // antes do bote: as patas de trás pisam no lugar, uma de cada vez
      if (solto > 0.001) {
        // no ar: estica na subida, junta as patas à frente para receber na descida. Na água: rema
        const sobe = cl(vz / 300, -1, 1), rema = nado > 0.5 ? tau * (d.t * 1.5 + (P.l.front ? 0.25 : 0) + (P.l.left ? 0 : 0.5)) : 0;
        const N = M.nada?.[P.l.front ? 'frente' : 'tras'] || [0, 0.26, 0.3, 0.12]; // remada: centro e curso para a frente, altura e curso da pata
        const fr = nado > 0.5 ? N[0] + cos(rema) * N[1] : (P.l.front ? 0.38 : -0.42 * sobe + 0.06), ba = nado > 0.5 ? N[2] + N[3] * sin(rema) : 0.24 + (P.l.front ? 0.1 * sobe : -0.02);
        const emp = P.l.front ? 0 : cl(vz / 260 + 0.75, -1, 1), fr1 = bote ? lerp(fr, P.l.front ? 0.58 + 0.12 * sobe : emp > 0 ? -0.95 * emp : -0.12 * emp, bote) : fr, ba1 = bote ? lerp(ba, P.l.front ? 0.42 + 0.16 * sobe : 0.2 + 0.12 * max(0, emp), bote) : ba; // bote: corpo esticado, mãos à frente e patas de trás empurrando
        const X = P.casa.x * k + fr1 * h, Z = P.casa.z * k + (bote && P.l.front ? P.lado * 0.05 * h : 0); P.q.getWorldPosition(a);
        const s = suave(bote && !P.l.front && vz > 0 ? (solto - 0.55) / 0.4 : solto); px = lerp(px, d.x + cx * X - sx * Z, s); py = lerp(py, d.y + sx * X + cx * Z, s); pz = lerp(pz, a.y - h * (1 - ba1), s); pg = d.a; incl = lerp(incl, nado > 0.5 ? 20 + 30 * sin(rema) : (P.l.front ? 25 : 60 + 50 * bote * max(0, emp)), s); if (K) canela = lerp(canela, P.l.front ? 95 : bote ? lerp(105, emp > 0 ? 38 : 120, abs(emp) * bote) : 105, s);
        if (solto > (bote && !P.l.front ? 0.95 : 0.6)) { pe.x = px; pe.y = py; pe.z = chao(px, py); pe.g = d.a; pe.ar = false; pe.u = 0.2; }
      }
      // troca brusca (parou no meio do passo, pata que teve de sair antes da hora): a diferença some em um décimo de segundo
      const u = P.ult, nx = px - d.x, ny = py - d.y;
      if (u) {
        const f0 = 1 - f.apoio, vmax = (f.passada * h) / max(f0 * this.ciclo, 0.12) * 3.4 + this.v + h * 0.8, gmax = 1300 * max(1, 1.5 / max(this.ciclo, 0.2));
        const j = pe.ar || u.ar ? hypot(nx - u.x, ny - u.y, pz - u.z) : hypot(px - u.wx, py - u.wy, pz - u.z);
        if (j > vmax * dt || abs(incl - u.i) > gmax * dt || abs((canela || 0) - u.c) > gmax * dt) P.res = [(pe.ar || u.ar ? u.x - nx : u.wx - px), (pe.ar || u.ar ? u.y - ny : u.wy - py), u.z - pz, u.i - incl, u.c - (canela || 0)];
      }
      P.ult = { ar: pe.ar };
      if (P.res) { const q = Math.exp(-dt * 26); P.res = P.res.map((v) => v * q); px += P.res[0]; py += P.res[1]; pz += P.res[2]; incl += P.res[3]; if (K) canela += P.res[4]; if (hypot(P.res[0], P.res[1], P.res[2]) < 0.002 * h && abs(P.res[3]) + abs(P.res[4]) < 0.5) P.res = null; }
      Object.assign(P.ult, { x: px - d.x, y: py - d.y, wx: px, wy: py, z: pz, i: incl, c: canela || 0 });
      // a sola acompanha o plano do chão em que pisa (ou vai pisar)
      if (!pe.ar && !P.res && pe.gx !== undefined && pe.medido === pe.x) { /* já medido neste apoio */ } else {
        const X = pe.ar ? pe.para[0] : pe.x, W = pe.ar ? pe.para[1] : pe.y, r = max(4, (P.ponta[0] - P.calca[0]) * k * 0.45);
        pe.gx = cl((chao(X + r, W) - chao(X - r, W)) / (2 * r), -0.8, 0.8); pe.gy = cl((chao(X, W + r) - chao(X, W - r)) / (2 * r), -0.8, 0.8); pe.medido = pe.ar ? undefined : pe.x;
      }
      const s1 = P.gx === undefined ? 1 : 1 - Math.exp(-dt * 16), peso = 1 - cl(solto, 0, 1);
      P.gx = lerp(P.gx || 0, pe.gx * peso, s1); P.gy = lerp(P.gy || 0, pe.gy * peso, s1);
      this.perna(P, px, py, pz, pg, incl, canela, deita, solto);
    }
  }
  canela(K, u) { return u < 0.5 ? lerp(K[0], K[1], suave(u / 0.5) * 0.5 + u) : lerp(K[1], K[2], suave((u - 0.5) / 0.5)); }

  perna(P, px, py, pz, pg, incl, canela, deita, solto) {
    const { B, k, M } = this, fx = cos(pg), fz = sin(pg), cg = cos(-incl * G), sg = sin(-incl * G);
    // osso da pata: a ponta fica onde mandaram, o resto gira em volta dela
    const [ox, oy] = P.ponta, X = (-(ox * cg - oy * sg) + P.ponta[0] - P.meio) * k, V = -(ox * sg + oy * cg) * k;
    qs.setFromUnitVectors(Y, e.set(-P.gx, 1, -P.gy).normalize()); e.set(fx * X, V, fz * X).applyQuaternion(qs);
    const tx = px + e.x, tz = py + e.z; let ty = pz + e.y;
    // ombro solto: a escápula corre para a frente e para trás com a pata e sobe quando ela carrega o peso
    P.q.getWorldPosition(a);
    const f0 = cos(this.a), f1 = sin(this.a), ao = ((tx - a.x) * f0 + (tz - a.z) * f1);
    if (M.ombro) {
      const max0 = M.ombro * this.h * k * (P.l.front ? 1 : 0.35), corre = cl(ao * (P.l.front ? 0.3 : 0.12), -max0, max0), carga = P.l.front && P.pe && !P.pe.ar ? sin(PI * cl(P.pe.u, 0, 1)) : 0;
      P.carga = (P.carga || 0) + (carga - (P.carga || 0)) * (1 - Math.exp(-this.dt * 14));
      e.set(f0 * corre, P.carga * max0 * 0.45 * this.anda, f1 * corre);
      P.q.position.copy(P.q0 ||= P.q.position.clone()); P.q.updateWorldMatrix(false, true); P.q.getWorldPosition(a).add(e);
      P.q.parent.worldToLocal(b.copy(a)); P.q.position.copy(b); P.q.updateWorldMatrix(false, true);
    }
    // canela em pé conforme a fase; se a perna não alcança, ela se inclina na direção do quadril
    const l1 = P.l1 * k, l2 = P.l2 * k, l3 = P.l3 * k, alc = (l1 + l2) * 0.992;
    e.set(tx, ty, tz);
    if (P.felino) {
      const c0 = canela * G, alvo0 = atan2(a.y - ty, (a.x - tx) * f0 + (a.z - tz) * f1), alvo = alvo0 + 2 * PI * Math.round((c0 - alvo0) / (2 * PI));
      const por = (g) => e.set(tx + f0 * cos(g) * l3, ty + sin(g) * l3, tz + f1 * cos(g) * l3).distanceTo(a);
      // macio: começa a ceder antes do limite, para o joelho não estalar
      const L = alc * 0.97, x = por(c0) / L, quer = L * (0.86 + 0.14 * (1 - Math.exp(-(x - 0.86) / 0.14)));
      let u = 0; if (x > 0.86) { let x0 = 0, x1 = 1; for (let i = 0; i < 12; i++) { u = (x0 + x1) / 2; if (por(lerp(c0, alvo, u)) > quer) x0 = u; else x1 = u; } }
      por(lerp(c0, alvo, u)); P.cedeu = u;
    }
    // no ar o calcanhar passa por baixo do quadril, com folga: rente a ele, a coxa virava de uma vez (arrancada da cutia)
    if (M.folga && P.pe?.ar && solto < 0.5 && deita < 0.5) {
      const meio = suave(cl(min(P.pe.t, 1 - P.pe.t) / 0.22, 0, 1)), x = (e.y - (a.y - M.folga * (l1 + l2))) / (l1 + l2), desce = x > -0.12 ? ((x + 0.12) ** 2 / (x + 0.24)) * (l1 + l2) * meio : 0;
      // a pata desce junto até quase o chão; o que faltar sai da canela
      const pata = min(desce, max(0, pz - P.pe.para[2]) * 0.3); ty -= pata; e.y -= desce;
    }
    // coxa e perna: dois ossos no plano que passa pelo quadril, pela pata e pela frente do corpo
    b.copy(e).sub(a); let D = b.length(); const teto = l1 + l2, fim = teto * (P.felino ? 0.94 : 0.985);
    P.estica = D / teto; if (D > fim) D = fim + (teto * 0.999 - fim) * (1 - Math.exp(-(D - fim) / (teto * 0.999 - fim)));
    D = max(D, abs(l1 - l2) * 1.08 + 0.02 * teto); b.normalize();
    // para onde o joelho (ou cotovelo) aponta: um quarto de volta a partir da perna, no plano do corpo. Projetar a frente do corpo
    // dava no mesmo com a pata embaixo, mas sumia e saltava de lado com a perna esticada na horizontal (galope)
    c.crossVectors(lado.set(-f1, 0, f0), b).multiplyScalar(P.l.front ? -1 : 1).normalize();
    const A = acos(cl((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1));
    const jo = P.jo || (P.jo = new THREE.Vector3()), he = P.he || (P.he = new THREE.Vector3());
    jo.copy(a).addScaledVector(b, cos(A) * l1).addScaledVector(c, sin(A) * l1); he.copy(a).addScaledVector(b, D);
    // joelho que sobe demais recolhe para dentro do corpo, em vez de furar o flanco (paca, de perna curta e barril largo)
    if (M.recolhe) { lado.set(-f1, 0, f0); jo.addScaledVector(lado, -P.lado * M.recolhe * l1 * suave(cl((jo.y - a.y) / l1 + 0.85, 0, 1))); }
    lado.set(-f1, 0, f0);
    this.aponta(P, P.q, c.copy(jo).sub(a));
    P.j.getWorldPosition(a); this.aponta(P, P.j, c.copy(he).sub(a));
    if (P.felino) { P.t.getWorldPosition(a); this.aponta(P, P.t, c.set(tx, ty, tz).sub(a)); }
    P.erro = P.pata.getWorldPosition(a).distanceTo(c.set(tx, ty, tz));
    // a pata: assentada, virada para onde pisou, inclinada por 'incl'
    eixo.copy(B.side); q2.setFromAxisAngle(Y, -pg).multiply(q0.setFromAxisAngle(Y, B.yawFix)).multiply(q1.setFromAxisAngle(eixo, -incl * G)).multiply(P.chata).premultiply(qs);
    P.pata.parent.getWorldQuaternion(qp).invert(); P.pata.quaternion.copy(qp.multiply(q2)); P.pata.updateWorldMatrix(false, true);
  }

  /** Volta o ombro para o lugar: a pose de descanso só repõe rotações. */
  solta() { for (const p of this.pernas) if (p.q0) p.q.position.copy(p.q0); }
}
