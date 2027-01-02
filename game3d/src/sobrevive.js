import * as THREE from 'three';
import { Vitais } from './vitais.js';
import { gesto, CORTAR, LASCAR } from './gestos-vida.js';
import { Cozinha } from './cozinha.js';
import { Pesca } from './pesca.js';
import { cuia as fazCuia } from './comidas.js';
import { ITENS, mochila, recebe } from './itens.js';
import { CLIMA } from './clima.js';
import { respingaAgua, tocaAgua } from './toque-agua.js';
import { RIO, alagada } from './nivel.js';

// Junta tudo o que é viver na mata: o que o jogador pode fazer com E, Q e R onde está, o gesto de cada coisa e o
// efeito dela no corpo. As contas ficam em vitais.js, os movimentos em gestos-vida.js.

const { Vector3: V, MathUtils: U } = THREE;
const COMIDAS = { // id → malha da mão, no espeto ou não
  carne_assada: { o: 'carne', assado: 1.05 }, peixe_assado: { o: 'peixe', assado: 1.05 }, carne_crua: { o: 'carne', assado: 0 }, peixe_cru: { o: 'peixe', assado: 0 }, camucamu: { o: 'camucamu' }, castanha: { o: 'castanha' },
};

export class Sobrevive {
  /** j: { scene, world, player, playerMesh, inv, combat, fish, campfire, som, tempo, dinos, avisa(texto, cor, vida), desmaia(motivo) } */
  constructor(j) {
    Object.assign(this, j); this.j = j;
    this.v = new Vitais(); this.ato = null; this.vai = null; this.t = 0;
    this.achas = []; this.cozinha = new Cozinha(j.scene, j.campfire);
    this.cuia = { onde: 'chao', nivel: 0, tipo: 'barrenta' }; // chao (ao lado do fogo), mao ou fogo
    this.feito = new Map(); // árvore ou ouriço já usado → quando volta
    const x = j.campfire.x + 66, y = j.campfire.y - 34, z = j.world.groundZ(x, y);
    this.malhaCuia = fazCuia(); this.malhaCuia.scale.setScalar(48); this.malhaCuia.position.set(x, z + 2.4, y); this.malhaCuia.rotation.set(0.05, 1, -0.04); j.scene.add(this.malhaCuia);
    this.pesca = new Pesca({ ...j, recebe: (id, n) => this.ganha(id, n), age: (g, o) => this.age(g, o) });
    // abateu: a carne sai no corte, não na hora
    j.combat.aoAbater = (d) => { 
      const n = d.sp.carne ?? 4; if (!n) return;
      // na caverna e na água funda não há onde ajoelhar para cortar
      if (d.sp.cave || this.world.field.A(d.x, d.y) < -40) { this.ganha('carne_crua', n); return this.avisa(`+${n} carne`, '#9fd16b'); }
      d.carneResta = n; d.porCorte = Math.max(1, Math.ceil(n / 4)); d.guarda = 300;
    };
    mochila.aoUsar = (id) => this.usa(id);
    this.breu = document.createElement('div');
    this.breu.style.cssText = 'position:fixed;inset:0;z-index:3;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,rgba(40,14,6,0) 42%,rgba(38,12,6,.55) 78%,rgba(18,6,4,.92) 100%)';
    document.body.append(this.breu);
  }

  get temCuia() { return this.cuia.onde === 'mao' && mochila.conta('cuia') > 0; }
  get ocupado() { return !!(this.ato || this.vai); }
  get sentado() { return this.ato?.nome === 'sentar' && this.player.attack?.t > 1.6 && this.player.attack.t < 90000; }
  ganha(id, n = 1) { const sobra = recebe(id, n); if (sobra) { mochila.aoSobrar?.(id, sobra); this.avisa('A mochila está cheia', '#f29a4b'); } return sobra; }
  tem(id) { return mochila.conta(id); }
  gasta(id) { return mochila.tira(id, 1); }
  /** A fogueira mais perto: a do acampamento ou uma que o jogador fez. */
  get fogo() { const p = this.player; return this.obras?.perto('fogueira', p.x, p.y, p.z || 0, 400) || this.campfire; }

  // ---------- gestos ----------
  /** Começa um gesto agora. o: { ponto (jogo), aim, segura, marcos: [[t, f]], nome }. Os tempos contam depois de guardar a arma. */
  age(golpe, o = {}) {
    const s = golpe.comeco, soma = (q) => q && q.map((t) => t + s);
    const segura = (o.segura || []).map((q) => ({ ...q, de: q.de + s, ate: q.ate + s, mordidas: soma(q.mordidas), bebe: soma(q.bebe), enche: soma(q.enche) }));
    const at = { t: 0, hit: true, zuniu: true, golpe, aim: o.aim ?? this.player.angle, ponto: o.ponto, segura };
    this.player.attack = at; this.vai = null;
    this.ato = { at, nome: golpe.nome, marcos: (o.marcos || []).map(([t, f]) => [t + s, f]) };
  }
  faz(nome, o) { this.age(gesto(nome, this.inv.id), o); }

  /** Anda até o lugar certo e só então começa: a mão tem de chegar de verdade no que vai pegar. */
  // firme: a tecla de andar já vale para o que vem depois (W na corda, na canoa) e não desiste do caminho; 'rumo' = só se for na direção da coisa
  chega(x, y, ponto, comeca, firme = false) { this.vai = { x, y, ponto, comeca, firme, t: 0 }; }

  /** O jogo pergunta para onde andar; indo para um lugar, quem responde é a gente. */
  ordem(quer) {
    const a = this.vai, p = this.player;
    if (!a) return quer;
    const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy);
    const m = Math.hypot(...quer), segue = a.firme === true || (a.firme && (quer[0] * (a.ponto.x - p.x) + quer[1] * (a.ponto.y - p.y)) > 0.5 * m * Math.hypot(a.ponto.x - p.x, a.ponto.y - p.y));
    if ((m > 0.3 && !segue) || (a.t > 3 && d > 20) || p.attack || p.swimming) { this.vai = null; return quer; }
    // chegou, ou algo barrou bem perto: o braço alcança
    if (d < 5 || (a.t > 0.9 && d < 14 && Math.hypot(p.vx, p.vy) < 12) || a.t > 3) { this.vai = null; if (Math.hypot(p.vx, p.vy) > 60) { p.vx *= 0.5; p.vy *= 0.5; } a.comeca(Math.atan2(a.ponto.y - p.y, a.ponto.x - p.x)); return [0, 0]; }
    const k = Math.min(0.9, 0.25 + d / 40);
    return [(dx / d) * k, (dy / d) * k];
  }

  // ---------- o que dá para fazer aqui ----------
  /** Ponto da água ao alcance das mãos, à frente ou quase. */
  agua() {
    const p = this.player, H = (x, y) => this.world.field.A(x, y), z = p.z - RIO.z;
    if (p.subsolo || p.naCanoa || p.swimming || p.salta || z > 7 || z < -46 || this.world.nivelPoca?.(p.x, p.y)) return null;
    let m = null;
    for (let k = 0; k < 9; k++) {
      const a = p.angle + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.35, x = p.x + Math.cos(a) * 24, y = p.y + Math.sin(a) * 24;
      if (H(x, y) < -2.5) { m = { x, y, z: RIO.z - 1, aim: a }; break; }
    }
    return m;
  }
  tipoDaAgua() { return this.world.field.waterType(this.player.x, this.player.y) > 0.5 ? 'clara' : 'barrenta'; }

  carcaca() {
    const p = this.player; let m = null;
    for (const d of this.dinos.list) {
      if (!d.dead || !(d.carneResta > 0) || !d.pelvis || !d.mouth || d.deadT < 1.2) continue;
      const [ax, ay] = d.pelvis, [bx, by] = d.mouth, t = U.clamp(((p.x - ax) * (bx - ax) + (p.y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1), 0, 0.75);
      const x = ax + (bx - ax) * t, y = ay + (by - ay) * t, dd = Math.hypot(p.x - x, p.y - y) || 1, r = (d.bodyR || 30);
      if (dd < r + 110 && Math.abs(d.z - p.z) < 60 && (!m || dd < m.dd)) m = { d, x, y, dd, r, nx: (p.x - x) / dd, ny: (p.y - y) / dd };
    }
    return m;
  }

  perto(filtro, raio) {
    const p = this.player; let m = null, md = raio;
    for (const q of this.world.streamer.propsNear(p.x, p.y, raio + 60)) { if (!filtro(q) || this.world.cut.has(q.id) || this.feito.get(q.id) > this.t) continue; const d = Math.hypot(q.x - p.x, q.y - p.y) - (q.kind === 'tree' ? q.collider : 0); if (d < md) { md = d; m = q; } }
    return m;
  }

  /** A ação da tecla E neste lugar: { texto, onde, faz } ou nada. onde: lugar do aviso na tela. */
  acao() {
    const p = this.player;
    if (this.livre && !this.livre()) return null;
    if (p.subsolo || p.naCanoa || p.swimming || p.salta || p.grounded === false || this.ocupado || p.attack) return null;
    if (this.visto !== this.quadro) { this.visto = this.quadro; this.oferta = this.procura(); } // perguntam várias vezes por quadro
    return this.oferta;
  }
  procura() {
    const p = this.player, F = this.fogo, c = this.carcaca();
    if (c) return { texto: 'E — cortar a carne', onde: { x: c.x, y: c.y, z: c.d.z + 40 }, faz: () => this.corta(c) };
    if (this.cuia.onde === 'chao' && Math.hypot(this.malhaCuia.position.x - p.x, this.malhaCuia.position.z - p.y) < 62) return { texto: 'E — pegar a cuia de barro', onde: noMundo(this.malhaCuia, 18), faz: () => this.pegaCuia() };
    const df = Math.hypot(F.x - p.x, F.y - p.y);
    if (df < 125 && Math.abs(F.z - p.z) < 50 && !alagada(F)) {
      const ang = Math.atan2(p.y - F.y, p.x - F.x), K = this.cozinha, pronto = K.noFogo.filter((e) => e.F === F && K.estado(e) !== 'cru').sort((a, b) => b.t - a.t)[0], P = K.panela?.F === F ? K.panela : null;
      const sobre = { x: F.x, y: F.y, z: F.z + 46 };
      if (pronto) return { onde: noMundo(pronto.g, 26), texto: K.estado(pronto) === 'pronto' ? `E — tirar ${pronto.id === 'carne' ? 'a carne' : 'o peixe'} do fogo (no ponto)` : 'E — tirar do fogo (queimou)', faz: () => this.tiraDoFogo(pronto) };
      if (P && P.t >= 24) return { onde: noMundo(K.cuia, 18), texto: P.tipo === 'cha' ? 'E — pegar o chá' : 'E — pegar a água fervida', faz: () => this.tiraPanela() };
      const livre = K.livre(ang, F), N = this.noite, falta = N && (F.lenha ?? 1) < (CLIMA.noite > 0.2 ? 0.8 : 0.45) && this.tem('madeira');
      const deitaLenha = { onde: sobre, texto: 'E — pôr lenha no fogo', faz: () => this.poeLenha(ang, F) };
      if (falta && F.lenha < 0.32) return deitaLenha; // o aviso de fogo baixo sai em 0,3: a tecla já tem de ser esta
      const acende = this.tocha?.acao(); if (acende) return acende; // com a tocha apagada na mão, é isso que se quer do fogo
      if (livre !== null && this.temCuia && this.cuia.nivel > 0 && /barrenta|clara/.test(this.cuia.tipo)) return { onde: sobre, texto: this.tem('casca_ipe') && this.v.febre > 3 ? 'E — ferver o chá de casca de ipê' : 'E — ferver a água da cuia', faz: () => this.poePanela(livre) };
      const cru = this.tem('carne_crua') ? 'carne' : this.tem('peixe_cru') ? 'peixe' : null;
      if (cru && livre !== null) return { onde: sobre, texto: cru === 'carne' ? 'E — assar carne' : 'E — assar peixe', faz: () => this.assa(cru, livre) };
      if (falta) return deitaLenha;
    }
    const mato = this.tocha?.acao(); if (mato) return mato;
    const a = this.agua();
    if (a && (this.v.sede < 92 || p.z < RIO.z)) return { fraco: true, onde: { x: a.x, y: a.y, z: RIO.z + 10, anda: true }, texto: `E — beber do rio${this.temCuia && this.cuia.nivel < 1 ? ' · R — encher a cuia' : ''}`, faz: () => this.bebe(a) };
    const o = this.perto((q) => q.kind === 'deco' && q.variant === 1 && !q.picked, 60);
    if (o) return { texto: 'E — catar castanhas', onde: { x: o.x, y: o.y, z: (o.z || 0) + 24 }, faz: () => this.cata(o) };
    const ipe = this.perto((q) => q.kind === 'tree' && q.sp === 'ipe', 46);
    if (ipe) { const l = Math.hypot(ipe.x - p.x, ipe.y - p.y) || 1, r = ipe.collider / l; return { texto: 'E — tirar casca do ipê', onde: { x: ipe.x - (ipe.x - p.x) * r, y: ipe.y - (ipe.y - p.y) * r, z: p.z + 58 }, faz: () => this.descasca(ipe) }; }
    return null;
  }

  lugar(cx, cy, ang, longe, z = 0) { return { x: cx + Math.cos(ang) * longe, y: cy + Math.sin(ang) * longe, z }; }

  bebe(a) {
    const p = this.player, fundo = p.z < RIO.z - 13, nome = fundo ? 'beberEmPe' : 'beber', G = fundo ? { pega: [0.9], bebe: [1.95] } : { pega: [0.85, 2.85], bebe: [1.95, 3.95] }, tipo = 'agua_' + this.tipoDaAgua();
    this.faz(nome, { aim: a.aim, ponto: a, marcos: [
      ...G.pega.map((t) => [t, () => { tocaAgua(a.x, a.y, 9, 0.7); this.som.toca('baque', 0.1, 2.6); }]), ...G.pega.map((t) => [t + 0.35, () => respingaAgua(a.x, a.y, 0.15, 6)]),
      ...G.bebe.map((t) => [t, () => this.toma(tipo, 0.5)]),
    ] });
  }

  toma(ef, parte = 1) { this.player.hp = U.clamp(this.player.hp + this.v.toma(ef, Math.random(), parte), 1, this.player.maxHp); }

  enche(a) {
    const tipo = this.tipoDaAgua();
    this.faz('cuiaBaixa', { aim: a.aim, ponto: { ...a, z: RIO.z + 0.5 }, segura: [{ o: 'cuia', de: 0, ate: 2.25, em: [0.07, 0, 0], reta: true, enche: [0.95, 1.25], tipo }],
      marcos: [[0.95, () => { tocaAgua(a.x, a.y, 10, 0.8); this.som.toca('baque', 0.12, 2.3); }], [1.25, () => { this.cuia.nivel = 1; this.cuia.tipo = tipo; this.avisa('Cuia cheia. Ferva no fogo antes de beber', '#d8c9a0', 2.4); }]] });
  }

  pegaCuia() {
    const p = this.player, c = this.malhaCuia.position, ang = Math.atan2(p.y - c.z, p.x - c.x), s = this.lugar(c.x, c.z, ang, 29), ponto = { x: c.x, y: c.z, z: c.y };
    this.chega(s.x, s.y, ponto, (aim) => this.faz('cuiaBaixa', { aim, ponto, segura: [{ o: 'cuia', de: 1.1, ate: 2.25, em: [0.07, 0, 0], reta: true }], marcos: [[1.1, () => { this.cuia.onde = 'mao'; this.malhaCuia.visible = false; this.ganha('cuia'); }]] }));
  }

  assa(id, ang) {
    const F = this.fogo, s = this.lugar(F.x, F.y, ang, 61), m = this.lugar(F.x, F.y, ang, 30), ponto = { ...m, z: this.world.groundZ(m.x, m.y) + 16 };
    this.chega(s.x, s.y, F, (aim) => this.faz('fincar', { aim, ponto, segura: [{ o: id, de: 0.1, ate: 1.2, em: [0, 0.2, 0], assado: 0 }], marcos: [[1.18, () => {
      if (!this.gasta(id === 'carne' ? 'carne_crua' : 'peixe_cru')) return;
      this.cozinha.finca(id, ang, F, this.playerMesh.maos.coisas[id]); this.som.toca('madeira', 0.18, 1.8);
    }]] }));
  }

  poeLenha(ang, F) {
    const s = this.lugar(F.x, F.y, ang, 58), m = this.lugar(F.x, F.y, ang, 24), ponto = { ...m, z: this.world.groundZ(m.x, m.y) + 20 };
    this.chega(s.x, s.y, F, (aim) => this.faz('fincar', { aim, ponto, segura: [{ o: 'lenha', de: 0.1, ate: 1.2, em: [0, 0.05, 0], gira: [0, 0, 0] }], marcos: [[1.18, () => {
      const [n] = this.noite.porVez, tem = Math.min(n, this.tem('madeira')); if (!tem) return;
      mochila.tira('madeira', tem);
      // a lenha sai da mão, cai no monte e afunda nele
      const da = this.playerMesh.maos.coisas.lenha, o = da.clone(); da.updateWorldMatrix(true, false); da.matrixWorld.decompose(o.position, o.quaternion, o.scale); o.visible = true;
      this.scene.add(o); this.achas.push({ o, t: 0, de: o.position.clone(), ate: new V(F.x + (m.x - F.x) * 0.25, F.z + 15, F.y + (m.y - F.y) * 0.25), F, parte: tem / n });
    }]] }));
  }
  caiLenha(dt) {
    for (const a of this.achas) {
      const antes = a.t; a.t += dt; const k = Math.min(1, a.t / 0.3); a.o.position.lerpVectors(a.de, a.ate, k); a.o.position.y += 26 * k * (1 - k) - 9 * U.smoothstep(a.t, 0.5, 1.6); a.o.rotateX(k < 1 ? dt * 3 : 0);
      if (antes < 0.3 && a.t >= 0.3) { this.noite.poeLenha(a.F, a.parte); this.som.toca('madeira', 0.3, 0.9); this.combat.impactos.solta('casca', a.ate, new V(0, 1, 0), new V(0, 1, 0), 6, 0.6); }
      if (a.t > 1.6) a.o.removeFromParent();
    }
    if (this.achas.length) this.achas = this.achas.filter((a) => a.t <= 1.6);
  }

  tiraDoFogo(e) {
    const F = e.F, s = this.lugar(F.x, F.y, e.ang, 61), g = e.g, base = new V(0, -0.2, 0).applyMatrix4(g.matrixWorld), ponto = { x: base.x, y: base.z, z: base.y };
    this.chega(s.x, s.y, F, (aim) => this.faz('fincar', { aim, ponto, segura: [{ o: e.id, de: 1.15, ate: 2.1, em: [0, 0.2, 0], assado: Cozinha.assa(e.t) }], marcos: [[1.15, () => {
      if (!this.cozinha.noFogo.includes(e)) return;
      this.cozinha.tira(e); this.ganha(this.vira(e));
    }]] }));
  }

  poePanela(ang) {
    const F = this.fogo, s = this.lugar(F.x, F.y, ang, 55), m = this.lugar(F.x, F.y, ang, 28), ponto = { ...m, z: this.world.groundZ(m.x, m.y) + 5 };
    this.chega(s.x, s.y, F, (aim) => this.faz('cuiaBaixa', { aim, ponto, segura: [{ o: 'cuia', de: 0.05, ate: 1.2, em: [0.07, 0, 0], reta: true, cheia: this.cuia.nivel, tipo: this.cuia.tipo }], marcos: [[1.18, () => {
      const casca = this.v.febre > 3 && this.gasta('casca_ipe'), o = this.playerMesh.maos.coisas.cuia;
      this.cozinha.poePanela({ ang, F, nivel: this.cuia.nivel, tipo: this.cuia.tipo, casca }, o.getWorldPosition(new V())); this.cuia.onde = 'fogo'; this.cuia.nivel = 0;
    }]] }));
  }
  tiraPanela() {
    const K = this.cozinha, P = K.panela, F = P.F, s = this.lugar(F.x, F.y, P.ang, 55), c = K.cuia.position, ponto = { x: c.x, y: c.z, z: c.y };
    this.chega(s.x, s.y, F, (aim) => this.faz('cuiaBaixa', { aim, ponto, segura: [{ o: 'cuia', de: 1.12, ate: 2.25, em: [0.07, 0, 0], reta: true, cheia: P.nivel, tipo: P.tipo }], marcos: [[1.12, () => {
      if (K.panela !== P) return;
      K.tiraPanela(); this.cuia = { onde: 'mao', nivel: P.nivel, tipo: P.tipo }; this.avisa(P.tipo === 'cha' ? 'Chá pronto: Q para beber' : 'Água limpa: Q para beber', '#d8c9a0', 2.4);
    }]] }));
  }

  facao() { if (!mochila.conta('facao')) return false; this.inv.sel = this.player.weapon = 'facao'; return true; }

  corta(c) {
    const { d } = c;
    if (!this.facao()) return this.avisa('Precisa do facão', '#f29a4b');
    const borda = Math.max(c.r * 0.55, c.r - 2), ponto = { x: c.x + c.nx * borda, y: c.y + c.ny * borda, z: d.z + Math.min(18, c.r * 0.5) }, s = { x: ponto.x + c.nx * 30, y: ponto.y + c.ny * 30 };
    this.chega(s.x, s.y, ponto, (aim) => this.age(CORTAR, { aim, ponto, segura: [{ o: 'naco', mao: 'e', de: CORTAR.marcos.tira[0], ate: 3.05, em: [0, 0, 0.04] }], marcos: [
      ...CORTAR.marcos.corta.map((t) => [t, () => { this.som.toca('carne', 0.32, 1.25 + Math.random() * 0.2); this.combat.impactos.solta('carne', new V(ponto.x, ponto.z, ponto.y), new V(c.nx, 0.6, c.ny).normalize(), new V(-c.ny, 0, c.nx), 3, 0.35); }]),
      [CORTAR.marcos.tira[0], () => { const n = Math.min(d.porCorte, d.carneResta); d.carneResta -= n; this.ganha('carne_crua', n); d.guarda = (d.deadT || 0) + (d.carneResta > 0 ? 300 : 90); }],
    ] }));
  }

  descasca(q) {
    if (!this.facao()) return this.avisa('Precisa do facão', '#f29a4b');
    const p = this.player, t = this.combat.toca(q, p, 58), n = t.normal.clone().setY(0).normalize(), ponto = { x: t.ponto.x + n.x * 2, y: t.ponto.z + n.z * 2, z: t.ponto.y };
    this.chega(ponto.x + n.x * 28, ponto.y + n.z * 28, ponto, (aim) => this.age(LASCAR, { aim, ponto, segura: [{ o: 'casca', mao: 'e', de: LASCAR.marcos.tira[0], ate: 2.65 }], marcos: [
      ...LASCAR.marcos.corta.map((s) => [s, () => { this.som.toca('madeira', 0.3, 1.5); this.combat.impactos.solta('casca', t.ponto, t.normal, new V(0, -1, 0), 5, 0.5); this.combat.impactos.marca(t.ponto, t.normal, new V(0, -1, 0.01).normalize(), 0.8); }]),
      [LASCAR.marcos.tira[0], () => { this.feito.set(q.id, this.t + 900); this.ganha('casca_ipe', 2); }],
    ] }));
  }

  cata(q) {
    const p = this.player, d = Math.hypot(p.x - q.x, p.y - q.y) || 1, x = q.x + ((p.x - q.x) / d) * 8, y = q.y + ((p.y - q.y) / d) * 8, ponto = { x, y, z: this.world.groundZ(x, y) + 4 };
    this.chega(x + ((p.x - q.x) / d) * 29, y + ((p.y - q.y) / d) * 29, ponto, (aim) => this.faz('apanhar', { aim, ponto, segura: [{ o: 'castanha', de: 0.95, ate: 1.75, em: [0, 0, 0.02] }], marcos: [[0.95, () => { this.world.picked.set(q.id, this.world.time + 500); q.picked = true; this.world.pool.velho = true; this.ganha('castanha', 5); }]] }));
  }

  // ---------- comer e beber do que se carrega ----------
  /** O que Q faria agora: id de comida, 'cuia' ou nada. */
  melhor() {
    const v = this.v, boa = this.temCuia && this.cuia.nivel > 0 && /fervida|cha/.test(this.cuia.tipo);
    if (boa && this.cuia.tipo === 'cha' && v.febre > 5) return 'cuia';
    if (boa && v.sede < 75 && v.sede <= v.fome + 10) return 'cuia';
    if (v.fome < 88 || this.player.hp < this.player.maxHp - 8) for (const id of v.fome > 70 ? ['camucamu', 'castanha', 'peixe_assado', 'carne_assada'] : ['carne_assada', 'peixe_assado', 'castanha', 'camucamu']) if (this.tem(id)) return id;
    if (v.sede < 80 && this.tem('camucamu')) return 'camucamu';
    if (boa && v.sede < 92) return 'cuia';
    return null;
  }
  podeUsar() { const p = this.player; return p.hp > 0 && !p.naCanoa && !this.ocupado && !p.attack && !p.swimming && !p.salta && p.grounded !== false; }

  consome() {
    if (this.player.naCanoa) { this.avisa('Com o remo nas mãos não dá: saia da canoa para comer ou beber', '#f29a4b'); return; }
    if (!this.podeUsar()) return;
    const id = this.melhor();
    if (id === 'cuia') return this.bebeCuia();
    if (id) { this.come(id); return; }
    this.avisa(this.v.fome < 60 && (this.tem('carne_crua') || this.tem('peixe_cru')) ? 'Asse a carne antes de comer' : this.v.fome > 85 && this.v.sede > 75 ? 'Sem fome nem sede agora' : 'Nada pronto para comer ou beber', '#f29a4b');
  }
  /** Clique na mochila. O item só é gasto na primeira mordida: uma pancada antes dela não estraga a comida. */
  usa(id) { if (!this.podeUsar()) return false; if (id === 'cuia') { if (!this.temCuia) this.avisa('A cuia está no fogo', '#f29a4b'); else if (this.cuia.nivel > 0) this.bebeCuia(); else this.avisa('A cuia está vazia', '#f29a4b'); return false; } this.come(id); return false; }

  come(id) {
    const C = COMIDAS[id]; if (!C) return; let pago = false;
    this.fecha?.(); // a tela sai da frente para se ver a pessoa comer
    const espeto = C.assado !== undefined, ts = [1.0, 2.2, 3.4];
    this.faz(espeto ? 'comer' : 'petiscar', { segura: [{ o: C.o, de: 0.12, ate: espeto ? 4.2 : 2.2, em: espeto ? [0, 0.2, 0] : [0, 0, 0.03], assado: C.assado, mordidas: espeto ? ts : [0.85, 1.75] }],
      marcos: (espeto ? ts : [0.85, 1.75]).map((t, i, L) => [t, () => { if (!i) pago = this.gasta(id); if (!pago) return; this.toma(id, 1 / L.length); this.som.toca('carne', 0.1, 2.2); }]) });
  }
  bebeCuia() {
    this.fecha?.();
    const { tipo } = this.cuia, ef = { fervida: 'agua_fervida', cha: 'cha' }[tipo] || 'agua_' + tipo;
    this.faz('tomar', { segura: [{ o: 'cuia', de: 0.05, ate: 3.35, em: [0.07, 0, 0], bebe: [1.2, 2.6], tipo }], marcos: [[2.4, () => { this.toma(ef); this.cuia.nivel = 0; }]] });
  }

  // ---------- descanso ----------
  pertoDoFogo() { const p = this.player, F = this.fogo; return Math.hypot(F.x - p.x, F.y - p.y) < 190 && Math.abs(F.z - p.z) < 60 && !p.subsolo; }
  descansa() {
    const p = this.player, a = this.agua();
    if (a && this.temCuia && this.cuia.nivel < 1 && this.podeUsar()) return this.enche(a);
    if (this.sentado) { if (this.podeDormir()) this.dorme(); return; }
    if (!this.podeUsar() || (p.z < RIO.z - 3 && !p.subsolo)) return;
    const F = this.fogo;
    this.faz('sentar', { aim: this.pertoDoFogo() ? Math.atan2(F.y - p.y, F.x - p.x) : p.angle });
  }
  podeDormir() { return this.sentado && (this.pertoDoFogo() || !!this.noite?.abrigo?.firme) && (CLIMA.hora >= 18.5 || CLIMA.hora < 5); }
  dorme() {
    const N = this.noite, s = N ? N.sono() : { ate: 6.3, inteira: true };
    if (s.nao) return this.avisa(s.nao, '#f29a4b', 3);
    this.sonho = s;
    if (!N?.abrigo?.firme && this.dinos.list.some((d) => !d.dead && d.sp.aggressive && !d.sp.cave && Math.hypot(d.x - this.player.x, d.y - this.player.y) < 700)) return this.avisa('Há um predador por perto', '#e2553d');
    this.escurece(); this.dormindo = 0.7;
  }

  // ---------- quadro ----------
  /** Antes do jogador andar: dt, controles e a direção pedida. Devolve a direção que vale. */
  antes(dt, controles, quer) {
    const p = this.player, A = this.ato;
    if (A && p.attack !== A.at) this.ato = null; // mordida, troca de arma ou fim
    else if (A && Math.hypot(...quer) > 0.3 && !A.at.golpe.passo) {
      if (A.nome !== 'sentar') { p.attack = null; this.ato = null; } else if (A.at.t < 1.7) { p.attack = null; this.ato = null; } else if (A.at.t < 90000) A.at.t = A.at.golpe.solto - 1.45; // levanta com calma
    }
    if (this.vai) this.vai.t += dt;
    if (!p.salta && (!this.livre || this.livre())) { if (controles.aperta('consome')) { if (this.sentado) { A.at.t = A.at.golpe.solto - 1.45; this.fila = 3; } else this.consome(); } if (controles.aperta('descansa')) this.descansa(); }
    if (this.fila > 0 && (this.fila -= dt) > 0 && this.podeUsar()) { this.fila = 0; this.consome(); } // sentado: levanta e então come
    p.abatido = this.v.abatido;
    return this.ordem(quer);
  }
  corre() { return this.v.podeCorrer; }

  /** Depois do jogador e dos bichos. */
  update(dt, tempo) {
    const p = this.player, A = this.ato, v = Math.hypot(p.vx, p.vy); this.t += dt; this.quadro = (this.quadro || 0) + 1;
    if (A && p.attack === A.at) for (const m of A.marcos) if (!m.foi && A.at.t >= m[0]) { m.foi = true; m[1](); }
    this.caiLenha(dt); this.apagados(); this.cozinha.update(dt, tempo); this.pesca.update(dt);
    const rio = this.playerMesh.rio, noite = CLIMA.hora >= 18.5 || CLIMA.hora < 5.5 ? 1 : 0;
    const vida = this.v.passa(dt, { corre: p.running && v > 130, sobe: !!p.escalada && p.esforco, nada: p.swimming, parado: v < 10, senta: this.sentado, fogo: this.pertoDoFogo(), molhado: Math.max(rio?.y || 0, p.subsolo ? 0 : CLIMA.chuva), chuva: p.subsolo ? 0 : CLIMA.chuva, noite });
    p.hp = U.clamp(p.hp + vida, 0, p.maxHp);
    if (p.hp <= 0 && vida < 0) this.desmaia(this.v.sede <= 0 ? 'de sede' : this.v.fome <= 0 ? 'de fome' : 'de febre');
    if (this.v.avisos.length) this.avisa(this.v.avisos.shift(), '#f2c14e', 3.2);
    if (this.dormindo > 0 && !this.sentado) { this.dormindo = 0; this.sono?.getAnimations().forEach((a) => a.cancel()); } // mordida ou levantou antes de pegar no sono
    if (this.dormindo > 0 && (this.dormindo -= dt) <= 0) { this.dormindo = 0; 
      const s = this.sonho, k = s.parte ?? 1, de = CLIMA.hora; this.v.dorme(k); p.hp = Math.min(p.maxHp, p.hp + p.maxHp * k);
      this.tempo.pula(CLIMA.estado === 'tempestade' ? 'chuva' : CLIMA.estado, s.ate); this.noite?.acorda(s, de);
      if (s.inteira) this.avisa('Amanheceu', '#d8c9a0', 2.5); else this.avisa('O fogo virou brasa e um esturro acordou você. Ponha lenha!', '#f29a4b', 5);
    }
    // febre e fraqueza na vista: a borda escurece e pulsa devagar
    const mal = Math.max(U.smoothstep(this.v.febre, 20, 80) * (0.75 + 0.2 * Math.sin(this.t * 2.3)), U.smoothstep(p.maxHp * 0.3 - p.hp, 0, p.maxHp * 0.3) * 0.8);
    if (Math.abs(mal - (this.mal || 0)) > 0.004) { this.mal = mal; this.breu.style.opacity = mal.toFixed(3); }
  }
  /** De costas não se vê a mão chegar: num gesto parado a câmera desliza para o lado e depois volta. Quem mexe no mouse manda. */
  camera(dt, cam) {
    const A = this.ato, P = this.player, gesto = A && A.nome !== 'fisgar' && (!A.at.golpe.passo || Math.hypot(P.vx, P.vy) < 25);
    cam.agacha = U.damp(cam.agacha || 0, gesto && A.at.golpe.baixo ? A.at.golpe.baixo : 0, 3, dt);
    if (cam.mode !== 'terceira' || cam.idle < 0.3 || cam.dragging) { this.volta0 = null; this.lado = 0; return; }
    if (gesto && A.at.t > 0.25) {
      if (!this.lado) { this.volta0 ??= [cam.yaw, cam.pitch]; const d = Math.atan2(Math.sin(cam.yaw - A.at.aim), Math.cos(cam.yaw - A.at.aim)); this.lado = A.at.golpe.vista ? (d < 0 ? -1 : 1) * A.at.golpe.vista[0] : this.vista(cam, A.at.aim, d); } // golpe.vista: o gesto diz de que lado e de que altura se vê
      const q = A.at.aim + this.lado, d = Math.atan2(Math.sin(q - cam.yaw), Math.cos(q - cam.yaw)), k = 1 - Math.exp(-dt * 2.4 * U.smoothstep(A.at.t, 0.25, 0.9));
      cam.yaw += d * k; cam.pitch += ((A.at.golpe.vista?.[1] ?? 0.2) - cam.pitch) * k;
    } else if (!gesto && this.volta0) {
      this.lado = 0; const d = Math.atan2(Math.sin(this.volta0[0] - cam.yaw), Math.cos(this.volta0[0] - cam.yaw)), k = 1 - Math.exp(-dt * 3);
      cam.yaw += d * k; cam.pitch += (this.volta0[1] - cam.pitch) * k; if (Math.abs(d) < 0.02 || Math.hypot(P.vx, P.vy) > 40) this.volta0 = null;
    }
  }
  /** Lado de onde se vê o gesto sem tronco nem barranco na frente. d: onde a câmera está agora, contado da frente da pessoa. */
  vista(cam, aim, d) {
    const p = this.player, D = Math.max(160, cam.dist), tr = this.world.streamer.propsNear(p.x, p.y, D + 60).map((q) => ({ x: q.x, y: q.y, collider: q.kind === 'cliff' ? q.foot : /^(tronco|matacao|pedra)/.test(q.sp || '') ? 60 * (q.s || 1) : q.kind === 'tree' ? q.collider : 0 })).filter((q) => q.collider > 3); let m = d, nota = 1e9;
    for (const c of [1.15, -1.15, 0.8, -0.8, 1.6, -1.6, 2.1, -2.1, 0.4, -0.4]) {
      const fx = -Math.cos(aim + c), fy = -Math.sin(aim + c); let n = Math.abs(Math.atan2(Math.sin(c - d), Math.cos(c - d))) * 0.5 + (Math.abs(c) < 0.6 ? 1.2 : 0) + (Math.abs(c) > 1.9 ? 0.4 : 0);
      for (const q of tr) { const x = q.x - p.x, y = q.y - p.y, t = x * fx + y * fy, l = Math.abs(x * fy - y * fx), r = q.collider + 14 + t * 0.06; if (t > 12 && t < D + 25 && l < r + 12) n += l < r ? 3 : 1; }
      for (const t of [0.2, 0.35, 0.5, 0.65, 0.8, 0.95, 1.05]) if (this.world.groundAt(p.x + fx * D * t, p.y + fy * D * t, p.z + 200) > p.z + 34 + D * t * 0.2) n += 1.5; // barranco, tronco caído, pedra
      if (n < nota) { nota = n; m = c; }
    }
    return m;
  }
  /** Desmontaram a fogueira, ou o rio subiu nela: o que estava nela volta para a mochila. */
  apagados() {
    const L = this.obras?.fogos, K = this.cozinha; if (!L) return;
    const foi = (F) => !L.includes(F) || alagada(F), molhou = (K.noFogo.some((e) => L.includes(e.F) && alagada(e.F)) || (K.panela && L.includes(K.panela.F) && alagada(K.panela.F)));
    if (molhou) this.avisa('O rio chegou à fogueira: você recolheu o que estava nela', '#9fc8d8', 4);
    for (const e of [...K.noFogo]) if (foi(e.F)) { K.tira(e); this.ganha(this.vira(e)); }
    if (K.panela && foi(K.panela.F)) { const P = K.tiraPanela(); this.cuia = { onde: 'mao', nivel: P.nivel, tipo: P.tipo }; }
  }
  vira(e) { const s = this.cozinha.estado(e); return s === 'queimado' ? 'carvao' : `${e.id === 'carne' ? 'carne' : 'peixe'}_${s === 'cru' ? (e.id === 'carne' ? 'crua' : 'cru') : e.id === 'carne' ? 'assada' : 'assado'}`; }
  /** Balanço da câmera com febre, em radianos [giro, altura]. */
  tontura() { const k = U.smoothstep(this.v.febre, 35, 85) * 0.022; return [Math.sin(this.t * 0.83) * k, Math.sin(this.t * 0.61 + 1) * k * 0.6]; }

  /** O que mais se pode fazer aqui, além do E: { texto, onde?, fisga? } ou nada. */
  dica() {
    if (this.sentado) return { texto: this.podeDormir() ? `R — dormir${this.noite && !this.noite.sono().inteira ? ' enquanto o fogo durar' : ' até amanhecer'} · ande para levantar` : this.pertoDoFogo() ? 'Descansando perto do fogo · ande para levantar' : 'Descansando · perto do fogo é melhor' };
    if (this.ocupado || (this.livre && !this.livre())) return null;
    const a = this.acao(); if (a && !a.fraco) return null;
    if (this.inv.id === 'lanca' && this.pesca.beira && !this.player.semArma) {
      if (this.pesca.na || this.player.attack) return null; // com o peixe na ponta ou no meio da fisgada não há o que ensinar
      const m = this.pesca.alvo(this.mira());
      return m ? { texto: 'Clique — fisgar o peixe', onde: { x: m.x, y: m.y, z: 14, anda: true }, fisga: true } : { texto: this.pesca.vazio ? 'Nenhum peixe por aqui: tente outro ponto da margem' : this.pesca.quieto > 1 ? 'Fique parado: os peixes estão chegando' : 'Pare na beira da água para os peixes chegarem' };
    }
    if (a) return null;
    if (this.pertoDoFogo() && this.v.descanso < 85) return { texto: 'R — sentar perto do fogo' };
    const m = this.podeUsar() && Math.min(this.v.fome, this.v.sede) < 45 && this.melhor();
    return m ? { texto: `Q — ${m === 'cuia' ? 'beber da cuia' : 'comer ' + ITENS[m].nome.toLowerCase()}` } : null;
  }

  /** Painel discreto: quatro marcas no canto. Só acende o que está baixo. */
  desenha(c, sw, sh) {
    const v = this.v, L = [['fome', v.fome], ['sede', v.sede], ['descanso', v.descanso]]; if (v.febre > 3) L.push(['febre', v.febre]);
    c.save(); c.lineCap = 'round'; let x = 34; const y = 134;
    for (const [k, n] of L) {
      const mal = k === 'febre' ? n > 40 : n < 15, pouco = k === 'febre' ? true : n < 35, cor = mal ? '#e2553d' : pouco ? '#f2c14e' : 'rgba(236,228,206,0.92)';
      c.fillStyle = 'rgba(20,18,12,0.5)'; c.beginPath(); c.arc(x, y, 18, 0, 7); c.fill();
      c.lineWidth = 3; c.strokeStyle = 'rgba(236,228,206,0.18)'; c.beginPath(); c.arc(x, y, 15.5, 0, 7); c.stroke();
      c.strokeStyle = cor; if (n > 0.5) { c.beginPath(); c.arc(x, y, 15.5, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * n) / 100); c.stroke(); }
      marca(c, k, x, y, cor); x += 46;
    }
    if (v.folego < v.teto - 1 || v.exausto) { // pendurado, os pés ficam no meio da tela: a barra vai para junto dos outros sinais
      const [bx, by] = this.player.escalada || this.player.salta?.corda ? [16, 164] : [sw / 2 - 81, sh - 170];
      c.fillStyle = 'rgba(20,18,12,0.5)'; c.fillRect(bx, by, 162, 6); c.fillStyle = v.exausto ? '#e2553d' : 'rgba(236,228,206,0.9)'; c.fillRect(bx + 1, by + 1, 1.6 * v.folego, 4);
    }
    c.restore();
  }

  escurece() { const b = this.sono ||= document.body.appendChild(faixa()); b.animate([{ opacity: 0 }, { opacity: 1, offset: 0.22 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], { duration: 3200 }); }
  aoDesmaiar() { this.v.desmaia(); this.ato = this.vai = null; this.dormindo = this.fila = 0; }
  guarda() {
    const P = this.cozinha.panela, assando = this.cozinha.noFogo.map((e) => this.vira(e));
    if (P?.casca && P.tipo !== 'cha') assando.push('casca_ipe');
    return { vitais: this.v.guarda(), cuia: P ? { onde: 'mao', nivel: P.nivel, tipo: P.tipo } : { ...this.cuia }, assando };
  }
  /** O que estava no fogo quando a página fechou volta para a mochila. */
  volta(o) {
    if (!o) return;
    this.v.volta(o.vitais); if (o.cuia) this.cuia = { ...o.cuia };
    if (mochila.conta('cuia') && this.cuia.onde === 'chao') this.cuia.onde = 'mao';
    this.malhaCuia.visible = this.cuia.onde === 'chao';
    for (const id of o.assando || []) this.ganha(id);
  }
}

const faixa = () => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;z-index:4;background:#000;opacity:0;pointer-events:none'; return d; };

function marca(c, k, x, y, cor) {
  c.fillStyle = c.strokeStyle = cor; c.lineWidth = 1.8; c.beginPath();
  if (k === 'sede') { c.moveTo(x, y - 8); c.bezierCurveTo(x + 2, y - 3, x + 6, y, x + 6, y + 3); c.arc(x, y + 3, 6, 0, Math.PI); c.bezierCurveTo(x - 6, y, x - 2, y - 3, x, y - 8); c.fill(); }
  else if (k === 'fome') { c.ellipse(x + 2, y - 2, 6, 5, -0.6, 0, 7); c.fill(); c.beginPath(); c.moveTo(x - 2, y + 2); c.lineTo(x - 7, y + 7); c.lineWidth = 3; c.stroke(); }
  else if (k === 'descanso') { c.arc(x - 1, y, 7, 0.6, 5.2); c.arc(x + 3, y - 2.5, 6, 4.6, 1.15, true); c.fill(); }
  else { c.lineWidth = 2; c.roundRect(x - 2.5, y - 9, 5, 13, 2.5); c.stroke(); c.beginPath(); c.arc(x, y + 5, 4, 0, 7); c.fill(); }
}
/** Lugar (coordenadas do jogo) logo acima de uma malha, para o aviso. */
const noMundo = (m, sobe) => ({ x: m.position.x, y: m.position.z, z: m.position.y + sobe });
