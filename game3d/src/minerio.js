import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { ruido, sorte } from './gruta.js';
import { naGruta } from './rochagruta.js';
import { recebe } from './itens.js';

// Minério da caverna. Cada veio é uma faixa colorida na própria rocha, com pedaços encaixados num nicho.
// Só a picareta solta: cada pedaço racha, cai no chão e fica lá até alguém recolher. No lugar fica o toco quebrado.

/** Único caminho do minério para o inventário. Devolve quantos não couberam. */
export const guardaMinerio = (id, n) => recebe(id, n);

// veio: cor na rocha (linear); golpes: pancadas até soltar; rende: quantos itens cada pedaço dá
export const TIPOS = {
  hematita: { nome: 'hematita', veio: [0.17, 0.045, 0.03], golpes: 3, rende: 2, tam: [9, 13] },
  cassiterita: { nome: 'cassiterita', veio: [0.075, 0.045, 0.028], golpes: 3, rende: 2, tam: [8, 11] },
  malaquita: { nome: 'malaquita', veio: [0.03, 0.21, 0.12], golpes: 2, rende: 2, tam: [8, 12] },
  ouro: { nome: 'ouro', veio: [0.52, 0.47, 0.38], golpes: 3, rende: 1, tam: [7, 10] },
  ametista: { nome: 'ametista', veio: [0.17, 0.08, 0.28], golpes: 2, rende: 1, tam: [9, 13] },
};
// onde procurar cada um: túnel, salão ou galeria (número)
const ONDE = [['hematita', 'tunel'], ['hematita', 'tunel'], ['hematita', 'salao'], ['cassiterita', 'salao'], ['hematita', 'salao'], ['cassiterita', 'salao'], ['malaquita', 0], ['malaquita', 0], ['hematita', 0], ['ouro', 2], ['ouro', 2], ['cassiterita', 2], ['ametista', 1], ['ametista', 1], ['hematita', 1]];

/** Acha paredes ao alcance do braço, com chão firme na frente. Roda antes da malha: abre o nicho no campo. */
export function escolheVeios(G) {
  const S = G.semente, veios = [];
  for (const [k, [tipo, onde]] of ONDE.entries()) {
    const g = G.galerias[onde]; if (typeof onde === 'number' && !g) continue;
    for (let t = 0; t < 60; t++) {
      const a = sorte(S + k * 97 + t, 1) * 6.283, u = sorte(S + k * 97 + t, 2); let o;
      if (onde === 'tunel') { const q = G.caminho[Math.floor(12 + u * (G.caminho.length - 21))]; o = [q.x, q.y, q.floor]; }
      else if (onde === 'salao') o = [G.salao.x + Math.cos(a) * 190 * u, G.salao.y + Math.sin(a) * 190 * u, G.salao.floor];
      else { const c = u < 0.65 ? g.cam : g.pts[4 + Math.floor(u * (g.pts.length - 5))]; o = [c.x, c.y, c.floor]; }
      const z = o[2] + 32 + 16 * sorte(S + k * 97 + t, 3), l = G.raio_(o[0], o[1], z, Math.cos(a), Math.sin(a), 0, 620); if (l === null || l < 50) continue;
      const x = o[0] + Math.cos(a) * l, y = o[1] + Math.sin(a) * l, n = G.normal(x, y, z, 16); if (Math.abs(n[2]) > 0.45) continue;
      const h = Math.hypot(n[0], n[1]), nx = n[0] / h, ny = n[1] / h, c = G.chao(x + nx * 46, y + ny * 46, z + 8), c2 = G.chao(x + nx * 90, y + ny * 90, z + 8);
      if (c === null || c2 === null || z - c < 33 || z - c > 49 || Math.abs(c - c2) > 20 || G.d(x + nx * 48, y + ny * 48, c + 50) > -16 || veios.some((v) => Math.hypot(v.x - x, v.y - y) < 170)) continue;
      if ([-0.45, 0.45].some((g) => { const e = Math.atan2(ny, nx) + g; return G.d(x + Math.cos(e) * 82, y + Math.sin(e) * 82, c + 50) > -16; })) continue; // dá para chegar pelos dois lados
      const v = { tipo, x, y, z, n: [nx, ny, 0], lado: [-ny, nx, 0], chao: c, pedacos: [] }; veios.push(v);
      G.bolsos.push({ x: x + nx * 12, y: y + ny * 12, z, r: 30 });
      break;
    }
  }
  // pedaços: espalhados ao longo da camada, cada um na superfície já com o nicho aberto
  for (const [k, v] of veios.entries()) {
    const T = TIPOS[v.tipo], quantos = 4 + Math.floor(sorte(S + k, 5) * 3);
    for (let i = 0; i < quantos; i++) {
      const s = (i - (quantos - 1) / 2) * 17 + (sorte(S + k, 10 + i) - 0.5) * 6, dz = (sorte(S + k, 20 + i) - 0.5) * 22, ox = v.x + v.n[0] * 40 + v.lado[0] * s, oy = v.y + v.n[1] * 40 + v.lado[1] * s;
      const l = G.raio_(ox, oy, v.z + dz, -v.n[0], -v.n[1], 0, 90); if (l === null) continue;
      const x = ox - v.n[0] * l, y = oy - v.n[1] * l, z = v.z + dz, n = G.normal(x, y, z, 7);
      v.pedacos.push({ tipo: v.tipo, veio: v, x, y, z, n, r: T.tam[0] + (T.tam[1] - T.tam[0]) * sorte(S + k, 30 + i), vida: T.golpes, n_: T.rende, estado: 'rocha', giro: 6.28 * sorte(S + k, 40 + i) });
    }
  }
  return veios.filter((v) => v.pedacos.length);
}

/** Cor e quantidade de minério num ponto da parede (coordenadas do jogo). */
export function veioEm(veios, x, y, z, sai) {
  sai[3] = 0;
  for (const v of veios) {
    const X = x - v.x, Y = y - v.y, s = X * v.lado[0] + Y * v.lado[1], f = X * v.n[0] + Y * v.n[1]; if (Math.abs(s) > 130 || Math.abs(f) > 60) continue;
    const dz = z - v.z + 16 * (ruido(s / 38, v.x, 0.5) - 0.5), larg = 9 + 15 * Math.exp(-((s / 50) ** 2)), k = Math.max(0, 1 - (s / 130) ** 2) * Math.exp(-((dz / larg) ** 2)) * 0.95;
    if (k > sai[3]) { const c = TIPOS[v.tipo].veio; sai[0] = c[0]; sai[1] = c[1]; sai[2] = c[2]; sai[3] = k; }
  }
  return sai;
}

// ---- formas: raio 1, y para fora da parede ----
const pinta = (g, f) => { const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.set(f(p.getX(i), p.getY(i), p.getZ(i), n.getY(i)), i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
function pedra(s, det, amassa, facetas) {
  let g = new THREE.IcosahedronGeometry(1, det); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(amassa(v.x, v.y, v.z, s)); p.setXYZ(i, v.x, v.y, v.z); }
  if (facetas) g = g.toNonIndexed(); g.computeVertexNormals(); return g.index ? g.toNonIndexed() : g;
}
const quebra = (x, y, z, s) => { let k = 1.15; for (let i = 0; i < 11; i++) { const a = 6.28 * sorte(i, s), b = Math.acos(2 * sorte(i, s + 50) - 1), d = Math.sin(b) * Math.cos(a) * x + Math.cos(b) * y + Math.sin(b) * Math.sin(a) * z; if (d > 0.05) k = Math.min(k, (0.68 + 0.26 * sorte(i, s + 90)) / d); } return k + 0.05 * (ruido(x * 5 + s, y * 5, z * 5) - 0.5); }; // cortes planos, como rocha partida
const cachos = (x, y, z, s) => { let k = 0.62; for (let i = 0; i < 16; i++) { const a = 6.28 * sorte(i, s), b = Math.acos(2 * sorte(i, s + 50) - 1), d = Math.sin(b) * Math.cos(a) * x + Math.cos(b) * y + Math.sin(b) * Math.sin(a) * z, q = 0.86 + 0.09 * sorte(i, s + 70); if (d > q) k = Math.max(k, 0.62 + 0.4 * Math.sqrt((d - q) / (1 - q))); } return k; }; // rim: bolhas encostadas
function cristal(lados, r, h, ponta, topo) {
  const g = new THREE.LatheGeometry([[0, 0], [r * 0.9, 0], [r, h * ponta], [r * topo, h], [0, h]].map(([a, b]) => new THREE.Vector2(a, b)), lados).toNonIndexed(); g.deleteAttribute('uv'); g.computeVertexNormals(); return g;
}
function drusa(s, quantos, faz) { // cristais saindo de uma base de rocha
  const L = [], q = new THREE.Quaternion(), m = new THREE.Matrix4(), Y = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < quantos; i++) {
    const a = i * 2.4 + sorte(i, s), d = 0.72 * Math.sqrt(i / quantos), t = 0.55 + 0.6 * sorte(i, s + 9) * (1.1 - d);
    q.setFromUnitVectors(Y, new THREE.Vector3(Math.cos(a) * d * 0.8, 1, Math.sin(a) * d * 0.8).normalize());
    L.push(faz(t, i).applyMatrix4(m.compose(new THREE.Vector3(Math.cos(a) * d, -0.15, Math.sin(a) * d), q, new THREE.Vector3(1, 1, 1))));
  }
  return L;
}
const ROCHA = [0.30, 0.21, 0.14], tom = (c, k) => c.map((v) => v * k), base = (s) => { const g = pedra(s, 3, quebra, true); g.scale(0.95, 0.5, 0.95); g.translate(0, -0.22, 0); return pinta(g, (x, y, z) => tom(ROCHA, 0.7 + 0.6 * ruido(x * 4, y * 4, z * 4 + s))); };
const FORMA = {
  hematita: (s) => pinta(pedra(s, 5, cachos), (x, y, z) => { const k = Math.hypot(x, y, z), v = ruido(x * 5, y * 5, z * 5); return k < 0.7 ? [0.16, 0.035, 0.02] : v > 0.62 ? [0.15, 0.045, 0.03] : [0.075 + 0.03 * v, 0.068, 0.07]; }),
  malaquita: (s) => pinta(pedra(s, 5, cachos), (x, y, z) => { const k = 0.5 + 0.5 * Math.sin(Math.hypot(x, y, z) * 46 + 3 * ruido(x * 2, y * 2, z * 2)); return [0.012 + 0.05 * k, 0.12 + 0.26 * k, 0.065 + 0.15 * k]; }),
  cassiterita: (s) => mergeGeometries([base(s), ...drusa(s, 9, (t) => pinta(cristal(4, 0.27 * t + 0.08, 0.95 * t, 0.5, 0.12), (x, y) => tom([0.10, 0.052, 0.03], 0.35 + 1.1 * y)))]),
  ametista: (s) => mergeGeometries([base(s), ...drusa(s, 17, (t) => pinta(cristal(6, 0.17 * t + 0.05, 1.15 * t, 0.68, 0.05), (x, y) => { const k = Math.min(1, y / 0.9); return [0.10 + 0.20 * k, 0.05 + 0.055 * k, 0.17 + 0.36 * k]; }))]),
  ouro: (s) => pinta(pedra(s, 5, quebra), (x, y, z) => { const f = Math.abs(ruido(x * 3.1 + s, y * 3.1, z * 3.1) - 0.5), g = f < 0.035 || ruido(x * 9, y * 9 + s, z * 9) > 0.80; return g ? [0.78, 0.43, 0.075] : tom([0.62, 0.57, 0.49], 0.6 + 0.5 * ruido(x * 6, y * 6, z * 6)); }),
};
const PELE = { hematita: { roughness: 0.34, metalness: 0.25 }, malaquita: { roughness: 0.38 }, cassiterita: { roughness: 0.2 }, ametista: { roughness: 0.12 }, ouro: { roughness: 0.33 } };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _g = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _n = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

export class Minerios {
  constructor(scene, cave, veios) {
    this.cave = cave; this.veios = veios; this.malhas = {}; this.lista = veios.flatMap((v) => v.pedacos); this.vivos = [];
    this.grupo = new THREE.Group(); scene.add(this.grupo);
    for (const tipo of Object.keys(TIPOS)) {
      const L = this.lista.filter((p) => p.tipo === tipo); if (!L.length) continue;
      const m = (this.malhas[tipo] = new THREE.InstancedMesh(FORMA[tipo](7), naGruta(new THREE.MeshStandardMaterial({ name: 'minerio_' + tipo, vertexColors: true, ...PELE[tipo] }), 'minerio'), L.length));
      L.forEach((p, i) => { p.i = i; p.malha = m; this.assenta(p); this.poe(p); }); this.grupo.add(m);
    }
    // o toco que sobra: rocha partida com resto do minério, escondido atrás do pedaço até ele sair
    const t = (this.tocos = new THREE.InstancedMesh(base(3), naGruta(new THREE.MeshStandardMaterial({ name: 'minerio_toco', vertexColors: true, roughness: 0.85 }), 'minerio'), this.lista.length)), c = new THREE.Color();
    this.lista.forEach((p, i) => { _n.set(p.n[0], p.n[2], p.n[1]); t.setMatrixAt(i, _m.compose(_p.set(p.x, p.z, p.y), _q.setFromUnitVectors(Y, _n), _s.setScalar(p.r * 0.62))); const v = TIPOS[p.tipo].veio; t.setColorAt(i, c.setRGB(...v.map((x) => 0.45 + x * 1.9))); });
    this.grupo.add(t);
    for (const m of [...Object.values(this.malhas), t]) { m.computeBoundingSphere(); m.boundingSphere.radius += 80; m.receiveShadow = true; }
  }

  assenta(p) { // encaixado: um terço para dentro da rocha
    p.pos = new THREE.Vector3(p.x + p.n[0] * p.r * 0.3, p.z + p.n[2] * p.r * 0.3, p.y + p.n[1] * p.r * 0.3);
    p.rot = new THREE.Quaternion().setFromUnitVectors(Y, _n.set(p.n[0], p.n[2], p.n[1])).multiply(_g.setFromAxisAngle(Y, p.giro)); p.tam = p.r;
  }
  poe(p) { p.malha.setMatrixAt(p.i, _m.compose(p.pos, p.rot, _s.setScalar(p.tam))); p.malha.instanceMatrix.needsUpdate = true; }

  /** O pedaço preso na rocha que está à frente de quem ataca. */
  naFrente(x, y, z, ang, alcance) {
    let m = null, mv = 1e9; const fx = Math.cos(ang), fy = Math.sin(ang);
    for (const p of this.lista) {
      if (p.estado !== 'rocha') continue;
      const dx = p.pos.x - x, dy = p.pos.z - y, d = Math.hypot(dx, dy), h = p.pos.y - z; if (d > alcance || h < 14 || h > 92) continue;
      const c = (dx * fx + dy * fy) / (d || 1), v = d * (1.6 - c); if (c > 0.45 && v < mv) { mv = v; m = p; }
    }
    return m;
  }

  /** Ponto da superfície do pedaço mais perto de quem bate, e a normal (three). */
  face(p) { _n.set(p.n[0], p.n[2], p.n[1]); return { ponto: p.pos.clone().addScaledVector(_n, p.r * 0.72), normal: _n.clone() }; }

  /** Uma pancada. Devolve true se soltou. */
  bate(p) {
    p.vida--; p.treme = 1; if (!this.vivos.includes(p)) this.vivos.push(p);
    if (p.vida > 0) { p.pos.addScaledVector(_n.set(p.n[0], p.n[2], p.n[1]), 1.1); p.rot.multiply(_g.setFromAxisAngle(_s.set(1, 0, 0), 0.09)); return false; } // já cedeu um pouco
    this.mudou = true; p.estado = 'cai'; p.vel = new THREE.Vector3(p.n[0], 0, p.n[1]).multiplyScalar(62).setY(46); p.eixo = new THREE.Vector3(-p.n[1], 0, p.n[0]); p.w = 7; p.t = 0;
    return true;
  }

  /** Pedaço solto ao alcance da mão. */
  solto(x, y, z, r = 62) { let m = null, d = r; for (const p of this.lista) if (p.estado === 'chao' && Math.abs(p.pos.y - z) < 60) { const q = Math.hypot(p.pos.x - x, p.pos.z - y); if (q < d) { d = q; m = p; } } return m; }

  /** Recolhe; o que não couber continua no chão. Devolve quantos entraram. */
  recolhe(p) {
    const antes = p.n_; p.n_ = guardaMinerio(p.tipo, p.n_);
    if (p.n_ < antes) this.mudou = true;
    if (p.n_ === 0) { p.estado = 'pego'; if (!this.vivos.includes(p)) this.vivos.push(p); p.some = 0.42; } // some quando a mão chega nele
    return antes - p.n_;
  }

  /** Para o jogo salvo: só o que já saiu da rocha, [número, quantos sobraram, x, altura, y]. */
  guarda() { return this.lista.flatMap((p, k) => (p.estado === 'rocha' ? [] : [p.n_ > 0 ? [k, p.n_, ...p.pos.toArray().map(Math.round)] : [k, 0]])); }
  volta(L = []) {
    for (const [k, n, x, h, y] of L) {
      const p = this.lista[k]; if (!p) continue;
      p.n_ = n; if (n > 0) { p.estado = 'cai'; p.pos.set(x, h + 2, y); p.vel = new THREE.Vector3(); p.eixo = new THREE.Vector3(1, 0, 0); p.w = 0; p.t = 0; this.vivos.push(p); } else { p.estado = 'guardado'; p.tam = 0; }
      this.poe(p);
    }
  }

  update(dt) {
    for (let k = this.vivos.length - 1; k >= 0; k--) {
      const p = this.vivos[k]; let fica = true;
      if (p.estado === 'cai') {
        p.t += dt; p.vel.y -= 620 * dt; const x = p.pos.x, y = p.pos.z; p.pos.addScaledVector(p.vel, dt);
        if (this.cave.gruta.d(p.pos.x, p.pos.z, p.pos.y) > -p.r * 0.45 && p.vel.y > -40) { p.pos.x = x; p.pos.z = y; p.vel.x *= -0.2; p.vel.z *= -0.2; }
        p.rot.premultiply(_g.setFromAxisAngle(p.eixo, p.w * dt));
        let c = this.cave.floorAt(p.pos.x, p.pos.z, p.pos.y - 44); if (c < p.veio.chao - 60) c = this.cave.floorAt(p.pos.x, p.pos.z, p.pos.y); // rente à parede, o raio pode nascer dentro da pedra
        const h = c + p.r * 0.52;
        if (p.pos.y < h) { p.pos.y = h; if (p.vel.y < -90) { p.vel.y *= -0.24; p.vel.x *= 0.45; p.vel.z *= 0.45; p.w *= 0.5; this.aoCair?.(p); } else { p.estado = 'chao'; fica = false; } }
        if (p.t > 6) { p.estado = 'chao'; fica = false; }
        this.poe(p);
      } else if (p.estado === 'pego') { p.some -= dt; if (p.some <= 0) { p.tam = 0; p.estado = 'guardado'; this.poe(p); fica = false; } }
      else { // treme no lugar
        p.treme *= Math.exp(-dt * 16); const a = p.pos.clone(); p.pos.addScaledVector(_p.set(p.n[1], 0.4, -p.n[0]), Math.sin(p.treme * 26) * p.treme * 0.9); this.poe(p); p.pos.copy(a); if (p.treme < 0.03) { this.poe(p); fica = false; }
      }
      if (!fica) this.vivos.splice(k, 1);
    }
  }
}
