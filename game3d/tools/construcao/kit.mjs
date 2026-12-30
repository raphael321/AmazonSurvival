// Kit da casa de palafita, em metros (módulo de 3 x 3 x 2,8). Y para cima; o assoalho fica em y = 0.
// Uso: node tools/construcao/kit.mjs www/assets/obras.glb
//
// Cada vértice leva: posição, normal, uv / 32 (tudo em inteiros curtos: o arquivo cai a um terço), e em COLOR_0: R = tom da peça (0,5 = neutro), G = luz que chega (oclusão
// calculada aqui, com raios), B = camada da textura / 8. As camadas estão em obra-material.js (CAMADAS).
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { writeFileSync } from 'node:fs';
import { rng } from '../../../game/src/engine/math.js';

const { Vector3: V } = THREE, TAU = Math.PI * 2, L = 3, H = 2.8;
const TABUA = 0, TRONCO = 1, PALHA = 2, CORDA = 3, TOPO = 4, PEDRA = 5, TECIDO = 6;
let R = rng(7);
const entre = (a, b) => a + (b - a) * R();

class Peca {
  constructor(longe) { this.longe = longe; this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }

  v(p, n, uv, tom, cam) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(...uv); this.c.push(tom, 1, cam / 8); return this.p.length / 3 - 1; }

  tri(a, b, c) { // a frente do triângulo segue as normais
    const P = (k, A) => new V(A[k * 3], A[k * 3 + 1], A[k * 3 + 2]), g = P(b, this.p).sub(P(a, this.p)).cross(P(c, this.p).sub(P(a, this.p)));
    if (g.dot(P(a, this.n).add(P(b, this.n)).add(P(c, this.n))) < 0) this.i.push(a, c, b); else this.i.push(a, b, c);
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }

  /** Tábua lavrada: beira ondulada, leve empeno, canto quebrado. a, b: pontas; lado: largura; t: espessura. */
  tabua(a, b, lado, larg, t, { cam = TABUA, tom = entre(0.32, 0.68), rasga = 0.02 } = {}) {
    a = new V(...a); b = new V(...b); const d = b.clone().sub(a), comp = d.length(); d.normalize();
    const x = new V(...lado).addScaledVector(d, -new V(...lado).dot(d)).normalize(), y = new V().crossVectors(d, x).normalize();
    const N = this.longe ? 1 : Math.max(2, Math.round(comp / 0.42)), faixa = Math.floor(R() * 13), u0 = R(), ch = this.longe ? 0 : Math.min(t * 0.3, 0.008), arco = entre(-0.006, 0.006) * comp;
    const vira = R() < 0.5 ? 1 : -1;
    // seção de 8 cantos: quatro faces e quatro quinas quebradas
    const secao = (k) => {
      const s = k / N, meia = larg / 2, e = () => (this.longe ? 0 : entre(-0.006, 0.006)), c = a.clone().addScaledVector(d, s * comp + (k === 0 ? entre(0, rasga) : k === N ? -entre(0, rasga) : 0)).addScaledVector(y, arco * Math.sin(s * Math.PI)), l = -meia + e(), r = meia + e(), h = t / 2;
      const q = [[l + ch, h], [r - ch, h], [r, h - ch], [r, -h + ch], [r - ch, -h], [l + ch, -h], [l, -h + ch], [l, h - ch]];
      return q.map(([p, w]) => ({ p: c.clone().addScaledVector(x, p).addScaledVector(y, w), l: p, w, s: s * comp }));
    };
    const S = Array.from({ length: N + 1 }, (_, k) => secao(k));
    const nor = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]].map(([p, w]) => x.clone().multiplyScalar(p).addScaledVector(y, w).normalize());
    // a foto tem 13 tábuas, com o meio em k/13: cada peça usa uma inteira, sem pegar a fresta
    const uv = (q, f) => [u0 + q.s / 2.6, (faixa + vira * THREE.MathUtils.clamp((f % 4 === 2 ? q.w : q.l) / larg, -0.5, 0.5) * 0.8) / 13];
    for (let f = 0; f < 8; f++) {
      if (this.longe && f % 2) continue;
      const g = (f + 1) % 8;
      let ant = null;
      for (let k = 0; k <= N; k++) { const A = S[k][f], B = S[k][g], cor = [this.v(A.p, nor[f], uv(A, f), tom, cam), this.v(B.p, nor[f], uv(B, f), tom, cam)]; if (ant) this.quad(ant[0], ant[1], cor[1], cor[0]); ant = cor; }
    }
    for (const [k, sg] of [[0, -1], [N, 1]]) { const n = d.clone().multiplyScalar(sg), I = S[k].map((q) => this.v(q.p, n, [0.5 + q.l * 2.2, 0.5 + q.w * 2.2], tom, TOPO)); for (let j = 1; j < 7; j++) this.tri(I[0], I[j], I[j + 1]); }
    return this;
  }

  /** Pau roliço: engrossa, afina, entorta e tem nós. */
  pau(a, b, r0, r1 = r0 * 0.9, { cam = TRONCO, lados = 10, torto = 0.012, tampa = true, tom = entre(0.36, 0.62), nos = 1, segs = 0 } = {}) {
    a = new V(...a); b = new V(...b); const d = b.clone().sub(a), comp = d.length(); d.normalize();
    if (this.longe) { lados = 5; torto = 0; nos = 0; }
    const N = this.longe ? 1 : segs || Math.max(3, Math.round(comp / 0.3)), x = new V(1, 0.3, 0.2).cross(d).lengthSq() > 0.05 ? new V(1, 0.3, 0.2).cross(d).normalize() : new V(0, 1, 0).cross(d).normalize(), y = new V().crossVectors(d, x);
    const w = x.clone().multiplyScalar(entre(-1, 1)).addScaledVector(y, entre(-1, 1)).multiplyScalar(torto * comp), rep = Math.max(1, Math.round((TAU * r0) / 0.55)), o = R(), f1 = R() * 6, f2 = R() * 6;
    const raio = (s, g) => (r0 + (r1 - r0) * s) * (1 + nos * (0.035 * Math.sin(g * 2 + f1) + 0.03 * Math.sin(g * 3 + s * comp * 2.1 + f2) + 0.03 * Math.sin(s * comp * 5.3 + f1)));
    const centro = (s) => a.clone().addScaledVector(d, s * comp).addScaledVector(w, Math.sin(s * Math.PI) + 0.3 * Math.sin(s * TAU + f1));
    const I = [];
    for (let i = 0; i <= N; i++) for (let k = 0; k <= lados; k++) {
      const s = i / N, g = (TAU * k) / lados, n = x.clone().multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g));
      I.push(this.v(centro(s).addScaledVector(n, raio(s, g % TAU)), n, [(k / lados) * rep + o, (s * comp) / 1.05 + o * 3], tom, cam));
    }
    for (let i = 0; i < N; i++) for (let k = 0; k < lados; k++) { const q = i * (lados + 1) + k; this.quad(I[q], I[q + 1], I[q + lados + 2], I[q + lados + 1]); }
    if (tampa) for (const [s, sg] of [[0, -1], [1, 1]]) {
      const n = d.clone().multiplyScalar(sg), c = this.v(centro(s), n, [0.5, 0.5], tom, TOPO), anel = Array.from({ length: lados }, (_, k) => { const g = (TAU * k) / lados; return this.v(centro(s).addScaledVector(x, Math.cos(g) * raio(s, g)).addScaledVector(y, Math.sin(g) * raio(s, g)), n, [0.5 + Math.cos(g) * 0.46, 0.5 + Math.sin(g) * 0.46], tom, TOPO); });
      for (let k = 0; k < lados; k++) this.tri(c, anel[k], anel[(k + 1) % lados]);
    }
    return this;
  }

  /** Amarração: voltas de corda em espiral em torno de um eixo, cada volta um pouco fora do lugar. */
  corda(c, eixo, r, voltas = 4, e = 0.011) {
    if (this.longe) return this;
    c = new V(...c); const d = new V(...eixo).normalize(), x = Math.abs(d.y) < 0.9 ? new V(0, 1, 0).cross(d).normalize() : new V(1, 0, 0).cross(d).normalize(), y = new V().crossVectors(d, x);
    const K = 12, N = voltas * K, S = 5, tom = entre(0.42, 0.6), alto = voltas * e * 1.75, I = [], jit = Array.from({ length: voltas + 1 }, () => entre(-0.35, 0.35) * e), fora = Array.from({ length: voltas + 1 }, () => entre(0, 0.6) * e);
    for (let i = 0; i <= N; i++) {
      const g = (TAU * i) / K, v = Math.min(voltas, Math.floor(i / K)), n = x.clone().multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)), m = c.clone().addScaledVector(d, (i / N - 0.5) * alto + jit[v] * Math.sin(g / 2) ** 2).addScaledVector(n, r + e * 0.6 + fora[v] * Math.sin(g / 2) ** 2);
      for (let k = 0; k <= S; k++) { const h = (TAU * k) / S, q = n.clone().multiplyScalar(Math.cos(h)).addScaledVector(d, Math.sin(h)); I.push(this.v(m.clone().addScaledVector(q, e), q, [k / S, (i / K) * TAU * r * 9], tom, CORDA)); }
    }
    for (let i = 0; i < N; i++) for (let k = 0; k < S; k++) { const q = i * (S + 1) + k; this.quad(I[q], I[q + 1], I[q + S + 2], I[q + S + 1]); }
    return this;
  }
  /** Cruz de amarração onde dois paus se encontram: voltas nos dois sentidos. */
  no(c, a, b, r, voltas = 3) { return this.corda(c, new V(...a).add(new V(...b)).toArray(), r, voltas).corda(c, new V(...a).sub(new V(...b)).toArray(), r * 1.03, voltas); }

  /** Seixo: esfera amassada, com faces de quebra. */
  pedra(c, r, cam = PEDRA) {
    const N = this.longe ? 5 : 12, M = this.longe ? 3 : 8, I = [], f = [R() * 6, R() * 6, R() * 6], q = Array.from({ length: 5 }, () => new V(entre(-1, 1), entre(-1, 1), entre(-1, 1)).normalize()), tom = entre(0.4, 0.62), pt = (i, k) => {
      const a = (TAU * (k % N)) / N, b = (Math.PI * i) / M, d = new V(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a));
      let e = 1 + 0.07 * Math.sin(d.x * 4 + f[0]) + 0.06 * Math.sin(d.z * 5 + f[1]) + 0.04 * Math.sin(d.y * 7 + f[2]);
      for (const n of q) e = Math.min(e, 0.84 / Math.max(0.05, d.dot(n))); // plano de quebra
      return new V(c[0] + d.x * r[0] * e, c[1] + d.y * r[1] * e, c[2] + d.z * r[2] * e);
    };
    for (let i = 0; i <= M; i++) for (let k = 0; k <= N; k++) {
      const p = pt(i, k), n = new V().crossVectors(pt(Math.min(M, i + 0.5), k).sub(pt(Math.max(0, i - 0.5), k)), pt(i, k + 0.5 - (k + 0.5 > N ? N : 0)).sub(pt(i, (k + N - 0.5) % N))), fora = p.clone().sub(new V(...c));
      if (n.lengthSq() < 1e-12) n.copy(fora); if (n.dot(fora) < 0) n.negate();
      I.push(this.v(p, n.normalize(), [(k / N) * 0.6, (i / M) * 0.3], tom, cam));
    }
    for (let i = 0; i < M; i++) for (let k = 0; k < N; k++) { const b = i * (N + 1) + k; this.quad(I[b], I[b + N + 1], I[b + N + 2], I[b + 1]); }
    return this;
  }

  /** Folha seca em tira, de cima (a) para baixo, com ponta afinada e curva. */
  tira(topo, desce, lado, nor, larg, comp, cai, tom) {
    const N = 3, u0 = R(), I = [];
    for (let i = 0; i <= N; i++) {
      const s = i / N, w = larg * 0.5 * (s < 0.7 ? 1 : 1 - ((s - 0.7) / 0.3) * 0.75), c = topo.clone().addScaledVector(desce, s * comp).addScaledVector(nor, -cai * s * s);
      const n = nor.clone().addScaledVector(desce, 0.25 * s);
      for (const k of [-1, 1]) I.push(this.v(c.clone().addScaledVector(lado, k * w), n.clone().addScaledVector(lado, k * 0.45).normalize(), [u0 + k * larg * 0.55, 0.02 + (s * comp) / 1.3], tom * (0.8 + 0.3 * (1 - s)), PALHA));
    }
    for (let i = 0; i < N; i++) this.quad(I[i * 2], I[i * 2 + 1], I[i * 2 + 3], I[i * 2 + 2]);
  }
}

// ---------- partes ----------
const assoalho = (p, n = 15) => { const w = L / n; for (let i = 0; i < n; i++) { const x = -L / 2 + w * (i + 0.5), y = -0.02 + entre(-0.004, 0.004), f = entre(0, 0.012); p.tabua([x, y, -L / 2 + f], [x, y, L / 2 - f], [1, 0, 0], w * 0.955, 0.038); } };
const EIXO = 1.42;
function moldura(p) {
  for (const x of [-EIXO, EIXO]) p.pau([x, 0, 0], [x, H, 0], 0.075, 0.066);
  for (const y of [0.12, H - 0.1]) p.pau([-L / 2, y, -0.075], [L / 2, y + entre(-0.015, 0.015), -0.075], 0.052, 0.046);
  for (const x of [-EIXO, EIXO]) for (const y of [0.12, H - 0.1]) p.no([x, y, -0.04], [0, 1, 0], [1, 0, 0], 0.088);
}
// ripas de paxiúba em pé, amarradas nas travessas; o topo de cada uma acaba onde quis
function ripas(p, x0, x1, y0, y1, solto = 0.03) {
  const n = Math.max(1, Math.round((x1 - x0) / 0.155)), w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) { const x = x0 + w * (i + 0.5), z = entre(-0.006, 0.006), i0 = entre(-0.008, 0.008); p.tabua([x - i0, y0 + entre(0, solto * 0.5), z], [x + i0, y1 - entre(0, solto), z], [1, 0, 0], w * entre(0.9, 0.97), 0.024); }
}
// estacas: cada uma com a sua grossura e altura, a ponta talhada a facão; 80 cm enterrados seguem o desnível do chão
function estacas(p, x0, x1, n) {
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + w * (i + 0.5), z = entre(-0.02, 0.02), y = entre(2.28, 2.52), r = w * entre(0.47, 0.53), t = x + entre(-0.02, 0.02), tom = entre(0.34, 0.62);
    p.pau([x, -0.8, z], [t, y, z], r, r * 0.88, { torto: 0.007, tom, segs: 7 }); p.pau([t, y, z], [t + entre(-0.012, 0.012), y + entre(0.2, 0.28), z], r * 0.88, 0.012, { segs: 2, tampa: false, torto: 0, tom: Math.min(0.78, tom + 0.16), nos: 0.5 });
  }
}
function travessas(p, x0, x1, nos) { for (const y of [0.62, 1.85]) { p.pau([x0, y, -0.11], [x1, y + entre(-0.02, 0.02), -0.11], 0.05, 0.045); for (const x of nos) p.no([x, y, -0.06], [0, 1, 0], [1, 0, 0], 0.095, 2); } }
const INC = Math.atan2(1.7, 3), RC = Math.cos(INC), RS = Math.sin(INC), AGUA = 3 / RC;

export const PECAS = {
  fundacao(p) {
    assoalho(p);
    for (const z of [-1.2, 0, 1.2]) p.pau([-L / 2, -0.115, z], [L / 2, -0.115, z], 0.078, 0.074);
    for (const x of [-1.25, 1.25]) {
      p.pau([x, -0.28, -L / 2], [x, -0.28, L / 2], 0.09, 0.085);
      for (const z of [-1.25, 1.25]) { p.pau([x, -3.6, z], [x, -0.2, z], 0.135, 0.115, { lados: 12 }); p.no([x, -0.33, z], [0, 1, 0], [0, 0, 1], 0.135, 3); }
      // travessa em diagonal: sem ela a casa parecia equilibrada em palitos
      p.pau([x + 0.1 * Math.sign(x), -1.75, -1.25], [x + 0.1 * Math.sign(x), -0.42, 1.25], 0.05, 0.045); p.no([x + 0.06 * Math.sign(x), -1.68, -1.18], [0, 1, 0], [0, 0.4, 1], 0.12, 3);
    }
  },
  piso(p) { assoalho(p); for (const z of [-1.2, 0, 1.2]) p.pau([-L / 2, -0.105, z], [L / 2, -0.105, z], 0.068, 0.062); },
  parede(p) { moldura(p); ripas(p, -1.36, 1.36, 0.01, H - 0.03); },
  parede_porta(p) {
    moldura(p); ripas(p, -1.36, -0.56, 0.01, H - 0.03); ripas(p, 0.56, 1.36, 0.01, H - 0.03); ripas(p, -0.56, 0.56, 2.12, H - 0.03, 0.02);
    for (const x of [-0.55, 0.55]) p.pau([x, 0, -0.02], [x, H - 0.1, -0.03], 0.052, 0.048);
    p.pau([-0.66, 2.12, -0.075], [0.66, 2.1, -0.075], 0.044, 0.04); for (const x of [-0.55, 0.55]) p.no([x, 2.11, -0.05], [0, 1, 0], [1, 0, 0], 0.066);
  },
  parede_janela(p) {
    moldura(p); ripas(p, -1.36, -0.6, 0.01, H - 0.03); ripas(p, 0.6, 1.36, 0.01, H - 0.03); ripas(p, -0.6, 0.6, 0.01, 0.98); ripas(p, -0.6, 0.6, 1.95, H - 0.03, 0.02);
    for (const y of [1.0, 1.95]) p.tabua([-0.7, y, 0.01], [0.7, y, 0.01], [0, 0, 1], 0.15, 0.045);
    for (const x of [-0.6, 0.6]) p.pau([x, 0, -0.03], [x, H - 0.1, -0.03], 0.045, 0.042);
    // aba de palha levantada por uma vara
    const d = new V(0, -0.55, 0.83).normalize(), n = new V(0, 0.83, 0.55).normalize();
    p.pau([-0.66, 1.99, 0.06], [0.66, 1.99, 0.06], 0.022, 0.02); p.pau([-0.62, 1.72, 0.47], [0.62, 1.72, 0.47], 0.018, 0.016);
    for (const x of [-0.56, 0.56]) p.pau([x, 1.02, 0.06], [x, 1.71, 0.47], 0.016, 0.014);
    palha(p, new V(0, 2.03, 0.05), d, new V(1, 0, 0), n, 1.36, 0.62, 3);
  },
  porta(p) { // dobradiça em x = 0; abre girando em Y
    for (let i = 0; i < 6; i++) p.tabua([0.1 + 0.168 * i, 0.03, 0], [0.1 + 0.168 * i, 2.05 - entre(0, 0.02), 0], [1, 0, 0], 0.158, 0.028);
    for (const y of [0.38, 1.7]) { p.pau([0.0, y, -0.04], [1.0, y, -0.04], 0.028, 0.024); p.corda([0.03, y, 0], [0, 1, 0], 0.045, 4, 0.009); }
    p.pau([0.08, 0.45, -0.045], [0.94, 1.64, -0.045], 0.024, 0.021); p.corda([0.9, 1.05, 0], [1, 0, 0], 0.03, 4, 0.009);
  },
  telhado(p) { // sobe de z = +1,5 (y = 0) a z = -1,5 (y = 1,7), com beiral
    const q = (x, t, h) => [x, t * RS + h * RC, L / 2 - t * RC + h * RS];
    for (const x of [-EIXO, -0.48, 0.48, EIXO]) p.pau(q(x, -0.5, 0.0), q(x, AGUA + 0.02, 0.0), 0.052, 0.045);
    for (let i = 0; i < 6; i++) { const t = -0.32 + (i * (AGUA + 0.2)) / 5.4; p.pau(q(-L / 2, t, 0.066), q(L / 2, t, 0.066), 0.026, 0.023, { lados: 7 }); for (const x of [-EIXO, 0.48]) p.corda(q(x, t, 0.035), [0, RC, RS], 0.05, 2, 0.008); }
    palha(p, new V(...q(0, AGUA + 0.06, 0.12)), new V(...q(0, -1, 0)).sub(new V(...q(0, 0, 0))).normalize(), new V(1, 0, 0), new V(0, RC, RS), L + 0.05, AGUA + 0.72, 10);
  },
  empena(p) { // triângulo que fecha a lateral: sobe para +x
    const n = 18; for (let i = 0; i < n; i++) { const x = -L / 2 + (L * (i + 0.5)) / n, h = ((x + L / 2) / L) * 1.7; if (h > 0.12) p.tabua([x, 0, 0], [x + entre(-0.006, 0.006), h - 0.02, 0], [1, 0, 0], 0.158, 0.024); }
    p.pau([-L / 2, 0, -0.05], [L / 2, 1.7, -0.05], 0.045, 0.042); p.pau([-L / 2, 0.02, -0.05], [L / 2, 0.02, -0.05], 0.042, 0.04);
  },
  escada(p) { // desce para +z a partir da borda do assoalho
    const n = 9, D = 1.9, B = 2.2;
    for (const x of [-0.56, 0.56]) p.pau([x, -B, D], [x, 0.02, -0.02], 0.07, 0.062);
    for (let i = 0; i < n; i++) { const s = (i + 0.6) / n, y = -B * (1 - s) + 0.075, z = D * (1 - s); p.tabua([-0.68, y, z], [0.68, y + entre(-0.01, 0.01), z], [0, 0, 1], 0.2, 0.045); for (const x of [-0.56, 0.56]) p.corda([x, y - 0.02, z], [0, 1, 0.4], 0.085, 2, 0.009); }
  },
  cerca(p) {
    for (const x of [-1.45, 0, 1.45]) p.pau([x, -0.35, 0], [x, 1.12, 0], 0.056, 0.046);
    for (const y of [0.5, 0.98]) { p.pau([-L / 2, y, 0.06], [L / 2, y + entre(-0.03, 0.03), 0.06], 0.036, 0.031); for (const x of [-1.45, 0, 1.45]) p.no([x, y, 0.03], [0, 1, 0], [1, 0, 0], 0.062, 2); }
  },
  bancada(p) {
    for (let i = 0; i < 4; i++) p.tabua([-0.95, 0.88, -0.33 + 0.22 * i], [0.95, 0.88, -0.33 + 0.22 * i], [0, 0, 1], 0.212, 0.055, { rasga: 0.05 });
    for (const x of [-0.78, 0.78]) { for (const z of [-0.32, 0.32]) p.pau([x, 0, z], [x * 0.98, 0.86, z * 0.96], 0.055, 0.048); p.pau([x, 0.26, -0.4], [x, 0.26, 0.4], 0.034); for (const z of [-0.32, 0.32]) p.no([x, 0.26, z], [0, 1, 0], [0, 0, 1], 0.066, 2); }
    p.pau([-0.88, 0.31, 0], [0.88, 0.31, 0], 0.034); p.pau([0.5, 0.94, -0.1], [0.9, 0.95, 0.12], 0.02); p.tabua([-0.75, 0.92, 0.1], [-0.35, 0.92, 0.2], [0, 0, 1], 0.12, 0.024);
    p.pau([-0.15, 0.905, -0.2], [-0.15, 1.02, -0.2], 0.1, 0.09, { lados: 12, segs: 3 });
  },
  bau(p) {
    for (const z of [-0.27, 0.27]) for (let i = 0; i < 3; i++) p.tabua([-0.5, 0.11 + 0.155 * i, z], [0.5, 0.11 + 0.155 * i, z], [0, 1, 0], 0.15, 0.03);
    for (const x of [-0.47, 0.47]) for (let i = 0; i < 3; i++) p.tabua([x, 0.11 + 0.155 * i, -0.26], [x, 0.11 + 0.155 * i, 0.26], [0, 1, 0], 0.15, 0.03);
    p.tabua([-0.48, 0.03, 0], [0.48, 0.03, 0], [0, 0, 1], 0.54, 0.03);
    for (let i = 0; i < 4; i++) p.tabua([-0.54, 0.515, -0.225 + 0.15 * i], [0.54, 0.515, -0.225 + 0.15 * i], [0, 0, 1], 0.145, 0.032);
    for (const x of [-0.33, 0.33]) { p.tabua([x, 0.54, -0.29], [x, 0.54, 0.29], [1, 0, 0], 0.08, 0.02); p.corda([x, 0.3, 0.285], [0, 1, 0], 0.012, 6, 0.01); }
    p.corda([0, 0.42, 0.29], [1, 0, 0], 0.05, 2, 0.01);
  },
  rede(p) { // entre dois esteios
    const n = 26, m = 10;
    for (const x of [-1.4, 1.4]) { p.pau([x, 0, 0], [x, 1.72, 0], 0.07, 0.058); p.corda([x, 1.46, 0], [0, 1, 0], 0.066, 5); p.pau([x, 0.02, -0.32], [x, 0.02, 0.32], 0.045); p.pau([x, 0.42, 0], [x, 0.03, 0.27], 0.032); p.pau([x, 0.42, 0], [x, 0.03, -0.27], 0.032); }
    const P = (i, j) => { const t = (i / n) * 2 - 1, u = (j / m) * 2 - 1, ab = Math.max(0.05, (1 - t * t) ** 0.6); return new V(t * 1.12, 1.42 - 0.8 * (1 - t * t) + u * u * 0.2 * ab + 0.012 * Math.sin(i * 1.7 + j * 2.1) * ab, u * 0.46 * ab); }, I = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const du = P(Math.min(n, i + 0.5), j).sub(P(Math.max(0, i - 0.5), j)), dv = P(i, Math.min(m, j + 0.5)).sub(P(i, Math.max(0, j - 0.5))); I.push(p.v(P(i, j), dv.cross(du).normalize(), [(i / n) * 2.4, j / m], 0.5, TECIDO)); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const b = i * (m + 1) + j; p.quad(I[b], I[b + m + 1], I[b + m + 2], I[b + 1]); }
    for (const s of [-1, 1]) for (let k = -3; k <= 3; k++) p.pau([s * 1.1, 1.42, k * 0.02], [s * 1.36, 1.46, k * 0.006], 0.007, 0.007, { cam: CORDA, lados: 4, segs: 1, torto: 0.02, tampa: false, nos: 0 });
  },
  // cerca de defesa: paus a pique fincados no chão, apontados em cima, amarrados em duas travessas por dentro (-z)
  palicada(p) { estacas(p, -L / 2, L / 2, 18); travessas(p, -L / 2, L / 2, [-1.4, -0.72, 0, 0.72, 1.4]); },
  portao(p) { // dois panos de estacas e o vão de 1,1 m entre dois mourões
    estacas(p, -L / 2, -0.66, 5); estacas(p, 0.66, L / 2, 5);
    for (const x of [-0.6, 0.6]) { p.pau([x, -0.8, 0], [x, 2.74, 0], 0.105, 0.094, { lados: 12 }); p.pau([x, 2.74, 0], [x, 2.98, 0], 0.094, 0.014, { lados: 12, segs: 2, tampa: false, torto: 0 }); }
    travessas(p, -L / 2, -0.52, [-1.4, -0.62]); travessas(p, 0.52, L / 2, [0.62, 1.4]);
  },
  portao_folha(p) { // dobradiça em x = 0, como a porta
    for (let i = 0; i < 7; i++) { const x = 0.085 + i * 0.146, y = 2.24 + entre(-0.05, 0.05), r = entre(0.062, 0.07); p.pau([x, 0.1, 0], [x + entre(-0.008, 0.008), y, 0], r, r * 0.9, { torto: 0.006 }); p.pau([x, y, 0], [x, y + 0.2, 0], r * 0.9, 0.012, { segs: 2, tampa: false, torto: 0 }); }
    for (const y of [0.5, 1.8]) { p.pau([-0.02, y, -0.09], [1.02, y, -0.09], 0.042, 0.038); for (const x of [0.085, 0.523, 0.961]) p.no([x, y, -0.045], [0, 1, 0], [1, 0, 0], 0.085, 2); }
    p.pau([0.08, 0.58, -0.1], [0.96, 1.74, -0.1], 0.034, 0.03);
  },
  // o que fica no chão depois da árvore: tora (raio 0,16 m, 1,2 m) e toco (raio 0,5 m; o jogo ajusta o tamanho)
  tora(p) { p.pau([-0.6, 0.15, 0], [0.6, 0.15, 0], 0.16, 0.148, { lados: 14, segs: 6, torto: 0.015 }); p.pau([0.2, 0.2, 0.08], [0.3, 0.3, 0.26], 0.035, 0.03, { segs: 2 }); },
  toco(p) { p.pau([0, -0.7, 0], [0, 0.62, 0], 0.56, 0.49, { lados: 18, segs: 7, torto: 0, nos: 1.6 }); if (!p.longe) for (let k = 0; k < 5; k++) { const a = k * 1.31 + entre(-0.2, 0.2); p.pau([Math.cos(a) * 0.3, 0.12, Math.sin(a) * 0.3], [Math.cos(a) * 1.05, -0.42, Math.sin(a) * 1.05], 0.19, 0.07, { lados: 8, segs: 4 }); } },
  // trouxa de pano: o que se larga no chão
  trouxa(p) { p.pedra([0, 0.13, 0], [0.19, 0.15, 0.17], TECIDO); p.pedra([0.01, 0.31, 0], [0.07, 0.05, 0.06], TECIDO); p.corda([0, 0.265, 0], [0, 1, 0], 0.04, 3, 0.008); },
  // coisas miúdas que se catam do chão
  galho(p) { p.pau([-0.42, 0.03, 0.02], [0.4, 0.045, -0.03], 0.024, 0.014, { lados: 7, segs: 6, torto: 0.05, nos: 2 }); p.pau([0.02, 0.035, 0], [0.3, 0.09, 0.2], 0.013, 0.006, { lados: 6, segs: 3, torto: 0.06 }); p.pau([-0.16, 0.035, 0], [-0.02, 0.08, -0.17], 0.011, 0.005, { lados: 5, segs: 3, torto: 0.08 }); },
  pedrinha(p) { p.pedra([0, 0.045, 0], [0.12, 0.075, 0.095]); p.pedra([0.16, 0.025, 0.07], [0.06, 0.042, 0.05]); },
};

/** Fiadas de palha, de baixo para cima, cada uma por cima da anterior; forro fechado por baixo. */
function palha(p, topo, desce, lado, nor, larg, comp, fiadas) {
  const ponto = (x, t, h) => topo.clone().addScaledVector(lado, x).addScaledVector(desce, t).addScaledVector(nor, h);
  const I = []; for (const [x, t] of [[-0.5, 0], [0.5, 0], [0.5, 0.9], [-0.5, 0.9]]) for (const s of [1, -1]) I.push(p.v(ponto(x * larg, t * comp, p.longe && s > 0 ? 0.08 : -0.012), nor.clone().multiplyScalar(s), [x * larg * 0.75, (t * comp) / 1.3], s > 0 ? 0.42 : 0.3, PALHA));
  p.quad(I[0], I[2], I[4], I[6]); p.quad(I[1], I[3], I[5], I[7]);
  if (p.longe) return;
  const passo = (comp - 0.42) / Math.max(1, fiadas - 1);
  for (let f = fiadas - 1; f >= 0; f--) for (const [n, alto, cor] of [[Math.round(larg * 15), 0.01, 0.4], [Math.round(larg * 17), 0.045, 0.52]]) for (let i = 0; i < n; i++) {
    const x = ((i + 0.5 + entre(-0.35, 0.35)) / n - 0.5) * larg, d = desce.clone().addScaledVector(lado, entre(-0.09, 0.09)).normalize();
    p.tira(ponto(x, Math.max(0, f * passo + entre(-0.03, 0.05)), alto + entre(0, 0.022)), d, lado, nor, entre(0.055, 0.1), entre(0.42, 0.56), entre(0.02, 0.05) + (f === fiadas - 1 ? 0.05 : 0), cor + entre(-0.16, 0.16));
  }
}

// ---------- oclusão e arquivo ----------
function oclusao(p) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.p), 3)); g.setIndex(p.i.slice());
  const bvh = new MeshBVH(g), N = 40, raio = new THREE.Ray(), gira = new THREE.Quaternion(), Z = new V(0, 0, 1), dirs = Array.from({ length: N }, (_, i) => { const r = Math.sqrt((i + 0.5) / N), a = i * 2.39996; return new V(r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)); });
  for (let i = 0; i < p.p.length / 3; i++) {
    const n = new V(p.n[i * 3], p.n[i * 3 + 1], p.n[i * 3 + 2]); gira.setFromUnitVectors(Z, n);
    raio.origin.set(p.p[i * 3], p.p[i * 3 + 1], p.p[i * 3 + 2]).addScaledVector(n, 0.012); let s = 0;
    for (const d of dirs) { raio.direction.copy(d).applyQuaternion(gira); const h = bvh.raycastFirst(raio, THREE.DoubleSide); if (h && h.distance < 0.6) s += 1 - h.distance / 0.6; }
    p.c[i * 3 + 1] = Math.max(0.12, 1 - (1.05 * s) / N);
  }
}

const nos = [], malhas = [], accs = [], vistas = [], pedacos = []; let bytes = 0;
const poe = (arr, tipo, comp, passo, mm) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), falta = (4 - (b.length % 4)) % 4; vistas.push({ buffer: 0, byteOffset: bytes, byteLength: b.length, ...(passo ? { byteStride: passo, target: 34962 } : { target: 34963 }) }); pedacos.push(b, Buffer.alloc(falta)); bytes += b.length + falta; accs.push({ bufferView: vistas.length - 1, componentType: comp, count: passo ? b.length / passo : arr.length, type: tipo, ...(passo ? { normalized: true } : {}), ...mm }); return accs.length - 1; };
for (const [nome, f] of Object.entries(PECAS)) for (const longe of [false, true]) {
  R = rng(nome.length * 7919 + nome.charCodeAt(0));
  const p = new Peca(longe); f(p); oclusao(p);
  // inteiros curtos: posição em relação à maior medida da peça (a escala vai no nó), normal em 8 bits, uv / 32
  const E = p.p.reduce((m, x) => Math.max(m, Math.abs(x)), 0), n = p.p.length / 3, K = (T, k, passo, f) => { const a = new T(n * passo); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) a[i * passo + j] = Math.round(f(i * k + j)); return a; };
  const P = K(Int16Array, 3, 4, (i) => (p.p[i] / E) * 32767), min = [32767, 32767, 32767], max = [-32767, -32767, -32767];
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { min[j] = Math.min(min[j], P[i * 4 + j]); max[j] = Math.max(max[j], P[i * 4 + j]); }
  for (const x of p.u) if (Math.abs(x) > 32) throw new Error(nome + ": uv fora de 32");
  malhas.push({ name: nome + (longe ? '@lod' : ''), primitives: [{ attributes: { POSITION: poe(P, 'VEC3', 5122, 8, { min, max }), NORMAL: poe(K(Int8Array, 3, 4, (i) => p.n[i] * 127), 'VEC3', 5120, 4), TEXCOORD_0: poe(K(Int16Array, 2, 2, (i) => (p.u[i] / 32) * 32767), 'VEC2', 5122, 4), COLOR_0: poe(K(Uint8Array, 3, 4, (i) => p.c[i] * 255), 'VEC3', 5121, 4) }, indices: poe(n < 65536 ? new Uint16Array(p.i) : new Uint32Array(p.i), 'SCALAR', n < 65536 ? 5123 : 5125, 0), material: 0 }] });
  nos.push({ name: malhas.at(-1).name, mesh: malhas.length - 1, scale: [E, E, E] });
  console.log(malhas.at(-1).name.padEnd(20), p.i.length / 3, 'triângulos', p.p.length / 3, 'vértices');
}
const json = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: nos.map((_, i) => i) }], nodes: nos, meshes: malhas, materials: [{ name: 'obra' }], accessors: accs, bufferViews: vistas, buffers: [{ byteLength: bytes }] }));
const jp = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]), bin = Buffer.concat(pedacos), cab = (n, t) => { const b = Buffer.alloc(8); b.writeUInt32LE(n, 0); b.writeUInt32LE(t, 4); return b; }, topo = Buffer.alloc(12);
topo.writeUInt32LE(0x46546c67, 0); topo.writeUInt32LE(2, 4); topo.writeUInt32LE(12 + 8 + jp.length + 8 + bin.length, 8);
writeFileSync(process.argv[2], Buffer.concat([topo, cab(jp.length, 0x4e4f534a), jp, cab(bin.length, 0x004e4942), bin]));
console.log(((28 + jp.length + bin.length) / 1048576).toFixed(1), 'MB');
