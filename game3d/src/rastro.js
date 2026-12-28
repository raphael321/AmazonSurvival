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

// deslocamento de um ponto da planta (p, no mundo) que nasce em o.
// mole: 0 não cede (árvore), 1 a planta inteira se inclina, 2 só cede onde encosta (cipó, raiz, ramo do barranco)
export const RASTRO_GLSL = /* glsl */ `
uniform sampler2D uRastro;
uniform vec2 uRastroC;
vec3 cede(vec3 p, vec3 o, float mole) {
  float perto = 1.0 - smoothstep(${ALCANCE - 50}.0, ${ALCANCE}.0, distance(p.xz, uRastroC));
  if (mole < 0.5 || perto <= 0.0) return vec3(0.0);
  vec4 c = textureLod(uRastro, p.xz / ${LADO}.0, 0.0);
  float h = max(0.0, p.y - o.y), a = p.y - c.z;
  // só na altura do corpo: a copa em cima da cabeça e a mata em cima da caverna ficam paradas
  float gl = smoothstep(-45.0, -12.0, a) * (1.0 - smoothstep(80.0, 150.0, a)) * (mole > 1.5 ? 1.0 : min(h / 22.0, 1.0));
  vec2 d = c.xy * gl;
  float treme = c.w * gl;
  if (mole < 1.5) {
    vec4 r = textureLod(uRastro, o.xz / ${LADO}.0, 0.0);
    float b = o.y - r.z, gb = smoothstep(-75.0, -40.0, b) * (1.0 - smoothstep(40.0, 70.0, b)) * min(h / 55.0, 1.6);
    d += r.xy * gb * (1.0 - 0.65 * gl);
    treme = max(treme, r.w * gb * 0.7);
  }
  d += treme * vec2(sin(uTime * 21.0 + p.x * 0.13 + p.y * 0.05), sin(uTime * 18.0 + p.z * 0.15 + p.y * 0.04));
  return vec3(d.x, -0.42 * length(d) * min(h / 40.0, 1.0), d.y) * perto;
}
`;

const corpos = [];
/** Um corpo no meio das plantas neste quadro (coordenadas do jogo). r: meia largura. Vale até o próximo passo. */
export function encosta(quem, x, y, z, r = CORPO) { corpos.push([quem, x, y, z, r]); }

const antes = new WeakMap();
let cx = 1e9, cy = 1e9, sobrou = false;

export function passoRastro(px, py, dt) {
  dt = Math.min(0.05, Math.max(0, dt));
  rastroUniforms.uRastroC.value.set(px, py);
  const i0 = Math.floor(px / CASA) - N / 2, j0 = Math.floor(py / CASA) - N / 2;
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
  const seg = new Set();
  for (const [quem, x, y, z, r] of corpos) {
    const a = antes.get(quem) || [x, y, 0, 0], sx = x - a[0], sy = y - a[1], salto = Math.hypot(sx, sy) > 80, f = 1 - Math.exp(-dt * 12);
    // rumo do passo, amaciado: na frente do corpo a planta é levada junto, não só aberta para os lados
    const ux = salto || !dt ? 0 : a[2] + (sx / dt - a[2]) * f, uy = salto || !dt ? 0 : a[3] + (sy / dt - a[3]) * f;
    antes.set(quem, [x, y, ux, uy]);
    const v = Math.hypot(ux, uy), leva = Math.min(1, v / 120), hx = v > 1 ? ux / v : 0, hy = v > 1 ? uy / v : 0;
    const R = FAIXA * (r / CORPO), G = R + 2 * CASA;
    for (let j = Math.floor((y - G) / CASA); j <= (y + G) / CASA; j++) for (let i = Math.floor((x - G) / CASA); i <= (x + G) / CASA; i++) {
      if (i < i0 || j < j0 || i >= i0 + N || j >= j0 + N) continue;
      // a textura guarda o valor no centro da casa
      const k = (j & (N - 1)) * N + (i & (N - 1)), ex = (i + 0.5) * CASA - x, ey = (j + 0.5) * CASA - y, d = Math.hypot(ex, ey);
      if (d > G) continue;
      pe[k] = z; viva[k] = 1;
      if (d >= R) continue;
      // [0, R] vira [r, R]: abre espaço para o corpo sem dobrar a folha sobre ela mesma
      const w = 1 - d / R, m = r * w * (1.25 - 0.25 * w), q = d + 0.01, frente = 0.55 * leva * w;
      let nx = ex / q * Math.min(1, d / 5) + hx * frente, ny = ey / q * Math.min(1, d / 5) + hy * frente;
      const l = Math.hypot(nx, ny); if (l > 1) { nx /= l; ny /= l; }
      const g = 1 - Math.exp(-dt * 22), ox = dX[k], oy = dY[k];
      dX[k] += (nx * m - ox) * g; dY[k] += (ny * m - oy) * g;
      if (dt) { vX[k] = (dX[k] - ox) / dt * 0.6; vY[k] = (dY[k] - oy) / dt * 0.6; }
      seg.add(k);
    }
  }
  corpos.length = 0;
  if (!sobrou && !seg.size && !mudou) return;
  sobrou = false;
  const n = Math.max(1, Math.ceil(dt / 0.017)), h = dt / n;
  for (let k = 0; k < N * N; k++) {
    if (!viva[k]) continue;
    if (!seg.has(k)) {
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
