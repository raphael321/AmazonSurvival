import * as THREE from 'three';
import { smooth } from './amazonia.js';
import { rng } from '../../game/src/engine/math.js';

// Volume do barranco do rio: beirada presa pelas raízes que avança sobre o vazio, parede comida por baixo em
// camadas, rachaduras entre os blocos e torrões caídos no pé. É só malha por cima do terreno: a altura em que
// se anda (field.H) não muda. Tudo depende só da posição no mundo, então pedaços vizinhos se encontram sem emenda.

const MALHA = 1024 / 80; // passo da malha do chão no detalhe de perto (terrain3d.js)
const NIVEL = 2, SOBRA = 12, GROSSO = 4; // cota que se segue; casas a mais em volta do pedaço; peneira larga

// altura sobre os mesmos triângulos do chão de perto, com a beirada por cima quando houver
export class Chao {
  constructor(field) { this.f = field; this.g = new Map(); this.topo = new Map(); }
  v(i, j) { const k = i * 1e6 + j; let h = this.g.get(k); if (h === undefined) this.g.set(k, h = this.f.H(i * MALHA, j * MALHA)); return h; }
  terra(x, y) {
    const a = x / MALHA, b = y / MALHA, i = Math.floor(a), j = Math.floor(b), u = a - i, w = b - j;
    if (u + w < 1) { const o = this.v(i, j); return o + (this.v(i + 1, j) - o) * u + (this.v(i, j + 1) - o) * w; }
    const o = this.v(i + 1, j + 1); return o + (this.v(i, j + 1) - o) * (1 - u) + (this.v(i + 1, j) - o) * (1 - w);
  }
  marca(x, y, z) { const i = Math.round(x / 4), j = Math.round(y / 4); for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const k = (i + c) * 1e6 + j + b, a = this.topo.get(k); if (a === undefined || z > a) this.topo.set(k, z); } }
  z(x, y) { const h = this.terra(x, y), t = this.topo.size ? this.topo.get(Math.round(x / 4) * 1e6 + Math.round(y / 4)) : undefined; return t === undefined || t < h ? h : t; }
}

const acaso = (i, j, s) => { let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function ruido(x, y, z, s) { // -1..1
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k);
  const c = (a, b, d) => acaso(i + a + (k + d) * 57, j + b + (k + d) * 131, s), m = (a, b, t) => a + (b - a) * t;
  return 2 * m(m(m(c(0, 0, 0), c(1, 0, 0), u), m(c(0, 1, 0), c(1, 1, 0), u), v), m(m(c(0, 0, 1), c(1, 0, 1), u), m(c(0, 1, 1), c(1, 1, 1), u), v), w) - 1;
}
// bloco de terra em que o ponto cai: sorteio do bloco e distância até a rachadura mais perto
/** 0..1: onde a margem fica à mostra e a beirada avança mais; ali as plantas dão lugar (flora.js). */
export const barrancoNu = (x, y) => smooth(-0.30, 0.15, ruido(x / 190, y / 190, 0, 21));
function bloco(x, y, BLOCO = 46) {
  const i = Math.floor(x / BLOCO), j = Math.floor(y / BLOCO); let d1 = 1e9, d2 = 1e9, a = 0, b = 0;
  for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
    const d = Math.hypot((i + p + 0.15 + 0.7 * acaso(i + p, j + q, 5)) * BLOCO - x, (j + q + 0.15 + 0.7 * acaso(i + p, j + q, 6)) * BLOCO - y);
    if (d < d1) { d2 = d1; d1 = d; a = i + p; b = j + q; } else if (d < d2) d2 = d;
  }
  return { a, b, r: acaso(a, b, 7), r2: acaso(a, b, 8), r3: acaso(a, b, 9), fenda: d2 - d1 };
}

// linhas da margem (altura NIVEL) em volta do pedaço, terra sempre do mesmo lado
function* linhas(chao, i0, j0, n) {
  const seg = new Map(), pt = new Map(), alto = (i, j) => chao.v(i, j) > NIVEL;
  const nota = (i, j, v) => { // cruzamento na aresta que sai de (i, j): v = 0 para leste, 1 para sul
    const k = (i * 1e5 + j) * 2 + v; if (!pt.has(k)) { const a = chao.v(i, j), b = v ? chao.v(i, j + 1) : chao.v(i + 1, j), t = (NIVEL - a) / (b - a); pt.set(k, [(i + (v ? 0 : t)) * MALHA, (j + (v ? t : 0)) * MALHA]); }
    return k;
  };
  for (let J = Math.floor(j0 / GROSSO); J <= (j0 + n) / GROSSO; J++) { yield; for (let I = Math.floor(i0 / GROSSO); I <= (i0 + n) / GROSSO; I++) {
    let mn = 1e9, mx = -1e9;
    for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) { const h = chao.v((I + a) * GROSSO, (J + b) * GROSSO); mn = Math.min(mn, h); mx = Math.max(mx, h); }
    if (mn > NIVEL + 22 || mx < NIVEL - 16) continue;
    for (let j = J * GROSSO; j < (J + 1) * GROSSO; j++) for (let i = I * GROSSO; i < (I + 1) * GROSSO; i++) {
      const A = alto(i, j), B = alto(i + 1, j), C = alto(i + 1, j + 1), D = alto(i, j + 1), m = A | (B << 1) | (C << 2) | (D << 3);
      if (m === 0 || m === 15) continue;
      const N = () => nota(i, j, 0), L = () => nota(i + 1, j, 1), S = () => nota(i, j + 1, 0), O = () => nota(i, j, 1), liga = (a, b) => seg.set(a, b);
      // terra à direita de quem anda (x leste, y sul)
      if (m === 1) liga(N(), O()); else if (m === 2) liga(L(), N()); else if (m === 3) liga(L(), O()); else if (m === 4) liga(S(), L());
      else if (m === 5) { liga(N(), O()); liga(S(), L()); } else if (m === 6) liga(S(), N()); else if (m === 7) liga(S(), O()); else if (m === 8) liga(O(), S());
      else if (m === 9) liga(N(), S()); else if (m === 10) { liga(L(), N()); liga(O(), S()); } else if (m === 11) liga(L(), S()); else if (m === 12) liga(O(), L());
      else if (m === 13) liga(N(), L()); else liga(O(), N());
    }
  } }
  const chega = new Set(seg.values()), out = [], usado = new Set();
  const segue = (k) => { const l = []; while (k !== undefined && !usado.has(k)) { usado.add(k); l.push(pt.get(k)); k = seg.get(k); } l.fecha = k !== undefined && l.length > 6 && pt.get(k) === l[0]; if (l.length > 6) out.push(l); };
  for (const k of seg.keys()) if (!chega.has(k)) segue(k);
  for (const k of seg.keys()) if (!usado.has(k)) segue(k);
  return out;
}

const CAMADAS = 11, CASAS = 3, g0 = {}, noLimite = (v) => Math.max(0, Math.min(CASAS - 1, Math.floor(v * CASAS)));
/** Malha do barranco do pedaço (ci, cj), em fatias. Anota em chao a altura da beirada. Devolve { malhas, beiras } ou null. */
export function* barrancoDoPedaco(field, ci, cj, lado, chao, livre) {
  const V = { p: [], n: [], c: [], s: [], m: [], casas: Array.from({ length: CASAS * CASAS }, () => ({ i: [], u: [], m: [], t: [], j: [], h: [] })) }, x0 = ci * lado, y0 = cj * lado, dentro = (x, y) => x >= x0 && y >= y0 && x < x0 + lado && y < y0 + lado, beiras = [];
  const casas = Math.round(lado / MALHA), ls = yield* linhas(chao, ci * casas - SOBRA, cj * casas - SOBRA, casas + 2 * SOBRA);
  yield;
  for (const l of ls) {
    // rumo da água e beirada de cada ponto da margem
    const E = [];
    for (let k = 0; k < l.length; k++) {
      const [x, y] = l[k];
      let gx = chao.terra(x + 20, y) - chao.terra(x - 20, y), gy = chao.terra(x, y + 20) - chao.terra(x, y - 20); const g = Math.hypot(gx, gy) || 1;
      gx /= -g; gy /= -g;
      let melhor = -1e9, dc = 6, hc = 0;
      for (let d = 6; d <= 66; d += 6) { const h = chao.terra(x - gx * d, y - gy * d); if (h - 0.62 * d > melhor) { melhor = h - 0.62 * d; dc = d; hc = h; } if (h > 35) break; }
      E.push({ x, y, ox: gx, oy: gy, dc, f: smooth(11, 20, hc) * smooth(0.42, 0.75, (hc - NIVEL) / dc) * livre(x - gx * dc, y - gy * dc) });
      if (k % 24 === 23) yield;
    }
    // alisa ao longo da margem; meio passo entre um ponto e outro
    const n = l.length, W = [1, 2, 3, 2, 1], est = [], de = (k) => (l.fecha ? (k + n) % n : Math.max(0, Math.min(n - 1, k))); // ilha ou lagoa: a volta fecha
    const S = E.map((e, k) => { const o = { x: 0, y: 0, ox: 0, oy: 0, dc: 0, f: 0 }; let sw = 0; for (let q = -2; q <= 2; q++) { const a = E[de(k + q)], w = W[q + 2]; sw += w; for (const c in o) o[c] += a[c] * w; } for (const c in o) o[c] /= sw; return o; });
    for (let k = 0; k < n; k++) for (let q = 0; q < 2; q++) { if (q && k === n - 1 && !l.fecha) break; const a = S[k], b = S[de(k + 1)], t = q / 2, o = {}; for (const c in a) o[c] = a[c] + (b[c] - a[c]) * t; const m = Math.hypot(o.ox, o.oy) || 1; o.ox /= m; o.oy /= m; est.push(o); }
    if (l.fecha) est.push(est[0]);
    // corte de cada ponto: [afastamento da beirada, altura, claridade, topo 0..1]
    const PTS = 9 + CAMADAS, linha = [];
    for (let k = 0; k < est.length; k++) {
      const e = est[k];
      if (k % 10 === 9) yield;
      if (e.f < 0.03 || !(e.x > x0 - 60 && e.y > y0 - 60 && e.x < x0 + lado + 60 && e.y < y0 + lado + 60)) { linha.push(null); continue; }
      const cx = e.x - e.ox * e.dc, cy = e.y - e.oy * e.dc, b = bloco(cx, cy), zc = chao.terra(cx, cy), G = (d) => chao.terra(cx + e.ox * d, cy + e.oy * d);
      const ralo = barrancoNu(cx, cy), caiu = b.r < 0.24, inteiro = smooth(0.5, 6, b.fenda);
      const a = Math.min((caiu ? 4 : 11 + 13 * b.r2) * (0.60 + 0.40 * inteiro) * (0.45 + 0.55 * ralo), e.dc * 0.95) * e.f, esp = (4 + 5 * b.r3) * (0.6 + 0.4 * inteiro), baixa = (1 - e.f) * 12 + (1 - inteiro) * 1.6 + (caiu ? 3.5 : 3 * b.r3 * b.r3);
      const P = [[-20, G(-20) - 4, 1, 1], [-11, G(-11) - 0.5 - 0.8 * baixa, 1, 1], [-4, G(-4) + 0.35 - 0.9 * baixa, 1, 1], [0.35 * a, zc + 0.2 - baixa, 1, 1], [0.78 * a, zc - 1 - 0.05 * a - baixa, 0.96, 0.95], [0.97 * a, zc - 2.4 - 0.08 * a - baixa, 0.9, 0.6], [a + 0.8, zc - 3.5 - 0.5 * esp - baixa, 0.74, 0.1], [0.95 * a, zc - 5.5 - esp - baixa, 0.60, 0], [0.66 * a, zc - 7.5 - esp - baixa, 0.46, 0]];
      // parede: segue o terreno para baixo, com camadas duras que sobram e moles que a água comeu
      const z0 = Math.min(zc - 9 - esp - baixa, zc * 0.72); let d = 0;
      for (let q = 0; q < CAMADAS; q++) {
        const t = q / (CAMADAS - 1), z = z0 + (-11 - z0) * t; while (d < 70 && G(d) > z) d += 1.5;
        // cada camada tem a sua dureza e as suas próprias rachaduras: o que sobra são blocos, não almofadas
        const w = (z + 7 * ruido(cx / 85, cy / 85, 3, 23) + 1.6 * ruido(cx / 17, cy / 17, 5, 27)) / 6.5, li = Math.floor(w), c = bloco(cx + li * 131, cy + li * 77, 21), some = smooth(-4, -11, z);
        const dura = (0.25 + 0.75 * acaso(li, Math.round(cx / 400), 29)) * (0.35 + 0.65 * c.r) * smooth(0, 0.22, w - li) * smooth(0.3, 2.6, c.fenda);
        P.push([d + (0.4 + 9 * dura * (0.5 + 0.5 * inteiro)) * e.f - (1 - e.f) * 7 - 7 * some, z, (0.62 + 0.48 * smooth(0, 0.5, t)) * (0.72 + 0.38 * dura) * (0.70 + 0.30 * inteiro), 0]);
      }
      const v = [];
      for (let q = 0; q < PTS; q++) {
        const [dd, z, luz, topo] = P[q], px = cx + e.ox * dd, py = cy + e.oy * dd, forca = q < 2 ? 0 : (q < 5 ? 0.7 : 1.7) * e.f;
        const n1 = ruido(px / 13, py / 13, z / 9, 31) + 0.55 * ruido(px / 5.5, py / 5.5, z / 5, 33), n2 = ruido(px / 11 + 40, py / 11, z / 8, 35);
        v.push([px + e.ox * n1 * forca, z + n2 * forca * 0.8, py + e.oy * n1 * forca, luz, topo]);
      }
      linha.push(v);
      for (let q = 2; q < 6; q++) chao.marca(v[q][0], v[q][2], v[q][1]);
      if (q0(e, dentro)) beiras.push({ x: cx + e.ox * a * 0.8, y: cy + e.oy * a * 0.8, z: zc - 6 - esp - baixa, a, ox: e.ox, oy: e.oy, f: e.f });
    }
    const casa = (x, y) => V.casas[noLimite((y - y0) / lado) * CASAS + noLimite((x - x0) / lado)];
    faixa(V, linha, PTS, est, dentro, field, chao, casa);
    yield;
    // torrões no pé: caem onde a beirada desabou
    for (let k = 0; k < est.length; k++) {
      const e = est[k], r = acaso(Math.round(e.x * 2), Math.round(e.y * 2), 41), b = bloco(e.x - e.ox * e.dc, e.y - e.oy * e.dc);
      if (e.f < 0.5 || !dentro(e.x, e.y) || r > (b.r < 0.24 ? 0.55 : 0.13)) continue;
      const R = rng(Math.imul(Math.round(e.x * 2), 73856093) ^ Math.imul(Math.round(e.y * 2), 19349663)), t = b.r < 0.24 && R() < 0.4 ? 9 + 8 * R() : 3 + 6 * R() * R(), lon = t > 5 ? 0.5 * t + 14 * R() : -6 + 16 * R();
      const tx = e.x + e.ox * lon, ty = e.y + e.oy * lon;
      torrao(V, tx, ty, chao, t, Math.atan2(e.oy, e.ox), R, casa(tx, ty));
      if (t > 5) for (let m = 0, nm = 6 + 10 * R(); m < nm; m++) { const an = R() * 6.283, dd = t * (0.9 + 1.3 * R()); const mx = tx + Math.cos(an) * dd - e.ox * 3, my = ty + Math.sin(an) * dd - e.oy * 3; if (chao.terra(mx, my) < 7) torrao(V, mx, my, chao, 0.6 + 2.2 * R() * R(), an, R, casa(tx, ty), true); } // esfarelado em volta
      if (k % 12 === 11) yield;
    }
  }
  const nv = V.p.length / 3, cheias = V.casas.filter((c) => c.i.length + c.u.length + c.m.length + c.t.length), I = [];
  if (!cheias.length) return null;
  yield;
  // cada casa do pedaço é uma malha, para o que está fora da tela não custar nada. No índice, do fino ao grosso:
  // parede inteira, farelo, torrões, torrões grandes, parede rala; cada distância usa um trecho seguido dele.
  // A meia parede (todas as camadas, metade dos passos) vem à parte, com os torrões repetidos: sem as camadas de baixo, um degrau rente à água surgia de uma vez
  const at = [['position', V.p, 3], ['normal', V.n, 3], ['color', V.c, 3], ['aSolo', V.s, 4], ['aSombra', V.m, 1]].map(([k, a, t]) => [k, new THREE.Float32BufferAttribute(a, t)]), malhas = [];
  for (const c of cheias) { c.o = I.length; for (const l of [c.i, c.u, c.m, c.t, c.j, c.h, c.u, c.m, c.t]) for (const v of l) I.push(v); }
  const inicio = I.length; for (const l of ['m', 't', 'j']) { cheias[l] = I.length; for (const c of cheias) for (const v of c[l]) I.push(v); } // pedaço inteiro numa malha só, para longe
  const indice = nv > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1), caixa = new THREE.Box3();
  for (const c of cheias) {
    const geo = new THREE.BufferGeometry(), a = c.o, b = a + c.i.length, e = b + c.u.length + c.m.length, h = e + c.t.length, f = h + c.j.length, g = f + c.h.length + h - b; let r = 0;
    for (const [k, x] of at) geo.setAttribute(k, x);
    geo.setIndex(indice); caixa.makeEmpty();
    for (let k = a; k < h; k++) caixa.expandByPoint(A.fromArray(V.p, I[k] * 3));
    geo.boundingSphere = new THREE.Sphere(caixa.getCenter(new THREE.Vector3())); for (let k = a; k < h; k++) r = Math.max(r, A.fromArray(V.p, I[k] * 3).distanceTo(geo.boundingSphere.center)); geo.boundingSphere.radius = r;
    malhas.push({ geo, faixas: [[650, a, h - a], [1100, f, g - f], [1e9, e, f - e]], sombra: [e, f - e] });
  }
  const longe = new THREE.BufferGeometry(); for (const [k, x] of at) longe.setAttribute(k, x);
  longe.setIndex(indice); caixa.makeEmpty(); for (const m of malhas) caixa.union(m.geo.boundingSphere.getBoundingBox(new THREE.Box3())); longe.boundingSphere = caixa.getBoundingSphere(new THREE.Sphere());
  const fim = I.length;
  return { malhas, longe: { geo: longe, faixas: [[900, inicio, fim - inicio], [1e9, cheias.t, fim - cheias.t]], sombra: null }, beiras };
}
const RALAS = [0, 2, 4, 6, 8, 10, 13, 16, 19]; // fileiras do corte que ficam de longe
const N0 = new THREE.Vector3();
const q0 = (e, dentro) => e.f > 0.6 && dentro(e.x, e.y);

function faixa(V, linha, PTS, est, dentro, field, chao, casa) {
  const id = new Map(), nor = linha.map((v, k) => v && v.map((p, q) => {
    const a = (linha[k - 1] || v)[q], b = (linha[k + 1] || v)[q], c = v[Math.max(0, q - 1)], d = v[Math.min(PTS - 1, q + 1)];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - c[0], wy = d[1] - c[1], wz = d[2] - c[2];
    const x = wy * uz - wz * uy, y = wz * ux - wx * uz, z = wx * uy - wy * ux, m = Math.hypot(x, y, z) || 1; return [-x / m, -y / m, -z / m];
  }));
  const ponto = (k, q) => {
    const c = k * PTS + q; let i = id.get(c); if (i !== undefined) return i;
    const [x, z, y, luz, topo] = linha[k][q]; let [nx, ny, nz] = nor[k][q]; id.set(c, i = V.p.length / 3);
    // as fileiras de trás usam o chão e a luz do próprio terreno: a emenda some
    if (q < 3 || !linha[k].solo) { const u = chao.terra(x + 12, y) - chao.terra(x - 12, y), w = chao.terra(x, y + 12) - chao.terra(x, y - 12), m = Math.hypot(u, 24, w); linha[k].solo = { ...field.ground(x, y, Math.hypot(u, w) / 24, g0) }; if (q < 3) { const p = [1, 1, 0.6][q]; N0.set(nx + (-u / m - nx) * p, ny + (24 / m - ny) * p, nz + (-w / m - nz) * p).normalize(); nx = N0.x; ny = N0.y; nz = N0.z; } }
    const g = linha[k].solo, L = topo;
    V.p.push(x, z, y); V.n.push(nx, ny, nz); V.m.push(g.sombra * (0.4 + 0.6 * topo));
    V.s.push(g.capim * L, g.lama * L + (1 - L), g.areia * L, 0);
    const lat = smooth(8, 24, z) * (1 - topo); V.c.push(luz * (1 + 0.22 * lat), luz * (1 + 0.01 * lat), luz * (1 - 0.15 * lat));
    return i;
  };
  // de dois em dois passos; de longe, um quarto das faces sobre os mesmos pontos (onde o par não está inteiro, passo a passo)
  const vale = (k) => k + 1 < linha.length && linha[k] && linha[k + 1] && dentro((est[k].x + est[k + 1].x) / 2, (est[k].y + est[k + 1].y) / 2);
  const faces = (l, k, k2, q, q2) => { const a = ponto(k, q), b = ponto(k2, q), c = ponto(k, q2), d = ponto(k2, q2); l.push(a, b, c, b, d, c); };
  for (let k = 0; k < linha.length; k += 2) {
    const u = vale(k), v = vale(k + 1); if (!u && !v) continue;
    const e = est[Math.min(k + 1, est.length - 1)], c = casa(e.x, e.y);
    for (const [ok, s] of [[u, k], [v, k + 1]]) if (ok) for (let q = 0; q + 1 < PTS; q++) faces(c.i, s, s + 1, q, q + 1);
    for (let m = 0; m + 1 < RALAS.length; m++) { const q = RALAS[m], q2 = RALAS[m + 1]; if (u && v) faces(c.j, k, k + 2, q, q2); else faces(c.j, u ? k : k + 1, u ? k + 1 : k + 2, q, q2); }
    for (let q = 0; q + 1 < PTS; q++) faces(c.h, u ? k : k + 1, v ? k + 2 : k + 1, q, q + 1);
  }
}

// bloco de terra caído: caixa arredondada e roída, tombada, meio dentro d'água, às vezes com o tapete de folhas em cima
const cubo = (A, B, C) => { const g = new THREE.BoxGeometry(2, 2, 2, A, B, C), p = g.attributes.position, m = new Map(), v = [], de = []; for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((c) => c.toFixed(3)).join(); if (!m.has(k)) { m.set(k, v.length); v.push([p.getX(i), p.getY(i), p.getZ(i)]); } de.push(m.get(k)); } return { v, i: [...g.index.array].map((i) => de[i]) }; };
const GRANDE = cubo(5, 4, 5), MIUDO = cubo(2, 1, 2);
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), Q = new THREE.Quaternion(), EU = new THREE.Euler();
function torrao(V, x, y, chao, t, ang, R, casa, miudo = false) {
  const CUBO = miudo ? MIUDO : GRANDE, onde = miudo ? casa.u : t > 8 ? casa.t : casa.m;
  const sx = t * (0.8 + 0.6 * R()), sy = Math.min(11, t * (0.45 + 0.3 * R())), sz = t * (0.8 + 0.7 * R()), o = V.p.length / 3, chaoZ = Math.max(-9, chao.terra(x, y)), s = (R() * 1000) | 0, relva = t > 8 && R() < 0.3;
  Q.setFromEuler(EU.set((R() - 0.5) * 0.7, -ang + (R() - 0.5) * 1.2, -0.15 - 0.5 * R(), 'YXZ'));
  const pos = CUBO.v.map(([a, b, c]) => {
    const l = Math.hypot(a, b, c), k = 1 / Math.pow((Math.abs(a) ** 6 + Math.abs(b) ** 6 + Math.abs(c) ** 6), 1 / 6) * (1 + 0.20 * ruido(a * 1.3 + s, b * 1.3, c * 1.3, 51) + 0.13 * ruido(a * 3.1 + s, b * 3.1, c * 3.1, 53)) * (0.86 + 0.14 * (1.4 / l));
    return new THREE.Vector3(a * k * sx, b * k * sy, c * k * sz).applyQuaternion(Q).add(A.set(x, chaoZ + sy * 0.35, y));
  });
  const nor = pos.map(() => new THREE.Vector3());
  for (let i = 0; i < CUBO.i.length; i += 3) { const [a, b, c] = [CUBO.i[i], CUBO.i[i + 1], CUBO.i[i + 2]]; B.subVectors(pos[b], pos[a]); C.subVectors(pos[c], pos[a]); B.cross(C); nor[a].add(B); nor[b].add(B); nor[c].add(B); onde.push(o + a, o + b, o + c); }
  pos.forEach((p, i) => { const n = nor[i].normalize(), topo = relva && CUBO.v[i][1] > 0.9 ? 1 : 0, luz = 0.72 + 0.35 * Math.max(0, n.y); V.p.push(p.x, p.y, p.z); V.n.push(n.x, n.y, n.z); V.c.push(luz * (0.86 + 0.14 * topo), luz * (0.72 + 0.28 * topo), luz * (0.58 + 0.42 * topo)); V.s.push(0.55 * topo, 1 - topo, 0, 0); V.m.push(0.4); });
}
