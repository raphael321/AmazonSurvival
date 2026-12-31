import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { TEX, CHAO_NR, CAMADAS } from './texturas.js';
import { uniformesReflexo } from './reflexo.js';
import { V, sorteio, Malha, galho, ramo, lamina, tinta, LARGA } from './mudas.js';

// Pedras grandes feitas por código: penhascos, falésias, blocos e a boca da caverna. A forma vem de cortes planos
// (a rocha quebra em faces), degraus de camada e desgaste; a cor vem de fotos projetadas dos três lados.
// aPedra: x = raiz (1) ou rocha (0); y = quanto a fresta escurece.
const hash = (x, y, z) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function ruido(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (t) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k), m = (a, b, t) => a + (b - a) * t, q = (a, b, c) => hash(i + a, j + b, k + c);
  return m(m(m(q(0, 0, 0), q(1, 0, 0), u), m(q(0, 1, 0), q(1, 1, 0), u), v), m(m(q(0, 0, 1), q(1, 0, 1), u), m(q(0, 1, 1), q(1, 1, 1), u), v), w);
}
export const fbm = (x, y, z) => 0.55 * ruido(x, y, z) + 0.29 * ruido(x * 2.1 + 7, y * 2.1, z * 2.1) + 0.16 * ruido(x * 4.3, y * 4.3 + 3, z * 4.3);
// blocos e fendas: distância à parede entre duas células (0 na fenda) e um degrau por bloco
export function blocos(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let a = 9, b = 9, q = 0;
  for (let l = -1; l < 2; l++) for (let m = -1; m < 2; m++) for (let n = -1; n < 2; n++) {
    const X = i + l, Y = j + m, Z = k + n, d = Math.hypot(X + 0.15 + 0.7 * hash(X, Y, Z) - x, Y + 0.15 + 0.7 * hash(X + 31, Y, Z) - y, Z + 0.15 + 0.7 * hash(X, Y + 57, Z) - z);
    if (d < a) { b = a; a = d; q = hash(X + 5, Y + 11, Z + 17); } else if (d < b) b = d;
  }
  return [b - a, q];
}
export const passo = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const marca = (g, dado) => { g.setAttribute('aPedra', new THREE.Float32BufferAttribute(dado, 2)); return g; };

// um bloco de rocha: esfera cortada por planos, com camadas e desgaste. Tamanho em qualquer unidade
export function bloco(seed, c, r, detalhe) {
  const R = sorteio(seed); let g = new THREE.IcosahedronGeometry(1, detalhe); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4);
  const P = g.attributes.position, dado = [], cortes = [], m = Math.max(...r), gira = R() * 6.283;
  for (let i = 0; i < 17; i++) { const y = R() * 2 - 1, a = R() * 6.283, q = Math.sqrt(1 - y * y); cortes.push([Math.cos(a) * q, y * (0.5 + 0.5 * R()), Math.sin(a) * q, 0.62 + 0.30 * R()]); }
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let k = 1;
    for (const [a, b, d, h] of cortes) { const t = a * x + b * y + d * z; if (t > 0.05) { const l = h / t; k = Math.min(k, l) ; } }
    const X = x * k * r[0], Y = y * k * r[1], Z = z * k * r[2], px = (X + c[0]) / m, py = (Y + c[1]) / m, pz = (Z + c[2]) / m;
    const cam = 0.5 + 0.5 * Math.sin((py + 0.22 * fbm(px * 1.6 + seed, py * 1.6, pz * 1.6)) * 17), [fenda, deg] = blocos(px * 2.3 + seed, py * 2.8, pz * 2.3), f = passo(0, 0.14, fenda);
    const d = 0.86 + 0.20 * fbm(px * 2.2, py * 2.2 + seed, pz * 2.2) + 0.030 * passo(0.25, 0.75, cam) + 0.055 * deg * f - 0.045 * (1 - f);
    const co = Math.cos(gira), si = Math.sin(gira); P.setXYZ(i, c[0] + (X * co - Z * si) * d, c[1] + Y * d, c[2] + (X * si + Z * co) * d);
    dado.push(0, 0.45 + 0.55 * f * (0.6 + 0.4 * cam));
  }
  return marca(g, dado);
}
// raízes agarradas na pedra: pontos dados em sequência
export function raiz(pts, r0, r1) { // um tubo só, em curva suave, que engrossa e afina
  for (let v = 0; v < 2; v++) pts = pts.map((p, i) => i && i < pts.length - 1 ? p.clone().multiplyScalar(2).add(pts[i - 1]).add(pts[i + 1]).multiplyScalar(0.25) : p);
  const c = new THREE.CatmullRomCurve3(pts), N = pts.length * 2, g = new THREE.TubeGeometry(c, N, 1, 7, false), P = g.attributes.position, d = [];
  for (let i = 0; i <= N; i++) { const o = c.getPointAt(i / N), r = (r0 + (r1 - r0) * i / N) * (1 + 0.16 * Math.sin(i * 1.9 + r0)); for (let k = 0; k <= 7; k++) { const q = i * 8 + k; P.setXYZ(q, o.x + (P.getX(q) - o.x) * r, o.y + (P.getY(q) - o.y) * r, o.z + (P.getZ(q) - o.z) * r); d.push(1, 1); } }
  g.deleteAttribute('uv'); return marca(g, d);
}
export function junta(partes) {
  for (const g of partes) if (!g.attributes.normal) g.computeVertexNormals();
  const g = mergeGeometries(partes); g.computeBoundingBox(); return g;
}

// material: rocha fotografada, limo e musgo no que olha para cima, líquen claro, escorridos escuros e barro no pé
let mat = null;
export function rochaViva() {
  if (mat) return mat;
  mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tRocha: { value: TEX.chao_rocha }, tLimo: { value: TEX.chao_musgo }, tNR: { value: CHAO_NR }, uMolhado: uniformesReflexo.uMolhado });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aPedra;\nvarying vec3 vPG, vNG; varying vec2 vPed; varying float vPe;').replace('#include <begin_vertex>', `#include <begin_vertex>
  mat4 mG = modelMatrix;
  #ifdef USE_INSTANCING
    mG = modelMatrix * instanceMatrix;
  #endif
  vPG = (mG * vec4(position, 1.0)).xyz; vPe = vPG.y - mG[3].y; vPed = aPedra;
  vNG = mat3(mG) * (normal / vec3(dot(mG[0].xyz, mG[0].xyz), dot(mG[1].xyz, mG[1].xyz), dot(mG[2].xyz, mG[2].xyz)));`);
    const R = CAMADAS.indexOf('chao_rocha') + '.0', L = CAMADAS.indexOf('chao_musgo') + '.0';
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tRocha, tLimo; uniform highp sampler2DArray tNR; uniform float uMolhado; varying vec3 vPG, vNG; varying vec2 vPed; varying float vPe;\nfloat pLimo;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  vec3 gN = normalize(vNG), gW = pow(abs(gN), vec3(4.0)); gW /= gW.x + gW.y + gW.z;
  vec3 gP = vPG / 170.0, gQ = vPG / 120.0;
  vec3 gC = texture2D(tRocha, gP.zy).rgb * gW.x + texture2D(tRocha, gP.xz).rgb * gW.y + texture2D(tRocha, gP.xy).rgb * gW.z;
  vec3 gL = texture2D(tLimo, gQ.zy).rgb * gW.x + texture2D(tLimo, gQ.xz).rgb * gW.y + texture2D(tLimo, gQ.xy).rgb * gW.z;
  float gG = texture2D(tRocha, vPG.xz / 900.0 + vPG.y / 1300.0).g, fino = dot(gC, vec3(0.3, 0.6, 0.1));
  float veio = texture2D(tRocha, vec2((vPG.x + vPG.z) / 130.0, vPG.y / 1100.0)).g, escorre = smoothstep(0.24, 0.50, veio * 0.8 + gG * 0.5) * (1.0 - smoothstep(0.5, 0.9, gN.y));
  vec3 pedra = mix(vec3(fino), gC, 0.65) * vec3(1.02, 0.98, 0.90) * (0.70 + 1.3 * gG) * mix(1.0, 0.70, escorre);
  float liq = smoothstep(0.62, 0.70, texture2D(tRocha, vPG.zx / 61.0 + vPG.y / 83.0).g + 0.5 * gG) * smoothstep(-0.2, 0.4, gN.y);
  pedra = mix(pedra, vec3(0.42, 0.46, 0.36) * (0.5 + fino), liq * 0.45);
  float raiz = step(0.5, vPed.x);
  pedra = mix(pedra, vec3(0.17, 0.125, 0.08) * (0.35 + 2.2 * texture2D(tRocha, vec2(vPG.x + vPG.z, vPG.y * 0.25) / 40.0).g), raiz);
  pLimo = smoothstep(0.30, 0.62, gN.y * 0.62 + gG * 0.75 + (fino - 0.2) * 0.5 - 0.18 * raiz + 0.16 * smoothstep(160.0, 0.0, vPe));
  pedra = mix(pedra, gL * vec3(0.72, 0.98, 0.42) * (0.65 + 0.9 * gG), pLimo * 0.88);
  float barro = smoothstep(46.0, 4.0, vPe + 60.0 * (gG - 0.3)) * (1.0 - 0.5 * raiz);
  pedra = mix(pedra, vec3(0.115, 0.075, 0.045) * (0.6 + 1.6 * fino), barro * 0.8);
  diffuseColor.rgb = pedra * mix(0.35, 1.0, vPed.y) * mix(1.0, 0.55, uMolhado);`)
      .replace('#include <roughnessmap_fragment>', `vec3 nX = texture(tNR, vec3(gP.zy, ${R})).xyz, nY = texture(tNR, vec3(gP.xz, ${R})).xyz, nZ = texture(tNR, vec3(gP.xy, ${R})).xyz;
  vec3 mX = texture(tNR, vec3(gQ.zy, ${L})).xyz, mY = texture(tNR, vec3(gQ.xz, ${L})).xyz, mZ = texture(tNR, vec3(gQ.xy, ${L})).xyz;
  nX = mix(nX, mX, pLimo); nY = mix(nY, mY, pLimo); nZ = mix(nZ, mZ, pLimo);
  float roughnessFactor = clamp(dot(vec3(nX.z, nY.z, nZ.z), gW) * mix(1.0, 0.5, uMolhado * (1.0 - pLimo)), 0.3, 1.0);`)
      .replace('#include <normal_fragment_maps>', `nX = nX * 2.0 - 1.0; nY = nY * 2.0 - 1.0; nZ = nZ * 2.0 - 1.0;
  normal = normalize(normal + (viewMatrix * vec4(vec3(0.0, -nX.y, nX.x) * gW.x + vec3(nY.x, 0.0, -nY.y) * gW.y + vec3(nZ.x, -nZ.y, 0.0) * gW.z, 0.0)).xyz * 1.4);`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(0.35, 1.0, vPed.y) * mix(0.5, 1.0, smoothstep(-5.0, 90.0, vPe)); reflectedLight.indirectSpecular *= vPed.y * 0.35;');
  };
  mat.customProgramCacheKey = () => 'rochaViva2';
  return mat;
}

// ---------- kit das encostas, altura 1, base em y = 0 (o PropPool dá o tamanho) ----------
const KIT = {
  penhasco_raizes: [[[0, 0.42, 0], [0.30, 0.55, 0.28]], [[0.12, 0.16, 0.16], [0.26, 0.26, 0.24]], [[-0.17, 0.20, 0.10], [0.20, 0.30, 0.22]], [[-0.04, 0.74, -0.05], [0.22, 0.28, 0.21]]],
  falesia: [[[-0.10, 0.40, 0], [0.30, 0.52, 0.29]], [[0.19, 0.30, 0.05], [0.24, 0.40, 0.26]], [[0.02, 0.76, -0.05], [0.24, 0.26, 0.23]], [[-0.20, 0.12, 0.18], [0.20, 0.20, 0.18]], [[0.22, 0.07, 0.22], [0.14, 0.13, 0.13]]],
  blocos_musgo: [[[-0.28, 0.34, 0], [0.46, 0.50, 0.42]], [[0.42, 0.24, 0.12], [0.38, 0.38, 0.36]], [[0.10, 0.62, -0.16], [0.34, 0.32, 0.32]], [[0.02, 0.10, 0.48], [0.26, 0.20, 0.22]], [[-0.66, 0.08, 0.30], [0.16, 0.16, 0.15]]],
};
export function kitPedras() {
  const out = {}; let s = 11;
  for (const [nome, lista] of Object.entries(KIT)) {
    const faz = (det) => { const g = lista.map(([c, r], i) => bloco(s * 7 + i * 13, c, r, det)); return g; };
    const alto = faz(13), baixo = faz(3);
    if (nome === 'penhasco_raizes') for (let i = 0; i < 9; i++) { // raízes de uma árvore que caiu: abraçam a pedra e descem
      const R = sorteio(i * 31 + 5), a = 0.698 * i + R() * 0.4, pts = [];
      for (let k = 0; k <= 9; k++) { const t = k / 9, y = 1.0 - 1.04 * t, q = 0.10 + 0.24 * Math.sin(Math.min(1, t * 1.7) * 1.57) + 0.05 * t + 0.012 * Math.sin(k * 2 + i), b = a + 0.5 * Math.sin(t * 3 + i) * t; pts.push(V(Math.cos(b) * q, y, Math.sin(b) * q)); }
      alto.push(raiz(pts, 0.008 + 0.007 * R(), 0.003));
    }
    const g = junta(alto), gl = junta(baixo), sz = g.boundingBox.getSize(new THREE.Vector3()); sz.y = 1;
    out[nome] = { geometry: g, material: rochaViva(), size: sz, lod: { geometry: gl, material: rochaViva() } }; s++;
  }
  return out;
}

// ---------- boca da caverna: afloramento de rocha com a passagem no meio (+z é a frente), em unidades do jogo ----------
const PERFIL = [[110, 128, 0], [170, 112, 0.05], [208, 104, 0.12], [226, 114, 0.30], [222, 150, 0.7], [200, 205, 1], [158, 250, 1], [80, 286, 1], [-40, 292, 1], [-170, 262, 1], [-300, 200, 1], [-390, 80, 1]];
const curva = (t, k) => { const n = PERFIL.length - 1, x = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(x), f = x - i, p = (j) => PERFIL[Math.min(n, Math.max(0, j))][k], [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)]; return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); };
function naRocha(t, a) { // ponto liso e normal
  // por fora é um lajedo baixo e comprido, mais alto à esquerda e caindo em bancadas para a direita; a passagem não muda
  const f = (t2, a2) => {
    const r = curva(t2, 1), z = curva(t2, 0), c = Math.cos(a2), s = Math.sin(a2), m = passo(0.24, 0.52, t2), q = (v, e) => Math.sign(v) * Math.abs(v) ** e;
    const x = c + m * (q(c, 0.72) * (c > 0 ? 1.12 : 1.16) - c), cume = 0.98 - 0.30 * passo(-0.1, 0.5, c) - 0.20 * passo(0.55, 1.0, c) + 0.16 * passo(0.0, -0.45, c) - 0.22 * passo(-0.7, -1.0, c);
    const y = s + m * (q(s, 0.55) * (s > 0 ? cume : 1) - s);
    return V(x * r * 1.02, 48 + y * r * 0.90, z - m * (34 * passo(0.2, 0.9, c) + 60 * passo(0.45, 1, s) * passo(0.5, -0.2, c)));
  };
  const p = f(t, a), n = f(t + (t > 0.99 ? -0.004 : 0.004), a).sub(p).cross(f(t, a + 0.01).sub(p)).multiplyScalar(t > 0.99 ? -1 : 1).normalize(); return [p, n];
}
function gasta(t, a) {
  const [p, n] = naRocha(t, a), k = curva(t, 2), [fenda, deg] = blocos(p.x / 118 + 9, p.y / 88, p.z / 118), f = passo(0, 0.13, fenda), cam = 0.5 + 0.5 * Math.sin(p.y / 15 + 5 * fbm(p.x / 150, p.y / 150, p.z / 150));
  const laje = p.y / 62 + 0.8 * fbm(p.x / 260 + 3, 1, p.z / 260), beiral = 1 - Math.abs(2 * (laje - Math.floor(laje)) - 0.7), d = k * (70 * (fbm(p.x / 170, p.y / 170 + 4, p.z / 170) - 0.42) + 46 * deg * f - 15 * (1 - f) + 26 * passo(0.1, 0.9, beiral) + 6 * passo(0.25, 0.75, cam)) + (1 - k) * 9 * ruido(p.x / 30, p.y / 30, p.z / 30);
  return [p.addScaledVector(n, Math.max(k < 0.35 ? 0 : -40, d + (k < 0.35 ? 34 * passo(0.10, 0.30, t) * fbm(p.x / 60 + 2, p.y / 60, 5) : 0))), n, 0.42 + 0.58 * f * (0.65 + 0.35 * cam)];
}
export function bocaPedra() {
  const NA = 132, NT = 74, A0 = -0.62, A1 = Math.PI + 0.62, pos = [], dado = [], idx = [];
  for (let i = 0; i <= NT; i++) for (let j = 0; j <= NA; j++) { const [p, , s] = gasta(i / NT, A0 + ((A1 - A0) * j) / NA); pos.push(p.x, p.y, p.z); dado.push(0, s * (i < 14 ? 0.45 + 0.04 * i : 1)); }
  for (let i = 0; i < NT; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); marca(g, dado);
  const partes = [g];
  // blocos que rolaram: dos lados da passagem e no alto, nunca no caminho
  [[-292, 14, 215, 74, 50, 60], [-172, 4, 262, 34, 26, 32], [270, 14, 200, 76, 50, 62], [182, 2, 268, 30, 24, 34], [338, 0, 250, 34, 26, 38], [-306, 10, 120, 54, 48, 60], [70, 300, 60, 66, 40, 56], [-104, 286, 20, 58, 44, 62]].forEach(([x, y, z, a, b, c], i) => {
    if (y > 200) { y = -1e9; for (let q = 0; q < pos.length; q += 3) if (Math.hypot(pos[q] - x, pos[q + 2] - z) < a * 0.6) y = Math.max(y, pos[q + 1]); y -= b * 0.15; } // no alto: assentado na pedra que está ali embaixo
    partes.push(bloco(200 + i * 17, [x, y, z], [a, b, c], 9)); });
  const R = sorteio(77);
  const frente = new Map(), cx = (v) => Math.round(v / 14); // a pedra mais saliente em cada quadradinho, vista de frente
  for (let q = 0; q < pos.length; q += 3) { const c = cx(pos[q]) + ',' + cx(pos[q + 1]); if (!(frente.get(c) > pos[q + 2])) frente.set(c, pos[q + 2]); }
  const saliente = (x, y) => { let m = -1e9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) m = Math.max(m, frente.get((cx(x) + a) + ',' + (cx(y) + b)) ?? -1e9); return m; };
  for (let i = 0; i < 10; i++) {
    const x0 = -250 + 500 * ((i + 0.7 * R()) / 10), topo = Math.min(290, 215 + 60 * R()), r0 = 2.6 + 4.4 * R() * R(), vao = Math.abs(x0) < 92, fim = vao ? 105 + 45 * R() : -8, desce = (x1, y1, y2, r, abre) => {
      const pts = [], fase = 6.283 * R(); let z = null;
      for (let y = y1; y >= y2; y -= 13) { const u = (y1 - y) / (y1 - y2 + 1), x = x1 + abre * u + 9 * Math.sin(u * 5 + fase) * u, s = saliente(x, y); z = z === null ? s : s > -1e8 && !(vao && y < 150) ? z + (Math.max(s, z - 16) - z) * 0.75 : z - 1.5; pts.push(V(x, y, z + r * 0.5)); }
      if (pts.length > 3 && pts[0].z > -200) partes.push(raiz(pts, r, r * 0.25)); return pts;
    };
    const tr = desce(x0, topo, fim, r0, (R() - 0.5) * 60);
    if (!vao) for (let q = 0; q < 2; q++) { const p = tr[2 + ((R() * tr.length * 0.5) | 0)]; if (p) desce(p.x, p.y, -8, r0 * 0.45, (q ? 1 : -1) * (18 + 40 * R())); }
  }
  // verde nas bancadas e na borda, em metros (o material balança com o vento)
  const T = new Malha(), F = new Malha(), P48 = (p) => p.clone().divideScalar(48);
  let feitos = 0;
  for (let i = 0; i < 900 && feitos < 95; i++) {
    const t = 0.36 + 0.5 * R(), a = 0.05 + 3.04 * R(), [p, n] = gasta(t, a), alto = n.y; if (alto < 0.18 + 0.5 * R() || p.y < 30) continue;
    const c = P48(p), fora = Math.atan2(n.z + 0.3, n.x); feitos++;
    if (R() < 0.62) { const N = 6 + ((R() * 4) | 0), L = 0.5 + 0.55 * R(); for (let k = 0; k < N; k++) ramo(F, c, fora + ((k + R() * 0.6) / N - 0.5) * 5, L * (0.7 + 0.5 * R()), 0.10 + 0.05 * R(), 0.30 * L, L * (0.35 + 0.4 * R()), tinta(R, [0.92, 1.05, 0.7], 0.25), [0.01, 0.49, 0.626, 0.088], 3); }
    else for (let k = 0; k < 6; k++) { const L = 0.35 + 0.3 * R(), b = fora + ((k + 0.5) / 6 - 0.5) * 4.4, q = c.clone().add(V(Math.cos(b) * 0.16, 0.22 + 0.14 * R(), Math.sin(b) * 0.16)); galho(T, c, q, V(0, 0.05, 0), 0.010, 0.006, 3, 1, () => [0.7, 1.0, 0.45]); lamina(F, q, b, L, L * 0.30, 0.5 - 0.3 * R(), -1.0 - 0.4 * R(), tinta(R, [0.74, 0.92, 0.6], 0.25), 4); }
  }
  for (let i = 0; i < 26; i++) { // trepadeira fina pendendo na borda da passagem, mais comprida nos lados
    const a = 0.45 + 2.25 * R(), [p, n] = gasta(0.31 + 0.10 * R(), a), c = P48(p.addScaledVector(n, 3)), cai = (0.35 + 1.1 * Math.abs(a - 1.57) * R() + 0.3 * R()), m = 4 + ((cai * 6) | 0), pt = (u) => V(c.x + 0.05 * Math.sin(u * 5 + i), c.y - cai * u, c.z + 0.06 + 0.05 * Math.sin(u * 4 + i * 2));
    galho(T, pt(0), pt(1), V(0.02, 0, 0.03), 0.008, 0.004, 3, 3, () => [0.45, 0.5, 0.3]);
    for (let k = 0; k < m; k++) ramo(F, pt((k + 0.6 * R()) / m), 1.57 + (k % 2 ? 1 : -1) * (0.3 + 0.8 * R()), 0.13 + 0.10 * R(), 0.045 + 0.03 * R(), 0.02, 0.12, tinta(R, [0.8, 0.95, 0.6], 0.25), LARGA, 2);
  }
  return { rocha: junta(partes), caule: T.geo(), folha: F.geo() };
}
