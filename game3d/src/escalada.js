import * as THREE from 'three';
import { beiraDeSubir, planoDeSubir, avanca, NA_CORDA } from './transpor.js';
import { altura, CICLO, CORPO, DESCANSO } from './pendura.js';
import { CordaSolta, Fio, Linha, corpoDe, raio, rochas } from './linha.js';
import { fazGancho, noGancho } from './gancho.js';
import { mochila, recebe } from './itens.js';

// Subir por corda e por cipó. O cipó já está lá; a corda com gancho o jogador faz, lança numa parede de pedra e ela fica
// no lugar até ser recolhida. Aqui é a regra e o caminho do corpo; a pose é de pendura.js, a corda, de linha.js, e a
// passagem pela beirada é a mesma de subir em pedra (salto.js), entrando nela já pendurado. Descer é tudo ao contrário.
// Unidades do jogo (48 = 1 m), z para cima.

const M = 48, ALTO = [2.35 * M, 9.7 * M], ITEM = 'corda_gancho';
const NOMES = { cipo: 'Pedra do Cipó', mata: 'Pedra da Mata', alta: 'Pedra Alta' };
const PREMIO = { cipo: [['corda', 4], ['flecha', 6]], mata: [['ferro', 4], ['castanha', 6]], alta: [['ferro', 6], ['couro', 5], ['flecha', 12]] };
const PASSO = CICLO * M; // quanto se sobe numa volta do movimento
const RITMO = { sobe: 0.9, depressa: 1.25, desce: 1.0, escorre: 1.35 }; // voltas por segundo
const ENTRA = 1.05, SAI = 0.85, VOO = 0.8, CAI = 0.55; // s
const FOLHA = () => 'passo_folha_' + (1 + (Math.random() * 6 | 0)); // a fibra na mão
const prende = (v, a, b) => (v < a ? a : v > b ? b : v), suave = (t) => { t = prende(t, 0, 1); return t * t * (3 - 2 * t); };

export class Escalada {
  /** j: { scene, world, player, vida, coleta, pronto() -> o jogo salvo já voltou, som(nome, volume, tom), tranco(f), avisa(texto, cor), mao() -> Vector3 da mão direita no mundo } */
  constructor(j) {
    Object.assign(this, j); this.linhas = []; this.estado = null; this.t = 0; this.fase = 0; this.k = 0; this.v = 0; this.mudou = false; this.guardadas = []; this._t = 0; this.parede = null; this.voo = null; this.postos = new Set(); this.vistos = new Set();
    this.solto = fazGancho(); this.solto.visible = false; this.scene.add(this.solto); this.corda = new CordaSolta(this.scene); // já existem na abertura: o material não compila no primeiro lançamento
  }
  /** O corpo é da escalada. */
  get ativo() { return this.estado !== null && this.estado !== 'vai'; }
  /** Pendurado, com as mãos ocupadas. */
  get naCorda() { return this.estado === 'entra' || this.estado === 'corda' || this.estado === 'sai'; }

  // ---------- onde ----------
  /** Mede a parede à frente de (x, y, z): a linha por onde uma corda desceria. null se não serve; { motivo } se quase. */
  mede(x, y, z, dx, dy, alcance = 170, tipo = 'corda', corpos = rochas(this.world, x + dx * 60, y + dy * 60, 160)) {
    if (!corpos.length) return null;
    const em = (h, l = 0) => raio(corpos, x - dy * l, y + dx * l, z + h, dx, dy), baixo = Math.min(em(34), em(60)); if (baixo > alcance) return null;
    const a = em(50, 16), b = em(50, -16); if (Number.isFinite(a) && Number.isFinite(b)) { const g = -Math.atan2(a - b, 32); if (Math.abs(g) > 0.9) return null; if (Math.abs(g) > 0.02) { const c = Math.cos(g), s = Math.sin(g), nx = dx * c - dy * s, ny = dx * s + dy * c, d = em(50); x += dx * d - nx * d; y += dy * d - ny * d; dx = nx; dy = ny; } }
    const d0 = em(70); if (d0 > alcance + 40) return null;
    // sobe até a pedra acabar
    let h = 60, d = d0, topo = null; for (; h < ALTO[1] + 60; h += 6) { const q = em(h); if (q > d + 34 || q === Infinity) { topo = h; break; } if (q < d0 - 60) return { motivo: 'saliente' }; d = q; }
    if (topo === null) return { motivo: 'alto' };
    for (let k = 0; k < 6; k++) { const q = em(topo - 1); if (q > d + 34) topo -= 1; else break; }
    topo -= 13; const dT = em(topo); if (dT === Infinity || topo < ALTO[0]) return null; if (topo > ALTO[1]) return { motivo: 'alto' };
    if ((dT - em(40)) / topo > 0.42) return null;
    return this.linha({ tipo, x: x + dx * dT, y: y + dy * dT, n: [-dx, -dy], topo: z + topo }, corpos);
  }
  /** Linha pronta para subir: desenho, chão, fases e a passagem pela beirada. */
  linha(o, corpos) {
    const W = this.world, [nx, ny] = o.n, F = W.physics; let chao = o.chao;
    if (chao === undefined) { chao = W.field.H(o.x + nx * 45, o.y + ny * 45); }
    const L = new Linha({ ...o, chao }, corpos); L.corpos = corpos;
    const raiz = (z) => L.em(L.lisa, z + 0.9 * M) + CORPO * M; L.raiz = raiz;
    for (let i = 0; i < 2; i++) { const s = raiz(L.zG ?? chao), g = W.field.H(o.x + nx * s, o.y + ny * s); L.zG = Math.max(g, ...corpos.map((b) => F.alturaEm(b, o.x + nx * s, o.y + ny * s, g + 40))); }
    if (o.semTopo) L.zT = o.topo - 2.05 * M;
    else {
      let em = -Infinity; for (const s of [30, 42, 54]) for (const b of corpos) em = Math.max(em, F.alturaEm(b, o.x - nx * s, o.y - ny * s, o.topo + 90)); if (em === -Infinity) return { motivo: 'beira' };
      L.laje = em; L.zT = em - 2.16 * M; const s = raiz(L.zT);
      L.virtual = { x: o.x + nx * s, y: o.y + ny * s, z: L.zT, weapon: 'facao' }; L.beira = beiraDeSubir(W, L.virtual, -nx, -ny, 56, corpos); if (!L.beira) return { motivo: 'beira' };
      const f = L.beira.fim; L.cima = [L.virtual.x - nx * f, L.virtual.y - ny * f];
    }
    const vao = L.zT - L.zG; if (vao < 12) return { motivo: 'baixo' };
    L.meias = Math.max(1, Math.round(vao / (PASSO / 2))); L.L = (2 * vao) / L.meias; L.f0 = DESCANSO; L.fT = DESCANSO + L.meias / 2; L.base = L.zG - altura(DESCANSO, L.L);
    L.pe = [o.x + nx * raiz(L.zG), o.y + ny * raiz(L.zG)];
    return L;
  }
  /** Desenha e guarda. */
  poe(L, extra) {
    if (!extra) { // por cima da beirada, deitada na pedra, até o gancho
      extra = []; const F = this.world.physics; let z = L.laje;
      for (let s = 44; s > 1; s -= 5) { const x = L.x - L.n[0] * s, y = L.y - L.n[1] * s; let h = -Infinity; for (const b of L.corpos) h = Math.max(h, F.alturaEm(b, x, y, L.laje + 30)); if (h > -Infinity) z = h; extra.push(new THREE.Vector3(x, Math.max(z, L.topo) + L.g, y)); }
    }
    L.fio = new Fio(this.scene, L, extra); this.linhas.push(L);
    if (L.tipo === 'corda') { L.gancho = fazGancho(); this.assenta(L.gancho, L, extra[0]); this.scene.add(L.gancho); this.mudou = true; }
    return L;
  }
  /** Gancho cravado: haste para a beira, garras na pedra. */
  assenta(g, L, onde) { const f = new THREE.Vector3(L.n[0], 0.05, L.n[1]).normalize(); g.position.copy(onde).addScaledVector(f, -6); g.position.y += 1.2; noGancho(g, f); }
  tira(L) { L.fio.tira(); if (L.gancho) this.scene.remove(L.gancho); this.linhas.splice(this.linhas.indexOf(L), 1); this.mudou = true; }

  /** As pedras mudaram de lugar por causa do jogo salvo. eram: as que ele já tinha visto no lugar antigo (vazio quando nunca viu, ou quando o salvo já guarda o lugar novo). */
  pedrasNovas(eram) {
    this.solta(); for (const L of [...this.linhas]) if (L.fixa) this.tira(L);
    for (const M of eram) {
      this.vistos.delete(M.nome); const perto = (x, y) => Math.hypot(x - M.x, y - M.y) < M.R * 1.4;
      this.guardadas = this.guardadas.filter(([x, y]) => { if (!perto(x, y)) return true; const sobra = recebe(ITEM, 1); if (sobra) this.coleta.larga(ITEM, sobra, x, y); return false; });
      for (const q of this.world.obras.filter((q) => q.item && perto(q.x, q.y) && q.z > M.topo - 60)) { this.coleta.some(q); this.coleta.poe(q.item, q.qtd, q.sp, q.x, q.y, undefined, q.rot, q.s); } // o que estava em cima dela desce para o chão
    }
    this._p = null; this.world.marcas = []; const v = [...this.vistos]; this.vistos = new Set(v.filter((k) => k.startsWith('alto-'))); for (const k of v) this.marca(k); this.cipos();
  }
  /** O cipó da Pedra do Cipó, na face de quem chega pela trilha, com a raiz da árvore do topo. */
  cipos() {
    for (const m of this.world.mirantes || []) if (m.cipo) for (const g of [0, 0.12, -0.12, 0.25, -0.25, 0.4, -0.4]) {
      const a = m.frente + g, c = Math.cos(a), s = Math.sin(a), x = m.x + c * (m.R + 95), y = m.y + s * (m.R + 95), L = this.mede(x, y, this.world.field.H(x, y), -c, -s, 220, 'cipo', [corpoDe(m.prop)]);
      if (!L || L.motivo) continue;
      const ex = [], T = 14, k = m.frente + Math.PI, ax = m.x + Math.cos(k) * m.R * 0.34, ay = m.y + Math.sin(k) * m.R * 0.34; // da árvore até a beira, serpenteando
      for (let i = 0; i < T; i++) { const t = i / T, w = 9 * Math.sin(t * 7) * (1 - t), px = ax + (L.x - ax) * t - L.n[1] * w, py = ay + (L.y - ay) * t + L.n[0] * w; let h = -Infinity; for (const b of L.corpos) h = Math.max(h, this.world.physics.alturaEm(b, px, py, L.laje + 60)); ex.push(new THREE.Vector3(px, Math.max(h, L.topo) + (i ? 1.1 : 7), py)); }
      L.fixa = true; this.poe(L, ex); break;
    }
  }

  /** Corda ou cipó ao alcance: { L, onde: 'pe' | 'topo' }. */
  perto() {
    const p = this.player; let m = null, v = 1e9;
    for (const L of this.linhas) {
      const a = Math.hypot(L.pe[0] - p.x, L.pe[1] - p.y); if (a < 62 && Math.abs(p.z - L.zG) < 45 && a < v) { v = a; m = { L, onde: 'pe' }; }
      if (L.cima) { const b = Math.hypot(L.cima[0] - p.x, L.cima[1] - p.y); if (b < 66 && Math.abs(p.z - L.laje) < 30 && b < v) { v = b; m = { L, onde: 'topo' }; } }
    }
    return m;
  }
  pode() { const p = this.player; return !this.estado && !this.voo && !this.firma && !p.salta && !p.swimming && !p.attack && p.grounded !== false && !p.subsolo && !this.vida.ocupado && p.hp > 0; }

  /** Aviso e ação da tecla E aqui: { texto, onde, faz } ou null. Medir a parede custa; a resposta vale um quinto de segundo. */
  oferta(angulo) {
    if (!this.pode()) return null;
    const p = this.player, q = this.perto(), X = q && !q.L.fixa ? ' · X — recolher' : '';
    if (q) { const L = q.L, pe = q.onde === 'pe', z = pe ? L.zG + 62 : L.laje + 10; return { linha: L, texto: (pe ? (L.tipo === 'cipo' ? 'E — subir pelo cipó' : 'E — subir pela corda') : L.tipo === 'cipo' ? 'E — descer pelo cipó' : 'E — descer pela corda') + X, onde: pe ? { x: L.x + L.n[0] * 8, y: L.y + L.n[1] * 8, z } : { x: L.x - L.n[0] * 10, y: L.y - L.n[1] * 10, z }, faz: () => (pe ? this.sobe(L) : this.desce(L)), recolhe: L.fixa ? null : () => this.recolhe(L) }; }
    if (this._t <= 0) {
      const q = [p.x, p.y, p.z, angulo, this.linhas.length], m = this.medido; this._t = 0.2;
      if (m && Math.hypot(q[0] - m[0], q[1] - m[1], q[2] - m[2]) < 3 && Math.abs(q[3] - m[3]) < 0.03 && q[4] === m[4] && (this.rep = (this.rep || 0) + 1) < 10) return this.paredeA(); // parado, a parede é a mesma
      this.rep = 0; this.medido = q; this.parede = null; const dx = Math.cos(angulo), dy = Math.sin(angulo), L = this.mede(p.x, p.y, p.z, dx, dy, 150);
      if (L && !(L.x !== undefined && this.linhas.some((q) => Math.hypot(q.x - L.x, q.y - L.y) < 78))) this.parede = { L, x: p.x + dx * 30, y: p.y + dy * 30, mirante: (this.world.mirantes || []).some((m) => Math.hypot(m.x - p.x, m.y - p.y) < m.R * 1.2 + 190) };
    }
    return this.paredeA();
  }
  paredeA() {
    const p = this.player, w = this.parede; if (!w) return null;
    const tem = mochila.conta(ITEM) > 0; if (!tem && !w.mirante) return null;
    const onde = w.L.motivo ? { x: w.x, y: w.y, z: p.z + 78 } : { x: w.L.x + w.L.n[0] * 10, y: w.L.y + w.L.n[1] * 10, z: p.z + 84 };
    if (w.L.motivo) return tem || w.mirante ? { texto: w.L.motivo === 'alto' ? 'Alto demais para a corda por aqui' : 'Aqui o gancho não prende', onde, faz: null } : null;
    return tem ? { texto: 'E — lançar a corda', onde, faz: () => this.lanca(w.L) } : { texto: 'Dá para subir com uma corda com gancho', onde, faz: null };
  }

  // ---------- lançar e recolher ----------
  lanca(L) {
    const [nx, ny] = L.n, s = Math.max(L.em(L.h, L.zG + 40) + 78, 78), x = L.x + nx * s, y = L.y + ny * s;
    this.vida.chega(x, y, { x: L.x, y: L.y }, (aim) => {
      if (!mochila.conta(ITEM)) return;
      this.solto.visible = true; this.gira = { L, voltas: Math.max(1.5, (L.topo - L.zG) / 82) };
      this.vida.faz('lancarCorda', { aim, ponto: { x: L.x, y: L.y, z: L.topo }, marcos: [[1.62, () => this.larga(L)]] });
    });
  }
  larga(L) {
    if (!mochila.tira(ITEM, 1)) return;
    const para = L.ponto(L.topo, -38); para.y = L.laje + 3; this.voo = { t: 0, L, de: this.solto.position.clone(), para, voltas: this.gira?.voltas ?? 3 }; this.gira = null; this.som('vento', 0.4, 0.8);
  }
  recolhe(L) { if (!this.pode()) return; const sobra = recebe(ITEM, 1); if (sobra) { this.avisa('Mochila cheia', '#f29a4b'); return; } this.tira(L); this.som('coleta', 0.4, 0.9); this.vida.playerMesh.faz('coletar'); }

  // ---------- subir e descer ----------
  sobe(L) { this.estado = 'vai'; this.L = L; this.vida.chega(L.pe[0], L.pe[1], { x: L.x, y: L.y }, () => this.comeca('entra'), true); }
  desce(L) { this.estado = 'vai'; this.L = L; const c = L.cima; this.vida.chega(c[0], c[1], { x: c[0] - L.n[0] * 40, y: c[1] - L.n[1] * 40 }, () => this.comeca('vira'), true); }
  comeca(e) { if (!this.L) return; this.estado = e; this.t = 0; const p = this.player; p.vx = p.vy = 0; p.running = false; if (e === 'entra') { this.k = 0; this.fase = this.L.f0; this.v = 0; this.de = [p.x, p.y, p.z]; } if (e === 'vira') this.de = [p.x, p.y, p.z]; }
  /** Larga agora: Espaço, mordida, desmaio. */
  solta(empurra = 0) {
    if (!this.estado) return; const p = this.player, L = this.L;
    if (this.ativo) { p.escalada = null; if (p.salta?.corda) p.salta = null; p.grounded = false; p.vz = 0; p.vx = L.n[0] * empurra; p.vy = L.n[1] * empurra; L.solta = true; }
    if (this.estado === 'vai') this.vida.vai = null; // ia a caminho: desiste de chegar
    this.estado = null; this.L = null;
  }

  /** O que anda sempre, mesmo montado: cordas balançando ou no ar, as do jogo salvo, trouxas e marcas no mapa. */
  mundo(dt) { this._t -= dt; this.cordas(dt); if (this.pronto()) { this.acorda(dt); this.lugares(dt); } }
  /** Antes do passo do jogador. frente: -1 a 1; larga: apertou Espaço. Devolve true se quem move o jogador é a escalada. */
  update(dt, { frente = 0, corre = false, larga = false }) {
    this.t += dt;
    if (!this.estado) return false;
    const p = this.player, L = this.L;
    if (this.estado === 'vai') { if (!this.vida.vai) { this.estado = null; this.L = null; } return false; }
    p.vx = p.vy = p.vz = 0; p.time += dt; p.running = false; p.attack = p.apoio = null; p.swimming = false;
    if ((this.estado === 'topo' || this.estado === 'desceBeira') && !p.salta) { L.solta = true; this.estado = null; this.L = null; return false; } // tiraram o jogador daqui no meio da passagem
    const rumo = Math.atan2(-L.n[1], -L.n[0]), vira = (v) => { const a = Math.atan2(Math.sin(rumo - p.angle), Math.cos(rumo - p.angle)); p.angle += prende(a, -v * dt, v * dt); return Math.abs(a); };
    if (this.estado === 'topo') { // passando a beirada, para cima
      const fez = avanca(p, dt); if (fez === 'pousa') { this.som('baque', 0.4, 1.05); this.tranco(0.25); }
      if (!p.salta) { this.estado = null; this.L = null; L.solta = true; } return true;
    }
    if (this.estado === 'vira') { // de costas para o vazio, no lugar certo
      const k = suave(this.t / 0.35), c = L.cima; p.x = this.de[0] + (c[0] - this.de[0]) * k; p.y = this.de[1] + (c[1] - this.de[1]) * k; p.z += (L.virtual.z + L.beira.topo - p.z) * Math.min(1, dt * 12); p.grounded = true;
      if (vira(6) < 0.03 && this.t > 0.35) { const S = (p.salta = planoDeSubir(L.virtual, L.beira, -L.n[0], -L.n[1], true)); S.t = 1; S.s = S.fim; S.volta = S.maoDe = this.pose(L, L.fT, L.raiz(L.zT)); this.estado = 'desceBeira'; this.som('baque', 0.18, 1.4); }
      return true;
    }
    if (this.estado === 'desceBeira') {
      const S = p.salta; avanca(p, -dt * 0.92); p.vx = p.vy = 0; L.peso = Math.max(L.peso, suave((0.7 - S.t) / 0.4)); this.mira(L.fT);
      if (S.t <= NA_CORDA) { p.salta = null; this.estado = 'corda'; this.fase = L.fT; this.k = 1; this.v = 0; this.som(FOLHA(), 0.2, 1.2); this.corpo(); }
      return true;
    }
    if (larga && this.k > 0.3) { this.solta(70); return true; }
    if (this.estado === 'entra') { this.k = Math.min(1, this.k + dt / ENTRA); vira(5); if (this.k >= 1) this.estado = 'corda'; }
    else if (this.estado === 'sai') { this.k = Math.max(0, this.k - dt / SAI); if (this.k <= 0) { this.corpo(); p.escalada = null; p.grounded = true; this.estado = null; this.L = null; L.solta = true; this.som('baque', 0.2, 1.1); return true; } }
    else { vira(8); this.move(dt, frente, corre); if (this.estado !== 'corda') return true; }
    this.corpo(dt); return true;
  }
  move(dt, frente, corre) {
    const L = this.L, p = this.player, V = this.vida.v; let quer = 0;
    if (frente > 0.3) { if (V.podeCorrer) quer = corre ? RITMO.depressa : RITMO.sobe; else if (!this.cansou) { this.cansou = true; this.avisa('Sem fôlego: espere um pouco na corda', '#f2c14e'); } } else if (frente < -0.3) quer = -(corre ? RITMO.escorre : RITMO.desce);
    if (V.podeCorrer) this.cansou = false;
    if (quer) this.rumo = Math.sign(quer); else { // para com as quatro pontas firmes
      const r = this.rumo || 1, f = (this.fase - DESCANSO) * 2, alvo = DESCANSO + (r > 0 ? Math.ceil(f - 0.02) : Math.floor(f + 0.02)) / 2; quer = prende((alvo - this.fase) * 7, -0.8, 0.8); if (Math.abs(alvo - this.fase) < 0.002) { this.fase = alvo; this.v = quer = 0; }
    }
    this.v += prende(quer - this.v, -4.5 * dt, 4.5 * dt); const antes = this.fase; this.fase += this.v * dt; p.esforco = this.v > 0.3; this.vai = Math.abs(this.v) < 0.12 ? 0 : Math.sign(this.v);
    // som da mão que fecha e do pé que encosta
    for (const [q, s] of [[0.34, 0], [0.84, 0], [0.47, 1], [0.97, 1]]) if (Math.floor(antes - q) !== Math.floor(this.fase - q)) { if (s) this.som(L.tipo === 'corda' || !L.fixa ? 'pedra' : 'madeira', 0.055, 0.7 + Math.random() * 0.2); else this.som(FOLHA(), 0.10, 0.85 + Math.random() * 0.3); }
    if (this.fase >= L.fT) {
      this.fase = L.fT; this.v = Math.min(0, this.v);
      if (frente > 0.3 && L.beira) { this.corpo(dt); const S = (p.salta = planoDeSubir(L.virtual, L.beira, -L.n[0], -L.n[1], true)); S.t = NA_CORDA; S.maoDe = this.pose(L, L.fT, L.raiz(L.zT)); p.escalada = null; this.estado = 'topo'; this.som('baque', 0.3, 1.5); }
    } else if (this.fase <= L.f0) { this.fase = L.f0; this.v = Math.max(0, this.v); if (frente < -0.3) this.estado = 'sai'; }
  }
  /** Faixa da corda que as mãos ocupam. */
  mira(f) { const L = this.L, h = L.base + altura(f, L.L) + 0.9 * M; L.alto = Math.min(L.topo - 2, h + 1.0 * M); L.baixo = Math.max(L.chao + 8, h + 0.52 * M); }
  /** Põe o corpo na linha e entrega a pose à pessoa (metros). */
  corpo(dt = 0) {
    const L = this.L, p = this.player, z = L.base + altura(this.fase, L.L), s = L.raiz(z), k = this.estado === 'entra' ? suave(this.k * 1.6) : 1, x = L.x + L.n[0] * s, y = L.y + L.n[1] * s;
    if (k < 1) { p.x = this.de[0] + (x - this.de[0]) * k; p.y = this.de[1] + (y - this.de[1]) * k; p.z = this.de[2] + (z - this.de[2]) * k; } else { p.x = x; p.y = y; p.z = z; }
    p.grounded = this.k < 1; this.mira(this.fase); L.peso = suave(this.k * 1.5 - 0.2); L.solta = false;
    p.escalada = this.pose(L, this.fase, (p.x - L.x) * L.n[0] + (p.y - L.y) * L.n[1], this.k, this.estado === 'corda' ? this.vai || 0 : 0);
  }
  /** O que a pessoa precisa saber para se pendurar (metros). s0: raiz do corpo fora do prumo. */
  pose(L, fase, s0, k = 1, vai = 0) { return { fase, L: L.L / M, base: L.base / M, topo: L.topo / M, chao: L.zG / M, s0: s0 / M, k, vai, olha: this.olha || 0, corda: (q) => L.esticada(q * M) / M, parede: (q, l) => L.parede(q * M, l * M) / M }; }
  /** Depois de tudo: ninguém empurra quem está na corda. */
  acerta() { if (this.naCorda) this.corpo(); }

  // ---------- cordas ----------
  cordas(dt) {
    for (const L of this.linhas) if (L.peso > 0 || L.balanco) { // solta, ela volta para a pedra balançando
      const usa = this.L === L && this.ativo; if (!usa) L.peso = Math.max(0, L.peso - dt / 0.7);
      L.tb = (L.tb || 0) + dt; L.balanco = usa ? 2.2 * Math.sin(L.tb * 2.1) + 1.4 * Math.sin(L.tb * 5.3 + 1) * Math.abs(this.v) : L.peso > 0 ? 3 * Math.sin(L.tb * 5) * L.peso : 0; L.fio.refaz();
    }
    this.lancando(dt);
  }
  /** Tempo do gesto de lançar, ou null se ele já acabou. */
  get tGesto() { const A = this.vida.ato; return A?.nome === 'lancarCorda' ? A.at.t - A.at.golpe.comeco : null; }
  /** A corda inteira na mão: rolo no chão, mão esquerda, mão direita e gancho; depois a beira da pedra no lugar do gancho. */
  naMao(S, de, barriga, voltas, onda = 0) {
    const m = this.mao(), e = this.mao('e'), p = this.player, c = Math.cos(p.angle), s = Math.sin(p.angle), rx = p.x + s * 17 + c * 6, ry = p.y - c * 17 + s * 6, z = Math.max(this.world.field.H(rx, ry), p.z - 12);
    S.arco(de, m, barriga, 24, onda).arco(m, e, 5, 8); const pe = _c.set(rx + 13, z + 1, ry); for (let i = 1; i <= 12; i++) { const t = i / 12, q = 1 - (1 - t) ** 2; S.por(e.x + (pe.x - e.x) * q ** 1.6, e.y + (pe.y - e.y) * Math.min(1, t * 1.04), e.z + (pe.z - e.z) * q ** 1.6); }
    if (voltas > 0.2) S.rolo(rx, z, ry, 13, voltas);
  }
  lancando(dt) {
    const S = this.corda, t = this.tGesto, G = this.gira, V = this.voo, R = this.firma, g = this.solto;
    if (G) { // o gancho balança na mão antes de ir
      if (t === null) { this.gira = null; g.visible = false; S.mostra(false); return; }
      g.visible = t > 0.02; S.mostra(false); if (!g.visible) return;
      const m = this.mao(), a = t < 0.45 ? 0 : t < 1.25 ? -0.95 * Math.sin(((t - 0.45) / 0.8) * 2 * Math.PI) : -0.2 + 2.6 * suave((t - 1.25) / 0.37), r = 24, c = Math.sin(a) * r, q = -Math.cos(a) * r;
      g.position.set(m.x - G.L.n[0] * c, m.y + q, m.z - G.L.n[1] * c); noGancho(g, _v.copy(m).sub(g.position).normalize());
      this.naMao(S.zera(), olhal(g, _w), 0.6, G.voltas); S.desenha();
    } else if (V) {
      V.t += dt; const u = Math.min(1, V.t / VOO), sobe = Math.max(26, (V.para.y - V.de.y) * 0.16); g.position.lerpVectors(V.de, V.para, u); g.position.y += (V.para.y - V.de.y) * 0.88 * u * (1 - u) + 4 * sobe * u * (1 - u);
      const m = this.mao(); noGancho(g, _v.copy(m).sub(g.position).addScaledVector(_y, -20 * (1 - u)).normalize());
      this.naMao(S.zera(), olhal(g, _w), 10 + 26 * u, V.voltas * (1 - 0.92 * u), V.t * 11 + 0.01); S.desenha();
      if (u >= 1) { this.voo = null; g.visible = false; const L = this.poe(V.L); L.fio.grupo.visible = false; this.firma = { L, t: 0, voltas: V.voltas * 0.08 }; this.som('madeira', 0.55, 1.6); this.som('pedra', 0.3, 1.3); this.tranco(0.08); }
    } else if (R) { // presa: ele puxa até ela esticar, solta, e ela assenta na pedra
      R.t += dt; const L = R.L; S.zera(); for (const e of L.fio.extra) S.por(e.x, e.y, e.z);
      if (!R.cai && (t === null || t > 3.0)) { R.cai = 1e-6; R.de = S.pts.slice(0, S.n).map((q) => q.clone()); }
      if (!R.cai) { const k = suave((R.t - 0.05) / 0.32); if (k >= 0.9 && !R.puxou) { R.puxou = true; this.som(FOLHA(), 0.3, 0.7); } L.ponto(L.topo, L.agora(L.topo), _w); this.naMao(S, _w, 30 * (1 - k) + 0.4, R.voltas); S.desenha(); return; }
      R.cai += dt; const k = R.cai / CAI, F = L.fio.pts, n = R.de.length, N = L.fio.n;
      if (k >= 1) { S.mostra(false); L.fio.grupo.visible = true; L.peso = 0; L.balanco = 0; this.firma = null; this.som(FOLHA(), 0.3, 0.8); return; }
      S.zera(); const q = suave(k), bate = Math.sin(k * Math.PI) * 5; for (let i = 0; i < 200; i++) { const a = R.de[Math.min(n - 1, Math.round((i / 199) * (n - 1)))], b = F[Math.min(N - 1, Math.round((i / 199) * (N - 1)))], w = (i / 199) * bate * Math.sin(i * 0.08 + k * 9); S.por(a.x + (b.x - a.x) * q + L.n[0] * w, a.y + (b.y - a.y) * q, a.z + (b.z - a.z) * q + L.n[1] * w); } S.desenha();
    }
  }

  dica() { return this.estado === 'corda' && this.t < 9 && this.L && !this.sabe ? 'W — subir · S — descer · Espaço — soltar' : ''; }
  /** Pendurado, a câmera olha para onde se vai: para cima subindo, para baixo descendo. Quem mexe no mouse manda. */
  camera(dt, cam) {
    const O = this.mostra; // primeira vez lá em cima: a câmera se vira devagar para o que se avista
    if (O && !this.ativo) { O.t += dt; if (O.t > 4.5 || cam.idle < 1 || cam.dragging || cam.mode !== 'terceira' || Math.hypot(this.player.vx, this.player.vy) > 40) { if (O.t > 0.3) this.mostra = null; } else { const k = (1 - Math.exp(-dt * 1.3)) * suave(O.t / 0.8); cam.yaw += Math.atan2(Math.sin(O.a - cam.yaw), Math.cos(O.a - cam.yaw)) * k; cam.pitch += (0.2 - cam.pitch) * k; } }
    if (!this.naCorda || cam.mode !== 'terceira' || cam.idle < 1 || cam.dragging || !this.vai) return;
    cam.pitch += ((this.vai > 0 ? 0.06 : 0.62) - cam.pitch) * (1 - Math.exp(-dt * 0.9));
  }
  /** Até onde a câmera vai sem entrar num mirante. */
  vista(alvo, dir, d) {
    let m = 1e9; for (const p of this.world.mirantes || []) if (Math.hypot(p.x - alvo.x, p.y - alvo.z) < p.raio + d) { const q = raio([(p.corpo ||= corpoDe(p.prop))], alvo.x, alvo.z, alvo.y, dir.x, dir.z, dir.y); if (q < d + 12) m = Math.min(m, Math.max(30, q - 12)); }
    return m;
  }

  // ---------- o que se ganha lá em cima ----------
  /** Trouxas deixadas no alto (uma vez só) e lugares que passam a aparecer no mapa. */
  lugares(dt) {
    if ((this._l = (this._l ?? 1) - dt) > 0) return; this._l = 0.5; const p = this.player, W = this.world;
    for (const m of W.mirantes || []) {
      const d = Math.hypot(m.x - p.x, m.y - p.y); if (d > 1100) continue;
      if (!this.postos.has(m.nome)) { this.postos.add(m.nome); PREMIO[m.nome].forEach(([id, n], i) => { const a = m.frente + Math.PI * 0.62 + i * 0.5, r = m.R * 0.42, x = Math.cos(a) * r, z = Math.sin(a) * r; this.coleta.poe(id, n, 'trouxa', m.x + x, m.y + z, m.z + m.F.topo(x, z), a); }); }
      if (d < m.raio + 330) this.marca(m.nome);
      if (d < m.R && p.grounded && p.z > m.topo - 60 && !this.vistos.has('alto-' + m.nome)) { this.vistos.add('alto-' + m.nome); if (m.avista) this.mostra = { a: Math.atan2(m.avista[1] - p.y, m.avista[0] - p.x), t: 0 }; const novos = Object.keys(this.pontos()).filter((n) => this.marca(n)); if (novos.length) this.avisa('Do alto dá para ver longe: ' + novos.length + (novos.length > 1 ? ' lugares novos' : ' lugar novo') + ' no mapa (M)', '#cfe8a6'); }
    }
  }
  pontos() { return (this._p ||= { ...Object.fromEntries((this.world.mirantes || []).map((m) => [m.nome, { x: m.x, y: m.y, nome: NOMES[m.nome], tipo: 'pedra' }])), ...this.vistas }); }
  marca(n) { if (this.vistos.has(n) || !this.pontos()[n]) return false; this.vistos.add(n); this.world.marcas = Object.entries(this.pontos()).filter(([k]) => this.vistos.has(k)).map(([, q]) => q); return true; }

  // ---------- jogo salvo ----------
  guarda() { return { pedras: Object.fromEntries(['cipo', 'mata', 'alta'].map((n) => { const m = (this.world.mirantes || []).find((q) => q.nome === n); return [n, m ? [m.x, m.y] : null]; })), cordas: [...[...this.linhas, ...(this.voo ? [this.voo.L] : [])].filter((L) => L.tipo === 'corda').map((L) => [L.x, L.y, L.n[0], L.n[1], L.topo].map((v) => Math.round(v * 1000) / 1000)), ...this.guardadas], postos: [...this.postos], vistos: [...this.vistos] }; }
  volta(d) { this.guardadas = (d.cordas || []).filter((c) => Array.isArray(c) && c.length === 5 && c.every(Number.isFinite)); this._g = 0; this.postos = new Set(d.postos || []); const v = d.vistos || []; this.vistos = new Set(v.filter((k) => k.startsWith('alto-'))); for (const k of v) this.marca(k); }
  /** As cordas do jogo salvo voltam quando a pedra delas já existe por perto. */
  acorda(dt) {
    if (!this.guardadas.length || (this._g = (this._g || 0) - dt) > 0) return; this._g = 0.5;
    this.guardadas = this.guardadas.filter(([x, y, nx, ny, topo]) => {
      if (Math.hypot(x - this.player.x, y - this.player.y) > 2400) return true;
      const c = rochas(this.world, x, y, 60); if (!c.length) return true;
      const L = this.linha({ tipo: 'corda', x, y, n: [nx, ny], topo }, c); if (L.motivo) { const sobra = recebe(ITEM, 1); if (sobra) this.coleta.larga(ITEM, sobra); } else this.poe(L); return false; // a pedra mudou numa versão nova: a corda volta para a mochila
    });
  }
}
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);
const olhal = (g, v) => v.copy(_y).applyQuaternion(g.quaternion).multiplyScalar(5.6).add(g.position); // onde a corda se amarra na haste
