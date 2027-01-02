import * as THREE from 'three';
import { RIO } from './nivel.js';
import { CASCO, REMO, meiaBoca, fundoDentro, geoCanoa, geoRemo } from './canoa-corpo.js';
import { GUARDADO } from './remada.js';
import { VISTA } from './vista.js';
import { tocaAgua, respingaAgua } from './toque-agua.js';

// A canoa: feita perto do rio, empurrada pela areia até boiar, remada e largada onde se quiser. Aqui ficam as contas e o
// que cada tecla faz; a forma é de canoa-corpo.js e o corpo de quem rema é de remada.js.
// Unidades do jogo (48 = 1 m), z para cima. No casco: s = metros para a proa, l = metros para a esquerda.
//
// Uma canoa largada não sai do lugar: sobe e desce com o rio e, se a água for embora, assenta na lama.

const M = 48, G = CASCO.meio * M, CALA = CASCO.cala * M;
const PONTOS = [-0.98, -0.86, -0.7, -0.5, -0.34, -0.17, 0, 0.17, 0.34, 0.5, 0.7, 0.86, 0.98]; // onde a quilha pode tocar o chão, em frações do meio comprimento
const SENTADO = 56; // da quilha ao alto da cabeça de quem rema
const AFUNDA = 2; // quanto a quilha marca a areia, em unidades (4 cm)
const CORPO = [[-0.9, 8], [-0.5, 14], [0, 17], [0.5, 14], [0.9, 8]]; // o casco visto de cima, em círculos: fração, raio
const ENTRA = 1.55, SAI = 1.25;
export const RITMO = { calmo: 1.5, forte: 1.08, vel: 120, velForte: 172 }; // segundos por remada; velocidades que elas dão
const prende = (v, a, b) => Math.max(a, Math.min(b, v)), suave = (a, b, v) => { const t = prende((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const dif = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)), aprox = (dt, k) => 1 - Math.exp(-dt * k);
const quilha = (t) => 0.17 * Math.abs(t) ** 3.4 * M;
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler();

/** Duas canoas mais perto, para a água não aparecer dentro do casco (water.js): x, z, rumo da proa; fora de uso, longe. */
export const uCanoas = { value: [new THREE.Vector4(1e9, 1e9, 0, 1), new THREE.Vector4(1e9, 1e9, 0, 1)] };
export const CANOA_GLSL = /* glsl */ `
uniform vec4 uCanoas[2];
bool noCasco(vec2 p) {
  for (int i = 0; i < 2; i++) {
    vec2 d = p - uCanoas[i].xy, f = uCanoas[i].zw;
    float t = abs(dot(d, f)) / ${G.toFixed(1)}, l = abs(dot(d, vec2(f.y, -f.x)));
    if (t < 0.67 && l < ((0.075 + ${(CASCO.boca - 0.075).toFixed(3)} * pow(1.0 - pow(t, 2.5), 0.85)) * 48.0 - 1.0) * (0.82 - 0.16 * t * t)) return true; // o vão do casco na linha d'água; nas pontas ele é madeira cheia
  }
  return false;
}`;

export class Canoas {
  /** j: { scene, world, player, obras, vida, avisa(texto, cor), som(nome, volume, tom), tranco(forca) } */
  constructor(j) {
    Object.assign(this, j); this.lista = []; this.c = null; this.estado = null; this.u = 0; this.t = 0; this.volta1 = null;
    this.geo = geoCanoa(); this.geoRemo = geoRemo(); this.fase = 0.8; this.lado = 1; this.k = 1; this.rema = 0; this.remadas = 0; this.desde = 0;
    this.obras.canoas = this; this.obras.geo.canoa = this.geo; this.obras.corpos.canoa = { geometry: this.geo };
  }

  /** Quanto o alvo da câmera desce com quem está sentado: a canoa sai de trás da barra de itens. */
  get alto() { return this.ativo ? -20 * suave(0.3, 1, this.u) : 0; }
  /** O corpo do jogador é da canoa: entrando, sentado ou saindo. */
  get ativo() { return this.estado === 'entra' || this.estado === 'dentro' || this.estado === 'sai'; }
  get dentro() { return this.estado === 'dentro'; }
  get empurra() { return this.estado === 'empurra'; }

  // ---------- criar e tirar ----------
  nova(x, y, ang, z) {
    const c = { x, y, z: z ?? this.world.groundZ(x, y), ang, u: 0, w: 0, gira: 0, bico: 0, rola: 0, vb: 0, vr: 0, vz: 0, bate: 0, toca: 1, t: Math.random() * 9 };
    c.malha = new THREE.Mesh(this.geo, this.obras.matSolto); c.malha.castShadow = c.malha.receiveShadow = true; c.malha.scale.setScalar(M); c.malha.userData.move = true;
    c.remo = new THREE.Mesh(this.geoRemo, this.obras.matSolto); c.remo.castShadow = true; c.remo.userData.move = true; c.remo.matrixAutoUpdate = false;
    this.scene.add(c.malha, c.remo);
    c.prop = this.obras.prop('canoa', new THREE.Matrix4(), { canoa: c }); c.phys = c.prop.phys;
    this.lista.push(c); this.assenta(c, 0); this.desenha(c, 0, true);
    return c;
  }
  tira(c) {
    if (this.c === c) this.larga();
    this.lista.splice(this.lista.indexOf(c), 1); this.scene.remove(c.malha, c.remo); this.obras.esconde(c.prop);
  }

  // ---------- onde ela fica ----------
  /** Ponto do casco no mundo: s para a proa, l para a esquerda, em unidades. */
  em(c, s, l = 0) { const k = Math.cos(c.ang), n = Math.sin(c.ang); return [c.x + k * s + n * l, c.y + n * s - k * l]; }
  /** Altura do chão sob a quilha em cada ponto, já descontada a curva dela. */
  leito(c) { const F = this.world.field; return PONTOS.map((t) => { const [x, y] = this.em(c, t * G); return F.H(x, y) - quilha(t); }); }
  /** Boiar ou assentar: a reta mais baixa que não entra no chão nem afunda mais que a cala. */
  plano(c) {
    const L = this.leito(c), agua = RIO.z - CALA - (c.peso || 0); let a, b;
    [a, b] = this.ergue(L, a = Math.max(agua, Math.min(...L)), a);
    // encalhada só de um lado, o outro lado desce até a água
    let toca = 0; /* quanto do peso está no chão */ PONTOS.forEach((t, i) => { const p = (t + 1) / 2; if (L[i] > b * (1 - p) + a * p - 0.6) toca++; });
    return { a, b, L, toca: toca ? Math.max(toca / PONTOS.length, Math.min(1, ((a + b) / 2 - agua) / CALA)) : 0, fundo: agua - Math.max(...L) };
  }
  /** Levanta a proa (a) e a popa (b) só o bastante para a quilha não ficar sob o chão L. */
  ergue(L, a, b) {
    for (let n = 0; n < 14; n++) PONTOS.forEach((t, i) => { const p = (t + 1) / 2, q = 1 - p, v = L[i] - (b * q + a * p); if (v > 0) { const e = v / (p * p + q * q); a += e * p; b += e * q; } });
    return [a, b];
  }
  /** O assoalho ou a ponte mais baixa por cima do casco: { x, y, z } ou null. */
  debaixo(c) {
    let m = null; const P = this.world.bridges;
    for (const s of [-0.95, -0.5, 0, 0.5, 0.95]) for (const t of [this.obras.assoalho?.(...this.em(c, s * G), 12), P?.porCima?.(...this.em(c, s * G), 30)]) if (t && t.z > c.z - 5 && (!m || t.z < m.z)) m = t;
    return m;
  }
  assenta(c, dt) {
    const P = this.plano(c), teto = this.debaixo(c), z = Math.min((P.a + P.b) / 2, teto ? teto.z - 21 : 1e9), bico = Math.atan2(P.a - P.b, 2 * G), F = this.world.field, [ex, ey] = this.em(c, 0, 11), [dx, dy] = this.em(c, 0, -11);
    const rola = P.toca ? prende(Math.atan2(F.H(dx, dy) - F.H(ex, ey), 22), -0.35, 0.35) * suave(0, 0.7, P.toca) * (RIO.z - CALA > F.H(c.x, c.y) + 3 ? 0.2 : 1) : 0; // positivo: borda esquerda desce
    c.toca = P.toca; c.boia = P.fundo; c.alto = -CALA - P.fundo; // alto: o ponto mais alto do chão sob a quilha, a partir da água
    if (!dt) { c.z = z; c.bico = bico; c.rola = rola; c.vb = c.vr = c.vz = 0; return; }
    c.t += dt; c.peso = (c.peso || 0) + ((this.c === c && this.dentro ? 1.3 : 0) - (c.peso || 0)) * (1 - Math.exp(-dt * 2)); // com gente, afunda uns 3 cm
    // guardada debaixo da casa e o rio subiu: não atravessa o assoalho, escorrega para fora
    if (teto && z > teto.z - 24) { const dx = c.x - teto.x, dy = c.y - teto.y, l = Math.hypot(dx, dy) || 1; c.x += (l > 1 ? dx / l : 1) * 14 * dt; c.y += (l > 1 ? dy / l : 0) * 14 * dt; }
    const livre = 1 - Math.min(1, P.toca * 2.5), onda = livre * (Math.sin(c.t * 1.3) * 0.5 + Math.sin(c.t * 2.1 + 1) * 0.3), n = Math.max(1, Math.ceil(dt * 90)), h = dt / n;
    for (let i = 0; i < n; i++) {
      c.vz += (90 * (z + onda - c.z) - 13 * c.vz) * h; c.z += c.vz * h;
      c.vb += (46 * (bico + livre * Math.sin(c.t * 0.9) * 0.004 - c.bico) - 7.5 * c.vb) * h; c.bico += c.vb * h;
      c.vr += (30 * (rola + livre * Math.sin(c.t * 1.1 + 2) * 0.012 - c.rola) - 4.6 * c.vr) * h; c.rola += c.vr * h;
    }
    c.rola = prende(c.rola, -0.42, 0.42); 
    // a mola chega atrasada quando a proa sobe na areia depressa: o casco inteiro, e não só o meio, fica por cima do chão
    if (teto && z > teto.z - 24) return; // preso debaixo do assoalho, quem manda é ele
    const h2 = G * Math.sin(c.bico), a0 = c.z + h2, b0 = c.z - h2, [a, b] = this.ergue(P.L.map((v) => v - AFUNDA), a0, b0);
    if (a - a0 > 1e-3 || b - b0 > 1e-3) { const vira = Math.asin(prende((a - b) / 2 / G, -0.9, 0.9)) - c.bico; c.z = (a + b) / 2; c.bico += vira; c.vz = Math.max(0, c.vz); if (c.vb * vira < 0) c.vb = 0; }
  }

  /** Anda com o casco e bate no que houver: troncos, pedras, pontes, barranco. */
  move(c, dt) {
    const x0 = c.x, y0 = c.y, a0 = c.ang, k = Math.cos(a0), n = Math.sin(a0), antes = CORPO.map(([s]) => this.em(c, s * G));
    c.ang += c.gira * dt; c.x += (k * c.u + n * c.w) * dt; c.y += (n * c.u - k * c.w) * dt;
    const W = this.world, corpos = W.physics.bodiesNear(c.x, c.y, 200), F = W.field; let sx = 0, sy = 0, sg = 0, forte = 0, q = 0;
    CORPO.forEach(([s, r], i) => {
      const zs = c.z + Math.sin(c.bico) * s * G, [x, y] = this.em(c, s * G), [px, py] = antes[i], e = { x, y, z: zs, height: i === 1 ? SENTADO : 30, grounded: false, swimming: true }; // na popa vai gente sentada
      W.empurraDoTronco(e, r, px, py);
      if (corpos.length) { e.z = zs - 20; W.physics.pushOut(e, r, 20 + (i === 1 ? SENTADO : 30), corpos); }
      // barranco: chão mais alto que a borda na frente do casco
      // rampa de até 35° ela sobe; mais que isso é parede. Na proa e na popa quem bate é a ponta, não o meio do círculo
      const anda = 0.7 * Math.hypot(e.x - px, e.y - py), t1 = Math.abs(s) > 0.8 ? Math.sign(s) * 0.98 : s, ponta = (t1 - s) * G, ka = Math.cos(c.ang) * ponta, na = Math.sin(c.ang) * ponta;
      const chao = F.H(e.x + ka, e.y + na), alto = chao - (c.z + Math.sin(c.bico) * t1 * G + quilha(t1) + AFUNDA + 1.5 + anda);
      if (alto > 0 && chao > F.H(px + k * ponta, py + n * ponta)) { e.x = px; e.y = py; }
      const dx = e.x - x, dy = e.y - y, d = Math.hypot(dx, dy); if (d < 0.01) return;
      const t = d > 9 ? 9 / d : 1; sx += dx * t; sy += dy * t; sg += (s * G * (k * dy - n * dx)) * t; q++; forte = Math.max(forte, d);
    });
    if (q) {
      c.x += sx / q; c.y += sy / q; c.ang += prende(sg / q / (G * G * 0.5), -0.05, 0.05);
      const l = Math.hypot(sx, sy) || 1, nx = sx / l, ny = sy / l, vx = k * c.u + n * c.w, vy = n * c.u - k * c.w, contra = vx * nx + vy * ny;
      if (contra < 0) { const X = vx - nx * contra * 1.15, Y = vy - ny * contra * 1.15; c.u = X * k + Y * n; c.w = X * n - Y * k; if (contra < -38 && !(c.bateu > 0)) { c.bateu = 0.6; this.som('madeira', prende(-contra / 160, 0.2, 0.7), 0.6); this.tranco(prende(-contra / 220, 0.1, 0.6)); c.vb += 0.25 * Math.sign(c.u || 1) * prende(-contra / 160, 0, 1); } }
      c.gira *= Math.exp(-dt * 5);
      if (this.dentro && this.c === c && c.t > (this.tPonte || 0) && W.bridges?.distToDeck(...this.em(c, Math.sign(c.u || 1) * G * 0.6)) < 70) { this.tPonte = c.t + 25; this.avisa('Ponte baixa: a canoa não passa por baixo. Desça e empurre pela margem', '#d8c9a0', 5); }
      if (this.apertada(c, corpos)) { c.x = x0; c.y = y0; c.ang = a0; c.u *= 0.4; c.w = 0; c.gira = 0; } // entre dois troncos: não passa
    }
    c.bateu = Math.max(0, (c.bateu || 0) - dt);
    c.phys.inverse = null;
    return q > 0;
  }
  apertada(c) { return CORPO.filter(([s, r]) => this.world.noTronco(...this.em(c, s * G), c.z + Math.sin(c.bico) * s * G, r - 4)).length > 0; }

  desenha(c, dt, ja) {
    const o = c.malha; o.position.set(c.x, c.z, c.y); o.quaternion.setFromEuler(_e.set(-c.bico, Math.PI / 2 - c.ang, -c.rola, 'YXZ')); o.updateMatrix(); o.updateMatrixWorld(true);
    if (this.c !== c || !this.ativo) { // o remo descansa no fundo, encostado nos bancos
      c.remo.matrix.multiplyMatrices(o.matrix, GUARDADO); c.remo.matrixWorldNeedsUpdate = true;
    }
    c.prop.m.copy(o.matrix); c.prop.x = c.x; c.prop.y = c.y; c.prop.z = c.z; c.phys.inverse = null;
  }

  // ---------- o que dá para fazer ----------
  /** O casco de alguma canoa chega a menos de r deste ponto? */
  tocaCasco(x, y, r = 0) { return this.lista.some((c) => { const k = Math.cos(c.ang), n = Math.sin(c.ang), s = prende((x - c.x) * k + (y - c.y) * n, -G, G); return Math.hypot(x - c.x - k * s, y - c.y - n * s) < meiaBoca(s / G) * M + r; }); }
  longe(c) { const p = this.player, k = Math.cos(c.ang), n = Math.sin(c.ang), dx = p.x - c.x, dy = p.y - c.y, s = prende(dx * k + dy * n, -G * 0.95, G * 0.95), [x, y] = this.em(c, s); return { d: Math.hypot(p.x - x, p.y - y) - meiaBoca(s / G) * M, s, x, y }; }
  /** A tecla E junto de uma canoa parada: { texto, onde, faz } ou nada. */
  oferta(yaw = null) {
    const p = this.player; if (this.estado || this.vida.ocupado || p.subsolo || p.salta || p.attack || p.hp <= 0) return null;
    let m = null, L = null; for (const c of this.lista) { const l = this.longe(c); if (l.d < 34 && Math.abs(c.z - p.z) < 70 && (!L || l.d < L.d)) { m = c; L = l; } }
    if (!m) return null;
    // só para quem olha para ela: de costas, o E é do baú, da fogueira, da fruta
    if (yaw !== null) { const dx = L.x - p.x, dy = L.y - p.y; if (dx * Math.cos(yaw) + dy * Math.sin(yaw) < 0.25 * Math.hypot(dx, dy)) return null; }
    const onde = { x: L.x, y: L.y, z: m.z + 26, anda: true };
    if (m.boia > 0.5) return { texto: 'E — entrar na canoa', onde, faz: () => this.entra(m) };
    if (p.swimming || p.grounded === false) return null;
    return { texto: 'E — empurrar a canoa', onde, faz: () => this.pega(m) };
  }
  aperta() {
    if (this.empurra) { if (this.c.boia > 0.5) this.entra(this.c); else this.solta(); return true; }
    if (this.dentro) { this.apeia(); return true; }
    return this.ativo;
  }
  dica() {
    if (this.dentro && this.c.toca > 0.9 && this.rema > 0.5 && !this.desatola) return 'Encalhada: S — voltar para a água · E — sair e empurrar';
    if (this.empurra) return this.c.boia > 0.5 ? 'E — entrar na canoa' : 'W — empurrar · S — puxar · A ou D — virar · E — largar';
    if (this.dentro && this.desde < 9) return 'W — remar · Shift — remar forte · S — remar para trás · E — sair';
    return '';
  }

  // ---------- empurrar ----------
  pega(c) {
    const { s } = this.longe(c), ponta = s >= 0 ? 1 : -1; this.c = c; // vai para a ponta mais perto
    const [x, y] = this.em(c, ponta * (G + 17));
    this.vida.chega(x, y, { x: c.x, y: c.y }, () => { if (!this.lista.includes(c)) return; this.estado = 'empurra'; this.ponta = ponta; this.t = 0; this.v = 0; this.volta0 = null; this.som('madeira', 0.16, 0.9); }, 'rumo');
    this.estado = 'vai'; this.t = 0;
  }
  solta() { this.estado = null; if (this.c) { this.c.phys && (this.c.prop.phys = this.c.phys); this.c = null; } this.player.empurraCanoa = null; }

  empurrando(dt, quer) {
    const c = this.c, p = this.player, e = this.ponta, k = Math.cos(c.ang), n = Math.sin(c.ang), fx = -k * e, fy = -n * e; // f: para onde se empurra
    const reto = quer[0] * fx + quer[1] * fy, lado = quer[0] * -fy + quer[1] * fx;
    // na areia pesa; meio boiando desliza; ladeira acima, quase não vai
    const sobe = Math.sin(c.bico) * -e, solto = 1 - c.toca, max = reto > 0 ? 52 + 26 * solto - 70 * Math.max(0, sobe) + 40 * Math.max(0, -sobe) : 44 + 20 * solto + 50 * Math.min(0, sobe);
    const alvo = Math.abs(reto) > 0.25 ? reto * Math.max(9, max) : 0, passo = 0.72 + 0.28 * Math.sin(this.t * 6.2); // no ritmo do esforço
    this.v += (alvo * (c.toca > 0.3 ? passo : 1) - this.v) * aprox(dt, 5);
    c.u = -e * this.v; c.w = 0; c.gira = prende(-lado, -1, 1) * -0.55 * (0.45 + 0.55 * solto) * (Math.abs(lado) > 0.25 ? 1 : 0);
    // gira em torno da outra ponta: quem empurra anda de lado
    const x0 = c.x, y0 = c.y, a0 = c.ang, px = p.x, py = p.y;
    c.x += -Math.sin(c.ang) * c.gira * dt * e * G * 0.6; c.y += Math.cos(c.ang) * c.gira * dt * e * G * 0.6;
    c.prop.phys = null; this.move(c, dt);
    // quem empurra também esbarra: a canoa cede para o lado; sem lugar para o corpo, os dois param
    let x, y, livre = false;
    for (let i = 0; i < 3 && !livre; i++) {
      [x, y] = this.em(c, e * (G + 17)); const q = { x, y, z: p.z, height: 88, grounded: true, swimming: false }; this.world.resolve(q, 11, px, py);
      const dx = q.x - x, dy = q.y - y; livre = Math.hypot(dx, dy) < 1.5; if (!livre) { const t = Math.min(1, 3 / Math.hypot(dx, dy)); c.x += dx * t; c.y += dy * t; }
    }
    if (!livre) { const [a, b] = this.em(c, e * (G + 17)), q = { x: a, y: b, z: p.z, height: 88, grounded: true, swimming: false }; this.world.resolve(q, 11, px, py); livre = Math.hypot(q.x - a, q.y - b) < 7; x = q.x; y = q.y; }
    if (!livre || this.apertada(c)) { c.x = x0; c.y = y0; c.ang = a0; this.v = 0; [x, y] = this.em(c, e * (G + 17)); if (Math.hypot(x - px, y - py) > 7) { x = px; y = py; } }
    p.vx = dt > 0 ? prende((x - px) / dt, -200, 200) : 0; p.vy = dt > 0 ? prende((y - py) / dt, -200, 200) : 0; p.x = x; p.y = y; p.time += dt; p.running = false;
    p.angle += prende(dif(Math.atan2(fy, fx), p.angle), -7 * dt, 7 * dt);
    p.z = this.world.stepZ(p, dt); c.prop.phys = c.phys;
    const v = Math.abs(this.v); this.arrasto = (this.arrasto || 0) + v * dt; if (this.arrasto > 34) { this.arrasto = 0; if (c.toca > 0.2) this.som('arrasto', 0.26, 0.85 + Math.random() * 0.25); }
    if (v > 8 && c.boia > -4) { const [ax, ay] = this.em(c, -e * G * 0.8); tocaAgua(ax, ay, 14, 0.3); }
    p.empurraCanoa = { esforco: suave(4, 26, v) * (this.v > 0 ? 1 : -1), maos: [1, -1].map((l) => { const t = e * 0.98; _v.set(l * -e * (meiaBoca(t) * 0.55), CASCO.alto + 0.245, t * CASCO.meio).applyMatrix4(c.malha.matrixWorld); return _v.clone(); }) };
    if (p.swimming) { this.solta(); this.avisa('Aqui não dá pé: suba na canoa', '#f2c14e'); }
  }

  // ---------- entrar, remar, sair ----------
  /** O assento no mundo. */
  assento(c) { return this.em(c, CASCO.banco * M); }
  entra(c) {
    const p = this.player, { s } = this.longe(c), k = Math.cos(c.ang), n = Math.sin(c.ang), l = (p.x - c.x) * n - (p.y - c.y) * k;
    this.solta(); this.c = c; this.ladoEntra = l >= 0 ? 1 : -1;
    // sobe pelo lado, junto do banco: anda pela borda até lá
    const lat = this.ladoEntra * (meiaBoca(CASCO.banco / CASCO.meio) * M + 17), [x, y] = this.em(c, CASCO.banco * M + 4, lat);
    const vai = () => { if (!this.lista.includes(c) || c.boia < 0) { this.estado = null; this.c = null; return; } this.estado = 'entra'; this.u = 0; this.t = 0; this.de = { s: (p.x - c.x) * Math.cos(c.ang) + (p.y - c.y) * Math.sin(c.ang), l: (p.x - c.x) * Math.sin(c.ang) - (p.y - c.y) * Math.cos(c.ang), z: p.z, nada: p.swimming, ang: p.angle }; c.prop.phys = null; this.fase = 0.8; this.rema = 0; this.k = this.lado = 1; };
    if (p.swimming || Math.hypot(p.x - x, p.y - y) < 26 || this.world.field.A(x, y) < -40) vai();
    else { this.estado = 'vai'; this.t = 0; this.vida.chega(x, y, { x: c.x, y: c.y }, vai, 'rumo'); }
  }
  /** Já sentado: jogo salvo a bordo. */
  jaDentro(c) { this.c = c; c.prop.phys = null; this.player.naCanoa = true; this.estado = 'dentro'; this.u = 1; this.desde = 0; this.de = null; this.corpo(0); }
  /** Lugar para pôr o pé: raso ao lado, de preferência; no fundo, cai na água. */
  saida(c) {
    let m = null; const F = this.world.field;
    for (const l of [this.ladoEntra || 1, -(this.ladoEntra || 1)]) {
      const lat = l * (meiaBoca(CASCO.banco / CASCO.meio) * M + 18), [x, y] = this.em(c, CASCO.banco * M + 4, lat), h = F.H(x, y), a = h - RIO.z, e = { x, y, z: Math.max(h, RIO.z - 56), height: 88, grounded: true, swimming: a < -54 };
      this.world.resolve(e, 11, c.x, c.y); if (Math.hypot(e.x - x, e.y - y) > 7 || h > c.z + 40) continue;
      const nota = a > -44 ? Math.abs(a) * 0.2 : 40; if (!m || nota < m.nota) m = { nota, l, s: CASCO.banco * M + 4, lat, z: a < -54 ? RIO.z - 56 : h, nada: a < -54 };
    }
    return m;
  }
  apeia() {
    const c = this.c, m = this.saida(c); if (!m) { this.avisa('Sem espaço para sair aqui', '#f29a4b'); return; }
    if (Math.abs(c.u) > 60) { this.avisa('Pare de remar antes de sair', '#f2c14e'); this.freia = true; return; }
    this.estado = 'sai'; this.u = 1; this.ladoEntra = m.l; this.de = { s: m.s, l: m.lat, z: m.z, nada: m.nada, ang: c.ang }; this.t = 0;
  }
  /** Larga tudo na hora: desmaio, viagem, canoa desfeita. */
  larga() { const p = this.player; if (this.c && this.c.phys) this.c.prop.phys = this.c.phys; if (this.ativo) { p.vz = 0; p.vx = p.vy = 0; } this.estado = null; this.c = null; p.naCanoa = false; p.monta = null; p.empurraCanoa = null; this.freia = false; }

  /** Antes do passo do jogador. Devolve true se quem move o jogador é a canoa. */
  update(dt, { quer, corre }) {
    const p = this.player; p.naCanoa = this.ativo || this.empurra;
    if (this.estado === 'vai') { this.t += dt; if (!this.vida.vai && this.estado === 'vai') { this.estado = null; this.c = null; } }
    for (const c of this.lista) { // as outras: paradas no lugar, subindo e descendo com o rio
      if (c === this.c && (this.ativo || this.empurra)) continue;
      const d = Math.hypot(c.x - p.x, c.y - p.y); if (d > 1500 && c.visto && Math.abs(c.visto - RIO.z) < 0.4) continue;
      if (Math.abs(c.u) > 0.5 || Math.abs(c.w) > 0.5) { this.arrasta(c, dt); c.prop.phys = null; this.move(c, dt); c.prop.phys = c.phys; } else c.u = c.w = c.gira = 0;
      this.assenta(c, d > 1500 ? 0 : dt); this.desenha(c, dt); c.visto = RIO.z || 1e-3;
    }
    if (!this.ativo && !this.empurra) return false;
    this.t += dt; const c = this.c;
    if (this.empurra) { this.empurrando(dt, quer); if (this.c) { this.assenta(c, dt); this.desenha(c, dt); } return true; }
    if (this.estado === 'entra') { this.u = Math.min(1, this.u + dt / ENTRA); this.empurrao(c, dt); if (this.u >= 1) { this.estado = 'dentro'; this.desde = 0; this.som('madeira', 0.12, 1.4); } }
    if (this.estado === 'sai') { this.u = Math.max(0, this.u - dt / SAI); this.empurrao(c, dt); }
    this.remando(c, dt, this.dentro ? quer : [0, 0], corre);
    this.arrasta(c, dt); this.move(c, dt); this.assenta(c, dt); this.desenha(c, dt); this.corpo(dt);
    if (this.estado === 'sai' && this.u <= 0) {
      const nada = this.de.nada; p.swimming = nada; p.swimT = 0; p.z = this.de.z; p.vz = 0; p.vx = p.vy = 0; this.larga(); if (nada) { respingaAgua(p.x, p.y, 0.4, 16); this.som('agua', 0.4, 1); } else this.som('baque', 0.2, 1.1);
    }
    return true;
  }
  /** O peso que passa por cima da borda inclina o casco. */
  empurrao(c, dt) { const k = Math.sin(Math.PI * prende((this.u - 0.15) / 0.7, 0, 1)); c.vr += this.ladoEntra * k * 3.4 * dt * (1 - c.toca); c.vb -= 0.0 * dt; }

  /** Água e areia seguram o casco; a correnteza leva. */
  arrasta(c, dt) {
    const solto = c.toca < 0.01 ? 1 : Math.max(0, 1 - c.toca * 2.2), k = Math.cos(c.ang), n = Math.sin(c.ang);
    const [fx, fy] = c === this.c && this.ativo && solto ? this.world.field.flow(c.x, c.y) : [0, 0], leva = 17 * solto, au = (fx * k + fy * n) * leva, aw = (fx * n - fy * k) * leva;
    const N = Math.max(1, Math.ceil(dt * 90)), h = dt / N, naMao = !(c === this.c && this.dentro);
    for (let i = 0; i < N; i++) {
      const u = c.u - au, w = c.w - aw; c.u -= (0.34 * u + 0.0036 * u * Math.abs(u)) * h; c.w -= (2.4 * w + 0.03 * w * Math.abs(w)) * h; c.gira -= 2.1 * c.gira * h;
      if (c.toca) { const a = (naMao ? 330 : this.desatola ? 30 : 45 + 285 * suave(0.75, 1, c.toca)) * c.toca * h, // de dentro, o remo finca no raso e ajuda a soltar
        m = Math.hypot(c.u, c.w); if (m > a) { c.u -= (c.u / m) * a; c.w -= (c.w / m) * a; } else c.u = c.w = 0; c.gira *= Math.exp(-(naMao || !this.desatola ? 6 : 1.5) * c.toca * h); }
    }
  }

  remando(c, dt, [qx, qy], corre) {
    this.desde += dt;
    const mag = Math.min(1, Math.hypot(qx, qy)); let d = mag > 0.15 ? dif(Math.atan2(qy, qx), c.ang) : 0, re = false;
    if (mag > 0.15) { this.freia = false; if (Math.cos(d) < -0.55 && c.u < 45) { re = true; d = -dif(Math.atan2(-qy, -qx), c.ang) * -1; } }
    if (this.freia) { re = c.u > 0; if (Math.abs(c.u) < 25) { this.freia = false; this.apeia(); } }
    // encalhada com água funda para o lado em que se rema: finca o remo no fundo e ela solta
    const e = re ? -1 : 1, F = this.world.field; this.desatola = c.toca > 0.2 && mag > 0.15 && F.A(...this.em(c, e * G * 1.25)) < -1 && c.alto < 8;
    const quer = mag > 0.15 || this.freia;
    this.rema += ((quer ? 1 : 0) - this.rema) * aprox(dt, quer ? 5 : 2.4); this.forte = (this.forte || 0) + ((corre && quer && !re ? 1 : 0) - (this.forte || 0)) * aprox(dt, 3);
    // de que lado: para virar, rema-se do lado de fora da curva; reto, troca de vez em quando
    const pede = (re ? -1 : 1) * d; let lado = this.lado;
    if (quer && Math.abs(pede) > 0.3) lado = pede > 0 ? 1 : -1; else if (this.remadas >= 6) lado = -this.lado;
    const passe = this.fase > 0.62 && this.fase < 0.97; // só troca com a pá fora d'água
    if (lado !== this.lado && (passe || this.rema < 0.3)) { this.lado = lado; this.remadas = 0; }
    this.k += prende(this.lado - this.k, -dt / 0.26, dt / 0.26); const trocando = Math.abs(this.k - this.lado) > 0.02;
    const T = RITMO.calmo + (RITMO.forte - RITMO.calmo) * this.forte, antes = this.fase; this.re = re;
    if (this.rema > 0.05) {
      let f = this.fase;
      if (trocando) f += prende(0.8 - f, -dt / T, dt / T); // espera no alto
      else if (quer || (f > 0.03 && f < 0.6)) f = (f + dt / T) % 1; else f += prende(0.8 - f, -dt / T, dt / T);
      this.fase = f;
    }
    const f = this.fase, puxa = f > 0.06 && f < 0.5 && !trocando ? Math.sin(((f - 0.06) / 0.44) * Math.PI) ** 0.8 * this.rema : 0, livre = this.desatola ? 1 : 1 - 0.4 * Math.min(1, c.toca * 1.6);
    this.puxa = puxa;
    if (puxa > 0) {
      const F = (255 + 285 * this.forte) * puxa * livre * (re ? -0.62 : 1) * prende(0.35 + 0.65 * Math.abs(Math.cos(d)), 0, 1);
      c.u += F * dt; c.gira += this.lado * (re ? -1 : 1) * 0.10 * puxa * dt; c.vb -= 0.10 * puxa * dt * (re ? -1 : 1); c.vr += this.lado * 0.32 * puxa * dt;
    }
    if (quer) { const alvo = prende(d * 1.5, -0.95, 0.95) * (0.45 + 0.55 * mag); c.gira += (alvo - c.gira) * aprox(dt, (0.5 + 3.4 * puxa) * livre); }
    // a pá na água
    const pa = this.pa; if (pa && this.dentro && !trocando && this.rema > 0.4) {
      const entrou = antes < 0.07 && f >= 0.07, saiu = antes < 0.52 && f >= 0.52;
      if (entrou) { this.remadas++; respingaAgua(pa.x, pa.z, 0.05 + 0.14 * this.forte, 4); this.som('agua', 0.16 + 0.12 * this.forte, 1.15 + Math.random() * 0.2); }
      if (puxa > 0.1) tocaAgua(pa.x, pa.z, 9, 0.30 * puxa);
      if (saiu) { respingaAgua(pa.x, pa.z, 0.03, 4); tocaAgua(pa.x, pa.z, 11, 0.5); }
    }
    // esteira: a proa abre a água, a popa a fecha
    const v = Math.abs(c.u); if (v > 14 && c.toca < 0.6) { const e = c.u > 0 ? 1 : -1, f0 = suave(6, 110, v); for (const [s, l, r, q] of [[0.88 * e, 0, 9, 0.75], [0.3 * e, 17, 8, 0.4], [0.3 * e, -17, 8, 0.4], [-0.95 * e, 0, 9, 0.5]]) { const [x, y] = this.em(c, s * G, l); tocaAgua(x, y, r, q * f0); } }
  }

  /** O jogador vai junto. Subindo e descendo, o caminho vai do chão (ou da água) ao banco. */
  corpo(dt) {
    const p = this.player, c = this.c, B = CASCO.banco * M, k = suave(0.18, 0.72, this.u), D = this.de || { s: B, l: 0, z: c.z };
    const s = D.s + (B - D.s) * k, l = D.l * (1 - k), [x, y] = this.em(c, s, l), piso = c.z + Math.sin(c.bico) * B + fundoDentro(CASCO.banco / CASCO.meio) * M;
    p.x = x; p.y = y; p.z = D.z + (piso - D.z) * suave(0.1, 0.6, this.u); p.angle = this.u < 1 && D.ang !== undefined ? c.ang + dif(D.ang, c.ang) * (1 - suave(0, 0.35, this.u)) : c.ang;
    const a = Math.cos(c.ang), n = Math.sin(c.ang); p.vx = a * c.u + n * c.w; p.vy = n * c.u - a * c.w; p.vz = 0; p.time += dt; p.grounded = true; p.swimming = false; p.running = this.forte > 0.5 && this.rema > 0.5; if (p.running) p.lastRun = p.time;
    p.attack = p.salta = p.apoio = p.empurraCanoa = null; this.eu = [p.x, p.y];
  }
  /** Depois de tudo que empurra o jogador (bicho, fim do mapa): a canoa vai junto. */
  acerta() { if (!this.ativo || !this.eu) return; const p = this.player, c = this.c, dx = p.x - this.eu[0], dy = p.y - this.eu[1]; if (!dx && !dy) return; c.x += dx; c.y += dy; c.u *= 0.9; this.eu = [p.x, p.y]; this.desenha(c, 0); }
  apanha(kx, ky) { if (!this.ativo) return; const c = this.c, a = Math.cos(c.ang), n = Math.sin(c.ang); c.vr += (kx * n - ky * a) * -1.6; c.u += (kx * a + ky * n) * 60; c.w += (kx * n - ky * a) * 45; this.tranco(0.3); }

  /** Entrega a pose a quem rema e o remo às mãos dele: chamado depois de tudo no lugar. */
  pose(dt) {
    const p = this.player; if (!this.ativo) { if (p.monta?.pose?.canoa) p.monta = null; return; }
    const c = this.c; p.monta = { pose: { canoa: true, u: this.u, lado: this.ladoEntra || 1, matriz: c.malha.matrixWorld, de: this.lugar(), desce: this.estado === 'sai', fase: this.fase, k: this.k, rema: this.rema, forte: this.forte || 0, re: this.re, puxa: this.puxa || 0, curva: c.gira, agua: RIO.z, remo: c.remo, pa: (x, y, z) => { (this.pa ||= new THREE.Vector3()).set(x, y, z); } } };
  }

  /** De onde se entrou (ou para onde se sai), em metros do mundo. */
  lugar() { const D = this.de; if (!D) return null; const [x, y] = this.em(this.c, D.s, D.l); return { x: x / M, y: D.z / M, z: y / M, nada: D.nada }; }

  /** Folhas de vitória-régia que o casco empurra: [x, y, raio, vx, vy]. */
  empurraFolhas(px, py) { const L = []; for (const c of this.lista) if (c.boia > 0 && Math.hypot(c.x - px, c.y - py) < 420) for (const s of [-0.75, -0.4, 0, 0.4, 0.75]) { const [x, y] = this.em(c, s * G); L.push([x, y, 6 + meiaBoca(s) * M, Math.cos(c.ang) * c.u, Math.sin(c.ang) * c.u]); } return L; }
  mascara(px, py) {
    const L = this.lista.filter((c) => c.z < RIO.z + 2).sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py));
    const T = [...this.lista].sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py)); // e o mato se deita debaixo de qualquer casco, boiando ou não
    VISTA.uCascos.value.forEach((v, i) => { const c = T[i]; VISTA.uCascosZ.value[i] = c ? c.z : 0; if (c) v.set(c.x, c.y, Math.cos(c.ang), Math.sin(c.ang)); else v.set(1e9, 1e9, 0, 1); });
    uCanoas.value.forEach((v, i) => { const c = L[i]; if (c) v.set(c.x, c.y, Math.cos(c.ang), Math.sin(c.ang)); else v.set(1e9, 1e9, 0, 1); });
  }

  // ---------- fazer uma ----------
  /** Modo de construir: a canoa cabe aqui? A é o alvo de obras.js; r a mira. */
  cabe(A, r, ang) {
    ang += Math.PI / 3; // atravessada na vista: de proa, sumia atrás de quem constrói
    const x = r.ponto.x, y = r.ponto.z, F = this.world.field, W = this.world, nega = (m) => { A.pode = false; A.motivo = m; }, c = { x, y, z: 0, ang: Math.PI / 2 - ang, t: 0 };
    this.assenta(c, 0);
    A.m.makeRotationFromEuler(_e.set(-c.bico, ang, -c.rola, 'YXZ')).scale(_v.setScalar(M)).setPosition(x, c.z, y); A.pode = true; A.canoa = c;
    if (!r.bateu) return nega('Aponte para o chão'); if (r.prop) return nega('Tem algo no caminho');
    if (W.cave?.ready && Math.hypot(x - W.cave.mouth.x, y - W.cave.mouth.y) < W.cave.size * 0.9) return nega('Na boca da caverna não dá');
    if (Math.abs(c.bico) > 0.42 || Math.abs(c.rola) > 0.3) return nega('Inclinado demais');
    let agua = false; for (let d = 60; d <= 720 && !agua; d += 60) for (let k = 0; k < 16; k++) if (F.A(x + Math.cos(k * 0.3927) * d, y + Math.sin(k * 0.3927) * d) < -14) { agua = true; break; }
    if (!agua && F.A(x, y) > -14) return nega('Longe do rio: ela é pesada para carregar pela mata');
    if (CORPO.some(([s, q]) => W.noTronco(...this.em(c, s * G), c.z, q + 5) || W.obras.some((o) => Math.hypot(o.x - this.em(c, s * G)[0], o.y - this.em(c, s * G)[1]) < (o.casa ? 80 : 34)))) return nega('Tem algo no caminho');
    for (const s of [-0.95, -0.5, 0, 0.5, 0.95]) {
      const [a, b] = this.em(c, s * G), O = this.obras;
      if (this.tocaCasco(a, b, 16) || O.naLinha(a, b, 14) || O.sobCasa(a, b, 14) || [...O.moveis, ...O.fogos].some((q) => !q.linha && Math.abs(q.z - c.z) < 90 && Math.hypot(q.x - a, q.y - b) < 48)) return nega('Tem algo no caminho');
    }
    for (const [s] of CORPO) { const [a, b] = this.em(c, s * G); if (W.streamer.propsNear(a, b, 160).some((q) => !W.cut.has(q.id) && q.kind !== 'tree' && q.phys && q.kind !== 'catar' && Math.hypot(q.x - a, q.y - b) < (q.phys.reach || 20) * 0.45 + 12)) return nega('Tem pedra ou tronco no caminho'); }
  }
  poe(A) { const c = this.nova(A.canoa.x, A.canoa.y, A.canoa.ang); c.z += 9; return c.prop; }

  // ---------- salvar ----------
  guarda() { const r = (v) => Math.round(v * 100) / 100; return { lista: this.lista.map((c) => [r(c.x), r(c.y), r(c.ang)]), eu: this.dentro ? this.lista.indexOf(this.c) : -1 }; }
  volta({ lista = [], eu = -1 }) { for (const [x, y, a] of lista) if ([x, y, a].every(Number.isFinite)) this.nova(x, y, a); this.volta1 = eu >= 0 ? this.lista[eu] || null : null; }
  /** Tudo carregado: quem salvou remando volta sentado. */
  chega() { const c = this.volta1; this.volta1 = null; if (c && Math.hypot(c.x - this.player.x, c.y - this.player.y) < 200) this.jaDentro(c); }
}
export { REMO };
