import * as THREE from 'three';
import { CIMA_DO_CORPO, LADOS, gira, ladoDoOsso } from './esqueleto.js';
import { curva } from './gesto.js';

// Passar por cima de tronco caído, raiz alta ou pedra baixa. Três jeitos, escolhidos pela altura e pela velocidade:
//  'corre'  mão apoiada e as duas pernas passando pelo lado livre, sem parar a corrida;
//  'anda'   mão e o pé do outro lado em cima do tronco, a outra perna passa no meio;
//  'pula'   tronco baixo na corrida: passada alta, sem mão.
// Tudo é medido no mundo: a mão fica presa num ponto da casca e cada pé tem o seu caminho. Fontes em docs/13-locomocao.md.
// s: metros no caminho, a partir de onde o corpo saiu; perto e longe: as duas beiras; topo: altura da casca.

const { Vector3: V, Quaternion: Q, MathUtils: U } = THREE, Y = new V(0, 1, 0);
const linha = (chaves) => curva(chaves.map(([t, ...v]) => [t, v]));

/** Tempos de cada jeito: mao = quando ela chega na casca (larga quando o braço acaba); pousa = quando o primeiro pé toca do outro lado (fração da duração). */
export const JEITOS = {
  corre: { mao: 0.24, pousa: 0.8 },
  anda: { mao: 0.2, pousa: 0.8 },
  pula: { mao: null, pousa: 0.76 },
};

/** Monta os caminhos. o = { modo, livre (1 = pernas pela esquerda), perto, longe, topo, chao0, chao1, fim, coxa0 (altura do quadril em pé), pes: {Left,Right: {s, x, y}} } */
export function planeja(o, tornozelo) {
  const { modo, perto: a, longe: b, topo: T, chao0: g0, chao1: g1, fim, livre: l } = o, m = (a + b) / 2, c = Math.min(T, g0 + 0.9), h = o.coxa0, P = {};
  const passa = l > 0 ? 'Left' : 'Right', fica = l > 0 ? 'Right' : 'Left', p0 = o.pes[passa], f0 = o.pes[fica], x = 0.1 * l, no = (g) => g + tornozelo;
  if (modo === 'anda') {
    // pé de cima: sobe, pisa no tronco, segura o corpo e desce por último
    P[passa] = linha([[0, p0.s, p0.x, p0.y, 0], [0.17, a - 0.3, 1.6 * x, g0 + 0.4, 10], [0.27, a - 0.06, 2.2 * x, T * 0.8 + g0 * 0.2 + 0.08, 20], [0.36, m - 0.04, 2.2 * x, T + tornozelo + 0.05, 8], [0.42, m, 2 * x, T + tornozelo, 0], [0.68, m, 2 * x, T + tornozelo, -8], [0.78, m + 0.04, 2 * x, T + tornozelo + 0.05, -34], [0.86, b - 0.04, 2.6 * x, T * 0.62 + g1 * 0.38 + 0.1, -40], [0.93, b + 0.24, 2 * x, T * 0.15 + g1 * 0.85 + 0.2, -28], [1, fim + 0.12, x, no(g1) + 0.12, -4]]);
    P[fica] = linha([[0, f0.s, f0.x, f0.y, 0], [0.12, Math.min(f0.s, a - 0.22), -x, no(g0), 0], [0.3, Math.min(f0.s, a - 0.22), -x, no(g0) + 0.07, -40], [0.44, a - 0.22, -0.6 * x, T * 0.62 + g0 * 0.38 + 0.06, -40], [0.56, m - 0.08, 0, T + 0.2, -12], [0.66, b + 0.2, 0, T + 0.02, 10], [0.8, fim - 0.08, -0.6 * x, no(g1), 4], [0.86, fim - 0.08, -0.6 * x, no(g1), 0], [1, fim - 0.08, -0.6 * x, no(g1) + 0.02, -12]]);
    o.quadril = linha([[0, 0, h, 0], [0.16, 0.02 * l, g0 + 0.85, 0.02], [0.36, 0.05 * l, Math.max(g0 + 0.98, T + 0.42), 0.0], [0.52, 0.05 * l, T + 0.54, 0], [0.68, 0.02 * l, T + 0.4, 0], [0.82, 0, g1 + 0.88, 0.0], [1, 0, g1 + 0.9, 0]]);
    o.tronco = linha([[0, 6, 0, 0, 4, 0, 0], [0.2, 34, -10 * l, 6 * l, 12, -4 * l, 0], [0.4, 50, -14 * l, 12 * l, 22, -6 * l, 4 * l], [0.56, 46, -8 * l, 12 * l, 18, 0, 4 * l], [0.72, 28, 6 * l, 6 * l, 8, 4 * l, 2 * l], [0.86, 18, 8 * l, 0, 8, 6 * l, 0], [1, 8, 0, 0, 4, 0, 0]]);
  } else if (modo === 'corre') {
    P[passa] = linha([[0, p0.s, p0.x, p0.y, -20], [0.16, a - 0.4, 1.4 * x, g0 + 0.42, -14], [0.32, a + 0.26, 2.6 * x, T + 0.12, 16], [0.46, m + 0.44, 3 * x, T + 0.12, 8], [0.62, b + 0.34, 2 * x, (T + g1) / 2 + 0.2, 4], [0.8, fim - 0.18, 0.9 * x, no(g1), 4], [0.88, fim - 0.16, 0.9 * x, no(g1), -6], [1, fim - 0.16, 0.9 * x, no(g1) + 0.05, -26]]);
    P[fica] = linha([[0, f0.s, f0.x, f0.y, 0], [0.14, Math.max(f0.s, a - 0.62), -0.8 * x, no(g0), 0], [0.25, Math.max(f0.s, a - 0.62), -0.8 * x, no(g0) + 0.09, -42], [0.4, a - 0.24, 0.8 * x, T * 0.75 + g0 * 0.25 + 0.14, -46], [0.54, m - 0.34, 2.2 * x, T + 0.17, -36], [0.68, b - 0.12, 1.6 * x, T + 0.14, -34], [0.77, b + 0.14, 0.9 * x, T * 0.62 + g1 * 0.38 + 0.08, -34], [0.86, fim - 0.12, -0.4 * x, g1 + 0.44, -30], [1, fim + 0.3, -0.8 * x, g1 + 0.3, 6]]);
    o.quadril = linha([[0, 0, h, 0], [0.16, 0.01 * l, g0 + 0.86, 0.02], [0.36, 0.09 * l, Math.max(g0 + 0.98, T + 0.4), 0], [0.5, 0.12 * l, Math.max(g0 + 1.0, T + 0.43), 0], [0.66, 0.07 * l, Math.max(g1 + 0.96, T + 0.24), -0.02], [0.84, 0.01 * l, g1 + 0.84, 0], [1, 0, g1 + 0.9, 0]]);
    o.tronco = linha([[0, 12, 0, 0, 8, 0, 0], [0.2, 32, -12 * l, -8 * l, 12, -8 * l, -6 * l], [0.38, 46, -20 * l, -20 * l, 20, -14 * l, -16 * l], [0.52, 42, -14 * l, -22 * l, 14, -10 * l, -20 * l], [0.68, 28, 4 * l, -10 * l, 4, 0, -10 * l], [0.86, 24, 6 * l, 0, 12, 4 * l, 0], [1, 14, 0, 0, 8, 0, 0]]);
  } else {
    P[passa] = linha([[0, p0.s, p0.x, p0.y, -20], [0.2, a - 0.3, x, g0 + 0.44, -8], [0.38, m, x, T + 0.2, 12], [0.58, b + 0.4, x, T * 0.7 + g1 * 0.3 + 0.12, 8], [0.76, fim - 0.18, 0.8 * x, no(g1), 6], [0.84, fim - 0.18, 0.8 * x, no(g1), 0], [1, fim - 0.18, 0.8 * x, no(g1) + 0.05, -28]]);
    P[fica] = linha([[0, f0.s, f0.x, f0.y, 0], [0.12, Math.max(f0.s, a - 0.72), -0.8 * x, no(g0), 0], [0.24, Math.max(f0.s, a - 0.72), -0.8 * x, no(g0) + 0.1, -44], [0.42, a - 0.34, -1.4 * x, T + 0.12, -60], [0.58, m + 0.02, -1.6 * x, T + 0.24, -44], [0.76, b + 0.36, -1.2 * x, g1 + 0.5, -40], [1, fim + 0.3, -0.8 * x, g1 + 0.3, 6]]);
    o.quadril = linha([[0, 0, h, 0], [0.16, 0, g0 + 0.86, 0], [0.42, 0, Math.max(g0, g1) + 1.06, 0], [0.76, 0, g1 + 0.9, 0], [0.86, 0, g1 + 0.84, 0], [1, 0, g1 + 0.9, 0]]);
    o.tronco = linha([[0, 12, 0, 0, 8, 0, 0], [0.2, 16, 10 * l, 0, 8, 6 * l, 0], [0.42, 24, 16 * l, 0, 6, 10 * l, 0], [0.76, 16, 4 * l, 0, 8, 4 * l, 0], [1, 14, 0, 0, 8, 0, 0]]);
  }
  o.pe = P; o.passa = passa; o.fica = fica;
  return o;
}

export class Salto {
  constructor(e) { this.e = e; this.peso = 0; }

  /** o: plano; t: 0 a 1; s: onde o corpo está no caminho (m); y: altura da raiz no mundo (m); cima: braço da arma, solto. dt em segundos. */
  aplica(o, t, dt, s, y) {
    const e = this.e, w = U.smootherstep(t * o.dura, 0, 0.14) * (1 - U.smootherstep(t, 0.86, 1)), antes = {};
    for (const n of CIMA_DO_CORPO) antes[n] = e.local[n].clone();
    const pos = e.posBacia.clone(), hq = e.local.Hips.clone();
    const [tx, ty, tz, hx, hy, hz] = o.tronco(t), [qx, qy, qs] = o.quadril(t), Dh = gira(hx, hy, hz), Dt = gira(tx, ty, tz);
    e.poe('Hips', Dh);
    e.local.Hips.copy(hq.slerp(e.local.Hips, w));
    e.posBacia.copy(pos.lerp(new V(qx, qy - y, qs).sub(e.desvioQuadril().applyQuaternion(Dh)), w));
    e.anda();
    for (const [n, k] of [['Spine', 0.34], ['Spine1', 0.67], ['Spine2', 1]]) { e.poe(n, Dh.clone().slerp(Dt, k)); e.limita(n); }
    // olha primeiro para onde vai pôr a mão, depois para onde vai cair
    const olha = gira(U.lerp(26, 10, U.smoothstep(t, 0.3, 0.7)), 0, tz * 0.3);
    e.poe('Neck', Dt.clone().slerp(olha, 0.55)); e.limita('Neck'); e.poe('Head', olha); e.limita('Head');
    const J = JEITOS[o.modo];
    for (const L of LADOS) {
      const l = ladoDoOsso(L), apoia = J.mao && l !== o.livre;
      const solto = [l * (0.34 + 0.08 * Math.sin(t * 6)), -0.16, 0.16 - 0.24 * Math.sin(Math.PI * t)]; // braço livre aberto, equilibrando
      if (!apoia) {
        e.poe(L + 'Shoulder', e.D.Spine2.clone());
        e.braco(L, e.P[L + 'Arm'].clone().add(new V(...solto)), new V(l * 0.4, -0.5, -0.8).normalize(), 40);
        e.poe(L + 'Hand', e.D[L + 'ForeArm'].clone()); e.limita(L + 'Hand');
        continue;
      }
      // mão que apoia: vai pelo ar, assenta na casca, empurra e larga
      const palma = new V(o.mao.x, o.mao.y - y, o.mao.s - s), ombro = e.P[L + 'Arm'].clone();
      const punho = palma.clone().add(new V(0, 0.115, -0.07)), alcance = (e.desvio[L + 'ForeArm'].length() + e.desvio[L + 'Hand'].length()) * 0.96;
      let longe = ombro.distanceTo(punho) - alcance;
      if (o.larga === undefined && t > J.mao + 0.04 && longe > 0.1 && palma.z < ombro.z) o.larga = t;
      const k = U.smootherstep(t, J.mao - 0.16, J.mao) * (o.larga === undefined ? 1 : 1 - U.smootherstep(t, o.larga, o.larga + 0.2));
      if (longe > 0 && k > 0) { // o corpo carrega o peso na mão: chega mais perto dela até o braço alcançar
        const puxa = punho.clone().sub(ombro).normalize().multiplyScalar(Math.min(longe, 0.13) * k * w);
        e.posBacia.add(puxa); e.anda(); ombro.add(puxa);
      }
      e.poe(L + 'Shoulder', e.D.Spine2.clone().multiply(gira(8 * k, -l * 10 * k, -l * 8 * k))); e.limita(L + 'Shoulder');
      // dedos para a frente e um pouco para fora, palma na casca: o punho fica acima e atrás dela
      const Dm = gira(-74, l * 30, 0).multiply(gira(0, -l * 82, 0));
      punho.y += 0.12 * Math.sin(Math.PI * U.clamp((t - J.mao + 0.16) / 0.16, 0, 1));
      const livre = ombro.clone().add(new V(...solto)), alvo = livre.lerp(punho, k);
      e.braco(L, alvo, new V(l * 0.7, -0.25, -0.65).normalize(), 40 + 35 * k);
      e.poe(L + 'Hand', e.D[L + 'ForeArm'].clone().slerp(Dm, k)); e.limita(L + 'Hand');
      this.falta = k > 0.95 ? e.P[L + 'Hand'].distanceTo(punho) : 0; // quanto a mão não alcançou (para o verificador)
      this.apoia = L; this.k = k;
    }
    for (const n of CIMA_DO_CORPO) e.local[n].copy(antes[n].slerp(e.local[n], w));
    e.anda();
    // pernas: cada tornozelo no seu caminho; o joelho aponta para a frente e abre para o lado livre
    this.pes = {};
    if (t * o.dura < 0.02 || !this.saiu) { this.saiu = {}; for (const L of LADOS) for (const n of ['UpLeg', 'Leg', 'Foot', 'ToeBase']) this.saiu[L + n] = o.saiu[L + n].clone(); }
    const sai = U.smootherstep(t * o.dura, 0, 0.13);
    for (const L of LADOS) {
      const l = ladoDoOsso(L), [ps, px, py, pi] = o.pe[L](t), onde = new V(px, py - y, ps - s), h = e.P[L + 'UpLeg'], d = h.distanceTo(onde), max = e.pernaToda * 0.985;
      if (d > max) onde.sub(h).multiplyScalar(max / d).add(h);
      // o eixo do joelho é sempre o lado do corpo, um pouco virado para a perna abrir: assim ele não troca de lado com o pé na altura do quadril
      const eixo = new V(1, 0, 0).applyQuaternion(gira(0, l * (l === o.livre ? 26 : 10) * U.clamp(1.25 - (h.y - onde.y) / 0.7, 0, 1), 0)), frente = eixo.cross(new V().copy(h).sub(onde).normalize());
      e.perna(L, onde, frente, gira(-pi, l * 7, 0), Math.max(0, -pi) * (py - tornozeloNoChao(o, t, e) < 0.1 ? 1 : 0.3));
      for (const n of ['UpLeg', 'Leg', 'Foot', 'ToeBase']) { e.limita(L + n); if (sai < 1) { e.local[L + n].copy(this.saiu[L + n].clone().slerp(e.local[L + n], sai)); e.anda([L + n]); } }
      this.pes[L] = { inclina: pi };
    }
  }
}
const tornozeloNoChao = (o, t, e) => (t < 0.45 ? o.chao0 : o.chao1) + e.tornozelo;
