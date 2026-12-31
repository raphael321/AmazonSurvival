import * as THREE from 'three';
import { RIO } from './nivel.js';

// Vitória-régia boia presa por um cabo mole. Quem nada ou anda na água empurra a folha com o corpo: ela sai da
// frente, encosta nas vizinhas, inclina-se um pouco e volta devagar quando a passagem fica livre.
// As contas valem só para as folhas perto do jogador; o desenho continua no PropPool, e o shader soma o desvio.
const M = 48, MAX = 14, CABO = 120, LONGE = 420;
const uRegia = { value: Array.from({ length: MAX }, () => new THREE.Vector4(1e9, 1e9, 0, 0)) }; // x, z de origem · desvio x, z
const uRegiaT = { value: Array.from({ length: MAX }, () => new THREE.Vector3()) }; // inclinação x, z · afunda
export const regiaUniforms = { uRegia, uRegiaT };
export const REGIA_GLSL = /* glsl */ `
uniform float uNivel; // a folha acompanha a água; na seca, assenta no fundo
uniform vec4 uRegia[${MAX}];
uniform vec3 uRegiaT[${MAX}];
void boia(inout vec3 p, vec2 o) {
  for (int i = 0; i < ${MAX}; i++) {
    vec2 d = uRegia[i].xy - o;
    if (dot(d, d) > 1.0) continue;
    vec2 q = p.xz - o; p.y += dot(q, uRegiaT[i].xy) - uRegiaT[i].z; p.xz += uRegia[i].zw;
  }
}`;

export class Regias {
  constructor(world) { this.world = world; this.folhas = new Map(); this.corpos = []; this.t = 9; this.usadas = 0; }

  /** Um corpo na água neste quadro. r: meia largura. */
  corpo(x, y, r, vx = 0, vy = 0) { this.corpos.push({ x, y, r, vx, vy }); }

  update(dt, px, py) {
    const F = this.folhas, W = this.world;
    if ((this.t += dt) > 0.3) {
      this.t = 0;
      for (const q of W.streamer.propsNear(px, py, LONGE)) if (q.sp === 'vitoria' && !F.has(q.id)) F.set(q.id, { x: q.x, y: q.y, r: M * q.s, ox: 0, oy: 0, vx: 0, vy: 0, ix: 0, iy: 0, fundo: 0 });
      for (const [id, f] of F) if (Math.hypot(f.x - px, f.y - py) > LONGE + 150) F.delete(id);
    }
    if (!F.size && !this.usadas) { this.corpos.length = 0; return; }
    dt = Math.min(dt, 0.05);
    const L = [...F.values()].filter((f) => (this.corpos.length || f.ox || f.oy || f.vx || f.vy) && W.field.A(f.x, f.y) < -5);
    for (const f of L) {
      f.ax = f.ox; f.ay = f.oy;
      f.vx += (-2.2 * f.ox - 1.9 * f.vx) * dt; f.vy += (-2.2 * f.oy - 1.9 * f.vy) * dt; // cabo e arrasto da água
      f.ox += f.vx * dt; f.oy += f.vy * dt;
    }
    for (let volta = 0; volta < 5; volta++) {
      // folha contra folha: não sobem uma na outra mais do que já estavam
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const a = L[i], b = L[j], min = Math.min(a.r + b.r, Math.hypot(a.x - b.x, a.y - b.y)), dx = b.x + b.ox - a.x - a.ox, dy = b.y + b.oy - a.y - a.oy, d = Math.hypot(dx, dy) || 1;
        if (d >= min) continue;
        const k = (min - d) / d / 2; a.ox -= dx * k; a.oy -= dy * k; b.ox += dx * k; b.oy += dy * k;
      }
      for (const f of L) {
        const o = Math.hypot(f.ox, f.oy), cabo = CABO + f.r * 0.5; if (o > cabo) { f.ox *= cabo / o; f.oy *= cabo / o; }
        f.fundo = 0;
        for (const c of this.corpos) {
          let dx = f.x + f.ox - c.x, dy = f.y + f.oy - c.y; const min = f.r + c.r, d = Math.hypot(dx, dy) || 0.01, falta = min - d;
          if (falta <= 0) continue;
          dx /= d; dy /= d;
          // de frente, a folha escorrega para o lado em que já está, em vez de ser levada rio afora
          const v = Math.hypot(c.vx, c.vy), s = v > 5 ? Math.sign(c.vx * dy - c.vy * dx) || 1 : 0, w = s * 0.7 * Math.max(0, v ? (c.vx * dx + c.vy * dy) / v : 0), nx = dx - dy * w, ny = dy + dx * w;
          let e = falta; const X = f.x + f.ox, Y = f.y + f.oy;
          if (W.field.A(X + nx * (e + f.r * 0.3), Y + ny * (e + f.r * 0.3)) > -2) { f.ox -= dy * e * (s || 1); f.oy += dx * e * (s || 1); } // encostou na margem
          else { f.ox += nx * e; f.oy += ny * e; }
        }
      }
    }
    // nunca salta de um quadro para outro: se não dá tempo de abrir, a folha afunda sob o corpo
    for (const f of L) { const dx = f.ox - f.ax, dy = f.oy - f.ay, d = Math.hypot(dx, dy), m = 260 * dt; if (d > m) { f.ox = f.ax + dx * m / d; f.oy = f.ay + dy * m / d; } }
    const amac = 1 - Math.exp(-dt * 7);
    for (const f of L) {
      // o que o cabo e a margem não deixaram abrir: a folha afunda sob o corpo
      let falta = 0; for (const c of this.corpos) falta = Math.max(falta, f.r + c.r * 0.7 - Math.hypot(f.x + f.ox - c.x, f.y + f.oy - c.y));
      f.fundo = Math.max(0, falta);
      if (dt > 0) { const vx = (f.ox - f.ax) / dt, vy = (f.oy - f.ay) / dt, v = Math.hypot(vx, vy), k = v > 220 ? 220 / v : 1; f.vx = vx * k; f.vy = vy * k; }
      f.ix += (Math.max(-0.10, Math.min(0.10, f.vx * 0.0007)) - f.ix) * amac; f.iy += (Math.max(-0.10, Math.min(0.10, f.vy * 0.0007)) - f.iy) * amac;
      f.desce = (f.desce || 0) + (Math.min(16, f.fundo * 0.9) - (f.desce || 0)) * amac;
      if (Math.abs(f.ox) + Math.abs(f.oy) < 0.05 && Math.abs(f.vx) + Math.abs(f.vy) < 0.3 && f.desce < 0.05) f.ox = f.oy = f.vx = f.vy = f.ix = f.iy = f.desce = 0;
    }
    const V = [...F.values()].filter((f) => f.ox || f.oy || f.desce).sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py)), n = Math.min(MAX, V.length);
    for (let i = 0; i < Math.max(n, this.usadas); i++) {
      const f = V[i]; if (i >= n) { uRegia.value[i].set(1e9, 1e9, 0, 0); continue; }
      uRegia.value[i].set(f.x, f.y, f.ox, f.oy); uRegiaT.value[i].set(f.ix, f.iy, f.desce);
    }
    this.usadas = n; this.corpos.length = 0;
  }
}
