import * as THREE from 'three';
import { LADOS, gira, ladoDoOsso } from './esqueleto.js';

// Pessoa subindo por uma corda ou cipó encostado numa parede: mão sobre mão na corda, pés na pedra, corpo para trás.
// Cada mão e cada pé tem os seus pontos marcados na parede, contados pela fase do movimento, e não pelo tempo: uma mão
// fechada nunca corre na corda, um pé apoiado nunca corre na pedra, e descer é a mesma conta ao contrário.
// Mão e pé do outro lado trocam quase juntos (a mão um pouco antes); os outros dois seguram. Fontes em docs/13-locomocao.md.
// Metros. s = distância da parede para fora, a partir do prumo da corda; y = altura no mundo; x = para a esquerda do corpo.

const { Vector3: V, Quaternion: Q, MathUtils: U } = THREE, G = Math.PI / 180;
export const CICLO = 0.48; // quanto se sobe numa volta (as duas mãos e os dois pés)
export const DESCANSO = 0.45; // fase em que as quatro pontas estão firmes (e de novo meia volta depois)
const VEZ = { RightHand: 0.0, LeftFoot: 0.1, LeftHand: 0.5, RightFoot: 0.6 }, TROCA = { Hand: 0.34, Foot: 0.37 };
const MAO = 0.8, PE = -0.2, ABRE = 0.115, SOLA = [14, 36], DEDO = 40; // altura da pega nova e do apoio novo, a partir do quadril; meia distância entre os pés; pé e dedos (graus)
export const CORPO = 0.58; // do prumo da corda até o quadril

/** Altura do corpo para uma fase: sobe em dois impulsos por volta, quando as mãos estão firmes. */
export const altura = (f, L) => L * (f - 0.55 * Math.sin(4 * Math.PI * (f - 0.21)) / (4 * Math.PI));

/** Onde está uma ponta: n = número do apoio; ar = 0 firme, ou de 0 a 1 no caminho para o próximo. */
export function ponta(quem, fase) {
  const c = fase - VEZ[quem], n = Math.floor(c), u = c - n, t = TROCA[quem.replace(/Left|Right/, '')]; // troca primeiro e depois segura
  return u < t ? { n: n - 1, ar: u / t, u } : { n, ar: 0, u };
}

export class Pendura {
  constructor(e) { this.e = e; this.esc = e.pernaToda / 0.87; this.erro = {}; this.pega = 0; this.giro = 0; }

  /** Altura do apoio n, no mundo. base = altura(0) da subida; h = quadril acima da raiz. */
  alturaDe(quem, n, m) { return m.base + m.L * (n + VEZ[quem]) + m.h + (quem.endsWith('Hand') ? MAO : PE) * this.esc; }

  /** Punho fechado: ponto da corda. Pé: tornozelo e giro. */
  mao(quem, m) {
    const P = ponta(quem, m.fase), l = ladoDoOsso(quem), em = (n) => { const y = Math.min(this.alturaDe(quem, n, m), m.topo - 0.05); return new V(0, y, m.corda(y)); };
    const a = em(P.n); if (!P.ar) return { p: a, solta: 0, y: a.y };
    const b = em(P.n + 1), k = U.smootherstep(P.ar, 0.10, 0.92), arco = Math.sin(Math.PI * k);
    a.lerp(b, k); a.z += 0.055 * arco; a.x += l * 0.075 * arco;
    return { p: a, solta: Math.min(1, 3.2 * Math.min(P.ar, 1 - P.ar)), y: a.y };
  }
  pe(quem, m) {
    const e = this.e, P = ponta(quem, m.fase), l = ladoDoOsso(quem), x = l * ABRE * this.esc, t = e.tornozelo * 0.92;
    const corpo = m.base + altura(m.fase, m.L) + m.h, sola = (y) => U.lerp(SOLA[0], SOLA[1], U.smoothstep((corpo - y) / this.esc, 0.3, 0.72)); // quanto mais longe do quadril, mais a ponta do pé sobe
    const em = (n) => {
      const y = Math.max(this.alturaDe(quem, n, m), m.chao + 0.16), s = m.parede(y, x), g = sola(y) * G; // a sola gira em volta da bola do pé, que não sai do lugar; os dedos dobram contra a pedra
      return new V(x, y - e.bola * Math.sin(g) + t * Math.cos(g), s + 0.008 + e.bola * Math.cos(g) + t * Math.sin(g));
    };
    const a = em(P.n); const ga = sola(this.alturaDe(quem, P.n, m)); if (!P.ar) return { p: a, ar: 0, g: ga };
    const b = em(P.n + 1), k = U.smootherstep(P.ar, 0.06, 0.94), arco = Math.sin(Math.PI * k), g = U.lerp(ga, sola(this.alturaDe(quem, P.n + 1, m)), k);
    a.lerp(b, k); a.z += 0.07 * arco; a.x += l * 0.03 * arco;
    // bancada no caminho: o bico do pé passa por fora dela
    const c = Math.cos(g * G), q = Math.sin(g * G), ybola = a.y + e.bola * q - t * c; a.z = Math.max(a.z, Math.max(m.parede(ybola, x), m.parede(ybola + 0.06, x)) + 0.02 * arco + e.bola * c + t * q);
    return { p: a, ar: arco, g };
  }

  /** Punho e palma no limite da junta tiram a mão do lugar: cotovelo e ombro acertam o resto, e a pega volta para a corda. */
  encosta(L, alvo) {
    const e = this.e, arm = L + 'Arm', ante = L + 'ForeArm', mao = L + 'Hand', pega = () => e.pega[L].p.clone().applyQuaternion(e.W[mao]).add(e.P[mao]);
    const vira = (n, q) => { const pai = e.W[n].clone().multiply(e.local[n].clone().invert()); e.local[n].premultiply(pai.clone().invert().multiply(q).multiply(pai)); e.anda(); };
    for (let i = 0; i < 3; i++) {
      const o = e.P[arm].clone(), c = e.P[ante].clone(), a = o.clone().sub(c), b = pega().sub(c), la = a.length(), lb = b.length(), d = U.clamp(o.distanceTo(alvo), Math.abs(la - lb) + 0.02, (la + lb) * 0.997);
      if (pega().distanceTo(alvo) < 0.002) break;
      const tem = a.angleTo(b), quer = Math.acos(U.clamp((la * la + lb * lb - d * d) / (2 * la * lb), -1, 1)), eixo = new V().crossVectors(a, b); // abre ou fecha o cotovelo até a distância certa
      if (eixo.lengthSq() > 1e-8) vira(ante, new Q().setFromAxisAngle(eixo.normalize(), quer - tem));
      vira(arm, new Q().setFromUnitVectors(pega().sub(o).normalize(), alvo.clone().sub(o).normalize()));
    }
  }

  /** m: { fase, L, base, topo, chao, h, s0 (raiz fora do prumo), y0 (altura da raiz), corda(y), parede(y, x), vai (-1 a 1), k (0 no chão, 1 na corda), planta {Left, Right}: {p, D}, olha } */
  pose(dt, m) {
    const e = this.e, no = (q) => new V(q.x, q.y - m.y0, m.s0 - q.z), f = m.fase * 2 * Math.PI, lado = Math.sin(f + 0.35); // +1: peso na mão esquerda
    const solta = {}, M = {}; for (const L of LADOS) { M[L] = this.mao(L + 'Hand', m); solta[L] = M[L].solta; M[L].p = no(M[L].p); }
    const kc = U.smootherstep(m.k, 0, 0.62), sobra = this.esc;
    // bacia: balança para o lado que segura, um pouco sentada; o tronco puxa e solta a cada mão
    const puxa = Math.cos(4 * Math.PI * (m.fase - 0.21)), Dh = gira(0 - 2 * puxa, -5 * lado, 4 * lado), Dt = gira(-6 + 5 * puxa, 7 * lado, -3 * lado);
    const antes = Object.fromEntries(['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...LADOS.flatMap((L) => ['Shoulder', 'Arm', 'ForeArm', 'Hand'].map((n) => L + n))].map((n) => [n, e.local[n].clone()])), bacia0 = e.posBacia.clone();
    e.poe('Hips', Dh);
    e.posBacia.copy(new V(0.028 * lado * sobra, m.h + 0.012 * puxa, 0.02 * puxa)).sub(e.desvioQuadril().applyQuaternion(Dh)); e.anda();
    for (const [n, k] of [['Spine', 0.34], ['Spine1', 0.67], ['Spine2', 1]]) { e.poe(n, Dh.clone().slerp(Dt, k)); e.limita(n); }
    // olha para a mão que vai pegar; descendo, por cima do ombro, para onde o pé vai
    this.giro += ((m.vai < -0.1 ? -34 : 8 * lado) + U.clamp(m.olha || 0, -45, 45) * (Math.abs(m.vai) < 0.1 ? 1 : 0.2) - this.giro) * (1 - Math.exp(-dt * 6));
    this.cima = (this.cima ?? -14) + ((m.vai < -0.1 ? 24 : m.vai > 0.1 ? -30 : -12) - (this.cima ?? -14)) * (1 - Math.exp(-dt * 6));
    const olha = gira(this.cima, this.giro, 0); e.poe('Neck', e.D.Spine2.clone().slerp(olha, 0.5)); e.limita('Neck'); e.poe('Head', olha); e.limita('Head');
    const dir = (y) => new V(0, 0.12, m.corda(y) - m.corda(y + 0.12)).normalize();
    const ergue = {}; for (const L of LADOS) { const l = ladoDoOsso(L), a = (ergue[L] = U.clamp((M[L].p.y - e.P[L + 'Arm'].y) / 0.5, 0, 1)); e.poe(L + 'Shoulder', e.D.Spine2.clone().multiply(gira(0, l * 6, l * 16 * a))); e.limita(L + 'Shoulder'); } e.anda();
    // o corpo cede para onde o braço mais esticado e a perna mais esticada ainda alcançam
    const F = Object.fromEntries(LADOS.map((L) => { const q = this.pe(L + 'Foot', m); q.p = no(q.p); return [L, q]; })), cede = new V(), T = new V();
    for (let i = 0; i < 12; i++) {
      T.set(0, 0, 0);
      for (const L of LADOS) {
        const a = M[L].p.clone().sub(e.P[L + 'Arm']), fa = a.length() - (e.desvio[L + 'ForeArm'].length() + e.desvio[L + 'Hand'].length() + 0.055); if (fa > 0) T.addScaledVector(a.normalize(), fa);
        const b = F[L].p.clone().sub(e.P[L + 'UpLeg']), fb = b.length() - e.pernaToda * 0.965; if (fb > 0) T.addScaledVector(b.normalize(), fb);
      }
      if (T.lengthSq() < 1e-7) break; cede.add(T); if (cede.length() > 0.35) cede.setLength(0.35); e.posBacia.add(T.multiplyScalar(kc)); e.anda();
    }
    for (const L of LADOS) {
      const l = ladoDoOsso(L), alto = ergue[L], s = solta[L];
      e.agarra(L, M[L].p, dir(M[L].y), new V(l * (0.75 + 0.2 * alto), -0.75, -0.25).normalize(), null, 1);
      this.encosta(L, M[L].p);
      this.erro[L] = e.P[L + 'Hand'].clone().add(e.pega[L].p.clone().applyQuaternion(e.W[L + 'Hand'])).distanceTo(M[L].p) * (s ? 0 : 1);
    }
    this.solta = solta; this.pega = kc;
    // do chão para a corda e de volta: o que está acima da cintura vai pela junta; os braços chegam primeiro
    if (m.k < 1) {
      const alvo = e.posBacia.clone(), kb = U.smootherstep(m.k, 0.15, 0.85); e.posBacia.copy(bacia0).lerp(alvo, kb);
      for (const n in antes) { const k = n.startsWith('Right') ? U.smootherstep(m.k, 0, 0.42) : n.startsWith('Left') ? U.smootherstep(m.k, 0.14, 0.58) : kb; e.local[n].copy(antes[n].slerp(e.local[n], k)); }
      e.anda();
      this.solta = { Left: 1 - U.smootherstep(m.k, 0.4, 0.58), Right: 1 - U.smootherstep(m.k, 0.26, 0.42) };
    }
    for (const L of LADOS) {
      const l = ladoDoOsso(L), { p, ar, g: sobe } = F[L]; let D = gira(-sobe, l * 7, 0), dedo = DEDO * (1 - 0.5 * ar), k = 1, joelho = new V(l * 0.42, 0.25, 1);
      if (m.k < 1) { // sai do chão um pé de cada vez
        k = L === 'Left' ? U.smootherstep(m.k, 0.3, 0.68) : U.smootherstep(m.k, 0.6, 1); const g = m.planta[L], a = Math.sin(Math.PI * k);
        p.lerp(g.p, 1 - k); p.z -= 0.09 * a; p.y += 0.03 * a; D = g.D.clone().slerp(D, k); dedo *= k; joelho.lerp(new V(l * 0.12, 0, 1), 1 - k);
      }
      const h = e.P[L + 'UpLeg'], max = e.pernaToda * 0.992, d = h.distanceTo(p); this.erro[L + 'Foot'] = Math.max(0, d - max); if (d > max) p.sub(h).multiplyScalar(max / d).add(h);
      e.perna(L, p, joelho.normalize(), D, dedo);
      for (const n of ['UpLeg', 'Leg', 'Foot', 'ToeBase']) this.erro[n] = Math.max(this.erro[n] || 0, e.limita(L + n));
    }
  }
}
