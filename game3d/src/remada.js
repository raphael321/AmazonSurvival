import * as THREE from 'three';
import { LADOS, gira, ladoDoOsso } from './esqueleto.js';
import { CASCO, REMO, fundoDentro, meiaBoca } from './canoa-corpo.js';

// O corpo de quem usa a canoa: entrar, remar sentado, sair e empurrar pela ponta. A canoa manda (canoa.js): aqui as
// mãos seguram o remo de verdade e o tronco faz o trabalho. Metros, no espaço do casco (x esquerda, y cima, z proa).
// Remada de um lado só, como a de ribeirinho: a mão de cima empurra o punho, a de baixo puxa o cabo; o ombro do lado
// do remo vai à frente na entrada e volta com a puxada. Lado direito é o mesmo, espelhado.

const { Vector3: V, Quaternion: Q, Matrix4: Mat, MathUtils: U } = THREE, G = Math.PI / 180;
const suave = (a, b, v) => U.smoothstep(v, a, b), aprox = (dt, k) => 1 - Math.exp(-dt * k);
const B = CASCO.banco, ALTO = CASCO.assento + 0.032;

// Ciclo: 0,07 a pá entra · 0,30 meio da puxada · 0,52 sai · volta por fora, rente à água. [fase, topo xyz, ponta xyz, inclina, gira]
// z a partir do banco; topo = punho; ponta = fim da pá. gira negativo: ombro do lado do remo à frente
const CICLO = [
  [0.00, 0.17, 0.98, 0.43, 0.66, 0.06, 0.84, 21, -17],
  [0.08, 0.19, 1.02, 0.42, 0.62, -0.18, 0.70, 23, -17],
  [0.20, 0.21, 0.99, 0.39, 0.61, -0.34, 0.44, 20, -9],
  [0.33, 0.23, 0.94, 0.36, 0.62, -0.36, 0.12, 15, 2],
  [0.46, 0.25, 0.90, 0.29, 0.66, -0.22, -0.26, 10, 11],
  [0.55, 0.24, 0.87, 0.26, 0.78, 0.06, -0.34, 9, 12],
  [0.66, 0.20, 0.84, 0.31, 1.00, 0.26, -0.06, 11, 7],
  [0.80, 0.16, 0.86, 0.36, 0.98, 0.27, 0.36, 15, -4],
  [0.92, 0.16, 0.93, 0.41, 0.80, 0.20, 0.72, 19, -13],
];
/** Curva fechada e lisa pelas chaves (Hermite com tangente de vizinhos). */
function ciclo(f) {
  const n = CICLO.length; f = ((f % 1) + 1) % 1; let i = n - 1; for (let k = 0; k < n; k++) if (CICLO[k][0] <= f) i = k;
  const K = (j) => { const q = Math.floor(j / n), c = CICLO[((j % n) + n) % n]; return [c[0] + q, c]; }, [ta, a] = K(i - 1), [t0, p] = K(i), [t1, q] = K(i + 1), [tb, b] = K(i + 2), h = t1 - t0, s = (f - t0) / h, s2 = s * s, s3 = s2 * s;
  return p.map((v, j) => { if (!j) return 0; const m0 = (q[j] - a[j]) / (t1 - ta) * h, m1 = (b[j] - v) / (tb - t0) * h; return (2 * s3 - 3 * s2 + 1) * v + (s3 - 2 * s2 + s) * m0 + (3 * s2 - 2 * s3) * q[j] + (s3 - s2) * m1; }).slice(1);
}
/** Matriz do remo: punho em topo, pá para a ponta, face da pá para 'face'. */
function remoEm(topo, ponta, face, m = new Mat()) { const y = topo.clone().sub(ponta).normalize(), z = face.clone().addScaledVector(y, -face.dot(y)).normalize(); return m.makeBasis(new V().crossVectors(y, z), y, z).setPosition(topo); }
/** Remo largado dentro da canoa: punho junto do banco, pá apoiada no banco da frente. */
export const GUARDADO = remoEm(new V(-0.2, 0.345, B + 0.42), new V(-0.1, 0.36, B + 0.42 + REMO.comprido), new V(0, 1, 0));

export class Remada {
  constructor(e) { this.e = e; this.zera(); }
  zera() { this.w = null; this.emenda = null; this.ult = null; this.pega = 0; this.falta = { Left: 0, Right: 0 }; this.olha = 0; this.rola = 0; this.deb = 0; this.erro = {}; this.bracos = {}; }

  /** Punho e ponta do remo agora, no casco, e a postura do tronco: [topo, ponta, inclina, gira]. */
  remo(m) {
    const l = Math.sign(m.k) || 1, passa = 1 - m.k * m.k, c = ciclo(m.re ? 0.58 - m.fase : m.fase), f = 1 + 0.16 * m.forte;
    // na curva a pá trabalha mais longe do casco
    const abre = 0.05 * Math.min(1, Math.abs(m.curva || 0)) * Math.max(0, m.puxa);
    let topo = new V(c[0] * m.k, c[1] + 0.06 * passa, B + c[2] + 0.02 * passa), ponta = new V((c[3] + abre) * m.k, c[4] + 0.5 * passa, B + c[5] + 0.62 * passa);
    // descanso: atravessado nas coxas
    const r = U.smootherstep(m.rema, 0, 0.75), t0 = new V(-0.44 * l, 0.66, B + 0.34), p0 = new V(0.93 * l, 0.52, B + 0.40);
    topo = t0.lerp(topo, r); ponta = p0.lerp(ponta, r);
    return { topo, ponta, r, inclina: U.lerp(7, c[6] * f, r), gira: U.lerp(-3 * l, c[7] * f * m.k, r), l };
  }

  /** m: { u, lado, no(ponto do casco), vira(direção do casco), planta, h, rema, fase, k, ..., matriz, remo } */
  pose(dt, m) {
    const e = this.e, u = m.u, l0 = m.lado, senta = U.smootherstep(u, 0.62, 0.98), primeira = this.w === null;
    if (primeira) this.w = u >= 1 ? 1 : 0;
    this.w = U.clamp(this.w + (u >= 1 && !m.desce ? dt / 0.85 : -dt / 0.3), 0, 1);
    const R = this.remo(m), wR = U.smootherstep(this.w, 0.42, 1), wM = U.smootherstep(this.w, 0, 0.45);
    // mudou de sentido no meio da remada: a diferença some em um terço de segundo
    if (this.ult && this.ult.re !== m.re) this.emenda = { t: 0, topo: this.ult.topo.clone().sub(R.topo), ponta: this.ult.ponta.clone().sub(R.ponta), i: this.ult.inclina - R.inclina, g: this.ult.gira - R.gira };
    if (this.emenda) { const E = this.emenda, k = 1 - U.smootherstep((E.t += dt), 0, 0.36); if (k <= 0) this.emenda = null; else { R.topo.addScaledVector(E.topo, k); R.ponta.addScaledVector(E.ponta, k); R.inclina += E.i * k; R.gira += E.g * k; } }
    this.ult = { re: m.re, topo: R.topo.clone(), ponta: R.ponta.clone(), inclina: R.inclina, gira: R.gira };

    // ---- bacia e tronco ----
    const cima = m.vira(new V(0, 1, 0)), esq = m.vira(new V(1, 0, 0)), rola = Math.asin(U.clamp(esq.y, -1, 1)) / G, prc = m.vira(new V(0, 0, 1)), pitch = Math.asin(U.clamp(prc.y, -1, 1)) / G;
    this.rola += (rola - this.rola) * aprox(dt, 5);
    const passo = Math.sin(Math.PI * U.clamp((u - 0.05) / 0.75, 0, 1)), sent = m.no(new V(0, ALTO + 0.098, B - 0.03));
    // em pé ao lado, agacha com as mãos na borda, passa agachado por cima dela e senta
    const alto = m.h - 0.10 * passo - (m.h - Math.max(0.64, sent.y + 0.34) + 0.09 * U.smoothstep(0.88 - e.pernaToda, 0, 0.08)) * suave(0.1, 0.5, u), bacia = new V(0, alto, 0.02).lerp(sent, senta); bacia.x = U.lerp(-l0 * 0.02 * passo, sent.x, senta);
    const Dh = gira(U.lerp(30 * passo, -13, senta) - pitch * 0.6 * senta, U.lerp(-l0 * 10 * passo, R.gira * 0.30 * wR, senta), rola * 0.7 * senta);
    e.poe('Hips', Dh); e.posBacia.copy(bacia).sub(e.desvioQuadril().applyQuaternion(Dh)); e.anda();
    for (let i = 0; i < 6; i++) {
      const inc = U.lerp(2 + 50 * passo, U.lerp(12, R.inclina, wR), senta) + this.deb, g = U.lerp(-l0 * 8 * passo, R.gira * wR, senta), z = U.lerp(0, -this.rola * 0.35 - 3.5 * m.k * m.puxa, senta);
      const Dt = gira(inc, g, z);
      for (const [o, k] of [['Spine', 0.34], ['Spine1', 0.67], ['Spine2', 1]]) { e.poe(o, Dh.clone().slerp(Dt, k)); e.limita(o); }
      if (i === 5) break;
      const falta = Math.max(this.falta.Left, this.falta.Right); if (i === 0) this.deb = U.clamp(this.deb * Math.exp(-dt * 3) + falta * 60 * aprox(dt, 14), 0, senta > 0.6 ? 16 : 26); else break;
    }
    this.olha += (U.clamp((m.curva || 0) * -22, -28, 28) * senta - this.olha) * aprox(dt, 4);
    const olha = gira(U.lerp(18 * passo, 3, senta), this.olha + U.lerp(-l0 * 12 * passo, 0, senta), 0); e.poe('Neck', e.D.Spine2.clone().slerp(olha, 0.55)); e.limita('Neck'); e.poe('Head', olha); e.limita('Head');

    this.pernas(m, u, l0, senta);
    this.maos(dt, m, R, u, l0, wR, wM, senta, primeira);
  }

  /** Um pé por vez por cima da borda: primeiro o do lado da canoa. Sentado, calcanhares no fundo e joelhos para cima. */
  pernas(m, u, l0, senta) {
    const e = this.e, dentro = l0 > 0 ? 'Right' : 'Left';
    for (const L of LADOS) {
      const l = ladoDoOsso(L), z = B + 0.64 * (e.pernaToda / 0.86) - (l > 0 ? 0 : 0.05), pousa = m.no(new V(l * 0.125, fundoDentro(z / CASCO.meio) + e.tornozelo + 0.012, z)), meio = m.no(new V(l * 0.10 , fundoDentro(B / CASCO.meio) + e.tornozelo + 0.02, B + 0.27));
      const [a, b] = L === dentro ? [0.12, 0.5] : [0.42, 0.82], k = U.smootherstep(u, a, b), borda = m.no(new V(l0 * meiaBoca(B / CASCO.meio), CASCO.alto, B)).y + e.tornozelo + 0.1;
      const p = m.planta[L], alvo = meio.lerp(pousa, senta), onde = p.clone().lerp(alvo, k); onde.y = U.lerp(p.y, alvo.y, k) + Math.max(0, borda + 0.04 - Math.min(p.y, alvo.y) - Math.abs(p.y - alvo.y) * 0.5) * Math.sin(Math.PI * k) ** 0.8;
      const q = e.P[L + 'UpLeg'], max = e.pernaToda * 0.985, d = q.distanceTo(onde); if (d > max && (k > 0 || m.nada)) onde.sub(q).multiplyScalar(max / d).add(q);
      const frente = new V(l * U.lerp(0.12, 0.10, senta), 0.55 * senta, 1).normalize(), pe = gira(U.lerp(0, 12, senta) + 30 * Math.sin(Math.PI * k), l * 8, 0);
      e.perna(L, onde, frente, pe, 0);
      for (const n of ['UpLeg', 'Leg', 'Foot', 'ToeBase']) { const x = e.limita(L + n); if (x > (this.erro[L + n] || 0)) this.erro[L + n] = x; }
    }
  }

  maos(dt, m, R, u, l0, wR, wM, senta, primeira) {
    const e = this.e, vivo = remoEm(R.topo, R.ponta, new V(0, 0, 1)), _p = new V(), _q = new Q(), _s = new V(), p2 = new V(), q2 = new Q();
    const mat = GUARDADO.clone(); mat.decompose(_p, _q, _s); vivo.decompose(p2, q2, _s); _p.lerp(p2, wR); _p.y += 0.10 * Math.sin(Math.PI * wR); mat.compose(_p, _q.slerp(q2, wR), _s.set(1, 1, 1));
    // o remo no jogo: fora das mãos fica largado no casco
    const face = new V(), eixo = new V(), cabo = (s) => new V(0, -s, 0).applyMatrix4(mat); eixo.setFromMatrixColumn(mat, 1);
    const t = (m.k + 1) / 2, passa = 1 - m.k * m.k, pegaU = U.smootherstep(u, 0, 0.16);
    for (const L of LADOS) {
      const l = ladoDoOsso(L), baixo = l > 0 ? t : 1 - t, s = U.lerp(L === 'Left' ? 0.42 : 0.10, U.lerp(0.055, 0.62, U.smootherstep(baixo, 0, 1)), wR);
      const noCabo = m.no(cabo(s).add(new V(l * 0.07 * passa ** 2 * wR, 0, 0))), dir = m.vira(eixo.clone());
      // entrando e saindo: mãos nas duas bordas; a de fora só chega quando o corpo passa
      const zb = B + 0.20 + 0.10 * U.smootherstep(e.pernaToda, 0.80, 0.88), perto = l === l0 ? 0 : 1, passou = U.smootherstep(u, 0.3, 0.6), lado = perto ? U.lerp(l0, l, passou) : l;
      const naBorda = m.no(new V(lado * (meiaBoca(zb / CASCO.meio) - 0.01), CASCO.alto + 0.035 + 0.16 * (perto ? Math.sin(Math.PI * passou) : 0), zb + (perto ? 0.10 * (1 - passou) : 0)));
      const solto = e.P[L + 'Arm'].clone().add(new V(l * 0.08, -0.5, 0.12)), ponto = solto.lerp(naBorda, pegaU).lerp(noCabo, wM); ponto.y += 0.05 * Math.sin(Math.PI * wM);
      const d = m.vira(new V(0, 0, 1)).lerp(dir, wM).normalize();
      const longe = ponto.distanceTo(e.P[L + 'Arm']); e.poe(L + 'Shoulder', e.D.Spine2.clone().multiply(gira(0, -l * U.clamp((longe - 0.45) * 80, 0, 16), l * U.clamp((ponto.y - e.P[L + 'Arm'].y) * 40, 0, 14)))); e.limita(L + 'Shoulder');
      const emCima = l * m.k < 0 ? U.clamp(-l * m.k, 0, 1) * wR * R.r : 0; // no punho a palma apoia por cima; no cabo, o polegar aponta para o punho
      e.agarra(L, ponto, d, new V(l * U.lerp(0.75, 0.9, emCima), U.lerp(-0.9, -0.55, emCima), -0.25), null, 1);
      const r = e.pega[L]; if (r) this.falta[L] = r.p.clone().applyQuaternion(e.W[L + 'Hand']).add(e.P[L + 'Hand']).distanceTo(ponto) * Math.max(wM, perto ? 0 : pegaU * (1 - U.smootherstep(u, 0.72, 0.9))); // a palma chega à borda: o tronco desce o que faltar
    }
    // nenhuma junta do braço vira de estalo
    for (const L of LADOS) for (const n of ['Arm', 'ForeArm', 'Hand']) {
      const q = e.local[L + n], a = this.bracos[L + n], g = a && !primeira ? a.angleTo(q) : 0, max = 14 * dt; this.pico = Math.max(this.pico || 0, dt > 0 ? g / dt : 0);
      if (g > max && max > 0) { q.copy(a.clone().slerp(q, max / g)); e.anda([L + n]); } this.bracos[L + n] = q.clone();
    }
    e.anda();
    // o remo fica exatamente onde as mãos chegaram
    const fixo = wR * (1 - passa), onde = (L) => e.pega[L].p.clone().applyQuaternion(e.W[L + 'Hand']).add(e.P[L + 'Hand']);
    if (fixo > 0 && e.pega.Left && e.pega.Right && m.k) {
      const Lc = m.k > 0 ? 'Left' : 'Right', a = m.volta(onde(Lc === 'Left' ? 'Right' : 'Left')), b = m.volta(onde(Lc)), y = a.clone().sub(b).normalize(), topo = a.clone().addScaledVector(y, 0.055), novo = remoEm(topo, topo.clone().sub(y), new V(0, 0, 1));
      mat.decompose(_p, _q, _s); novo.decompose(p2, q2, _s); mat.compose(_p.lerp(p2, fixo), _q.slerp(q2, fixo), _s.set(1, 1, 1));
    }
    this.pega = Math.max(pegaU * (1 - wM) * 0.9, wM); this.topo = mat;
    if (m.remo) { m.remo.matrix.multiplyMatrices(m.matriz, mat); m.remo.matrixWorldNeedsUpdate = true; _p.set(0, -REMO.comprido + 0.2, 0).applyMatrix4(m.remo.matrix); m.pa(_p.x, _p.y, _p.z); }
  }

  /** Empurrar pela ponta: antes das pernas, a bacia desce e recua. k: 0 a 1. */
  abaixa(k) { const e = this.e; e.posBacia.y -= 0.19 * k; e.posBacia.z -= 0.17 * k; e.poe('Hips', e.D.Hips.clone().premultiply(gira(28 * k, 0, 0))); e.anda(); }
  empurra(dt, k, maos, esforco) {
    const e = this.e, Dh = e.D.Hips.clone(), Dt = gira(64 + 7 * Math.abs(esforco), 0, 0);
    ['Spine', 'Spine1', 'Spine2'].forEach((o, i) => { e.poe(o, e.D[o].clone().slerp(Dh.clone().slerp(Dt, (i + 1) / 3), k)); e.limita(o); });
    const olha = gira(14, 0, 0); e.poe('Neck', e.D.Neck.clone().slerp(e.D.Spine2.clone().slerp(olha, 0.6), k)); e.limita('Neck'); e.poe('Head', e.D.Head.clone().slerp(olha, k)); e.limita('Head');
    LADOS.forEach((L) => {
      const l = ladoDoOsso(L), antes = ['Arm', 'ForeArm', 'Hand'].map((n) => e.local[L + n].clone()), alvo = maos.reduce((a, b) => (b.x * l > a.x * l ? b : a));
      e.agarra(L, alvo, new V(-l, 0, 0.25).normalize(), new V(l * 0.8, 0.5, -0.5)); this.falta[L] = e.pega[L] ? e.pega[L].p.clone().applyQuaternion(e.W[L + 'Hand']).add(e.P[L + 'Hand']).distanceTo(alvo) : 0;
      ['Arm', 'ForeArm', 'Hand'].forEach((n, i) => { e.local[L + n].copy(antes[i].slerp(e.local[L + n], k)); e.anda([L + n]); });
    });
    this.pega = k * 0.62;
  }
}
