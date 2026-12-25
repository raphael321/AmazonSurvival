import * as THREE from 'three';

// Materiais dos personagens e modelos pintados. Nasceu como estilo HQ (3 tons + contorno de
// tinta); desde a versão realista a luz é natural e sem contorno.

export const INK = new THREE.Color('#1d1a12');

// Luz natural: a rampa agora é contínua (igual a um material difuso comum) e o contorno de
// tinta fica desligado. Voltar ao estilo desenhado é só trocar esta rampa e ligar INK_MATERIAL.
let ramp = null;
export function toonRamp() {
  if (ramp) return ramp;
  const N = 64, data = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) { const v = Math.max(0, ((i + 0.5) / N) * 2 - 1) * 255; data.set([v, v, v, 255], i * 4); }
  ramp = new THREE.DataTexture(data, N, 1, THREE.RGBAFormat);
  ramp.minFilter = ramp.magFilter = THREE.LinearFilter;
  ramp.needsUpdate = true;
  return ramp;
}

const cache = new Map();
export function toon(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!cache.has(key)) cache.set(key, new THREE.MeshToonMaterial({ color, gradientMap: toonRamp(), ...opts }));
  return cache.get(key);
}

// Contorno por casco invertido: cópia da malha um pouco inflada, só faces de trás, em tinta.
const inkMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, visible: false });
export function inkHull(geometry, thickness) {
  const g = geometry.clone();
  const pos = g.attributes.position, nor = g.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i, pos.getX(i) + nor.getX(i) * thickness, pos.getY(i) + nor.getY(i) * thickness, pos.getZ(i) + nor.getZ(i) * thickness);
  }
  return new THREE.Mesh(g, inkMat);
}

export const INK_MATERIAL = inkMat;
