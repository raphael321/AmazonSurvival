import * as THREE from 'three';
import { FISGAR, SOLTAR } from './gestos-vida.js';
import { peixeSolto } from './comidas.js';
import { respingaAgua } from './toque-agua.js';
import { RIO } from './nivel.js';

// Pesca com a lança: parado na beira, os peixes perdem o medo e chegam perto; andando na água, eles fogem.
// O clique perto de um peixe vira a fisgada: a ponta desce até onde o peixe vai estar. Quem se mexeu depois escapa.

const PONTA = 1.3 * 48, ALCANCE = 92;
const { Vector3: V } = THREE;

export class Pesca {
  /** j: { world, player, playerMesh, inv, combat, fish, som, avisa, age, recebe } */
  constructor(j) {
    this.j = j; this.quieto = 0; this.na = null; // peixe na ponta da lança: { grande }
    this.longe = null; // peixe preso numa lança arremessada: { grande, lanca }
    this.malhas = [peixeSolto(), peixeSolto()]; // a da mão e a da lança longe, prontas desde a abertura
    for (const m of this.malhas) { m.traverse((o) => { o.userData.move = true; }); m.visible = false; j.scene.add(m); }
    j.fish.guia = (f) => this.guia(f);
  }

  naBeira() {
    const { player: p, world } = this.j;
    if (p.subsolo || p.naCanoa || p.swimming || p.salta || p.z > RIO.z + 26) return false;
    for (let k = 0; k < 8; k++) if (world.field.A(p.x + Math.cos(k * 0.785) * 60, p.y + Math.sin(k * 0.785) * 60) < -14) return true;
    return false;
  }

  guia(f) {
    if (!this.beira || f.jump >= 0) return null;
    const p = this.j.player, dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy);
    if (this.susto > 0 && d < 260) return { ang: Math.atan2(dy, dx) + Math.sin(f.seed) * 0.5, pressa: 2.4 };
    if (f.big || d > Math.min(1000, 520 + 16 * Math.max(0, this.quieto - 6)) || this.quieto < 2.5 || f.seed % 3 > 2) return null; // um terço não quer saber; quem espera mais chama os de mais longe
    // há peixe a caminho enquanto ele de fato se aproxima; o que dá voltas do outro lado de um banco de areia não conta
    if (f.espera !== this.vez) { f.espera = this.vez; f.melhor = 1e9; }
    if (d < 170 || d < f.melhor - 12) { f.melhor = Math.min(f.melhor, d); this.vindo = 4; }
    // roda devagar em volta de um ponto à frente de quem pesca, dentro da água funda
    const olha = this.j.mira(), c = Math.cos(olha), s = Math.sin(olha), H = this.j.world.field.A.bind(this.j.world.field);
    let ax = p.x + c * 66, ay = p.y + s * 66;
    if (H(ax, ay) > -16) { let m = 0; for (let k = 0; k < 12; k++) { const x = p.x + Math.cos(k * 0.524) * 72, y = p.y + Math.sin(k * 0.524) * 72, h = H(x, y); if (h < m) { m = h; ax = x; ay = y; } } }
    const ex = ax - f.x, ey = ay - f.y, e = Math.hypot(ex, ey), volta = e < 60 ? 1.45 * (f.seed % 2 > 1 ? 1 : -1) : 0;
    return { ang: Math.atan2(ey, ex) + volta, pressa: e > 160 ? 0.9 : 0.42 };
  }

  /** Esperou bastante e nenhum peixe veio: este pedaço de margem não tem peixe. */
  get vazio() { return this.quieto > 25 && !(this.vindo > 0); }

  /** Peixe que a lança alcança daqui, na direção do golpe. */
  alvo(aim) {
    if (!this.beira || this.na) return null;
    const p = this.j.player; let m = null, nota = 1e9;
    for (const f of this.j.fish.fish) {
      if (!f.alive) continue;
      const t = FISGAR.toca, fundo = f.big ? f.depth : f.nado ?? f.depth, x = f.x + Math.cos(f.ang) * (f.vel || 0) * t, y = f.y + Math.sin(f.ang) * (f.vel || 0) * t, d = Math.hypot(x - p.x, y - p.y);
      if (d > ALCANCE || d < 16) continue;
      const a = Math.abs(Math.atan2(Math.sin(Math.atan2(y - p.y, x - p.x) - aim), Math.cos(Math.atan2(y - p.y, x - p.x) - aim)));
      if (a < 1 && d + a * 50 < nota) { nota = d + a * 50; m = { f, x, y, z: RIO.z - fundo }; }
    }
    return m;
  }

  /** Chamado ao escolher o golpe da lança: devolve a fisgada, ou nada para o golpe comum. */
  escolhe(a) {
    if (this.j.inv.id !== 'lanca') return null;
    const m = this.alvo(a.aim); if (!m) return null;
    const p = this.j.player, dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy) || 1;
    // a mão desce até a lança caber entre o ombro e o peixe
    const mao = new V(p.x + (dx / d) * 16, 0, p.y + (dy / d) * 16), longe = Math.min(PONTA * 0.94, Math.hypot(m.x - mao.x, m.y - mao.z));
    mao.y = m.z + Math.sqrt(PONTA * PONTA - longe * longe);
    const mira = new V(m.x - mao.x, m.z - mao.y, m.y - mao.z).normalize();
    a.aim = Math.atan2(dy, dx); a.arma = 'lanca'; a.fisga = m; a.ponto = { x: mao.x, y: mao.z, z: mao.y }; a.mira = mira.toArray(); a.anda = 0;
    return FISGAR;
  }

  /** A ponta chegou: acertou se o peixe ainda está ali. */
  bate(a) {
    const { x, y, f } = a.fisga;
    respingaAgua(x, y, 0.5, 12); this.j.som.toca('baque', 0.3, 1.7); this.susto = 2.5; this.quieto = 0;
    const erro = Math.hypot(f.x - x, f.y - y);
    if (f.alive && erro < (f.big ? 34 : 15)) this.pega(f); else this.j.avisa('O peixe escapou', '#f29a4b');
  }

  pega(f) {
    this.na = { grande: f.big, tamanho: f.size }; f.alive = false; this.j.som.toca('carne', 0.45, 1.5);
    this.mostra(this.malhas[0], this.na, this.j.playerMesh.armas.lanca);
  }
  mostra(m, peixe, pai) { m.scale.setScalar(peixe.grande ? 2.4 : 1); m.position.set(0, 1.24, 0); m.rotation.set(0, 0.3, 0); pai.add(m); m.visible = true;
  }

  update(dt) {
    const { player: p, combat, inv } = this.j, v = Math.hypot(p.vx, p.vy);
    this.beira = this.naBeira();
    this.susto = Math.max(0, (this.susto || 0) - dt);
    if (v > 70 && p.z < RIO.z + 2) this.susto = 0.6;
    this.quieto = this.beira && v < 22 && !this.susto ? this.quieto + dt : 0; if (!this.quieto) this.vez = (this.vez || 0) + 1; this.vindo = Math.max(0, (this.vindo || 0) - dt);
    // lança arremessada: pega o peixe que estiver no caminho da ponta
    for (const l of combat.lancas) if (!l.presa && !l.solta && !this.longe) {
      const d = l.vel.clone().normalize(), t = l.g.position.clone().addScaledVector(d, PONTA);
      if (t.y > RIO.z || t.y < RIO.z - 60) continue;
      const f = this.j.fish.fish.find((q) => q.alive && Math.hypot(q.x - t.x, q.y - t.z) < (q.big ? 40 : 20));
      if (f) { this.longe = { grande: f.big, tamanho: f.size, lanca: l }; f.alive = false; this.mostra(this.malhas[1], this.longe, l.g); this.j.som.toca('carne', 0.4, 1.5); }
    }
    if (this.longe?.lanca.fim && !this.na) { this.na = this.longe; this.longe = null; this.malhas[1].visible = false; this.mostra(this.malhas[0], this.na, this.j.playerMesh.armas.lanca); }
    // tira o peixe da ponta assim que a mão estiver livre
    if (this.na && inv.id === 'lanca' && !p.attack && !p.naCanoa && !p.swimming && v < 40) {
      const n = this.na.grande ? 6 : 1;
      this.j.age(SOLTAR, { segura: [{ o: 'peixeSolto', mao: 'e', de: SOLTAR.marcos.tira[0], ate: 2.25 }], marcos: [[SOLTAR.marcos.tira[0], () => { this.malhas[0].visible = false; this.na = null; this.j.recebe('peixe_cru', n); }]] });
    }
  }
}
