import * as THREE from 'three';
import { LADOS, OSSOS, PAI, angulos, gira, ladoDoOsso } from './esqueleto.js';
import { CAMPOS, GUARDAS } from './golpes.js';

// Toca os quadros de golpes.js no esqueleto: bacia, tronco, cabeça, as duas mãos no cabo e o lugar de cada pé.
// A pose vira uma lista de números, então um golpe sempre sai de onde o anterior estava, sem salto.

const { Vector3: V, Quaternion: Q, MathUtils: U } = THREE;
const N = Object.values(CAMPOS).reduce((a, b) => a + b, 0), ONDE = {};
{ let i = 0; for (const [k, n] of Object.entries(CAMPOS)) { ONDE[k] = i; i += n; } }
const _e = new THREE.Euler();
const BOCA = [-0.01, 0.03, 0.13]; // da junta da cabeça, no espaço dela (m)
// a mão direita no cabo da arma guardada nas costas: braço erguido, cotovelo à frente e para fora, antebraço caído para trás
const NAS_COSTAS = { Shoulder: gira(0, 0, -14), Arm: gira(-142, 0, 0).multiply(gira(0, 0, -16)), ForeArm: -132, Hand: 0 }; // cotovelo e punho: só a dobra, em graus
const lista = (q, base) => { const v = base ? base.slice() : new Array(N).fill(0); for (const k in CAMPOS) if (q[k]) q[k].forEach((x, i) => (v[ONDE[k] + i] = x)); return v; };

/** Curva por todas as poses, sem quina e sem passar do ponto. quadros: [[t, números]] */
export function curva(quadros) {
  const n = quadros.length, T = (i) => quadros[i][0], P = (i) => quadros[i][1];
  const incl = quadros.map((_, i) => P(0).map((_, k) => {
    if (i === 0 || i === n - 1) return 0;
    const a = (P(i)[k] - P(i - 1)[k]) / (T(i) - T(i - 1)), b = (P(i + 1)[k] - P(i)[k]) / (T(i + 1) - T(i));
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }));
  return (t) => {
    if (t <= T(0)) return P(0);
    if (t >= T(n - 1)) return P(n - 1);
    let i = 0; while (T(i + 1) < t) i++;
    const d = T(i + 1) - T(i), s = (t - T(i)) / d, s2 = s * s, s3 = s2 * s, a = P(i), b = P(i + 1), ia = incl[i], ib = incl[i + 1];
    return a.map((x, k) => x * (2 * s3 - 3 * s2 + 1) + b[k] * (3 * s2 - 2 * s3) + d * (ia[k] * (s3 - 2 * s2 + s) + ib[k] * (s3 - s2)));
  };
}

export class Gesto {
  constructor(e) {
    this.e = e;
    this.peso = 0; this.entra = 0; this.arma = null; this.vec = lista(GUARDAS.facao); this.t = 0; this.sobra = 0;
    this.antes = Object.fromEntries(OSSOS.map((n) => [n, new Q()]));
    this.mira = new V(0, 0, 1);
  }

  /** ataque: { t, golpe, bateu } do Player, ou null. anda: 0 parado, 1 em marcha. */
  avanca(dt, ataque, arma, anda) {
    this.t += dt; this.dt = dt;
    const base = lista(GUARDAS[arma] || GUARDAS.facao);
    if (arma !== this.arma) { this.arma = arma; if (this.peso < 0.05) this.vec = base; this.sobra = Math.min(this.sobra, 0.1); this.curva = null; }
    if (ataque && ataque.golpe) {
      if (ataque !== this.atual || !this.curva) { // começa de onde a mão estiver
        this.atual = ataque; this.travou = false;
        const q = [[0, this.peso > 0.05 ? this.vec : base]];
        let v = base;
        for (const k of ataque.golpe.quadros) q.push([k.t, (v = lista(k, v))]);
        q.push([ataque.golpe.dura, base]);
        this.curva = curva(q);
      }
      if (ataque.bateu === 'duro' && !this.travou) { // a lâmina entra na madeira ou bate na pedra e para: solta com um puxão e volta
        this.travou = true;
        const v = this.vec, puxa = v.slice(), t = ataque.t, d = ONDE.d;
        puxa[d + 2] -= 0.14; puxa[d + 1] += 0.05; puxa[ONDE.b + 2] -= 0.08; puxa[ONDE.p] -= 6; puxa[ONDE.p + 1] -= 9;
        this.curva = curva([[t, v], [t + 0.07, v], [t + 0.24, puxa], [Math.max(t + 0.5, ataque.golpe.dura), base]]);
      }
      this.vec = this.curva(ataque.t);
      this.sobra = 1.1; // depois do golpe fica um instante em guarda
      this.entra = Math.min(1, this.entra + dt / 0.15);
    } else {
      this.atual = null;
      const k = 1 - Math.exp(-dt * 12);
      this.vec = this.vec.map((x, i) => x + (base[i] - x) * k);
      this.sobra -= dt * (1 + 2.5 * anda);
      this.entra = U.clamp(this.entra + (this.sobra > 0 ? dt / 0.15 : -dt / 0.45), 0, 1);
    }
    this.peso = U.smootherstep(this.entra, 0, 1);
  }

  pega(k, i = 0) { return this.vec[ONDE[k] + i]; }
  v3(k) { return new V(this.pega(k), this.pega(k, 1), this.pega(k, 2)); }

  /** Põe a pose no esqueleto, depois da marcha e antes das pernas. w: peso; anda: quanto a marcha manda na bacia. */
  aplica(w, anda, alvo = null, mira = null) {
    const e = this.e, g = this.pega.bind(this), parado = w * (1 - anda), resp = Math.sin(this.t * 2.2) * 0.006;
    for (const n of OSSOS) this.antes[n].copy(e.local[n]);
    // bacia: parada, é toda do golpe; em marcha fica com as pernas
    e.posBacia.x += g('b') * parado; e.posBacia.y += g('b', 1) * parado; e.posBacia.z += g('b', 2) * parado;
    e.poe('Hips', e.D.Hips.clone().slerp(gira(g('b', 3), g('b', 4), g('b', 5)), parado));
    e.anda();
    const peito = gira(g('p'), g('p', 1) * (1 - 0.25 * anda), g('p', 2)), h = e.D.Hips.clone();
    const D2 = e.D.Spine2.clone().slerp(peito, w);
    for (const [n, k] of [['Spine', 0.34], ['Spine1', 0.67], ['Spine2', 1]]) { e.poe(n, h.clone().slerp(D2, k)); e.limita(n); }
    // barranco alto, água embaixo: o corpo se dobra o que falta ao braço
    const quanto = this.atual?.golpe.alcanca && alvo ? U.clamp(Math.max(g('a', 1), g('a', 3)), 0, 1) * parado : 0;
    const braco = e.desvio.RightForeArm.length() + e.desvio.RightHand.length(), sobra = alvo ? U.lerp(0.2, 0.07, U.smoothstep(e.P.RightArm.y - alvo.y, braco * 1.36, braco * 1.36 + 0.16)) : 0; // perto, o punho precisa de folga; longe, o braço estica
    for (let i = 0, soma = 0; i < 5 && quanto > 0; i++) {
      const falta = Math.min(alvo.distanceTo(e.P.RightArm) - (braco + sobra), 0.5 - soma) * quanto; if (falta < 0.004) break;
      soma += falta; e.poe('Hips', gira(falta * 45, 0, 0).multiply(e.D.Hips));
      for (const n of ['Spine', 'Spine1', 'Spine2']) { e.poe(n, gira(falta * 75, 0, 0).multiply(e.D[n])); e.limita(n); }
      e.anda();
    }
    const olha = gira(g('c'), g('c', 1), 0);
    e.poe('Neck', e.D.Spine2.clone().slerp(olha, 0.5)); e.limita('Neck');
    e.poe('Head', olha); e.limita('Head');
    const d = this.v3('d'), dir = this.v3('l').normalize(), meio = () => e.P.LeftArm.clone().add(e.P.RightArm).multiplyScalar(0.5);
    d.y += resp;
    if (mira && g('a', 1) > 0.001) dir.lerp(mira, U.clamp(g('a', 1), 0, 1)).normalize();
    // clavícula: acompanha a mão que vai longe ou alto
    const c0 = meio(), el = c0.clone().add(d);
    for (const [L, p] of [['Right', el], ['Left', g('k') > 0.5 ? el.clone().addScaledVector(dir, g('k', 1)) : c0.clone().add(this.v3('e'))]]) {
      const l = ladoDoOsso(L), r = p.clone().sub(e.P[L + 'Arm']).applyQuaternion(e.D.Spine2.clone().invert());
      e.poe(L + 'Shoulder', e.D.Spine2.clone().multiply(gira(0, -l * U.clamp(r.z * 34 - 8, -14, 16), l * U.clamp((r.y + 0.15) * 34, 0, 18)))); e.limita(L + 'Shoulder');
    }
    const ponto = c0.clone().add(d);
    // boca e alvo do mundo: a mão chega lá de verdade, seja qual for a altura do chão ou da água
    const G = this.atual?.golpe, boca = () => e.P.Head.clone().add(new V(...(G?.boca || BOCA)).applyQuaternion(e.D.Head));
    if (g('a') > 0.001) ponto.lerp(boca(), U.clamp(g('a'), 0, 1));
    if (alvo && g('a', 1) > 0.001) ponto.lerp(alvo, U.clamp(g('a', 1), 0, 1));
    e.agarra('Right', ponto, dir, this.v3('q').normalize(), this.v3('g'));
    this.mira.copy(dir);
    // arma nas costas: por posição a mão passaria colada no ombro, onde o cotovelo não tem lado certo e o braço estala; aqui cada junta vai direto ao ângulo dela
    for (const c of G?.costas || []) {
      const t = this.atual.t, k = U.smootherstep(t, c - 0.33, c) * (1 - U.smootherstep(t, c, c + 0.3)); if (k < 0.001) continue;
      const era = Object.keys(NAS_COSTAS).map((n) => [n, e.junta('Right' + n)]);
      for (const [n, j] of era) {
        const o = 'Right' + n, fim = NAS_COSTAS[n];
        if (fim.isQuaternion) j.slerp(fim, k); else { const a = angulos(j, -1); _e.set(U.lerp(a.x, fim, k) * U.DEG2RAD, -a.y * (1 - k) * U.DEG2RAD, -a.z * (1 - k) * U.DEG2RAD, 'XZY'); j.setFromEuler(_e); } // por ângulo: cotovelo e palma virados juntos dariam a volta pelo outro lado
        e.poe(o, e.D[PAI[o]].clone().multiply(j)); e.limita(o);
      }
    }
    const s = U.smoothstep(g('k'), 0, 1); // mão no cabo: quem leva é passo.seguraCabo(), depois que a arma assenta
    const pol = this.v3('m'), pol0 = pol.lengthSq();
    if (pol.lengthSq() > 0.2) { // mão esquerda com gesto próprio
      const p = c0.clone().add(this.v3('e')), sep = new V(...(G?.separa || [0.09, 0, 0]));
      if (g('a', 2) > 0.001) p.lerp(boca().add(sep), U.clamp(g('a', 2), 0, 1));
      if (alvo && g('a', 3) > 0.001) p.lerp(alvo.clone().add(sep), U.clamp(g('a', 3), 0, 1));
      const q = this.v3('q'); q.x *= -1;
      e.agarra('Left', p, pol.normalize(), q.normalize(), this.v3('n'));
    } else if (s < 0.999) { e.braco('Left', c0.clone().add(this.v3('e')), null, 35); e.poe('LeftHand', e.D.LeftForeArm.clone().multiply(gira(-8))); e.limita('LeftHand'); }
    // a mão esquerda passa de solta a dirigida (ou o contrário) e a conta do cotovelo é outra: o que mudou se apaga em 0,16 s
    const modo = pol0 > 0.2 ? 1 : s < 0.999 ? 0 : 2, E = ['LeftArm', 'LeftForeArm', 'LeftHand'];
    if (this.modoE !== undefined && modo !== this.modoE && modo < 2 && this.modoE < 2 && this.eraE) { this.deE = this.eraE; this.passaE = 1; }
    this.modoE = modo;
    if (modo < 2 && this.passaE > 0) { this.passaE -= (this.dt || 0) / 0.16; const k = U.smootherstep(this.passaE, 0, 1); E.forEach((n, i) => { e.local[n].slerp(this.deE[i], k); e.anda([n]); }); }
    this.eraE = E.map((n) => e.local[n].clone());
    this.cabo = s * w; // a mão esquerda fecha no cabo
    for (const n of OSSOS) if (!/Leg|Foot|Toe|Hips/.test(n)) e.local[n].copy(this.antes[n].slerp(e.local[n], /Arm|Hand|Shoulder|Neck|Head/.test(n) ? w : 1));
    e.anda();
  }

  /** Onde o gesto quer cada pé, no espaço do corpo: [x, z, giro em graus]. */
  pe(L) { const k = L === 'Left' ? 'fe' : 'fd'; return [this.pega(k), this.pega(k, 1), this.pega(k, 2)]; }
}
