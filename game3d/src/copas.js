import { V, sorteio, Malha, galho, ramo, lamina, tinta, LARGA } from './mudas.js';

// Árvores grandes feitas por código, em metros. A copa nasce de tufos espalhados em massas irregulares; cada tufo
// procura o galho mais próximo, como a planta busca luz, e daí saem forquilhas, galhos sinuosos e furos de céu.
const CEL = { folha_a: [0, 0], folha_b: [1, 0], castanha: [2, 0], composta: [3, 0], palmada: [0, 1], ipe: [1, 1], cipo: [2, 3] };
const uvCel = (c) => { const [x, y] = CEL[c], e = 0.004; return [x / 4 + e, (y + 1) / 4 - e, (x + 1) / 4 - e, y / 4 + e]; };

function carta(M, c, x, y, cel, cor, nrm) {
  const [u0, v0, u1, v1] = uvCel(cel), o = M.p.length / 3;
  for (const [a, b, u, v] of [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]]) { const p = c.clone().addScaledVector(x, a).addScaledVector(y, b); M.v(p, nrm(p), u, v, cor); }
  M.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
}
// tufo: ramos quase deitados, claros em cima e escuros embaixo, onde a própria folhagem faz sombra
function tufo(F, R, c, r, n, meia, cels, cor, centro, luz) {
  const S = V(r * 0.94, r * 0.72, r * 0.94), nr = (p) => p.clone().sub(centro).normalize().multiplyScalar(0.45).add(p.clone().sub(c).divide(S).multiplyScalar(0.6)).add(V(0, 0.35, 0)).normalize();
  const g = R() * 6.283;
  for (let i = 0; i < n; i++) {
    const h = 1 - ((i + 0.5) / n) * 1.55, q = Math.sqrt(Math.max(0, 1 - h * h)), a = g + 2.4 * i + (R() - 0.5) * 0.5, f = 0.45 + 0.62 * R(), d = V(Math.cos(a) * q, h, Math.sin(a) * q), p = c.clone().add(d.clone().multiply(S).multiplyScalar(f));
    const eixo = V(d.x * 0.75 + (R() - 0.5) * 0.9, 0.75 + 0.4 * R(), d.z * 0.75 + (R() - 0.5) * 0.9).normalize(), x = V(-eixo.z, 0, eixo.x + 1e-4).normalize(), y = eixo.clone().cross(x), t = R() * 6.283, s = meia * (0.72 + 0.5 * R());
    const X = x.clone().multiplyScalar(Math.cos(t) * s).addScaledVector(y, Math.sin(t) * s), Y = y.clone().multiplyScalar(Math.cos(t) * s).addScaledVector(x, -Math.sin(t) * s);
    const k = luz * (0.42 + 0.66 * Math.min(1, Math.max(0, 0.5 + 0.62 * h * f)));
    carta(F, p, X, Y, cels[(R() * cels.length) | 0], tinta(R, cor.map((q2) => q2 * k), 0.13), nr);
  }
  // ramos soltos que passam da borda: quebram a silhueta e deixam o céu aparecer entre as folhas
  for (let i = 0; i < 6; i++) {
    const b = g + 1.047 * i + (R() - 0.5) * 0.8, h = 0.55 - 0.9 * R(), q = Math.sqrt(1 - h * h), p = c.clone().add(V(Math.cos(b) * q, h, Math.sin(b) * q).multiply(S).multiplyScalar(0.80)), L = r * (0.42 + 0.30 * R()), k = luz * (0.62 + 0.30 * Math.max(0, h + 0.3));
    ramo(F, p, b + (R() - 0.5) * 0.7, L, L * 0.24, L * 0.22 * h, L * (0.15 + 0.35 * R()), tinta(R, cor.map((q2) => q2 * k * 1.1), 0.16), cels[0] === 'composta' ? [0.01, 0.49, 0.626, 0.088] : [0.512, 0.985, 0.627, 0.093], 2);
  }
}
// sapopema: parede fina que sai do tronco, de perfil côncavo e planta torta, com a crista arredondada
function sapopema(T, R, ang, L, H, esp, r0, tom) {
  const N = 7, vira = (R() - 0.5) * 0.7, o = T.p.length / 3;
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = ang + vira * t * t, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), c = d.clone().multiplyScalar(r0 * 0.55 + (L - r0 * 0.55) * t), h = H * (1 - t) ** 1.9 + 0.10 * (1 - t), e = esp * (1.25 - 0.6 * t);
    [[-1, -0.3, 1.5], [-1, h * 0.55, 1], [-0.55, h * 0.94, 0.8], [0, h, 0.5], [0.55, h * 0.94, 0.8], [1, h * 0.55, 1], [1, -0.3, 1.5]].forEach(([l, y, k]) => T.v(c.clone().addScaledVector(s, l * e * k * 0.5).add(V(0, y, 0)), s.clone().multiplyScalar(l || 0.01).add(V(d.x * 0.25, Math.abs(l) < 0.7 ? 0.9 : 0.12, d.z * 0.25)).normalize(), (L * t) / 1.4, y / 1.4, tom(y)));
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < 6; j++) { const q = o + i * 7 + j; T.i.push(q, q + 1, q + 8, q, q + 8, q + 7); }
}
// tronco em curva suave, pé alargado e seção com caneluras embaixo
function tronco(T, { H, curva, r0, r1, pe, canelas = 5, R, tom }) {
  const f1 = R() * 6.283, f2 = R() * 6.283, S = 12, N = 11, o = T.p.length / 3;
  const pt = (t) => V(curva[0] * t * t + 0.02 * H * Math.sin(t * 4.2 + f1) * t, H * t, curva[1] * t * t + 0.02 * H * Math.sin(t * 3.6 + f2) * t);
  const rd = (t) => r1 + (r0 - r1) * (1 - t) ** 1.3 + pe * Math.exp(-t * H / 0.75), rep = Math.max(1, Math.round((6.283 * r0) / 1.4));
  for (let i = 0; i <= S; i++) {
    const t = (i / S) ** 1.6, y0 = i ? 0 : -0.4, p = pt(t);
    for (let k = 0; k <= N; k++) {
      const a = (k / N) * 6.283, r = rd(t) * (1 + 0.22 * Math.exp(-t * H / 1.6) * Math.cos(a * canelas + f1) + 0.05 * Math.sin(a * 2 + t * 9 + f2)), n = V(Math.cos(a), 0.05, Math.sin(a)).normalize();
      T.v(V(p.x + Math.cos(a) * r, p.y + y0, p.z + Math.sin(a) * r), n, (k / N) * rep, (H * t) / 1.4, tom(H * t));
    }
  }
  for (let i = 0; i < S; i++) for (let k = 0; k < N; k++) { const q = o + i * (N + 1) + k; T.i.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2); }
  return { pt, rd };
}

function arvore(d) {
  const R = sorteio(d.seed), T = new Malha(), F = new Malha(), base = d.casca, lado = d.lado || 0.8;
  const tom = (y) => { const k = 0.62 + 0.38 * Math.min(1, Math.max(0, (y + 0.3) / 2.5)); return base.map((c) => c * k); };
  const tr = tronco(T, { ...d, R, tom });
  for (let i = 0; i < (d.sapo?.[0] || 0); i++) sapopema(T, R, (6.283 * i) / d.sapo[0] + (R() - 0.5) * 0.6, d.sapo[1] * (0.65 + 0.5 * R()), d.sapo[2] * (0.6 + 0.55 * R()), d.sapo[3], d.r0, tom);
  // tufos: pontos nas massas da copa, afastados uns dos outros
  const tufos = [], rt = d.tufo;
  for (const [cx, cy, cz, rx, ry, rz, n] of d.massas) {
    let k = 0;
    for (let j = 0; j < 400 && k < n; j++) {
      const h = 1 - 1.35 * R(), a = R() * 6.283, q = Math.sqrt(Math.max(0, 1 - h * h)), f = 0.62 + 0.42 * R(), p = V(cx + Math.cos(a) * q * rx * f, cy + h * ry * f, cz + Math.sin(a) * q * rz * f);
      if (tufos.some((o) => Math.hypot(o.p.x - p.x, (o.p.y - p.y) * 1.7, o.p.z - p.z) < rt * d.vao * 1.13)) continue;
      tufos.push({ p, r: rt * (0.72 + 0.55 * R()) }); k++;
    }
  }
  const topo = tr.pt(1), centro = tufos.reduce((s, t) => s.add(t.p), V(0, 0, 0)).divideScalar(tufos.length); centro.y -= 1.2;
  const nos = []; let ant = -1;
  for (const t of [0.80, 0.90, 1]) { nos.push({ p: tr.pt(t), pai: ant, n: 0, dist: (t - 1) * 2, tronco: true }); ant = nos.length - 1; }
  tufos.sort((a, b) => a.p.distanceTo(topo) - b.p.distanceTo(topo));
  for (const t of tufos) {
    const fim = t.p.clone().add(V(0, -t.r * 0.28, 0));
    let m = 0, melhor = 1e9;
    nos.forEach((q, i) => { const v = fim.clone().sub(q.p), L = v.length(), custo = L * (1 + 0.8 * Math.max(0, -v.y / (L + 1e-3))) + 0.42 * q.dist + (q.folha ? 0.6 : 0); if (custo < melhor && L > 0.3) { melhor = custo; m = i; } });
    const a = nos[m], L = a.p.distanceTo(fim), S = L > 2.6 ? 4 : 3, z1 = V(R() - 0.5, R() * 0.3, R() - 0.5).multiplyScalar(0.30 * L), z2 = V(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(0.12 * L);
    let pai = m;
    for (let k = 1; k <= S; k++) { const u = k / S, p = a.p.clone().lerp(fim, u).addScaledVector(z1, Math.sin(u * 3.14)).addScaledVector(z2, Math.sin(u * 6.28)); nos.push({ p, pai, n: 0, dist: a.dist + L * u, folha: k === S }); pai = nos.length - 1; }
    for (let q = pai; q >= 0; q = nos[q].pai) nos[q].n++;
  }
  const grosso = (q) => Math.min(d.r1 * 0.86, d.galho * q.n ** 0.52);
  for (const q of nos) {
    if (q.pai < 0 || q.tronco) continue;
    const p = nos[q.pai], r1 = grosso(q), r0 = p.tronco ? Math.min(d.r1 * 0.8, r1 * 1.45) : Math.min(grosso(p), r1 * 1.35), k = (0.80 + 0.10 * R()) * (0.58 + 0.42 * Math.exp(-Math.max(0, q.dist) / 1.4));
    galho(T, p.p, q.p, V(0, 0, 0), r0, r1, r1 > 0.09 ? 6 : r1 > 0.045 ? 4 : 3, 1, () => base.map((c) => c * k)); // galho dentro da copa vive na sombra
  }
  let z0 = 1e9, z1 = -1e9; for (const t of tufos) { z0 = Math.min(z0, t.p.y); z1 = Math.max(z1, t.p.y); }
  for (const t of tufos) tufo(F, R, t.p, t.r * 0.94, Math.round(d.cartas * 0.80), d.meia * 0.84, d.cels, d.cor, centro, 0.70 + 0.36 * (t.p.y - z0) / (z1 - z0 + 0.01));
  // epífitas: aráceas que sobem pelo tronco e bromélias nas forquilhas
  for (let i = 0; i < (d.trepa || 0); i++) {
    const y = 0.5 + (i / d.trepa) * d.trepaAte, t = y / d.H, a = lado + (R() - 0.5) * 1.9, p = tr.pt(t), r = tr.rd(t), q = V(p.x + Math.cos(a) * r * 0.95, y, p.z + Math.sin(a) * r * 0.95), k = 0.62 + 0.4 * R(), L = 0.24 + 0.24 * R();
    lamina(F, q, a + (R() - 0.5) * 0.8, L, L * 0.33, 0.5 + 0.4 * R(), -1.0 - 0.4 * R(), tinta(R, [0.74 * k, 0.94 * k, 0.60 * k], 0.2), 3);
  }
  for (let i = 0; i < (d.bromelias || 0); i++) {
    const g = nos[3 + ((R() * (nos.length - 3)) | 0)], b = i ? g.p.clone().lerp(nos[Math.max(0, g.pai)].p, 0.5).add(V(0, 0.06, 0)) : tr.pt(0.62).add(V(Math.cos(lado) * tr.rd(0.62), 0, Math.sin(lado) * tr.rd(0.62)));
    for (let k = 0; k < 8; k++) lamina(F, b, 0.785 * k + R() * 0.4, 0.42 + 0.2 * R(), 0.030, 1.2, 0.0 - 0.5 * R(), k ? tinta(R, [0.95, 1.05, 0.7]) : [2.2, 0.5, 0.4], 3);
  }
  for (let i = 0; i < (d.cortinas || 0); i++) {
    const t = tufos[(R() * tufos.length) | 0], h = 0.8 + 1.3 * R(), a = R() * 6.283, c = t.p.clone().add(V((R() - 0.5) * t.r, -t.r * 0.3 - h, (R() - 0.5) * t.r));
    carta(F, c, V(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55), V(0, h, 0), 'cipo', tinta(R, [0.62, 0.68, 0.52]), (p) => p.clone().sub(centro).setY(0.5).normalize());
  }
  return { T: T.geo(), F: F.geo() };
}

// embaúba: candelabro de galhos que sobem em curva, com as folhas em guarda-chuva só nas pontas
function embauba() {
  const R = sorteio(53), T = new Malha(), F = new Malha(), cinza = [0.95, 0.95, 0.88], tom = (y) => cinza.map((c) => c * (0.6 + 0.4 * Math.min(1, (y + 0.3) / 2)));
  const tr = tronco(T, { H: 7.6, curva: [0.5, -0.3], r0: 0.15, r1: 0.07, pe: 0.10, canelas: 3, R, tom }), pontas = [[tr.pt(1), 1]];
  for (let i = 0; i < 7; i++) {
    const t = 0.56 + 0.055 * i, b = tr.pt(t), a = 2.4 * i + (R() - 0.5) * 0.6, L = 1.7 - 0.14 * i + 0.5 * R(), e = b.clone().add(V(Math.cos(a) * L, L * (0.55 + 0.35 * R()), Math.sin(a) * L));
    galho(T, b, e, V(Math.cos(a) * 0.12 * L, -0.16 * L, Math.sin(a) * 0.12 * L), 0.050, 0.030, 5, 5, () => cinza.map((c) => c * 0.85)); pontas.push([e, 0.85]);
  }
  for (const [p, k] of pontas) for (let j = 0; j < 7; j++) {
    const a = 2.4 * j + R(), L = (0.45 + 0.35 * R()) * k, sobe = 0.30 - 0.05 * j, c = p.clone().add(V(Math.cos(a) * L, sobe * L + 0.12, Math.sin(a) * L)), cor = tinta(R, [0.86, 1.0, 0.8].map((x) => x * (0.8 + 0.3 * R())), 0.15), s = 0.40 * k * (0.8 + 0.4 * R());
    galho(T, p, c, V(0, 0.05, 0), 0.010, 0.006, 3, 1, () => [0.8, 0.95, 0.5]);
    // folha palmada aberta em 8 dedos, que vergam nas pontas
    for (let q = 0; q < 7; q++) ramo(F, c, a + q * 0.898 + 0.2 * R(), s * (0.85 + 0.3 * R()), s * 0.17, 0.02, s * (0.35 + 0.3 * R()), cor, LARGA, 1);
  }
  return { T: T.geo(), F: F.geo() };
}

// tronco (H até a forquilha), massas da copa [x, y, z, raio x, raio y, raio z, tufos]
const ESPECIES = {
  sumauma: { seed: 11, H: 17, curva: [0.9, -0.5], r0: 0.80, r1: 0.52, pe: 0.35, canelas: 6, sapo: [6, 3.6, 4.6, 0.17], casca: [1.02, 1.0, 0.94], galho: 0.085, tufo: 1.75, vao: 1.05, cartas: 15, meia: 0.92, cels: ['palmada', 'folha_a'], cor: [1.02, 1.06, 0.96], massas: [[-3.4, 19.6, 1.0, 4.8, 2.6, 4.6, 13], [4.0, 21.0, -1.6, 4.4, 2.9, 4.6, 13], [0.4, 23.8, 0.4, 3.6, 2.1, 3.6, 9]], bromelias: 4, casc: 'casca_clara' },
  castanheira: { seed: 23, H: 16, curva: [-0.6, 0.5], r0: 0.56, r1: 0.34, pe: 0.22, canelas: 7, casca: [0.88, 0.84, 0.76], galho: 0.062, tufo: 1.45, vao: 1.05, cartas: 15, meia: 0.80, cels: ['castanha'], cor: [1.0, 1.08, 0.92], massas: [[0.4, 18.4, 0.2, 3.8, 2.8, 3.6, 12], [-0.8, 21.9, 0.5, 3.0, 2.5, 3.0, 10], [2.6, 15.6, -1.7, 1.8, 1.4, 1.8, 3]], bromelias: 2, casc: 'casca_escura' },
  angelim: { seed: 37, H: 9.8, curva: [0.8, 0.3], r0: 0.40, r1: 0.24, pe: 0.20, canelas: 5, casca: [1.0, 0.92, 0.82], galho: 0.046, tufo: 1.25, vao: 1.08, cartas: 14, meia: 0.74, cels: ['composta', 'composta', 'folha_b'], cor: [1.12, 1.12, 0.95], massas: [[-1.7, 11.4, 0.8, 2.9, 2.0, 2.8, 9], [2.5, 12.6, -0.8, 2.7, 2.1, 2.7, 9], [0.4, 14.7, 0.3, 2.1, 1.5, 2.1, 6]], bromelias: 1, casc: 'casca_rugosa' },
  angelim2: { seed: 39, H: 10.6, curva: [-1.0, 0.7], r0: 0.44, r1: 0.25, pe: 0.24, canelas: 4, sapo: [5, 1.7, 2.1, 0.10], casca: [0.98, 0.90, 0.80], galho: 0.048, tufo: 1.2, vao: 1.08, cartas: 14, meia: 0.72, cels: ['composta', 'folha_b'], cor: [1.05, 1.12, 0.92], massas: [[-1.4, 12.2, 0.8, 2.5, 2.3, 2.5, 9], [-0.6, 15.3, 0.6, 2.0, 2.0, 2.0, 8], [2.2, 10.7, -1.5, 1.6, 1.4, 1.6, 4]], trepa: 26, trepaAte: 5.2, lado: 1.1, bromelias: 2, casc: 'casca_rugosa' },
  matamata: { seed: 41, H: 8.8, curva: [0.4, -0.7], r0: 0.38, r1: 0.23, pe: 0.18, canelas: 5, casca: [0.90, 0.92, 0.76], galho: 0.046, tufo: 1.2, vao: 1.04, cartas: 15, meia: 0.72, cels: ['folha_a', 'folha_b'], cor: [0.95, 1.0, 0.9], massas: [[0.2, 10.2, -0.5, 2.9, 2.2, 2.8, 11], [0.7, 13.0, -0.8, 2.1, 2.0, 2.1, 8], [-2.0, 8.7, 1.3, 1.6, 1.3, 1.6, 4]], trepa: 34, trepaAte: 6.2, lado: 4.2, bromelias: 3, cortinas: 5, casc: 'casca_escura' },
  matamata2: { seed: 47, H: 8.0, curva: [1.5, 0.6], r0: 0.40, r1: 0.24, pe: 0.20, canelas: 4, sapo: [4, 1.3, 1.5, 0.10], casca: [0.92, 0.92, 0.78], galho: 0.048, tufo: 1.2, vao: 1.05, cartas: 15, meia: 0.72, cels: ['folha_b', 'folha_a'], cor: [0.98, 1.0, 0.86], massas: [[2.8, 10.0, 1.2, 2.4, 2.0, 2.4, 9], [-0.6, 12.2, 0.0, 2.5, 2.3, 2.4, 10]], trepa: 18, trepaAte: 3.6, lado: 2.6, bromelias: 2, cortinas: 3, casc: 'casca_escura' },
  ipe: { seed: 29, H: 9.2, curva: [-0.5, -0.4], r0: 0.33, r1: 0.20, pe: 0.16, canelas: 5, casca: [0.96, 0.92, 0.84], galho: 0.042, tufo: 1.1, vao: 1.10, cartas: 13, meia: 0.62, cels: ['ipe'], cor: [1.15, 1.12, 1.0], massas: [[-0.9, 11.2, 0.4, 2.5, 2.0, 2.4, 9], [0.8, 13.5, -0.5, 1.9, 1.8, 1.9, 7]], casc: 'casca_rugosa' },
  igapo: { seed: 31, H: 4.4, curva: [0.7, 0.5], r0: 0.46, r1: 0.26, pe: 0.30, canelas: 6, sapo: [6, 1.1, 1.3, 0.11], casca: [0.88, 0.85, 0.76], galho: 0.050, tufo: 1.15, vao: 1.02, cartas: 14, meia: 0.72, cels: ['folha_a', 'castanha'], cor: [1.05, 1.08, 0.98], massas: [[-1.6, 6.4, 0.7, 2.6, 1.6, 2.5, 9], [2.0, 7.2, -0.4, 2.6, 1.8, 2.5, 9], [0.3, 9.0, 0.3, 1.8, 1.4, 1.8, 5]], bromelias: 4, cortinas: 3, casc: 'casca_rugosa' },
};

export function copas() {
  const out = {};
  for (const [sp, d] of Object.entries(ESPECIES)) { const g = arvore(d); out[sp + '__T'] = { geometry: g.T, matName: d.casc }; out[sp + '__F'] = { geometry: g.F, matName: 'folhagem' }; }
  const e = embauba(); out.embauba__T = { geometry: e.T, matName: 'casca_clara' }; out.embauba__F = { geometry: e.F, matName: 'folhagem' };
  return out;
}
