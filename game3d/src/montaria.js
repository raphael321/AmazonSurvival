import { fora, SENTA } from './montado.js';
import { RIO } from './nivel.js';

// Montar na capivara: chegar ao lado, subir, cavalgar e descer. As contas ficam aqui; o corpo de quem monta é de
// montado.js e o do bicho, de capivara3d.js. Unidades do jogo (48 = 1 m), z para cima.

const M = 48, LADO = SENTA.longe * M, SOBE = 1.5, DESCE = 1.1;
const FRENTE = 38, PEITO = 15; // do meio do bicho até a cabeça: um segundo corpo, para o focinho não entrar no tronco
const prende = (v, a, b) => Math.max(a, Math.min(b, v)), suave = (a, b, v) => { const t = prende((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const dif = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)), aprox = (dt, k) => 1 - Math.exp(-dt * k);
// velocidades: a passo largo, no galope e nadando. A pessoa corre a 230; o galope compensa montar
export const RITMO = { trote: 135, galope: 290, nado: 72, nadoForte: 108 };
export const TEXTO = 'E — montar';

export class Montaria {
  /** j: { world, player, capy, mesh, vida, livre(), avisa(texto, cor), som(nome, volume, tom), tranco(forca) } */
  constructor(j) { Object.assign(this, j); this.estado = null; this.u = 0; this.lado = 1; this.v = 0; this.gira = 0; this.galope = 0; this.esquiva = 0; this.t = 0; this.desde = 0; }

  /** O corpo do jogador é da montaria (alinhando, subindo, no lombo ou descendo). */
  get ativo() { return this.estado !== null && this.estado !== 'vai'; }
  get montado() { return this.estado === 'montado'; }
  /** Quanto a câmera sobe com quem monta. */
  get alto() { return this.ativo ? 24 * (1 - fora(this.u)) : 0; }

  longe() { return Math.hypot(this.capy.x - this.player.x, this.capy.y - this.player.y); }
  pode() {
    const p = this.player, c = this.capy;
    return !this.estado && c.tamed && c.state !== 'flee' && c.state !== 'eat' && this.mesh.body && !c.swimming && !p.swimming && !p.salta && !p.attack && p.grounded !== false && p.hp > 0 && !this.vida.ocupado && this.longe() < 95 && Math.abs(c.z - p.z) < 40;
  }

  // ---------- ganhar a confiança ----------
  /** Oferece a fruta: chega à frente dela, estende a palma, e ela só come se a mão chegar à boca. fim(resultado) mostra o que houve. */
  oferece(fim) {
    const p = this.player, c = this.capy, boca = () => { const b = this.mesh.boca(); return b ? { x: b.x + Math.cos(c.angle) * 4.5, y: b.y + Math.sin(c.angle) * 4.5, z: b.z - 4 } : { x: c.x + Math.cos(c.angle) * 45, y: c.y + Math.sin(c.angle) * 45, z: c.z + 32 }; };
    // correu até ela, acabou a fruta ou ela já está fugindo: a regra de sempre responde na hora
    if (c.state === 'flee' || !p.calm || p.fruits <= 0) { fim(c.offer(p)); return; }
    if (c.state === 'eat' || p.swimming || p.salta || p.attack) return;
    const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy) || 1, D = 80;
    c.state = 'atenta'; c.timer = 7;
    this.vida.chega(c.x + (dx / d) * D, c.y + (dy / d) * D, c, (aim) => {
      if (c.state !== 'atenta') return; // assustou-se no caminho
      const ponto = boca(); this.dando = { ponto, boca };
      this.vida.faz('oferecer', { aim, ponto, segura: [{ o: 'camucamu', de: 0.1, ate: 1.45, em: [0, 0, 0.02] }], marcos: [[1.45, () => { if (c.state === 'atenta') fim(c.offer(p)); this.dando = null; }]] });
    });
  }
  /** A boca se mexe: a palma vai atrás dela. */
  segueBoca() { const D = this.dando; if (!D) return; if (this.player.attack?.ponto !== D.ponto) { this.dando = null; if (this.capy.state === 'atenta') this.capy.timer = 0.6; return; } Object.assign(D.ponto, D.boca()); }

  /** Ponto ao lado do bicho. lado: 1 esquerda, -1 direita. */
  ponto(lado) { const c = this.capy; return [c.x + Math.sin(c.angle) * LADO * lado, c.y - Math.cos(c.angle) * LADO * lado]; }
  /** Na caverna, estar abaixo do nível do rio não é estar na água. */
  naGruta() { const c = this.capy, g = this.world.cave; return !!g && g.ready && g.inside(c.x, c.y, c.z); }
  /** Há chão firme e espaço para um corpo em pé ali? */
  cabe(x, y) {
    const c = this.capy, e = { x, y, z: c.z, height: 88, grounded: true };
    this.world.resolve(e, 11, c.x, c.y);
    if (Math.hypot(e.x - x, e.y - y) > 5) return false;
    const g = this.world.groundAt(x, y, c.z);
    return Math.abs(g - c.z) < 20 && (g > RIO.z - 44 || this.naGruta());
  }
  /** O lado livre, com preferência pelo pedido. */
  livreDe(prefere) { for (const l of [prefere, -prefere]) if (this.cabe(...this.ponto(l))) return l; return 0; }

  // ---------- montar ----------
  monta() {
    const p = this.player, c = this.capy, s = (p.x - c.x) * Math.sin(c.angle) - (p.y - c.y) * Math.cos(c.angle), lado = this.livreDe(s >= 0 ? 1 : -1);
    if (!lado) { this.avisa('Sem espaço para montar aqui', '#f29a4b'); return; }
    this.lado = lado; this.estado = 'vai'; this.t = 0; c.state = 'atenta'; c.naoVira = true; c.timer = 5;
    const [x, y] = this.ponto(lado);
    this.vida.chega(x, y, c, () => { this.estado = 'alinha'; this.t = 0; this.v = 0; });
  }
  /** Montado de uma vez: jogo salvo no lombo. */
  jaMontado() { const p = this.player, c = this.capy; Object.assign(c, { x: p.x, y: p.y, z: p.z, angle: p.angle, vx: 0, vy: 0, vz: 0, state: 'montada' }); this.estado = 'montado'; this.u = 1; this.v = 0; this.desde = 0; this.cabeca = null; this.eu = [p.x, p.y]; }
  desiste() { this.estado = null; this.player.monta = null; this.solta(); }
  solta() { const c = this.capy; c.naoVira = false; c.olha = null; c.height = this.altura || c.height; if (c.state === 'montada' || c.state === 'atenta') { c.state = 'idle'; c.timer = 2; } }
  /** Sai de cima agora, sem a descida: desmaio ou água. */
  larga() { if (!this.estado) return; const p = this.player; p.vz = 0; this.desiste(); }

  // ---------- descer ----------
  apeia() {
    const c = this.capy, p = this.player;
    if (c.swimming) { // escorrega para a água, ao lado
      const lado = this.lado, x = c.x + Math.sin(c.angle) * 40 * lado, y = c.y - Math.cos(c.angle) * 40 * lado;
      if (this.world.field.A(x, y) > -50) { this.avisa('Chegue mais perto da margem ou mais ao fundo para descer', '#f29a4b'); return; }
      this.larga(); this.escorrega = { t: 0, vx: Math.sin(c.angle) * lado * 95, vy: -Math.cos(c.angle) * lado * 95 };
      p.swimming = true; p.swimT = 0; this.som('baque', 0.25, 0.8); return;
    }
    if (c.grounded === false) return;
    this.freia = true;
  }

  // ---------- quadro ----------
  /** Antes do passo do jogador. quer: direção no mundo (até 1). Devolve true se quem move o jogador é a montaria. */
  update(dt, { quer, corre, pula }) {
    const p = this.player, c = this.capy;
    if (this.escorrega && (this.escorrega.t += dt) > 0) { const e = this.escorrega, k = Math.max(0, 1 - e.t / 0.45); if (!k) this.escorrega = null; else { const x = p.x, y = p.y; p.x += e.vx * k * dt; p.y += e.vy * k * dt; this.world.resolve(p, 12, x, y); } }
    if (!this.estado) return false;
    this.t += dt;
    if (this.estado === 'vai') { if (!this.vida.vai) this.desiste(); return false; }
    if (this.estado === 'alinha') { this.alinha(dt, quer); this.bicho(dt, 0, 0, false); return this.ativo; }
    if (this.estado === 'sobe') {
      this.u = Math.min(1, this.u + dt / SOBE);
      if (this.u >= 1) { this.estado = 'montado'; this.desde = 0; this.som('baque', 0.16, 1.3); }
      this.bicho(dt, 0, 0, false);
    } else if (this.estado === 'desce') {
      this.u = Math.max(0, this.u - dt / DESCE); this.bicho(dt, 0, 0, false);
      if (this.u <= 0) { this.corpo(); this.som('baque', 0.22, 1.1); p.vx = p.vy = 0; this.desiste(); return true; }
    } else {
      this.desde += dt;
      let [qx, qy] = quer;
      if (this.freia) {
        qx = qy = 0;
        if (Math.abs(this.v) < 14) {
          this.freia = false; const lado = this.livreDe(this.lado);
          if (lado) { this.lado = lado; this.estado = 'desce'; this.v = 0; } else this.avisa('Sem espaço para descer aqui', '#f29a4b');
        }
      }
      this.bicho(dt, qx, qy, corre, pula);
    }
    this.corpo(dt);
    return true;
  }

  alinha(dt, quer) {
    const p = this.player, c = this.capy, [x, y] = this.ponto(this.lado), dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy), a = dif(c.angle, p.angle);
    if (Math.hypot(...quer) > 0.3 || p.swimming) { this.desiste(); return; }
    const anda = Math.min(d, 62 * dt), k = d > 0.01 ? anda / d : 0;
    p.x += dx * k; p.y += dy * k; p.vx = p.vy = 0; p.angle += prende(a, -5.5 * dt, 5.5 * dt); p.time += dt; p.running = false;
    p.z = this.world.stepZ(p, dt);
    if ((d < 0.8 && Math.abs(a) < 0.03 && this.t > 0.15) || this.t > 1.4) {
      if (d > 8) { this.desiste(); return; }
      p.x = x; p.y = y; p.angle = c.angle; this.estado = 'sobe'; this.u = 0; this.eu = [x, y]; c.state = 'montada'; this.altura ??= c.height; this.som('coleta', 0.2, 0.8);
    }
  }

  /** Árvore, pedra ou tora na linha do galope: quanto a capivara torce o rumo pedido (rad) para passar ao lado. 0 = caminho livre, ou nada livre perto. */
  desvio(dt, rumo) {
    const c = this.capy, W = this.world, longe = FRENTE + 40 + this.v * 0.75;
    if ( c.swimming || this.naGruta()) { this.esquiva = this.quer = 0; return 0; }
    if ((this.sonda = (this.sonda || 0) - dt) <= 0) { // vinte vezes por segundo bastam
      this.sonda = 0.05;
      // um corpo de mentira anda na frente dela: o que o segura ou o empurra para o lado vai segurar a capivara. A altura é a dela com quem monta: por baixo de tora caída ela passa sozinha, com gente no lombo não
      const livre = (o) => {
        const a = rumo + o, x = Math.cos(a), y = Math.sin(a), e = { x: c.x, y: c.y, z: c.z, height: this.montado ? 108 : 62, grounded: true, swimming: false };
        for (let s = 22; s < (Math.abs(o) > 1.2 ? Math.min(longe, 110) : longe); s += 22) { // andando rente à tora basta ver o próximo corpo
          const px = e.x, py = e.y; e.x = c.x + x * s; e.y = c.y + y * s; W.resolve(e, PEITO + 3, px, py);
          const ex = e.x - c.x - x * s, ey = e.y - c.y - y * s, atras = -(ex * x + ey * y); // encostada, o primeiro passo ainda raspa de lado; o que empurra para trás é parede
          if (atras > 4 || Math.hypot(ex, ey) > (s < 50 ? 14 : 3)) return false;
          e.z = Math.max(RIO.z, W.groundAt(e.x, e.y, e.z));
        }
        return true;
      };
      this.quer = 0; if ((this.firme = (this.firme || 0) - 0.05) < 0) this.lado0 = 0; // escolheu um lado: fica nele por um segundo, para não ir e vir diante de um canto
      if (!livre(0)) {
        const acha = (l) => { for (const o of [0.2, 0.4, 0.6, 0.85, 1.1, 1.4, 1.65, 1.9, 2.2]) if (livre(o * l)) return o * l; return 0; };
        if (this.lado0) this.quer = acha(this.lado0) || acha(-this.lado0); // beco: aí sim volta pelo outro lado
        else { const e = acha(1), d = acha(-1); this.quer = !e || (d && -d < e) ? d : e; }
        if (this.quer) { this.lado0 = Math.sign(this.quer); this.firme = 1; }
      }
    }
    this.esquiva += (this.quer - this.esquiva) * aprox(dt, this.quer ? 14 : 5);
    return this.esquiva;
  }

  /** O bicho levado por quem monta: vira aos poucos, acelera e freia, salta, nada. */
  bicho(dt, qx, qy, corre, pula) {
    const c = this.capy, W = this.world, mag = Math.min(1, Math.hypot(qx, qy)), nada = c.swimming, anda = this.montado;
    let d = mag > 0.05 ? dif(Math.atan2(qy, qx), c.angle) : 0; const fundo = nada || c.z > RIO.z - 4 || this.naGruta() ? 0 : RIO.z - c.z;
    if (anda && mag > 0.3 && Math.abs(d) < (Math.abs(this.esquiva) > 0.5 ? 2.9 : 1.5)) { const r = Math.atan2(qy, qx), e = this.desvio(dt, r); if (Math.abs(e) > 0.02) d = dif(r + e, c.angle); } else this.esquiva = 0;
    let alvo = mag * (nada ? (corre ? RITMO.nadoForte : RITMO.nado) : (corre ? RITMO.galope : RITMO.trote) * (1 - 0.58 * suave(4, 32, fundo)));
    alvo *= prende(0.3 + 0.75 * Math.cos(d), 0.26, 1); // para virar muito, primeiro diminui
    // na ladeira forte ela perde o embalo
    const sobe = this.ladeira ?? 0; alvo *= 1 - 0.35 * suave(0.35, 1, sobe);
    this.v += (alvo - this.v) * aprox(dt, alvo > this.v ? (nada ? 1.8 : 2.6) : this.freia ? 7 : 4.2);
    if (this.v < 1.5 && !alvo) this.v = 0;
    const max = (nada ? 1.5 : 3 - 1.3 * suave(140, 270, this.v)) * (c.grounded === false ? 0.35 : 1);
    this.gira += (prende(d * 4.5, -max, max) - this.gira) * aprox(dt, 9); if (!anda) this.gira = 0;
    c.angle += this.gira * dt; c.naoVira = true; c.graze += (0 - c.graze) * aprox(dt, 4);
    c.vx = Math.cos(c.angle) * this.v; c.vy = Math.sin(c.angle) * this.v;
    // parada, subindo ou descendo, o corpo dela não anda
    const x0 = c.x, y0 = c.y, z0 = c.z;
    c.height = anda ? 108 : this.altura || c.height;
    c.x += c.vx * dt; c.y += c.vy * dt;
    const G = anda && this.golpe; if (G) { c.x += G.x * dt; c.y += G.y * dt; const k = Math.exp(-dt * 9); G.x *= k; G.y *= k; if (Math.hypot(G.x, G.y) < 4) this.golpe = null; }
    if (anda) {
      W.resolve(c, 16, x0, y0);
      this.peito(dt);
      const foi = Math.hypot(c.x - x0, c.y - y0) / Math.max(dt, 1e-4); // bateu: perde a velocidade em vez de patinar
      if (dt > 0 && foi < this.v * 0.8) this.v = Math.max(foi, this.v - 900 * dt);
      const s = Math.hypot(c.x - x0, c.y - y0), l = c.grounded !== false && s > 0.3 ? (Math.max(RIO.z, W.groundAt(c.x, c.y, c.z)) - Math.max(RIO.z, z0)) / s : 0; this.ladeira = (this.ladeira ?? 0) + (l - (this.ladeira ?? 0)) * aprox(dt, 5);
      const ar = c.grounded === false, vz = c.vz || 0;
      if (pula && !nada) { c.wantJump = true; if (c.grounded !== false) this.som('baque', 0.2, 1.4); }
      c.z = W.stepZ(c, dt);
      if (ar && c.grounded !== false) { this.som('baque', prende(-vz / 700, 0.25, 0.7), 0.9); this.tranco(prende(-vz / 900, 0.15, 0.8)); }
      if (!nada && c.swimming) this.v *= 0.5;
    } else c.z = W.stepZ(c, dt);
    const m = Math.hypot(c.x - x0, c.y - y0) / Math.max(dt, 1e-4); if (m < this.v) { c.vx *= m / (this.v || 1); c.vy *= m / (this.v || 1); }
    this.galope += (suave(170, 250, m) - this.galope) * aprox(dt, 6);
    c.olha = anda && mag > 0.05 ? prende(d, -0.8, 0.8) : 0;
  }
  peito() {
    const c = this.capy, W = this.world, hx = c.x + Math.cos(c.angle) * FRENTE, hy = c.y + Math.sin(c.angle) * FRENTE, a = this.cabeca || (this.cabeca = { x: hx, y: hy, noclip: false });
    const px = Math.hypot(a.x - hx, a.y - hy) < 30 ? a.x : hx, py = px === a.x ? a.y : hy, e = { x: hx, y: hy, z: c.z, height: 62, grounded: c.grounded, swimming: c.swimming };
    W.resolve(e, PEITO, px, py);
    let dx = e.x - hx, dy = e.y - hy; const d = Math.hypot(dx, dy); if (d > 7) { dx *= 7 / d; dy *= 7 / d; }
    if (d > 0.01) { const x = c.x, y = c.y; c.x += dx; c.y += dy; W.resolve(c, 16, x, y); }
    a.x = c.x + Math.cos(c.angle) * FRENTE; a.y = c.y + Math.sin(c.angle) * FRENTE;
  }

  /** O jogador vai junto: x e y saem do assento, a altura é a do bicho. */
  corpo(dt = 0) {
    const p = this.player, c = this.capy, f = this.lado * LADO * fora(this.u);
    p.x = c.x + Math.sin(c.angle) * f; p.y = c.y - Math.cos(c.angle) * f; p.angle = c.angle; p.vx = c.vx; p.vy = c.vy; p.vz = 0; p.time += dt;
    p.z = c.z; p.grounded = true; p.swimming = false; p.running = this.v > 190; if (p.running) p.lastRun = p.time;
    p.attack = p.salta = p.apoio = null; this.eu = [p.x, p.y];
  }
  /** Depois de tudo que empurra o jogador (bicho grande, fim do mapa): o bicho dele vai junto. */
  acerta() {
    if (!this.ativo || !this.eu || this.estado === 'alinha') return;
    const p = this.player, c = this.capy, dx = p.x - this.eu[0], dy = p.y - this.eu[1]; if (!dx && !dy) return;
    const x = c.x, y = c.y; c.x += dx; c.y += dy; this.world.resolve(c, 16, x, y); p.x += c.x - x - dx; p.y += c.y - y - dy; this.eu = [p.x, p.y]; this.v *= 0.9;
  }
  /** Mordida: o golpe empurra os dois por um instante e ninguém cai. */
  apanha(kx, ky) { if (!this.ativo) return; this.golpe = { x: kx * 130, y: ky * 130 }; this.v *= 0.55; }

  /** Depois do corpo do bicho se mexer: entrega a pose à pessoa. Subindo e descendo a mão tem o lombo de verdade para segurar. */
  pose() {
    const p = this.player, c = this.capy;
    if (!this.ativo || this.estado === 'alinha') { p.monta = null; return; }
    const s = this.mesh.sela(); if (!s) { p.monta = null; return; }
    p.monta = { pose: { ...s, u: this.u, lado: this.lado, longe: SENTA.longe, v: Math.hypot(c.vx, c.vy) / M, galope: this.galope, curva: this.gira, olha: c.olha || 0, desce: this.estado === 'desce' } };
  }

  /** A pé, ninguém atravessa a capivara: ancas e peito empurram; a domada dá licença. */
  separa() {
    const p = this.player, c = this.capy; if (this.ativo || p.salta || p.noclip || Math.abs(c.z - p.z) > 40) return;
    for (const [f, r] of [[-15, 25], [15, 25], [36, 21]]) {
      const x = c.x + Math.cos(c.angle) * f, y = c.y + Math.sin(c.angle) * f, dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy), falta = r - d;
      if (falta <= 0 || d < 0.01) continue;
      const cede = c.tamed && !this.estado ? 0.6 : 0, X = p.x, Y = p.y, x0 = c.x, y0 = c.y;
      if (cede) { c.x -= (dx / d) * falta * cede; c.y -= (dy / d) * falta * cede; this.world.resolve(c, 16, x0, y0); }
      p.x += (dx / d) * falta * (1 - cede); p.y += (dy / d) * falta * (1 - cede); this.world.resolve(p, 12, X, Y);
    }
  }
  dica() { return !this.montado || this.desde > 8 ? '' : 'E — descer · Shift — galopar · Espaço — saltar'; }
}
