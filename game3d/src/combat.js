import * as THREE from 'three';
import { ARREMESSO, GOLPES } from './golpes.js';
import { ARVORES } from './flora.js';
import { Impactos } from './impacto.js';
import { golpeNaAltura } from './picareta.js';

// Inventário (barra 1–5), armas, corte de árvores e flechas.
// Armas: dano em animais, dano em árvores (o machado derruba rápido), alcance.
export const WEAPONS = {
  facao: { nome: 'Facão', dano: 12, arvore: 1, alcance: 80, melee: true },
  machado: { nome: 'Machado', dano: 18, arvore: 4, alcance: 85, melee: true },
  espada: { nome: 'Espada', dano: 32, arvore: 0.5, alcance: 95, melee: true },
  picareta: { nome: 'Picareta', dano: 15, arvore: 0.5, alcance: 84, melee: true },
  lanca: { nome: 'Lança', dano: 26, arvore: 0.25, alcance: 118, melee: true },
  arco: { nome: 'Arco', dano: 34, arvore: 0, alcance: 0, melee: false },
};
// vida das árvores (golpes de facão) e madeira que cada uma dá
// vida e madeira de cada espécie: flora.js (ARVORES)

export class Inventory {
  constructor() {
    this.slots = ['facao', 'machado', 'espada', 'arco', 'lanca'];
    this.lancas = 1;
    this.sel = 0;
    this.madeira = 0;
    this.carne = 0;
    this.flechas = 20;
  }
  get atual() {
    return WEAPONS[this.slots[this.sel]];
  }
  get id() {
    return this.slots[this.sel];
  }
  update(controles) {
    const n = this.slots.length;
    for (let i = 0; i < n; i++) if (controles.aperta('item' + (i + 1))) this.sel = i;
    if (controles.aperta('itemDepois')) this.sel = (this.sel + 1) % n;
    if (controles.aperta('itemAntes')) this.sel = (this.sel + n - 1) % n;
  }

  // barra de itens embaixo, recursos ao lado, mira no centro com o arco
  draw(ctx, sw, sh) {
    const S = 54, gap = 8, n = this.slots.length, w = n * S + (n - 1) * gap;
    const x0 = sw / 2 - w / 2, y0 = sh - S - 86;
    ctx.save();
    for (let i = 0; i < n; i++) {
      const x = x0 + i * (S + gap);
      ctx.fillStyle = 'rgba(29,26,18,0.78)';
      ctx.strokeStyle = i === this.sel ? '#f2c14e' : 'rgba(244,234,210,0.35)';
      ctx.lineWidth = i === this.sel ? 3 : 1.5;
      ctx.beginPath();
      ctx.roundRect(x, y0, S, S, 8);
      ctx.fill();
      ctx.stroke();
      icon(ctx, this.slots[i], x + S / 2, y0 + S / 2);
      ctx.fillStyle = 'rgba(244,234,210,0.8)';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText(String(i + 1), x + 5, y0 + 13);
      const conta = { arco: this.flechas, lanca: this.lancas }[this.slots[i]];
      if (conta !== undefined) { ctx.textAlign = 'right'; ctx.fillText(String(conta), x + S - 5, y0 + S - 6); ctx.textAlign = 'left'; }
    }
    // nome do item e recursos
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = '#f4ead2';
    ctx.textAlign = 'center';
    ctx.fillText(this.atual.nome, sw / 2, y0 - 8);
    ctx.textAlign = 'left';
    const rx = x0 + w + 18;
    ctx.fillText(`Madeira ${this.madeira}`, rx, y0 + 20);
    ctx.fillText(`Carne ${this.carne}`, rx, y0 + 40);
    if (this.id === 'arco') {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sw / 2, sh / 2, 9, 0, Math.PI * 2);
      ctx.moveTo(sw / 2 - 16, sh / 2); ctx.lineTo(sw / 2 - 5, sh / 2);
      ctx.moveTo(sw / 2 + 5, sh / 2); ctx.lineTo(sw / 2 + 16, sh / 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// ícones desenhados por código
function icon(ctx, id, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-Math.PI / 4);
  ctx.lineCap = 'round';
  const wood = '#8a5a32', steel = '#c9d2c4';
  if (id === 'facao') {
    ctx.strokeStyle = wood; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(0, 6); ctx.stroke();
    ctx.fillStyle = steel; ctx.beginPath(); ctx.moveTo(-3, 6); ctx.lineTo(4, 6); ctx.lineTo(5, -14); ctx.lineTo(-1, -18); ctx.closePath(); ctx.fill();
  } else if (id === 'machado') {
    ctx.strokeStyle = wood; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(0, -16); ctx.stroke();
    ctx.fillStyle = steel; ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(12, -18); ctx.lineTo(12, -4); ctx.lineTo(0, -7); ctx.closePath(); ctx.fill();
  } else if (id === 'espada') {
    ctx.fillStyle = steel; ctx.beginPath(); ctx.moveTo(-3, 4); ctx.lineTo(3, 4); ctx.lineTo(2, -18); ctx.lineTo(0, -22); ctx.lineTo(-2, -18); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#b8862e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-9, 5); ctx.lineTo(9, 5); ctx.stroke();
    ctx.strokeStyle = wood; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 7); ctx.lineTo(0, 17); ctx.stroke();
  } else if (id === 'lanca') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 24); ctx.lineTo(0, -12); ctx.stroke();
    ctx.fillStyle = '#d8c79a'; ctx.beginPath(); ctx.moveTo(-3.5, -11); ctx.lineTo(0, -26); ctx.lineTo(3.5, -11); ctx.lineTo(0, -7); ctx.closePath(); ctx.fill();
  } else if (id === 'arco') {
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = wood; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(8, 0, 18, Math.PI * 0.62, Math.PI * 1.38); ctx.stroke();
    ctx.strokeStyle = '#e8e2d0'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-6, -15); ctx.lineTo(-6, 15); ctx.stroke();
    ctx.strokeStyle = '#d9c9a0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(14, 0); ctx.stroke();
  }
  ctx.restore();
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _t = new THREE.Matrix4();

export class Combat {
  constructor(scene, world, dinos, inv) {
    this.scene = scene;
    this.world = world;
    this.dinos = dinos;
    this.inv = inv;
    this.treeHp = new Map();
    this.falling = [];
    this.arrows = [];
    this.cooldown = 0;
    this.impactos = new Impactos(scene, world);
    this.ultimo = { t: -9, i: 0, arma: '' }; this.relogio = 0;
    this.lancas = []; // arremessadas
    this.minerios = null; // caverna: minerio.js
    this.corpo = () => 'm'; // a altura do golpe da picareta depende do corpo
    this.aoBater = null; // (tipo) → som e tranco da câmera
    this.events = []; // { texto, x, y, z, cor } para os avisos na tela
    const shaft = new THREE.CylinderGeometry(0.9, 0.9, 52, 5);
    shaft.rotateZ(Math.PI / 2);
    const tip = new THREE.ConeGeometry(2.4, 8, 6);
    tip.rotateZ(-Math.PI / 2);
    tip.translate(30, 0, 0);
    this.arrowGeo = { shaft, tip };
    this.arrowMat = { shaft: new THREE.MeshStandardMaterial({ color: '#b8915a', roughness: 0.75 }), tip: new THREE.MeshStandardMaterial({ color: '#59605a', roughness: 0.45 }) };
  }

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
    for (const d of this.dinos.list) {
      if (d.dead || !d.pelvis || !d.mouth || Math.abs(d.pelvis[2] - (p.z + 40)) > 240) continue;
      const [ax, ay] = d.pelvis, [bx, by] = d.mouth, t = Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
      ve('bicho', d, ax + (bx - ax) * t, ay + (by - ay) * t, d.bodyR || 40);
    }
    const peca = !melhor && this.inv.id === 'picareta' && this.minerios?.naFrente(p.x, p.y, p.z, ang, 104);
    if (peca) { const { ponto: t } = this.minerios.face(peca), dx = t.x - p.x, dy = t.z - p.y; return { tipo: 'minerio', quem: peca, sup: Math.hypot(dx, dy), ang: Math.atan2(dy, dx), alto: t.y - p.z }; }
    if (!melhor && !p.subsolo) for (const q of this.world.streamer.propsNear(p.x, p.y, 260)) if (q.kind === 'tree' && !this.world.cut.has(q.id)) ve('arvore', q, q.x, q.y, q.collider || 24);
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
    for (const d of this.dinos.list) {
      if (d.dead || !d.pelvis || !d.mouth) continue;
      // mesma altura (não acerta o bicho da caverna pisando no chão lá em cima); morcego no ar pega com folga
      if (Math.abs(d.pelvis[2] - (p.z + 40)) > 240) continue;
      const ax = d.pelvis[0], ay = d.pelvis[1], bx = d.mouth[0], by = d.mouth[1];
      const t = Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
      const cx = ax + (bx - ax) * t, cy = ay + (by - ay) * t, dd = Math.hypot(cx - p.x, cy - p.y);
      if (dd < (d.bodyR || 40) + w.alcance && ((cx - p.x) * fx + (cy - p.y) * fy) / (dd || 1) > 0.1) {
        const n = new THREE.Vector3(p.x - cx, 0, p.y - cy).normalize(), r = (d.bodyR || 40) * 0.75;
        this.impactos.solta('carne', new THREE.Vector3(cx + n.x * r, Math.min(p.z + 62, d.pelvis[2] + 6), cy + n.z * r), n, new THREE.Vector3(-n.z, 0, n.x), 9, 0.7);
        if (p.attack && !hitAnimal) { p.attack.bateu = 'carne'; p.attack.para = 0.05; this.aoBater?.('carne'); }
        this.hitAnimal(d, w.dano, cx, cy, p.z + 120);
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
    if (p.attack) { p.attack.bateu = 'duro'; p.attack.para = 0.06; }
    this.aoBater?.('madeira');
    const T = ARVORES[best.sp];
    const hp = (this.treeHp.has(best.id) ? this.treeHp.get(best.id) : T.hp) - w.arvore;
    this.treeHp.set(best.id, hp);
    if (hp <= 0) {
      this.fell(best, p);
      this.inv.madeira += T.madeira;
      this.say(`${T.nome}: derrubada! +${T.madeira} madeira`, best.x, best.y, (best.z || 0) + 140, '#c9a46a');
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
    p.attack.bateu = 'duro'; p.attack.para = 0.06;
    this.aoBater?.('pedra');
    return true;
  }

  hitAnimal(d, dano, x, y, z) {
    const wasCalm = !d.sp.aggressive && !(d.angry > 0);
    const morreu = d.damage(dano);
    if (morreu) {
      const carne = d.sp.carne || 4;
      this.inv.carne += carne;
      this.say(`${d.sp.nome} abatido! +${carne} carne`, x, y, z, '#9fd16b');
    } else this.say(wasCalm ? `-${dano} — ${d.sp.nome} ficou furioso!` : `-${dano}`, x, y, z, '#e2553d');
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
    this.falling.push({ group, meshes, t: 0, pivot: new THREE.Vector3(q.x, q.z || 0, q.y), axis: new THREE.Vector3(dy / l, 0, -dx / l) });
  }

  // flecha sai do peito na direção da câmera, com gravidade
  shoot(player, camera) {
    if (this.cooldown > 0) return false;
    if (this.inv.flechas <= 0) { this.say('Sem flechas', player.x, player.y, player.z + 100); this.cooldown = 0.5; return false; }
    this.inv.flechas--;
    this.cooldown = 0.55;
    const dir = camera.getWorldDirection(new THREE.Vector3());
    dir.y += 0.04;
    dir.normalize();
    const g = new THREE.Group();
    g.add(new THREE.Mesh(this.arrowGeo.shaft, this.arrowMat.shaft), new THREE.Mesh(this.arrowGeo.tip, this.arrowMat.tip));
    const pos = new THREE.Vector3(player.x, player.z + 62, player.y).addScaledVector(dir, 30);
    g.position.copy(pos);
    this.scene.add(g);
    this.arrows.push({ g, pos, vel: dir.multiplyScalar(1700), life: 6, stuck: false });
    player.angle = Math.atan2(dir.z, dir.x);
    return true;
  }

  /** Solta a lança da mão. malha: o objeto que estava na mão, na pose do quadro. */
  arremessa(player, camera, malha) {
    if (this.inv.lancas <= 0) return;
    this.inv.lancas--;
    malha.updateWorldMatrix(true, false);
    const g = malha.clone(); g.visible = true;
    malha.matrixWorld.decompose(g.position, g.quaternion, g.scale);
    // mira: o ponto sob o centro da tela, a uma distância de arremesso
    const d = camera.getWorldDirection(new THREE.Vector3()), longe = camera.position.clone().addScaledVector(d, 1100), v = longe.sub(g.position).normalize();
    v.y += 0.09;
    this.scene.add(g);
    this.lancas.push({ g, vel: v.normalize().multiplyScalar(1050), presa: false, de: g.quaternion.clone(), t: 0 });
  }

  /** Lanças no ar e cravadas; perto de uma cravada, o jogador a recolhe. */
  moveLancas(dt, player) {
    const PONTA = 1.36 * 48, Y = _v.set(0, 1, 0).clone();
    for (const l of this.lancas) {
      l.t += dt;
      if (l.presa) {
        if (l.bicho) { // presa no bicho: acompanha até ele andar um pouco, depois cai
          if (!l.bicho.pelvis || l.t > 1.6 || l.bicho.dead) { l.bicho = null; l.presa = false; l.solta = true; l.vel.set(0, 0, 0); } else { l.g.position.x += l.bicho.pelvis[0] - l.b[0]; l.g.position.y += l.bicho.pelvis[2] - l.b[2]; l.g.position.z += l.bicho.pelvis[1] - l.b[1]; l.b = l.bicho.pelvis.slice(); }
          continue;
        }
        l.treme = (l.treme || 0) * Math.exp(-dt * 5);
        l.g.quaternion.copy(l.fixa).multiply(_q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.sin(l.t * 62) * l.treme));
        if (l.t > 0.7 && Math.hypot(player.x - l.g.position.x, player.y - l.g.position.z) < 62 && Math.abs(player.z - l.g.position.y) < 160) { l.fim = true; this.scene.remove(l.g); this.inv.lancas++; this.say('+1 lança', player.x, player.y, player.z + 100, '#d8c9a0'); }
        continue;
      }
      l.vel.y -= 560 * dt;
      const dir = l.vel.clone().normalize(), passo = l.vel.length() * dt, ponta = l.g.position.clone().addScaledVector(dir, PONTA);
      if (l.solta) { // caiu do bicho: deita no chão
        l.g.position.addScaledVector(l.vel, dt);
        const h = this.world.groundZ(l.g.position.x, l.g.position.z) + 1.5;
        const chao = new THREE.Vector3(0, 1, 0).applyQuaternion(l.g.quaternion).setY(0).normalize();
        l.g.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(Y, chao), 1 - Math.exp(-dt * 9));
        if (l.g.position.y < h) { l.g.position.y = h; l.presa = true; l.t = 0; l.fixa = new THREE.Quaternion().setFromUnitVectors(Y, chao); }
        continue;
      }
      l.g.quaternion.copy(l.de).slerp(_q.setFromUnitVectors(Y, dir), Math.min(1, l.t / 0.09));
      const crava = (tipo, ponto, normal, fundo) => {
        l.g.quaternion.setFromUnitVectors(Y, dir); l.g.position.copy(ponto).addScaledVector(dir, fundo - PONTA);
        l.presa = true; l.t = 0; l.treme = 0.05; l.fixa = l.g.quaternion.clone();
        this.impactos.solta(tipo, ponto, normal, dir, 10, 0.8); this.aoBater?.(tipo, ponto);
      };
      // bicho
      let bateu = false;
      const ate = ponta.clone().addScaledVector(dir, passo);
      for (const d of this.dinos.list) if (!d.dead && d.pelvis && d.mouth && segDist(ponta, ate, d)) { crava('carne', ate, dir.clone().negate(), 12); l.bicho = d; l.b = d.pelvis.slice(); this.hitAnimal(d, 55, ate.x, ate.z, ate.y + 40); bateu = true; break; }
      if (bateu) continue;
      // árvore: cilindro primeiro, malha depois
      for (const q of this.world.streamer.propsNear(ate.x, ate.z, 200)) {
        if (q.kind !== 'tree' || this.world.cut.has(q.id)) continue;
        const dx = q.x - ponta.x, dz = q.y - ponta.z, h = Math.hypot(dir.x, dir.z) || 1, t = (dx * dir.x + dz * dir.z) / h, lado = Math.abs(dx * dir.z - dz * dir.x) / h, r = (q.collider || 24) * 0.8;
        if (lado > r || t < 0 || t - Math.sqrt(r * r - lado * lado) > passo * h) continue;
        crava('madeira', ponta.clone().addScaledVector(dir, Math.max(0, t - Math.sqrt(r * r - lado * lado)) / h), dir.clone().negate(), 7); bateu = true; break;
      }
      if (bateu) continue;
      const h = this.world.groundZ(ate.x, ate.z);
      if (ate.y < h) { crava('terra', new THREE.Vector3(ate.x, h, ate.z), new THREE.Vector3(0, 1, 0), 16); continue; }
      l.g.position.addScaledVector(l.vel, dt);
      if (l.t > 8) { l.fim = true; this.scene.remove(l.g); this.inv.lancas++; }
    }
    this.lancas = this.lancas.filter((l) => !l.fim);
  }

  update(dt, player) {
    if (player && player.attack && player.attack.arma && player.attack.arma !== this.inv.id) player.attack = null; // trocou de arma no meio do golpe: ele para ali
    this.cooldown -= dt;
    this.relogio += dt;
    this.impactos.update(dt);
    if (player) this.moveLancas(dt, player);
    // árvores caindo: acelera como de verdade, bate no chão, afunda e some
    for (const f of this.falling) {
      f.t += dt;
      const k = Math.min(1, f.t / 1.7);
      const ang = (Math.PI / 2 - 0.12) * k * k * k;
      const sink = f.t > 3.2 ? (f.t - 3.2) * 60 : 0;
      _q.setFromAxisAngle(f.axis, ang);
      _m.makeTranslation(f.pivot.x, f.pivot.y - sink, f.pivot.z).multiply(_t.makeRotationFromQuaternion(_q)).multiply(new THREE.Matrix4().makeTranslation(-f.pivot.x, -f.pivot.y, -f.pivot.z));
      for (const mesh of f.meshes) mesh.matrix.multiplyMatrices(_m, mesh.userData.base);
      if (f.t > 5) { this.scene.remove(f.group); f.done = true; }
    }
    this.falling = this.falling.filter((f) => !f.done);
    // flechas
    for (const a of this.arrows) {
      a.life -= dt;
      if (a.life <= 0) { this.scene.remove(a.g); a.done = true; continue; }
      if (a.stuck) continue;
      a.vel.y -= 500 * dt;
      const from = a.pos.clone();
      a.pos.addScaledVector(a.vel, dt);
      a.g.position.copy(a.pos);
      a.g.quaternion.setFromUnitVectors(_v.set(1, 0, 0), a.vel.clone().normalize());
      // acertou um animal? (segmento do quadril até a boca, em 3D aproximado)
      for (const d of this.dinos.list) {
        if (d.dead || !d.pelvis || !d.mouth) continue;
        const hit = segDist(from, a.pos, d);
        if (hit) {
          this.hitAnimal(d, WEAPONS.arco.dano, a.pos.x, a.pos.z, a.pos.y + 40);
          this.scene.remove(a.g);
          a.done = true;
          break;
        }
      }
      if (a.done) continue;
      // chão: a flecha crava e fica um tempo
      if (a.pos.y < this.world.groundZ(a.pos.x, a.pos.z)) { a.stuck = true; a.life = Math.min(a.life, 8); }
    }
    this.arrows = this.arrows.filter((a) => !a.done);
  }
}

// a flecha (de "from" até "to", coordenadas three) passou perto do corpo do animal?
function segDist(from, to, d) {
  const r = (d.bodyR || 30) + 10;
  for (let s = 0; s <= 4; s++) {
    const x = from.x + (to.x - from.x) * (s / 4), y = from.z + (to.z - from.z) * (s / 4), z = from.y + (to.y - from.y) * (s / 4);
    const ax = d.pelvis[0], ay = d.pelvis[1], bx = d.mouth[0], by = d.mouth[1];
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
    const cx = ax + (bx - ax) * t, cy = ay + (by - ay) * t, cz = d.pelvis[2] + (d.mouth[2] - d.pelvis[2]) * t;
    if (Math.hypot(x - cx, y - cy) < r && Math.abs(z - cz) < r * 1.6) return true;
  }
  return false;
}
