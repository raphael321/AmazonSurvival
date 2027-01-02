import { V, sorteio, Malha, galho, tinta } from './mudas.js';

// Palmeiras da várzea e da terra firme, em metros. O que faz uma palmeira parecer de verdade: estipe redondo com anéis,
// palmito liso e verde, folhas em idades diferentes (a nova em lança, a velha caída) e folíolos que pendem da raque.
const FINA = [0.004, 0.496, 0.626, 0.115], LARGA2 = [0.512, 0.985, 0.627, 0.093];

function folha(F, R, p, dir, L, W, ang0, ang1, cor, cel, pende, segs = 7) {
  const [u0, u1, vm, dv] = cel, o = F.p.length / 3, c = p.clone(), gira = (R() - 0.5) * 0.7, vira = (R() - 0.5) * 0.5;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, a = dir + vira * t * t, d = V(Math.cos(a), 0, Math.sin(a)), an = ang0 + (ang1 - ang0) * t ** 1.25, tg = d.clone().multiplyScalar(Math.cos(an)); tg.y = Math.sin(an);
    if (i) c.addScaledVector(tg, L / segs);
    const g = gira * t, s0 = V(-d.z, 0, d.x), n0 = d.clone().multiplyScalar(-Math.sin(an)); n0.y = Math.cos(an);
    const s = s0.clone().multiplyScalar(Math.cos(g)).addScaledVector(n0, Math.sin(g)), n = n0.clone().multiplyScalar(Math.cos(g)).addScaledVector(s0, -Math.sin(g)), k = 0.66 + 0.34 * Math.min(1, t * 2.2);
    for (const l of [-1, -0.5, 0, 0.5, 1]) {
      const q = Math.abs(l), cai = pende * (0.55 * q + 0.75 * q * q) * W, x = W * l * (1 - 0.30 * pende * q);
      F.v(c.clone().addScaledVector(s, x).addScaledVector(n, 0.12 * W * q).add(V(0, -cai, 0)), n.clone().addScaledVector(s, l * 0.75 * (0.4 + pende)).add(V(0, 0.25, 0)).normalize(), u0 + (u1 - u0) * t, vm + dv * l, cor.map((x2) => x2 * k * (q > 0.7 ? 0.94 : 1)));
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < 4; j++) { const a = o + i * 5 + j; F.i.push(a, a + 1, a + 6, a, a + 6, a + 5); }
}
// estipe: sai da touceira inclinado e apruma; engrossa no pé, onde nascem as raízes
function estipe(T, a, topo, sai, r0, r1, pe, alturaPe, cor, S = 10, N = 9) {
  const o = T.p.length / 3, pt = (t) => a.clone().lerp(topo, t).add(V(sai.x * Math.sin(t * 3.1416), 0, sai.z * Math.sin(t * 3.1416))), H = topo.y - a.y;
  for (let i = 0; i <= S; i++) {
    const t = (i / S) ** 1.35, p = pt(t), y = t * H, r = r0 + (r1 - r0) * t + pe * Math.exp(-y / alturaPe) + r0 * 0.10 * Math.sin(t * 7 + a.x * 9), k = 0.55 + 0.45 * Math.min(1, y / 1.8);
    for (let j = 0; j <= N; j++) { const b = (j / N) * 6.2832, n = V(Math.cos(b), 0, Math.sin(b)); T.v(p.clone().addScaledVector(n, r), n, j / N, y / 1.15, cor.map((x) => x * k)); }
  }
  for (let i = 0; i < S; i++) for (let j = 0; j < N; j++) { const q = o + i * (N + 1) + j; T.i.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2); }
  return pt;
}
function coroa(T, F, R, topo, d) {
  const alto = topo.clone().add(V(0, d.palmito, 0)), verde = d.verde;
  galho(T, topo.clone().add(V(0, -0.06, 0)), topo.clone().add(V(0, d.palmito * 0.45, 0)), V(0, 0, 0), d.r * 1.12, d.r * 1.32, 8, 1, () => verde); galho(T, topo.clone().add(V(0, d.palmito * 0.45, 0)), alto, V(0, 0, 0), d.r * 1.32, d.r * 0.55, 8, 2, () => verde.map((x) => x * 1.08));
  const g = R() * 6.283, n = d.folhas;
  for (let i = 0; i < n; i++) { // de cima (nova, em pé) para baixo (velha, caída)
    const t = i / (n - 1), a0 = 1.32 - 1.35 * t + (R() - 0.5) * 0.18, a1 = a0 - 0.95 - 0.55 * R() - 0.25 * t, L = d.L * (0.82 + 0.26 * Math.sin(t * 2.6 + 0.3)) * (0.92 + 0.16 * R()), k = 1.10 - 0.30 * t;
    const seca = t > 0.93 && R() < 0.6; folha(F, R, alto.clone().add(V(0, -d.palmito * 0.32 * t, 0)), g + 2.4 * i + (R() - 0.5) * 0.35, L, d.W, a0, Math.max(-1.5, a1), tinta(R, seca ? [2.3, 1.25, 0.75] : d.cor.map((x) => x * k), 0.14), d.cel, d.pende * (0.7 + 0.5 * R()), d.segs);
  }
  folha(F, R, alto, g, d.L * 0.55, d.W * 0.22, 1.5, 1.42, tinta(R, [1.5, 1.45, 0.95]), d.cel, 0.2, 2); // a folha nova ainda fechada
}
function acai() {
  const R = sorteio(5), T = new Malha(), F = new Malha();
  [[0, 0, 9.0, 11], [0.34, 0.12, 7.7, 10], [-0.28, 0.30, 6.4, 9], [-0.12, -0.36, 8.3, 10], [0.30, -0.30, 5.0, 8]].forEach(([x, z, H, folhas], i) => {
    const l = i ? 1 : 0.25, top = V(x * (2.6 + 1.4 * R()) * l + 0.2 * (R() - 0.5), H, z * (2.6 + 1.4 * R()) * l), r = 0.074 + 0.004 * H * R(), cor = [1.0, 0.97, 0.88].map((c) => c * (0.86 + 0.2 * R()));
    estipe(T, V(x, -0.25, z), top, V(x * 0.5, 0, z * 0.5), r, r * 0.76, 0.085, 0.28, cor, i === 4 ? 7 : 10);
    coroa(T, F, R, top, { r: r * 0.76, palmito: 0.55 + 0.045 * H, verde: [0.62, 0.86, 0.46], folhas, L: 1.9 + 0.09 * H, W: 0.56, cor: [1.12, 1.16, 1.0], cel: FINA, pende: 0.85, segs: 6 });
    if (i < 4) for (let k = 0; k < 2; k++) { // cachos abaixo do palmito: vassoura de fios carregados
      const a = 6.283 * R(), b = top.clone().add(V(Math.cos(a) * 0.08, -0.06, Math.sin(a) * 0.08));
      for (let j = 0; j < 7; j++) { const c = a + (R() - 0.5) * 1.5, L = 0.42 + 0.2 * R(); galho(T, b, b.clone().add(V(Math.cos(c) * L * 0.55, -L, Math.sin(c) * L * 0.55)), V(Math.cos(c) * 0.09, 0.12, Math.sin(c) * 0.09), 0.012, 0.022, 3, 2, (t) => (t > 0.3 ? [0.26, 0.16, 0.30] : [0.9, 0.7, 0.4])); }
    }
  });
  for (let i = 0; i < 26; i++) { const a = 2.4 * i, r = 0.10 + 0.34 * R(), y = 0.10 + 0.22 * R(); galho(T, V(Math.cos(a) * r, y, Math.sin(a) * r), V(Math.cos(a) * (r + 0.2 + 0.16 * R()), -0.10, Math.sin(a) * (r + 0.2 + 0.16 * R())), V(0, 0.05, 0), 0.016, 0.010, 4, 2, () => [0.95, 0.52, 0.36]); } // raízes avermelhadas do pé
  return { T: T.geo(), F: F.geo() };
}
function paxiuba() {
  const R = sorteio(13), T = new Malha(), F = new Malha(), H = 8.0, top = V(0.22, H, -0.12), cone = 1.9, cor = [0.98, 0.95, 0.86];
  const pt = estipe(T, V(0, cone - 0.55, 0), top, V(0.10, 0, 0.05), 0.125, 0.100, 0.0, 0.3, cor, 10);
  for (let i = 0; i < 15; i++) { // raízes escora: nascem em alturas diferentes e descem quase retas
    const a = 2.4 * i, y = cone - 0.5 + 0.055 * i, r = 0.62 + 0.55 * R() + 0.02 * i, p = pt(Math.max(0, (y - cone + 0.55) / (H - cone + 0.55))), b = V(p.x + Math.cos(a) * 0.09, y, p.z + Math.sin(a) * 0.09), nova = i > 12 ? 0.55 : 1;
    const e = V(Math.cos(a + 0.12) * r * nova, i > 12 ? 0.75 : -0.25, Math.sin(a + 0.12) * r * nova); galho(T, b, e, V(Math.cos(a) * 0.10, 0.06, Math.sin(a) * 0.10), 0.036, 0.026, 6, 5, (t) => (nova < 1 && t > 0.8 ? [1.4, 0.6, 0.35] : [0.80, 0.72, 0.60].map((c) => c * (0.95 - 0.35 * t))));
  }
  coroa(T, F, R, top, { r: 0.100, palmito: 1.05, verde: [0.60, 0.84, 0.56], folhas: 11, L: 2.6, W: 0.70, cor: [0.98, 1.05, 0.92], cel: LARGA2, pende: 0.6, segs: 7 });
  return { T: T.geo(), F: F.geo() };
}
export function palmeiras() {
  const a = acai(), p = paxiuba();
  return { acai__T: { geometry: a.T, matName: 'casca_anel' }, acai__F: { geometry: a.F, matName: 'folhagem' }, paxiuba__T: { geometry: p.T, matName: 'casca_anel' }, paxiuba__F: { geometry: p.F, matName: 'folhagem' } };
}
