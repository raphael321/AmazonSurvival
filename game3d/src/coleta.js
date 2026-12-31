import * as THREE from 'three';
import { ITENS, mochila, recebe } from './itens.js';
import { deita } from './catados.js';
import { RIO } from './nivel.js';
import { Fisica } from './fisica.js';

// O que se pega do mundo com E: galhos e pedras do chão, folha e fibra das plantas, ouriços de castanha, as toras que
// ficam da árvore derrubada e o que foi largado. O que não cabe na mochila fica onde está.
const M = 48;
// planta (sem o 2 da variação): item, quantidade, segundos até rebrotar
const PLANTAS = { ubim: ['palha', 4, 300], sororoca: ['palha', 4, 300], heliconia: ['fibra', 4, 260], filodendro: ['fibra', 3, 260], capim: ['fibra', 3, 200], feto: ['fibra', 2, 200], anturio: ['fibra', 2, 200] };
const NOMES = { ubim: 'ubim', sororoca: 'sororoca', heliconia: 'helicônia', filodendro: 'filodendro', capim: 'capim', feto: 'samambaia', anturio: 'antúrio' };
const CIMA = new THREE.Vector3(0, 1, 0), EIXO = new THREE.Vector3(1, 0, 0);

/** Altura do alto da tora cortada em (x, y), no jogo; -Infinity se não há. Ela não tem malha de colisão: quem rasteja pergunta aqui. */
export function topoDaTora(world, x, y, folga = 6) {
  let topo = -Infinity;
  for (const p of world.obras || []) {
    if (p.sp !== 'tora' || Math.abs(p.x - x) > 80 || Math.abs(p.y - y) > 80) continue;
    const e = p.m.elements, k = M * p.s, r = 0.155 * k, ax = e[0] / k, ay = e[1] / k, az = e[2] / k, cx = e[12] + e[4] * 0.15, cy = e[13] + e[5] * 0.15, cz = e[14] + e[6] * 0.15, n = Math.hypot(ax, az); if (n < 0.3) continue; // em pé, caindo
    const l = ((x - cx) * ax + (y - cz) * az) / n, d = Math.abs((x - cx) * az - (y - cz) * ax) / n; if (Math.abs(l) > 0.6 * k * n + folga || d > r + folga) continue;
    topo = Math.max(topo, cy + (ay / n) * l + r);
  }
  return topo;
}

export class Coleta {
  constructor(world, { aviso, som, impactos, gesto }) {
    Object.assign(this, { world, aviso, som, impactos, gesto });
    this.tocos = []; this.n = 0; this.espera = 0; this.quem = null;
    mochila.aoSobrar = (id, n) => this.larga(id, n);
  }

  oferta(q) {
    if (q.picked || (q.kind !== 'catar' && this.world.cut.has(q.id))) return null;
    if (q.kind === 'catar') {
      if (this.world.cut.has(q.id)) return null;
      if (q.item) return { id: q.item, n: q.qtd, texto: `E — pegar ${ITENS[q.item].nome.toLowerCase()}` };
      return q.sp === 'pedrinha' ? { id: 'pedra', n: 2, volta: 600, texto: 'E — pegar pedras' } : { id: 'madeira', n: 1, volta: 600, texto: 'E — pegar galho' };
    }
    if (q.kind === 'deco' && q.variant === 1) return { id: 'castanha', n: 5, volta: 500, texto: 'E — abrir os ouriços de castanha' };
    if (q.kind !== 'planta' || this.world.queimado?.(q.x, q.y)) return null; // do queimado não se tira fibra até a mata cobrir
    const sp = q.sp.replace(/2$/, ''), P = PLANTAS[sp];
    return P ? { id: P[0], n: P[1], volta: P[2], planta: true, texto: `E — colher ${NOMES[sp]} (${ITENS[P[0]].nome.toLowerCase()})` } : null;
  }

  /** O que está ao alcance da mão: { texto, faz } ou null. */
  usa(player, yaw) {
    if (player.swimming || player.subsolo) return null;
    const fx = Math.cos(yaw), fy = Math.sin(yaw); let melhor = null, nota = 1e9, dela = null;
    const ve = (q) => {
      const dx = q.x - player.x, dy = q.y - player.y, d = Math.hypot(dx, dy);
      if (d > (q.item === 'madeira' ? 82 : 72) || Math.abs((q.z || 0) - player.z) > 70) return;
      const o = this.oferta(q); if (!o) return;
      const f = (dx * fx + dy * fy) / (d || 1); if (f < 0 && d > 30) return;
      const v = d - 34 * f + (o.planta ? 48 : 0) - (q === this.ultimo ? 12 : 0); // o que está solto vem antes da planta
      if (v < nota) { nota = v; melhor = q; dela = o; }
    };
    for (const q of this.world.streamer.propsNear(player.x, player.y, 90)) ve(q);
    for (const q of this.world.obras) if (q.item) ve(q);
    this.ultimo = melhor;
    return melhor && { solto: melhor.kind === 'catar', texto: dela.texto, onde: { x: melhor.x, y: melhor.y, z: (melhor.z || 0) + (dela.planta ? 38 : melhor.sp === 'tora' ? 28 : 16) }, faz: (arma) => this.pega(melhor, dela, player, arma) };
  }

  pega(q, o, player, arma) {
    if (this.espera > 0) return;
    const n = o.planta && arma === 'facao' ? o.n * 2 : o.n, sobra = recebe(o.id, n);
    if (sobra === n) { this.aviso('Mochila cheia', true); return; }
    this.espera = 0.45; this.gesto();
    const p = new THREE.Vector3(q.x, (q.z || 0) + (o.planta ? 34 : 6), q.y);
    this.som(o.planta ? 'passo_folha_' + (1 + (Math.random() * 6 | 0)) : 'madeira', o.planta ? 0.5 : 0.16, o.planta ? 1.3 : o.id === 'pedra' ? 2.2 : 1.5);
    this.impactos.solta(o.planta ? 'folha' : o.id === 'pedra' ? 'pedra' : 'casca', p, CIMA, CIMA, o.planta ? 9 : 3, 0.45);
    if (q.item) { if (sobra) { q.qtd = sobra; this.aviso('Mochila cheia', true); } else this.some(q); return; }
    if (sobra) this.larga(o.id, sobra, q.x, q.y);
    this.world.picked.set(q.id, this.world.time + o.volta); q.picked = true; this.world.pool.velho = true;
  }
  some(q) { q.solta?.tira(); const L = this.world.obras; L.splice(L.indexOf(q), 1); this.world.pool.velho = true; this.mudou = true; }

  /** Põe um item no chão. Sem lugar dado, à frente do jogador. */
  larga(id, n, x, y, z) {
    const P = this.quem;
    if (x === undefined) { const a = P.angle + (Math.random() - 0.5) * 1.2, d = 40 + Math.random() * 18; x = P.x + Math.cos(a) * d; y = P.y + Math.sin(a) * d; z = P.subsolo ? P.z : this.world.groundAt(x, y, P.z); }
    const junto = this.world.obras.find((q) => q.item === id && q.sp !== 'tora' && Math.hypot(q.x - x, q.y - y) < 60);
    if (junto) { junto.qtd += n; this.mudou = true; return; }
    const F = !P.subsolo && P.x !== undefined && Math.hypot(x - P.x, y - P.y) < 90 ? this.world.fisica : null, sp = id === 'madeira' ? 'tora' : id === 'pedra' ? 'pedrinha' : 'trouxa', giro = Math.random() * 6.283;
    const p = this.poe(id, n, sp, x, y, z, giro, 1);
    if (F) { // sai da mão e cai
      const a = Math.atan2(y - P.y, x - P.x), px = P.x + Math.cos(a) * 26, py = P.y + Math.sin(a) * 26, R = () => (Math.random() - 0.5) * 3;
      F.solta(p, { pos: { x: px, y: (P.z || 0) + 44, z: py }, quat: new THREE.Quaternion().setFromAxisAngle(CIMA, giro), vel: { x: Math.cos(a) * 1.5, y: 0.9, z: Math.sin(a) * 1.5 }, giro: { x: R(), y: R(), z: R() } });
    }
  }
  /** quat: como a peça parou depois de rolar (fisica.js); sem ele, deitada no terreno. */
  poe(item, qtd, sp, x, y, z = this.world.field.H(x, y), rot = 0, s = 1, quat = null) {
    const noChao = Math.abs(z - this.world.field.H(x, y)) < 6;
    const m = quat ? new THREE.Matrix4().compose(new THREE.Vector3(x, z, y), new THREE.Quaternion().fromArray(quat).normalize(), new THREE.Vector3(M * s, M * s, M * s)) : noChao ? deita(this.world.field, x, y, z, rot, s) : new THREE.Matrix4().makeRotationY(rot).scale(new THREE.Vector3(M * s, M * s, M * s)).setPosition(x, z, y);
    const p = { id: 'solto' + this.n++, kind: 'catar', sp, item, qtd, x, y, z, m, rot, s, quat };
    this.world.obras.push(p); this.world.pool.velho = true; this.mudou = true; return p;
  }

  /** A árvore caiu: ficam o toco e as toras, ao longo de onde o tronco bateu. */
  tombou(q, [dx, dy], madeira, solto) {
    this.toco(q.id, q.x, q.y, (q.collider || 10) * 0.62);
    const n = Math.min(5, Math.ceil(madeira / 3)), s = Math.max(0.55, Math.min(1.5, (q.collider || 10) / 22));
    for (let i = 0, falta = madeira; i < n; i++) {
      const k = Math.ceil(falta / (n - i)), d = 70 + i * 66 * s, x = q.x + dx * d - dy * (Math.random() - 0.5) * 26, y = q.y + dy * d + dx * (Math.random() - 0.5) * 26;
      falta -= k;
      if (solto && this.world.fisica) { // sai do tronco, onde ele parou, e rola para onde o chão mandar
        const { pos, eixo } = solto.em(d), h = this.world.groundZ(pos.x, pos.z) + 4, quat = new THREE.Quaternion().setFromUnitVectors(EIXO, eixo);
        const p = this.poe('madeira', k, 'tora', pos.x, pos.z, Math.max(h, pos.y), 0, s), R = () => Math.random() - 0.5;
        p.m.compose(new THREE.Vector3(pos.x, p.z, pos.z), quat, new THREE.Vector3(M * s, M * s, M * s));
        if (this.world.fisica.solta(p, { pos: { x: pos.x, y: p.z, z: pos.z }, quat, vel: { x: -dy * R() * 1.4, y: 0.3, z: dx * R() * 1.4 }, giro: { x: R(), y: R() * 0.8, z: R() } })) continue;
      }
      if (this.world.field.A(x, y) < -4) { this.poe('madeira', k, 'tora', q.x + dx * 60, q.y + dy * 60, undefined, 0, s); continue; } // caiu no rio: a tora fica na margem
      this.poe('madeira', k, 'tora', x, y, undefined, Math.atan2(-dy, dx) + (Math.random() - 0.5) * 0.5, s);
    }
  }
  toco(id, x, y, r) {
    r = Math.min(r, 44);
    const s = r / 24, z = this.world.field.H(x, y), m = new THREE.Matrix4().makeRotationY(x + y).scale(new THREE.Vector3(M * s, M * Math.min(1, 0.45 + s * 0.4), M * s)).setPosition(x, z, y);
    this.tocos.push([id, Math.round(x), Math.round(y), Math.round(r)]);
    const p = { id: 'toco' + id, kind: 'obra', tipo: 'toco', x, y, z, m, parts: [['o:toco', m], ['o:toco@lod', m]] };
    p.phys = { name: 'toco', model: this.corpoDoToco, m, reach: 30 * s };
    this.world.obras.push(p); this.world.pool.velho = true; this.mudou = true;
  }

  update(dt) { this.espera -= dt; if (!(Math.abs(RIO.z - this.nivel) < 1)) this.boiam(); }
  /** O rio subiu ou desceu: o que boia vai junto, e o que a cheia alcança na margem se levanta. */
  boiam() {
    const antes = this.nivel; this.nivel = RIO.z;
    for (const p of this.world.obras) {
      if (!p.item || p.solta || p.z < this.world.field.H(p.x, p.y) - 20) continue; const f = Fisica.flor(p); if (!f) continue;
      const chao = this.world.groundAt(p.x, p.y, p.z + 8) + f.seco, desde = antes === undefined ? f.boia : f.boia - RIO.z + antes;
      if (p.z > f.boia + 0.5 && !(p.z > chao + 3 && Math.abs(p.z - desde) < 9)) continue; // debaixo da terra (caverna) nem se olha; em terra ou em cima de alguma coisa
      const z = Math.max(chao, f.boia); if (Math.abs(z - p.z) < 0.5) continue;
      p.z = z; p.m.elements[13] = z; p.parts = null; this.world.pool.velho = true; this.mudou = true;
    }
  }

  guarda() { return { tocos: this.tocos, soltos: this.world.obras.filter((q) => q.item).map((q) => [q.item, q.qtd, q.sp, Math.round(q.x), Math.round(q.y), Math.round(q.solta ? this.world.groundAt(q.x, q.y, q.z) : q.z), /* gravou no meio da queda: volta no chão */ +q.rot.toFixed(2), +q.s.toFixed(2), ...(q.solta || !q.quat ? [] : [q.quat])]) }; }
  volta({ tocos = [], soltos = [] }) {
    for (const [id, x, y, r] of tocos) { this.world.cut.add(id); this.toco(id, x, y, r); }
    for (const [item, ...r] of soltos) if (ITENS[item]) this.poe(item, ...r);
  }
}
