import * as THREE from 'three';
import { CIMA_DO_CORPO, LADOS, gira, ladoDoOsso } from './esqueleto.js';
import { curva } from './gesto.js';
import { Pendura } from './pendura.js';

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
  corre: { mao: 0.27, pousa: 0.8 },
  anda: { mao: 0.2, pousa: 0.8 },
  pula: { mao: null, pousa: 0.76 },
  sobe: { mao: 0.2, pousa: 0.9 }, // as duas mãos na beira, pés na parede, corpo por cima dos braços e depois em pé
};

/** Monta os caminhos. o = { modo, livre (1 = pernas pela esquerda), perto, longe, topo, chao0, chao1, fim, coxa0 (altura do quadril em pé), pes: {Left,Right: {s, x, y}} } */
export function planeja(o, tornozelo, corpo) {
  const { modo, perto: a, longe: b, topo: T, chao0: g0, chao1: g1, fim, livre: l } = o, m = (a + b) / 2, c = Math.min(T, g0 + 0.9), h = o.coxa0, P = {};
  const passa = l > 0 ? 'Left' : 'Right', fica = l > 0 ? 'Right' : 'Left', p0 = o.pes[passa], f0 = o.pes[fica], x = 0.1 * l, no = (g) => g + tornozelo;
  if (modo === 'sobe') {
    const H = T - g0, baixo = U.clamp((1.6 - H) / 0.7, 0, 1), mao = o.maos.Left.s, pula = Math.max(0, T - 1.97 * h), par = a - 0.2, y1 = Math.max(g0 + 0.22, T - 1.32), y2 = Math.max(g0 + 0.3, T - 1.1), sP = Math.min(fim - 0.04, mao + 0.12), tP = perfilEm(o.perfil, sP), C = o.corda ? 1 : 0; // vindo da corda: peito na beira e joelho alto, porque os pés não têm chão
    // um pé empurra a parede, o outro sobe mais alto, passa o joelho e pisa em cima; o primeiro vem por último
    P[fica] = linha([[0, f0.s, f0.x, f0.y, 0], [0.13, f0.s, f0.x, f0.y, 0], [0.23, Math.min(f0.s + 0.05, par), -x, f0.y + 0.08 + pula, -30], [0.33, par, -x, y1, 28], [0.52, par, -x, y1 + 0.1 * C, 22], [0.62, a - 0.27, -1.2 * x, T - 0.62, -30], [0.73, a - 0.29, -1.7 * x, T - 0.2, -48], [0.83, a + 0.02, -1.3 * x, T + 0.2, -34], [0.92, fim - 0.06, -x, no(T), 0], [1, fim - 0.02, -x, no(T), 0]]);
    P[passa] = linha([[0, p0.s, p0.x, p0.y, 0], [0.15, p0.s, p0.x, p0.y, 0], [0.25, Math.min(p0.s + 0.05, par), x, p0.y + 0.1 + pula, -30], [0.31, par - 0.04, x, (y2 + g0 + pula) / 2 + 0.1, 0], [0.4, par, 1.2 * x, y2 + 0.14 * C, 30], [0.5, par, 1.5 * x, y2 + 0.24 * C, 18], [0.6, a - 0.26, 2.1 * x, T - 0.5, -20], [0.66, a - 0.2, 2.4 * x, T - 0.1, -16], [0.71, a - 0.08, 2.5 * x, T + 0.13, 0], [0.78, sP, 1.8 * x, tP + tornozelo, 0], [1, sP, 1.2 * x, tP + tornozelo, 0]]);
    o.quadril = linha([[0, 0, h, 0], [0.13, 0, h - 0.1 - 0.12 * Math.min(1, pula * 3), -0.02], [0.24, 0, Math.max(h - 0.02 - 0.1 * baixo, T - 0.97 * h), -0.02], [0.36, 0.01 * l, Math.max(h - 0.04 - 0.08 * baixo, T - 0.84), -0.08 * (1 - baixo) + 0.02 * C], [0.5, 0.03 * l, Math.max(h, T - 0.4 - 0.06 * C), -0.08 * (1 - baixo) + 0.03 * C], [0.6, 0.05 * l, Math.max(h, T + 0.1), -0.09], [0.7, 0.06 * l, T + 0.36, 0], [0.8, 0.04 * l, T + 0.62, 0], [1, 0, T + h - g0, 0]]);
    o.tronco = linha([[0, 4, 0, 0, 2, 0, 0], [0.13, 16, 0, 0, 10, 0, 0], [0.24, -4 + 42 * baixo, 0, 0, 12 * baixo, 0, 0], [0.36, 4 + 40 * baixo + 12 * C, 4 * l, 2 * l, 2 + 14 * baixo + 4 * C, 0, 0], [0.5, 28 + 18 * baixo + 16 * C, 6 * l, 4 * l, 12 + 8 * C, 2 * l, 2 * l], [0.6, 54, 4 * l, 6 * l, 26, 4 * l, 3 * l], [0.7, 58, -4 * l, 6 * l, 28, 0, 3 * l], [0.81, 38, -4 * l, 2 * l, 14, 0, 0], [0.92, 12, 0, 0, 4, 0, 0], [1, 3, 0, 0, 1, 0, 0]]);
  } else if (modo === 'anda') {
    // pé de cima: sobe, pisa no tronco, segura o corpo e desce por último
    P[passa] = linha([[0, p0.s, p0.x, p0.y, 0], [0.17, a - 0.3, 1.6 * x, g0 + 0.4, 10], [0.26, a - 0.34, 2.2 * x, T * 0.62 + g0 * 0.38 + 0.08, 12], [0.31, a - 0.18, 2.3 * x, T + tornozelo + 0.05, 24], [0.36, (a + m) / 2 - 0.06, 2.3 * x, T + tornozelo + 0.1, 16], [0.42, m, 2 * x, T + tornozelo, 0], [0.6, m, 2 * x, T + tornozelo, -8], [0.69, m + 0.16, 2.2 * x, T + tornozelo + 0.08, -24], [0.77, b - 0.06, 2.4 * x, T + tornozelo, -34], [0.85, b + 0.14, 2.2 * x, T * 0.6 + g1 * 0.4 + 0.14, -34], [0.92, b + 0.32, 1.8 * x, T * 0.12 + g1 * 0.88 + 0.2, -26], [1, fim + 0.12, x, no(g1) + 0.12, -4]]);
    P[fica] = linha([[0, f0.s, f0.x, f0.y, 0], [0.12, Math.min(f0.s, a - 0.22), -x, no(g0), 0], [0.3, Math.min(f0.s, a - 0.22), -x, no(g0) + 0.07, -40], [0.44, a - 0.22, -0.6 * x, T * 0.62 + g0 * 0.38 + 0.06, -40], [0.56, m - 0.08, 0, T + 0.2, -12], [0.66, b + 0.2, 0, T + 0.02, 10], [0.81, fim - 0.08, -0.6 * x, no(g1), 4], [0.86, fim - 0.08, -0.6 * x, no(g1), 0], [1, fim - 0.08, -0.6 * x, no(g1) + 0.02, -12]]);
    o.quadril = linha([[0, 0, h, 0], [0.15, 0.02 * l, g0 + 0.85, 0.02], [0.28, 0.05 * l, Math.max(g0 + 0.94, T + 0.28), 0.01], [0.37, 0.05 * l, Math.max(g0 + 0.96, T + 0.38), 0.0], [0.52, 0.05 * l, T + 0.5, 0], [0.67, 0.02 * l, T + 0.42, 0], [0.77, 0.01 * l, Math.max(g1 + 0.9, T + 0.22), 0], [0.88, 0, g1 + 0.86, 0.0], [1, 0, g1 + 0.9, 0]]);
    o.tronco = linha([[0, 6, 0, 0, 4, 0, 0], [0.2, 38, -10 * l, 8 * l, 4, -4 * l, 2 * l], [0.36, 58, -14 * l, 15 * l, 2, -6 * l, 7 * l], [0.54, 50, -8 * l, 13 * l, 10, 0, 5 * l], [0.72, 28, 6 * l, 6 * l, 8, 4 * l, 2 * l], [0.86, 18, 8 * l, 0, 8, 6 * l, 0], [1, 8, 0, 0, 4, 0, 0]]);
  } else if (modo === 'corre') {
    P[passa] = linha([[0, p0.s, p0.x, p0.y, -20], [0.13, a - 0.74, 1.3 * x, g0 + 0.34, -20], [0.21, a - 0.5, 1.8 * x, T * 0.45 + g0 * 0.55 + 0.12, -4], [0.28, a - 0.16, 2.4 * x, T + 0.15, 14], [0.35, a + 0.26, 2.8 * x, T + 0.13, 16], [0.46, m + 0.44, 3 * x, T + 0.12, 8], [0.62, b + 0.34, 2 * x, (T + g1) / 2 + 0.2, 4], [0.8, fim - 0.18, 0.9 * x, no(g1), 4], [0.88, fim - 0.16, 0.9 * x, no(g1), -6], [1, fim - 0.16, 0.9 * x, no(g1) + 0.05, -26]]);
    P[fica] = linha([[0, f0.s, f0.x, f0.y, 0], [0.15, Math.max(f0.s, a - 0.82), -0.8 * x, no(g0), 0], [0.27, Math.max(f0.s, a - 0.82), -0.8 * x, no(g0) + 0.09, -42], [0.4, a - 0.24, 0.8 * x, T * 0.75 + g0 * 0.25 + 0.14, -46], [0.54, m - 0.34, 2.2 * x, T + 0.17, -36], [0.68, b - 0.12, 1.6 * x, T + 0.14, -34], [0.77, b + 0.14, 0.9 * x, T * 0.62 + g1 * 0.38 + 0.08, -34], [0.86, fim - 0.12, -0.4 * x, g1 + 0.44, -30], [1, fim + 0.3, -0.8 * x, g1 + 0.3, 6]]);
    o.quadril = linha([[0, 0, h, 0], [0.11, 0.01 * l, g0 + 0.84, 0.02], [0.27, 0.07 * l, Math.max(g0 + 0.97, T + 0.33), 0], [0.36, 0.1 * l, Math.max(g0 + 0.98, T + 0.37), 0], [0.5, 0.12 * l, Math.max(g0 + 1.0, T + 0.43), 0], [0.66, 0.07 * l, Math.max(g1 + 0.96, T + 0.24), -0.02], [0.84, 0.01 * l, g1 + 0.84, 0], [1, 0, g1 + 0.9, 0]]);
    o.tronco = linha([[0, 12, 0, 0, 8, 0, 0], [0.18, 36, -12 * l, 6 * l, 2, -8 * l, 0], [0.34, 58, -20 * l, 14 * l, 4, -14 * l, -4 * l], [0.5, 46, -14 * l, 8 * l, 10, -10 * l, -8 * l], [0.68, 28, 4 * l, -10 * l, 4, 0, -10 * l], [0.86, 24, 6 * l, 0, 12, 4 * l, 0], [1, 14, 0, 0, 8, 0, 0]]);
  } else {
    P[passa] = linha([[0, p0.s, p0.x, p0.y, -20], [0.2, a - 0.42, x, g0 + 0.54, 0], [0.38, m, x, T + 0.2, 12], [0.58, b + 0.4, x, T * 0.7 + g1 * 0.3 + 0.12, 8], [0.76, fim - 0.18, 0.8 * x, no(g1), 6], [0.84, fim - 0.18, 0.8 * x, no(g1), 0], [1, fim - 0.18, 0.8 * x, no(g1) + 0.05, -28]]);
    P[fica] = linha([[0, f0.s, f0.x, f0.y, 0], [0.12, Math.max(f0.s, a - 0.72), -0.8 * x, no(g0), 0], [0.24, Math.max(f0.s, a - 0.72), -0.8 * x, no(g0) + 0.1, -44], [0.42, a - 0.34, -1.4 * x, T + 0.12, -60], [0.58, m + 0.02, -1.6 * x, T + 0.24, -44], [0.76, b + 0.36, -1.2 * x, g1 + 0.5, -40], [1, fim + 0.3, -0.8 * x, g1 + 0.3, 6]]);
    o.quadril = linha([[0, 0, h, 0], [0.16, 0, g0 + 0.86, 0], [0.42, 0, Math.max(g0, g1) + 1.06, 0], [0.76, 0, g1 + 0.9, 0], [0.86, 0, g1 + 0.84, 0], [1, 0, g1 + 0.9, 0]]);
    o.tronco = linha([[0, 12, 0, 0, 8, 0, 0], [0.2, 16, 10 * l, 0, 8, 6 * l, 0], [0.42, 24, 16 * l, 0, 6, 10 * l, 0], [0.76, 16, 4 * l, 0, 8, 4 * l, 0], [1, 14, 0, 0, 8, 0, 0]]);
  }
  o.passa = passa; o.fica = fica;
  o.pe = Object.fromEntries(LADOS.map((L) => [L, livra(o, P[L], corpo, ladoDoOsso(L), tornozelo)]));
  return o;
}

/** Confere o caminho de um pé: a sola passa por fora da casca e a coxa não dobra além do peito. O que falta entra aos poucos. */
function livra(o, f, corpo, l, tornozelo) {
  const N = 60, m = (o.perto + o.longe) / 2, meia = (o.longe - o.perto) / 2 + 0.03, g = Math.min(o.chao0, o.chao1), { coxa, canela, bola } = corpo;
  const casca = o.perfil ? (q) => perfilEm(o.perfil, q) : (q) => { const u = Math.abs((q - m) / meia); return u >= 1 ? -9 : o.topo - (o.topo - g) * (1 - Math.sqrt(1 - u ** 2.4)) * 0.8; };
  // pico largo e depois amaciado: a correção começa antes de precisar e nunca vira degrau
  const amacia = (v) => {
    const pico = v.map((_, i) => Math.max(...v.slice(Math.max(0, i - 4), i + 5))), media = (w) => w.map((_, i) => { let a = 0, n = 0; for (let k = -4; k <= 4; k++) if (w[i + k] !== undefined) { const p = 5 - Math.abs(k); a += w[i + k] * p; n += p; } return a / n; });
    return media(media(pico));
  };
  const em = (v) => (t) => { const x = U.clamp(t, 0, 1) * N, i = Math.min(N - 1, Math.floor(x)); return U.lerp(v[i], v[i + 1], x - i) * U.smoothstep(t, 0, 0.1) * (1 - U.smoothstep(t, 0.92, 1)); };
  const sobe = [], frente = [], atras = [];
  for (let i = 0; i <= N; i++) {
    const [s, , y, p] = f(i / N), c = Math.cos(p * U.DEG2RAD), n = Math.sin(p * U.DEG2RAD);
    let falta = 0, volta = 0;
    for (const [q, folga] of [[-0.05, 0.03], [0, 0.03], [bola * 0.5, 0.03], [bola, 0.03], [bola + 0.07, 0.02]]) falta = Math.max(falta, casca(s + q * c + tornozelo * n) + folga - (y + q * n - tornozelo * c));
    // ainda subindo, com a ponta do pé quase na lateral do tronco: recolhe o pé em vez de levantar
    if (s < o.perto && falta > 0) { const ponta = s + (bola + 0.07) * c + tornozelo * n; volta = ponta - (o.perto - 0.05); if (volta < falta * 1.6 && volta < 0.3) falta = 0; else volta = 0; }
    // subindo, abaixo da beira a matéria está na frente do pé, não embaixo (o tronco pode até estar no ar): ele só recua
    if (o.modo === 'sobe' && y - tornozelo < o.topo - 0.12) { const ponta = s + (bola + 0.07) * c + tornozelo * n; falta = 0; volta = i / N < 0.2 ? 0 : U.clamp(ponta - (o.perto + 0.02), 0, 0.4); }
    sobe.push(falta); atras.push(volta);
  }
  const alto = em(amacia(sobe)), recua = em(amacia(atras));
  for (let i = 0; i <= N; i++) {
    const t = i / N, [s, x, y] = f(t), [hx, hy, hs] = o.quadril(t), dy = y + alto(t) - hy, dx = x - hx - l * corpo.meia, z0 = s - recua(t) - o.corpoEm(t) - hs;
    const cabe = (z) => { const r = Math.hypot(dx, dy, z), A = Math.acos(U.clamp((coxa ** 2 + r * r - canela ** 2) / (2 * coxa * r), -1, 1)); return Math.atan2(z, -dy) + A < 1.86; };
    let b = 0;
    if (z0 > -0.05 && y + alto(t) > o.topo && !cabe(z0)) { let a = 0; b = 0.45; for (let k = 0; k < 8; k++) { const c = (a + b) / 2; if (cabe(z0 + c)) b = c; else a = c; } }
    frente.push(b);
  }
  const vai = em(amacia(frente));
  return (t) => { const [s, x, y, p] = f(t); return [s + vai(t) - recua(t), x, y + alto(t), p]; };
}

function perfilEm(p, s) { let i = 0; while (i < p.length - 2 && p[i + 1][0] < s) i++; const [a, h] = p[i], [b, k] = p[i + 1]; return U.lerp(h, k, U.clamp((s - a) / (b - a), 0, 1)); }

export class Salto {
  constructor(e) { this.e = e; this.peso = 0; }

  /** Subindo: as duas mãos agarram a beira, puxam, e com os cotovelos para cima empurram o corpo até o quadril passar. */
  maosNaBeira(o, t, s, y, dt) {
    const e = this.e, vira = U.smootherstep(t, 0.42, 0.6);
    this.falta = 0;
    const M = {}; for (const L of LADOS) {
      const l = ladoDoOsso(L), m = o.maos[L], sai = l === o.livre ? 0.62 : 0.66, larga = 1 - U.smootherstep(t, sai, sai + 0.16);
      const q = (M[L] = { l, k: U.smootherstep(t, 0.02, 0.24) * larga, larga, punho: new V(m.x, m.y - y + U.lerp(0.045, 0.115, vira), m.s - s - 0.09) }), d = o.maoDe?.[L];
      if (d) { // vem da corda: uma mão de cada vez, por fora e por cima da beirada; a outra segura
        const k = U.smootherstep(t, d.t, d.t + 0.12), arco = Math.sin(Math.PI * k), de = new V(d.x, d.y - 0.03 - y, d.s - 0.08 - s); q.k = k * larga; q.pega = 1 - U.smoothstep(k, 0, 0.25);
        q.punho = new V(U.lerp(de.x, q.punho.x, U.smoothstep(k, 0.05, 0.75)), U.lerp(de.y, q.punho.y, U.smoothstep(k, 0, 0.7)) + 0.09 * arco, U.lerp(de.z, q.punho.z, U.smoothstep(k, 0.35, 1)) - 0.05 * arco);
      } else q.punho.y += 0.1 * Math.sin(Math.PI * U.clamp((t - 0.02) / 0.22, 0, 1));
    }
    this.garra = o.maoDe ? { Left: M.Left.pega, Right: M.Right.pega } : null;
    // o braço não chega: o corpo vai até ele, porque o peso está na mão
    const puxa = new V(); let quem = 0;
    for (const L of LADOS) {
      const de = M[L].punho.clone().sub(e.P[L + 'Arm']), longe = de.length() - (e.desvio[L + 'ForeArm'].length() + e.desvio[L + 'Hand'].length()) * 0.95;
      if (longe > quem) { quem = longe; puxa.copy(de).normalize(); }
    }
    e.posBacia.addScaledVector(puxa, Math.min(quem, 0.16) * U.smootherstep(t, 0.12, 0.24) * (1 - U.smootherstep(t, 0.58, 0.74))); e.anda();
    for (const L of LADOS) {
      const { l, k, larga, punho } = M[L], kb = o.maoDe ? larga : k;
      e.poe(L + 'Shoulder', e.D.Spine2.clone().multiply(gira(0, 0, l * 14 * kb * (1 - vira)))); e.limita(L + 'Shoulder');
      const solto = e.P[L + 'Arm'].clone().add(new V(l * 0.16, -0.46, 0.12));
      const alvo = solto.lerp(punho, kb);
      const C = o.maoDe, preso = C ? 1 - U.smootherstep(U.smootherstep(t, C[L].t, C[L].t + 0.12), 0, 0.5) : 0, outro = e.dobra[L];
      if (C) { if (this.dobraC?.de !== o) this.dobraC = { de: o }; e.dobra[L] = this.dobraC[L]; }
      e.braco(L, alvo, (C ? new V(l * 0.8, U.lerp(-0.6, -0.05, vira), U.lerp(-0.2, -0.6, vira)) : new V(l * 0.55, U.lerp(-0.8, 0.35, vira), U.lerp(-0.2, -0.75, vira))).normalize(), 60 * k);
      e.poe(L + 'Hand', e.D[L + 'ForeArm'].clone().slerp(gira(-80, l * 12, 0).multiply(gira(0, -l * 82, 0)), k)); e.limita(L + 'Hand');
      if (C) { // enquanto não sai da corda, é a mesma pega de quem está pendurado
        this.dobraC[L] = e.dobra[L]; e.dobra[L] = outro;
        if (preso > 0) {
          const nomes = ['Arm', 'ForeArm', 'Hand'].map((n) => L + n), palma = nomes.map((n) => e.local[n].clone()), d = C[L], pega = new V(d.x, d.y - y, d.s - s);
          e.agarra(L, pega, d.dir, new V(l * 0.85, -0.75, -0.25).normalize(), null, 1); Pendura.prototype.encosta.call(this, L, pega);
          nomes.forEach((n, i) => e.local[n].copy(palma[i].slerp(e.local[n], preso))); e.anda(nomes);
        }
      }
      // nenhuma junta do braço vira de estalo: no máximo 1500 graus por segundo
      if (this.bracos?.de !== o) this.bracos = { de: o };
      for (const n of ['Arm', 'ForeArm', 'Hand']) {
        const q = e.local[L + n], a = this.bracos[L + n], g = a ? a.angleTo(q) : 0, max = 26 * dt;
        if (g > max && max > 0) { q.copy(a.clone().slerp(q, max / g)); e.anda([L + n]); }
        this.bracos[L + n] = q.clone();
      }
      e.anda(['Arm', 'ForeArm', 'Hand'].map((n) => L + n));
      if (k > 0.99) this.falta = Math.max(this.falta, e.P[L + 'Hand'].distanceTo(punho));
    }
    this.k = U.smootherstep(t, 0.02, 0.24) * (1 - U.smootherstep(t, 0.62, 0.82)); this.apoia = 'Left'; this.solta = U.smootherstep(t, 0, 0.32) * (1 - U.smootherstep(t, 0.66, 0.95));
  }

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
    const olha = gira(o.modo === 'sobe' ? U.lerp(-24, 14, U.smoothstep(t, 0.3, 0.6)) : U.lerp(26, 10, U.smoothstep(t, 0.3, 0.7)), 0, tz * 0.3);
    e.poe('Neck', Dt.clone().slerp(olha, 0.55)); e.limita('Neck'); e.poe('Head', olha); e.limita('Head');
    const J = JEITOS[o.modo];
    if (o.modo === 'sobe') this.maosNaBeira(o, t, s, y, dt);
    else for (const L of LADOS) {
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
      if (o.larga === undefined && t > J.mao + 0.02 && longe > 0.03 && palma.z < ombro.z) o.larga = t;
      const k = U.smootherstep(t, J.mao - 0.2, J.mao) * (o.larga === undefined ? 1 : 1 - U.smootherstep(t, o.larga, o.larga + 0.2));
      if (longe > 0 && k > 0) { // o corpo carrega o peso na mão: chega mais perto dela até o braço alcançar
        const puxa = punho.clone().sub(ombro).normalize().multiplyScalar(Math.min(longe, 0.14) * k * w);
        e.posBacia.add(puxa); e.anda(); ombro.add(puxa);
      }
      e.poe(L + 'Shoulder', e.D.Spine2.clone().multiply(gira(8 * k, -l * 10 * k, -l * 8 * k))); e.limita(L + 'Shoulder');
      // dedos para a frente e um pouco para fora, palma na casca: o punho fica acima e atrás dela
      const Dm = gira(-74, l * 30, 0).multiply(gira(0, -l * 82, 0));
      punho.y += 0.12 * Math.sin(Math.PI * U.clamp((t - J.mao + 0.2) / 0.2, 0, 1));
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
      const l = ladoDoOsso(L), [ps, px, py, pi] = o.pe[L](t), onde = new V(px, py - y, ps - s), h = e.P[L + 'UpLeg'], max = e.pernaToda * 0.985;
      const d = h.distanceTo(onde);
      if (d > max) onde.sub(h).multiplyScalar(max / d).add(h);
      // o eixo do joelho é sempre o lado do corpo, um pouco virado para a perna abrir: assim ele não troca de lado com o pé na altura do quadril
      // (na parede os joelhos abrem para os lados, senão entram nela)
      const abre = o.modo === 'sobe' ? 52 * U.smoothstep(t, 0.2, 0.32) * (1 - U.smoothstep(t, 0.7, 0.88)) : (l === o.livre ? 26 : 10) * U.clamp(1.25 - (h.y - onde.y) / 0.7, 0, 1);
      const eixo = new V(1, 0, 0).applyQuaternion(gira(0, l * abre, 0)), frente = eixo.cross(new V().copy(h).sub(onde).normalize());
      e.perna(L, onde, frente, gira(-pi, l * 7, 0), Math.max(0, -pi) * (py - tornozeloNoChao(o, t, e) < 0.1 ? 1 : 0.3));
      for (const n of ['UpLeg', 'Leg', 'Foot', 'ToeBase']) { e.limita(L + n); if (sai < 1) { e.local[L + n].copy(this.saiu[L + n].clone().slerp(e.local[L + n], sai)); e.anda([L + n]); } }
      this.pes[L] = { inclina: pi };
    }
  }
}
const tornozeloNoChao = (o, t, e) => (t < 0.45 ? o.chao0 : o.chao1) + e.tornozelo;
