import * as THREE from 'three';
import { cabo, casca, facetada, madeira } from './ferramentas.js';
import { mochila } from './itens.js';
import { CLIMA } from './clima.js';
import { RIO } from './nivel.js';

// Tocha: um galho com a ponta enrolada em fibra e breu. Acende no fogo, dura uns minutos, apaga na chuva forte e na água.
// Acesa, põe fogo no mato seco: o clique encosta a ponta no chão. O que pega ou não é regra de fogo-mato.js.

export const TOCHA = { dura: 240, ponta: 0.47 }; // s · m, da mão ao meio da chama

export function fazTocha() {
  const g = new THREE.Group(), curva = (t) => 0.006 * Math.sin(t * 3.7 + 0.5), rui = (i, k) => Math.sin(i * 12.9898 + k * 78.233) * 43758.5453 % 1;
  g.add(new THREE.Mesh(cabo(-0.12, 0.44, (t) => [curva(t), 0.0135 - 0.002 * t, 0.0145 - 0.002 * t + 0.003 * Math.exp(-(((t - 0.62) / 0.05) ** 2)), Math.exp(-(((t - 0.2) / 0.12) ** 2))], 40), madeira('#7d6244')));
  // chumaço: fibra enrolada em voltas, mais grossa no meio, encharcada de breu e queimada em cima
  const F = [], n = 22;
  for (let i = 0; i <= n; i++) {
    const t = i / n, f = [], barriga = Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) ** 0.6;
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2, volta = 0.0022 * Math.sin((t * 9 + k / 14) * Math.PI * 2), r = 0.012 + 0.0235 * barriga + volta + 0.0028 * rui(i, k); f.push([Math.cos(a) * r, 0.335 + 0.15 * t, curva(0.92) + Math.sin(a) * r, t]); }
    F.push(f);
  }
  const geo = facetada(casca(F)), p = geo.attributes.position, cor = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const t = (p.getY(i) - 0.335) / 0.15, v = 0.5 + 0.5 * Math.abs(rui((p.getY(i) * 900) | 0, (p.getX(i) * 900) | 0)), preto = THREE.MathUtils.smoothstep(t, 0.15, 0.62); cor.set([0.17, 0.105, 0.05].map((c, j) => (c * (1 - preto) + [0.014, 0.012, 0.011][j] * preto) * v), i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(cor, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: 'chumaco', vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, emissive: '#ff5a12', emissiveIntensity: 0 }));
  // brasa em veios entre as voltas da fibra, mais viva em cima; o resto continua preto
  m.material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCh = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCh;').replace('#include <emissivemap_fragment>', `
float chA = atan(vCh.z, vCh.x), chV = sin(vCh.y * 380.0 + chA + 1.3 * sin(chA * 3.0 + vCh.y * 60.0)), chM = sin(chA * 5.0 + vCh.y * 90.0) * sin(chA * 2.0 - vCh.y * 47.0);
totalEmissiveRadiance *= 0.45 * pow(smoothstep(0.0, 1.5, chV * 0.8 + chM * 0.9), 2.0) * smoothstep(0.345, 0.44, vCh.y);`);
  };
  g.add(m); g.userData.brasa = m.material; g.name = 'tocha';
  return g;
}

export class Tocha {
  /** j: { player, inv, playerMesh, incendio, fogos: () => fogueiras acesas, som, avisa } */
  constructor(j) { Object.assign(this, j); this.acesa = false; this.resta = TOCHA.dura; this.agua = 0; this.k = 0; this.onde = new THREE.Vector3(); }

  get naMao() { return this.inv.id === 'tocha' && !this.inv.vazia && !this.player.subsolo; }

  /** Fogo ao alcance para acender a tocha: fogueira ou o próprio mato queimando. */
  fogoPerto() {
    const p = this.player;
    for (const f of this.fogos()) if (Math.hypot(f.x - p.x, f.y - p.y) < 112 && Math.abs((f.z || 0) - p.z) < 60 && (f.lenha ?? 1) > 0.02) return { x: f.x, y: f.y, z: (f.z || 0) + 46 };
    const q = this.incendio.sim.perto(p.x, p.y, 95); return q ? { x: q.x, y: q.y, z: q.c.z + 40 } : null;
  }
  acao() {
    if (this.acesa || !this.naMao || this.player.attack) return null;
    const f = this.fogoPerto(); if (!f) return null;
    return { texto: 'E — acender a tocha', onde: f, faz: () => this.golpe(Math.atan2(f.y - this.player.y, f.x - this.player.x)) };
  }
  /** O gesto é o mesmo do clique: a ponta vai ao chão à frente. */
  golpe(aim) { const p = this.player; if (p.attack) return; p.attack = { t: 0, hit: false, aim }; p.attack.golpe = p.escolheGolpe?.(p, p.attack) || null; p.attack.aim = aim; }

  /** A ponta tocou o que está à frente. */
  encosta(p) {
    const f = this.fogoPerto();
    if (f && !this.acesa && (Math.cos(p.angle) * (f.x - p.x) + Math.sin(p.angle) * (f.y - p.y)) > 0) {
      if (CLIMA.chuva > 0.5) { this.avisa('Com esta chuva a tocha não pega', '#d8e4e6', 2.4); return; }
      this.acesa = true; this.agua = 0; this.som.toca('vento', 0.4, 0.55); return;
    }
    if (!this.acesa) { this.avisa('A tocha está apagada: acenda numa fogueira', '#d8c9a0', 2.4); return; }
    if (p.z > this.incendio.world.field.H(p.x, p.y) + 25) return; // em cima da casa ou da ponte
    let porque = 'nada';
    for (const [d, l] of [[50, 0], [68, 0], [36, 0], [54, 0.5], [54, -0.5]]) {
      const q = this.incendio.acende(p.x + Math.cos(p.angle + l) * d, p.y + Math.sin(p.angle + l) * d);
      if (!q) { this.som.toca('vento', 0.45, 0.5); return; }
      if (porque === 'nada') porque = q;
    }
    this.avisa({ nada: 'Aqui não há mato para queimar', limpo: 'Terreiro limpo: o fogo não pega perto das construções', queimado: 'Aqui já queimou', alagado: 'Aqui o rio encharcou o chão: não pega', molhado: CLIMA.molhado > 0.2 ? 'O mato está molhado: não pega' : 'O mato ainda está verde: só pega depois de umas horas de sol' }[porque], '#d8c9a0', 2.8);
  }

  get dica() {
    if (!this.naMao) return '';
    if (!this.acesa) return 'Tocha apagada: acenda numa fogueira';
    const s = this.incendio.sim.seca;
    return CLIMA.molhado > 0.3 || s < 0.36 ? 'Mato úmido: não pega fogo' : s < 0.6 ? 'Clique — pôr fogo no mato (meio seco)' : 'Clique — pôr fogo no mato (seco: espalha depressa)';
  }

  apaga(texto) { if (!this.acesa) return; this.acesa = false; this.agua = 0; if (texto) this.avisa(texto, '#d8e4e6', 2.4); }

  update(dt) {
    const p = this.player, g = this.playerMesh.armas?.tocha;
    if (this.acesa) {
      this.fora = this.naMao && g?.visible !== false ? 0 : (this.fora || 0) + dt; // trocar de arma não apaga na hora
      if (this.fora > 25) this.apaga('A tocha guardada apagou');
      else if (p.swimming || p.z < RIO.z - 40 && !p.subsolo) this.apaga('A água apagou a tocha');
      else {
        this.agua = Math.max(0, this.agua + dt * (p.subsolo ? -0.2 : CLIMA.chuva > 0.25 ? 0.16 * CLIMA.chuva : -0.1));
        if (this.agua >= 1) this.apaga('A chuva apagou a tocha');
        else if ((this.resta -= dt) <= 0) { this.resta = TOCHA.dura; this.apaga('A tocha acabou'); mochila.tira('tocha', 1); }
      }
    }
    const alvo = this.acesa && g?.visible ? (1 - 0.6 * this.agua) * Math.min(1, 0.45 + this.resta / 30) : 0;
    this.k += (alvo - this.k) * Math.min(1, dt * (alvo > this.k ? 3 : 7));
    if (g) { const b = g.children[0]?.userData.brasa; if (b) b.emissiveIntensity = 0.9 * this.k; if (g.visible) { g.updateWorldMatrix(true, false); g.localToWorld(this.onde.set(0, TOCHA.ponta - 0.03, 0)); } }
    this.incendio.tocha = this.k > 0.02 && g?.visible ? { x: this.onde.x, y: this.onde.z, z: this.onde.y, k: this.k } : null;
  }

  guarda() { return { resta: Math.round(this.resta) }; }
  volta(d) { if (d?.resta > 0) this.resta = Math.min(TOCHA.dura, d.resta); }
}
