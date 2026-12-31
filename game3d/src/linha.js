import * as THREE from 'three';
import { bvhFor } from './physics3d.js';
import { rochaViva } from './pedras.js';

// Corda ou cipó pendurado numa parede: onde ele passa (medido na pedra de verdade) e o desenho dele.
// Medidas em unidades do jogo; quem desenha a pessoa recebe metros (metros()).

const M = 48, PZ = 4, LADO = 5.6; // passo da medida na altura; distância lateral de cada pé
export const PUXA = 0.17 * M; // o peso afasta a corda da pedra até isto
const _r = new THREE.Ray(), _o = new THREE.Vector3(), _d = new THREE.Vector3();
/** Distância da pedra a partir de (x, y, z), na direção (dx, dy). Infinity se não há. */
export function raio(corpos, x, y, z, dx, dy, dz = 0) {
  let m = Infinity;
  for (const b of corpos) {
    _r.set(_o.set(x, z, y).applyMatrix4(b.inv), _d.set(dx, dz, dy).transformDirection(b.inv));
    const h = b.bvh.raycastFirst(_r, THREE.DoubleSide); if (!h) continue;
    const q = h.point.applyMatrix4(b.m); m = Math.min(m, Math.hypot(q.x - x, q.y - z, q.z - y));
  }
  return m;
}
/** Corpo de colisão de um objeto fixo, no formato da física. */
export function corpoDe(p) { const f = p.phys; f.inverse ||= new THREE.Matrix4().copy(f.m).invert(); f.scale ||= new THREE.Vector3().setFromMatrixScale(f.m).x; return { model: f.model, bvh: bvhFor(f.model), m: f.m, inv: f.inverse, s: f.scale }; }
/** Penhascos e mirantes por perto, com malha. */
export function rochas(world, x, y, r) {
  const mod = world.pool.models || {}, L = [];
  for (const p of new Set([...(world.fixos || []), ...world.streamer.propsNear(x, y, r + 340)])) if (p.kind === 'cliff' && p.phys && Math.hypot(p.x - x, p.y - y) < r + p.phys.reach * 1.2) { p.phys.model ||= mod[p.phys.name]; if (p.phys.model) L.push(corpoDe(p)); }
  return L;
}

export class Linha {
  /** (x, y): prumo na beirada; n: para fora; topo: altura da beirada; chao: altura do pé. */
  constructor({ tipo, x, y, n, topo, chao, raio: g }, corpos) {
    Object.assign(this, { tipo, x, y, n, topo, chao, g: g ?? (tipo === 'cipo' ? 1.5 : 0.75) });
    const N = (this.N = Math.max(2, Math.ceil((topo - chao) / PZ) + 1)), LONGE = 120, t = [-n[1], n[0]]; // t: lado
    const mede = (l) => { const w = new Float32Array(N); for (let i = 0; i < N; i++) { const z = chao + i * PZ, d = raio(corpos, x + n[0] * LONGE + t[0] * l, y + n[1] * LONGE + t[1] * l, Math.min(z, topo - 0.5), -n[0], -n[1]); w[i] = d === Infinity || LONGE - d < -60 ? NaN : LONGE - d; } let u = 0; for (let i = N - 1; i >= 0; i--) { if (Number.isNaN(w[i])) w[i] = u; u = w[i]; } return w; };
    this.w = mede(0); this.wl = [mede(-LADO), mede(LADO)];
    // pendurada, ela desce no prumo a partir do último lugar em que encostou
    const h = (this.h = new Float32Array(N)); let m = -1e9; for (let i = N - 1; i >= 0; i--) { m = Math.max(m, this.w[i]); h[i] = m + this.g + 0.3; }
    // a mesma, sem quinas, para o corpo e para a corda esticada
    const l = (this.lisa = new Float32Array(N)), K = 7; for (let i = 0; i < N; i++) { let a = 0, q = 0; for (let k = -K; k <= K; k++) { const j = Math.min(N - 1, Math.max(0, i + k)), p = K + 1 - Math.abs(k); a += Math.max(h[i], h[j]) * p; q += p; } l[i] = a / q; }
    this.peso = 0; this.alto = topo; this.baixo = chao;
  }
  em(v, z) { const f = Math.min(this.N - 1.001, Math.max(0, (z - this.chao) / PZ)), i = f | 0; return v[i] + (v[i + 1] - v[i]) * (f - i); }
  /** Corda com o peso de alguém: a distância em que as mãos a seguram. */
  esticada(z) { return this.em(this.lisa, z) + Math.min(PUXA, Math.max(0, this.topo - z) * 0.3); }
  /** Como ela está agora: solta, ou esticada entre as mãos e no prumo daí para baixo. */
  agora(z) {
    const h = this.em(this.h, z); if (!this.peso) return h;
    let e; if (z > this.alto) { const a = this.em(this.h, this.topo), b = this.esticada(this.alto), k = (this.topo - z) / Math.max(1, this.topo - this.alto); e = a + (b - a) * k; } else e = this.esticada(Math.max(z, this.baixo)) + (z < this.baixo ? (this.balanco || 0) * Math.min(1, (this.baixo - z) / 60) : 0);
    return h + (Math.max(h, e) - h) * this.peso;
  }
  parede(z, x) { const k = Math.min(1, Math.abs(x) / LADO), l = this.wl[x < 0 ? 0 : 1]; const a = this.em(this.w, z), b = this.em(l, z); return a + (b - a) * k; }
  ponto(z, s, v = new THREE.Vector3()) { return v.set(this.x + this.n[0] * s, z, this.y + this.n[1] * s); }
}

/** Tubo que se refaz sem criar memória: pontos em volta de um caminho. voltas: cordão enrolado por fora. */
class Tubo {
  constructor(max, lados, material, atributos) {
    this.max = max; this.lados = lados; const g = (this.g = new THREE.BufferGeometry()), n = max * (lados + 1), I = [];
    this.p = new Float32Array(n * 3); this.nn = new Float32Array(n * 3);
    for (const [k, a] of [['position', this.p], ['normal', this.nn]]) { const b = new THREE.BufferAttribute(a, 3); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); }
    atributos(g, max, lados + 1);
    for (let i = 0; i < max - 1; i++) for (let k = 0; k < lados; k++) { const a = i * (lados + 1) + k, b = a + lados + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
    g.setIndex(I); this.malha = new THREE.Mesh(g, material); this.malha.castShadow = this.malha.receiveShadow = true; this.malha.frustumCulled = false;
  }
  /** pts: Vector3[]; r(i): raio. */
  passa(pts, r) {
    const n = Math.min(this.max, pts.length), L = this.lados, u = _u, a = _a, b = _b, t = _t, P = this.p, N = this.nn; u.set(0.31, 0.02, 0.95);
    for (let i = 0; i < n; i++) {
      t.copy(pts[Math.min(n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); u.addScaledVector(t, -u.dot(t)); if (u.lengthSq() < 1e-4) u.set(t.y, -t.x, 0.01); u.normalize(); a.copy(u); b.crossVectors(t, a);
      const R = r(i), c = pts[i];
      for (let k = 0; k <= L; k++) { const g = (k / L) * 6.28319, x = Math.cos(g), y = Math.sin(g), q = (i * (L + 1) + k) * 3, nx = a.x * x + b.x * y, ny = a.y * x + b.y * y, nz = a.z * x + b.z * y; N[q] = nx; N[q + 1] = ny; N[q + 2] = nz; P[q] = c.x + nx * R; P[q + 1] = c.y + ny * R; P[q + 2] = c.z + nz * R; }
    }
    this.g.setDrawRange(0, Math.max(0, n - 1) * L * 6); this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true; return n;
  }
}
const _u = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _t = new THREE.Vector3();

// corda de fibra: três cordões torcidos, pintados numa imagem que se repete a cada 9 cm
let fibra = null;
export function materialDaCorda() {
  if (fibra) return fibra;
  const S = 64, d = new Uint8Array(S * S * 4), q = (i, j) => { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { // i em volta, j ao longo
    const f = (((i / S) * 3 + j / S) % 1 + 1) % 1, gomo = Math.sin(Math.PI * f) ** 0.6, fio = 0.86 + 0.14 * Math.sin((i / S) * 60 - (j / S) * 40) + 0.16 * (q(i, j >> 2) - 0.5), k = (0.30 + 0.70 * gomo) * fio, o = (j * S + i) * 4;
    d[o] = 178 * k; d[o + 1] = 146 * k; d[o + 2] = 96 * k; d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, S, S); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return (fibra = new THREE.MeshStandardMaterial({ name: 'corda', map: t, roughness: 0.92 }));
}
const PC = 4.4; // distância entre os anéis do desenho

export class Fio {
  /** Desenho de uma linha. extra: pontos (Vector3) por cima da beirada, do fim até a beira. */
  constructor(scene, linha, extra = []) {
    this.linha = linha; this.extra = extra; this.scene = scene; this.grupo = new THREE.Group(); scene.add(this.grupo);
    const n = Math.ceil((linha.topo - linha.chao) / PC) + extra.length + 14, cipo = linha.tipo === 'cipo';
    if (cipo) {
      const at = (g, a, b) => { const d = new Float32Array(a * b * 2).fill(1); g.setAttribute('aPedra', new THREE.BufferAttribute(d, 2)); };
      this.tubos = [new Tubo(n, 9, rochaViva(), at), new Tubo(n, 6, rochaViva(), at), new Tubo(n, 5, rochaViva(), at)];
    } else this.tubos = [new Tubo(n, 7, materialDaCorda(), (g, a, b) => { const u = new Float32Array(a * b * 2); for (let i = 0; i < a; i++) for (let k = 0; k < b; k++) { u[(i * b + k) * 2] = k / (b - 1); u[(i * b + k) * 2 + 1] = i * 1.02; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); })];
    for (const t of this.tubos) this.grupo.add(t.malha);
    this.pts = Array.from({ length: n }, () => new THREE.Vector3()); this.ate = 1; this.refaz();
  }
  /** ate: quanto da corda já caiu pela parede (lançamento). */
  refaz() {
    const L = this.linha, P = this.pts, E = this.extra, fim = L.chao + (L.tipo === 'cipo' ? -4 : 9), z1 = L.topo - (L.topo - fim) * this.ate; let n = 0;
    for (const e of E) P[n++].copy(e);
    for (let z = L.topo; z > z1 && n < P.length - 1; z -= PC) L.ponto(z, L.agora(z), P[n++]);
    L.ponto(z1, L.agora(z1), P[n]); if (n > 0 && P[n].distanceTo(P[n - 1]) < 0.6) n--; n++;
    const pts = P.slice(0, n), g = L.g; this.n = n;
    if (L.tipo !== 'cipo') { this.tubos[0].passa(pts, () => g); return; }
    // cipó velho: um caule que engrossa e afina e outros dois, mais finos, torcidos em volta dele
    this.tubos[0].passa(pts, (i) => g * (1 + 0.14 * Math.sin(i * 0.83) + 0.10 * Math.sin(i * 0.31 + 1)) * 0.92);
    for (const [k, r, d, v, f] of [[1, 0.52, 1.18, 0.21, 0], [2, 0.36, 1.12, -0.13, 2]]) { const Q = (this['q' + k] ||= P.map(() => new THREE.Vector3())); for (let i = 0; i < n; i++) { const a = i * v + f; Q[i].copy(pts[i]); Q[i].x += Math.cos(a) * g * d; Q[i].z += Math.sin(a) * g * d; } this.tubos[k].passa(Q.slice(0, n), () => g * r); }
  }
  tira() { this.scene.remove(this.grupo); for (const t of this.tubos) t.g.dispose(); }
}

/** Corda na mão: um caminho qualquer, refeito a cada quadro com os anéis a distâncias iguais, para a trama não esticar. */
export class CordaSolta {
  constructor(scene, metros = 14, g = 0.75) {
    this.max = Math.ceil((metros * M) / PC); this.g = g; this.scene = scene; this.pts = Array.from({ length: this.max }, () => new THREE.Vector3()); this.cru = Array.from({ length: 260 }, () => new THREE.Vector3()); this.c = 0;
    this.tubo = new Tubo(this.max, 7, materialDaCorda(), (q, a, b) => { const u = new Float32Array(a * b * 2); for (let i = 0; i < a; i++) for (let k = 0; k < b; k++) { u[(i * b + k) * 2] = k / (b - 1); u[(i * b + k) * 2 + 1] = i * 1.02; } q.setAttribute('uv', new THREE.BufferAttribute(u, 2)); });
    scene.add(this.tubo.malha); this.mostra(false);
  }
  mostra(v) { this.tubo.malha.visible = v; }
  zera() { this.c = 0; return this; }
  por(x, y, z) { if (this.c < this.cru.length) this.cru[this.c++].set(x, y, z); return this; }
  /** De a até b com barriga (unidades). */
  arco(a, b, barriga, n = 20, onda = 0) { for (let i = 0; i <= n; i++) { const t = i / n, q = 4 * t * (1 - t); this.por(a.x + (b.x - a.x) * t + Math.sin(t * 8 + onda) * 1.6 * q * (onda ? 1 : 0), a.y + (b.y - a.y) * t - barriga * q, a.z + (b.z - a.z) * t); } return this; }
  /** Rolo no chão em volta de (x, y, z), voltas de raio r. */
  rolo(x, y, z, r, voltas, a0 = 0) { const n = Math.ceil(voltas * 14); for (let i = 0; i <= n; i++) { const a = a0 + (i / 14) * 6.2832, v = i / 14, q = r * (0.82 + 0.16 * Math.sin(v * 2.4)); this.por(x + Math.cos(a) * q + Math.sin(v * 1.9) * 1.5, y + this.g + Math.min(v, 5) * 0.75 + 0.3 * Math.sin(a * 3), z + Math.sin(a) * q); } return this; }
  desenha(corta = 1e9) {
    const R = this.cru, P = this.pts; let n = 0, falta = 0; P[n++].copy(R[0]);
    for (let i = 1; i < this.c && n < this.max; i++) { const d = R[i].distanceTo(R[i - 1]); let s = falta; while (s <= d && d > 1e-6 && n < this.max) { if (s > 0) P[n++].lerpVectors(R[i - 1], R[i], s / d); s += PC; } falta = s - d; }
    this.n = Math.min(n, corta); this.tubo.passa(this.n === this.max ? P : P.slice(0, this.n), () => this.g); this.mostra(true);
  }
  tira() { this.scene.remove(this.tubo.malha); this.tubo.g.dispose(); }
}
