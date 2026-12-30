// Quem cai numa fenda de pedra sem saída não fica preso: o jogo percebe e devolve a pessoa ao último lugar aberto.
// Só age depois de provar, andando com um corpo de mentira para 16 lados, que de fato não há saída.
import { beiraDeSubir } from './transpor.js';
import { RIO } from './nivel.js';

const RAIO = 45, ESPERA = 1.2, LADOS = 16, PASSOS = 50, DT = 1 / 60, V = 230;

/** Dá para sair daqui andando neste rumo? */
export function sai(world, p, a) {
  const f = { x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, height: p.height, daPe: p.daPe, swimDepth: p.swimDepth, swimming: p.swimming, swimT: 0, grounded: true }, dx = Math.cos(a) * V * DT, dy = Math.sin(a) * V * DT;
  for (let i = 0; i < PASSOS; i++) {
    const x = f.x, y = f.y; f.x += dx; f.y += dy;
    world.resolve(f, 12, x, y); f.z = world.stepZ(f, DT);
    if (Math.hypot(f.x - p.x, f.y - p.y) > RAIO) return true;
    if (i === 24 && Math.hypot(f.x - p.x, f.y - p.y) < 2) return false; // encostado de frente: não vai a lugar nenhum
  }
  return false;
}

/** Lugares em pé em volta, do mais perto ao mais longe: chão seco e manso, sem tronco nem pedra em cima. Na caverna, o meio do túnel. */
function abertos(world, p) {
  const L = [], c = world.cave;
  if (c && c.inside(p.x, p.y, p.z)) { for (const q of c.path) if (Math.hypot(q.x - p.x, q.y - p.y) > RAIO + 10) L.push({ x: q.x, y: q.y, z: q.floor + 4 }); return L.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, 14); }
  for (let r = 60; r < 500 && L.length < 14; r += 40) for (let k = 0; k < 12 && L.length < 14; k++) {
    const x = p.x + Math.cos(k * 0.5236 + r) * r, y = p.y + Math.sin(k * 0.5236 + r) * r, z = world.field.H(x, y);
    if (z < RIO.z + 2 || world.field.slope(x, y) > 0.8 || world.noTronco(x, y, z, 14)) continue;
    if (world.physics.bodiesNear(x, y).some((b) => world.physics.alturaEm(b, x, y, z + 3000) > z + 6)) continue;
    L.push({ x, y, z });
  }
  return L;
}

export class Destrava {
  /** solta(lugar): leva o jogador para { x, y, z }. */
  constructor(world, solta) { Object.assign(this, { world, solta, trilha: [], t: 0, z: 0, vezes: 0, prova: null }); this.ancora = { x: 1e9, y: 0 }; }

  update(dt, p, quer) {
    const cai = Math.abs(p.z - this.z) > 1; this.z = p.z;
    if (p.salta || p.noclip || p.attack || cai) return;
    const anda = Math.hypot(quer[0], quer[1]) > 0.3, u = this.trilha[this.trilha.length - 1];
    if (p.grounded !== false && (!u || Math.hypot(u.x - p.x, u.y - p.y) > 40)) { this.trilha.push({ x: p.x, y: p.y, z: p.z }); if (this.trilha.length > 14) this.trilha.shift(); }
    if (Math.hypot(p.x - this.ancora.x, p.y - this.ancora.y) > 40) { this.ancora = { x: p.x, y: p.y }; this.t = this.vezes = 0; this.prova = null; return; }
    if (!this.prova) {
      if (anda) this.t += dt;
      if (this.t < ESPERA) return;
      this.prova = { onde: { ...p, x: p.x, y: p.y, z: p.z }, k: 0, volta: -1 };
    }
    // um rumo por quadro, para não pesar
    const P = this.prova;
    if (sai(this.world, P.onde, (P.k * Math.PI * 2 * 7) / LADOS)) {
      if (P.volta < 0) { this.t = -3; this.prova = null; return; } // há saída: era só uma parede
      this.trilha.length = P.volta + 1; this.prova = null; this.t = 0; this.solta(P.alvo); return;
    }
    // dá para subir com Espaço: primeiro a pessoa tenta por conta própria
    const a = (P.k * Math.PI * 2 * 7) / LADOS;
    if (P.volta < 0 && this.vezes < 1 && beiraDeSubir(this.world, P.onde, Math.cos(a), Math.sin(a), 52)) { this.vezes++; this.t = -3; this.prova = null; return; }
    if (++P.k < LADOS) return;
    // sem saída: o lugar mais recente da caminhada, longe daqui, de onde se sai
    let v = P.volta < 0 ? this.trilha.length - 1 : P.volta - 1;
    const longe = (q) => Math.hypot(q.x - p.x, q.y - p.y);
    while (v >= 0 && longe(this.trilha[v]) < RAIO + 10) v--;
    if (v >= 0 && longe(this.trilha[v]) > 500) v = -1; // rastro velho, de antes de reaparecer em outro lugar
    if (v < 0) {
      // sem caminhada guardada (jogo reaberto dentro da fenda): procura lugar aberto em volta
      if (P.procurou) { this.prova = null; this.t = -3; return; }
      P.procurou = true; this.trilha = abertos(this.world, p).reverse(); v = this.trilha.length - 1;
      if (v < 0) return;
    }
    P.volta = v; P.alvo = this.trilha[v]; P.k = 0; P.onde = { ...p, ...this.trilha[v], swimming: false };
  }
}
