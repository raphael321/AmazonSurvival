import * as THREE from 'three';

// Árvores jovens, mudas e camu-camu feitos por código, em metros: galhos finos com ramos de folhas
// alternadas (a folha larga do atlas), em andares, como as plantas de sombra da mata. Substituem as
// copas em bola do sub-bosque. A cor guarda 1/3 do valor (o material multiplica por 3, como no GLB).
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function sorteio(s) { return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5 | 0), ((s ^ (s >>> 13)) >>> 0) / 4294967296); }

export class Malha {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  v(p, n, u, v, c) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.c.push(c[0] / 3, c[1] / 3, c[2] / 3); return this.p.length / 3 - 1; }
  geo() {
    const g = new THREE.BufferGeometry();
    for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    g.setIndex(this.i);
    return g;
  }
}
// galho: tubo que afina, de a até b com barriga
export function galho(M, a, b, barriga, r0, r1, lados, segs, tom) {
  const eixo = b.clone().sub(a).normalize(), s = Math.abs(eixo.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), x = s.cross(eixo).normalize(), z = eixo.clone().cross(x), L = a.distanceTo(b);
  const o = M.p.length / 3, pt = (t) => a.clone().lerp(b, t).addScaledVector(barriga, 4 * t * (1 - t));
  for (let i = 0; i <= segs; i++) for (let k = 0; k <= lados; k++) {
    const t = i / segs, an = (k / lados) * 6.283, n = x.clone().multiplyScalar(Math.cos(an)).addScaledVector(z, Math.sin(an));
    M.v(pt(t).addScaledVector(n, r0 + (r1 - r0) * t), n, k / lados, (t * L) / 1.2, tom(t));
  }
  for (let i = 0; i < segs; i++) for (let k = 0; k < lados; k++) { const q = o + i * (lados + 1) + k; M.i.push(q, q + lados + 1, q + 1, q + 1, q + lados + 1, q + lados + 2); }
  return pt;
}
// ramo de folhas alternadas: fita em arco, dobrada na raque
const RAMO = [0.512, 0.985, 0.627, 0.093]; // u0, u1, v do meio, meia-altura em v (atlas folhagem)
const PINADA = [0.01, 0.49, 0.626, 0.088];
export function ramo(M, p, dir, L, W, sobe, cai, cor, cel = RAMO, segs = 3, onda = 0) {
  const d = V(Math.cos(dir), 0, Math.sin(dir)), s = V(-d.z, 0, d.x), [u0, u1, vm, dv] = cel, o = M.p.length / 3;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, c = p.clone().addScaledVector(d, L * (t - 0.12 * t * t)); c.y += sobe * Math.sin(Math.min(1, t * 1.4) * 1.571) - cai * t * t;
    const k = 0.62 + 0.38 * Math.min(1, t * 2);
    for (const l of [1, 0, -1]) {
      const q = c.clone().addScaledVector(s, l * W); if (l) q.y -= W * (0.18 + 0.25 * t - onda * Math.sin(i * 2.1 + l * 1.3 + dir * 7)); // borda ondulada nas folhas grandes
      M.v(q, V(d.x * 0.25 + s.x * l * 0.45, 0.9, d.z * 0.25 + s.z * l * 0.45).normalize(), u0 + (u1 - u0) * t, vm + dv * l, cor.map((x) => x * k));
    }
  }
  for (let i = 0; i < segs; i++) for (const j of [0, 1]) { const a = o + i * 3 + j; M.i.push(a, a + 1, a + 4, a, a + 4, a + 3); }
}
// folhas largas soltas (cacau, melastomatácea): uma folha do atlas por peça, pendendo da ponta
function leque(M, R, p, dir, L, W, cai, cor, n = 3) {
  for (let i = 0; i < n; i++) ramo(M, p, dir + (i - (n - 1) / 2) * 0.95 + (R() - 0.5) * 0.4, L * (0.75 + 0.45 * R()), W * (0.8 + 0.4 * R()), L * 0.12, L * cai * (0.6 + 0.8 * R()), tinta(R, cor), LARGA, 2);
}
export const LARGA = [0.03, 0.475, 0.874, 0.1075]; // uma folha só
// folha grande: sai do talo em pé (ang0) e verga aos poucos até ang1, em curva contínua; borda ondulada
export function lamina(M, p, dir, L, W, ang0, ang1, cor, segs = 10) {
  const d = V(Math.cos(dir), 0, Math.sin(dir)), s = V(-d.z, 0, d.x), [u0, u1, vm, dv] = LARGA, o = M.p.length / 3, c = p.clone(), A = [1, 0.5, 0, -0.5, -1];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, an = ang0 + (ang1 - ang0) * t ** 1.3, tg = d.clone().multiplyScalar(Math.cos(an)); tg.y = Math.sin(an);
    if (i) c.addScaledVector(tg, L / segs);
    const n = d.clone().multiplyScalar(-Math.sin(an)); n.y = Math.cos(an);
    const k = 0.7 + 0.3 * Math.min(1, t * 2);
    for (const l of A) {
      const calha = 0.30 * Math.abs(l) - 0.16 * l * l + 0.09 * Math.abs(l) * Math.sin(i * 1.9 + l * 2 + dir * 7);
      M.v(c.clone().addScaledVector(s, l * W * 0.97).addScaledVector(n, W * calha), n.clone().addScaledVector(s, -l * 0.42).normalize(), u0 + (u1 - u0) * t, vm + dv * l, cor.map((x) => x * k * (l ? 1 : 1.12)));
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < 4; j++) { const a = o + i * 5 + j; M.i.push(a, a + 1, a + 6, a, a + 6, a + 5); }
}
export const tinta = (R, b, v = 0.16) => { const k = 1 + (R() * 2 - 1) * v, w = R() * 0.14 - 0.05; return [b[0] * k * (1 + w), b[1] * k, b[2] * k * (1 - w)]; };

function jovem({ seed, H, larg, galhos, ini, cel, cor, inclina, raio, folha, cai = 0.45 }) {
  const R = sorteio(seed), T = new Malha(), F = new Malha(), casca = (t) => { const k = 0.5 + 0.5 * Math.min(1, t * 5); return [0.86 * k, 0.83 * k, 0.66 * k]; };
  const tronco = galho(T, V(0, -0.3, 0), V(inclina, H, inclina * 0.4), V(-inclina * 0.4, 0, 0.12), raio, raio * 0.16, 6, 6, casca);
  const Rr = sorteio(seed + 5); // o pé alarga e segura o chão com raízes curtas
  for (let k = 0; k < 5; k++) { const a = k * 1.257 + Rr() * 0.6, l = raio * (3.5 + 3.5 * Rr()); galho(T, V(Math.cos(a) * raio * 0.3, raio * (3.2 + 2 * Rr()), Math.sin(a) * raio * 0.3), V(Math.cos(a) * l, -raio * 1.1, Math.sin(a) * l), V(-Math.cos(a) * raio * 0.5, -raio * 0.5, -Math.sin(a) * raio * 0.5), raio * 0.62, raio * 0.22, 4, 3, () => [0.5, 0.5, 0.4]); }
  for (let i = 0; i < galhos; i++) {
    if (i > 1 && R() < 0.16) continue; // galho perdido: a copa não fica em andares certinhos
    const t = ini + (1 - ini) * ((i + 0.6) / galhos), a = 2.4 * i + (R() - 0.5) * 0.5, L = larg * (1.12 - 0.72 * ((t - ini) / (1 - ini)) ** 1.4) * (0.75 + 0.45 * R()), b = tronco(t);
    const e = b.clone().add(V(Math.cos(a) * L * 0.62, L * (0.10 + 0.25 * t), Math.sin(a) * L * 0.62));
    galho(T, b, e, V((R() - 0.5) * 0.10 * L, 0.10 * L, (R() - 0.5) * 0.10 * L), raio * 0.24, raio * 0.08, 4, 9, () => [0.72, 0.7, 0.55]);
    const luz = 0.62 + 0.45 * t, c = () => tinta(R, cor.map((x) => x * luz));
    if (folha) {
      leque(F, R, e, a, folha, folha * 0.3, cai, cor.map((x) => x * luz), 4);
      for (const q of [0.4, 0.7]) leque(F, R, b.clone().lerp(e, q), a + (q < 0.5 ? 1.2 : -1.2), folha * 0.9, folha * 0.27, cai, cor.map((x) => x * luz * 0.9), 2);
      continue;
    }
    ramo(F, e, a, L * 0.62, 0.15 + 0.10 * L, 0.10 * L, L * (0.22 + 0.2 * R()), c(), cel);
    for (const l of [-1, 1]) {
      const m = b.clone().lerp(e, 0.45 + 0.3 * R());
      ramo(F, m, a + l * (0.65 + 0.35 * R()), L * (0.5 + 0.18 * R()), 0.13 + 0.09 * L, 0.10 * L, L * (0.18 + 0.2 * R()), c(), cel);
      ramo(F, e, a + l * (0.55 + 0.3 * R()), L * 0.46, 0.12 + 0.08 * L, 0.07 * L, L * 0.2, c(), cel);
    }
  }
  const p = tronco(1);
  if (folha) leque(F, R, p, 0, folha, folha * 0.3, cai * 0.6, cor, 6);
  else for (let i = 0; i < 5; i++) ramo(F, p, 1.257 * i + R() * 0.4, larg * 0.42, 0.13 + 0.07 * larg, larg * 0.22, larg * 0.16, tinta(R, cor), cel);
  return { T: T.geo(), F: F.geo() };
}

// camu-camu: arbusto de vários caules finos, folhas pequenas e frutas redondas na ponta dos galhos
function camu(fruta) {
  const R = sorteio(97), T = new Malha(), F = new Malha(), B = new Malha();
  for (let i = 0; i < 9; i++) {
    const a = 2.4 * i, inc = 0.18 + 0.34 * R(), h = 0.95 + 0.55 * R(), topo = V(Math.cos(a) * inc * 1.3, h, Math.sin(a) * inc * 1.3);
    const pt = galho(T, V(Math.cos(a) * 0.06, -0.1, Math.sin(a) * 0.06), topo, V(Math.cos(a) * -0.05, 0, Math.sin(a) * -0.05), 0.02, 0.007, 4, 3, () => [1.0, 0.82, 0.62]);
    for (let j = 0; j < 6; j++) {
      const t = 0.32 + 0.68 * (j / 5), g = a + 2.4 * j, p = pt(t);
      ramo(F, p, g, 0.34 + 0.16 * R(), 0.085, 0.10, 0.12, tinta(R, [1.0 * (0.55 + 0.5 * t), 1.12 * (0.55 + 0.5 * t), 0.8]), RAMO, 2);
      if (!fruta || j < 2 || R() < 0.25) continue;
      const c = p.clone().add(V(Math.cos(g) * 0.10, -0.03, Math.sin(g) * 0.10)), e = new THREE.IcosahedronGeometry(0.030 + 0.012 * R(), 1), P = e.attributes.position, maduro = R();
      const cor = maduro > 0.35 ? [0.62, 0.035, 0.05] : [0.62, 0.30, 0.05];
      for (let k = 0; k < P.count; k++) { const n = V(P.getX(k), P.getY(k), P.getZ(k)); B.i.push(B.v(n.clone().add(c), n.normalize(), 0, 0, cor)); }
    }
  }
  return { T: T.geo(), F: F.geo(), B: fruta ? B.geo() : null };
}

// capim alto: lâminas que arqueiam até o chão, com palha seca no pé
function capimAlto(seed, n, H) {
  const R = sorteio(seed), M = new Malha();
  for (let i = 0; i < n; i++) {
    const a = R() * 6.283, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), seco = R() < 0.24, L = H * (seco ? 0.45 + 0.4 * R() : 0.6 + 0.55 * R()), abre = (seco ? 0.65 : 0.22) + 0.42 * R(), w = 0.011 + 0.009 * R();
    const b = V(d.x * 0.14 * R(), -0.06, d.z * 0.14 * R()), cor = seco ? [2.3, 1.15, 0.75] : tinta(R, [1.05, 1.0, 0.8], 0.25), o = M.p.length / 3, S = 4;
    for (let k = 0; k <= S; k++) {
      const t = k / S, c = b.clone().addScaledVector(d, L * abre * t * t); c.y += L * (t - (0.35 + 0.45 * abre) * t * t * t);
      const e = 0.28 + 0.72 * t, tom = cor.map((x) => x * e);
      for (const l of [-1, 1]) M.v(c.clone().addScaledVector(s, l * w * (1 - 0.9 * t * t)), V(d.x * 0.4 + s.x * l * 0.3, 0.85, d.z * 0.4 + s.z * l * 0.3).normalize(), 0.12 + 0.22 * t, 0.895 + 0.008 * l, tom);
    }
    for (let k = 0; k < S; k++) { const q = o + k * 2; M.i.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  }
  return M.geo();
}

// sororoca: folhas de mais de um metro, de talo comprido, abertas em leque
function sororoca(seed, n, H) {
  const R = sorteio(seed), T = new Malha(), F = new Malha();
  for (let i = 0; i < n; i++) {
    const a = 2.4 * i + R() * 0.5, abre = 0.25 + 0.55 * (i / n) + 0.15 * R(), h = H * (1 - 0.45 * (i / n)) * (0.85 + 0.25 * R()), p = V(Math.cos(a) * abre * 0.8, h * 0.55, Math.sin(a) * abre * 0.8);
    galho(T, V(Math.cos(a) * 0.07, -0.08, Math.sin(a) * 0.07), p, V(0, 0.08, 0), 0.032, 0.014, 5, 3, () => [0.75, 1.15, 0.5]);
    lamina(F, p, a, h * 0.66, h * 0.105, 1.25 - 0.5 * (i / n), 0.35 - 1.5 * (i / n) - 0.4 * R(), tinta(R, [0.80, 0.92, 0.58], 0.28));
  }
  return { T: T.geo(), F: F.geo() };
}
// helicônia: folhas de pé em touceira e cachos de brácteas vermelhas em zigue-zague
function heliconia(seed, n, H) {
  const R = sorteio(seed), T = new Malha(), F = new Malha();
  for (let i = 0; i < n; i++) {
    const a = 2.4 * i + R() * 0.7, d = 0.12 + 0.30 * R(), h = H * (0.6 + 0.4 * R()), p = V(Math.cos(a) * (d + 0.14 * h), h * 0.52, Math.sin(a) * (d + 0.14 * h));
    galho(T, V(Math.cos(a) * d, -0.06, Math.sin(a) * d), p, V(0, 0.05, 0), 0.02, 0.010, 4, 2, () => [0.7, 1.1, 0.45]);
    lamina(F, p, a + (R() - 0.5) * 0.8, h * 0.56, h * 0.078, 1.35 - 0.3 * R(), 0.5 - 1.3 * R(), tinta(R, [0.76, 0.90, 0.54], 0.3), 9);
  }
  for (let i = 0; i < 2; i++) {
    const a = 6.283 * R(), h = H * (0.45 + 0.2 * R()), b = V(Math.cos(a) * 0.1, -0.05, Math.sin(a) * 0.1), t = V(Math.cos(a) * 0.32, h, Math.sin(a) * 0.32);
    galho(T, b, t, V(0, 0, 0), 0.013, 0.009, 4, 2, () => [0.8, 1.1, 0.4]);
    for (let k = 0; k < 6; k++) ramo(F, b.clone().lerp(t, 0.70 + 0.06 * k), a + 1.57 + (k % 2) * 3.1416, 0.17 - 0.016 * k, 0.024, 0.075, 0, [2.6, 0.32, 0.4], LARGA, 2);
  }
  return { T: T.geo(), F: F.geo() };
}
// filodendro: roseta de folhas grandes junto ao chão
function filodendro(seed, n, L) {
  const R = sorteio(seed), T = new Malha(), F = new Malha();
  for (let i = 0; i < n; i++) {
    const a = 2.4 * i + R() * 0.6, t = i / n, p = V(Math.cos(a) * L * (0.25 + 0.5 * t), L * (1.05 - 0.6 * t) * (0.8 + 0.4 * R()), Math.sin(a) * L * (0.25 + 0.5 * t));
    galho(T, V(0, -0.05, 0), p, V(0, L * 0.12, 0), 0.012, 0.007, 3, 2, () => [0.7, 1.0, 0.45]);
    lamina(F, p, a, L * (0.8 + 0.3 * R()), L * 0.27, 0.45 - 0.3 * R(), -0.7 - 0.5 * R(), tinta(R, [0.72, 0.90, 0.60], 0.25), 5);
  }
  return { T: T.geo(), F: F.geo() };
}
// cipós: descem da copa, com voltas e barrigas; alguns voltam a subir sem tocar o chão
function cipos(seed, n, H) {
  const R = sorteio(seed), T = new Malha(), F = new Malha();
  for (let i = 0; i < n; i++) {
    const a = 6.283 * R(), d = 0.5 + 1.3 * R(), g = 0.012 + 0.022 * R(), solto = R() < 0.35, fase = R() * 6.283, amp = 0.05 + 0.16 * R();
    const pt = (t) => { const y = solto ? H * (1 - 2.4 * t * (1 - t)) : H * (1 - t) - 0.1 * t; return V(Math.cos(a) * d + (solto ? (t - 0.5) * 4.6 : 0) + Math.sin(t * 5.3 + fase) * amp * 1.6 + Math.sin(t * 13 + fase * 2) * amp * 0.35, y, Math.sin(a) * d + Math.cos(t * 4.1 + fase) * amp * 1.6); };
    const S = 20, gr = (k) => g * (0.85 + 0.35 * Math.sin(k * 1.7 + fase)), tomC = 0.75 + 0.5 * R(); for (let k = 0; k < S; k++) galho(T, pt(k / S), pt((k + 1) / S), V(0, 0, 0), gr(k), gr(k + 1), 4, 1, () => [0.62 * tomC, 0.58 * tomC, 0.40 * tomC]);
    if (R() < 0.6) for (let k = 0; k < 7; k++) ramo(F, pt(0.1 + 0.8 * R()), R() * 6.283, 0.26, 0.075, 0.02, 0.16, tinta(R, [0.85, 0.98, 0.7], 0.25), LARGA, 2);
  }
  return { T: T.geo(), F: F.geo() };
}
// barranco da margem: raízes lavadas pela cheia. Correm sobre a terra para +x (rio abaixo), e o objeto inteiro
// se inclina com o barranco; samambaias novas saem entre elas
function barranco(seed, n) {
  const R = sorteio(seed), T = new Malha(), F = new Malha();
  for (let i = 0; i < n; i++) {
    const z0 = (R() - 0.5) * 2.6, L = 0.7 + 1.5 * R() * R(), g = 0.008 + 0.030 * R() ** 3, fase = R() * 6.283, vai = (R() - 0.5) * 0.9, S = 10, k0 = 0.55 + 0.5 * R();
    const pt = (t) => V(-0.35 + L * t, -0.05 + 0.10 * Math.sin(Math.min(1, t * 1.6) * 3.1) + 0.03 * Math.sin(t * 9 + fase), z0 + vai * t * t + 0.07 * Math.sin(t * 7 + fase));
    for (let k = 0; k < S; k++) galho(T, pt(k / S), pt((k + 1) / S), V(0, 0, 0), g * (1 - 0.75 * k / S), g * (1 - 0.75 * (k + 1) / S), 4, 1, () => [1.15 * k0, 0.92 * k0, 0.68 * k0]);
  }
  for (let i = 0; i < 9; i++) ramo(F, V(-0.3 + 0.9 * R(), 0.02, (R() - 0.5) * 2.4), (R() - 0.5) * 2.2, 0.30 + 0.35 * R(), 0.07 + 0.04 * R(), 0.16, 0.22 + 0.2 * R(), tinta(R, [0.85, 1.0, 0.62], 0.25), PINADA, 3);
  return { T: T.geo(), F: F.geo() };
}
// arbusto que se debruça sobre a água (+x): as varas sobem, vergam com o peso e a ponta quase toca o rio
function debruca(seed, n, L, cel, cor) {
  const R = sorteio(seed), T = new Malha(), F = new Malha();
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n - 0.5) * 2.5 + (R() - 0.5) * 0.4, l = L * (0.55 + 0.5 * R()) * (1 - 0.25 * Math.abs(a)), alto = 0.30 + 0.30 * R(), cai = 0.45 + 0.45 * R(), S = 10;
    const pt = (t) => V(Math.cos(a) * l * t * (1 - 0.1 * t), -0.1 + l * (alto * Math.sin(t * 2.0) - cai * t * t * t) , Math.sin(a) * l * t);
    for (let k = 0; k < S; k++) galho(T, pt(k / S), pt((k + 1) / S), V(0, 0, 0), 0.032 * (1 - 0.85 * k / S), 0.032 * (1 - 0.85 * (k + 1) / S), 4, 1, () => [0.95, 0.86, 0.64]);
    const N = 9; for (let j = 0; j < N; j++) {
      const t = 0.22 + 0.78 * (j / (N - 1)), luz = 0.55 + 0.5 * t, lado = j === N - 1 ? 0 : (j % 2 ? 1 : -1) * (0.75 + 0.5 * R());
      ramo(F, pt(t), a + lado, l * (0.20 + 0.12 * R()), 0.07 + 0.035 * l, 0.05, l * (0.10 + 0.14 * R()), tinta(R, cor.map((x) => x * luz), 0.22), cel, 3);
    }
  }
  return { T: T.geo(), F: F.geo() };
}
// toco coberto de trepadeira: a cortina verde da beira do rio, com vãos escuros entre os panos de folha
function cortina(seed, H) {
  const R = sorteio(seed), T = new Malha(), F = new Malha(), inc = (R() - 0.5) * 0.9;
  const tr = galho(T, V(0, -0.4, 0), V(inc * 1.6, H, 0.5), V(0.35, 0, -0.25), 0.17, 0.035, 7, 7, () => [0.72, 0.67, 0.50]), pontas = [];
  for (let i = 0; i < 6; i++) { const a = i * 1.7 + R() * 1.5, l = 0.3 + 0.75 * R() * R() + 0.2 * R(), b = tr(0.42 + 0.1 * i), e = b.clone().add(V(Math.cos(a) * l, (0.5 + 0.8 * R()) * l, Math.sin(a) * l)); galho(T, b, e, V(Math.cos(a) * 0.1, -0.12, Math.sin(a) * 0.1), 0.035, 0.008, 4, 3, () => [0.72, 0.67, 0.50]); pontas.push([b, e, a]); }
  // o grosso da trepadeira sobe abraçado ao tronco, em espiral, e cobre o topo
  for (let i = 0; i < 110; i++) { const t = 0.10 + 0.92 * (i / 110), a = i * 2.4 + R(), r = 0.16 + 0.16 * R() + 0.10 * Math.sin(t * 9 + seed), c = tr(Math.min(1, t)), k = 0.55 + 0.6 * R(); ramo(F, V(c.x + Math.cos(a) * r * 0.6, c.y, c.z + Math.sin(a) * r * 0.6), a + (R() - 0.5) * 0.8, 0.2 + 0.16 * R(), 0.065 + 0.05 * R(), 0.05, 0.16 + 0.12 * R(), tinta(R, [0.86 * k, 1.0 * k, 0.62 * k], 0.2), LARGA, 2); }
  for (let i = 0; i < 13; i++) {
    const [b, e, a] = pontas[(R() * 6) | 0], p = b.clone().lerp(e, 0.15 + 0.85 * R()), cai = p.y * (0.25 + 0.68 * R()), fora = 0.15 + 0.35 * R(), an = a + (R() - 0.5) * 1.6, tomP = 0.65 + 0.55 * R(), n = 4 + Math.round(cai * 2.6);
    const pt = (t) => V(p.x + Math.cos(an) * fora * Math.sin(t * 2.2), p.y - cai * t + 0.12 * Math.sin(t * 3.1), p.z + Math.sin(an) * fora * Math.sin(t * 2.2));
    galho(T, pt(0), pt(1), V(Math.cos(an) * 0.08, 0, Math.sin(an) * 0.08), 0.010, 0.004, 3, 3, () => [0.45, 0.5, 0.3]);
    for (let j = 0; j < n; j++) { const t = (j + R() * 0.8) / n; ramo(F, pt(t), an + (j % 2 ? 1 : -1) * (0.3 + 0.9 * R()), 0.16 + 0.15 * R(), 0.055 + 0.05 * R(), 0.03, 0.14 + 0.12 * R(), tinta(R, [0.86 * tomP, 1.0 * tomP, 0.62 * tomP], 0.2), LARGA, 2); }
  }
  return { T: T.geo(), F: F.geo() };
}
// raízes à flor da terra em volta do tronco
function raizes(seed, n, L) {
  const R = sorteio(seed), T = new Malha();
  for (let i = 0; i < n; i++) {
    const a = (6.283 * (i + 0.5 * R())) / n, S = 11, comp = L * (0.6 + 0.6 * R()), curva = (R() - 0.5) * 1.7, g = 0.085 + 0.05 * R();
    const pt = (t) => { const b = a + curva * t * t, d = 0.25 + comp * t; return V(Math.cos(b) * d, 0.34 * (1 - t) ** 3 + 0.035 * Math.sin(t * 8 + i) - 0.10 * t, Math.sin(b) * d); };
    for (let k = 0; k < S; k++) { const r0 = g * (1 - 0.8 * (k / S)), r1 = g * (1 - 0.8 * ((k + 1) / S)); galho(T, pt(k / S), pt((k + 1) / S), V(0, 0, 0), r0, r1, 6, 1, () => [1.05, 0.96, 0.78]); }
  }
  return { T: T.geo() };
}

// { nome da peça: { geometry, matName } }, no mesmo formato do flora.glb
export function mudas() {
  const out = {}, poe = (sp, g, casca) => {
    out[sp + '__T'] = { geometry: g.T, matName: casca };
    if (g.F) out[sp + '__F'] = { geometry: g.F, matName: 'folhagem' };
    if (g.B) out[sp + '__B'] = { geometry: g.B, matName: 'fruta' };
  };
  poe('arvoreta', jovem({ seed: 71, H: 7.2, larg: 2.0, galhos: 15, ini: 0.34, cel: RAMO, cor: [0.92, 0.98, 0.86], inclina: 0.5, raio: 0.085 }), 'casca_rugosa');
  poe('arvoreta2', jovem({ seed: 83, H: 5.2, larg: 2.3, galhos: 12, ini: 0.38, cel: PINADA, cor: [1.35, 1.35, 1.05], inclina: -0.7, raio: 0.08 }), 'casca_escura');
  poe('muda', jovem({ seed: 44, H: 2.5, larg: 0.85, galhos: 7, ini: 0.4, cel: RAMO, cor: [0.95, 1.02, 0.85], inclina: 0.15, raio: 0.03 }), 'casca_rugosa');
  // folha larga: duas silhuetas bem diferentes das de folha em pena
  poe('arvoreta3', jovem({ seed: 29, H: 4.6, larg: 1.9, galhos: 11, ini: 0.3, cor: [0.95, 0.98, 0.8], inclina: 0.9, raio: 0.075, folha: 0.62, cai: 0.75 }), 'casca_rugosa');
  poe('arvoreta4', jovem({ seed: 57, H: 6.4, larg: 1.5, galhos: 13, ini: 0.42, cor: [1.15, 1.12, 0.8], inclina: -0.35, raio: 0.07, folha: 0.46, cai: 0.35 }), 'casca_escura');
  poe('muda2', jovem({ seed: 61, H: 1.7, larg: 0.6, galhos: 7, ini: 0.25, cor: [1.0, 1.05, 0.82], inclina: -0.2, raio: 0.022, folha: 0.36, cai: 0.5 }), 'casca_rugosa');
  poe('heliconia', heliconia(13, 9, 2.3), 'casca_palmeira');
  poe('sororoca', sororoca(17, 9, 2.7), 'casca_palmeira');
  poe('sororoca2', sororoca(52, 6, 1.7), 'casca_palmeira');
  poe('filodendro', filodendro(23, 11, 0.62), 'casca_palmeira');
  poe('filodendro2', filodendro(68, 8, 0.42), 'casca_palmeira');
  poe('cipo', cipos(31, 5, 9.5), 'casca_escura');
  poe('cipo2', cipos(77, 7, 7.5), 'casca_rugosa');
  poe('barranco', barranco(19, 30), 'casca_escura');
  poe('barranco2', barranco(64, 22), 'casca_rugosa');
  poe('debruca', debruca(37, 8, 3.0, RAMO, [0.95, 1.02, 0.78]), 'casca_rugosa');
  poe('debruca2', debruca(92, 7, 2.3, PINADA, [1.2, 1.2, 0.85]), 'casca_escura');
  poe('cortina', cortina(25, 4.6), 'casca_escura');
  poe('cortina2', cortina(73, 3.2), 'casca_rugosa');
  poe('raiz', raizes(41, 7, 2.1), 'casca_escura');
  poe('raiz2', raizes(90, 9, 1.6), 'casca_rugosa');
  out.capim__F = { geometry: capimAlto(13, 64, 1.05), matName: 'folhagem' };
  out.capim2__F = { geometry: capimAlto(38, 46, 0.72), matName: 'folhagem' };
  poe('camu', camu(true), 'casca_rugosa');
  poe('colhido', camu(false), 'casca_rugosa');
  return out;
}
