import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RIO } from './nivel.js';

// O que voa e crava: flecha e lança perguntam aqui o que há no caminho. Uma resposta só para pedra, parede da caverna,
// casa, tronco, bicho, chão e fundo do rio, sempre o que estiver mais perto. Coordenadas do three (x, altura, z).
const V = THREE.Vector3, _raio = new THREE.Ray(), _inv = new THREE.Matrix4(), _p = new V();
const troncos = new Map(); // malha do tronco → árvore de busca (cópia: a ordem dos triângulos da original não muda)
const buscaDo = (geo) => { let b = troncos.get(geo); if (!b) troncos.set(geo, (b = new MeshBVH(geo, { indirect: true }))); return b; };

/** Distância até a malha ao longo do raio, e a normal virada para quem vem. */
function naMalha(bvh, m, inv, de, d) {
  _raio.origin.copy(de).applyMatrix4(inv); _raio.direction.copy(d).transformDirection(inv);
  const h = bvh.raycastFirst(_raio, THREE.DoubleSide);
  if (!h) return null;
  const n = h.face.normal.clone().transformDirection(m); if (n.dot(d) > 0) n.negate();
  return { d: _p.copy(h.point).applyMatrix4(m).distanceTo(de), n };
}

/** O segmento de a até b passa pelo corpo do bicho? Devolve a distância até ele, ou null. folga: além do corpo (unidades). */
export function noBicho(a, b, q, folga = 6) {
  if (q.dead || !q.pelvis || !q.mouth) return null;
  const r = (q.bodyR || 30) + folga, L = a.distanceTo(b), N = Math.max(2, Math.ceil(L / (r * 0.5))), [ax, ay, az] = q.pelvis, [bx, by, bz] = q.mouth;
  if (Math.hypot((a.x + b.x) / 2 - ax, (a.z + b.z) / 2 - ay) > L / 2 + r + 260) return null;
  for (let i = 0; i <= N; i++) {
    _p.lerpVectors(a, b, i / N);
    const t = THREE.MathUtils.clamp(((_p.x - ax) * (bx - ax) + (_p.z - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1), 0, 1);
    if (Math.hypot(_p.x - ax - (bx - ax) * t, _p.z - ay - (by - ay) * t) < r && Math.abs(_p.y - az - (bz - az) * t) < r * 1.35) return (L * i) / N;
  }
  return null;
}

/** Primeira coisa entre a e b: { d, ponto, normal, tipo, quem } ou null. gruta: o voo está dentro da caverna, e o terreno lá em cima não conta. */
export function noCaminho(world, a, b, { gruta = false, bichos = null } = {}) {
  const L = a.distanceTo(b); if (L < 1e-4) return null;
  const d = b.clone().sub(a).divideScalar(L), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
  let m = null; const melhor = (dist, normal, tipo, quem = null) => { if (dist <= L && (!m || dist < m.d)) m = { d: dist, normal, tipo, quem }; };
  for (const c of world.physics.bodiesNear(mx, mz, L / 2 + 30)) {
    if (gruta && !c.cave && c.bvh !== world.cave.mouthBody?.bvh) continue; // pedra e casa lá em cima
    const h = naMalha(c.bvh, c.m, c.inv, a, d);
    if (h) melhor(h.d, h.n, c.madeira ? 'madeira' : 'pedra');
  }
  if (!gruta) {
    for (const q of world.streamer.propsNear(mx, mz, L / 2 + 90)) { // tronco: cilindro folgado primeiro, malha depois
      if (q.kind !== 'tree' || world.cut.has(q.id)) continue;
      const r = (q.collider || 24) * 1.7 + 44, t = THREE.MathUtils.clamp((q.x - a.x) * d.x + (q.y - a.z) * d.z, 0, L) / Math.max(0.05, d.x * d.x + d.z * d.z), u = Math.min(L, t);
      if (Math.hypot(a.x + d.x * u - q.x, a.z + d.z * u - q.y) > r) continue;
      const pecas = []; world.pool.partsOf(q, pecas);
      for (const [nome, mat] of pecas) {
        const e = world.pool.entries.get(nome);
        if (!e || !/__(T|seco)$/.test(nome)) continue; // tronco e galhos; folha não segura flecha
        const h = naMalha(buscaDo(e.geo), mat, _inv.copy(mat).invert(), a, d); if (h) melhor(h.d, h.n, 'madeira', q);
      }
    }
    // terreno: onde a linha passa para baixo do chão. Sobre o rio conta o fundo; a água é de quem voa
    const alt = (t) => a.y + d.y * t - world.field.H(a.x + d.x * t, a.z + d.z * t);
    if (alt(0) > 0) for (let t = 0; t < L; t += 24) {
      let y = Math.min(L, t + 24); if (alt(y) >= 0) continue;
      let x = t; for (let k = 0; k < 7; k++) { const c = (x + y) / 2; if (alt(c) < 0) y = c; else x = c; }
      const px = a.x + d.x * y, pz = a.z + d.z * y;
      if (!world.cave?.ready || !world.cave.inHole(px, pz)) melhor(y, new V(world.field.H(px - 6, pz) - world.field.H(px + 6, pz), 12, world.field.H(px, pz - 6) - world.field.H(px, pz + 6)).normalize(), 'terra');
      break;
    }
  }
  if (bichos) for (const q of bichos) { const t = noBicho(a, b, q); if (t !== null) melhor(t, d.clone().negate(), 'carne', q); }
  if (m) m.ponto = a.clone().addScaledVector(d, m.d);
  return m;
}

/** Entrou ou saiu da caverna no caminho? O que voa muda de chão na boca. */
export function mudaDeChao(world, p, gruta) {
  const c = world.cave; if (!c?.ready) return false;
  const H = world.field.H(p.x, p.z);
  return gruta ? p.y < H : p.y < H - 2 && c.inHole(p.x, p.z);
}

/** Ponto do mundo sob o centro da tela, para lá de quem joga. */
export function pontoDaMira(world, camera, de, { gruta = false, bichos = null, longe = 2600 } = {}) {
  const d = camera.getWorldDirection(new V()), a = camera.position.clone(), pula = Math.max(0, de.clone().sub(a).dot(d) + 24);
  a.addScaledVector(d, pula);
  for (let t = 0; t < longe; t += 260) { const b = a.clone().addScaledVector(d, 260), h = noCaminho(world, a, b, { gruta, bichos }); if (h) return h.ponto; a.copy(b); }
  return a;
}

/** Velocidade de saída que faz o arco cair em cima do alvo. max: até onde a queda é compensada (unidades). */
export function lanca(de, alvo, camera, veloc, g, max) {
  const v = alvo.clone().sub(de), D = v.length(), olha = camera.getWorldDirection(new V());
  if (D < 60 || v.dot(olha) < D * 0.5) return olha.multiplyScalar(veloc); // encostado na parede: vai para onde se olha
  v.divideScalar(D); v.y += (g * Math.min(D, max)) / (2 * veloc * veloc);
  return v.normalize().multiplyScalar(veloc);
}

/** Flecha: haste de cana, ponta de bambu amarrada e duas penas. Voa para +Y; a origem é o meio da haste. Uma malha só. */
export const RABO = 26.4; // da origem até o encaixe da corda (unidades)
function fazFlecha() {
  const pinta = (g, cor) => { const c = new THREE.Color(cor), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
  const cil = (r0, r1, y0, y1, cor) => pinta(new THREE.CylinderGeometry(r1, r0, y1 - y0, 7).translate(0, (y0 + y1) / 2, 0), cor);
  const P = [cil(0.34, 0.3, -26, 25, '#a98a58'), cil(0.42, 0.42, -26.4, -24.6, '#3b2c1e'), cil(0.44, 0.4, 22, 25.5, '#4a3524'), cil(0.41, 0.41, -23.6, -22.8, '#4a3524'), cil(0.41, 0.41, -12.6, -11.8, '#4a3524')];
  P.push(pinta(new THREE.ConeGeometry(1.15, 11, 4).translate(0, 28.8, 0).scale(1, 1, 0.32), '#8c7448'));
  for (const s of [0, Math.PI]) { // pena: larga atrás, rente na frente, com a borda rajada
    const n = 8, p = [], cor = [], a = new THREE.Color('#5b5148'), b = new THREE.Color('#1f1b19');
    const pt = (i, k) => { const t = i / n; return [k * 2.6 * Math.pow(1 - t, 0.45) * Math.min(1, 0.7 + t * 4) + 0.25, -23.4 + 11.4 * t - k * 1.6 * (1 - t), 0]; };
    for (let i = 0; i < n; i++) for (const [q, k] of [[i, 0], [i + 1, 0], [i + 1, 1], [i, 0], [i + 1, 1], [i, 1]]) { p.push(...pt(q, k)); const c = i % 3 === 1 ? b : a; cor.push(c.r, c.g, c.b); }
    for (let i = 0, l = p.length / 9; i < l; i++) { const o = i * 9; for (const L of [p, cor]) L.push(...L.slice(o, o + 3), ...L.slice(o + 6, o + 9), ...L.slice(o + 3, o + 6)); } // os dois lados
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2)); g.computeVertexNormals(); P.push(g.rotateY(s));
  }
  return mergeGeometries(P);
}

let _flecha = null;
export function malhaDaFlecha() {
  _flecha ||= { g: fazFlecha(), m: new THREE.MeshStandardMaterial({ name: 'flecha', vertexColors: true, roughness: 0.72 }) };
  const m = new THREE.Mesh(_flecha.g, _flecha.m); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m;
}

// ponta: da origem até a ponta (unidades); g: queda; fundo: quanto entra em cada coisa; some: segundos até sumir (0 = nunca)
export const TIPOS = {
  flecha: { ponta: 34, g: 500, veloc: 2400, max: 1900, some: 180, fundo: { terra: 13, madeira: 6, carne: 20 }, nome: 'flecha' },
  lanca: { ponta: 1.36 * 48, g: 560, veloc: 1050, max: 1000, some: 0, fundo: { terra: 16, madeira: 7, carne: 12 }, nome: 'lança' },
};
const Y = new V(0, 1, 0), X = new V(1, 0, 0), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();

/**
 * Um passo de quem voa. l: { g (objeto, ponta em +Y), vel, tipo, de (pose na mão), gruta, dano }.
 * Estados: voando; presa (cravada ou deitada, dá para recolher); bicho/osso (presa num corpo); solta (caindo sem rumo); boia.
 * ctx: { world, bichos, acerta(bicho, l, ponto), impacto(tipo, ponto, normal, dir, l), agua(x, z, forca, raio) }
 */
export function voa(l, dt, ctx) {
  const T = TIPOS[l.tipo], w = ctx.world, p = l.g.position;
  l.t += dt;
  if (l.presa) {
    if (l.bicho) { // no corpo: vai junto; a lança cai dali a pouco, a flecha fica até o bicho sumir
      if (l.tipo === 'lanca' ? l.t > 1.6 || l.bicho.dead || !l.g.parent : false) { ctx.cena.attach(l.g); l.bicho = null; l.presa = false; l.solta = true; l.vel.set(0, 0, 0); }
      return;
    }
    if (l.boia) { p.y = RIO.z - 0.8 + Math.sin(l.t * 1.7) * 0.7; return; }
    if (l.treme > 0.0005) { l.treme *= Math.exp(-dt * 5); l.g.quaternion.copy(l.fixa).multiply(_q.setFromAxisAngle(X, Math.sin(l.t * 62) * l.treme)); }
    return;
  }
  const fundo = l.gruta ? 1e9 : -w.field.A(p.x, p.z), molhada = !l.gruta && fundo > 0 && p.y < RIO.z;
  if (molhada) { // a madeira freia na água e volta à tona
    if (!l.molhou) { l.molhou = true; ctx.agua(p.x, p.z, l.tipo === 'lanca' ? 0.6 : 0.3, l.tipo === 'lanca' ? 12 : 6); }
    l.vel.multiplyScalar(Math.exp(-dt * 5)); l.vel.y += 260 * dt;
    if (l.vel.length() < 150) l.solta = true;
  } else l.vel.y -= T.g * dt;
  const veloc = l.vel.length(), dir = l.vel.clone().divideScalar(veloc || 1);
  if (l.solta) { // sem rumo: gira, cai e deita
    const a = p.clone(), b = a.clone().addScaledVector(l.vel, dt), h = molhada ? null : noCaminho(w, a.clone().addScaledVector(dir, -2), b.clone().addScaledVector(dir, 2), { gruta: l.gruta });
    const deitado = new V(0, 1, 0).applyQuaternion(l.g.quaternion).setY(0); if (deitado.lengthSq() < 0.01) deitado.set(1, 0, 0);
    if (l.gira) { l.g.quaternion.premultiply(_q.setFromAxisAngle(l.eixo, l.gira * dt)); l.gira *= Math.exp(-dt * 1.5); }
    if (molhada) { p.copy(b); l.gira = 0; l.g.quaternion.slerp(_q2.setFromUnitVectors(Y, deitado.normalize()), 1 - Math.exp(-dt * 4)); if (p.y > -2 && l.vel.y > 0) { l.presa = l.boia = true; l.t = 0; } return; }
    if (h && h.normal.y < 0.5 && l.quica < 6) { l.quica++; l.vel.addScaledVector(h.normal, -l.vel.dot(h.normal) * 1.3).multiplyScalar(0.6); p.copy(h.ponto).addScaledVector(h.normal, 3); return; }
    if (h) { // assenta no plano do chão
      const n = h.normal, d = deitado.addScaledVector(n, -deitado.dot(n)).normalize();
      p.copy(h.ponto).addScaledVector(n, l.tipo === 'lanca' ? 1.2 : 0.8); l.g.quaternion.setFromUnitVectors(Y, d); l.fixa = l.g.quaternion.clone(); l.presa = true; l.t = 0; l.treme = 0; return;
    }
    p.copy(b); if (mudaDeChao(w, p, l.gruta)) l.gruta = !l.gruta;
    if (l.t > 12) l.fim = true;
    return;
  }
  l.g.quaternion.copy(l.de).slerp(_q.setFromUnitVectors(Y, dir), Math.min(1, l.t / (l.tipo === 'lanca' ? 0.09 : 0.03)));
  // o caminho da ponta neste quadro; no primeiro, começa no peito de quem lançou: encostado na parede, a ponta já nasceria do outro lado
  const a = l.origem || p.clone().addScaledVector(dir, T.ponta), b = p.clone().addScaledVector(l.vel, dt).addScaledVector(dir, T.ponta); l.origem = null;
  const h = noCaminho(w, a, b, { gruta: l.gruta, bichos: ctx.bichos });
  if (!h) { p.addScaledVector(l.vel, dt); if (mudaDeChao(w, b, l.gruta)) l.gruta = !l.gruta; if (l.t > 8) l.fim = true; return; }
  const couro = h.tipo === 'carne' && !!h.quem.resiste?.(h.ponto, dir); if (couro) h.tipo = 'casca'; // o couro do Mapinguari não deixa entrar
  ctx.impacto(h.tipo, h.ponto, h.normal, dir, l);
  if (couro || h.tipo === 'pedra' || (h.tipo === 'terra' && dir.dot(h.normal) > -0.12)) { // na pedra não crava: bate, gira e cai
    l.solta = true; l.quica = 0; l.t = 0;
    l.vel.addScaledVector(h.normal, -1.5 * l.vel.dot(h.normal)).multiplyScalar(h.tipo === 'pedra' ? 0.1 : 0.3).addScaledVector(h.normal, 40); l.vel.y = Math.min(l.vel.y + 40, 160);
    l.eixo = new V().crossVectors(dir, h.normal); if (l.eixo.lengthSq() < 0.01) l.eixo.set(dir.z, 0, -dir.x); l.eixo.normalize(); l.gira = 9 + Math.random() * 6;
    p.copy(h.ponto).addScaledVector(dir, -T.ponta * 0.75).addScaledVector(h.normal, 3);
    return;
  }
  l.g.quaternion.setFromUnitVectors(Y, dir); p.copy(h.ponto).addScaledVector(dir, (T.fundo[h.tipo] ?? 6) - T.ponta);
  l.presa = true; l.t = 0; l.treme = 0.05; l.fixa = l.g.quaternion.clone();
  if (h.tipo === 'carne') {
    l.bicho = h.quem;
    let osso = null, m = 1e9; for (const o of Object.values(h.quem.body?.bones || {})) { const d = o.getWorldPosition(_p).distanceTo(h.ponto); if (d < m) { m = d; osso = o; } }
    if (osso) osso.attach(l.g); else if (l.tipo === 'flecha') l.fim = true;
    ctx.acerta(h.quem, l, h.ponto);
  }
}
