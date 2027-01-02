import * as THREE from 'three';

// Plantas que cedem à passagem de um corpo. Uma grade em volta do jogador guarda, em cada casa, quanto a
// planta está empurrada e com que velocidade: enquanto o corpo encosta ela é afastada; depois volta como
// mola, passa do ponto e balança até parar. Folhas, capim e brotos leem a mesma textura, então se movem juntos.
// A grade dá a volta (toroidal): andar não move os dados, só limpa a borda que entra.

const N = 64, CASA = 10, LADO = N * CASA, ALCANCE = 290;
const CORPO = 25, FAIXA = 64; // meia largura do corpo e até onde a planta é afastada
const zero = () => new Float32Array(N * N);
const dX = zero(), dY = zero(), vX = zero(), vY = zero(), pe = zero(), dono = new Float64Array(N * N).fill(NaN), viva = new Uint8Array(N * N);
const dados = new Uint16Array(N * N * 4), meio = THREE.DataUtils.toHalfFloat;
const tex = new THREE.DataTexture(dados, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
tex.minFilter = tex.magFilter = THREE.LinearFilter;
tex.needsUpdate = true;

export const rastroUniforms = { uRastro: { value: tex }, uRastroC: { value: new THREE.Vector2(1e9, 1e9) } };

// Cada folha se move inteira: se cada vértice fosse afastado por conta própria, folha e flor inchavam.
// Altura do corpo: a copa em cima da cabeça e a mata em cima da caverna ficam paradas.
export const RASTRO_GLSL = /* glsl */ `
uniform sampler2D uRastro;
uniform vec2 uRastroC;
float rPerto(vec3 p) { return 1.0 - smoothstep(${ALCANCE - 50}.0, ${ALCANCE}.0, distance(p.xz, uRastroC)); }
vec4 rLe(vec3 p) { return textureLod(uRastro, p.xz / ${LADO}.0, 0.0); }
// empurrão no ponto p, para o que está solto na altura do corpo
vec2 cede(vec3 p) {
  float perto = rPerto(p);
  if (perto <= 0.0) return vec2(0.0);
  vec4 c = rLe(p);
  float a = p.y - c.z, k = perto * smoothstep(-45.0, -12.0, a) * (1.0 - smoothstep(80.0, 150.0, a));
  return (c.xy + c.w * vec2(sin(uTime * 21.0 + p.x * 0.05), sin(uTime * 18.0 + p.z * 0.05))) * k;
}
// haste: pé do talo; h: altura em que esta parte se prende ao talo; meio: centro da folha; t: 0 no cabo, 1 na ponta
vec3 cedePlanta(vec3 haste, float h, vec3 meio, float t) {
  float perto = rPerto(haste);
  if (perto <= 0.0) return vec3(0.0);
  vec4 r = rLe(haste);
  float b = haste.y - r.z, k = perto * smoothstep(-75.0, -40.0, b) * (1.0 - smoothstep(40.0, 70.0, b)) * min(h / 55.0, 1.5);
  vec2 d = (r.xy + r.w * vec2(sin(uTime * 21.0 + haste.x), sin(uTime * 18.0 + haste.z))) * k;
  vec2 f = t > 0.0 ? cede(meio) * t : vec2(0.0);
  return vec3(d.x + f.x, -0.40 * length(d) * min(h / 40.0, 1.0) - 0.45 * length(f), d.y + f.y);
}
`;

const peca = (g, cola = true) => { // pedaços ligados da malha; cola: vértices no mesmo ponto contam como ligados
  const P = g.attributes.position, n = P.count, pai = new Int32Array(n).map((_, i) => i), I = g.index ? g.index.array : null, m = I ? I.length : n, mesmo = new Map();
  const raiz = (a) => { while (pai[a] !== a) a = pai[a] = pai[pai[a]]; return a; };
  if (cola) for (let i = 0; i < n; i++) { const k = `${Math.round(P.getX(i) * 2e3)},${Math.round(P.getY(i) * 2e3)},${Math.round(P.getZ(i) * 2e3)}`; if (mesmo.has(k)) pai[raiz(i)] = raiz(mesmo.get(k)); else mesmo.set(k, i); }
  for (let i = 0; i < m; i += 3) { const a = raiz(I ? I[i] : i); pai[raiz(I ? I[i + 1] : i + 1)] = a; pai[raiz(I ? I[i + 2] : i + 2)] = a; }
  const out = new Map();
  for (let i = 0; i < n; i++) { const r = raiz(i); let c = out.get(r); if (!c) out.set(r, c = { g, v: [], baixo: i }); c.v.push(i); if (P.getY(i) < P.getY(c.baixo)) c.baixo = i; }
  for (const c of out.values()) c.y = P.getY(c.baixo);
  return [...out.values()];
};
/** Folha de árvore: marca em cada vértice só o centro da folha, para ela se mover inteira. */
export function centra(g) {
  const P = g.attributes.position, A = new THREE.BufferAttribute(new Float32Array(P.count * 3), 3), m = new THREE.Vector3(), v = new THREE.Vector3();
  for (const c of peca(g)) { m.set(0, 0, 0); for (const i of c.v) m.add(v.fromBufferAttribute(P, i)); m.divideScalar(c.v.length); for (const i of c.v) A.setXYZ(i, m.x, m.y, m.z); }
  g.setAttribute('aMeio', A);
}

/** Marca em cada vértice a que talo e a que folha ele pertence. talos e folhas: geometrias da mesma planta (em metros). */
export function prende(talos, folhas) {
  const p = (g, i) => { const P = g.attributes.position; return [P.getX(i), P.getY(i), P.getZ(i)]; }, presos = []; // [x, y, z, pé]
  const junto = (c) => { // vértice do pedaço mais perto de um talo já preso
    let d = 1e9, r = null;
    for (const i of c.v) { const [x, y, z] = p(c.g, i); for (const q of presos) { const e = (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2; if (e < d) { d = e; r = [i, q[3]]; } } }
    return r;
  };
  for (const g of [...talos, ...folhas]) { const n = g.attributes.position.count; g.setAttribute('aHaste', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aMeio', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aPega', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('aRumo', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); }
  const grupos = []; // um por talo que sai do chão: tudo o que se prende a ele se inclina junto (vista.js)
  const grupo = (pe) => { pe.v = []; grupos.push(pe); return pe; };
  for (const c of talos.flatMap((g) => peca(g)).sort((a, b) => a.y - b.y)) {
    const [x, y, z] = p(c.g, c.baixo), pe = y < 0.12 || !presos.length ? grupo([x, Math.min(y, 0), z]) : junto(c)[1], { aHaste, aPega } = c.g.attributes;
    for (const i of c.v) { const q = p(c.g, i); aHaste.setXYZ(i, ...pe); aPega.setXY(i, 0, q[1]); }
    for (const i of c.v) { presos.push([...p(c.g, i), pe]); pe.v.push([c.g, i]); }
  }
  // roseta sem talo (ubim): as folhas só se tocam no miolo e pareciam uma peça só; girando juntas, as de trás ficavam em pé na frente de quem joga
  const cada = (g) => { const L = peca(g); return !presos.length && L.length === 1 && g.index ? peca(g, false) : L; };
  for (const c of folhas.flatMap(cada)) {
    const { aHaste, aPega, aMeio } = c.g.attributes, m = [0, 0, 0];
    let cabo = c.baixo, pe;
    if (presos.length) [cabo, pe] = junto(c);
    else { // sem talo: a folha nasce no ponto mais perto do pé da planta
      let d = 1e9; for (const i of c.v) { const q = p(c.g, i), e = q[0] ** 2 + q[1] ** 2 + q[2] ** 2; if (e < d) { d = e; cabo = i; } }
      const q = p(c.g, cabo); pe = grupo([q[0], 0, q[2]]);
    }
    const o = p(c.g, cabo); let L = 1e-3;
    for (const i of c.v) { const q = p(c.g, i); for (let k = 0; k < 3; k++) m[k] += q[k] / c.v.length; L = Math.max(L, Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2])); }
    const solta = Math.min(1, L / 0.6) / L; // folhinha e pétala só acompanham o talo: dobradas sozinhas, esticavam
    for (const i of c.v) { const q = p(c.g, i); aHaste.setXYZ(i, ...pe); aMeio.setXYZ(i, ...m); aPega.setXY(i, Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]) * solta, o[1]); pe.v.push([c.g, i]); }
  }
  // do pé ao alto do talo: para onde ele pende, em média, e a altura a que chega
  for (const pe of grupos) {
    let x = 0, z = 0, h = 0; for (const [g, i] of pe.v) { const q = p(g, i); x += q[0]; z += q[2]; h = Math.max(h, q[1]); }
    for (const [g, i] of pe.v) g.attributes.aRumo.setXYZ(i, (x / pe.v.length - pe[0]) * 1.5, h - pe[1], (z / pe.v.length - pe[2]) * 1.5);
  }
}

const corpos = [];
/** Um corpo no meio das plantas neste quadro (coordenadas do jogo). r: meia largura. Vale até o próximo passo. */
export function encosta(quem, x, y, z, r = CORPO) { corpos.push([quem, x, y, z, r]); }

const antes = new WeakMap();
let cx = 1e9, cy = 1e9, sobrou = false;

export function passoRastro(jx, jy, dt) {
  dt = Math.min(0.05, Math.max(0, dt));
  rastroUniforms.uRastroC.value.set(jx, jy);
  const i0 = Math.floor(jx / CASA) - N / 2, j0 = Math.floor(jy / CASA) - N / 2;
  let mudou = false;
  if (i0 !== cx || j0 !== cy) {
    cx = i0; cy = j0;
    for (let j = j0; j < j0 + N; j++) for (let i = i0; i < i0 + N; i++) {
      const k = (j & (N - 1)) * N + (i & (N - 1)), d = i * 1e6 + j;
      if (dono[k] === d) continue;
      dono[k] = d;
      if (viva[k] || pe[k]) { dX[k] = dY[k] = vX[k] = vY[k] = pe[k] = viva[k] = 0; dados.fill(0, k * 4, k * 4 + 4); mudou = true; }
    }
  }
  // cada casa sai de um corpo por vez (tronco, depois os pés) até estar fora de todos: somar ou escolher
  // um dos empurrões deixava a planta dentro do outro
  const alvo = new Map(), gente = corpos.map(([quem, x, y, z, r]) => {
    const a = antes.get(quem) || [x, y, 0, 0], sx = x - a[0], sy = y - a[1], salto = Math.hypot(sx, sy) > 80, f = 1 - Math.exp(-dt * 12);
    // rumo do passo, amaciado: na frente do corpo a planta é levada junto, não só aberta para os lados
    const ux = salto || !dt ? 0 : a[2] + (sx / dt - a[2]) * f, uy = salto || !dt ? 0 : a[3] + (sy / dt - a[3]) * f;
    antes.set(quem, [x, y, ux, uy]);
    const v = Math.hypot(ux, uy);
    return { x, y, z, r, leva: Math.min(1, v / 120), hx: v > 1 ? ux / v : 0, hy: v > 1 ? uy / v : 0 };
  });
  for (let volta = 0; volta < 2; volta++) for (const { x, y, z, r, leva, hx, hy } of gente) {
    const R = FAIXA * (r / CORPO), G = R + 2 * CASA;
    for (let j = Math.floor((y - G) / CASA); j <= (y + G) / CASA; j++) for (let i = Math.floor((x - G) / CASA); i <= (x + G) / CASA; i++) {
      if (i < i0 || j < j0 || i >= i0 + N || j >= j0 + N) continue;
      // a textura guarda o valor no centro da casa
      const k = (j & (N - 1)) * N + (i & (N - 1)), px = (i + 0.5) * CASA, py = (j + 0.5) * CASA;
      if (Math.hypot(px - x, py - y) > G) continue;
      pe[k] = z; viva[k] = 1;
      let t = alvo.get(k);
      const ex = (t ? t[0] : px) - x, ey = (t ? t[1] : py) - y, d = Math.hypot(ex, ey);
      if (d >= (volta ? r : R)) continue;
      // [0, R] vira [r, R]: abre espaço para o corpo sem dobrar a folha sobre ela mesma; na volta final, só o que sobrou dentro sai
      const w = 1 - d / R, m = volta ? r - d : r * w * (1.25 - 0.25 * w), q = d + 0.01, frente = 0.55 * leva * w;
      let nx = ex / q * Math.min(1, d / 3) + hx * frente, ny = ey / q * Math.min(1, d / 3) + hy * frente;
      const l = Math.hypot(nx, ny); if (l > 1) { nx /= l; ny /= l; }
      if (!t) alvo.set(k, t = [px, py, px, py]);
      t[0] += nx * m; t[1] += ny * m;
    }
  }
  const g = 1 - Math.exp(-dt * 55); // depressa: a 150 por segundo, um atraso maior deixava a folha para dentro da perna
  for (const [k, [ax, ay, px, py]] of alvo) {
    const ox = dX[k], oy = dY[k];
    dX[k] += (ax - px - ox) * g; dY[k] += (ay - py - oy) * g;
    if (dt) { vX[k] = (dX[k] - ox) / dt * 0.45; vY[k] = (dY[k] - oy) / dt * 0.45; }
  }
  corpos.length = 0;
  if (!sobrou && !alvo.size && !mudou) return;
  sobrou = false;
  const n = Math.max(1, Math.ceil(dt / 0.017)), h = dt / n;
  for (let k = 0; k < N * N; k++) {
    if (!viva[k]) continue;
    if (!alvo.has(k)) {
      const w = 9.5 + 1.6 * Math.sin((k % N) * 0.35) * Math.cos((k / N | 0) * 0.31), c = 2 * 0.20 * w; // ~1,5 balanço por segundo
      for (let s = 0; s < n; s++) { vX[k] += (-w * w * dX[k] - c * vX[k]) * h; vY[k] += (-w * w * dY[k] - c * vY[k]) * h; dX[k] += vX[k] * h; dY[k] += vY[k] * h; }
      if (Math.abs(dX[k]) + Math.abs(dY[k]) < 0.05 && Math.abs(vX[k]) + Math.abs(vY[k]) < 0.5) { dX[k] = dY[k] = vX[k] = vY[k] = 0; viva[k] = 0; }
    }
    if (viva[k]) sobrou = true;
    const o = k * 4;
    dados[o] = meio(dX[k]); dados[o + 1] = meio(dY[k]); dados[o + 2] = meio(pe[k]); dados[o + 3] = meio(Math.min(1.6, Math.hypot(vX[k], vY[k]) * 0.012));
  }
  tex.needsUpdate = true;
}
