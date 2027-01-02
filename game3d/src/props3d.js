import { kitPedras } from './pedras.js';
import { ouricos } from './comidas.js';
import * as THREE from 'three';
import { deckHeight } from './physics3d.js';
import { swaying } from './wind.js';
import { planta, M, RIGIDOS, foto, ateOnde } from './flora.js';
import { trocavel } from './vista.js';
import { catados } from './catados.js';

// Objetos do mundo. Um InstancedMesh por peça para o mundo inteiro (PropPool); a cada
// movimento da câmera só as instâncias visíveis, na distância certa, vão para a GPU.
// Unidades do jogo; three: y para cima, z = y do jogo (sul).

// Modelos do Raphael (Tripo) por categoria. Altura alvo em unidades do jogo (jogador ≈ 85).
const MODEL_SETS = {
  build: ['bancada', 'ponte', 'portao', 'sela'],
  deco: ['toco_raizes', 'ouricos_castanha', 'tronco_musgo', 'arco_raiz', 'cogumelos', 'galho_cogumelo', 'toco_a'],
  // kit de relevo: fica nas encostas íngremes e no alto dos morros
  cliff: ['penhasco_raizes', 'falesia', 'blocos_musgo'],
};
// largura / altura de cada peça do relevo (para saber a área que ela ocupa no chão)
const MEIO_COMP = { tronco_a: 144, tronco_b: 175, matacao: 69, pedra_a: 53, pedra_b: 48, pedra_c: 51 }; // meio comprimento no tamanho 1
const CLIFF_FOOT = { penhasco_raizes: 0.65, falesia: 0.75, blocos_musgo: 1.6 };
const TARGET_H = {
  arvore_redonda: 540, arvore_raizes: 500, muda_folha: 150, muda_fina: 140, moita: 70, moita_folhas: 78, samambaia: 85,
  samambaia_fruto: 80, moita_flores: 55, cogumelos: 34, galho_cogumelo: 46, pedra_capim: 62, pedra_achatada: 45,
  pedra_musgo: 60, pedras_grupo: 50, menir: 140, pedra_musgo2: 65, tronco_caido: 62, tronco_musgo: 56, tronco: 46,
  toco_raizes: 58, toco_cortado: 46, toco_a: 40, toco_b: 44, arco_raiz: 85, ouricos_castanha: 26,
  bancada: 82, ponte: 105, portao: 230, sela: 58,
  penhasco_raizes: 300, falesia: 340, blocos_musgo: 120,
};
const FAR = { big: 3400, mid: 2000, small: 1100 };
const FOTO_LONGE = 2200; // até onde se vê a foto das plantas do chão (as árvores vão até o fim do mapa carregado)
const LARGA = 0.15; // andando, a troca de detalhe ocupa os últimos 15% da distância; parado ela fecha e cada árvore fica inteira
const LOD_NEAR = 700; // além disso usa a versão de baixo detalhe
const SIZE = (name) => (TARGET_H[name] || 0) >= 130 ? 'big' : (TARGET_H[name] || 0) >= 58 ? 'mid' : 'small';
// objetos que colidem pela forma real da malha (física), e não por um círculo
const MESH_PHYS = new Set(['bancada', 'portao', 'sela', 'tronco_caido', 'tronco_musgo', 'tronco', 'toco_raizes', 'toco_cortado', 'toco_a', 'toco_b', 'arco_raiz',
  'pedra_capim', 'pedra_achatada', 'pedra_musgo', 'pedras_grupo', 'menir', 'pedra_musgo2', 'penhasco_raizes', 'falesia', 'blocos_musgo']);

function hash2(i, j, s) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Lista de objetos de um chunk (só dados; quem desenha é o PropPool).
// lod 2 = chunk distante: só as árvores.
export function buildProps(world, ci, cj, lod = 0) {
  const field = world.field, p = field.p, list = [], soDossel = lod >= 2;
  planta(world, ci, cj, soDossel, list);
  if (!soDossel) catados(world, ci, cj, list);
  const T = 64, B = 16, seed = p.seed | 0;
  // relevo: penhascos e falésias nas encostas de pedra. Grade larga com sorteio, para formar
  // maciços e não muros. Barranco de rio é terra (laterita): não leva pedra.
  if (!soDossel) for (let y = 0; y < B; y += 4)
    for (let x = 0; x < B; x += 4) {
      const i = ci * B + x, j = cj * B + y;
      const px = (i + 0.5 + hash2(i, j, seed + 601) * 3) * T, py = (j + 0.5 + hash2(i, j, seed + 607) * 3) * T;
      const h = field.H(px, py);
      if (h < 8) continue;
      const serra = field.amz.at(px, py).serra, s = field.slope(px, py);
      if (serra < 0.2) continue;
      const steep = s > 0.55, high = h > field.rockH * 0.9;
      const chance = steep ? (p.cliffs ?? 0.5) : high ? (p.cliffs ?? 0.5) * 0.25 : 0;
      if (hash2(i, j, seed + 613) >= chance) continue;
      const r = hash2(i, j, seed + 617);
      const variant = steep && s > 0.9 ? (r < 0.5 ? 0 : 1) : 2;
      const name = MODEL_SETS.cliff[variant];
      const size = 0.8 + hash2(i, j, seed + 619) * 0.5;
      const foot = (TARGET_H[name] * CLIFF_FOOT[name] * size) / 2;
      // assenta pelo ponto mais baixo da área: na encosta o lado de cima fica enterrado
      let zMin = h;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        zMin = Math.min(zMin, field.H(px + Math.cos(a) * foot * 0.75, py + Math.sin(a) * foot * 0.75));
      }
      list.push({ id: i + ',' + j + 'c', kind: 'cliff', x: px, y: py, zBase: zMin - TARGET_H[name] * size * 0.04, variant, size, foot });
    }
  // tronco e pedra ocupam bem mais que o centro: sem isto um tronco caído atravessava a ponte
  const meio = (q) => (MEIO_COMP[q.sp] || 0) * (q.s || 1);
  // e a chegada da ponte: árvore, pedra ou tronco logo na saída empurrava o jogador para fora dela
  const naChegada = (q) => { const r = q.collider || q.foot || meio(q); return r > 0 && world.bridges.near(q.x, q.y).some((b) => { const dx = q.x - b.x, dy = q.y - b.y; return Math.abs(dx * b.dx + dy * b.dy) < b.length / 2 + 120 + r && Math.abs(-dx * b.dy + dy * b.dx) < 24 + r; }); };
  // clareiras especiais (cachoeira, boca da caverna) e cabeceiras de ponte ficam livres
  const keep = list.filter((q) => !world.inClearZone(q.x, q.y, q) && (soDossel || world.bridges.distToDeck(q.x, q.y) > world.bridges.halfWidth + (q.collider || q.foot || meio(q)) + 8) && !naChegada(q));
  // cipó pende da árvore: sem ela (clareira, vista da cachoeira) ficaria pendurado no céu
  const ficou = new Set(keep.map((q) => q.id));
  for (let i = keep.length - 1; i >= 0; i--) if (keep[i].arv && !ficou.has(keep[i].arv)) keep.splice(i, 1);
  for (const q of keep) {
    q.z ??= q.zBase ?? field.H(q.x, q.y);
    q.picked = world.picked.has(q.id);
  }
  // mirantes: pedra e plantas de lugar marcado entram no pedaço do mapa em que estão (mirante.js)
  for (const q of world.fixos || []) if (Math.floor(q.x / (T * B)) === ci && Math.floor(q.y / (T * B)) === cj && (!soDossel || q.kind !== 'planta')) { q.picked = world.picked.has(q.id); keep.push(q); }
  return { group: new THREE.Group(), list: keep, dispose() {} };
}

/** A madeira da ponte veio laranja de brinquedo; anos de chuva e sombra a deixam cinza-parda. Mexe na própria imagem: nenhum programa novo. */
function envelhece(tex) {
  const im = tex.image; if (!im?.width || typeof document === 'undefined') return;
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d');
  x.filter = 'saturate(0.42) brightness(0.66) contrast(1.12)'; x.drawImage(im, 0, 0); x.filter = 'none';
  x.globalCompositeOperation = 'multiply'; x.fillStyle = '#dfe2cf'; x.fillRect(0, 0, c.width, c.height);
  tex.image = c; tex.needsUpdate = true;
}

export class PropPool {
  constructor(scene) {
    this.scene = scene;
    this.entries = new Map();
    this.models = null;
    this.flora = {}; // malhas da flora que entram na física (pedras, troncos)
    this.especies = null;
    this.ensaio = this.ensaiados = 0; // só na abertura: 1 = cria a malha de toda peça · 2 = desenha
    this.dirty = true; // refaz já (algo foi colhido, cortado, trocado)
    this.velho = false; // refaz aos poucos (entrou ou saiu um pedaço do mapa); até lá vale a lista anterior
    this.obra = null;
    this.detalhe = 1; // qualidade automática: encurta a distância do detalhe máximo
    this.faixa = LARGA; this.move = 0;
    this.view = { x: 1e9, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 0 };
    this.frustum = new THREE.Frustum();
  }

  define(name, { geo, mat, cast = false, far = FAR.big, receive = true, near = 0, sombra = null }) {
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    trocavel(mat);
    this.entries.set(name, { name, geo, mat, sombra, cast, far, near, receive, mesh: null, cap: 0, n: 0, src: new Float32Array(0), pos: new Float32Array(0), sphere: geo.boundingSphere });
  }

  setModels(models) {
    for (const m of [models.ponte, models.ponte?.lod]) if (m?.material.map) envelhece(m.material.map);
    Object.assign(models, kitPedras(), { ouricos_castanha: ouricos() }); // penhascos, falésias e blocos feitos por código no lugar do kit de desenho
    this.models = models;
    for (const [name, m] of Object.entries(models)) {
      if (name.startsWith('boca_')) continue; // boca da caverna (cave.js)
      m.scale = (TARGET_H[name] || 60) / Math.max(0.001, m.size.y);
      // pedras, troncos, tocos e construções ficam firmes; moitas balançam
      const sway = !MESH_PHYS.has(name) && name !== 'ponte' && name !== 'ouricos_castanha', far = FAR[SIZE(name)];
      const cast = SIZE(name) !== 'small' && !name.startsWith('moita') && !name.startsWith('samambaia');
      this.define('m:' + name, { geo: m.geometry, mat: sway ? swaying(m.material) : m.material, cast, far: m.lod ? LOD_NEAR : far });
      if (m.lod) this.define('m:' + name + '@lod', { geo: m.lod.geometry, mat: sway ? swaying(m.lod.material) : m.lod.material, near: LOD_NEAR, far });
    }
    this.dirty = true;
  }

  // peças (tipo de render + matriz) de um objeto; ficam guardadas nele
  partsOf(p, out) {
    if (!p.parts) this.compoe(p);
    for (const q of p.parts) out.push(q);
  }

  compoe(p) {
    const out = [];
    p.falta = false;
    if (p.kind === 'catar' || (p.picked && p.kind === 'deco')) { p.parts = p.picked ? out : [['o:' + p.sp, p.m], ['o:' + p.sp + '@lod', p.m]]; return; } // catado do chão: coleta.js
    const E = this.especies;
    if (p.kind === 'tree' || p.kind === 'planta') {
      const e = E && (E[p.forma] || E[p.sp] || E[p.sp.replace(/2$/, '')]);
      if (!e) { p.falta = true; p.parts = out; return; }
      const corte = p.picked ? 0.38 : 1; // colhida, fica a touceira baixa até rebrotar
      const m = compose(p.x, p.z, p.y, p.rot, M * p.s * Math.sqrt(corte), M * (p.alto || p.s) * corte, p.inc);
      for (const n of e.pecas) out.push([n, m]);
      this.enfeita?.(p, m, out); // galho seco (galho-seco.js)
      const f = foto(p.sp);
      if (f) {
        const [w, h, t, n] = f, k = new THREE.Matrix4();
        k.elements[0] = w * M * p.s; k.elements[1] = h * M * p.s * corte; k.elements[2] = t + (n > 1 && p.rot * 10 % 2 > 1 ? 1 : 0);
        k.elements[4] = (p.luz ?? (p.kind === 'tree' ? 1 : 0.85)) * (p.sp.startsWith('taja') ? 0.7 : 1);
        k.elements[12] = p.x; k.elements[13] = p.z - (p.kind === 'tree' ? 0 : p.sp.startsWith('capim') ? 0.3 : 0.08) * h * M * p.s; k.elements[14] = p.y; // a foto tem o pé reto: ele fica debaixo da terra
        out.push(['longe', k, (h * M * p.s) / 2, Math.max(w, h) * M * p.s * 0.6, ateOnde(p.forma || p.sp), p.kind === 'tree']);
      }
      if (RIGIDOS.has(p.sp) && this.flora[p.sp]) p.phys = { name: 'f:' + p.sp, model: this.flora[p.sp], m, reach: Math.max(this.flora[p.sp].size.x, this.flora[p.sp].size.z) * M * p.s };
      p.parts = out;
      return;
    }
    const h = Math.sin(p.x * 0.13 + p.y * 0.07) * 0.5 + 0.5;
    const rot = p.rot ?? h * Math.PI * 2;
    const push = (entry, sc) => { const m = compose(p.x, p.z - 3, p.y, rot, sc, sc); out.push([entry, m]); if (this.entries.has(entry + '@lod')) out.push([entry + '@lod', m]); return m; };
    if (p.kind === 'bridge') {
      // ponte esticada até as margens e girada na direção da travessia
      const m = this.models && this.models.ponte;
      p.parts = out;
      if (!m) { p.falta = true; return; }
      const b = p.bridge, sc = b.length / m.size.x, ang = Math.atan2(-b.dy, b.dx);
      // o tabuleiro (medido no próprio modelo) fica exatamente na altura das margens
      if (m.deck === undefined) m.deck = deckHeight(m) + m.geometry.boundingBox.min.y;
      const mat = compose(b.x, b.deckZ - m.deck * sc, b.y, ang, sc, sc);
      out.push(['m:ponte', mat]);
      if (this.entries.has('m:ponte@lod')) out.push(['m:ponte@lod', mat]);
      p.phys = { name: 'ponte', m: mat.clone(), reach: b.length / 2 };
      return;
    }
    // camu-camu com fruto; colhido, fica só a folhagem até rebrotar
    if (p.kind === 'bush') {
      const e = E && E[p.picked ? 'colhido' : 'camu'];
      p.parts = out;
      if (!e) { p.falta = true; return; }
      const m = compose(p.x, p.z - 2, p.y, rot, M * (0.9 + h * 0.35), M * (0.9 + h * 0.35));
      for (const n of e.pecas) out.push([n, m]);
      return;
    }
    const names = MODEL_SETS[p.kind];
    const name = names[p.variant % names.length], m = this.models && this.models[name];
    const v = (0.85 + h * 0.3) * (p.kind === 'cliff' ? p.size : 1);
    if (m) {
      const mt = push('m:' + name, m.scale * v);
      if (MESH_PHYS.has(name)) {
        // colisão pela malha: guarda a matriz do objeto e desliga o círculo
        if (!p.phys) p.phys = { name, m: mt.clone(), reach: Math.max(m.size.x, m.size.z) * m.scale * v };
        p.collider = 0;
      }
    } else {
      p.falta = true; // o modelo ainda está chegando
    }
    p.parts = out;
  }

  // junta as matrizes de tudo o que está carregado (só quando algo muda)
  rebuild(allProps, cx, cy) {
    this.center = [cx, cy];
    this.obra = null;
    for (const _ of this.junta(allProps));
    this.dirty = this.velho = false;
  }

  // a mesma coisa em fatias: a lista nova só entra quando está inteira
  avanca(ms) {
    const t0 = performance.now();
    while (this.obra && performance.now() - t0 < ms) if (this.obra.next().done) this.obra = null;
  }

  *junta(allProps) {
    const v = new THREE.Vector3(), nova = new Map();
    let k = 0;
    for (const p of allProps) {
      if (++k % 40 === 0) yield;
      if (!p.parts || p.falta || p.eraColhido !== p.picked) { p.eraColhido = p.picked; this.compoe(p); }
      for (const q of p.parts) {
        const peca = this.entries.get(q[0]);
        if (!peca) continue;
        let e = nova.get(peca);
        if (!e) nova.set(peca, (e = { n: 0, src: peca.src2 || new Float32Array(0), pos: peca.pos2 || new Float32Array(0), sphere: peca.sphere, near: peca.near, far: peca.far }));
        const o = e.n++;
        if (e.n * 16 > e.src.length) {
          const g = (a, k) => { const b = new Float32Array(Math.max(64 * k, a.length * 2)); b.set(a); return b; };
          e.src = g(e.src, 16);
          e.pos = g(e.pos, 6);
        }
        const m = q[1].elements;
        e.src.set(m, o * 16);
        // esfera de recorte + faixa de distância
        let r, near = e.near;
        if (q[0] === 'longe') { v.set(m[12], m[13] + q[2], m[14]); r = q[3]; near = q[4]; }
        else { v.copy(e.sphere.center).applyMatrix4(q[1]); r = e.sphere.radius * Math.hypot(m[0], m[1], m[2]); }
        e.pos.set([v.x, v.y, v.z, r + 40, near, q[0] === 'longe' && !q[5] ? FOTO_LONGE : e.far], o * 6);
      }
    }
    // troca tudo de uma vez; as listas antigas ficam guardadas para a próxima
    for (const e of this.entries.values()) {
      const x = nova.get(e);
      if (!x) { e.n = 0; continue; }
      e.src2 = e.src; e.pos2 = e.pos;
      e.src = x.src; e.pos = x.pos; e.n = x.n;
    }
    this.view.x = 1e9; // refaz o recorte
  }

  // recorte pela câmera: copia para a GPU só o que aparece (e o que faz sombra por perto)
  cull(camera, dt = 0.016) {
    const V = this.view, c = camera.position, q = camera.quaternion;
    const an = this.camAntes ||= c.clone(); this.move = c.distanceTo(an) > 30 * dt ? 0.25 : this.move - dt; an.copy(c);
    const quer = this.move > 0 ? LARGA : 0.002, fx = this.faixa; this.faixa += Math.max(-dt * 0.4, Math.min(dt * 0.4, quer - fx));
    const FAIXA = 1 - this.faixa;
    if (fx === this.faixa && !this.ensaio && Math.abs(c.x - V.x) + Math.abs(c.y - V.y) + Math.abs(c.z - V.z) < 6 && Math.abs(q.x * V.qx + q.y * V.qy + q.z * V.qz + q.w * V.qw) > 0.99996 && V.k === this.detalhe) return;
    Object.assign(V, { x: c.x, y: c.y, z: c.z, qx: q.x, qy: q.y, qz: q.z, qw: q.w, k: this.detalhe });
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(_m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const pl = this.frustum.planes, k = this.detalhe;
    if (this.ensaio === 2) this.ensaiados++;
    for (const e of this.entries.values()) {
      if (!e.n && !e.mesh && !this.ensaio) continue;
      if (e.n > e.cap) this.grow(e, Math.max(32, Math.ceil(e.n * 1.4)));
      else if (!e.mesh) this.grow(e, 32);
      const P = e.pos, S = e.src, D = e.mesh.instanceMatrix.array, A = e.troca.array;
      let out = 0;
      _so.length = 0;
      for (let i = 0, o = 0; i < e.n; i++, o += 6) {
        const dx = S[i * 16 + 12] - c.x, dz = S[i * 16 + 14] - c.z, d2 = dx * dx + dz * dz;
        // as duas versões medem a distância do mesmo ponto (o pé): o que uma perde, a outra ganha
        const near = P[o + 4] * k, far = P[o + 5] * (P[o + 5] > 1800 ? 1 : k);
        if (d2 >= far * far || d2 < near * near * FAIXA * FAIXA) continue;
        {
          const x = P[o], y = P[o + 1], z = P[o + 2], r = -P[o + 3];
          let dentro = true;
          for (let j = 0; j < 6; j++) { const n = pl[j].normal; if (n.x * x + n.y * y + n.z * z + pl[j].constant < r) { dentro = false; break; } }
          if (!dentro) { if (e.cast && d2 < 810000) _so.push(i); continue; }
        }
        const a = i * 16, b = out * 16;
        for (let j = 0; j < 16; j++) D[b + j] = S[a + j];
        A[out] = 0;
        if (d2 > far * far * FAIXA * FAIXA) A[out] = (Math.sqrt(d2) / far - FAIXA) / (1 - FAIXA);
        else if (d2 < near * near) A[out] = -Math.max(0.001, (Math.sqrt(d2) / near - FAIXA) / (1 - FAIXA));
        out++;
      }
      // ensaio da abertura: um grão de cada peça que não está à vista, para a placa receber já a malha, o material e a sombra
      if (this.ensaio === 2 && !out && !_so.length) { D.set(GRAO, 0); D[12] = c.x; D[13] = c.y - 60; D[14] = c.z; A[0] = 0; out = 1; }
      // fora da vista mas perto: vai no fim da lista, e só o mapa de sombra desenha
      const vistas = out;
      for (const i of _so) { A[out] = 0; D.set(S.subarray(i * 16, i * 16 + 16), out * 16); out++; }
      e.mesh.count = e.mesh.userData.vistas = vistas;
      e.mesh.userData.todas = out;
      e.mesh.visible = out > 0;
      if (out) {
        e.mesh.instanceMatrix.clearUpdateRanges();
        e.mesh.instanceMatrix.addUpdateRange(0, out * 16);
        e.mesh.instanceMatrix.needsUpdate = true;
        e.troca.clearUpdateRanges();
        e.troca.addUpdateRange(0, out);
        e.troca.needsUpdate = true;
      }
    }
  }

  grow(e, cap) {
    if (e.mesh) { this.scene.remove(e.mesh); e.mesh.dispose(); }
    // geometria própria desta peça, com os mesmos vértices: a troca de detalhe é por instância
    const g = new THREE.BufferGeometry();
    for (const k in e.geo.attributes) g.setAttribute(k, e.geo.attributes[k]);
    g.setIndex(e.geo.index);
    g.boundingSphere = e.geo.boundingSphere;
    e.troca = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aTroca', e.troca);
    e.mesh = new THREE.InstancedMesh(g, e.mat, cap);
    e.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    e.mesh.frustumCulled = false; // o recorte é por instância (cull)
    e.mesh.matrixAutoUpdate = false; // parada na origem
    e.mesh.castShadow = e.cast;
    e.mesh.receiveShadow = e.receive;
    e.mesh.name = e.name;
    if (e.sombra) e.mesh.customDepthMaterial = e.sombra;
    if (e.cast) { e.mesh.onBeforeShadow = comSombra; e.mesh.onAfterShadow = semSombra; }
    this.scene.add(e.mesh);
    e.cap = cap;
  }
}

const _so = [], GRAO = new THREE.Matrix4().makeScale(1e-5, 1e-5, 1e-5).elements;
function comSombra() { this.count = this.userData.todas; }
function semSombra() { this.count = this.userData.vistas; }
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _frente = new THREE.Vector3(0, 0, 1), _q2 = new THREE.Quaternion(), _m4 = new THREE.Matrix4();
function compose(x, y, z, rot, sc, sy, inc = 0) {
  _q.setFromAxisAngle(_up, rot);
  if (inc) _q.multiply(_q2.setFromAxisAngle(_frente, inc)); // deitado na inclinação do chão
  return new THREE.Matrix4().compose(_v.set(x, y, z), _q, _s.set(sc, sy, sc));
}
