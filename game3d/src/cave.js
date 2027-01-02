import { VISTA } from './vista.js';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { bocaPedra, rochaViva } from './pedras.js';
import { material } from './flora.js';
import { Gruta, sm, sorte, ruido } from './gruta.js';
import { LUZ, facho, ligaVolume, rochaGruta } from './rochagruta.js';
import { Minerios, escolheVeios, veioEm } from './minerio.js';
import { corte, terrainHole, terrainHoleB } from './terrain3d.js';
import { CHEIA } from './nivel.js';

// Caverna "híbrida": a boca (pedras.js) fica no chão; o terreno ganha um buraco embaixo dela e um túnel desce por baixo
// do morro até um salão com galerias (forma em gruta.js, minérios em minerio.js). Sem tela de carregamento: entra andando.
// Dentro, a física e a câmera usam a malha da caverna (o terreno lá em cima vira teto), a luz do sol some e uma tocha ilumina.
// Coordenadas do jogo: x leste, y sul, z cima; three = (x, z, y).

function hash(x, y) {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

const uBoca = VISTA.uBoca; // posição da boca e para onde ela olha
// arenito: bege, ocre, rosado e a faixa escura de ferro; e a areia do piso (linear)
const TONS = [[0.56, 0.43, 0.29], [0.50, 0.34, 0.20], [0.47, 0.30, 0.215], [0.60, 0.49, 0.36], [0.30, 0.18, 0.12], [0.53, 0.40, 0.27]], AREIA = [0.36, 0.265, 0.17];
const FUNDO = new THREE.Color('#2b2620');

export class Cave {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.ready = false;
    this.size = 600; // largura da boca no jogo (o arco tem ~200 de vão)
  }

  // ponto plano em terra, perto do início, com o morro subindo atrás (o túnel fica enterrado)
  find(sx, sy) {
    this.world.field.alto = null; // procura no relevo de origem, sem o terraço da caverna de antes
    const f = this.world.field;
    let best = null;
    for (let r = 500; r <= 2600; r += 150)
      for (let a = 0; a < Math.PI * 2; a += 0.2) {
        const x = sx + Math.cos(a) * r, y = sy + Math.sin(a) * r, h = f.H(x, y);
        if (h < 12 || f.slope(x, y) > 0.35 || this.world.inClearZone(x, y)) continue;
        // a boca olha para o jogador; o morro (para dentro) precisa ser mais alto
        const ix = -Math.cos(a), iy = -Math.sin(a); // de frente para o início
        const back = [500, 800, 1100].map((d) => f.H(x - ix * d, y - iy * d));
        const rise = Math.min(...back) - h;
        if (rise < -40) continue;
        // chegada seca: nada de rio na frente da boca
        if ([150, 300, 450, 600].some((d) => f.H(x + ix * d, y + iy * d) < 5)) continue;
        const score = rise - r * 0.05;
        if (!best || score > best.score) best = { score, x, y, h, front: [ix, iy] };
      }
    return best;
  }

  /** De onde a onde a entrada rasga o chão. */
  trecho({ x, y, front: [fx, fy] }) { const p = (d) => [x + fx * d, y + fy * d], [ax, ay] = p(this.size * 0.28), [bx, by] = p(-this.size * 0.4); return { ax, ay, bx, by }; }

  build(site, models) {
    const f = this.world.field, S = this.size;
    this.site = site;
    // a boca é uma descida para baixo do nível do rio: fica num terraço que a cheia não alcança
    f.alto = null; const antes = f.H(site.x, site.y), x0 = site.x + site.front[0] * this.size * 0.34, y0 = site.y + site.front[1] * this.size * 0.34, piso0 = Math.min(antes, f.H(x0, y0));
    f.alto = { ...this.trecho(site), r: 175, some: 430, h: CHEIA + 13 };
    site.h = f.H(site.x, site.y);
    const [fx, fy] = site.front, inx = -fx, iny = -fy;
    const mx = site.x, my = site.y, h0 = site.h;
    // ---- caminho do túnel: entra pela boca descendo forte, faz curva e chega ao salão ----
    const path = [];
    const R = 105; // raio do túnel
    const HR0 = 560; // raio do salão (o mesmo de baixo)
    // começa já dentro do arco (a ponta não sai para fora da boca)
    let x = mx + fx * S * 0.34, y = my + fy * S * 0.34, dir = Math.atan2(iny, inx);
    // o piso do túnel começa na altura do chão em frente ao arco (o terreno pode descer ali)
    let floor = Math.min(h0, f.H(x, y));
    const mais = (floor - piso0) / 640; // o que a boca subiu a primeira descida devolve: dali para dentro a caverna é a mesma
    this.mouthZ = floor - 6;
    const turn = (hash(mx, my) < 0.5 ? 1 : -1) * 0.0011;
    for (let s = 0; s <= 1700; s += 40) {
      // boca no nível do chão; depois desce (0,5 dentro do morro, 0,3 adiante)
      const desc = s < 60 ? 0 : s < 700 ? 0.5 + mais : 0.3;
      if (s > 0) {
        floor -= 40 * desc;
        if (s > 700) dir += turn * 40;
        x += Math.cos(dir) * 40;
        y += Math.sin(dir) * 40;
      }
      // fundo o bastante: o teto do túnel nunca sai na superfície
      // (desce aos poucos: um degrau aqui prendia quem voltava)
      if (s > 280) floor = Math.max(Math.min(floor, f.H(x, y) - R * 2.2 - 50), path[path.length - 1].floor - 29);
      if (path.length) floor = Math.min(floor, path[path.length - 1].floor);
      path.push({ x, y, floor, dir });
    }
    // ---- salão no fim do túnel: a parede dele fica exatamente onde o túnel termina ----
    const end = path[path.length - 1];
    const HR = 560, HH = 250; // raios do salão (largura, altura)
    const hc0 = [end.x + Math.cos(end.dir) * (HR * 0.85 + 160), end.y + Math.sin(end.dir) * (HR * 0.85 + 160)];
    let minSurf = Infinity;
    for (let a = 0; a < 6.28; a += 0.5) for (const r of [0, HR * 0.5, HR]) minSurf = Math.min(minSurf, f.H(hc0[0] + Math.cos(a) * r, hc0[1] + Math.sin(a) * r));
    const hallFloor = Math.min(end.floor, minSurf - HH * 1.6 - 60);
    // rampa final até o piso do salão
    for (let k = 1; k <= 4; k++) path.push({ x: end.x + Math.cos(end.dir) * 40 * k, y: end.y + Math.sin(end.dir) * 40 * k, floor: end.floor + (hallFloor - end.floor) * (k / 4), dir: end.dir });
    const last = path[path.length - 1];
    const hc = [last.x + Math.cos(last.dir) * HR * 0.85, last.y + Math.sin(last.dir) * HR * 0.85];
    // dois anéis a mais, já no piso do salão: o túnel atravessa a parede (sem fresta)
    for (let k = 1; k <= 2; k++) path.push({ x: last.x + Math.cos(last.dir) * 50 * k, y: last.y + Math.sin(last.dir) * 50 * k, floor: hallFloor, dir: last.dir });
    this.path = path;
    this.hall = { x: hc[0], y: hc[1], floor: hallFloor, r: HR, h: HH };

    // ---- malha única: túnel, salão, galerias, blocos e nichos de minério ----
    const G = (this.gruta = new Gruta(path, this.hall, R, (a, b) => f.H(a, b)));
    this.raio = R;
    const veios = escolheVeios(G);
    G.calca();
    this.volume = G.malha(12);
    this.veste(this.volume, veios);
    this.minerios = new Minerios(this.scene, this, veios);
    // claridade que cai da chaminé: uma luz só, sempre ligada (número de luzes não muda durante o jogo)
    const { a, b } = G.chamine;
    LUZ.uCham.value.set((a[0] + b[0]) / 2, a[2] - 10, (a[1] + b[1]) / 2, b[2]);
    this.claro = new THREE.PointLight('#cfe0ea', 0, 1100, 1.1); this.claro.position.set(a[0] * 0.7 + b[0] * 0.3, a[2] + 45, a[1] * 0.7 + b[1] * 0.3); this.scene.add(this.claro);
    const d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], t = (a[2] - this.hall.floor) / -d[2];
    this.facho = facho(new THREE.Vector3(a[0] - d[0] * 0.25, a[2] - d[2] * 0.25, a[1] - d[1] * 0.25), new THREE.Vector3(a[0] + d[0] * t * 0.6, this.hall.floor, a[1] + d[1] * t * 0.6), 52, 92); this.fundo.add(this.facho);

    // ---- boca: modelo da Tripo, de frente para o início ----
    this.mouth = { x: mx, y: my, z: this.mouthZ, rot: Math.atan2(fx, fy) };
    uBoca.value.set(mx, my, fx, fy); VISTA.uBocaAlto.value = this.mouthZ + 260;
    const p0 = path[0];
    let pB = path[path.length - 1];
    for (const q of path) if (q.floor + R * 1.9 < f.H(q.x, q.y) - 20) { pB = q; break; }
    // o buraco começa um pouco depois do 1º anel: até ali o próprio chão segura o jogador
    this.holeA = [p0.x + Math.cos(p0.dir) * 45, p0.y + Math.sin(p0.dir) * 45];
    this.holeB = [pB.x, pB.y];
    this.holeR = R * 1.08;
    terrainHole.value.set(this.holeA[0], this.holeA[1], this.holeR);
    terrainHoleB.value.set(this.holeB[0], this.holeB[1]);
    corte.em = (x, y) => this.corteEm(x, y, 2); // o desenho para um dedo atrás da parede: senão sobra um fio de chão à vista
    if (models) this.setModels(models);
    // tocha do jogador (acende dentro)
    this.torch = new THREE.PointLight('#ffb35a', 0, 1400, 1.1);
    this.scene.add(this.torch);
    this.ready = true;
    return this;
  }

  setModels(models) {
    if (this.mouthMesh || !this.mouth) return;
    const { rocha, caule, folha } = bocaPedra(), g = new THREE.Group();
    const mesh = new THREE.Mesh(rocha, rochaViva()); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
    for (const [geo, nome] of [[caule, 'casca_rugosa'], [folha, 'folhagem']]) { const v = new THREE.Mesh(geo, material(nome)); v.scale.setScalar(48); v.receiveShadow = true; g.add(v); }
    g.position.set(this.mouth.x, this.mouth.z, this.mouth.y);
    g.rotation.y = this.mouth.rot;
    g.updateMatrixWorld(true);
    this.scene.add(g);
    this.mouthMesh = g;
    // paredes da boca também colidem (forma real)
    const mm = g.matrixWorld.clone();
    this.mouthBody = { model: { geometry: rocha }, bvh: new MeshBVH(rocha), m: mm, inv: mm.clone().invert(), s: 1 };
    rocha.computeBoundingSphere(); this.mouthBody.raio = rocha.boundingSphere.center.length() + rocha.boundingSphere.radius;
  }

  /** Cor, oclusão, umidade e minério em cada ponto; pedaços de malha que saem da vista sozinhos; e a malha de colisão. */
  veste({ pos, idx, volume }, veios) {
    const G = this.gruta, tex = ligaVolume(volume), n = pos.length / 3, P = new Float32Array(n * 3), cor = new Float32Array(n * 3), aG = new Float32Array(n * 3), aV = new Float32Array(n * 4), v4 = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) { P[i * 3] = pos[i * 3]; P[i * 3 + 1] = pos[i * 3 + 2]; P[i * 3 + 2] = pos[i * 3 + 1]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    const N = g.attributes.normal, { dados, lados: [lx, ly, lz], min, passo, teto } = volume;
    const ar = (x, y, z) => { // distância até a parede, da mesma textura que a luz usa
      const a = Math.max(0, Math.min(lx - 1.001, (x - min[0]) / passo)), b = Math.max(0, Math.min(ly - 1.001, (y - min[1]) / passo)), c = Math.max(0, Math.min(lz - 1.001, (z - min[2]) / passo)), i = a | 0, j = b | 0, k = c | 0, q = i + lx * (j + ly * k), u = a - i, v = b - j, w = c - k, l = (p) => dados[p] * (1 - u) + dados[p + 1] * u;
      return (((l(q) * (1 - v) + l(q + lx) * v) * (1 - w) + (l(q + lx * ly) * (1 - v) + l(q + lx * ly + lx) * v) * w) / 255 - 0.5) * 2 * teto;
    };
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a = N.getX(i), b = N.getZ(i), c = N.getY(i);
      let o = 0; for (const [d, p] of [[22, 0.4], [44, 0.35], [62, 0.25]]) o += p * Math.max(0, Math.min(1, ar(x + a * d, y + b * d, z + c * d) / (d * 0.8)));
      const camada = Math.floor((z + 34 * (ruido(x / 260, y / 260, G.semente + 3) - 0.5)) / 31), t = TONS[Math.floor(sorte(camada, 77) * TONS.length)], k = 0.82 + 0.36 * ruido(x / 60, y / 60, z / 18);
      let piso = 0, agua = 0; if (c > 0.72) { G.d(x, y, z + 2); piso = sm(0.72, 0.93, c) * sm(30, 6, Math.abs(z - G.chaoEm)); agua = G.agua; }
      for (let e = 0; e < 3; e++) cor[i * 3 + e] = (t[e] * k) * (1 - piso) + AREIA[e] * (0.8 + 0.4 * ruido(x / 45, y / 45, 9)) * piso;
      aG[i * 3] = 0.12 + 0.88 * o; aG[i * 3 + 1] = piso * 0.6 * sm(-7, 0, agua); aG[i * 3 + 2] = piso * sm(-1.2, 0.8, agua);
      veioEm(veios, x, y, z, v4); aV.set(v4, i * 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cor, 3)); g.setAttribute('aG', new THREE.BufferAttribute(aG, 3)); g.setAttribute('aV', new THREE.BufferAttribute(aV, 4));
    // pedaços de 520 de lado: dividem os pontos, cada um com a sua lista de faces
    const mat = rochaGruta(), P0 = this.path[0], L = new Map(); mat.volume = tex;
    for (let i = 0; i < idx.length; i += 3) { const v = idx[i] * 3, k = Math.floor(P[v] / 520) + ',' + Math.floor(P[v + 2] / 520); let l = L.get(k); if (!l) L.set(k, (l = [])); l.push(idx[i], idx[i + 1], idx[i + 2]); }
    this.mesh = new THREE.Group(); this.fundo = new THREE.Group(); this.mesh.add(this.fundo); this.scene.add(this.mesh);
    const p = new THREE.Vector3(), caixa = new THREE.Box3();
    for (const l of L.values()) {
      const q = new THREE.BufferGeometry(); for (const a in g.attributes) q.setAttribute(a, g.attributes[a]); q.setIndex(l);
      caixa.makeEmpty(); for (const v of l) caixa.expandByPoint(p.fromArray(P, v * 3)); q.boundingBox = caixa.clone(); q.boundingSphere = caixa.getBoundingSphere(new THREE.Sphere());
      const o = new THREE.Mesh(q, mat), boca = caixa.distanceToPoint(p.set(P0.x, P0.floor, P0.y)) < 700;
      o.castShadow = boca; o.receiveShadow = true; (boca ? this.mesh : this.fundo).add(o);
    }
    this.corpo = new THREE.BufferGeometry(); this.corpo.setAttribute('position', g.attributes.position); this.corpo.setIndex(new THREE.BufferAttribute(idx.slice(), 1));
    this.bvh = new MeshBVH(this.corpo);
    this.body = { model: { geometry: this.corpo }, bvh: this.bvh, m: new THREE.Matrix4(), inv: new THREE.Matrix4(), s: 1, cave: true };
  }

  // perto (no plano) de uma galeria ou da câmara dela; devolve o piso
  naGaleria(x, y, pad = 0) {
    for (const g of this.gruta.galerias) {
      if (Math.hypot(x - g.cam.x, y - g.cam.y) < g.cam.W * 1.3 + 30 + pad) return g.cam.floor;
      for (const p of g.pts) if (Math.hypot(x - p.x, y - p.y) < 170 + pad) return p.floor;
    }
    return null;
  }

  // dentro da caverna? (perto do túnel, do salão ou das galerias e abaixo da superfície, ou no buraco da boca)
  inside(x, y, z) {
    if (!this.ready) return false;
    const f = this.world.field;
    const H = f.H(x, y);
    if (this.inHole(x, y) && z < H + 40 && this.gruta.d(x, y, z + 48) < 8) return true; // em cima do tubo é do lado de fora
    if (z > H - 30) return false;
    const hl = this.hall;
    if (Math.hypot(x - hl.x, y - hl.y) < hl.r * 1.2) return true;
    // antes do começo do túnel é sempre lado de fora (quem sai do rio está abaixo do barranco)
    const p0 = this.path[0];
    if ((x - p0.x) * Math.cos(p0.dir) + (y - p0.y) * Math.sin(p0.dir) < 0) return false;
    for (const p of this.path) if (Math.abs(p.x - x) < 180 && Math.abs(p.y - y) < 180 && z > p.floor - 90) return true;
    const g = z < hl.floor + 400 ? this.naGaleria(x, y) : null;
    return g !== null && z > g - 90;
  }

  /** Quanto o chão em (x, y) está dentro do ar da caverna; negativo ou zero: ali o chão fica. */
  corteEm(x, y, folga = -3) {
    const [ax, ay] = this.holeA, [bx, by] = this.holeB, ex = bx - ax, ey = by - ay, l = Math.hypot(ex, ey) || 1;
    const s = ((x - ax) * ex + (y - ay) * ey) / l, t = Math.max(0, Math.min(l, s));
    if (s < -60 || Math.hypot(x - ax - (ex / l) * t, y - ay - (ey / l) * t) > this.holeR + 60) return -60;
    return Math.max(-60, Math.min(s, -this.gruta.d(x, y, this.world.field.H(x, y)) + folga)); // começo reto: antes dele o próprio chão segura o jogador
  }

  inHole(x, y) { return this.corteEm(x, y) > 0; }

  /** Dentro da pedra oca da entrada, fora do túnel? Ali ninguém entra: por dentro a pedra não tem face, e o que está nela parecia voar. */
  naCasca(x, y, z) {
    const b = this.mouthBody; if (!b) return false;
    const m = this.mouth, dx = x - m.x, dy = y - m.y, [fx, fy] = this.site.front, frente = dx * fx + dy * fy;
    if (frente > 90 || Math.hypot(dx, dy) > b.raio || z < m.z - 25 || this.gruta.d(x, y, z + 48) < 3) return false;
    // dentro, há um número ímpar de faces para cima; debaixo de uma aba da pedra, do lado de fora, é par
    const h = b.bvh.raycast(new THREE.Ray(new THREE.Vector3(x, z + 60, y).applyMatrix4(b.inv), new THREE.Vector3(0, 1, 0)), THREE.DoubleSide).map((q) => q.distance).sort((p, q) => p - q);
    return h.filter((d, i) => !i || d - h[i - 1] > 0.01).length % 2 === 1;
  }

  /** Barra quem ia entrar na pedra oca; quem caiu lá dentro volta para onde pisava. */
  barraCasca(e, px, py) {
    if (!this.mouthBody) return;
    const z = e.z || 0, m = this.mouth, perto = Math.hypot(e.x - m.x, e.y - m.y) < this.mouthBody.raio + 40;
    if (!perto || !this.naCasca(e.x, e.y, z)) { if (perto && e.grounded) e.firme = [e.x, e.y, z]; return; }
    if (!this.naCasca(e.x, py, z)) { e.y = py; return; }
    if (!this.naCasca(px, e.y, z)) { e.x = px; return; }
    if (!this.naCasca(px, py, z)) { e.x = px; e.y = py; return; }
    if (e.firme && !this.naCasca(...e.firme)) { [e.x, e.y, e.z] = e.firme; e.vz = 0; return; } // caiu numa fresta: volta para onde pisava
    const [fx, fy] = this.site.front; e.x = m.x + fx * 330; e.y = m.y + fy * 330; e.z = this.world.groundZ(e.x, e.y); e.vz = 0;
  }

  // perto (no plano) do túnel, do salão, das galerias ou da boca
  near2D(x, y, pad = 0) {
    if (!this.ready) return false;
    if (Math.hypot(x - this.mouth.x, y - this.mouth.y) < this.size + pad) return true;
    const hl = this.hall;
    if (Math.hypot(x - hl.x, y - hl.y) < hl.r * 1.2 + pad) return true;
    for (const p of this.path) if (Math.abs(p.x - x) < 180 + pad && Math.abs(p.y - y) < 180 + pad) return true;
    return this.naGaleria(x, y, pad) !== null;
  }

  // rede de segurança: quem foi parar com o peito dentro da pedra volta para o lado do ar
  segura(e) {
    if (!this.ready) return;
    const p0 = this.path[0], s = (e.x - p0.x) * Math.cos(p0.dir) + (e.y - p0.y) * Math.sin(p0.dir);
    if ((s < 420 && Math.hypot(e.x - p0.x, e.y - p0.y) < 700) || !this.inside(e.x, e.y, e.z)) return;
    const G = this.gruta, z = e.z + 48;
    for (let i = 0; i < 4; i++) {
      const d = G.d(e.x, e.y, z); if (d < -5) return;
      const n = G.normal(e.x, e.y, z, 8), h = Math.hypot(n[0], n[1]); if (h < 0.1) return;
      e.x += (n[0] / h) * Math.min(20, d + 9); e.y += (n[1] / h) * Math.min(20, d + 9);
    }
  }

  // chão da caverna sob o ponto (raio de cima para baixo na malha)
  floorAt(x, y, z) {
    const ray = new THREE.Ray(new THREE.Vector3(x, z + 60, y), new THREE.Vector3(0, -1, 0));
    const hit = this.bvh.raycastFirst(ray, THREE.DoubleSide);
    return hit ? hit.point.y : -Infinity;
  }

  // onde andam as criaturas da caverna: no salão, longe das paredes, dos pilares e dos blocos
  walkable(x, y) {
    const hl = this.hall, d = Math.hypot(x - hl.x, y - hl.y);
    return d < hl.r * 0.7 && this.gruta.d(x, y, hl.floor + 34) < -20;
  }

  // câmera não atravessa a rocha: distância livre de "from" na direção "dir" (three)
  rayFree(from, dir, maxD) {
    const hit = this.bvh.raycastFirst(new THREE.Ray(from, dir), THREE.DoubleSide);
    const d = hit && hit.distance < maxD ? Math.max(40, hit.distance - 18) : maxD;
    return this.livreDaBoca(from, dir, d);
  }

  // o arco de pedra da entrada também para a câmera (vale dos dois lados da boca)
  livreDaBoca(from, dir, maxD) {
    const b = this.mouthBody;
    if (!b) return maxD;
    const hit = b.bvh.raycastFirst(new THREE.Ray(from.clone(), dir.clone()).applyMatrix4(b.inv), THREE.DoubleSide);
    if (!hit) return maxD;
    const d = hit.point.applyMatrix4(b.m).distanceTo(from);
    return d < maxD ? Math.max(40, d - 18) : maxD;
  }

  // luz e clima: escurece conforme entra, tocha acende
  update(dt, player, light) {
    if (!this.ready) return 0;
    const inside = this.inside(player.x, player.y, player.z);
    const depth = inside ? Math.max(0, this.world.field.H(player.x, player.y) - player.z) : 0;
    const target = inside ? Math.min(1, 0.35 + depth / 220) : 0;
    this.f = (this.f || 0) + (target - (this.f || 0)) * (1 - Math.exp(-dt * 2.5));
    const f = this.f, t = performance.now(), ensaia = !!this.world.pool.ensaio;
    if (ensaia !== this.ensaia) { this.ensaia = ensaia; for (const g of [this.mesh, this.minerios.grupo]) g.traverse((o) => { if (o.isMesh) o.frustumCulled = !ensaia; }); } // na abertura tudo é desenhado uma vez, para nada subir à placa na entrada
    // o fundo só é desenhado para quem está dentro ou diante da boca
    this.fundo.visible = this.minerios.grupo.visible = ensaia || inside || f > 0.01 || Math.hypot(player.x - this.mouth.x, player.y - this.mouth.y) < 1500;
    this.torch.intensity = f * (120 + 9 * Math.sin(t * 0.011) * Math.sin(t * 0.0047));
    this.torch.position.set(player.x + Math.cos(player.angle || 0) * 14, player.z + 92, player.y + Math.sin(player.angle || 0) * 14);
    const dia = light.hemiBase / 2.6; // o dia lá fora: de noite a chaminé apaga
    LUZ.uDia.value.copy(light.fogBase).multiplyScalar(2.4 * dia * f);
    this.claro.intensity = 85 * dia * f;
    light.hemi.intensity = light.hemiBase * (1 - f * 0.74); // resto de luz difusa: dá para ver as formas
    light.sun.intensity = light.sunBase * (1 - f * 0.97);
    light.fog.color.copy(light.fogBase).lerp(FUNDO, f);
    light.fog.density = light.fogDensity + f * 0.00025;
    this.minerios.update(dt);
    return f;
  }
}
