import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { makePerlin } from '../../game/src/engine/perlin.js';
import { afinaMaterial } from './real.js';

// O que a mão segura e o que vai ao fogo: carne, peixe no espeto, frutas, casca de ipê e a cuia de barro.
// Tudo por código e em metros. A carne e o peixe mudam de cor pelo tempo de fogo (uAssa: 0 cru, 1 no ponto, 2 carvão).

const { Vector3: V, MathUtils: U } = THREE;
const noise = makePerlin(431), n3 = (x, y, z) => noise.noise(x + z * 0.71, y - z * 0.53);

const RUIDO = `
float hc(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float nc(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hc(i), hc(i + vec3(1,0,0)), f.x), mix(hc(i + vec3(0,1,0)), hc(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hc(i + vec3(0,0,1)), hc(i + vec3(1,0,1)), f.x), mix(hc(i + vec3(0,1,1)), hc(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

/** Material com a cor pintada no shader, no espaço do objeto (metros). cor: GLSL que escreve em c (cor) e r (aspereza) a partir de p. */
function pinta(nome, cor, op = {}) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7, metalness: 0, ...op });
  m.userData.assa = { value: 0 }; m.userData.cor = { value: new THREE.Color('#ffffff') }; // cor própria: real.js regrava m.color a cada quadro
  afinaMaterial(m);
  const antes = m.onBeforeCompile, chave = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    antes?.call(m, s, r);
    s.uniforms.uAssa = m.userData.assa; s.uniforms.uCor = m.userData.cor;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vObj; uniform float uAssa; uniform vec3 uCor; float asp;${RUIDO}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n{ vec3 p = vObj, c = vec3(0.5); float r = 0.7; ${cor}\n diffuseColor.rgb *= c; asp = r; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(asp, 0.12, 1.0);');
  };
  m.customProgramCacheKey = () => 'comida-' + nome + chave;
  return m;
}

const ASSADO = `
  float mancha = nc(p * 60.0) * 0.6 + nc(p * 170.0) * 0.4, ponto = clamp(uAssa, 0.0, 1.0), queima = clamp(uAssa - 1.0, 0.0, 1.0);
  float doura = smoothstep(mancha * 0.55, mancha * 0.55 + 0.45, ponto);`;
const CARNE = `${ASSADO}
  float fibra = nc(vec3(p.x * 55.0, p.y * 230.0, p.z * 230.0)), gordura = smoothstep(0.62, 0.72, nc(p * vec3(38.0, 95.0, 95.0) + 7.0));
  vec3 crua = mix(vec3(0.27, 0.030, 0.026), vec3(0.42, 0.070, 0.055), fibra); crua = mix(crua, vec3(0.70, 0.50, 0.40), gordura * 0.8);
  vec3 assada = mix(vec3(0.115, 0.045, 0.020), vec3(0.215, 0.092, 0.038), fibra * 0.6 + mancha * 0.4); assada = mix(assada, vec3(0.30, 0.165, 0.065), gordura * 0.5);
  assada = mix(assada, vec3(0.030, 0.018, 0.012), smoothstep(0.60, 0.78, mancha) * 0.8);
  c = mix(crua, assada, doura); c = mix(c, vec3(0.013, 0.011, 0.010) * (0.7 + mancha), queima); r = mix(mix(0.30, 0.45, doura), 0.95, queima);`;
const PEIXE = `${ASSADO}
  float alto = p.y / 0.045; vec2 e = vec2(p.x * 150.0, p.y * 190.0); e.x += mod(floor(e.y), 2.0) * 0.5; float escama = smoothstep(0.25, 0.55, length(fract(e) - 0.5));
  vec3 cru = mix(vec3(0.55, 0.53, 0.42), vec3(0.13, 0.15, 0.065), smoothstep(-0.3, 0.75, alto)); cru = mix(cru, vec3(0.42, 0.27, 0.05), 0.35 * smoothstep(0.5, 0.0, abs(alto)));
  cru *= 1.0 - 0.6 * smoothstep(0.55, 0.8, sin(p.x * 62.0 + 1.0)) * smoothstep(-0.5, 0.3, alto); cru *= 1.0 - 0.35 * escama;
  vec3 assado = mix(vec3(0.20, 0.10, 0.035), vec3(0.40, 0.24, 0.09), mancha) * (1.0 - 0.3 * escama); assado = mix(assado, vec3(0.035, 0.02, 0.012), smoothstep(0.62, 0.8, mancha) * 0.8);
  c = mix(cru, assado, doura); c = mix(c, vec3(0.013, 0.011, 0.010) * (0.7 + mancha), queima); r = mix(mix(0.24, 0.5, doura), 0.95, queima);`;

const deforma = (g, f) => { const p = g.attributes.position, v = new V(); for (let i = 0; i < p.count; i++) { f(v.fromBufferAttribute(p, i)); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
const bola = (n = 24) => { let g = new THREE.IcosahedronGeometry(1, n); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4); return g; };

/** Mordidas: o que passa do dente some em arcos, deixando a borda irregular. eixo x: da ponta comida (positiva) para a mão. */
function morde(g, fica) {
  if (fica >= 1) return g;
  const b = (g.computeBoundingBox(), g.boundingBox), corte = b.min.x + (b.max.x - b.min.x) * fica;
  return deforma(g, (v) => { const x = corte - 0.008 * Math.abs(Math.sin(v.z * 110 + 0.6)) - 0.004 * n3(v.y * 90, v.z * 90, 3); if (v.x > x) { v.x = x + (v.x - x) * 0.06; v.y *= 0.96; v.z *= 0.96; } });
}
function nacoDeCarne(fica) {
  const g = deforma(bola(20), (v) => {
    const d = 1 + 0.22 * n3(v.x * 1.7, v.y * 1.7, v.z * 1.7) + 0.07 * n3(v.x * 6, v.y * 6, v.z * 6 + 4);
    const q = (a) => Math.sign(a) * Math.pow(Math.abs(a), 0.72); // mais bloco cortado que bola
    v.set(q(v.x) * 0.058, q(v.y) * 0.026, q(v.z) * 0.04).multiplyScalar(d); v.y += 0.12 * v.x * v.x * 8;
  });
  return morde(g, fica);
}
function corpoDePeixe(fica) {
  const M = 40, L = 22, p = [], idx = [], X = 0.15;
  for (let i = 0; i <= M; i++) {
    const t = i / M, x = X - 2 * X * t; // focinho em +x
    const alt = 0.052 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.98) ** 0.72), 0.85) + 0.009, cauda = U.smoothstep(t, 0.84, 1), a = alt * (1 - cauda) + (0.012 + 0.05 * cauda) * cauda, larg = (alt * 0.42) * (1 - cauda) + 0.0016 * cauda;
    for (let k = 0; k < L; k++) { const w = (k / L) * Math.PI * 2, dorsal = Math.cos(w) > 0.97 ? 0.02 * U.smoothstep(t, 0.22, 0.4) * (1 - U.smoothstep(t, 0.6, 0.8)) : 0; p.push(x, Math.cos(w) * a + dorsal, Math.sin(w) * larg); }
    if (i < M) for (let k = 0; k < L; k++) { const q = i * L + k, r = i * L + ((k + 1) % L); idx.push(q, r, q + L, r, r + L, q + L); }
  }
  p.push(X + 0.002, 0, 0); const f = p.length / 3 - 1; for (let k = 0; k < L; k++) idx.push(f, (k + 1) % L, k);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals();
  return morde(g, fica);
}
/** Espeto de galho: Y = espeto, origem no meio da comida. */
function galho(de = -0.62, ate = 0.12) {
  const g = new THREE.CylinderGeometry(0.0035, 0.0062, ate - de, 7, 18); g.translate(0, (ate + de) / 2, 0);
  return deforma(g, (v) => { v.x += 0.004 * Math.sin(v.y * 17); v.z += 0.003 * Math.sin(v.y * 23 + 1); if (v.y > ate - 0.03) { const k = (ate - v.y) / 0.03; v.x *= 0.15 + 0.85 * k; v.z *= 0.15 + 0.85 * k; } });
}
function gomo() { // cuia: fora, borda e dentro numa volta só
  const r = [[0.001, -0.052], [0.03, -0.0515], [0.052, -0.043], [0.07, -0.024], [0.08, 0.004], [0.082, 0.026], [0.0795, 0.029], [0.0765, 0.026], [0.074, 0.004], [0.064, -0.02], [0.047, -0.037], [0.027, -0.0445], [0.001, -0.045]];
  const g = new THREE.LatheGeometry(new THREE.SplineCurve(r.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(48), 40);
  return deforma(g, (v) => { const k = 1 + 0.03 * n3(v.x * 22, v.y * 22, v.z * 22); v.x *= k; v.z *= k; });
}

let mats = null;
const materiais = () => (mats ||= {
  madeira: pinta('galho', 'float f = nc(vec3(p.x * 300.0, p.y * 26.0, p.z * 300.0)); c = mix(vec3(0.13, 0.075, 0.04), vec3(0.30, 0.20, 0.115), f); r = 0.9;'),
  cuia: pinta('cuia', 'float f = nc(p * 70.0) * 0.6 + nc(p * 260.0) * 0.4; float dentro = step(length(p.xz) + 0.004 * f, 0.0775) * step(-0.0465, p.y); c = mix(vec3(0.15, 0.062, 0.030), vec3(0.27, 0.125, 0.062), f); c = mix(c, c * 0.28, smoothstep(0.0, -0.045, p.y) * (1.0 - dentro)); r = 0.82 - 0.15 * f;', { side: THREE.DoubleSide }),
  camucamu: pinta('camucamu', 'float f = nc(p * 160.0); c = mix(vec3(0.17, 0.010, 0.018), vec3(0.36, 0.035, 0.030), f); c = mix(c, vec3(0.05, 0.02, 0.012), smoothstep(0.0125, 0.0136, p.y)); r = 0.22;'),
  castanha: pinta('castanha', 'float f = nc(vec3(p.x * 40.0, p.y * 260.0, p.z * 260.0)); c = mix(vec3(0.085, 0.045, 0.024), vec3(0.24, 0.145, 0.082), f); r = 0.75;'),
  casca: pinta('casca', 'float f = nc(vec3(p.x * 210.0, p.y * 24.0, p.z * 210.0)); c = p.z > 0.0 ? mix(vec3(0.085, 0.060, 0.045), vec3(0.24, 0.19, 0.15), f) : mix(vec3(0.33, 0.14, 0.085), vec3(0.46, 0.25, 0.16), f); r = 0.92;', { side: THREE.DoubleSide }),
});
const malha = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.userData.move = true; return o; };

/** Carne ou peixe no espeto, com três tamanhos (inteiro, mordido, quase no fim). poe(assado, etapa) ajusta cor e mordida; etapa 3 deixa só o espeto. */
export function noEspeto(id) {
  const g = new THREE.Group(), peixe = id === 'peixe', m = pinta(id, peixe ? PEIXE : CARNE), M = materiais();
  g.add(malha(galho(), M.madeira));
  const partes = [1, 0.66, 0.36].map((k) => { const o = malha(peixe ? corpoDePeixe(k) : nacoDeCarne(k), m); if (peixe) o.rotation.z = Math.PI / 2; else o.rotation.z = 0.12; g.add(o); return o; });
  g.poe = (assa, etapa = 0) => { m.userData.assa.value = assa; partes.forEach((o, i) => (o.visible = i === etapa)); };
  g.poe(0);
  return g;
}
/** Naco solto, para tirar do bicho. */
export function naco() { const o = malha(nacoDeCarne(1), pinta('carne', CARNE)), g = new THREE.Group(); o.scale.setScalar(1.25); g.add(o); g.poe = () => {}; return g; }
/** Peixe solto, sem espeto: vai na ponta da lança e depois na mão. */
export function peixeSolto() { const g = new THREE.Group(), o = malha(corpoDePeixe(1), pinta('peixe', PEIXE)); g.add(o); g.poe = () => {}; return g; }
export function fruta(id) {
  const g = new THREE.Group(), M = materiais();
  if (id === 'camucamu') for (const [x, y, z] of [[0, 0, 0], [0.024, -0.004, 0.012], [0.004, -0.006, -0.025]]) { const o = malha(deforma(bola(8), (v) => v.multiplyScalar(0.0138)), M.camucamu); o.position.set(x, y, z); o.rotation.set(x * 40, 0, z * 40); g.add(o); }
  else for (const [x, z, a] of [[0, 0, 0.4], [0.012, 0.022, 2.1]]) { const o = malha(deforma(bola(10), (v) => { const c = 1 - 0.32 * Math.abs(v.x); v.set(v.x * 0.023, (v.y > 0 ? v.y * 0.6 : v.y) * 0.0125 * c, v.z * 0.0105 * c); }), M.castanha); o.position.set(x, 0, z); o.rotation.y = a; g.add(o); }
  g.poe = (_, etapa = 0) => g.children.forEach((o, i) => (o.visible = i >= etapa));
  return g;
}
/** Ouriços caídos ao pé da castanheira: bolas de casca lenhosa do tamanho de uma laranja grande, duas partidas com as castanhas à mostra. Peça do chão, em metros. */
export function ouricos() {
  const L = [], poe = (g, cor) => { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(cor, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); L.push(g); };
  for (let i = 0; i < 8; i++) {
    const a = i * 0.9 + 0.35 * Math.sin(i * 7.3), d = i ? 0.15 + 0.05 * Math.sin(i * 3.1) + (i > 5 ? 0.12 : 0) : 0.02, r = 0.056 + 0.008 * Math.sin(i * 5.7), aberto = i === 2 || i === 5;
    const g = deforma(bola(aberto ? 16 : 12), (v) => {
      const k = 1 + 0.045 * n3(v.x * 3 + i, v.y * 3, v.z * 3) + 0.03 * n3(v.x * 9, v.y * 9 + i, v.z * 9), topo = Math.max(0, v.y - 0.86); v.multiplyScalar(r * k); v.y -= topo * r * 0.7;
      if (aberto && v.y > r * 0.42) { const q = Math.hypot(v.x, v.z) / (r * 0.9); v.y = r * (0.42 + 0.05 * Math.sin(v.x * 300)) - r * 0.95 * Math.max(0, 1 - q * q * 1.35); } // boca partida: oca por dentro
    });
    g.rotateZ(aberto ? 0.5 : i * 1.3); g.rotateY(i * 2.1); g.translate(Math.cos(a) * d, 0.058 + r * 0.86, Math.sin(a) * d); poe(g, [1, 1, 1]);
    if (aberto) for (let k = 0; k < 5; k++) { const b = deforma(bola(4), (v) => v.set(v.x * 0.021, v.y * 0.011, v.z * 0.011)); b.rotateY(k * 1.256); b.translate(Math.cos(k * 1.256) * 0.022, r * 0.12, Math.sin(k * 1.256) * 0.022); b.rotateZ(0.5); b.rotateY(i * 2.1); b.translate(Math.cos(a) * d, 0.058 + r * 0.86, Math.sin(a) * d); poe(b, [1, 0.96, 1]); }
  }
  const g = mergeGeometries(L); g.computeBoundingBox(); g.computeBoundingSphere();
  const m = pinta('ourico', 'float f = nc(p * 95.0) * 0.6 + nc(p * 300.0) * 0.4, v = nc(p * 24.0); c = vColor.g < 0.985 ? mix(vec3(0.12, 0.065, 0.034), vec3(0.27, 0.165, 0.095), f) : mix(vec3(0.050, 0.031, 0.020), vec3(0.185, 0.118, 0.074), f * 0.75 + v * 0.25); r = 0.93;', { vertexColors: true });
  return { geometry: g, material: m, size: new V(0.5, 26 / 48, 0.5) }; // props3d põe na altura 26: aqui isso dá a escala real
}
/** Acha de lenha, deitada na mão. */
export function lenha() {
  const g = new THREE.Group();
  for (const [x, z, a, r] of [[0, 0, 0.05, 0.021], [0.034, 0.012, -0.06, 0.017]]) { const o = malha(deforma(new THREE.CylinderGeometry(r, r * 0.88, 0.52, 11, 14), (v) => { const k = 1 + 0.09 * n3(v.x * 60, v.y * 14, v.z * 60); v.x = v.x * k + 0.006 * Math.sin(v.y * 11 + a * 40); v.z *= k; }), materiais().madeira); o.position.set(x, 0, z); o.rotation.z = a; g.add(o); }
  g.poe = () => {};
  return g;
}
export function casca() {
  const g = new THREE.Group(), p = new THREE.PlaneGeometry(0.07, 0.2, 10, 26);
  deforma(p, (v) => { const a = v.x / 0.05, borda = 1 + 0.16 * n3(v.y * 40, 0, v.x > 0 ? 2 : 5); v.set(Math.sin(a) * 0.05 * borda, v.y + 0.012 * n3(v.x * 90, v.y > 0 ? 1 : 8, 0), Math.cos(a) * 0.05 - 0.045 + 0.004 * n3(v.x * 130, v.y * 50, 1)); });
  g.add(malha(p, materiais().casca)); g.poe = () => {};
  return g;
}
/** Cuia de barro. agua(nivel 0 a 1, tipo): 'barrenta', 'clara', 'fervida' ou 'cha'; ferve: 0 a 1 mexe a superfície. */
export function cuia() {
  const g = new THREE.Group(), corpo = malha(gomo(), materiais().cuia);
  const mat = pinta('caldo', 'float f = nc(vec3(p.xz * 60.0, uAssa * 3.0)); c = uCor * (0.85 + 0.3 * f); r = 0.22;', { envMapIntensity: 0.3 }), sup = malha(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), mat);
  sup.castShadow = false; g.add(corpo, sup);
  const COR = { barrenta: '#5a4326', clara: '#3b2d20', fervida: '#46362a', cha: '#4a1d0b' };
  g.agua = (nivel, tipo = 'clara') => { sup.visible = nivel > 0.02; const y = U.lerp(-0.04, 0.018, nivel); sup.position.y = y; const r = U.lerp(0.04, 0.0765, Math.sqrt(U.clamp(nivel, 0, 1))); sup.scale.set(r, 1, r); mat.userData.cor.value.set(COR[tipo] || COR.clara); };
  g.ferve = (t) => { mat.userData.assa.value = t; };
  g.poe = () => {}; g.agua(0);
  return g;
}
