import * as THREE from 'three';
import { ARREMESSO, GOLPES, golpeBaixo } from './golpes.js';
import { ABERTA } from './dinos.js';
import { ARVORES } from './flora.js';
import { Impactos } from './impacto.js';
import { golpeNaAltura } from './picareta.js';
import { pancada } from './pancada.js';
import { mochila } from './itens.js';
import { icone } from './icones.js';
import { TIPOS, lanca, malhaDaFlecha, pontoDaMira, voa } from './projetil.js';
import { respingaAgua } from './toque-agua.js';

// Barra de armas (1–6), corte de árvores e flechas.
// Armas: dano em animais, dano em árvores (o machado derruba rápido), alcance.
export const WEAPONS = {
  facao: { nome: 'Facão', dano: 12, arvore: 1, alcance: 80, melee: true },
  machado: { nome: 'Machado', dano: 18, arvore: 4, alcance: 85, melee: true },
  espada: { nome: 'Espada', dano: 32, arvore: 0.5, alcance: 95, melee: true },
  picareta: { nome: 'Picareta', dano: 15, arvore: 0.5, alcance: 84, melee: true },
  lanca: { nome: 'Lança', dano: 26, arvore: 0.25, alcance: 118, melee: true },
  tocha: { nome: 'Tocha', dano: 9, arvore: 0, alcance: 62, melee: true },
  arco: { nome: 'Arco', dano: 34, arvore: 0, alcance: 0, melee: false },
};
// vida das árvores (golpes de facão) e madeira que cada uma dá
// vida e madeira de cada espécie: flora.js (ARVORES)

const ORDEM = ['facao', 'machado', 'espada', 'arco', 'lanca', 'picareta', 'tocha'];

/** A barra de armas. O que se tem de verdade está na mochila (itens.js); aqui fica só o que está na mão. */
export class Inventory {
  constructor() {
    this.sel = 'facao';
    for (const [id, n] of [['facao', 1], ['machado', 1], ['espada', 1], ['arco', 1], ['lanca', 1], ['flecha', 20], ['camucamu', 1]]) mochila.poe(id, n);
  }
  /** Armas da barra: as da mochila, mais a lança que acabou de sair da mão (dá para ir buscar). */
  get slots() { return ORDEM.filter((id) => WEAPONS[id] && (mochila.conta(id) > 0 || (id === 'lanca' && this.sel === id))); }
  get id() { return this.sel; }
  get atual() { return WEAPONS[this.sel]; }
  get vazia() { return mochila.conta(this.sel) <= 0; }
  update(controles) {
    const L = this.slots, n = L.length, i = L.indexOf(this.sel);
    if (!n) return;
    if (i < 0) this.sel = L[0];
    for (let k = 0; k < n; k++) if (controles.aperta('item' + (k + 1))) this.sel = L[k];
    if (controles.aperta('itemDepois')) this.sel = L[(i + 1) % n];
    if (controles.aperta('itemAntes')) this.sel = L[(i + n - 1) % n];
  }

  draw(ctx, sw, sh) {
    const S = 50, gap = 6, L = this.slots, n = L.length, w = n * S + (n - 1) * gap, x0 = sw / 2 - w / 2, y0 = sh - S - 86;
    ctx.save();
    for (let i = 0; i < n; i++) {
      const x = x0 + i * (S + gap), eu = L[i] === this.sel, im = icone(L[i]);
      ctx.fillStyle = eu ? 'rgba(74,80,64,0.85)' : 'rgba(44,49,40,0.66)';
      ctx.fillRect(x, y0, S, S);
      if (eu) { ctx.fillStyle = '#c9b27a'; ctx.fillRect(x, y0 + S - 2, S, 2); }
      ctx.globalAlpha = eu ? 1 : 0.85;
      if (im && im.width) ctx.drawImage(im, x + 5, y0 + 4, S - 10, S - 10);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(226,224,210,0.75)'; ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(String(i + 1), x + 5, y0 + 13);
      const conta = { arco: this.flechas, lanca: this.lancas }[L[i]];
      if (conta !== undefined) { ctx.textAlign = 'right'; ctx.fillText(String(conta), x + S - 5, y0 + S - 7); ctx.textAlign = 'left'; }
    }
    if (this.id === 'arco') {
      const k = this.puxa || 0; // o círculo fecha enquanto a corda estica: fechado, sai com toda a força
      ctx.strokeStyle = `rgba(255,255,255,${0.55 + 0.35 * k})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(sw / 2, sh / 2, 13 - 8 * k, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(sw / 2 - 1, sh / 2 - 1, 2, 2);
    }
    ctx.restore();
  }
}
for (const [campo, id] of [['madeira', 'madeira'], ['carne', 'carne_crua'], ['flechas', 'flecha'], ['lancas', 'lanca']]) {
  Object.defineProperty(Inventory.prototype, campo, {
    get() { return mochila.conta(id); },
    set(v) { const d = v - mochila.conta(id); if (d > 0) { const sobra = mochila.poe(id, d); if (sobra) mochila.aoSobrar?.(id, sobra); } else if (d < 0) mochila.tira(id, -d); },
  });
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _t = new THREE.Matrix4();

/** Altura do tronco e meio da copa, em metros a partir do pé, tirados das malhas da árvore. */
function medeArvore(meshes, q) {
  const cx = new THREE.Box3(), copa = new THREE.Box3(); let alt = 0;
  for (const m of meshes) {
    m.geometry.boundingBox || m.geometry.computeBoundingBox(); cx.copy(m.geometry.boundingBox).applyMatrix4(m.userData.base);
    alt = Math.max(alt, cx.max.y); if (cx.min.y - (q.z || 0) > 40) copa.union(cx);
  }
  alt = (alt - (q.z || 0)) / 48; if (copa.isEmpty()) return [alt, { y: alt * 0.7, r: alt * 0.2 }];
  return [alt * 0.86, { y: ((copa.min.y + copa.max.y) / 2 - (q.z || 0)) / 48, r: Math.max(copa.max.x - copa.min.x, copa.max.z - copa.min.z) / 96 }];
}

export class Combat {
  constructor(scene, world, dinos, inv) {
    this.scene = scene;
    this.world = world;
    this.dinos = dinos;
    this.inv = inv;
    this.treeHp = new Map();
    this.falling = [];
    this.arrows = []; // flechas no ar, cravadas e caídas
    this.impactos = new Impactos(scene, world);
    this.ultimo = { t: -9, i: 0, arma: '' }; this.relogio = 0;
    this.lancas = []; // arremessadas
    this.minerios = null; // caverna: minerio.js
    this.corpo = () => 'm'; // a altura do golpe da picareta depende do corpo
    this.aoBater = null; // (tipo, ponto se for longe, { arma, forte, tranco }) → som e tranco da câmera
    this.aoFerir = null; // (bicho, { morreu, aberta, dano, x, y }) → a voz e o corpo do bicho
    this.aoRachar = this.aoBaque = null; // a árvore começa a cair; bate no chão
    this.events = []; // { texto, x, y, z, cor } para os avisos na tela
  }

  /** Tudo o que se pode acertar: os bichos e, quando há uma por perto, a lenda (lendas.js liga `outros`). */
  get bichos() { const L = this.dinos.enabled === false ? [] : this.dinos.list, O = this.outros?.(); return O?.length ? [...L, ...O] : L; }

  say(texto, x, y, z, cor = '#f29a4b') {
    this.events.push({ texto, x, y, z, cor });
  }

  /** O que está à frente de quem ataca: bicho ou árvore, com a distância até a superfície. */
  alvo(p, ang, folga = 60) {
    const w = this.inv.atual, fx = Math.cos(ang), fy = Math.sin(ang); let melhor = null;
    const ve = (tipo, quem, x, y, r) => {
      const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy) || 1, sup = d - r;
      if (sup < w.alcance + folga && (dx * fx + dy * fy) / d > 0.5 && (!melhor || sup < melhor.sup)) melhor = { tipo, quem, sup, ang: Math.atan2(dy, dx) };
    };
    for (const d of this.bichos) {
      if (d.dead || !d.pelvis || !d.mouth || Math.abs(d.pelvis[2] - (p.z + 40)) > 240) continue;
      const [ax, ay] = d.pelvis, [bx, by] = d.mouth, t = Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
      ve('bicho', d, ax + (bx - ax) * t, ay + (by - ay) * t, d.bodyR || 40);
    }
    const peca = !melhor && this.inv.id === 'picareta' && this.minerios?.naFrente(p.x, p.y, p.z, ang, 104);
    if (peca) { const { ponto: t } = this.minerios.face(peca), dx = t.x - p.x, dy = t.z - p.y; return { tipo: 'minerio', quem: peca, sup: Math.hypot(dx, dy), ang: Math.atan2(dy, dx), alto: t.y - p.z }; }
    if (!melhor && !p.subsolo) for (const q of this.world.streamer.propsNear(p.x, p.y, 260)) if (this.inv.id !== 'tocha' && q.kind === 'tree' && !this.world.cut.has(q.id)) ve('arvore', q, q.x, q.y, q.collider || 24);
    return melhor;
  }

  /** Escolhe o golpe: encadeia os da arma, muda conforme o alvo e diz quanto o corpo avança para a lâmina chegar. */
  escolhe(p, ataque) {
    const id = this.inv.id, L = GOLPES[id];
    if (!L) return null;
    const seguido = this.ultimo.arma === id && this.relogio - this.ultimo.t < 1.5, a = this.alvo(p, ataque.aim);
    let i = seguido ? (this.ultimo.i + 1) % L.length : 0;
    if (id === 'machado') i = a && a.tipo === 'arvore' ? 1 : 0;
    if (id === 'lanca') i = a && a.tipo === 'bicho' && (a.quem.pelvis[2] - p.z < 48) ? 1 : 0;
    let G = L[i];
    if (id === 'picareta') { // o bico vai na altura do que se bate
      // quem chega andando agacha menos: pede mais baixo na mesma medida
      const alto = a && a.tipo === 'minerio' ? a.alto / 48 : 0, passo = alto ? Math.min(1, Math.abs(a.sup - 60) / 12) : 0;
      i = 0; G = golpeNaAltura(L, alto ? alto - passo * Math.max(0, 1.4 - alto) * 0.33 : a && a.tipo === 'bicho' ? (a.quem.pelvis[2] - p.z) / 48 : 1.05, this.corpo());
      if (a && a.tipo === 'minerio') a.ang -= Math.asin(Math.min(0.5, (G.lado * 48) / Math.max(30, a.sup)));
    }
    if (a && a.tipo === 'bicho') G = golpeBaixo(G, id, Math.max(0.17, ((a.quem.pelvis[2] - p.z) / 48) * 0.72)); // a bacia fica perto do lombo; o meio do corpo, mais baixo
    this.ultimo = { t: this.relogio, i, arma: id };
    if (a) ataque.aim = a.ang; // vira para o alvo
    ataque.arma = id;
    ataque.alvo = a; // a pancada vai para quem a mira escolheu, não para o tronco fino ao lado
    const vai = a ? a.sup - G.longe * 48 : 0;
    ataque.anda = !a ? G.avanca * 48 : a.tipo === 'minerio' ? Math.max(-34, Math.min(44, vai + Math.max(0, Math.min(4, vai * 0.35)))) : Math.max(-14, Math.min(G.avanca * 48 * 1.7, vai));
    return G;
  }

  /** Onde a lâmina toca o tronco de verdade: raio contra a malha da árvore, do peito de quem bate para o centro dela. */
  toca(q, p, alto) {
    const de = new THREE.Vector3(p.x, p.z + alto, p.y), d = new THREE.Vector3(q.x - p.x, 0, q.y - p.y).normalize(), raio = new THREE.Raycaster(de, d, 0, 320), pecas = [];
    this.world.pool.partsOf(q, pecas);
    let m = null;
    for (const [nome, mat] of pecas) {
      const e = this.world.pool.entries.get(nome);
      if (!e || nome === 'longe' || nome.endsWith('@lod') || !/casca|_R$|tronco/.test((e.mat.name || '') + nome)) continue;
      const o = new THREE.Mesh(e.geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); o.matrixWorld.copy(mat);
      const h = raio.intersectObject(o)[0];
      if (h && (!m || h.distance < m.distance)) { m = h; m.n = h.face.normal.clone().transformDirection(mat); }
    }
    if (m) return { ponto: m.point, normal: m.n.dot(d) > 0 ? m.n.negate() : m.n };
    const r = (q.collider || 24) * 0.8;
    return { ponto: new THREE.Vector3(q.x - d.x * r, p.z + alto, q.y - d.z * r), normal: d.negate() };
  }

  // golpe corpo a corpo: animal à frente (o mais perto) ou árvore à frente
  strike(p) {
    if (this.inv.id === 'picareta' && this.pica(p)) return true;
    const w = this.inv.atual, fx = Math.cos(p.angle), fy = Math.sin(p.angle);
    let hitAnimal = false;
    for (const d of this.bichos) {
      if (d.dead || !d.pelvis || !d.mouth) continue;
      // mesma altura (não acerta o bicho da caverna pisando no chão lá em cima); morcego no ar pega com folga
      if (Math.abs(d.pelvis[2] - (p.z + 40)) > 240) continue;
      const ax = d.pelvis[0], ay = d.pelvis[1], bx = d.mouth[0], by = d.mouth[1];
      const t = Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
      const cx = ax + (bx - ax) * t, cy = ay + (by - ay) * t, dd = Math.hypot(cx - p.x, cy - p.y);
      if (dd < (d.bodyR || 40) + w.alcance && ((cx - p.x) * fx + (cy - p.y) * fy) / (dd || 1) > 0.1) {
        const n = new THREE.Vector3(p.x - cx, 0, p.y - cy).normalize(), r = (d.bodyR || 40) * 0.75;
        const onde = new THREE.Vector3(cx + n.x * r, Math.min(p.z + 62, d.pelvis[2] + 6), cy + n.z * r), G = p.attack?.golpe?.nome || '', v = G === 'reves' ? -1 : 1;
        const { morreu, aberta, couro } = this.hitAnimal(d, w.dano, cx, cy, p.z + 120) || {}, forte = !!(morreu || aberta), F = pancada(this.inv.id, couro ? 'duro' : 'carne', forte);
        this.impactos.solta(couro ? 'casca' : 'carne', onde, n, /estocada/.test(G) ? n : new THREE.Vector3(-n.z * v, 0, n.x * v), F.lascas, forte ? 0.9 : 0.7); // sai para onde a lâmina ia; na estocada, de volta
        if (p.attack && !hitAnimal) { p.attack.bateu = couro ? 'duro' : 'carne'; p.attack.para = F.para; this.aoBater?.(couro ? 'casca' : 'carne', null, { arma: this.inv.id, forte, tranco: F.tranco }); }
        hitAnimal = true;
      }
    }
    if (hitAnimal || !(w.arvore > 0)) return hitAnimal;
    // árvore: tronco à frente, dentro do alcance
    const mira = p.attack && p.attack.alvo, q0 = mira && mira.tipo === 'arvore' && !this.world.cut.has(mira.quem.id) ? mira.quem : null;
    let best = q0 && Math.hypot(q0.x - p.x, q0.y - p.y) - (q0.collider || 24) < w.alcance + 12 ? q0 : null, bd = Infinity;
    if (!best) for (const q of this.world.streamer.propsNear(p.x, p.y, 260)) {
      if (q.kind !== 'tree' || this.world.cut.has(q.id)) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
      const sup = d - (q.collider || 24) * 0.8;
      if (sup < w.alcance && (dx * fx + dy * fy) / (d || 1) > 0.5 && sup < bd) { bd = sup; best = q; }
    }
    if (!best) return false;
    const c = this.toca(best, p, this.inv.id === 'machado' ? 46 : 58), lado = new THREE.Vector3(-c.normal.z, this.inv.id === 'lanca' ? 0 : -0.55, c.normal.x).normalize();
    this.impactos.solta('madeira', c.ponto, c.normal, lado, w.arvore >= 3 ? 16 : 8); this.impactos.solta('casca', c.ponto, c.normal, lado, 5, 0.7);
    this.impactos.marca(c.ponto, c.normal, lado, this.inv.id === 'lanca' ? 0.35 : w.arvore >= 3 ? 1.25 : 0.95);
    const T = ARVORES[best.sp];
    const hp = (this.treeHp.has(best.id) ? this.treeHp.get(best.id) : T.hp) - w.arvore, F = pancada(this.inv.id, 'duro', hp <= 0);
    if (p.attack) { p.attack.bateu = 'duro'; p.attack.para = F.para; }
    this.aoBater?.('madeira', null, { arma: this.inv.id, forte: hp <= 0, tranco: F.tranco });
    this.treeHp.set(best.id, hp);
    if (hp <= 0) {
      this.fell(best, p);
      if (!this.aoTombar) this.inv.madeira += T.madeira; // coleta.js deixa as toras no chão
      this.say(`${T.nome}: derrubada!${this.aoTombar ? '' : ` +${T.madeira} madeira`}`, best.x, best.y, (best.z || 0) + 140, '#c9a46a');
    } else this.say(w.arvore >= 3 ? 'Tchac!' : 'Toc', best.x, best.y, (best.z || 0) + 100, '#d8c9a0');
    return true;
  }

  /** Picareta no minério ou na parede da caverna. Devolve false se à frente há bicho ou árvore. */
  pica(p) {
    const alvo = p.attack && p.attack.alvo; if (!this.minerios || !p.subsolo || (alvo && alvo.tipo !== 'minerio')) return false;
    const fx = Math.cos(p.angle), fy = Math.sin(p.angle); let c = null, peca = null;
    if (alvo && alvo.quem.estado === 'rocha') { const f = this.minerios.face(alvo.quem), dx = f.ponto.x - p.x, dy = f.ponto.z - p.y, d = Math.hypot(dx, dy); if (d < 80 && (dx * fx + dy * fy) / (d || 1) > 0.8) { c = f; peca = alvo.quem; } }
    if (!c) { // sem minério ao alcance: a rocha nua
      const de = new THREE.Vector3(p.x, p.z + 50, p.y), h = this.world.cave.bvh.raycastFirst(new THREE.Ray(de, new THREE.Vector3(fx, 0, fy)), THREE.DoubleSide);
      if (!h || h.distance > 70) return false;
      c = { ponto: h.point, normal: h.face.normal.clone() }; if (c.normal.x * fx + c.normal.z * fy > 0) c.normal.negate();
    }
    const baixo = new THREE.Vector3(0, -0.6, 0);
    this.impactos.solta('pedra', c.ponto, c.normal, baixo, peca ? 9 : 12, 0.8);
    if (peca) { this.impactos.solta(peca.tipo, c.ponto, c.normal, baixo, 8, 0.8); if (this.minerios.bate(peca)) this.impactos.solta('pedra', c.ponto, c.normal, baixo, 12, 1); }
    const F = pancada('picareta', 'duro'); p.attack.bateu = 'duro'; p.attack.para = F.para;
    this.aoBater?.('pedra', null, { arma: 'picareta', tranco: F.tranco });
    return true;
  }

  hitAnimal(d, dano, x, y, z) {
    if (d.lenda) return d.apanha(dano, x, y, z);
    const wasCalm = !d.sp.aggressive && !(d.angry > 0);
    const aberta = d.state === 'cansa'; if (aberta) dano = Math.round(dano * ABERTA); // pegou-a sem fôlego
    const morreu = d.damage(dano), P = this.quem;
    if (morreu && P) { const a = d.x - P.x, b = d.y - P.y, l = Math.hypot(a, b) || 1; d.golpe = { x: a / l, y: b / l, forca: Math.min(1.7, 60 / d.sp.length + 0.5) }; } // para onde o corpo é empurrado ao cair (tombo.js)
    if (morreu) {
      // quem cuida da caça liga aoAbater e entrega a carne no corte; sem ninguém ligado, ela vem direto
      const carne = d.sp.carne || 4;
      if (this.aoAbater) this.aoAbater(d); else this.inv.carne += carne;
      this.say(`${d.sp.nome} abatido!${this.aoAbater ? '' : ` +${carne} carne`}`, x, y, z, '#9fd16b');
    } else this.say(wasCalm ? `-${dano} — ${d.sp.nome} ficou furioso!` : aberta ? `-${dano} em cheio!` : `-${dano}`, x, y, z, aberta ? '#f2c14e' : '#e2553d');
    this.aoFerir?.(d, { morreu, aberta, dano, x, y });
    return { morreu, aberta };
  }

  /** Abertura: a árvore que tomba é malha comum, não a instanciada da mata. Uma de cada material, invisível e com a forma mínima, para a sombra dela já nascer pronta. */
  ensaia(n) {
    if (n === 1 && !this.moldes) {
      this.moldes = new THREE.Group(); const vistos = new Set(), E = this.world.pool.especies || {};
      for (const [sp, { pecas }] of Object.entries(E)) for (const nome of ARVORES[sp] ? pecas : []) {
        const e = this.world.pool.entries.get(nome); if (!e || nome.endsWith('@lod') || vistos.has(e.mat)) continue;
        vistos.add(e.mat); const m = new THREE.Mesh(e.geo, e.mat); m.castShadow = true; m.visible = false; m.scale.setScalar(1e-5); this.moldes.add(m);
      }
      this.scene.add(this.moldes);
    } else if (!n && this.moldes) { this.scene.remove(this.moldes); this.moldes = null; }
  }

  // árvore cai na direção oposta ao jogador e some depois
  fell(q, p) {
    this.world.cut.add(q.id);
    this.world.pool.dirty = true;
    const parts = [];
    this.world.pool.partsOf(q, parts);
    const group = new THREE.Group();
    const meshes = [];
    for (const [name, m] of parts) {
      const e = this.world.pool.entries.get(name);
      if (!e) continue;
if (name === 'longe' || name.endsWith('@lod')) continue; // só o modelo de perto
      const mesh = new THREE.Mesh(e.geo, e.mat);
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = true;
      mesh.userData.base = m.clone();
      group.add(mesh);
      meshes.push(mesh);
    }
    this.scene.add(group);
    const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1;
    const solto = this.world.fisica && !p.subsolo ? this.world.fisica.arvore(q, [dx / l, dy / l], ...medeArvore(meshes, q)) : null;
    if (!solto) this.aoRachar?.(q);
    this.falling.push({ quem: q, rumo: [dx / l, dy / l], group, meshes, solto, t: 0, pivot: new THREE.Vector3(q.x, q.z || 0, q.y), axis: new THREE.Vector3(dy / l, 0, -dx / l) });
  }

  /** Solta a flecha que estava na corda. malha: ela, na pose do quadro; forca: 0 a 1, quanto o arco foi puxado. */
  atira(player, camera, malha, forca) {
    if (this.inv.flechas <= 0) return;
    this.inv.flechas--;
    const g = malhaDaFlecha();
    this.larga(player, camera, g, malha, 'flecha', this.arrows, 0.42 + 0.58 * forca, WEAPONS.arco.dano * (0.35 + 0.65 * forca));
    while (this.arrows.length > 40) this.some(this.arrows.shift());
  }

  /** Solta a lança da mão. malha: o objeto que estava na mão, na pose do quadro. */
  arremessa(player, camera, malha) {
    if (this.inv.lancas <= 0) return;
    this.inv.lancas--;
    const g = malha.clone(); g.visible = true;
    this.larga(player, camera, g, malha, 'lanca', this.lancas, 1, 55);
  }

  // sai da pose que tinha na mão e cai no ponto que está sob a mira
  larga(player, camera, g, malha, tipo, lista, forca, dano) {
    const T = TIPOS[tipo], gruta = !!player.subsolo, bichos = this.bichos;
    malha.updateWorldMatrix(true, false);
    if (tipo === 'lanca') malha.matrixWorld.decompose(g.position, g.quaternion, g.scale); else malha.matrixWorld.decompose(g.position, g.quaternion, _v);
    const peito = new THREE.Vector3(player.x, (player.z || 0) + 62, player.y), alvo = pontoDaMira(this.world, camera, peito, { gruta, bichos });
    const vel = lanca(g.position, alvo, camera, T.veloc * forca, T.g, T.max);
    this.scene.add(g);
    lista.push({ g, vel, tipo, dano, gruta, presa: false, de: g.quaternion.clone(), t: 0, origem: peito });
  }

  some(l) { l.fim = true; l.g.removeFromParent(); }

  /** Flechas e lanças: no ar, cravadas ou caídas; perto de uma parada, o jogador a recolhe. */
  moveProjeteis(dt, player) {
    const ctx = this.ctx ||= {
      world: this.world, cena: this.scene, bichos: null, agua: respingaAgua,
      acerta: (d, l, p) => this.hitAnimal(d, Math.round(l.dano), p.x, p.z, p.y + 40),
      impacto: (tipo, ponto, normal, dir, l) => { this.impactos.solta(tipo, ponto, normal, dir, l.tipo === 'lanca' ? 10 : 6, l.tipo === 'lanca' ? 0.8 : 0.6); this.aoBater?.(tipo, ponto, { arma: l.tipo }); },
    };
    ctx.bichos = this.bichos;
    for (const lista of [this.arrows, this.lancas]) for (const l of lista) {
      voa(l, dt, ctx);
      const T = TIPOS[l.tipo], p = l.g.position;
      if (l.bicho) { if (l.tipo === 'flecha' && !ctx.bichos.includes(l.bicho)) this.some(l); continue; } // o bicho saiu de cena com ela
      if (l.presa && l.t > 0.7 && Math.hypot(player.x - p.x, player.y - p.z) < 62 && Math.abs((player.z || 0) + 30 - p.y) < 130) {
        if (l.tipo === 'lanca') this.inv.lancas++; else if (mochila.cabe('flecha')) this.inv.flechas++; else continue;
        this.some(l); this.say(`+1 ${T.nome}`, player.x, player.y, player.z + 100, '#d8c9a0');
      } else if (l.fim || (T.some && l.presa && l.t > T.some)) { if (l.tipo === 'lanca') this.inv.lancas++; this.some(l); }
    }
    this.arrows = this.arrows.filter((l) => !l.fim); this.lancas = this.lancas.filter((l) => !l.fim);
  }

  update(dt, player) {
    if (player && player.attack && player.attack.arma && player.attack.arma !== this.inv.id) player.attack = null; // trocou de arma no meio do golpe: ele para ali
    this.relogio += dt;
    this.impactos.update(dt);
    if (player) this.moveProjeteis(dt, player);
    // árvores caindo: acelera como de verdade, bate no chão, afunda e some
    for (const f of this.falling) {
      f.t += dt;
      if (f.solto) { // caindo pela física: parou, vira toras onde o tronco está; a árvore afunda
        if (f.solto.range && !f.rangeu) { f.rangeu = true; this.aoRachar?.(f.quem); } // com a física, cada árvore cai no seu tempo: o ranger acaba quando ela bate
        if (f.solto.bateu && !f.bateu) { f.bateu = true; this.aoBaque?.(f.quem, f.rumo); }
        if (f.solto.parou && !f.tombou) { f.tombou = true; f.t = 3; this.aoTombar?.(f.quem, f.rumo, f.solto); }
        if (!f.tombou) f.t = Math.min(f.t, 2.9);
        _m.makeTranslation(0, -Math.max(0, f.t - 3.2) * 60, 0).multiply(f.solto.matriz);
        for (const mesh of f.meshes) mesh.matrix.multiplyMatrices(_m, mesh.userData.base);
        if (f.t > 5) { this.scene.remove(f.group); f.done = true; }
        continue;
      }
      const k = Math.min(1, f.t / 1.7);
      const ang = (Math.PI / 2 - 0.12) * k * k * k;
      if (f.t > 3.0 && !f.tombou) { f.tombou = true; this.aoTombar?.(f.quem, f.rumo); }
      if (k === 1 && !f.bateu) { f.bateu = true; this.aoBaque?.(f.quem, f.rumo); }
      const sink = f.t > 3.2 ? (f.t - 3.2) * 60 : 0;
      _q.setFromAxisAngle(f.axis, ang);
      _m.makeTranslation(f.pivot.x, f.pivot.y - sink, f.pivot.z).multiply(_t.makeRotationFromQuaternion(_q)).multiply(new THREE.Matrix4().makeTranslation(-f.pivot.x, -f.pivot.y, -f.pivot.z));
      for (const mesh of f.meshes) mesh.matrix.multiplyMatrices(_m, mesh.userData.base);
      if (f.t > 5) { this.scene.remove(f.group); f.done = true; }
    }
    this.falling = this.falling.filter((f) => !f.done);
  }
}
