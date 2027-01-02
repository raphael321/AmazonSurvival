// A forma da caverna: um campo de distância (negativo no ar, positivo na rocha) de onde sai uma malha só, sem emenda
// entre túnel, salão e galerias. Arenito de Presidente Figueiredo: camadas deitadas, teto em degraus, blocos caídos.
// Sem three e sem página: dá para testar no node (tools/estudio/gruta.mjs). Coordenadas do jogo: x leste, y sul, z cima.

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const sorte = (a, b = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const h3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function ruido(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k;
  u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
  const a = lerp(lerp(h3(i, j, k), h3(i + 1, j, k), u), lerp(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v);
  return lerp(a, lerp(lerp(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), lerp(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v), w);
}
const junta = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const corta = (a, b, k) => -junta(-a, -b, k);
// distância aproximada a uma elipse (ou elipsoide, juntando os dois eixos deitados em l)
function elipse(l, v, W, A) {
  const a = l / W, b = v / A, k0 = Math.sqrt(a * a + b * b);
  if (k0 < 0.25) return -Math.min(W, A) * (1 - k0);
  const c = a / W, d = b / A; return (k0 * (k0 - 1)) / Math.sqrt(c * c + d * d);
}
// teto em degraus: a rocha se solta em lajes, pelos planos de camada
function degraus(v, de, passo, quanto) {
  if (v <= de) return v;
  const t = (v - de) / passo, i = Math.floor(t);
  return lerp(v, de + passo * (i + sm(0, 0.34, t - i)), quanto);
}

// [x, y, piso] no mapa do jogo; em outro mapa caem fora da caverna e não fazem nada
const NICHOS = [[1724, -1160, -490], [1722, -1215, -508], [1280, -619, -280]];

export class Gruta {
  /** caminho: [{x, y, floor, dir}] do túnel; salao: {x, y, floor, r, h}; raio do túnel; H(x, y): altura do terreno por cima */
  constructor(caminho, salao, raio, H) {
    this.caminho = caminho; this.salao = salao; this.raio = raio; this.H = H;
    this.s = [0]; for (let i = 1; i < caminho.length; i++) this.s.push(this.s[i - 1] + Math.hypot(caminho[i].x - caminho[i - 1].x, caminho[i].y - caminho[i - 1].y));
    this.semente = Math.round(Math.abs(caminho[0].x * 7 + caminho[0].y * 13)) % 997;
    this.blocos = []; this.calcos = []; this.bolsos = []; this.camaras = []; this.galerias = [];
    const fim = caminho[caminho.length - 3], S = this.semente, { x, y, floor, r } = salao;
    this.entra = Math.atan2(fim.y - y, fim.x - x);
    // o salão é a soma de um vão grande com três baias mais baixas: nenhum lado é igual ao outro
    this.baias = [1.45, 2.75, 4.6].map((a, i) => { const g = this.entra + a + (sorte(S, i) - 0.5) * 0.4; return { x: x + Math.cos(g) * r * 0.52, y: y + Math.sin(g) * r * 0.52, W: r * (0.36 + 0.08 * sorte(S, i + 9)), A: 150 + 60 * sorte(S, i + 20) }; });
    this.pilares = [0.75, 2.2, 3.9, 5.35].map((a, i) => { const g = this.entra + a + (sorte(S, i + 30) - 0.5) * 0.3, d = r * (0.47 + 0.1 * sorte(S, i + 40)); return { x: x + Math.cos(g) * d, y: y + Math.sin(g) * d, r: 26 + 22 * sorte(S, i + 50), e: 0.6 + 0.8 * sorte(S, i + 60), f: 6.28 * sorte(S, i + 70) }; });
    // chaminé inclinada por onde cai a claridade: o alto dela não se vê de baixo
    const c = this.entra + Math.PI * 0.93; this.chamine = { a: [x + Math.cos(c) * 40, y + Math.sin(c) * 40, floor + 235], b: [x + Math.cos(c) * 150, y + Math.sin(c) * 150, floor + 415] };
    this.abreGalerias();
    // blocos que caíram embaixo da chaminé e ao pé das paredes
    const bx = x + Math.cos(c) * 55, by = y + Math.sin(c) * 55;
    for (let i = 0; i < 13; i++) { const a = 6.28 * sorte(S + i, 81), d = i < 1 ? 0 : 34 + 74 * Math.sqrt(sorte(S + i, 82)), t = i < 1 ? 46 : 13 + 25 * sorte(S + i, 83) ** 2; this.bloco(bx + Math.cos(a) * d, by + Math.sin(a) * d, floor, t, i); }
    for (let i = 0; i < 30; i++) { const a = this.entra + 0.42 + (5.44 * (i + sorte(S + i, 91))) / 30; let d = 120; while (d < r && this.d(x + Math.cos(a) * d, y + Math.sin(a) * d, floor + 60) < -30) d += 12; this.bloco(x + Math.cos(a) * d, y + Math.sin(a) * d, floor, 16 + 26 * sorte(S + i, 92) ** 1.6, 100 + i); }
    for (const [k, g] of this.galerias.entries()) for (let i = 0; i < 6; i++) { const q = g.pts[2 + Math.floor(sorte(S + i, 95 + k) * (g.pts.length - 3))], l = (i % 2 ? 1 : -1) * 0.92, w = g.W; this.bloco(q.x - Math.sin(q.dir) * w * l, q.y + Math.cos(q.dir) * w * l, q.floor, 12 + 18 * sorte(S + i, 97 + k), 200 + k * 20 + i); }
    for (let i = 0; i < 16; i++) { const k = 9 + Math.floor(sorte(S + i, 71) * (caminho.length - 17)), q = caminho[k], l = (i % 2 ? 1 : -1) * raio * 0.95; this.bloco(q.x - Math.sin(q.dir) * l, q.y + Math.cos(q.dir) * l, q.floor, 13 + 17 * sorte(S + i, 72), 300 + i); }
  }

  bloco(x, y, chao, t, i) {
    const S = this.semente + i * 3, a = 6.28 * sorte(S, 1), b = (sorte(S, 2) - 0.5) * 0.7;
    this.blocos.push({ x, y, z: chao + t * 0.22, t: t * 2.2, m: [t * (0.9 + 0.5 * sorte(S, 3)), t * (0.7 + 0.3 * sorte(S, 4)), t * (0.42 + 0.3 * sorte(S, 5))], c: Math.cos(a), s: Math.sin(a), cb: Math.cos(b), sb: Math.sin(b) });
  }

  abreGalerias() {
    const { x, y, floor, r } = this.salao, S = this.semente, boas = [];
    for (let k = 0; k < 40; k++) {
      const a = this.entra + 0.8 + (4.68 * k) / 39, vira = (sorte(S, k) - 0.5) * 0.0032, L = 400, pts = []; let g = a, px = x + Math.cos(a) * r * 0.5, py = y + Math.sin(a) * r * 0.5, folga = 1e9;
      for (let s = 0; s <= r * 0.42 + L; s += 35) {
        const fora = Math.max(0, s - r * 0.3); if (fora) g += vira * 35;
        pts.push({ x: px, y: py, dir: g, fora }); px += Math.cos(g) * 35; py += Math.sin(g) * 35;
      }
      const f = pts[pts.length - 1], cam = { x: f.x + Math.cos(f.dir) * 120, y: f.y + Math.sin(f.dir) * 120 };
      for (const q of [...pts, cam]) for (let b = 0; b < 6.28; b += 0.785) for (const d of [0, 110, 210]) folga = Math.min(folga, this.H(q.x + Math.cos(b) * d, q.y + Math.sin(b) * d) - floor);
      let longe = 1e9; for (const q of this.caminho) for (const p of [...pts.slice(8), cam]) longe = Math.min(longe, Math.hypot(q.x - p.x, q.y - p.y));
      if (folga > 330 && longe > 400) boas.push({ a, pts, cam, folga });
    }
    // as mais afastadas entre si; cada uma com a sua altura e o seu fim
    while (boas.length && this.galerias.length < 3) {
      let m = null, mv = -1;
      for (const b of boas) { let v = Math.min(3, b.folga / 300); for (const g of this.galerias) { const da = Math.abs(Math.atan2(Math.sin(b.a - g.a), Math.cos(b.a - g.a))), dc = Math.hypot(b.cam.x - g.cam.x, b.cam.y - g.cam.y); v = Math.min(v, da < 0.95 || dc < 480 ? -1 : da); } if (v > mv) { mv = v; m = b; } }
      if (!m) break;
      const i = this.galerias.length, desce = [-0.2, 0.1, -0.09][i], W = [82, 66, 74][i], A = [92, 74, 84][i];
      for (const p of m.pts) p.floor = floor + p.fora * desce;
      const fc = m.pts[m.pts.length - 1].floor; Object.assign(m.cam, { floor: fc, W: [205, 165, 185][i], A: [170, 130, 150][i] });
      Object.assign(m, { W, A }); this.galerias.push(m); this.camaras.push(m.cam);
    }
  }

  // corredor de seção oval ao longo de pontos com piso próprio
  corredor(P, S, W, A, x, y, z, abre) {
    let md = 1e18, mi = 0, mt = 0;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], ex = P[i + 1].x - a.x, ey = P[i + 1].y - a.y, t = clamp(((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey), 0, 1), dx = x - a.x - ex * t, dy = y - a.y - ey * t, d = dx * dx + dy * dy;
      if (d < md) { md = d; mi = i; mt = t; }
    }
    const l = Math.sqrt(md), piso = lerp(P[mi].floor, P[mi + 1].floor, mt), s = (mi + mt) * 40, solta = abre ? sm(200, 420, s) : 1;
    if (l > W * 2 + 160) { this.piso = piso; return l - W * 1.4; }
    const w = W * lerp(1, 0.78 + 0.62 * ruido(s / 170, S, 0.5), solta), h = A * lerp(1, 0.72 + 0.6 * ruido(s / 210, S + 7, 0.5), solta);
    this.piso = piso; this.solta = solta;
    return elipse(l, degraus(z - piso, 70, 30, 0.55 * solta) - h * 0.5, w, h);
  }

  /** Distância à rocha, já com relevo. */
  d(x, y, z) {
    const { salao, semente: S } = this;
    let forma = this.corredor(this.caminho, S, this.raio, this.raio, x, y, z, true), piso = this.piso, solta = this.solta ?? 1, peso = Math.exp(-Math.max(0, forma + 60) / 40), sp = piso * peso, sw = peso;
    const dx = x - salao.x, dy = y - salao.y, l = Math.hypot(dx, dy);
    if (l < salao.r + 900) {
      const v = degraus(z - salao.floor + 16 * (ruido(x / 210, y / 210, S) - 0.5), 118, 44, 0.78); let q = elipse(l, v - 70, salao.r * 0.76, 215);
      for (const b of this.baias) q = junta(q, elipse(Math.hypot(x - b.x, y - b.y), v - 45, b.W, b.A), 46);
      const w = Math.exp(-Math.max(0, q + 60) / 40); sp += salao.floor * w; sw += w; if (q < forma) solta = 1; forma = junta(forma, q, 44);
      for (let i = 0; i < this.galerias.length; i++) {
        const g = this.galerias[i], c = g.cam; let k = this.corredor(g.pts, S + 20 + i, g.W, g.A, x, y, z, false), pk = this.piso;
        k = junta(k, elipse(Math.hypot(x - c.x, y - c.y), degraus(z - c.floor, 80, 34, 0.7) - 40, c.W, c.A), 40);
        const wk = Math.exp(-Math.max(0, k + 60) / 40); sp += pk * wk; sw += wk; if (k < forma) solta = 1; forma = junta(forma, k, 44);
      }
    }
    if (sw > 1e-9) piso = sp / sw;
    if (forma > 150 || (forma < -150 && z - piso > 200)) return forma; // longe da parede e do piso não há relevo a somar
    // relevo: massa irregular, camadas que recuam e avançam, desgaste miúdo
    const cam = (z + 34 * (ruido(x / 260, y / 260, S + 3) - 0.5)) / 31, ci = Math.floor(cam), cf = cam - ci, recuo = lerp(sorte(ci, S), sorte(ci + 1, S), sm(0.72, 1, cf));
    let r = 52 * (ruido(x / 125, y / 125, z / 95) - 0.5) + 17 * (ruido(x / 46 + 9, y / 46, z / 34) - 0.5) + 22 * (recuo - 0.5) + 7 * (ruido(x / 19, y / 19 + 5, z / 13) - 0.5);
    forma += r * lerp(0.12, 1, solta);
    if (l < salao.r) for (const p of this.pilares) {
      const ax = x - p.x, ay = y - p.y, u = clamp((z - salao.floor - 105) / 105, -1, 1.6), rr = (p.r * (0.85 + 0.75 * u * u)) * (1 + 0.16 * Math.sin(Math.atan2(ay, ax) * 3 + p.f + z / 40)) + r * 0.32;
      forma = corta(forma, rr - Math.hypot(ax, ay * p.e + ax * 0.12), 26);
    }
    { // chaminé
      const { a, b } = this.chamine, ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], t = clamp(((x - a[0]) * ex + (y - a[1]) * ey + (z - a[2]) * ez) / (ex * ex + ey * ey + ez * ez), 0, 1);
      forma = junta(forma, Math.hypot(x - a[0] - ex * t, y - a[1] - ey * t, z - a[2] - ez * t) - lerp(74, 44, t) + r * 0.5, 40);
    }
    // piso: areia e lama com ondas baixas, subindo de leve junto da parede
    const chao = piso + solta * (13 * (ruido(x / 150, y / 150, S + 5) - 0.5) + 3.5 * (ruido(x / 34, y / 34, S + 8) - 0.5) + 20 * sm(-62, 4, forma)), poca = piso - 2.6 * solta;
    this.chaoEm = Math.max(chao, solta > 0.99 ? poca : -1e9);
    this.agua = solta > 0.99 ? poca - chao : -9;
    let d = corta(forma, Math.max(chao, solta > 0.99 ? poca : -1e9) - z, 12);
    for (const b of this.perto || this.blocos) {
      const X = x - b.x, Y = y - b.y, Z = z - b.z; if (Math.abs(X) > b.t || Math.abs(Y) > b.t || Math.abs(Z) > b.t) continue;
      const u = X * b.c + Y * b.s, v = Y * b.c - X * b.s, uu = u * b.cb + Z * b.sb, w = Z * b.cb - u * b.sb, [A, B, C] = b.m, qx = Math.abs(uu) - A * 0.86, qy = Math.abs(v) - B * 0.86, qz = Math.abs(w) - C * 0.86;
      const q = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(0, Math.max(qx, qy, qz)) - 0.14 * C + 4 * (ruido(x / 17, y / 17, z / 17) - 0.5);
      d = corta(d, -q, 5);
    }
    for (const c of this.calcos) {
      const l = Math.hypot(x - c.x, y - c.y); if (l > 90 || z > c.z + 8 || z < c.z - 170) continue;
      d = corta(d, this.semCalco(x, y, c.z) - 3 - 110 * sm(26, 70, l), 5);
    }
    for (const b of this.bolsos) { // onde cada pedaço de minério está encaixado
      const X = x - b.x, Y = y - b.y, Z = z - b.z, q = X * X + Y * Y + Z * Z; if (q < b.r * b.r * 5) d = junta(d, Math.sqrt(q) - b.r, 4);
    }
    return d;
  }

  semCalco(x, y, z) { const c = this.calcos; this.calcos = []; const d = this.d(x, y, z); this.calcos = c; return d; }

  /** Recuos da parede até o peito com rocha na altura da cabeça, onde o corpo entrava e não saía andando: ali a parede desce reta
   *  desde a altura da cabeça. Só os que prendem (tools/estudio/nichos.mjs acha). Vem depois da escolha dos veios e longe deles:
   *  minério que muda de lugar estraga o jogo salvo. */
  calca() { for (const [x, y, z] of NICHOS) { const chao = this.d(x, y, z + 45) < 0 ? this.chao(x, y, z + 45) : null; if (chao !== null) this.calcos.push({ x, y, z: chao + 94 }); } }

  /** Para que lado a rocha se abre (normal para dentro do ar). */
  normal(x, y, z, e = 5) {
    const a = this.d(x - e, y, z) - this.d(x + e, y, z), b = this.d(x, y - e, z) - this.d(x, y + e, z), c = this.d(x, y, z - e) - this.d(x, y, z + e), l = Math.hypot(a, b, c) || 1;
    return [a / l, b / l, c / l];
  }

  /** Anda de um ponto no ar até a rocha. Devolve a distância, ou null. */
  raio_(x, y, z, a, b, c, max = 700) {
    let t = 0, p = this.d(x, y, z); if (p > 0) return null;
    while (t < max) { const q = Math.max(4, Math.min(24, -p * 0.5)), n = this.d(x + a * (t + q), y + b * (t + q), z + c * (t + q)); if (n >= 0) { let u = t, v = t + q; for (let i = 0; i < 9; i++) { const m = (u + v) / 2; if (this.d(x + a * m, y + b * m, z + c * m) < 0) u = m; else v = m; } return (u + v) / 2; } t += q; p = n; }
    return null;
  }

  /** Altura do piso embaixo de um ponto no ar. */
  chao(x, y, z) { const t = this.raio_(x, y, z, 0, 0, -1, 400); return t === null ? null : z - t; }

  /** Malha por redes de superfície: uma casa por mudança de sinal, vértice na média dos cortes. */
  malha(h = 10) {
    const L = 8, pts = [...this.caminho.map((p) => [p.x, p.y, p.floor, 190]), [this.salao.x, this.salao.y, this.salao.floor, this.salao.r * 1.12], ...this.galerias.flatMap((g) => g.pts.map((p) => [p.x, p.y, p.floor, 170])), ...this.camaras.map((c) => [c.x, c.y, c.floor, c.W * 1.25 + 40])];
    const m = [1e9, 1e9, 1e9], M = [-1e9, -1e9, -1e9];
    for (const [x, y, z, r] of pts) { m[0] = Math.min(m[0], x - r); M[0] = Math.max(M[0], x + r); m[1] = Math.min(m[1], y - r); M[1] = Math.max(M[1], y + r); m[2] = Math.min(m[2], z - 50); M[2] = Math.max(M[2], z + 230); }
    M[2] = Math.max(M[2], this.chamine.b[2] + 80);
    const B = [0, 1, 2].map((i) => Math.ceil((M[i] - m[i]) / h / L)), [nx, ny, nz] = B.map((b) => b * L + 1), F = new Float32Array(nx * ny * nz).fill(NaN), ativo = [], TETO = 64;
    const longe = new Float32Array(B[0] * B[1] * B[2]).fill(TETO), xy = nx * ny;
    for (let bz = 0; bz < B[2]; bz++) for (let by = 0; by < B[1]; by++) for (let bx = 0; bx < B[0]; bx++) {
      const x = m[0] + (bx + 0.5) * L * h, y = m[1] + (by + 0.5) * L * h, z = m[2] + (bz + 0.5) * L * h;
      if (!pts.some(([a, b, , r]) => Math.abs(a - x) < r + L * h && Math.abs(b - y) < r + L * h)) continue;
      const d = this.d(x, y, z), k = bx + B[0] * (by + B[1] * bz);
      longe[k] = d < 0 ? -TETO : TETO;
      if (Math.abs(d) < L * h * 0.87 + 45) ativo.push([bx, by, bz, k]);
    }
    for (const [bx, by, bz] of ativo) { const c0 = [bx, by, bz].map((v, i) => m[i] + (v + 0.5) * L * h); this.perto = this.blocos.filter((b) => Math.max(Math.abs(b.x - c0[0]), Math.abs(b.y - c0[1]), Math.abs(b.z - c0[2])) < b.t + L * h * 0.5 + 1);
    for (let c = 0; c <= L; c++) for (let b = 0; b <= L; b++) for (let a = 0; a <= L; a++) {
      const i = bx * L + a, j = by * L + b, k = bz * L + c, q = i + nx * j + xy * k;
      if (F[q] !== F[q]) F[q] = this.d(m[0] + i * h, m[1] + j * h, m[2] + k * h);
    }
    this.perto = null;
    }
    // a frente do túnel fica aberta: antes do primeiro ponto do caminho não há parede
    const p0 = this.caminho[0], cx = Math.cos(p0.dir), cy = Math.sin(p0.dir), pos = [], idx = [], V = new Int32Array(nx * ny * nz).fill(-1), O = [0, 1, nx, nx + 1, xy, xy + 1, xy + nx, xy + nx + 1];
    const AR = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], g = new Float64Array(8);
    for (const [bx, by, bz] of ativo) for (let c = 0; c < L; c++) for (let b = 0; b < L; b++) for (let a = 0; a < L; a++) {
      const i = bx * L + a, j = by * L + b, k = bz * L + c, q = i + nx * j + xy * k; let s = 0;
      for (let e = 0; e < 8; e++) { g[e] = F[q + O[e]]; if (g[e] < 0) s++; }
      if (s === 0 || s === 8) continue;
      let X = 0, Y = 0, Z = 0, n = 0;
      for (const [u, v] of AR) if (g[u] < 0 !== g[v] < 0) { const t = g[u] / (g[u] - g[v]); X += lerp(u & 1, v & 1, t); Y += lerp((u >> 1) & 1, (v >> 1) & 1, t); Z += lerp(u >> 2, v >> 2, t); n++; }
      X = m[0] + (i + X / n) * h; Y = m[1] + (j + Y / n) * h; Z = m[2] + (k + Z / n) * h;
      if ((X - p0.x) * cx + (Y - p0.y) * cy < 0) continue;
      V[q] = pos.length / 3; pos.push(X, Y, Z);
    }
    const face = (a, b, c, d, vira) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; vira ? idx.push(a, b, c, b, d, c) : idx.push(a, c, b, b, c, d); };
    for (const [bx, by, bz] of ativo) for (let c = 0; c < L; c++) for (let b = 0; b < L; b++) for (let a = 0; a < L; a++) {
      const i = bx * L + a, j = by * L + b, k = bz * L + c; if (!i || !j || !k) continue;
      const q = i + nx * j + xy * k, f = F[q] < 0;
      if (F[q + 1] < 0 !== f) face(V[q - nx - xy], V[q - xy], V[q - nx], V[q], f);
      if (F[q + nx] < 0 !== f) face(V[q - 1 - xy], V[q - xy], V[q - 1], V[q], !f);
      if (F[q + xy] < 0 !== f) face(V[q - 1 - nx], V[q - nx], V[q - 1], V[q], f);
    }
    // mesma grade, uma casa sim outra não, para a sombra da tocha e das frestas (textura 3D)
    const tx = (nx + 1) >> 1, ty = (ny + 1) >> 1, tz = (nz + 1) >> 1, vol = new Uint8Array(tx * ty * tz);
    for (let k = 0; k < tz; k++) for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) {
      let v = F[2 * i + nx * 2 * j + xy * 2 * k];
      if (v !== v) v = longe[Math.min(B[0] - 1, (2 * i / L) | 0) + B[0] * (Math.min(B[1] - 1, (2 * j / L) | 0) + B[1] * Math.min(B[2] - 1, (2 * k / L) | 0))];
      vol[i + tx * (j + ty * k)] = Math.round(clamp(0.5 - v / (2 * TETO), 0, 1) * 255); // 1 = ar aberto
    }
    return { pos: new Float32Array(pos), idx: new Uint32Array(idx), volume: { dados: vol, lados: [tx, ty, tz], min: m, passo: 2 * h, teto: TETO } };
  }
}
