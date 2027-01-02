import { makePerlin } from '../../game/src/engine/perlin.js';

// Hidrografia e relevo com a forma real da Amazônia, infinita e determinística:
//   rio principal em meandros (curva seno-gerada de Langbein e Leopold) · praia de areia na
//   curva de dentro e barranco na de fora · dique marginal · igapó atrás do dique · lagos em
//   ferradura (meandros abandonados) · igarapés que cavam vales · terra firme · serras raras.
// Distâncias ao rio, igarapés e lagos ficam em grades por bloco de 1024 (bilinear), então
// consultar a altura é barato. Unidades do jogo (48 ≈ 1 m); água na altura 0.

const BL = 1024, ST = 32, N = BL / ST + 1; // grade por bloco
const FAR = 2200; // além disso "não há água perto"
const CEL = 3600; // comprimento de um meandro
const ENTRE = 13000; // distância entre rios principais

function hash(a, b, c, d) {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483647) ^ Math.imul(d, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// J0 de Bessel (converte sinuosidade em comprimento de arco)
const J0 = (w) => { let s = 0; for (let i = 0; i < 48; i++) s += Math.cos(w * Math.sin(((i + 0.5) / 48) * Math.PI)); return s / 48; };

const RIO = 0, IGARAPE = 1, LAGO = 2;

export class Amazonia {
  constructor(p) {
    this.p = p;
    this.seed = p.seed | 0;
    this.n1 = makePerlin(this.seed * 7 + 5);
    this.n2 = makePerlin(this.seed * 7 + 6);
    this.cells = new Map();
    this.blocks = new Map();
    this.last = null;
    this.lastKey = '';
    this.o = { h: 0, e0: FAR, bar: 0, tx: 1, ty: 0, d1: FAR, w1: 0, d2: FAR, terra: 0, serra: 0 };
  }

  axis(k, x) {
    return k * ENTRE + 1500 + 2200 * this.n1.noise(x / 21000 + k * 7.3, k * 3.1 + 0.5);
  }

  // um meandro inteiro + seus afluentes e lago; segmentos [ax, ay, bx, by, tipo, wa, wb, curva]
  cell(k, n) {
    const key = k + ',' + n;
    let c = this.cells.get(key);
    if (c) return c;
    const H = (s) => hash(k, n, this.seed, s), p = this.p;
    const seg = [];
    const W0 = p.rioLargura, curvas = p.meandros;
    const om = clamp(1.0 + 0.62 * H(1), 0.2, 1.7) * curvas, sg = ((n % 2) + 2) % 2 ? 1 : -1;
    const M = CEL / Math.max(0.3, J0(om)), P = 64, pts = [];
    let x = 0, y = 0;
    for (let i = 0; i <= P; i++) {
      pts.push([x, y]);
      const th = om * Math.sin(((i + 0.5) / P) * Math.PI * 2);
      x += (Math.cos(th) * M) / P;
      y += (Math.sin(th) * M * sg) / P;
    }
    const kx = CEL / pts[P][0], X = (v) => n * CEL + v * kx, at = (vx, vy) => [X(vx), this.axis(k, X(vx)) + vy];
    const w = pts.map(([a, b]) => at(a, b));
    for (let i = 0; i < P; i++) {
      const curva = sg * Math.cos(((i + 0.5) / P) * Math.PI * 2) * Math.min(1, om / 1.2); // >0: gira para +y
      seg.push([w[i][0], w[i][1], w[i + 1][0], w[i + 1][1], RIO, W0, W0, curva]);
    }
    // lago em ferradura no pescoço do meandro
    if (H(2) < p.lagos) {
      const r = 380 + 190 * H(3), cx = n * CEL + CEL / 2 + (H(4) - 0.5) * 300, cy = this.axis(k, cx) + sg * (250 + 500 * H(5)), a0 = -sg * Math.PI / 2 + (H(6) - 0.5);
      let q = null;
      for (let i = 0; i <= 22; i++) {
        const a = a0 + 0.85 + (i / 22) * (Math.PI * 2 - 1.7), z = [cx + Math.cos(a) * r * 1.15, cy + Math.sin(a) * r];
        const lw = 105 * Math.sin(((i + 1.2) / 24.4) * Math.PI) ** 0.5;
        if (q) seg.push([q[0], q[1], z[0], z[1], LAGO, lw, lw, 0]);
        q = z;
      }
    }
    // igarapés: um para cada lado, com dois braços, perdendo largura até a nascente
    const stream = (sx, sy, dir, len, w0, id, depth) => {
      let px = sx, py = sy, a = dir;
      const steps = Math.round(len / 130), ph = H(id) * 9, brs = [];
      for (let i = 0; i < steps; i++) {
        const t = i / steps, na = dir + 0.75 * Math.sin(i * 0.55 + ph) + 0.5 * Math.sin(i * 0.23 + ph * 2);
        a += (na - a) * 0.6;
        const qx = px + Math.cos(a) * 130, qy = py + Math.sin(a) * 130;
        seg.push([px, py, qx, qy, IGARAPE, w0 * (1 - 0.72 * t), w0 * (1 - 0.72 * (i + 1) / steps), 0]);
        px = qx; py = qy;
        if (depth === 0 && (i === Math.floor(steps * 0.38) || i === Math.floor(steps * 0.66))) brs.push([px, py, w0 * (1 - 0.72 * t) * 0.7]);
      }
      brs.forEach(([bx, by, bw], j) => stream(bx, by, dir + (j ? -1 : 1) * (0.8 + 0.4 * H(id + 3 + j)), len * (0.42 + 0.25 * H(id + 5 + j)), bw, id + 7 + j, 1));
    };
    const im = P >> 1;
    if (H(10) < p.igarapes) stream(w[im][0], w[im][1], sg * Math.PI / 2 + (H(11) - 0.5) * 0.5, 3000 + 2200 * H(12), 62 + 34 * H(13), 20, 0);
    if (H(14) < p.igarapes) stream(w[0][0], w[0][1], -sg * Math.PI / 2 + (H(15) - 0.5) * 0.6, 3000 + 2200 * H(16), 58 + 34 * H(17), 40, 0);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of seg) { x0 = Math.min(x0, s[0], s[2]); x1 = Math.max(x1, s[0], s[2]); y0 = Math.min(y0, s[1], s[3]); y1 = Math.max(y1, s[1], s[3]); }
    c = { seg, x0, y0, x1, y1 };
    if (this.cells.size > 600) this.cells.clear();
    this.cells.set(key, c);
    return c;
  }

  block(bi, bj) {
    const key = bi + ',' + bj;
    if (this.lastKey === key) return this.last;
    let b = this.blocks.get(key);
    if (!b) {
      const X = bi * BL, Y = bj * BL, n2 = N * N;
      b = { e0: new Float32Array(n2).fill(FAR), bar: new Float32Array(n2), tx: new Float32Array(n2), ty: new Float32Array(n2), d1: new Float32Array(n2).fill(FAR), w1: new Float32Array(n2), d2: new Float32Array(n2).fill(FAR) };
      const near = [];
      const k0 = Math.floor((Y - 7500 - 1500) / ENTRE), k1 = Math.ceil((Y + BL + 7500) / ENTRE), c0 = Math.floor((X - 6000) / CEL), c1 = Math.floor((X + BL + 6000) / CEL);
      for (let k = k0; k <= k1; k++) for (let n = c0; n <= c1; n++) {
        const c = this.cell(k, n);
        if (c.x1 < X - FAR || c.x0 > X + BL + FAR || c.y1 < Y - FAR || c.y0 > Y + BL + FAR) continue;
        for (const s of c.seg) {
          const m = FAR;
          if (Math.max(s[0], s[2]) > X - m && Math.min(s[0], s[2]) < X + BL + m && Math.max(s[1], s[3]) > Y - m && Math.min(s[1], s[3]) < Y + BL + m) near.push(s);
        }
      }
      for (const s of near) {
        const ax = s[0], ay = s[1], ex = s[2] - ax, ey = s[3] - ay, L2 = ex * ex + ey * ey || 1, L = Math.sqrt(L2), ty = s[4];
        const D = ty === RIO ? b.e0 : ty === IGARAPE ? b.d1 : b.d2;
        for (let j = 0, o = 0; j < N; j++) {
          const y = Y + j * ST - ay;
          for (let i = 0; i < N; i++, o++) {
            const x = X + i * ST - ax;
            let t = (x * ex + y * ey) / L2;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const dx = x - ex * t, dy = y - ey * t, w = s[5] + (s[6] - s[5]) * t, d = Math.sqrt(dx * dx + dy * dy) - w;
            if (d >= D[o]) continue;
            D[o] = d;
            if (ty === RIO) {
              // lado de dentro da curva = praia (barra em pontal); de fora = barranco
              const lado = (ex * dy - ey * dx) / (L * Math.max(40, d + w));
              b.bar[o] = clamp(lado * s[7] * 1.6, -1, 1);
              b.tx[o] = ex / L; b.ty[o] = ey / L;
            } else if (ty === IGARAPE) {
              b.w1[o] = w;
              if (b.e0[o] > 0) { b.tx[o] = -ex / L; b.ty[o] = -ey / L; } // corre para o rio
            }
          }
        }
      }
      if (this.blocks.size > 900) this.blocks.clear();
      this.blocks.set(key, b);
    }
    this.last = b; this.lastKey = key;
    return b;
  }

  // tudo sobre um ponto (objeto reaproveitado: leia antes da próxima chamada)
  at(x, y) {
    const o = this.o, p = this.p, bi = Math.floor(x / BL), bj = Math.floor(y / BL), b = this.block(bi, bj);
    const gx = (x - bi * BL) / ST, gy = (y - bj * BL) / ST, i = Math.min(N - 2, gx | 0), j = Math.min(N - 2, gy | 0), fx = gx - i, fy = gy - j, q = j * N + i;
    const a = (1 - fx) * (1 - fy), c = fx * (1 - fy), d = (1 - fx) * fy, e = fx * fy;
    const S = (F) => F[q] * a + F[q + 1] * c + F[q + N] * d + F[q + N + 1] * e;
    const n1 = this.n1, n2 = this.n2;
    const wob = n2.noise(x / 210, y / 210) * 26 + n2.noise(x / 70, y / 70) * 11 + n2.noise(x / 33 + 5, y / 33) * 5; // margem irregular, com reentrâncias
    const e0 = (o.e0 = S(b.e0) + wob), bar = (o.bar = S(b.bar)), d1 = (o.d1 = S(b.d1) + wob * 0.45), w1 = (o.w1 = S(b.w1)), d2 = (o.d2 = S(b.d2) + wob * 0.6);
    o.tx = S(b.tx); o.ty = S(b.ty);
    const V = p.varzea;

    // ---- várzea: dique junto do rio, cordões na praia, baixa alagada (igapó) atrás ----
    const inner = Math.max(0, bar), micro = n2.noise(x / 160 + 9, y / 160) * 7 + n2.noise(x / 46, y / 46) * 2.2;
    let hv = 13 + micro + 22 * Math.exp(-(((e0 - 95) / 105) ** 2)) * (1 - inner) + inner * 8 * Math.sin(e0 / 36) * smooth(800, 250, e0) * smooth(60, 160, e0);
    const brejo = smooth(-0.12, 0.2, n1.noise(x / 1500 + 31, y / 1500)) * smooth(230, 520, e0);
    hv -= brejo * 27;
    if (d2 < 400) hv += 14 * Math.exp(-(((d2 - 60) / 70) ** 2));

    // ---- terra firme: platô ondulado que começa num barranco de contorno irregular ----
    const larg = Math.max(40, V * (0.72 + 1.35 * n1.noise(x / 2700, y / 2700 + 5)));
    // onde a várzea some, a terra firme encosta no rio num barranco alto e íngreme
    const terra = (o.terra = smooth(larg, larg + (larg < 200 ? 120 + larg : 330), e0));
    let h = hv;
    o.serra = 0;
    if (terra > 0) {
      const n = clamp(0.5 + this.n1.fbm((x / 64) * p.frequency, (y / 64) * p.frequency, p.octaves, p.persistence, p.lacunarity) * 1.5, 0, 1);
      let ht = p.terraFirme + Math.pow(n, p.heightExponent) * p.maxHeight * 30 * p.heightScale * 0.42;
      const sr = (o.serra = smooth(0.22, 0.38, n1.noise(x / 9500 + 77, y / 9500 + 13)) * p.serras);
      if (sr > 0) ht += sr * (120 + 560 * Math.pow(1 - Math.abs(n2.fbm(x / 2300, y / 2300, 4, 0.5)) * 1.9, 2));
      // igarapé cava um vale: fundo chato (baixio dos buritis) e vertentes
      const vw = 320 + w1 * 8, k = smooth(18 + w1 * 0.9, 18 + w1 * 0.9 + vw, d1);
      ht = (12 + micro) * (1 - k) + ht * k;
      if (p.terrace > 0) ht += (Math.round(ht / 54) * 54 - ht) * p.terrace;
      h = hv + (ht - hv) * terra;
      // relevo miúdo (raízes, montes, enxurrada) e sulcos de erosão no barranco; some perto da água
      const seco = smooth(8, 34, h);
      if (seco > 0) {
        const bar4 = 4 * terra * (1 - terra), sulco = 1 - Math.abs(n1.noise(x / 74 + 51, y / 74 - 17)) * 2.6;
        h += seco * (n1.noise(x / 96 - 7, y / 96 + 3) * 9 + n2.noise(x / 37, y / 37 + 21) * 3 - Math.max(0, sulco) * 17 * bar4 * bar4);
      }
    }
    // ---- leitos ----
    const ai = 40 + 130 * inner, bi2 = 34 + 135 * inner;
    if (e0 < bi2) { const k = smooth(-ai, bi2, e0); h = -62 + (h + 62) * k; }
    if (e0 < -80) h -= 44 * smooth(-80, -200, e0); // canal: na seca o rio encolhe para ele e continua fundo
    if (d1 < 34) { const k = smooth(-w1 * 0.75 - 4, 34, d1); h = Math.min(h, -30 + (h + 30) * k); }
    if (d2 < 60) { const k = smooth(-70, 60, d2); h = Math.min(h, -44 + (h + 44) * k - 22 * smooth(-55, -95, d2)); }
    // barranco solapado: na curva de fora a cheia corta a margem em degraus, com rampas onde a terra já desceu.
    // Só muda a altura acima da linha d'água, então o contorno do rio fica igual.
    if (h > 4 && e0 < 200 && inner < 0.3) {
      const c = smooth(-0.10, 0.12, n1.noise(x / 330 + 63, y / 330 - 29)) * smooth(0.3, 0.05, inner) * smooth(200, 80, e0) * (1 - terra);
      // a beirada desmancha em línguas e enxurradas: sem isto o degrau vira uma linha reta vista do outro lado do rio
      const rasga = 0.25 + 1.0 * smooth(-0.30, 0.25, n1.noise(x / 62 + 9, y / 62 - 41) + 0.45 * n2.noise(x / 23 - 5, y / 23 + 13));
      if (c > 0) h += c * rasga * (15 * smooth(6, 13, h + 3 * n2.noise(x / 31 + 2, y / 31)) + 5 * smooth(20, 25, h + n2.noise(x / 26, y / 26) * 5) - 2.5 * smooth(4, 6, h));
    }
    o.h = h - (p.waterLevel - 0.8) * 30;
    return o;
  }
}
