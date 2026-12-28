import * as THREE from 'three';
import { LADOS, OSSOS, gira, ladoDoOsso } from './esqueleto.js';

// Nado feito em cima do esqueleto, medido a partir da linha d'água. Três jeitos que se misturam pela velocidade:
// boiando (tronco em pé, pernas em batedeira, mãos remando rente à superfície), peito com a cabeça de fora e,
// com pressa, crawl. Mãos por IK de dois ossos; medidas em metros, no espaço do corpo (x esquerda, y cima, z frente).
// Fontes e números em docs/13-locomocao.md.

const { Vector3: V, Quaternion: Q, MathUtils: U } = THREE, TAU = 2 * Math.PI, sin = Math.sin, cos = Math.cos;
const aprox = (dt, vel) => 1 - Math.exp(-dt * vel), frac = (x) => ((x % 1) + 1) % 1;

/** Curva fechada que passa por todas as chaves [fase, ...valores], sem quina e sem passar do ponto. */
function volta(chaves) {
  const n = chaves.length, t = (i) => chaves[((i % n) + n) % n][0] + Math.floor(i / n), v = (i, k) => chaves[((i % n) + n) % n][k];
  const incl = (i, k) => {
    const a = (v(i, k) - v(i - 1, k)) / (t(i) - t(i - 1)), b = (v(i + 1, k) - v(i, k)) / (t(i + 1) - t(i));
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  return (u) => {
    u = frac(u);
    let i = n - 1;
    while (i >= 0 && chaves[i][0] > u) i--;
    const d = t(i + 1) - t(i), s = (u - t(i)) / d, r = [];
    for (let k = 1; k < chaves[0].length; k++) {
      const a = v(i, k), b = v(i + 1, k), s2 = s * s, s3 = s2 * s;
      r.push(a * (2 * s3 - 3 * s2 + 1) + b * (3 * s2 - 2 * s3) + d * (incl(i, k) * (s3 - 2 * s2 + s) + incl(i + 1, k) * (s3 - s2)));
    }
    return r;
  };
}

// mão em relação ao ombro: [fase, para fora, para cima, para a frente]
const MAO_PEITO = volta([[0, -0.1, -0.05, 0.53], [0.13, 0.17, -0.1, 0.46], [0.27, 0.27, -0.24, 0.24], [0.38, 0.02, -0.29, 0.14], [0.47, -0.1, -0.19, 0.2], [0.63, -0.1, -0.06, 0.5]]);
const MAO_CRAWL = volta([[0, -0.02, 0.0, 0.52], [0.14, 0.0, -0.15, 0.48], [0.3, 0.03, -0.42, 0.2], [0.45, -0.02, -0.45, -0.1], [0.56, 0.07, -0.24, -0.36], [0.65, 0.16, 0.02, -0.3], [0.77, 0.28, 0.2, 0.03], [0.89, 0.13, 0.17, 0.36]]);
// perna do peito em relação à bacia: [fase, coxa, joelho, abertura, pé] (coxa negativa = para a frente; pé positivo = em ponta)
const PERNA_PEITO = volta([[0, 4, 6, 3, 36], [0.36, 2, 14, 4, 30], [0.53, -40, 116, 20, -16], [0.61, -24, 74, 32, -22], [0.71, 0, 16, 24, 12], [0.81, 5, 6, 5, 38]]);
// tronco do peito: [fase, bacia, peito, fundura da bacia]
const CORPO_PEITO = volta([[0, 76, 58, 0.2], [0.2, 72, 53, 0.22], [0.4, 62, 40, 0.28], [0.6, 74, 56, 0.23], [0.72, 78, 60, 0.19]]);

export class Nado {
  constructor(e) {
    this.e = e;
    this.fase = 0; this.t = 0; this.anda = 0; this.rapido = 0;
  }

  braco(L, alvo, polo, prona, punho) {
    this.e.braco(L, alvo, polo, prona);
    this.e.poe(L + 'Hand', this.e.D[L + 'ForeArm'].clone().multiply(gira(punho))); this.e.limita(L + 'Hand');
  }

  /** Põe a pose de nado no esqueleto. sup: altura da superfície no espaço do corpo; v: m/s; pressa: crawl. */
  pose(dt, sup, v, pressa) {
    const e = this.e;
    this.anda += (U.smoothstep(v, 0.12, 0.55) - this.anda) * aprox(dt, 3.5);
    this.rapido += ((pressa && v > 0.6 ? 1 : 0) - this.rapido) * aprox(dt, 3);
    const wc = this.anda * this.rapido, wp = this.anda * (1 - this.rapido), wb = 1 - this.anda;
    this.t += dt;
    this.fase = frac(this.fase + dt * (0.52 * wb + (0.36 + 0.2 * Math.min(v, 1.3)) * wp + (0.42 + 0.22 * Math.min(v, 2)) * wc));
    const u = this.fase, mix = (b, p, c) => b * wb + p * wp + c * wc;
    const [pb, pp, pf] = CORPO_PEITO(u), rola = -cos(TAU * (u - 0.3)) * wc; // ombro da mão que puxa afunda
    const ondula = 0.012 * sin(this.t * 2.1) + 0.008 * sin(this.t * 3.4 + 1);
    const bacia = mix(16 + 2 * sin(this.t * 1.7), pb, 74), peito = mix(8 + 2 * sin(this.t * 1.7 + 0.6), pp, 60);
    e.posBacia.set(0, sup - mix(0.55, pf, 0.15) + ondula, mix(0, -0.12, -0.12)).sub(e.desvioQuadril().applyQuaternion(gira(bacia)));
    const D = (x, z) => gira(0, 0, z).multiply(gira(x));
    const qb = D(bacia, 20 * rola), qp = D(peito, 32 * rola);
    e.poe('Hips', qb);
    for (const [n, k] of [['Spine', 0.34], ['Spine1', 0.67], ['Spine2', 1]]) e.poe(n, qb.clone().slerp(qp, k));
    const olha = D(mix(2, 14 + 0.25 * (pp - 50), 16), 7 * rola); // a cabeça fica no horizonte
    e.poe('Neck', qp.clone().slerp(olha, 0.55)); e.limita('Neck');
    e.poe('Head', olha); e.limita('Head');
    for (const L of LADOS) {
      const l = ladoDoOsso(L), uc = u + (l > 0 ? 0 : 0.5), [xp, yp, zp] = MAO_PEITO(u), [xc, yc, zc] = MAO_CRAWL(uc), r = TAU * this.t * 0.75 + (l > 0 ? 0 : 0.5);
      const estica = Math.max(0, mix(0, zp - 0.3, zc - 0.25)) * 30; // o ombro acompanha a mão que vai longe
      e.poe(L + 'Shoulder', e.D.Spine2.clone().multiply(gira(0, 0, l * estica)));
      const x = mix(0.17 + 0.15 * sin(r), xp, xc), y = mix(-0.2 + 0.03 * cos(2 * r), yp, yc), z = mix(0.3 + 0.05 * cos(r), zp, zc);
      const fora = U.smoothstep(frac(uc), 0.58, 0.7) * (1 - U.smoothstep(frac(uc), 0.9, 1)); // mão do crawl por cima da água: cotovelo alto
      const polo = new V(l * mix(1, 1, 0.55), mix(-0.55, -0.3, 0.35 + 0.65 * fora), mix(-0.4, -0.3, -0.25)).normalize();
      this.braco(L, e.P[L + 'Arm'].clone().add(new V(l * x, y, z)), polo, mix(55 + 25 * cos(r), 62, 58 - 25 * fora), mix(-4, 0, 6));
      // pernas
      const f = TAU * (this.t * 0.95 + (l > 0 ? 0 : 0.5)), b6 = TAU * 3 * uc, [cx, jo, ab, pe] = PERNA_PEITO(u);
      e.poe(L + 'UpLeg', e.D.Hips.clone().multiply(gira(mix(-58 + 12 * sin(f), cx, 1 + 9 * sin(b6)), 0, l * mix(26 + 9 * cos(f), ab, 2))));
      e.poe(L + 'Leg', e.D[L + 'UpLeg'].clone().multiply(gira(mix(72 + 28 * sin(f - 1.1), jo, 14 + 11 * sin(b6 - 1.2)))));
      e.poe(L + 'Foot', e.D[L + 'Leg'].clone().multiply(gira(mix(8 + 18 * sin(f - 2), pe, 34 + 7 * sin(b6 - 1.9)), l * mix(10, 8, 0), 0)));
      e.poe(L + 'ToeBase', e.D[L + 'Foot'].clone().multiply(gira(6)));
      for (const n of ['UpLeg', 'Leg', 'Foot', 'ToeBase']) e.limita(L + n);
    }
  }

  /** Mistura a pose que está no esqueleto com a do nado. w: 0 = a de antes, 1 = nadando. */
  mistura(w, dt, sup, v, pressa) {
    const e = this.e, antes = (this.antes ||= Object.fromEntries(OSSOS.map((n) => [n, new Q()]))), pos = (this.pos ||= new V());
    for (const n of OSSOS) antes[n].copy(e.local[n]);
    pos.copy(e.posBacia);
    this.pose(dt, sup, v, pressa);
    for (const n of OSSOS) e.local[n].copy(antes[n].slerp(e.local[n], w));
    e.posBacia.lerpVectors(pos, e.posBacia, w);
    e.anda();
  }

  /** Andando com água da coxa ao peito: mãos rentes à superfície, afastadas, ajudando no equilíbrio. */
  vadeia(w, sup, fase, dt) {
    const e = this.e, antes = {};
    this.t += dt;
    for (const L of LADOS) {
      const l = ladoDoOsso(L), o = e.P[L + 'Arm'], rema = sin(TAU * (fase + (l > 0 ? 0.5 : 0)));
      for (const n of ['Arm', 'ForeArm', 'Hand']) antes[L + n] = e.local[L + n].clone();
      const y = U.clamp(sup + 0.09 + 0.02 * sin(this.t * 2 + l) - o.y, -0.42, -0.1);
      this.braco(L, o.clone().add(new V(l * 0.27, y, 0.2 + 0.09 * rema)), new V(l, -0.7, -0.6).normalize(), 60, -8);
      for (const n of ['Arm', 'ForeArm', 'Hand']) { e.local[L + n].copy(antes[L + n].slerp(e.local[L + n], w)); e.anda([L + n]); }
    }
  }
}
